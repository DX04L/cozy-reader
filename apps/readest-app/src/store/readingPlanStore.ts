import { create } from 'zustand';
import {
  catchUpPlan,
  toLocalDate,
  type MyPlan,
  type PlanEvent,
  type PlanFile,
  type Portion,
} from '@/services/readingPlan/engine';
import {
  isPlanKept,
  markChapters,
  mergePlans,
  readPlans,
  removedPlan,
  writePlans,
} from '@/services/readingPlan/planStorage';

export type PlanDates = Pick<MyPlan, 'startDate' | 'endDate' | 'restDays' | 'remindTime'>;

interface ReadingPlanState {
  plans: MyPlan[];
  loaded: boolean;
  /** The plan to show when the library opens again, set while reading from a plan. */
  returnTo: string | null;
  setReturnTo: (id: string | null) => void;
  init: () => void;
  /** Goes up with every change made here, not with changes that sync brings in. */
  changes: number;
  /** Where the plans are kept now; `failed` when the account cannot be reached. */
  saving: 'browser' | 'account' | 'failed';
  setSaving: (saving: ReadingPlanState['saving']) => void;
  /** Deleted plans included, for sync. */
  allPlans: () => MyPlan[];
  mergeIn: (plans: MyPlan[]) => void;
  startPlan: (file: PlanFile, dates: PlanDates, event?: PlanEvent) => string;
  /** Makes a plan the event that others are invited to. */
  hostEvent: (id: string, event: PlanEvent) => void;
  removePlan: (id: string) => void;
  setChapters: (id: string, items: [Portion, string][], done: boolean) => void;
  catchUp: (id: string) => void;
}

export const useReadingPlanStore = create<ReadingPlanState>((set, get) => {
  let saved = true;
  // Includes deleted plans, which the app does not show.
  let all: MyPlan[] = [];
  const show = (plans: MyPlan[]) => {
    all = plans;
    set({ plans: plans.filter(isPlanKept), loaded: true });
  };
  // Another tab may have checked something off since, so changes build on what is stored.
  const latest = () => (saved && readPlans()) || all;
  const change = (update: (plans: MyPlan[]) => MyPlan[]) => {
    const plans = update(latest());
    saved = writePlans(plans);
    show(plans);
  };
  const changePlan = (id: string, update: (plan: MyPlan) => MyPlan) => {
    change((plans) => plans.map((plan) => (plan.id === id ? update(plan) : plan)));
    set({ changes: get().changes + 1 });
  };
  const now = () => new Date().toISOString();
  return {
    plans: [],
    loaded: false,
    changes: 0,
    saving: 'browser',
    setSaving: (saving) => set({ saving }),
    returnTo: null,
    setReturnTo: (returnTo) => set({ returnTo }),
    init: () => {
      if (!get().loaded) show(readPlans() ?? []);
    },
    allPlans: latest,
    mergeIn: (plans) => change((own) => mergePlans(own, plans)),
    startPlan: (file, dates, event) => {
      const id = `${file.id}-${Date.now()}`;
      const plan: MyPlan = {
        id,
        file,
        ...dates,
        done: {},
        createdAt: now(),
        ...(event && { event }),
      };
      change((plans) => [...plans, plan]);
      set({ changes: get().changes + 1 });
      return id;
    },
    hostEvent: (id, event) =>
      changePlan(id, (plan) => ({ ...plan, event, hosting: true, changedAt: now() })),
    removePlan: (id) => changePlan(id, (plan) => removedPlan(plan, now())),
    setChapters: (id, items, done) =>
      changePlan(id, (plan) => markChapters(plan, items, done, now())),
    catchUp: (id) =>
      changePlan(id, (plan) => ({
        ...catchUpPlan(plan, toLocalDate(new Date())),
        changedAt: now(),
      })),
  };
});
