/** The plans kept in this browser, for the account this page was loaded with. */
import { doneKey, type MyPlan, type Portion } from './engine';
import { convertLegacyPlan, type LegacyPlan } from './legacy';
import { getPlanTemplate } from './templates';

// Not a `cozy.` key: those are shared by everyone who signs in on this browser (cozyProfile.ts).
const STORAGE_KEY = 'aiebook.readingPlans.v2';
// Kept after conversion, so nothing is lost if a conversion has to be repeated.
const LEGACY_KEY = 'aiebook.readingPlans.v1';

const readList = <T>(key: string): T[] | null => {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : null;
};

/** Every plan, deleted ones included. Null when nothing can be read from this browser. */
export const readPlans = (): MyPlan[] | null => {
  if (typeof window === 'undefined') return null;
  try {
    const plans = readList<MyPlan>(STORAGE_KEY);
    if (plans) return plans;
    return (readList<LegacyPlan>(LEGACY_KEY) ?? []).flatMap((plan) => {
      const template = getPlanTemplate(plan.templateId);
      return template ? [convertLegacyPlan(plan, template)] : [];
    });
  } catch {
    return null;
  }
};

/** False when storage is full or blocked. */
export const writePlans = (plans: MyPlan[]): boolean => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
    return true;
  } catch {
    return false;
  }
};

export const isPlanKept = (plan: MyPlan) => !plan.removedAt;

/** Checks chapters on or off. When each was done or undone is kept, so devices can be merged. */
export const markChapters = (
  plan: MyPlan,
  items: [Portion, string][],
  done: boolean,
  now: string,
): MyPlan => {
  const marks = { ...plan.done };
  const undone = { ...plan.undone };
  for (const [portion, chapter] of items) {
    const key = doneKey(portion, chapter);
    if (done) {
      marks[key] ??= now;
      delete undone[key];
    } else if (marks[key]) {
      delete marks[key];
      undone[key] = now;
    }
  }
  return { ...plan, done: marks, undone };
};

/** What is left of a deleted plan: enough to delete it on the other devices too. */
export const removedPlan = (plan: MyPlan, now: string): MyPlan => ({
  ...plan,
  done: {},
  undone: {},
  removedAt: now,
});

const changedAt = (plan: MyPlan) => plan.changedAt ?? plan.createdAt;

const mergePlan = (a: MyPlan, b: MyPlan): MyPlan => {
  if (a.removedAt || b.removedAt) return a.removedAt ? a : b;
  const done: Record<string, string> = {};
  const undone: Record<string, string> = {};
  const later = (x = '', y = '') => (x > y ? x : y);
  for (const key of new Set([a, b].flatMap((p) => Object.keys({ ...p.done, ...p.undone })))) {
    const on = later(a.done[key], b.done[key]);
    const off = later(a.undone?.[key], b.undone?.[key]);
    if (on > off) done[key] = on;
    else undone[key] = off;
  }
  // The dates and the event come from the device that changed them last.
  return { ...(changedAt(b) > changedAt(a) ? b : a), done, undone };
};

/** Both lists as one. The order of the arguments does not matter for what a plan contains. */
export const mergePlans = (mine: MyPlan[], theirs: MyPlan[]): MyPlan[] => {
  const merged = new Map(mine.map((plan) => [plan.id, plan]));
  for (const plan of theirs) {
    const own = merged.get(plan.id);
    merged.set(plan.id, own ? mergePlan(own, plan) : plan);
  }
  return [...merged.values()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
};

const sorted = (marks: Record<string, string> = {}) =>
  Object.entries(marks).sort(([a], [b]) => (a < b ? -1 : 1));

/** Whether two copies of a plan say the same. */
export const isSamePlan = (a: MyPlan, b: MyPlan) => {
  const text = ({ id, done, undone, removedAt, ...plan }: MyPlan) =>
    JSON.stringify([id, removedAt, changedAt(plan as MyPlan), sorted(done), sorted(undone)]);
  return text(a) === text(b);
};

/**
 * Runs `enter`, which changes to an account's own storage, and brings the plans
 * made before signing in along. They leave the signed-out storage, so they do
 * not go to the next person who signs in here.
 */
export const bringPlans = (enter: () => boolean): boolean => {
  const plans = readPlans() ?? [];
  if (!plans.length) return enter();
  writePlans([]);
  let entered = false;
  try {
    entered = enter();
  } finally {
    writePlans(mergePlans(readPlans() ?? [], plans));
  }
  return entered;
};
