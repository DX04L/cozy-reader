import { describe, expect, it } from 'vitest';
import {
  addDays,
  buildDays,
  buildPlanICS,
  catchUpPlan,
  chaptersLabel,
  doneKey,
  expandPassage,
  getPlanStatus,
  getPortions,
  type MyPlan,
  type PlanFile,
} from '@/services/readingPlan/engine';
import { PLAN_CATALOG } from '@/services/readingPlan/catalog';
import { chapterIn } from '@/services/readingPlan/passage';

const extreme = PLAN_CATALOG[0]!;
const small: PlanFile = {
  format: 'cozy-plan/1',
  id: 'small',
  revision: 1,
  title: '小計劃',
  sections: [
    { title: '甲', days: [['GEN.50-EXO.1'], ['PSA.23']] },
    { title: '乙', days: [['JUD.1', 'PSA.1-PSA.2'], ['REV.22']] },
  ],
};
const start = (file: PlanFile, over: Partial<MyPlan> = {}): MyPlan => ({
  id: 'p',
  file,
  startDate: '2027-02-01',
  endDate: addDays('2027-02-01', getPortions(file).length - 1),
  restDays: [],
  remindTime: '07:00',
  done: {},
  createdAt: '2027-01-01T00:00:00Z',
  ...over,
});
const read = (file: PlanFile, portions: number[]) =>
  Object.fromEntries(
    getPortions(file)
      .filter((p) => portions.includes(p.index))
      .flatMap((p) => p.chapters.map((c) => [doneKey(p, c), '2027-02-01T00:00:00Z'])),
  );
const daysOf = (plan: MyPlan) => buildDays(getPortions(plan.file), plan);
const outline = (plan: MyPlan) => daysOf(plan).map((d) => [d.date, d.portions.map((p) => p.index)]);

describe('the 89-day plan', () => {
  it('reads all 1189 chapters once, in 9 sections and 89 portions', () => {
    const portions = getPortions(extreme);
    const chapters = portions.flatMap((p) => p.chapters);
    expect(extreme.sections.map((s) => s.days.length)).toEqual([14, 9, 18, 13, 11, 6, 7, 9, 2]);
    expect(portions).toHaveLength(89);
    expect(chapters).toHaveLength(1189);
    expect(new Set(chapters).size).toBe(1189);
  });

  it('falls on the printed dates when started on 1 February 2027', () => {
    const days = daysOf(start(extreme));
    const on = (date: string) => days.find((d) => d.date === date)!.portions[0]!.chapters;
    expect(chaptersLabel(on('2027-02-04'), 'zh')).toBe('創世記 43 – 出埃及記 6');
    expect(chaptersLabel(on('2027-02-15'), 'zh')).toBe('馬太福音 1–13');
    expect(chaptersLabel(on('2027-04-30'), 'zh')).toBe('啟示錄 12–22');
    expect(days.at(-1)!.date).toBe('2027-04-30');
  });
});

describe('reading plan engine', () => {
  it('expands passages and refuses unknown or reversed ones', () => {
    expect(expandPassage('GEN.50-EXO.1')).toEqual(['GEN.50', 'EXO.1']);
    expect(expandPassage('PSA.23')).toEqual(['PSA.23']);
    for (const bad of ['GEN.51', 'XYZ.1', 'EXO.1-GEN.1', '']) {
      expect(() => expandPassage(bad)).toThrow('Unknown passage');
    }
  });

  it('labels separate passages of one day apart', () => {
    expect(chaptersLabel(getPortions(small)[2]!.chapters, 'zh')).toBe('猶大書 1、詩篇 1–2');
  });

  it('spreads portions from the first to the last date of a longer period', () => {
    expect(outline(start(small, { endDate: '2027-02-10' }))).toEqual([
      ['2027-02-01', [0]],
      ['2027-02-04', [1]],
      ['2027-02-07', [2]],
      ['2027-02-10', [3]],
    ]);
  });

  it('puts several whole portions on a day of a shorter period', () => {
    expect(outline(start(small, { endDate: '2027-02-02' }))).toEqual([
      ['2027-02-01', [0, 1]],
      ['2027-02-02', [2, 3]],
    ]);
  });

  it('uses every day once, and starts with one portion, when a few days are missing', () => {
    const days = daysOf(start(extreme, { endDate: '2027-04-28' }));
    expect(days).toHaveLength(87);
    expect(days[0]!.portions).toHaveLength(1);
    expect(Math.max(...days.map((d) => d.portions.length))).toBe(2);
  });

  it('leaves rest days free', () => {
    // 6 and 7 February 2027 are a weekend.
    const plan = start(small, { startDate: '2027-02-05', endDate: '2027-02-10', restDays: [0, 6] });
    expect(outline(plan).map(([date]) => date)).toEqual([
      '2027-02-05',
      '2027-02-08',
      '2027-02-09',
      '2027-02-10',
    ]);
  });

  it('counts chapters, and only unfinished past days as behind', () => {
    const done = read(small, [0]);
    const plan = start(small, { done: { ...done, '2:JUD.1': '2027-02-01T00:00:00Z' } });
    expect(getPlanStatus(plan, daysOf(plan), '2027-02-03')).toEqual({
      chapters: 7,
      chaptersDone: 3,
      portionsDone: 1,
      percent: 42,
      daysBehind: 1,
      next: 2,
      finished: false,
    });
    const all = start(small, { done: read(small, [0, 1, 2, 3]) });
    expect(getPlanStatus(all, daysOf(all), '2027-03-01')).toMatchObject({
      percent: 100,
      daysBehind: 0,
      next: -1,
      finished: true,
    });
  });

  it('catches up by spreading only what is unread over the days left', () => {
    const plan = catchUpPlan(
      start(small, { endDate: '2027-02-04', done: read(small, [0]) }),
      '2027-02-03',
    );
    expect(outline(plan)).toEqual([
      ['2027-02-01', [0]],
      ['2027-02-03', [1]],
      ['2027-02-04', [2, 3]],
    ]);
    expect(getPlanStatus(plan, daysOf(plan), '2027-02-03').daysBehind).toBe(0);
    expect(plan.done).toEqual(read(small, [0]));
  });

  it('moves the end date when catching up after it', () => {
    const plan = catchUpPlan(start(small, { done: read(small, [0]) }), '2027-03-01');
    expect(plan.endDate).toBe('2027-03-03');
    expect(outline(plan).at(-1)).toEqual(['2027-03-03', [3]]);
  });

  it('writes one calendar event per reading day', () => {
    const plan = start(small, { endDate: '2027-02-02' });
    const ics = buildPlanICS(plan, daysOf(plan), { summary: (d) => `第 ${d.number} 天, 讀經` });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('DTSTART:20270202T070000');
    expect(ics).toContain('SUMMARY:第 2 天\\, 讀經');
  });
});

describe('opening a chapter in a translation', () => {
  it('starts at the heading', () => {
    expect(chapterIn('GEN.43', 'cuv')).toEqual({ book: 0, chapter: 43, verse: 0 });
  });

  it('follows Hebrew chapter numbers', () => {
    expect(chapterIn('MAL.4', 'wlc')).toMatchObject({ book: 38, chapter: 3, verse: 19 });
    expect(chapterIn('JOL.3', 'wlc')).toMatchObject({ chapter: 4, verse: 0 });
    expect(chapterIn('PSA.3', 'wlc')).toMatchObject({ chapter: 3, verse: 0 });
  });

  it('reports a chapter the translation lacks', () => {
    expect(chapterIn('MAT.1', 'wlc')).toBeNull();
    expect(chapterIn('GEN.1', 'byz')).toBeNull();
  });
});
