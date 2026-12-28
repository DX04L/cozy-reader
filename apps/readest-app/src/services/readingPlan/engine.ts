/**
 * Reading plans (Cozy Reader).
 *
 * A plan file says what to read and in which portions; it holds no dates. Each
 * person's own plan adds the dates and the chapters checked off, so one file
 * serves people who start at different times. A portion is never divided:
 * choosing dates only decides which portions fall on which day.
 *
 * Pure functions only: no storage, no DOM.
 */
import {
  BIBLE_BOOK_CODES,
  BIBLE_BOOK_NAMES,
  chapterCount,
  type VerseRef,
} from '@/services/bible/translations';

export interface PlanFile {
  format: 'cozy-plan/1';
  id: string;
  /** Raised when the portions change. People who started keep their revision. */
  revision: number;
  title: string;
  description?: string;
  /** Each day is a list of passages such as `GEN.43-EXO.6` or `PSA.23`. */
  sections: { title: string; days: string[][] }[];
}

/** One day's worth of the plan file. */
export interface Portion {
  index: number;
  section: number;
  /** Chapters in reading order, e.g. `GEN.1`. */
  chapters: string[];
}

/** A group reading the same plan together. */
export interface PlanEvent {
  id: string;
  name: string;
  /** Who invited, as they call themselves. */
  host: string;
  /** The event's own dates. Its readers may start earlier or later. */
  startDate: string;
  endDate: string;
  restDays: number[];
}

export interface MyPlan {
  id: string;
  /** The plan as it was when it was started. */
  file: PlanFile;
  /** Local dates, YYYY-MM-DD. */
  startDate: string;
  endDate: string;
  /** Days without reading: 0 is Sunday. */
  restDays: number[];
  /** Daily reminder time, HH:MM (local). */
  remindTime: string;
  /** `portion:chapter` -> ISO time it was checked off. */
  done: Record<string, string>;
  /** The portions still unread when the reader last caught up, spread out again from that date. */
  catchUp?: { from: string; portions: number[] };
  /** Checked off once and then taken back: `portion:chapter` -> ISO time of that. */
  undone?: Record<string, string>;
  createdAt: string;
  /** When anything but the check marks changed last. */
  changedAt?: string;
  /** Set on a deleted plan, which stays until every device knows. */
  removedAt?: string;
  /** Set for a plan read together with others. */
  event?: PlanEvent;
  /** The event was started here, so its name and dates can be changed here. */
  hosting?: boolean;
}

export interface PlanDay {
  /** 1-based number among the plan's reading days. */
  number: number;
  date: string;
  portions: Portion[];
}

export interface PlanStatus {
  chaptersDone: number;
  chapters: number;
  portionsDone: number;
  percent: number;
  /** Past days that are not finished. */
  daysBehind: number;
  /** Index into the days: today's while it is unfinished, else the first unfinished; -1 when done. */
  next: number;
  finished: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const toLocalDate = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseLocalDate = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
};

export const addDays = (date: string, days: number): string => {
  const d = parseLocalDate(date);
  d.setDate(d.getDate() + days);
  return toLocalDate(d);
};

export const daysBetween = (from: string, to: string): number =>
  Math.round((parseLocalDate(to).getTime() - parseLocalDate(from).getTime()) / 86_400_000);

const ALL_CHAPTERS = BIBLE_BOOK_CODES.flatMap((code, book) =>
  Array.from({ length: chapterCount(book) }, (_, i) => `${code}.${i + 1}`),
);
const CHAPTER_INDEX = new Map(ALL_CHAPTERS.map((id, i) => [id, i]));

/** The chapters of a passage such as `GEN.43-EXO.6`. */
export const expandPassage = (passage: string): string[] => {
  const [from = '', to = from] = passage.split('-');
  const start = CHAPTER_INDEX.get(from);
  const end = CHAPTER_INDEX.get(to);
  if (start === undefined || end === undefined || end < start)
    throw new Error(`Unknown passage: ${passage}`);
  return ALL_CHAPTERS.slice(start, end + 1);
};

const portionCache = new WeakMap<PlanFile, Portion[]>();

export const getPortions = (file: PlanFile): Portion[] => {
  let portions = portionCache.get(file);
  if (!portions) {
    portions = file.sections
      .flatMap(({ days }, section) =>
        days.map((passages) => ({ section, chapters: passages.flatMap(expandPassage) })),
      )
      .map((portion, index) => ({ ...portion, index }));
    portionCache.set(file, portions);
  }
  return portions;
};

export const chapterRef = (id: string): VerseRef => {
  const [code = '', chapter] = id.split('.');
  return { book: BIBLE_BOOK_CODES.indexOf(code), chapter: Number(chapter), verse: 0 };
};

export const chapterLabel = (id: string, lang: 'zh' | 'en'): string => {
  const { book, chapter } = chapterRef(id);
  return `${BIBLE_BOOK_NAMES[lang][book]} ${chapter}`;
};

/** Readable range: `創世記 1–3`, `創世記 50 – 出埃及記 2`, `詩篇 23`. */
export const chaptersLabel = (chapters: string[], lang: 'zh' | 'en'): string => {
  const runs: [string, string][] = [];
  for (const id of chapters) {
    const run = runs.at(-1);
    if (run && CHAPTER_INDEX.get(id) === CHAPTER_INDEX.get(run[1])! + 1) run[1] = id;
    else runs.push([id, id]);
  }
  return runs
    .map(([from, to]) => {
      if (from === to) return chapterLabel(from, lang);
      const [a, b] = [chapterRef(from), chapterRef(to)];
      return a.book === b.book
        ? `${chapterLabel(from, lang)}–${b.chapter}`
        : `${chapterLabel(from, lang)} – ${chapterLabel(to, lang)}`;
    })
    .join(lang === 'zh' ? '、' : ', ');
};

/** The reading days of a period. A choice that leaves none is ignored. */
export const readingDates = (from: string, to: string, restDays: number[]): string[] => {
  const all = Array.from({ length: Math.max(0, daysBetween(from, to)) + 1 }, (_, i) =>
    addDays(from, i),
  );
  const kept = all.filter((date) => !restDays.includes(parseLocalDate(date).getDay()));
  return kept.length ? kept : all;
};

/**
 * The date of each of `count` portions: the first and last dates are used, the rest evenly.
 * Days with an extra portion fall between them, so that no plan starts with a double day
 * when it can be helped.
 */
export const spread = (count: number, dates: string[]): string[] =>
  Array.from({ length: count }, (_, i) =>
    count <= dates.length
      ? dates[count === 1 ? 0 : Math.round((i * (dates.length - 1)) / (count - 1))]!
      : dates[Math.floor(((2 * i + 1) * dates.length) / (2 * count))]!,
  );

type Dates = Pick<MyPlan, 'startDate' | 'endDate' | 'restDays' | 'catchUp'>;

export const buildDays = (portions: Portion[], plan: Dates): PlanDay[] => {
  const { startDate, endDate, restDays, catchUp } = plan;
  const dates = spread(portions.length, readingDates(startDate, endDate, restDays));
  if (catchUp) {
    const later = spread(catchUp.portions.length, readingDates(catchUp.from, endDate, restDays));
    catchUp.portions.forEach((portion, i) => {
      dates[portion] = later[i]!;
    });
  }
  const byDate = new Map<string, Portion[]>();
  for (const portion of portions) {
    const date = dates[portion.index]!;
    byDate.set(date, [...(byDate.get(date) ?? []), portion]);
  }
  return [...byDate]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items], i) => ({ number: i + 1, date, portions: items }));
};

export const doneKey = (portion: Portion, chapter: string) => `${portion.index}:${chapter}`;

export const isPortionDone = (plan: Pick<MyPlan, 'done'>, portion: Portion) =>
  portion.chapters.every((chapter) => plan.done[doneKey(portion, chapter)]);

export const isDayDone = (plan: Pick<MyPlan, 'done'>, day: PlanDay) =>
  day.portions.every((portion) => isPortionDone(plan, portion));

export const getPlanStatus = (plan: MyPlan, days: PlanDay[], today: string): PlanStatus => {
  const portions = getPortions(plan.file);
  const chapters = portions.reduce((sum, p) => sum + p.chapters.length, 0);
  const chaptersDone = portions.reduce(
    (sum, p) => sum + p.chapters.filter((c) => plan.done[doneKey(p, c)]).length,
    0,
  );
  const unfinished = (day: PlanDay) => !isDayDone(plan, day);
  const current = days.findIndex((day) => day.date === today && unfinished(day));
  return {
    chaptersDone,
    chapters,
    portionsDone: portions.filter((p) => isPortionDone(plan, p)).length,
    // A plan with chapters left never shows as complete.
    percent: Math.floor((chaptersDone / chapters) * 100),
    daysBehind: days.filter((day) => day.date < today && unfinished(day)).length,
    next: current >= 0 ? current : days.findIndex(unfinished),
    finished: chaptersDone === chapters,
  };
};

/**
 * Spreads what is still unread over the days left, from today. What is checked
 * off stays as it is. After the end date, the end moves to a portion a day.
 */
export const catchUpPlan = (plan: MyPlan, today: string): MyPlan => {
  const portions = getPortions(plan.file)
    .filter((portion) => !isPortionDone(plan, portion))
    .map((portion) => portion.index);
  if (!portions.length) return plan;
  const endDate = plan.endDate < today ? addDays(today, portions.length - 1) : plan.endDate;
  return { ...plan, endDate, catchUp: { from: today, portions } };
};

const icsEscape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

export interface CalendarText {
  /** The title of a day's event. */
  summary: (day: PlanDay) => string;
}

/**
 * iCalendar file with one timed event per reading day and a reminder at the
 * event time. Calendar apps deliver the reminders, so they work even when the
 * reader is closed. Times are floating local time.
 */
export const buildPlanICS = (
  plan: MyPlan,
  days: PlanDay[],
  { summary }: CalendarText,
  appUrl?: string,
): string => {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const time = `${plan.remindTime.replace(':', '')}00`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cozy Reader//Reading Plan//ZH',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${icsEscape(plan.file.title)}`,
  ];
  for (const day of days) {
    const text = icsEscape(summary(day));
    lines.push(
      'BEGIN:VEVENT',
      `UID:${plan.id}-d${day.number - 1}@cozy-reader`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${day.date.replace(/-/g, '')}T${time}`,
      'DURATION:PT30M',
      `SUMMARY:${text}`,
      ...(appUrl ? [`URL:${appUrl}`] : []),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${text}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
};
