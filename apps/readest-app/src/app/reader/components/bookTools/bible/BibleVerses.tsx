import clsx from 'clsx';
import type { BibleChapterData, BibleTranslation } from '@/services/bible/translations';

export type VerseRow = BibleChapterData['v'][number];

export const groupVerses = <T extends VerseRow>(rows: T[], paragraphs: boolean): T[][] => {
  if (!paragraphs) return rows.map((row) => [row]);
  const groups: T[][] = [];
  for (const row of rows) {
    const paragraph = groups.at(-1);
    if (!paragraph || row[3]) groups.push([row]);
    else paragraph.push(row);
  }
  return groups;
};

export const bibleTextClass = (translation: BibleTranslation) =>
  translation.direction === 'rtl' ? 'font-serif' : undefined;

export function BibleVerses({
  chapter,
  translation,
  paragraphs,
  highlighted,
}: {
  chapter: BibleChapterData;
  translation: BibleTranslation;
  paragraphs: boolean;
  highlighted?: number;
}) {
  return (
    <div
      lang={translation.lang}
      dir={translation.direction ?? 'ltr'}
      className={bibleTextClass(translation)}
    >
      {chapter.d && <p className='text-base-content/70 mb-3 text-base italic'>{chapter.d}</p>}
      {groupVerses(chapter.v, paragraphs).map((group) => (
        <p key={group[0]![0]} className={paragraphs ? 'mb-4 indent-8' : 'mb-2'}>
          {group.map(([number, label, text], i) => (
            <span key={number}>
              {i > 0 && !translation.lang.startsWith('zh') ? ' ' : ''}
              <span
                data-verse={number}
                className={clsx(highlighted === number && 'bg-base-300 rounded-sm')}
              >
                <sup className='text-base-content/60 me-1 text-[0.65em]'>{label}</sup>
                {text}
              </span>
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
