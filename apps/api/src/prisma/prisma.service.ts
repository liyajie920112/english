import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const DEFAULT_DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5432/english_practice?schema=public';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    const connectionString = process.env.DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;
    const adapter = new PrismaPg(new Pool({ connectionString }));
    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }
}
