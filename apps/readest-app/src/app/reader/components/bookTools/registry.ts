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

export interface BookToolChoice {
  kind: 'choice';
  id: string;
  title: string;
  value: string;
  options: BookToolOption[];
  onSelect: (value: string) => void;
}

export type BookToolSection =
  | BookToolChoice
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
  /** What the menu button says for this book instead of the label. A React hook. */
  useMenuText?: (bookKey: string) => string | undefined;
  /** Takes the place of the book's title in the header. */
  Heading?: React.FC<{ bookKey: string }>;
  /** Choices about how the text is set out, for the display panel. A React hook. */
  useDisplaySections?: (bookKey: string) => BookToolChoice[];
  /** A page about the book, linked from its details. */
  aboutLink?: { label: string; href: string };
  /** The contents have an order of their own, so sorting them by page is not offered. */
  hasFixedContents?: boolean;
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
