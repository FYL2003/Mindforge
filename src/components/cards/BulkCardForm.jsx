import React, { useMemo, useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

function splitOnFirst(text, sep) {
  const idx = text.indexOf(sep);
  if (idx === -1) return { front_text: text.trim(), back_text: '' };
  return { front_text: text.slice(0, idx).trim(), back_text: text.slice(idx + 1).trim() };
}

/**
 * Parse pasted text into card rows. The first `|` splits front from back.
 *
 *  - If the text contains a line that's exactly `---`, it's BLOCK mode: each
 *    block is one card and the back may span multiple lines (markdown).
 *  - Otherwise it's LINE mode: one card per non-empty line.
 *
 * Blank entries and rows with no front are dropped.
 */
function parseRows(text, sep = '|') {
  const blocks = /^---$/m.test(text)
    ? text.split(/^---$/m)                       // block mode: multi-line backs
    : text.split('\n');                          // line mode: one card per line
  return blocks
    .map((block) => splitOnFirst(block.trim(), sep))
    .filter((row) => row.front_text);
}

/**
 * Drop duplicate cards by normalized front (trimmed, lowercased): repeats within
 * the batch and fronts already present in the deck (`existingFronts`). First wins.
 */
function dedupe(rows, existingFronts) {
  const seen = new Set(existingFronts);
  const unique = [];
  let dupes = 0;
  for (const r of rows) {
    const key = r.front_text.trim().toLowerCase();
    if (seen.has(key)) { dupes += 1; continue; }
    seen.add(key);
    unique.push(r);
  }
  return { unique, dupes };
}

export default function BulkCardForm({ onSubmit, onCancel, isLoading, existingFronts }) {
  const [text, setText] = useState('');
  const rows = useMemo(() => parseRows(text), [text]);
  const { unique, dupes } = useMemo(
    () => dedupe(rows, existingFronts ?? new Set()),
    [rows, existingFronts]
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (unique.length === 0) return;
    onSubmit(unique);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="bulk">
          <code className="text-xs">front | back</code>, one card per line — or separate cards
          with a line of <code className="text-xs">---</code> for multi-line / markdown backs
        </Label>
        <Textarea
          id="bulk"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'capital of France | Paris\n2 + 2 | 4\n\n— or, for rich backs —\n\nrebellion | ### Rebellion\n\n**Meaning** ...\n---\ntherewith | ### Therewith\n\n**Meaning** ...'}
          className="resize-y font-mono text-sm min-h-[200px]"
          rows={10}
        />
        <p className="text-xs text-muted-foreground">
          {rows.length > 0
            ? `${unique.length} card${unique.length !== 1 ? 's' : ''} will be added.${dupes > 0 ? ` ${dupes} duplicate${dupes !== 1 ? 's' : ''} skipped.` : ''}`
            : 'The first "|" splits front from back. Use a line of "---" between cards to allow multi-line backs.'}
        </p>
      </div>

      <div className="flex gap-3 justify-end">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        )}
        <Button type="submit" disabled={isLoading || unique.length === 0}>
          {isLoading ? 'Adding…' : `Add ${unique.length || ''} card${unique.length !== 1 ? 's' : ''}`}
        </Button>
      </div>
    </form>
  );
}
