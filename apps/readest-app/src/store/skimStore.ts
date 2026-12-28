import { create } from 'zustand';
import { SkimStage, type SkimPosition } from '@/app/reader/utils/skimStage';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';

interface SkimState {
  /** The book whose pages are shown small to flick through. */
  bookKey: string | null;
  stage: SkimStage | null;
  /** Set while a page that wasn't loaded is fetched, which takes the stage down. */
  jumping: SkimPosition | null;
  /** How far two fingers have closed on the page: 1 is not at all. Null once they are up. */
  pinch: number | null;
  /** Shrinks the pages; false where the book's layout has no strip of pages. */
  open: (bookKey: string, pinch?: number) => boolean;
  setPinch: (pinch: number | null) => void;
  /** Goes to a place outside the loaded pages and shows the pages there small. */
  jump: (go: () => unknown) => Promise<void>;
  /** Back to the page in the middle at its full size, at once. */
  close: () => void;
}

export const useSkimStore = create<SkimState>((set, get) => ({
  bookKey: null,
  stage: null,
  jumping: null,
  pinch: null,
  open: (bookKey, pinch) => {
    if (get().bookKey === bookKey) return true;
    get().close();
    const view = useReaderStore.getState().getView(bookKey);
    if (!view || useBookDataStore.getState().getBookData(bookKey)?.isFixedLayout) return false;
    const stage = SkimStage.open(view, () => get().close());
    if (!stage) return false;
    set({ bookKey, stage, pinch: pinch ?? null });
    return true;
  },
  setPinch: (pinch) => {
    if (get().stage) set({ pinch });
  },
  jump: async (go) => {
    const { bookKey, stage } = get();
    if (!bookKey || !stage) return;
    const jumping = { ...stage.position };
    set({ stage: null, jumping, pinch: null });
    stage.close();
    try {
      await stage.settled;
      await go();
    } finally {
      // Closed, or jumping elsewhere, in the meantime.
      if (get().jumping === jumping) {
        set({ bookKey: null, jumping: null });
        if (get().open(bookKey)) get().stage?.resize(jumping);
      }
    }
  },
  close: () => {
    const { bookKey, stage } = get();
    if (!bookKey) return;
    set({ bookKey: null, stage: null, jumping: null, pinch: null });
    stage?.close();
  },
}));
