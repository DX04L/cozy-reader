/**
 * Keeps an account's reading plans in Firestore, `users/{uid}/plans`. This
 * browser's copy is what the app reads and changes; both sides are merged, so
 * devices that were offline do not undo each other's check marks.
 */
import type { Firestore } from '@firebase/firestore/lite';
import type { MyPlan } from './engine';
import { isSamePlan, mergePlans } from './planStorage';

type FirestoreSdk = typeof import('@firebase/firestore/lite');

export interface PlanCopy {
  read: () => MyPlan[] | null;
  /** Merges plans into this browser's copy. */
  merge: (plans: MyPlan[]) => void;
}

const parsePlan = (id: string, data?: Record<string, unknown>): MyPlan[] => {
  try {
    const plan = JSON.parse(String(data?.['plan'])) as MyPlan;
    return plan?.id === id && plan.file?.format === 'cozy-plan/1' && plan.done ? [plan] : [];
  } catch {
    return [];
  }
};

/** Brings both copies up to date with each other. */
export async function syncPlans(
  sdk: FirestoreSdk,
  db: Firestore,
  uid: string,
  { read, merge }: PlanCopy,
): Promise<void> {
  const plans = sdk.collection(db, 'users', uid, 'plans');
  const stored = (await sdk.getDocs(plans)).docs.flatMap((doc) => parsePlan(doc.id, doc.data()));
  merge(stored);
  const theirs = new Map(stored.map((plan) => [plan.id, plan]));
  for (const plan of read() ?? []) {
    const known = theirs.get(plan.id);
    if (known && isSamePlan(known, plan)) continue;
    const ref = sdk.doc(plans, plan.id);
    // Another device may have written since the list was read.
    const saved = await sdk.runTransaction(db, async (transaction) => {
      const latest = parsePlan(plan.id, (await transaction.get(ref)).data());
      const [result] = mergePlans([plan], latest);
      // As text, because Firestore has no lists inside lists.
      transaction.set(ref, { plan: JSON.stringify(result), updatedAt: sdk.serverTimestamp() });
      return result!;
    });
    merge([saved]);
  }
}
