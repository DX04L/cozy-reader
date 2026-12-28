import { create } from 'zustand';
import {
  catchUpPlan,
  doneKey,
  toLocalDate,
  type MyPlan,
  type PlanEvent,
  type PlanFile,
  type Portion,
} from '@/services/readingPlan/engine';
import { convertLegacyPlan, type LegacyPlan } from '@/services/readingPlan/legacy';
import { getPlanTemplate } from '@/services/readingPlan/templates';

// Local to this browser for now. Not a `cozy.` key: those are shared by everyone who signs in
// on this browser (cozyProfile.ts).
const STORAGE_KEY = 'aiebook.readingPlans.v2';
// Kept after conversion, so nothing is lost if a conversion has to be repeated.
const LEGACY_KEY = 'aiebook.readingPlans.v1';

const readList = <T>(key: string): T[] | null => {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : null;
};

/** Null when nothing can be read from this browser. */
const load = (): MyPlan[] | null => {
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

const save = (plans: MyPlan[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
    return true;
  } catch {
    // Storage full or blocked: keep the in-memory state.
    return false;
  }
};

export type PlanDates = Pick<MyPlan, 'startDate' | 'endDate' | 'restDays' | 'remindTime'>;

interface ReadingPlanState {
  plans: MyPlan[];
  loaded: boolean;
  /** The plan to show when the library opens again, set while reading from a plan. */
  returnTo: string | null;
  setReturnTo: (id: string | null) => void;
  init: () => void;
  startPlan: (file: PlanFile, dates: PlanDates, event?: PlanEvent) => string;
  /** Makes a plan the event that others are invited to. */
  hostEvent: (id: string, event: PlanEvent) => void;
  removePlan: (id: string) => void;
  setChapters: (id: string, items: [Portion, string][], done: boolean) => void;
  catchUp: (id: string) => void;
}

export const useReadingPlanStore = create<ReadingPlanState>((set, get) => {
  let saved = true;
  // Another tab may have checked something off since, so changes build on what is stored.
  const change = (update: (plans: MyPlan[]) => MyPlan[]) => {
    const plans = update((saved && load()) || get().plans);
    saved = save(plans);
    set({ plans });
  };
  const changePlan = (id: string, update: (plan: MyPlan) => MyPlan) =>
    change((plans) => plans.map((plan) => (plan.id === id ? update(plan) : plan)));
  return {
    plans: [],
    loaded: false,
    returnTo: null,
    setReturnTo: (returnTo) => set({ returnTo }),
    init: () => {
      if (get().loaded) return;
      set({ plans: load() ?? [], loaded: true });
    },
    startPlan: (file, dates, event) => {
      const id = `${file.id}-${Date.now()}`;
      const plan: MyPlan = {
        id,
        file,
        ...dates,
        done: {},
        createdAt: new Date().toISOString(),
        ...(event && { event }),
      };
      change((plans) => [...plans, plan]);
      return id;
    },
    hostEvent: (id, event) => changePlan(id, (plan) => ({ ...plan, event, hosting: true })),
    removePlan: (id) => change((plans) => plans.filter((plan) => plan.id !== id)),
    setChapters: (id, items, done) =>
      changePlan(id, (plan) => {
        const marks = { ...plan.done };
        const now = new Date().toISOString();
        for (const [portion, chapter] of items) {
          const key = doneKey(portion, chapter);
          if (!done) delete marks[key];
          else marks[key] ??= now;
        }
        return { ...plan, done: marks };
      }),
    catchUp: (id) => changePlan(id, (plan) => catchUpPlan(plan, toLocalDate(new Date()))),
  };
});
