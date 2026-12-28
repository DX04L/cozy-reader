import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDays, getPortions, isPortionDone } from '@/services/readingPlan/engine';
import { splitUnits } from '@/services/readingPlan/legacy';
import { getBibleTemplate } from '@/services/readingPlan/templates';
import { PLAN_CATALOG } from '@/services/readingPlan/catalog';

const LEGACY = 'aiebook.readingPlans.v1';
const CURRENT = 'aiebook.readingPlans.v2';
const freshStore = async () => {
  vi.resetModules();
  const { useReadingPlanStore } = await import('@/store/readingPlanStore');
  useReadingPlanStore.getState().init();
  return useReadingPlanStore;
};
const dates = { startDate: '2027-02-01', endDate: '2027-04-30', restDays: [], remindTime: '07:00' };

describe('reading plan store', () => {
  beforeEach(() => localStorage.clear());

  it('keeps an earlier plan with its days, dates and check marks', async () => {
    const legacy = {
      id: 'cuv-bible-1',
      templateId: 'cuv-bible',
      title: '極限讀經',
      startDate: '2026-12-19',
      totalDays: 90,
      remindTime: '06:30',
      completed: { 0: '2026-12-19T01:00:00Z', 2: '2026-12-21T01:00:00Z' },
      createdAt: '2026-12-19T00:00:00Z',
    };
    localStorage.setItem(LEGACY, JSON.stringify([legacy]));
    const store = await freshStore();
    const [plan] = store.getState().plans;
    const units = getBibleTemplate().units;
    const portions = getPortions(plan!.file);
    expect(portions.map((p) => p.chapters)).toEqual(
      splitUnits(units, 90).map(([start, end]) => units.slice(start, end).map((u) => u.id)),
    );
    const days = buildDays(portions, plan!);
    expect(days).toHaveLength(90);
    expect([days[0]!.date, days.at(-1)!.date]).toEqual(['2026-12-19', '2027-03-18']);
    expect(portions.filter((p) => isPortionDone(plan!, p)).map((p) => p.index)).toEqual([0, 2]);
    expect(plan).toMatchObject({ id: 'cuv-bible-1', remindTime: '06:30' });
    // The original stays, and a deleted plan does not come back from it.
    store.getState().removePlan(plan!.id);
    expect(localStorage.getItem(LEGACY)).not.toBeNull();
    expect((await freshStore()).getState().plans).toEqual([]);
  });

  it('checks single chapters on and off, and remembers them', async () => {
    const store = await freshStore();
    const id = store.getState().startPlan(PLAN_CATALOG[0]!, dates);
    const [first] = getPortions(PLAN_CATALOG[0]!);
    store.getState().setChapters(
      id,
      [
        [first!, 'GEN.1'],
        [first!, 'GEN.2'],
      ],
      true,
    );
    store.getState().setChapters(id, [[first!, 'GEN.1']], false);
    const again = (await freshStore()).getState().plans[0]!;
    expect(Object.keys(again.done)).toEqual(['0:GEN.2']);
  });

  it('does not lose what another tab checked off', async () => {
    const store = await freshStore();
    const id = store.getState().startPlan(PLAN_CATALOG[0]!, dates);
    const [first] = getPortions(PLAN_CATALOG[0]!);
    const other = JSON.parse(localStorage.getItem(CURRENT)!);
    other[0].done['0:GEN.1'] = '2027-02-01T00:00:00Z';
    localStorage.setItem(CURRENT, JSON.stringify(other));
    store.getState().setChapters(id, [[first!, 'GEN.2']], true);
    expect(Object.keys(store.getState().plans[0]!.done)).toEqual(['0:GEN.1', '0:GEN.2']);
  });

  it('keeps the plans of people who share a browser apart', async () => {
    (await freshStore()).getState().startPlan(PLAN_CATALOG[0]!, dates);
    const { enterProfile } = await import('@/services/cozyProfile');
    enterProfile('ann');
    expect((await freshStore()).getState().plans).toEqual([]);
  });

  it('remembers the event a plan was joined through', async () => {
    const event = { id: 'e1', name: 'Spring', host: 'Lin', ...dates };
    (await freshStore()).getState().startPlan(PLAN_CATALOG[0]!, dates, event);
    const [plan] = (await freshStore()).getState().plans;
    expect(plan!.event).toEqual(event);
    expect(plan!.hosting).toBeUndefined();
  });
});
