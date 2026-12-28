import { useEffect } from 'react';
import { cozyFirebase } from '@/services/cozyFirebase';
import { syncPlans } from '@/services/readingPlan/planSync';
import { canCozySync } from '@/services/sync/providers/cozy/CozyProvider';
import { useReadingPlanStore } from '@/store/readingPlanStore';

const WAIT_MS = 2000;

/** Keeps the reading plans of the signed-in account in its cloud. `uid` is '' while signed out. */
export const usePlanSync = (uid: string) => {
  useEffect(() => {
    if (!uid) return;
    const store = useReadingPlanStore;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: Promise<void> | null = null;
    let again = false;
    const run = async () => {
      const { allPlans, mergeIn, setSaving } = store.getState();
      try {
        if (!canCozySync()) return;
        const { db, store: sdk } = await cozyFirebase();
        await syncPlans(sdk, db, uid, { read: allPlans, merge: mergeIn });
        setSaving('account');
      } catch (error) {
        // The plans stay in this browser, and the next change or visit tries again.
        console.warn('[cozy] reading plans not saved', error);
        setSaving('failed');
      }
    };
    const sync = () => {
      clearTimeout(timer);
      if (running) {
        again = true;
        return;
      }
      running = run().finally(() => {
        running = null;
        if (again) {
          again = false;
          sync();
        }
      });
    };
    sync();
    const stop = store.subscribe((state, before) => {
      if (state.changes === before.changes) return;
      clearTimeout(timer);
      timer = setTimeout(sync, WAIT_MS);
    });
    // Leaving saves at once; coming back brings in what other devices did.
    document.addEventListener('visibilitychange', sync);
    return () => {
      stop();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [uid]);
};
