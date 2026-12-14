import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';

/** Valida os parâmetros que declaram um schema, ex.: `@Body({ schema })`. */
export const validationPipe = new StandardSchemaValidationPipe({
  exceptionFactory: (issues) => {
    const errors: Record<string, string> = {};
    for (const { path, message } of issues) {
      const field = path?.map((p) => (typeof p === 'object' ? p.key : p)).join('.') || 'body';
      errors[field] ??= message;
    }
    return new BadRequestException({ statusCode: 400, message: 'Dados inválidos', errors });
  },
});
