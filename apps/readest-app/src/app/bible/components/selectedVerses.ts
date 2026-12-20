/** Returns verse rows crossed by a noncollapsed text range, in reading order. */
export const selectedVerseNumbers = (article: HTMLElement, range: Range): number[] => {
  if (range.collapsed) return [];
  const end = range.cloneRange();
  end.collapse(false);
  const start = range.cloneRange();
  start.collapse(true);
  return Array.from(article.querySelectorAll<HTMLElement>('[data-verse]')).flatMap((verse) => {
    if (!range.intersectsNode(verse)) return [];
    const edge = verse.ownerDocument.createRange();
    edge.selectNodeContents(verse);
    const verseStart = edge.cloneRange();
    verseStart.collapse(true);
    edge.collapse(false);
    if (
      end.compareBoundaryPoints(Range.START_TO_START, verseStart) <= 0 ||
      start.compareBoundaryPoints(Range.START_TO_START, edge) >= 0
    )
      return [];
    return [Number(verse.dataset['verse'])];
  });
};
