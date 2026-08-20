import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LEXICAL_FORMAT, emptyLexicalDoc, type LexicalDoc } from '@art-mento/shared-types';
import { RichText } from './serializer';

const render = (doc: unknown) => renderToStaticMarkup(<RichText doc={doc as LexicalDoc} />);

const doc = (children: unknown[]) => ({ root: { type: 'root', version: 1, children } });
const text = (value: string, format = 0) => ({ type: 'text', version: 1, text: value, format });

describe('RichText', () => {
  it('renders a paragraph', () => {
    expect(render(doc([{ type: 'paragraph', version: 1, children: [text('Каблучка')] }]))).toBe(
      '<p>Каблучка</p>',
    );
  });

  it('renders headings at the level the editor chose', () => {
    const markup = render(
      doc([
        { type: 'heading', version: 1, tag: 'h2', children: [text('Care')] },
        { type: 'heading', version: 1, tag: 'h3', children: [text('Storage')] },
      ]),
    );

    expect(markup).toContain('<h2>Care</h2>');
    expect(markup).toContain('<h3>Storage</h3>');
  });

  it('renders bold, italic, strikethrough and code from the format bitmask', () => {
    const markup = render(
      doc([
        {
          type: 'paragraph',
          version: 1,
          children: [
            text('bold', LEXICAL_FORMAT.bold),
            text('italic', LEXICAL_FORMAT.italic),
            text('gone', LEXICAL_FORMAT.strikethrough),
            text('sku', LEXICAL_FORMAT.code),
          ],
        },
      ]),
    );

    expect(markup).toContain('<strong>bold</strong>');
    expect(markup).toContain('<em>italic</em>');
    expect(markup).toContain('<s>gone</s>');
    expect(markup).toContain('<code>sku</code>');
  });

  it('nests combined formats', () => {
    const markup = render(
      doc([
        {
          type: 'paragraph',
          version: 1,
          children: [text('both', LEXICAL_FORMAT.bold | LEXICAL_FORMAT.italic)],
        },
      ]),
    );

    expect(markup).toMatch(/<strong><em>both<\/em><\/strong>|<em><strong>both<\/strong><\/em>/);
  });

  it('renders bullet and numbered lists', () => {
    const markup = render(
      doc([
        {
          type: 'list',
          version: 1,
          listType: 'bullet',
          children: [{ type: 'listitem', version: 1, value: 1, children: [text('Keep dry')] }],
        },
        {
          type: 'list',
          version: 1,
          listType: 'number',
          children: [{ type: 'listitem', version: 1, value: 1, children: [text('Polish')] }],
        },
      ]),
    );

    expect(markup).toContain('<ul><li>Keep dry</li></ul>');
    expect(markup).toContain('<ol><li>Polish</li></ol>');
  });

  it('renders a quote', () => {
    expect(render(doc([{ type: 'quote', version: 1, children: [text('Handmade')] }]))).toBe(
      '<blockquote>Handmade</blockquote>',
    );
  });

  it('renders a line break', () => {
    const markup = render(
      doc([{ type: 'paragraph', version: 1, children: [text('a'), { type: 'linebreak', version: 1 }, text('b')] }]),
    );

    expect(markup).toBe('<p>a<br/>b</p>');
  });

  it('marks an external link nofollow and opens it safely', () => {
    const markup = render(
      doc([
        {
          type: 'paragraph',
          version: 1,
          children: [
            { type: 'link', version: 1, url: 'https://example.com', children: [text('shop')] },
          ],
        },
      ]),
    );

    expect(markup).toContain('rel="nofollow noopener noreferrer"');
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('href="https://example.com"');
  });

  it('keeps an internal link in the same tab and without nofollow', () => {
    const markup = render(
      doc([
        {
          type: 'paragraph',
          version: 1,
          children: [{ type: 'link', version: 1, url: '/uk/shop', children: [text('shop')] }],
        },
      ]),
    );

    expect(markup).toContain('href="/uk/shop"');
    expect(markup).not.toContain('nofollow');
    expect(markup).not.toContain('target="_blank"');
  });

  it('renders nothing for an empty document', () => {
    expect(render(emptyLexicalDoc)).toBe('');
  });

  it('renders nothing when the document is missing', () => {
    expect(renderToStaticMarkup(<RichText doc={undefined} />)).toBe('');
  });

  it('refuses a document with a node it cannot render', () => {
    expect(() => render(doc([{ type: 'iframe', version: 1, src: 'https://evil.test' }]))).toThrow(
      /rich text/i,
    );
  });

  it('refuses a link url that is not http, mailto, tel or relative', () => {
    expect(() =>
      render(
        doc([
          {
            type: 'paragraph',
            version: 1,
            children: [
              { type: 'link', version: 1, url: 'javascript:alert(1)', children: [text('x')] },
            ],
          },
        ]),
      ),
    ).toThrow(/rich text/i);
  });
});
