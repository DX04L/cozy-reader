import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAN_CATALOG } from '@/services/readingPlan/catalog';
import { getPortions, type MyPlan } from '@/services/readingPlan/engine';
import {
  isPlanKept,
  markChapters,
  mergePlans,
  readPlans,
  removedPlan,
  writePlans,
} from '@/services/readingPlan/planStorage';
import { syncPlans } from '@/services/readingPlan/planSync';

const file = PLAN_CATALOG[0]!;
const [first] = getPortions(file);
const at = (minute: number) => `2027-02-01T00:0${minute}:00.000Z`;
const plan: MyPlan = {
  id: 'p1',
  file,
  startDate: '2027-02-01',
  endDate: '2027-04-30',
  restDays: [],
  remindTime: '07:00',
  done: {},
  createdAt: at(0),
};
const mark = (from: MyPlan, chapter: string, done: boolean, minute: number) =>
  markChapters(from, [[first!, chapter]], done, at(minute));

// Just enough of the Firestore Lite SDK, over a map of document paths.
const documents = new Map<string, Record<string, unknown>>();
type Ref = { path: string };
const snapshot = ({ path }: Ref) => ({
  id: path.split('/').pop()!,
  data: () => documents.get(path),
});
let beforeTransaction: (() => Promise<void>) | null = null;
const sdk = {
  collection: (_: unknown, ...path: string[]) => ({ path: path.join('/') }),
  doc: (parent: Ref, id: string) => ({ path: `${parent.path}/${id}` }),
  getDocs: async (parent: Ref) => ({
    docs: [...documents.keys()]
      .filter((path) => path.startsWith(`${parent.path}/`))
      .map((path) => snapshot({ path })),
  }),
  runTransaction: async (_: unknown, body: (transaction: unknown) => Promise<unknown>) => {
    const meanwhile = beforeTransaction;
    beforeTransaction = null;
    await meanwhile?.();
    return body({
      get: async (ref: Ref) => snapshot(ref),
      set: (ref: Ref, data: Record<string, unknown>) => documents.set(ref.path, data),
    });
  },
  serverTimestamp: () => 'now',
};
const device = (plans: MyPlan[]) => {
  const own = {
    plans,
    read: () => own.plans,
    merge: (theirs: MyPlan[]) => void (own.plans = mergePlans(own.plans, theirs)),
    sync: () => syncPlans(sdk as never, {} as never, 'ann', own),
  };
  return own;
};

describe('plans on several devices', () => {
  beforeEach(() => {
    documents.clear();
    localStorage.clear();
  });

  it('keeps the check marks of both devices, and brings a plan to a new one', async () => {
    const phone = device([mark(plan, 'GEN.1', true, 1)]);
    const desk = device([mark(plan, 'GEN.2', true, 2)]);
    await phone.sync();
    await desk.sync();
    await phone.sync();
    const tablet = device([]);
    await tablet.sync();
    for (const { plans } of [phone, desk, tablet])
      expect(Object.keys(plans[0]!.done).sort()).toEqual(['0:GEN.1', '0:GEN.2']);
  });

  it('does not bring back a check mark that was taken off later', async () => {
    const ticked = mark(plan, 'GEN.1', true, 1);
    const phone = device([ticked]);
    const desk = device([ticked]);
    await phone.sync();
    phone.plans = [mark(ticked, 'GEN.1', false, 2)];
    await phone.sync();
    await desk.sync();
    expect(desk.plans[0]!.done).toEqual({});
    desk.plans = [mark(desk.plans[0]!, 'GEN.1', true, 3)];
    await desk.sync();
    await phone.sync();
    expect(phone.plans[0]!.done).toEqual({ '0:GEN.1': at(3) });
  });

  it('takes the dates that were changed last, whatever order the devices sync in', () => {
    const early = { ...plan, endDate: '2027-05-01', changedAt: at(1) };
    const late = { ...plan, endDate: '2027-06-01', changedAt: at(2) };
    expect(mergePlans([early], [late])[0]!.endDate).toBe('2027-06-01');
    expect(mergePlans([late], [early])[0]!.endDate).toBe('2027-06-01');
  });

  it('deletes a plan everywhere, even where it was read meanwhile', async () => {
    const phone = device([plan]);
    const desk = device([plan]);
    await phone.sync();
    phone.plans = [removedPlan(plan, at(2))];
    await phone.sync();
    desk.plans = [mark(plan, 'GEN.1', true, 3)];
    await desk.sync();
    await phone.sync();
    expect(desk.plans.filter(isPlanKept)).toEqual([]);
    expect(phone.plans.filter(isPlanKept)).toEqual([]);
  });

  it('merges what another device wrote while this one was saving', async () => {
    const phone = device([mark(plan, 'GEN.1', true, 1)]);
    const desk = device([mark(plan, 'GEN.2', true, 2)]);
    beforeTransaction = desk.sync;
    await phone.sync();
    expect(Object.keys(phone.plans[0]!.done).sort()).toEqual(['0:GEN.1', '0:GEN.2']);
  });

  it('writes nothing when both sides already agree', async () => {
    const phone = device([mark(plan, 'GEN.1', true, 1)]);
    await phone.sync();
    const write = vi.spyOn(documents, 'set');
    await phone.sync();
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });

  it('leaves out stored data it cannot read', async () => {
    documents.set('users/ann/plans/bad', { plan: '{' });
    documents.set('users/ann/plans/other', { plan: '{"id":"x"}' });
    const phone = device([]);
    await phone.sync();
    expect(phone.plans).toEqual([]);
  });
});

describe('plans made before signing in', () => {
  const load = async () => {
    vi.resetModules();
    const { enterProfile } = await import('@/services/cozyProfile');
    const { bringPlans } = await import('@/services/readingPlan/planStorage');
    return { enterProfile, bringPlans };
  };
  beforeEach(() => localStorage.clear());

  it('go along to the account, once', async () => {
    writePlans([plan]);
    let page = await load();
    expect(page.bringPlans(() => page.enterProfile('ann'))).toBe(true);
    expect(readPlans()!.map(({ id }) => id)).toEqual(['p1']);
    page = await load();
    page.enterProfile('');
    expect(readPlans()).toEqual([]);
  });

  it('join the plans that the account already has here', async () => {
    (await load()).enterProfile('ann');
    writePlans([{ ...plan, id: 'p0' }]);
    (await load()).enterProfile('');
    writePlans([plan]);
    const page = await load();
    page.bringPlans(() => page.enterProfile('ann'));
    expect(readPlans()!.map(({ id }) => id)).toEqual(['p0', 'p1']);
  });

  it('are not lost when the account cannot be opened', () => {
    writePlans([plan]);
    return load().then(({ bringPlans }) => {
      expect(() =>
        bringPlans(() => {
          throw new Error('full');
        }),
      ).toThrow('full');
      expect(readPlans()!.map(({ id }) => id)).toEqual(['p1']);
    });
  });
});
