import { z } from '@english/schemas';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || '请求参数不合法', parsed.error.flatten());
  }
  return parsed.data;
}

export function mapError(error: unknown) {
  if (error instanceof HttpError) {
    return { status: error.status, body: { message: error.message, details: error.details } };
  }

  const prismaError = error as { code?: string } | undefined;
  if (prismaError?.code) {
    if (prismaError.code === 'P2025') {
      return { status: 404, body: { message: '数据不存在' } };
    }
    if (prismaError.code === 'P2002') {
      return { status: 409, body: { message: '数据已存在' } };
    }
  }

  const message = error instanceof Error ? error.message : 'Internal Server Error';
  return { status: 500, body: { message } };
}
