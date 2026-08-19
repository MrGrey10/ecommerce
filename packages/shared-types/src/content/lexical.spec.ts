import { lexicalDocSchema } from './lexical';

const doc = (children: unknown[]) => ({
  root: { type: 'root', version: 1, children },
});

const text = (text: string, format = 0) => ({ type: 'text', version: 1, text, format });

describe('lexicalDocSchema', () => {
  it('accepts a paragraph of text', () => {
    expect(lexicalDocSchema.safeParse(doc([{ type: 'paragraph', version: 1, children: [text('hello')] }])).success).toBe(
      true,
    );
  });

  it('accepts headings, lists, quotes and links', () => {
    const rich = doc([
      { type: 'heading', version: 1, tag: 'h2', children: [text('Care')] },
      {
        type: 'list',
        version: 1,
        listType: 'bullet',
        children: [{ type: 'listitem', version: 1, value: 1, children: [text('Keep dry')] }],
      },
      { type: 'quote', version: 1, children: [text('Handmade in Kyiv')] },
      {
        type: 'paragraph',
        version: 1,
        children: [{ type: 'link', version: 1, url: 'https://artmento.com', children: [text('shop')] }],
      },
    ]);

    expect(lexicalDocSchema.safeParse(rich).success).toBe(true);
  });

  it('accepts an empty document', () => {
    expect(lexicalDocSchema.safeParse(doc([])).success).toBe(true);
  });

  it('rejects an unknown node type, so a future editor cannot smuggle html in', () => {
    expect(lexicalDocSchema.safeParse(doc([{ type: 'iframe', version: 1, src: 'x' }])).success).toBe(false);
  });

  it('rejects a javascript: link url', () => {
    const bad = doc([
      {
        type: 'paragraph',
        version: 1,
        children: [{ type: 'link', version: 1, url: 'javascript:alert(1)', children: [text('x')] }],
      },
    ]);

    expect(lexicalDocSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects a heading tag we do not render', () => {
    expect(
      lexicalDocSchema.safeParse(doc([{ type: 'heading', version: 1, tag: 'h6', children: [text('x')] }])).success,
    ).toBe(false);
  });

  it('rejects a document without a root', () => {
    expect(lexicalDocSchema.safeParse({ children: [] }).success).toBe(false);
  });

  it('rejects a nested unknown node deep in the tree', () => {
    const bad = doc([
      { type: 'paragraph', version: 1, children: [{ type: 'script', version: 1, children: [] }] },
    ]);

    expect(lexicalDocSchema.safeParse(bad).success).toBe(false);
  });
});
