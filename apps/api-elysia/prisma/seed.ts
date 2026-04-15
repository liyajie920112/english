import { createCipheriv, createHash, createHmac, randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const DEFAULT_DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5432/english_practice?schema=public';
const connectionString = process.env.DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;
const adapter = new PrismaPg(new Pool({ connectionString }));
const prisma = new PrismaClient({ adapter });

function hashPassword(password: string) {
  return `s1:${scryptSync(password, 'english-practice-salt', 64).toString('hex')}`;
}

function hashPhone(phone: string) {
  const secret = process.env.PHONE_ENCRYPTION_SECRET?.trim() || process.env.AUTH_PHONE_SECRET?.trim() || 'english-phone-secret-dev';
  return createHmac('sha256', secret).update(phone).digest('hex');
}

function toBase64Url(value: Buffer) {
  return value
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function encryptPhone(phone: string) {
  const secret = process.env.PHONE_ENCRYPTION_SECRET?.trim() || process.env.AUTH_PHONE_SECRET?.trim() || 'english-phone-secret-dev';
  const key = createHash('sha256').update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(phone, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `p1:${toBase64Url(iv)}.${toBase64Url(tag)}.${toBase64Url(encrypted)}`;
}

async function main() {
  await prisma.sentence.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.userChapterProgress.deleteMany();
  await prisma.userLearnedCourse.deleteMany();
  await prisma.chapter.deleteMany();
  await prisma.course.deleteMany();
  while (true) {
    const categories = await prisma.courseCategory.findMany({
      select: { id: true, parentId: true },
    });
    if (!categories.length) break;
    const parentIds = new Set(categories.map((item) => item.parentId).filter((id): id is number => id !== null));
    const leafIds = categories.filter((item) => !parentIds.has(item.id)).map((item) => item.id);
    await prisma.courseCategory.deleteMany({ where: { id: { in: leafIds } } });
  }
  await prisma.user.deleteMany();

  await prisma.user.createMany({
    data: [
      {
        name: 'Admin',
        phoneHash: hashPhone('17600000000'),
        phoneEncrypted: encryptPhone('17600000000'),
        avatarUrl: 'https://i.pravatar.cc/100?img=12',
        passwordHash: hashPassword('123456'),
      },
      {
        name: 'Student',
        phoneHash: hashPhone('13800000000'),
        phoneEncrypted: encryptPhone('13800000000'),
        avatarUrl: 'https://i.pravatar.cc/100?img=32',
        passwordHash: hashPassword('123456'),
      },
    ],
  });

  const primary = await prisma.courseCategory.create({
    data: { code: 'primary-sync', name: '中小学同步', order: 1 },
  });
  const grade7 = await prisma.courseCategory.create({
    data: { code: 'grade-7', name: '7年级', order: 1, parentId: primary.id },
  });
  const pep = await prisma.courseCategory.create({
    data: { code: 'pep', name: '人教版', order: 1, parentId: grade7.id },
  });

  const course = await prisma.course.create({
    data: {
      title: 'Daily Conversation',
      description: 'Practice common sentences for daily life.',
      categoryId: pep.id,
      chapters: {
        create: [
          {
            title: 'Greetings',
            order: 1,
            sentences: {
              create: [
                {
                  order: 1,
                  englishText: 'Good morning, how are you today?',
                  chineseText: '早上好，你今天怎么样？',
                  wordMeta: [
                    { word: 'Good', usPhonetic: 'ɡʊd', ukPhonetic: 'ɡʊd', pos: '形容词', meaning: '好的' },
                    { word: 'morning', usPhonetic: 'mɔrnɪŋ', ukPhonetic: 'mɔːnɪŋ', pos: '名词', meaning: '早晨' },
                    { word: 'how', usPhonetic: 'haʊ', ukPhonetic: 'haʊ', pos: '副词', meaning: '怎样' },
                    { word: 'are', usPhonetic: 'ɑr', ukPhonetic: 'ɑː', pos: '动词', meaning: '是' },
                    { word: 'you', usPhonetic: 'ju', ukPhonetic: 'juː', pos: '代词', meaning: '你' },
                    { word: 'today', usPhonetic: 'tədeɪ', ukPhonetic: 'tədeɪ', pos: '名词', meaning: '今天' },
                  ],
                },
                {
                  order: 2,
                  englishText: 'Nice to meet you, my name is Jack.',
                  chineseText: '很高兴见到你，我叫 Jack。',
                  wordMeta: [
                    { word: 'Nice', usPhonetic: 'naɪs', ukPhonetic: 'naɪs', pos: '形容词', meaning: '好的;高兴的' },
                    { word: 'to', usPhonetic: 'tu', ukPhonetic: 'tuː', pos: '介词', meaning: '到;用于不定式' },
                    { word: 'meet', usPhonetic: 'mit', ukPhonetic: 'miːt', pos: '动词', meaning: '见面' },
                    { word: 'you', usPhonetic: 'ju', ukPhonetic: 'juː', pos: '代词', meaning: '你' },
                    { word: 'my', usPhonetic: 'maɪ', ukPhonetic: 'maɪ', pos: '代词', meaning: '我的' },
                    { word: 'name', usPhonetic: 'neɪm', ukPhonetic: 'neɪm', pos: '名词', meaning: '名字' },
                    { word: 'is', usPhonetic: 'ɪz', ukPhonetic: 'ɪz', pos: '动词', meaning: '是' },
                    { word: 'Jack', usPhonetic: 'dʒæk', ukPhonetic: 'dʒæk', pos: '专有名词', meaning: '杰克' },
                  ],
                },
              ],
            },
          },
          {
            title: 'At the Restaurant',
            order: 2,
            sentences: {
              create: [
                {
                  order: 1,
                  englishText: 'Could I have the menu, please?',
                  chineseText: '请给我菜单，好吗？',
                  wordMeta: [
                    { word: 'Could', usPhonetic: 'kʊd', ukPhonetic: 'kʊd', pos: '情态动词', meaning: '可以' },
                    { word: 'I', usPhonetic: 'aɪ', ukPhonetic: 'aɪ', pos: '代词', meaning: '我' },
                    { word: 'have', usPhonetic: 'hæv', ukPhonetic: 'hæv', pos: '动词', meaning: '得到;拿到' },
                    { word: 'the', usPhonetic: 'ðə', ukPhonetic: 'ðə', pos: '冠词', meaning: '这/那' },
                    { word: 'menu', usPhonetic: 'menju', ukPhonetic: 'menjuː', pos: '名词', meaning: '菜单' },
                    { word: 'please', usPhonetic: 'pliz', ukPhonetic: 'pliːz', pos: '副词', meaning: '请' },
                  ],
                },
                {
                  order: 2,
                  englishText: 'I would like a cup of coffee.',
                  chineseText: '我想要一杯咖啡。',
                  wordMeta: [
                    { word: 'I', usPhonetic: 'aɪ', ukPhonetic: 'aɪ', pos: '代词', meaning: '我' },
                    { word: 'would', usPhonetic: 'wʊd', ukPhonetic: 'wʊd', pos: '情态动词', meaning: '将会;想要' },
                    { word: 'like', usPhonetic: 'laɪk', ukPhonetic: 'laɪk', pos: '动词', meaning: '喜欢;想要' },
                    { word: 'a', usPhonetic: 'ə', ukPhonetic: 'ə', pos: '冠词', meaning: '一个' },
                    { word: 'cup', usPhonetic: 'kʌp', ukPhonetic: 'kʌp', pos: '名词', meaning: '杯' },
                    { word: 'of', usPhonetic: 'əv', ukPhonetic: 'ɒv', pos: '介词', meaning: '的' },
                    { word: 'coffee', usPhonetic: 'kɔfi', ukPhonetic: 'kɒfi', pos: '名词', meaning: '咖啡' },
                  ],
                },
              ],
            },
          },
        ],
      },
    },
  });

  const student = await prisma.user.findUniqueOrThrow({ where: { phoneHash: hashPhone('13800000000') } });

  await prisma.userLearnedCourse.create({
    data: {
      userId: student.id,
      courseId: course.id,
    },
  });

  console.log(`Seeded course: ${course.title}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
