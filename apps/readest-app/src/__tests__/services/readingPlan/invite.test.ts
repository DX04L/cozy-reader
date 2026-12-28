import { describe, expect, it } from 'vitest';
import { PLAN_CATALOG } from '@/services/readingPlan/catalog';
import { inviteUrl, parseInvite } from '@/services/readingPlan/invite';

const file = PLAN_CATALOG[0]!;
const event = {
  id: 'spring-2027',
  name: '2027 極限讀經 & 一起讀',
  host: '小林',
  startDate: '2027-02-01',
  endDate: '2027-04-30',
  restDays: [0, 6],
};
const paramsOf = (change: Record<string, string> = {}) => {
  const { searchParams } = new URL(inviteUrl('https://reader.example', { file, event }));
  Object.entries(change).forEach(([key, value]) => searchParams.set(key, value));
  return searchParams;
};

describe('plan invitations', () => {
  it('gives whoever opens the link the same plan, name, host and dates', () => {
    expect(parseInvite(paramsOf())).toEqual({ file, event });
  });

  it.each([
    ['an unknown plan', { plan: 'other' }],
    ['a date that does not exist', { start: '2027-02-30' }],
    ['an end before the start', { end: '2027-01-01' }],
    ['a period of centuries', { end: '2999-01-01' }],
    ['no reading day at all', { rest: '0123456' }],
    ['an odd event id', { event: '<b>' }],
  ])('refuses %s', (_, change) => {
    expect(parseInvite(paramsOf(change))).toBeNull();
  });

  it('shortens long names, and falls back to the title of the plan', () => {
    const invite = parseInvite(paramsOf({ name: '  ', host: 'x'.repeat(500) }))!;
    expect(invite.event.name).toBe(file.title);
    expect(invite.event.host).toHaveLength(60);
  });
});
