'use client';

import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { ListItemNode, ListNode, INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND } from '@lexical/list';
import { LinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link';
import { $setBlocksType } from '@lexical/selection';
import { $createHeadingNode, $createQuoteNode } from '@lexical/rich-text';
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  FORMAT_TEXT_COMMAND,
  type EditorState,
  type ElementNode,
  type LexicalEditor,
} from 'lexical';
import { lexicalDocSchema, type FieldErrors, type LexicalDoc } from '@art-mento/shared-types';
import { FieldError, errorProps } from './field-error';

const THEME = {
  paragraph: 'mb-3',
  heading: { h2: 'font-display text-2xl mt-4 mb-2', h3: 'font-display text-xl mt-3 mb-2', h4: 'font-medium mt-3 mb-2' },
  quote: 'border-l-2 border-ink-300 pl-4 italic text-ink-600 my-3',
  list: { ul: 'list-disc pl-6 mb-3', ol: 'list-decimal pl-6 mb-3', listitem: 'mb-1' },
  text: { bold: 'font-semibold', italic: 'italic', strikethrough: 'line-through', code: 'font-mono text-sm' },
  link: 'text-gold-500 underline',
};

function Toolbar() {
  const [editor] = useLexicalComposerContext();

  const block = (create: () => ElementNode) => {
    editor.update(() => {
      const selection = $getSelection();

      if ($isRangeSelection(selection)) {
        $setBlocksType(selection, create);
      }
    });
  };

  const buttonClass = 'rounded-sm border border-ink-300 px-2 py-1 type-micro hover:border-ink-900';

  return (
    <div className="flex flex-wrap gap-1 border-b border-ink-300/60 pb-2">
      <button type="button" className={buttonClass} onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')}>
        bold
      </button>
      <button type="button" className={buttonClass} onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}>
        italic
      </button>
      <button type="button" className={buttonClass} onClick={() => block(() => $createParagraphNode())}>
        text
      </button>
      <button type="button" className={buttonClass} onClick={() => block(() => $createHeadingNode('h2'))}>
        h2
      </button>
      <button type="button" className={buttonClass} onClick={() => block(() => $createHeadingNode('h3'))}>
        h3
      </button>
      <button type="button" className={buttonClass} onClick={() => block(() => $createQuoteNode())}>
        quote
      </button>
      <button
        type="button"
        className={buttonClass}
        onClick={() => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)}
      >
        bullets
      </button>
      <button
        type="button"
        className={buttonClass}
        onClick={() => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)}
      >
        numbers
      </button>
      <button
        type="button"
        className={buttonClass}
        onClick={() => {
          const url = window.prompt('Link url');

          if (url) {
            editor.dispatchCommand(TOGGLE_LINK_COMMAND, url);
          }
        }}
      >
        link
      </button>
    </div>
  );
}

interface Props {
  label: string;
  value?: LexicalDoc | null;
  onChange: (doc: LexicalDoc | null) => void;
  errors?: FieldErrors;
  path?: string;
}

export function RichTextField({ label, value, onChange, errors = {}, path = '' }: Props) {
  const initialConfig = {
    namespace: label,
    theme: THEME,
    nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode, LinkNode],
    editorState: value ? JSON.stringify(value) : undefined,
    onError: (error: Error) => {
      throw error;
    },
  };

  const handleChange = (editorState: EditorState, editor: LexicalEditor) => {
    editorState.read(() => {
      const empty = $getRoot().getTextContent().trim().length === 0;

      if (empty) {
        onChange(null);

        return;
      }

      const parsed = lexicalDocSchema.safeParse(editor.toJSON().editorState);

      onChange(parsed.success ? parsed.data : null);
    });
  };

  return (
    <div>
      <span className="type-micro text-ink-600">{label}</span>
      <div className="mt-2 rounded-sm border border-ink-300 px-3 py-2 focus-within:border-ink-900">
        <LexicalComposer initialConfig={initialConfig}>
          <Toolbar />
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                className="mt-2 min-h-24 outline-none"
                aria-label={label}
                {...errorProps(errors, path)}
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
          <HistoryPlugin />
          <ListPlugin />
          <LinkPlugin />
          <OnChangePlugin onChange={handleChange} />
        </LexicalComposer>
      </div>
      <FieldError errors={errors} path={path} />
    </div>
  );
}
