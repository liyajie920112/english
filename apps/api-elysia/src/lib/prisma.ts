import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { env } from './env';

const adapter = new PrismaPg(new Pool({ connectionString: env.databaseUrl }));

export const prisma = new PrismaClient({ adapter });
