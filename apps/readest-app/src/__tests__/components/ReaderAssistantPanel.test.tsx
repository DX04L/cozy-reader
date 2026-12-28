import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReaderAssistantPanel from '@/app/reader/components/ReaderAssistantPanel';
import { READER_ASSISTANT_SELECTION } from '@/services/readerAssistant';
import { eventDispatcher } from '@/utils/event';

vi.mock('next/script', () => ({ default: () => null }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (s: string) => s }));
vi.mock('@/store/readerProgressStore', () => ({ getBookProgress: () => null }));

const PINKY_ORIGIN = 'https://linfamily.pages.dev';

const select = (text: string) =>
  act(async () => {
    await eventDispatcher.dispatch(READER_ASSISTANT_SELECTION, { bookKey: 'b', text });
  });
const frame = () => document.querySelector('iframe')!;
const loadFrame = () => {
  const post = vi.fn();
  Object.defineProperty(frame(), 'contentWindow', {
    configurable: true,
    value: { postMessage: post },
  });
  fireEvent.load(frame());
  return post;
};

describe('ReaderAssistantPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('location', { origin: 'https://cozy-reader.darren710404.workers.dev' });
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    render(<ReaderAssistantPanel bookKey='b' bookTitle='Book' />);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('opens straight away with the selection, sharing ticked by default', async () => {
    await select(`  ${'字'.repeat(400)}  `);
    expect(screen.getByRole<HTMLInputElement>('checkbox', { hidden: true }).checked).toBe(true);
    const post = loadFrame();
    expect(post).toHaveBeenCalledExactlyOnceWith(
      { type: 'pinky-l-selection', text: '字'.repeat(320) },
      PINKY_ORIGIN,
    );
  });

  it('sends no text once unticked, and remembers it', async () => {
    await select('first');
    fireEvent.click(screen.getByRole('checkbox', { hidden: true }));
    await select('second');
    const post = loadFrame();
    expect(post).toHaveBeenCalledExactlyOnceWith(
      { type: 'pinky-l-selection', text: '' },
      PINKY_ORIGIN,
    );
    fireEvent.click(screen.getByRole('checkbox', { hidden: true }));
    expect(post).toHaveBeenLastCalledWith(
      { type: 'pinky-l-selection', text: 'second' },
      PINKY_ORIGIN,
    );
  });
});
