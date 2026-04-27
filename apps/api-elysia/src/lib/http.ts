import type { ApiFailure, ApiResponse, ApiSuccess } from '@english/schemas';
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

export function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.code === 'number' &&
    typeof record.message === 'string' &&
    'data' in record &&
    typeof record.requestId === 'string'
  );
}

export function createApiSuccess<T>(data: T, requestId: string): ApiSuccess<T> {
  return {
    code: 0,
    message: 'ok',
    data,
    requestId,
  };
}

export function createApiFailure(
  code: number,
  message: string,
  requestId: string,
  details?: unknown,
): ApiFailure {
  return {
    code,
    message,
    data: null,
    ...(details === undefined ? {} : { details }),
    requestId,
  };
}
