/**
 * The first reading plans, which divided the Bible evenly by length over 30, 60
 * or 90 days and checked off whole days. They are read once and converted.
 */
import { addDays, doneKey, getPortions, type MyPlan, type PlanFile } from './engine';

export interface PlanUnit {
  /** Stable id within the template, e.g. `GEN.1`. */
  id: string;
  /** Short label of the group this unit belongs to, e.g. `創世記`. */
  group: string;
  /** Number of the unit inside its group, e.g. chapter 1. */
  index: number;
  /** In-book location the reader can open, e.g. `text/b01.xhtml#c1`. */
  href: string;
  /** Relative reading effort (characters, minutes...). Must be > 0. */
  weight: number;
}

export interface PlanTemplate {
  id: string;
  title: string;
  /** Book title used to find the book in the library. */
  bookTitle: string;
  units: PlanUnit[];
}

/** A plan as saved under `aiebook.readingPlans.v1`. */
export interface LegacyPlan {
  id: string;
  templateId: string;
  title: string;
  startDate: string;
  totalDays: number;
  remindTime: string;
  /** 0-based day number -> ISO time it was checked off. */
  completed: Record<number, string>;
  createdAt: string;
}

/**
 * Splits units into `totalDays` contiguous portions of near-equal weight.
 * Each portion closes at the unit boundary nearest its share of the total,
 * and every day gets at least one unit while units remain.
 */
export const splitUnits = (units: PlanUnit[], totalDays: number): Array<[number, number]> => {
  const days = Math.max(1, Math.min(Math.floor(totalDays), units.length));
  const total = units.reduce((sum, u) => sum + Math.max(1, u.weight), 0);
  const ranges: Array<[number, number]> = [];
  let start = 0;
  let acc = 0;
  for (let day = 0; day < days; day++) {
    const remainingDays = days - day;
    if (remainingDays === 1) {
      ranges.push([start, units.length]);
      break;
    }
    const target = (total * (day + 1)) / days;
    let end = start;
    // Always take one unit, then keep going while it brings us closer to target,
    // leaving at least one unit for each remaining day.
    acc += Math.max(1, units[end]!.weight);
    end++;
    while (end < units.length - (remainingDays - 1)) {
      const next = acc + Math.max(1, units[end]!.weight);
      if (Math.abs(next - target) >= Math.abs(acc - target)) break;
      acc = next;
      end++;
    }
    ranges.push([start, end]);
    start = end;
  }
  return ranges;
};

/** The same days, dates and check marks as a plan of its own. */
export const convertLegacyPlan = (plan: LegacyPlan, template: PlanTemplate): MyPlan => {
  const ranges = splitUnits(template.units, plan.totalDays);
  const file: PlanFile = {
    format: 'cozy-plan/1',
    id: `even-${ranges.length}`,
    revision: 1,
    title: plan.title,
    sections: [
      {
        title: plan.title,
        days: ranges.map(([start, end]) => [
          `${template.units[start]!.id}-${template.units[end - 1]!.id}`,
        ]),
      },
    ],
  };
  const done: MyPlan['done'] = {};
  for (const portion of getPortions(file)) {
    const at = plan.completed[portion.index];
    if (at) for (const chapter of portion.chapters) done[doneKey(portion, chapter)] = at;
  }
  return {
    id: plan.id,
    file,
    startDate: plan.startDate,
    endDate: addDays(plan.startDate, ranges.length - 1),
    restDays: [],
    remindTime: plan.remindTime,
    done,
    createdAt: plan.createdAt,
  };
};
