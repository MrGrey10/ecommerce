import { z } from 'zod';

export const localizedStringSchema = z.object({
  uk: z.string().trim().min(1),
  en: z.string().trim().min(1),
});

export const localizedTextSchema = z.object({
  uk: z.string().trim(),
  en: z.string().trim(),
});

export type LocalizedStringInput = z.infer<typeof localizedStringSchema>;
export type LocalizedText = z.infer<typeof localizedTextSchema>;
