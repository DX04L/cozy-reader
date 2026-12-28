/**
 * Invitations to read a plan together (Cozy Reader).
 *
 * The link itself holds the invitation: which plan, and the event's name, host
 * and dates. Nothing is stored on a server, and anyone can make one, so what a
 * link says is checked and shortened before use.
 */
import { PLAN_CATALOG } from './catalog';
import { daysBetween, parseLocalDate, toLocalDate, type PlanEvent, type PlanFile } from './engine';

export interface PlanInvite {
  file: PlanFile;
  event: PlanEvent;
}

const MAX_NAME = 60;
/** The longest period a plan can have, in days. */
export const MAX_PLAN_DAYS = 3660;

const cleanName = (name: string | null) =>
  (name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

const isDate = (date: string | null): date is string =>
  /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') && toLocalDate(parseLocalDate(date!)) === date;

export const isPlanPeriod = (startDate: string, endDate: string) =>
  endDate >= startDate && daysBetween(startDate, endDate) < MAX_PLAN_DAYS;

export const inviteUrl = (origin: string, { file, event }: PlanInvite): string => {
  const params = new URLSearchParams({
    plan: file.id,
    event: event.id,
    name: cleanName(event.name),
    host: cleanName(event.host),
    start: event.startDate,
    end: event.endDate,
    ...(event.restDays.length ? { rest: [...event.restDays].sort().join('') } : {}),
    // Asks LINE to open the phone's browser. Its own browser keeps separate data, so
    // check marks made there would be missing everywhere else.
    openExternalBrowser: '1',
  });
  return `${origin}/join?${params}`;
};

/** Null when the link is incomplete or its plan is not one we have. */
export const parseInvite = (params: Pick<URLSearchParams, 'get'>): PlanInvite | null => {
  const file = PLAN_CATALOG.find((plan) => plan.id === params.get('plan'));
  const id = params.get('event') ?? '';
  const startDate = params.get('start');
  const endDate = params.get('end');
  const rest = params.get('rest') ?? '';
  if (!file || !/^[\w-]{1,40}$/.test(id) || !isDate(startDate) || !isDate(endDate)) return null;
  if (!isPlanPeriod(startDate, endDate) || !/^[0-6]{0,6}$/.test(rest)) return null;
  return {
    file,
    event: {
      id,
      name: cleanName(params.get('name')) || file.title,
      host: cleanName(params.get('host')),
      startDate,
      endDate,
      restDays: [...new Set([...rest].map(Number))],
    },
  };
};
