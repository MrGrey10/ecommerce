import type { ReactNode } from 'react';
import {
  LEXICAL_FORMAT,
  lexicalDocSchema,
  type LexicalBlockNode,
  type LexicalDoc,
  type LexicalInlineNode,
} from '@art-mento/shared-types';

export class UnrenderableRichTextError extends Error {
  constructor(reason: string) {
    super(`rich text cannot be rendered: ${reason}`);
    this.name = 'UnrenderableRichTextError';
  }
}

const isExternal = (url: string): boolean => /^https?:\/\//i.test(url);

const withFormat = (value: string, format: number, key: string): ReactNode => {
  let node: ReactNode = value;

  if (format & LEXICAL_FORMAT.code) {
    node = <code>{node}</code>;
  }
  if (format & LEXICAL_FORMAT.strikethrough) {
    node = <s>{node}</s>;
  }
  if (format & LEXICAL_FORMAT.underline) {
    node = <u>{node}</u>;
  }
  if (format & LEXICAL_FORMAT.italic) {
    node = <em>{node}</em>;
  }
  if (format & LEXICAL_FORMAT.bold) {
    node = <strong>{node}</strong>;
  }

  return <span key={key}>{node}</span>;
};

const renderInline = (nodes: LexicalInlineNode[], keyPrefix: string): ReactNode[] =>
  nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;

    if (node.type === 'text') {
      return node.format === 0 ? node.text : withFormat(node.text, node.format, key);
    }

    if (node.type === 'linebreak') {
      return <br key={key} />;
    }

    return (
      <a
        key={key}
        href={node.url}
        {...(isExternal(node.url)
          ? { rel: 'nofollow noopener noreferrer', target: '_blank' }
          : {})}
      >
        {renderInline(node.children, key)}
      </a>
    );
  });

const renderBlock = (node: LexicalBlockNode, index: number): ReactNode => {
  const key = `block-${index}`;

  if (node.type === 'paragraph') {
    return <p key={key}>{renderInline(node.children, key)}</p>;
  }

  if (node.type === 'heading') {
    const Heading = node.tag;

    return <Heading key={key}>{renderInline(node.children, key)}</Heading>;
  }

  if (node.type === 'quote') {
    return <blockquote key={key}>{renderInline(node.children, key)}</blockquote>;
  }

  const List = node.listType === 'number' ? 'ol' : 'ul';

  return (
    <List key={key}>
      {node.children.map((item, itemIndex) => (
        <li key={`${key}-${itemIndex}`}>{renderInline(item.children, `${key}-${itemIndex}`)}</li>
      ))}
    </List>
  );
};

export function RichText({ doc }: { doc?: LexicalDoc | null }): ReactNode {
  if (!doc) {
    return null;
  }

  const parsed = lexicalDocSchema.safeParse(doc);

  if (!parsed.success) {
    throw new UnrenderableRichTextError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; '),
    );
  }

  return <>{parsed.data.root.children.map(renderBlock)}</>;
}
