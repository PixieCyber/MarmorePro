import { z } from 'zod';

/** Remove caracteres de controle e marcações HTML; normaliza espaços. */
export function sanitizeText(value: string, multiline = false): string {
  let v = value.normalize('NFC');
  v = v.replace(/<[^>]*>/g, ''); // tags HTML
  v = multiline
    // eslint-disable-next-line no-control-regex -- remoção intencional de caracteres de controle
    ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    // eslint-disable-next-line no-control-regex -- idem
    : v.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return (multiline ? v.replace(/[ \t]+/g, ' ') : v.replace(/\s+/g, ' ')).trim();
}

export const text = (max = 200) => z.string().max(max * 2).transform((s) => sanitizeText(s)).pipe(z.string().max(max));
export const longText = (max = 2000) => z.string().max(max * 2).transform((s) => sanitizeText(s, true)).pipe(z.string().max(max));
export const requiredText = (max = 200) => text(max).pipe(z.string().min(1, 'Campo obrigatório.'));
export const optionalText = (max = 200) => text(max).optional();

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD).').refine((s) => !Number.isNaN(Date.parse(s)), 'Data inválida.');
export const money = z.number().finite().min(0).max(99_999_999.99);
export const email = z.string().trim().toLowerCase().email('E-mail inválido.').max(254);
export const id = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9._-]+$/, 'Identificador inválido.');

export const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().max(2000).optional()
});

/** Valida o objeto e, em caso de erro, lança ZodError (convertido em 400 pela camada HTTP). */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data);
}
