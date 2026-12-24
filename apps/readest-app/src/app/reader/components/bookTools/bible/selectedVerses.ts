import type { VerseRef } from '@/services/bible/translations';

/** The verses of a Bible EPUB section that a text range touches, in reading order. */
export const selectedVerses = (sectionHref: string, range: Range): VerseRef[] => {
  const book = Number(sectionHref.match(/b(\d\d)\.xhtml/)?.[1] ?? 0) - 1;
  const doc = range.startContainer.ownerDocument;
  if (book < 0 || range.collapsed || !doc) return [];
  return Array.from(doc.querySelectorAll('span.v')).flatMap((verse) => {
    if (!range.intersectsNode(verse)) return [];
    // A range that only meets the edge of a verse holds none of its text.
    const text = doc.createRange();
    text.selectNodeContents(verse);
    const last = verse.lastChild;
    if (last?.nodeType === Node.TEXT_NODE) text.setEnd(last, last.nodeValue!.trimEnd().length);
    if (
      range.compareBoundaryPoints(Range.START_TO_END, text) <= 0 ||
      range.compareBoundaryPoints(Range.END_TO_START, text) >= 0
    )
      return [];
    // A merged row such as 16-17 holds an anchor for each further verse.
    return [verse, ...Array.from(verse.querySelectorAll('a[id]'))].flatMap(({ id }) => {
      const m = id.match(/^c(\d+)v(\d+)$/);
      return m ? [{ book, chapter: Number(m[1]), verse: Number(m[2]) }] : [];
    });
  });
};
