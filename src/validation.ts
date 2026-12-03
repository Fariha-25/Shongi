import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export function parse<Schema extends z.ZodType>(schema: Schema, value: unknown): z.output<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new BadRequestException(result.error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  })));
}
