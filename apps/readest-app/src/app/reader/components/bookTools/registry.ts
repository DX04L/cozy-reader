import type React from 'react';
import type { IconType } from 'react-icons';

/**
 * Book-specific tools: a book type (the Bible today; dictionaries, comics or
 * textbooks later) registers one provider, and the reader shows its menu in
 * the header and its pane beside the book. Nothing here knows about any one
 * book type.
 */

export interface BookToolOption {
  value: string;
  label: string;
  disabled?: boolean;
  description?: string;
}

export type BookToolSection =
  | {
      kind: 'choice';
      id: string;
      title: string;
      value: string;
      options: BookToolOption[];
      onSelect: (value: string) => void;
    }
  | { kind: 'action'; id: string; label: string; toggled?: boolean; onClick: () => void };

export interface BookToolMatchInput {
  identifier?: string;
  title?: string;
}

export interface BookToolProvider {
  id: string;
  /** Header button label (translated by the caller's t()). */
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
  match: (book: BookToolMatchInput) => boolean;
  /** Menu sections for this book. A React hook: called on every render. */
  useSections: (bookKey: string) => BookToolSection[];
  /** Side effects while the book is open (styles, listeners). A React hook. */
  useBookEffects?: (bookKey: string) => void;
  /** A tool this book type adds to the text selection menu. */
  selectionTool?: {
    label: string;
    Icon: IconType;
    /** Null when the tool can't use the selection. */
    prepare: (bookKey: string, parts: { index: number; range: Range }[]) => (() => void) | null;
  };
  /** Optional pane beside the book; renders null while closed. */
  Pane?: React.FC<{ bookKey: string }>;
}

const providers: BookToolProvider[] = [];

export const registerBookTools = (provider: BookToolProvider) => {
  if (!providers.some((p) => p.id === provider.id)) providers.push(provider);
};

export const getBookToolProvider = (book: BookToolMatchInput | null | undefined) =>
  book ? (providers.find((p) => p.match(book)) ?? null) : null;
