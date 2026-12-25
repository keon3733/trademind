import { Fragment } from 'react';
import { parseMarkdown, type Inline } from '../lib/markdown';

function Inl({ nodes }: { nodes: Inline[] }) {
  return <>{nodes.map((n, i) => {
    if (n.t === 'bold') return <strong key={i} className="font-semibold text-fg">{n.v}</strong>;
    if (n.t === 'code') return <code key={i} className="rounded bg-surface2 px-1 py-0.5 text-[0.85em]">{n.v}</code>;
    if (n.t === 'link') return <a key={i} href={n.href} className="text-brand underline" rel="noopener noreferrer" target={n.href.startsWith('http') ? '_blank' : undefined}>{n.v}</a>;
    return <Fragment key={i}>{n.v}</Fragment>;
  })}</>;
}

/** Renders Markdown as React elements (no innerHTML). */
export function Markdown({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-muted">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': return b.level === 1
            ? <h1 key={i} className="text-2xl font-semibold tracking-tight text-fg">{<Inl nodes={b.inline} />}</h1>
            : b.level === 2
              ? <h2 key={i} className="pt-4 text-base font-semibold text-fg">{<Inl nodes={b.inline} />}</h2>
              : <h3 key={i} className="pt-2 text-sm font-semibold text-fg">{<Inl nodes={b.inline} />}</h3>;
          case 'p': return <p key={i}><Inl nodes={b.inline} /></p>;
          case 'ul': return <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((it, j) => <li key={j}><Inl nodes={it} /></li>)}</ul>;
          case 'quote': return <blockquote key={i} className="rounded-lg border-l-4 border-brand bg-brand/5 px-4 py-2"><Inl nodes={b.inline} /></blockquote>;
          case 'code': return <pre key={i} className="overflow-x-auto rounded-lg bg-surface2 p-3 text-xs">{b.v}</pre>;
          case 'hr': return <hr key={i} className="border-line" />;
          case 'table': return (
            <div key={i} className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead><tr>{b.head.map((c, j) => <th key={j} className="border-b border-line py-2 pr-4 font-medium text-fg"><Inl nodes={c} /></th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} className="border-b border-line py-2 pr-4 align-top"><Inl nodes={c} /></td>)}</tr>)}</tbody>
            </table></div>);
        }
      })}
    </div>
  );
}
