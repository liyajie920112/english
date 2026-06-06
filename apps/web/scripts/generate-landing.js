import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createSSRApp, defineComponent } from 'vue';
import { renderToString } from 'vue/server-renderer';

const siteUrl = 'https://www.birdenglish.cn';

const seo = {
  title: '小鸟英语 - 在线英语学习、练习与复习平台',
  description:
    '小鸟英语是一款面向英语学习者的在线学习平台，帮助你快速开始英语练习、持续复习并形成稳定学习计划。支持课程学习、句子练习与复习追踪。',
  keywords: '英语学习,英语练习,英语复习,在线英语训练,学习计划,课程学习,英语口语练习',
  canonical: `${siteUrl}/`,
  ogImage: `${siteUrl}/logo/xiaoniao-logo.png`,
};

const navLinks = [
  { href: '#features', label: '产品价值' },
  { href: '#how-to-start', label: '使用方式' },
  { href: '#faq', label: '常见问题' },
];

const featureCards = [
  {
    title: '练习闭环',
    description: '通过句子训练与阶段化练习，把“看懂”转化成“会用”，让每次学习都更有输出感。',
  },
  {
    title: '复习机制',
    description: '基于学习进度持续回顾薄弱点，不让知识点只停留在短期记忆，提升长期留存效率。',
  },
  {
    title: '学习反馈',
    description: '记录学习时长与完成情况，帮助你判断是否真正前进，并据此调整学习节奏。',
  },
];

const steps = [
  {
    title: '注册并登录',
    description: '创建账号后进入学习空间，系统会记录你的学习状态。',
  },
  {
    title: '选择课程',
    description: '从课程广场挑选适合自己的内容，按兴趣和目标开始。',
  },
  {
    title: '练习并复习',
    description: '完成当次练习后继续复习，形成可持续的学习循环。',
  },
];

const faqs = [
  {
    question: '小鸟英语适合什么样的学习者？',
    answer: '适合希望长期稳定学习、需要“从开始到复习”完整路径的英语学习者。',
  },
  {
    question: '我可以先不付费试用吗？',
    answer: '可以，你可以先登录体验基础学习流程，再决定是否升级。',
  },
  {
    question: '学习数据会如何使用？',
    answer: '学习数据用于记录进度与复习安排，帮助你追踪效果。隐私与数据处理规则见平台协议。',
  },
];

const footerLinks = [
  { href: '/login', label: '登录 / 注册' },
  { href: '/plaza', label: '课程广场' },
  { href: '/legal/terms', label: '用户协议' },
  { href: '/legal/privacy', label: '隐私政策' },
];

const jsonLdObjects = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: '小鸟英语',
    url: `${siteUrl}/`,
    description: '面向英语学习者的在线学习、练习与复习平台',
    inLanguage: 'zh-CN',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: '小鸟英语',
    url: `${siteUrl}/`,
    logo: `${siteUrl}/logo/xiaoniao-logo.png`,
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  },
];

const landingCss = `
:root {
  --bg: #fffdf8;
  --bg-soft: #fff4ec;
  --text: #2a221d;
  --text-muted: #665c54;
  --accent: #ff7a59;
  --accent-deep: #ef5d3a;
  --line: #f1dfd3;
  --card: #ffffff;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  font-family: "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  background: radial-gradient(circle at 15% 5%, #ffe8db 0%, transparent 42%), var(--bg);
  color: var(--text);
}

a {
  color: inherit;
}

.container {
  width: min(1120px, calc(100% - 40px));
  margin: 0 auto;
}

header {
  position: sticky;
  top: 0;
  backdrop-filter: blur(10px);
  background: rgba(255, 253, 248, 0.88);
  border-bottom: 1px solid rgba(241, 223, 211, 0.65);
  z-index: 10;
}

.topbar {
  min-height: 68px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
}

.brand img {
  width: 34px;
  height: 34px;
}

.brand span {
  font-weight: 700;
  letter-spacing: 0.02em;
}

.nav {
  display: flex;
  gap: 16px;
  color: var(--text-muted);
  font-size: 14px;
}

.nav a {
  text-decoration: none;
}

.hero {
  padding: 72px 0 48px;
}

.hero-grid {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 28px;
  align-items: center;
}

h1 {
  margin: 0;
  font-size: clamp(34px, 4vw, 56px);
  line-height: 1.08;
  letter-spacing: -0.03em;
}

.lead {
  margin-top: 18px;
  color: var(--text-muted);
  font-size: clamp(16px, 1.8vw, 20px);
  line-height: 1.6;
  max-width: 620px;
}

.actions {
  margin-top: 28px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 46px;
  padding: 0 18px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-weight: 600;
  text-decoration: none;
}

.btn-primary {
  background: linear-gradient(120deg, var(--accent), #ff9a63);
  color: #fff;
}

.btn-primary:hover {
  background: linear-gradient(120deg, var(--accent-deep), var(--accent));
}

.btn-secondary {
  border-color: var(--line);
  background: #fff;
  color: var(--text);
}

.hero-card {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 22px;
  box-shadow: 0 12px 32px rgba(230, 138, 96, 0.14);
}

.hero-card h2 {
  margin: 0 0 10px;
  font-size: 22px;
}

.hero-card p {
  margin: 0;
  color: var(--text-muted);
  line-height: 1.68;
}

.section {
  padding: 30px 0;
}

.section h2 {
  margin: 0;
  font-size: clamp(26px, 2.4vw, 34px);
}

.section-intro {
  margin-top: 10px;
  color: var(--text-muted);
}

.cards {
  margin-top: 22px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.card {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 16px;
}

.card h3 {
  margin: 0;
  font-size: 18px;
}

.card p {
  margin: 8px 0 0;
  color: var(--text-muted);
  line-height: 1.64;
}

.steps {
  margin-top: 18px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.step {
  background: var(--bg-soft);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 16px;
}

.step strong {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: #fff;
  color: var(--accent-deep);
  margin-bottom: 8px;
}

.faq {
  margin-top: 18px;
  display: grid;
  gap: 10px;
}

details {
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
  padding: 12px 14px;
}

summary {
  cursor: pointer;
  font-weight: 600;
}

details p {
  margin: 10px 0 2px;
  color: var(--text-muted);
  line-height: 1.62;
}

footer {
  margin-top: 40px;
  padding: 24px 0 40px;
  border-top: 1px solid rgba(241, 223, 211, 0.8);
  color: var(--text-muted);
}

.footer-links {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 14px;
}

.footer-meta {
  margin-top: 12px;
  font-size: 13px;
}

.footer-meta a {
  color: var(--text-muted);
  text-decoration: none;
}

.footer-meta a:hover {
  color: var(--accent-deep);
  text-decoration: underline;
}

@media (max-width: 960px) {
  .hero-grid {
    grid-template-columns: 1fr;
  }

  .cards,
  .steps {
    grid-template-columns: 1fr;
  }

  .hero {
    padding-top: 46px;
  }

  .topbar {
    min-height: 58px;
  }

  .nav {
    gap: 10px;
    font-size: 13px;
  }
}
`;

const LandingPage = defineComponent({
  name: 'LandingPage',
  setup() {
    return {
      navLinks,
      featureCards,
      steps,
      faqs,
      footerLinks,
    };
  },
  template: `
    <div>
      <header>
        <div class="container topbar">
          <a class="brand" href="/" aria-label="小鸟英语首页">
            <img src="/logo/xiaoniao-logo.png" alt="小鸟英语在线英语学习平台 Logo" width="34" height="34" />
            <span>小鸟英语</span>
          </a>
          <nav class="nav" aria-label="顶部导航">
            <a v-for="item in navLinks" :key="item.href" :href="item.href">{{ item.label }}</a>
          </nav>
        </div>
      </header>

      <main>
        <section class="hero">
          <div class="container hero-grid">
            <div>
              <h1>把英语学习变成每天都能执行的计划</h1>
              <p class="lead">
                小鸟英语面向希望持续进步的学习者，提供课程学习、英语练习与复习追踪，帮助你用更短路径进入学习状态，减少拖延，稳定提升。
              </p>
              <div class="actions">
                <a class="btn btn-primary" href="/login?redirect=/home">立即开始学习</a>
                <a class="btn btn-secondary" href="/plaza">先看看课程</a>
              </div>
            </div>
            <aside class="hero-card" aria-label="适用人群与学习目标">
              <h2>这个平台能帮你做什么？</h2>
              <p>
                如果你想要的不只是“看课程”，而是每天都能真正完成一段练习与复习，小鸟英语会把学习流程拆成可执行步骤，并记录你的学习反馈，帮助你看见长期进步。
              </p>
            </aside>
          </div>
        </section>

        <section id="features" class="section">
          <div class="container">
            <h2>围绕学习闭环设计，而不是只堆内容</h2>
            <p class="section-intro">从进入课程到完成练习，再到后续复习，整个过程都在一个清晰路径里完成。</p>
            <div class="cards">
              <article v-for="item in featureCards" :key="item.title" class="card">
                <h3>{{ item.title }}</h3>
                <p>{{ item.description }}</p>
              </article>
            </div>
          </div>
        </section>

        <section id="how-to-start" class="section">
          <div class="container">
            <h2>三步开始你的英语学习</h2>
            <div class="steps">
              <article v-for="(item, index) in steps" :key="item.title" class="step">
                <strong>{{ index + 1 }}</strong>
                <h3>{{ item.title }}</h3>
                <p>{{ item.description }}</p>
              </article>
            </div>
          </div>
        </section>

        <section id="faq" class="section">
          <div class="container">
            <h2>常见问题</h2>
            <div class="faq">
              <details v-for="item in faqs" :key="item.question">
                <summary>{{ item.question }}</summary>
                <p>{{ item.answer }}</p>
              </details>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div class="container">
          <div>小鸟英语 · 在线英语学习、英语练习与英语复习平台</div>
          <div class="footer-links">
            <a v-for="item in footerLinks" :key="item.href" :href="item.href">{{ item.label }}</a>
          </div>
          <div class="footer-meta">
            <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">鲁ICP备2026029852号-1</a>
          </div>
        </div>
      </footer>
    </div>
  `,
});

function renderJsonLdScripts(items) {
  return items
    .map((item) => {
      const json = JSON.stringify(item).replace(/</g, '\\u003c');
      return `<script type="application/ld+json">${json}</script>`;
    })
    .join('\n    ');
}

function escapeAttribute(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function generateLandingHtml() {
  const app = createSSRApp(LandingPage);
  const appHtml = await renderToString(app);
  const jsonLd = renderJsonLdScripts(jsonLdObjects);

  const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeAttribute(seo.title)}</title>
    <meta name="description" content="${escapeAttribute(seo.description)}" />
    <meta name="keywords" content="${escapeAttribute(seo.keywords)}" />
    <meta name="robots" content="index,follow,max-image-preview:large" />
    <link rel="canonical" href="${escapeAttribute(seo.canonical)}" />

    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="小鸟英语" />
    <meta property="og:title" content="${escapeAttribute(seo.title)}" />
    <meta property="og:description" content="输入即学，持续练习。用课程、练习和复习闭环帮助英语学习者稳步进步。" />
    <meta property="og:url" content="${escapeAttribute(seo.canonical)}" />
    <meta property="og:image" content="${escapeAttribute(seo.ogImage)}" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttribute(seo.title)}" />
    <meta name="twitter:description" content="快速开始英语练习，持续复习，建立可执行的学习节奏。" />
    <meta name="twitter:image" content="${escapeAttribute(seo.ogImage)}" />

    <link rel="icon" href="/logo/xiaoniao-logo.png" />

    ${jsonLd}

    <style>
${landingCss}
    </style>
  </head>
  <body>
    ${appHtml}
  </body>
</html>
`;

  const outputPath = resolve(process.cwd(), 'public/landing.html');
  await writeFile(outputPath, html, 'utf8');
  console.log(`[generate-landing] Updated ${outputPath}`);
}

generateLandingHtml().catch((error) => {
  console.error('[generate-landing] Failed to generate landing.html');
  console.error(error);
  process.exit(1);
});
