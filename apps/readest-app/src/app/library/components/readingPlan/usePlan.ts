import { useEffect, useMemo } from 'react';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import {
  buildDays,
  getPlanStatus,
  getPortions,
  toLocalDate,
  type MyPlan,
} from '@/services/readingPlan/engine';
import { getLocale } from '@/utils/misc';

export const usePlans = () => {
  const { plans, loaded, init } = useReadingPlanStore();
  useEffect(() => init(), [init]);
  return { plans, loaded };
};

/** The language of Bible book names. */
export const planLang = () => (getLocale().startsWith('zh') ? 'zh' : 'en');

// 2023-01-01 was a Sunday.
export const weekdayName = (day: number) =>
  new Date(2023, 0, 1 + day).toLocaleDateString(getLocale(), { weekday: 'short' });

export const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

/** A plan's days and where its reader stands today. */
export const usePlanDetails = (plan: MyPlan) => {
  const today = toLocalDate(new Date());
  return useMemo(() => {
    const portions = getPortions(plan.file);
    const days = buildDays(portions, plan);
    return { portions, days, status: getPlanStatus(plan, days, today), today };
  }, [plan, today]);
};

/** Portions read, for the side panel. The plan shown is the first unfinished one. */
export const usePlanBadge = (): string | null => {
  const { plans } = usePlans();
  return useMemo(() => {
    for (const plan of plans) {
      const portions = getPortions(plan.file);
      const { finished, portionsDone } = getPlanStatus(plan, [], '');
      if (!finished) return `${portionsDone}/${portions.length}`;
    }
    return null;
  }, [plans]);
};
