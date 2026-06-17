import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

/**
 * Renders Markdown content with GFM support (tables, task lists, strikethrough).
 * Styled to match the app's design tokens.
 *
 * Props:
 *   content  {string}  Raw Markdown string
 *   className {string} Optional extra classes on the wrapper div
 */
export default function MarkdownContent({ content = '', className }) {
  if (!content.trim()) return null;

  return (
    <div className={cn('markdown-body', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Headings
          h1: ({ children }) => (
            <h1 className="text-xl font-bold mt-4 mb-2 font-heading">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-semibold mt-3 mb-1.5 font-heading">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold mt-2.5 mb-1 font-heading">{children}</h3>
          ),

          // Paragraphs — preserve whitespace intent
          p: ({ children }) => (
            <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>
          ),

          // Bold / Italic
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">{children}</strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,

          // Inline code
          code: ({ inline, children }) =>
            inline ? (
              <code className="px-1.5 py-0.5 rounded bg-muted text-[0.85em] font-mono text-foreground">
                {children}
              </code>
            ) : (
              <code>{children}</code>
            ),

          // Code block
          pre: ({ children }) => (
            <pre className="my-2 p-3 rounded-lg bg-muted overflow-x-auto text-sm font-mono leading-relaxed">
              {children}
            </pre>
          ),

          // Blockquote
          blockquote: ({ children }) => (
            <blockquote className="my-2 border-l-4 border-primary/40 pl-3 italic text-muted-foreground">
              {children}
            </blockquote>
          ),

          // Unordered list
          ul: ({ children }) => (
            <ul className="my-1.5 ml-4 list-disc space-y-0.5">{children}</ul>
          ),

          // Ordered list
          ol: ({ children }) => (
            <ol className="my-1.5 ml-4 list-decimal space-y-0.5">{children}</ol>
          ),

          li: ({ children }) => <li className="leading-relaxed">{children}</li>,

          // Horizontal rule
          hr: () => <hr className="my-3 border-border" />,

          // Links — open in new tab for safety
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2 hover:text-primary/80"
            >
              {children}
            </a>
          ),

          // GFM tables
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full text-sm border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-muted">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="border border-border px-3 py-1.5 font-semibold text-left">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border border-border px-3 py-1.5">{children}</td>
          ),

          // GFM task list checkboxes
          input: ({ type, checked }) =>
            type === 'checkbox' ? (
              <input
                type="checkbox"
                checked={checked}
                readOnly
                className="mr-1.5 align-middle accent-primary"
              />
            ) : null,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
