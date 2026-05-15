'use client';

/**
 * TagsCell — read-mostly tag chip list, with optional inline edit.
 *
 * When `editable=false` (the default for table rows), it just renders
 * pills. When `editable=true`, hitting Enter on the input commits a new
 * tag and clicking a pill's X removes it.
 */
import { useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

interface TagsCellProps {
  tags: string[];
  editable?: boolean;
  onChange?: (next: string[]) => void;
}

export function TagsCell({ tags, editable = false, onChange }: TagsCellProps) {
  const [draft, setDraft] = useState('');

  function commit(next: string[]) {
    onChange?.(Array.from(new Set(next.map((t) => t.trim()).filter(Boolean))));
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' && e.key !== ',') return;
    e.preventDefault();
    const v = draft.trim();
    if (!v) return;
    commit([...tags, v]);
    setDraft('');
  }

  function remove(tag: string) {
    commit(tags.filter((t) => t !== tag));
  }

  if (!editable) {
    if (tags.length === 0) {
      return <span className="text-xs text-muted-foreground">—</span>;
    }
    return (
      <div className="flex flex-wrap items-center gap-1">
        {tags.slice(0, 3).map((tag) => (
          <Badge key={tag} variant="secondary" className="text-xs">
            {tag}
          </Badge>
        ))}
        {tags.length > 3 && (
          <span className="text-xs text-muted-foreground">
            +{tags.length - 3}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        {tags.length === 0 ? (
          <span className="text-xs text-muted-foreground">No tags yet</span>
        ) : (
          tags.map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              className="flex items-center gap-1 text-xs"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => remove(tag)}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </Badge>
          ))
        )}
      </div>
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKey}
        placeholder="Add tag (press Enter)"
        className="h-8 text-xs"
      />
    </div>
  );
}
