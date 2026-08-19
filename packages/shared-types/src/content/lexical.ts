import { z } from 'zod';

const safeUrl = z
  .string()
  .min(1)
  .refine(
    (url) => /^(https?:\/\/|mailto:|tel:|\/)/i.test(url),
    'link url must be http(s), mailto, tel, or site-relative',
  );

const textNode = z.object({
  type: z.literal('text'),
  version: z.number().int(),
  text: z.string(),
  format: z.number().int().min(0).max(63).default(0),
});

const lineBreakNode = z.object({
  type: z.literal('linebreak'),
  version: z.number().int(),
});

type InlineNode =
  | z.infer<typeof textNode>
  | z.infer<typeof lineBreakNode>
  | { type: 'link'; version: number; url: string; children: InlineNode[] };

const linkNode: z.ZodType<Extract<InlineNode, { type: 'link' }>> = z.lazy(() =>
  z.object({
    type: z.literal('link'),
    version: z.number().int(),
    url: safeUrl,
    children: z.array(inlineNode),
  }),
);

const inlineNode: z.ZodType<InlineNode> = z.lazy(() =>
  z.union([textNode, lineBreakNode, linkNode]),
);

const paragraphNode = z.object({
  type: z.literal('paragraph'),
  version: z.number().int(),
  children: z.array(inlineNode),
});

const headingNode = z.object({
  type: z.literal('heading'),
  version: z.number().int(),
  tag: z.enum(['h2', 'h3', 'h4']),
  children: z.array(inlineNode),
});

const quoteNode = z.object({
  type: z.literal('quote'),
  version: z.number().int(),
  children: z.array(inlineNode),
});

const listItemNode = z.object({
  type: z.literal('listitem'),
  version: z.number().int(),
  value: z.number().int().optional(),
  children: z.array(inlineNode),
});

const listNode = z.object({
  type: z.literal('list'),
  version: z.number().int(),
  listType: z.enum(['bullet', 'number']),
  children: z.array(listItemNode),
});

const blockNode = z.union([paragraphNode, headingNode, quoteNode, listNode]);

export const lexicalDocSchema = z.object({
  root: z.object({
    type: z.literal('root'),
    version: z.number().int(),
    children: z.array(blockNode),
  }),
});

export type LexicalDoc = z.infer<typeof lexicalDocSchema>;
export type LexicalBlockNode = z.infer<typeof blockNode>;
export type LexicalInlineNode = InlineNode;

export const emptyLexicalDoc: LexicalDoc = {
  root: { type: 'root', version: 1, children: [] },
};

export const LEXICAL_FORMAT = {
  bold: 1,
  italic: 2,
  strikethrough: 4,
  underline: 8,
  code: 16,
  subscript: 32,
} as const;
