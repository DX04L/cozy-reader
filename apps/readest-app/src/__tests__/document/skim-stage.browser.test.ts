import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BookDoc } from '@/libs/document';
import type { FoliateView, Renderer } from '@/types/view';
import { SkimStage } from '@/app/reader/utils/skimStage';

const WIDTH = 400;

const makeSection = (name: string, pages: number) => {
  const blocks = Array.from(
    { length: pages },
    (_, i) => `<div${i ? ' style="break-before: column"' : ''}>${name} page ${i}</div>`,
  ).join('\n');
  const html = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>${blocks}</body></html>`;
  const src = URL.createObjectURL(new Blob([html], { type: 'application/xhtml+xml' }));
  return { load: () => src, unload: () => {}, size: html.length };
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The stage works on the paginator's own window and strip of pages, so these
// run against the real one.
describe('SkimStage', () => {
  let view: FoliateView;
  let renderer: Renderer;
  let relocated: string[];
  const onNavigate = vi.fn();

  beforeAll(async () => {
    await import('foliate-js/paginator.js');
  }, 30000);

  const container = () => renderer.shadowRoot!.querySelector<HTMLElement>('#container')!;

  const open = async (flow = 'paginated') => {
    view = document.createElement('div') as unknown as FoliateView;
    Object.assign(view.style, { position: 'absolute', inset: '0 auto auto 0' });
    Object.assign(view.style, { width: `${WIDTH}px`, height: '600px' });
    renderer = document.createElement('foliate-paginator') as Renderer;
    view.renderer = renderer;
    view.getSectionFractions = () => [0, 0.5, 1];
    view.append(renderer);
    document.body.append(view);
    renderer.setAttribute('flow', flow);
    renderer.setAttribute('animated', '');
    renderer.setAttribute('max-column-count', '1');
    renderer.open({ sections: [makeSection('a', 4), makeSection('b', 4)] } as unknown as BookDoc);
    await renderer.goTo({ index: 0 });
    await wait(400);
    relocated = [];
    (renderer as EventTarget).addEventListener('relocate', (event) => {
      relocated.push((event as CustomEvent<{ range: Range }>).detail.range.toString().trim());
    });
  };

  afterEach(async () => {
    await wait(120);
    renderer.destroy();
    view.remove();
    onNavigate.mockClear();
  });

  it('shows the pages beside the one being read and gives them back unchanged', async () => {
    await open();
    const stage = SkimStage.open(view, onNavigate)!;
    stage.resize({ scale: 0.5, y: 0 });
    stage.moveTo(1);
    expect(stage.pageCount).toBe(8);
    const frame = renderer.getContents()[0]!.doc.defaultView!.frameElement!;
    // Page 1 fills the middle half; page 0 is to its left, no longer clipped.
    expect(frame.getBoundingClientRect().left).toBeCloseTo(WIDTH / 4 - WIDTH / 2, 0);
    expect(getComputedStyle(container()).overflow).toBe('visible');

    stage.moveTo(0);
    stage.close();
    await wait(350);
    expect(view.style.transform).toBe('');
    expect(getComputedStyle(container()).overflow).toBe('hidden');
    expect(container().scrollLeft).toBe(0);
    expect(relocated).toEqual([]);
  });

  it('reports a place only when told to, once, also in the next section', async () => {
    await open();
    const stage = SkimStage.open(view, onNavigate)!;
    stage.resize({ scale: 0.5, y: 0 });
    stage.moveTo(5.2);
    expect(stage.fraction).toBeCloseTo(0.5 + 0.5 / 4);
    await wait(350);
    expect(relocated).toEqual([]);

    stage.commit();
    expect(relocated.at(-1)).toContain('b page 1');
    const reports = relocated.length;
    await wait(350);
    expect(relocated.length).toBe(reports);
    expect(view.style.transform).toContain('scale(0.5)');

    stage.close();
    await wait(350);
    expect(container().scrollLeft).toBe(5 * WIDTH);
    await renderer.next();
    await wait(400);
    expect(container().scrollLeft).toBe(6 * WIDTH);
  });

  it('goes to the last page asked for when two commits follow at once', async () => {
    await open();
    const stage = SkimStage.open(view, onNavigate)!;
    stage.moveTo(2);
    stage.commit();
    stage.moveTo(0);
    stage.close();
    await wait(500);
    expect(container().scrollLeft).toBe(0);
    expect(relocated.at(-1)).toContain('a page 0');
  });

  it('gets out of the way of any other navigation', async () => {
    await open();
    const stage = SkimStage.open(view, () => {
      onNavigate();
      stage.close();
    })!;
    stage.resize({ scale: 0.5, y: 0 });
    await renderer.goTo({ index: 1 });
    await wait(300);
    expect(onNavigate).toHaveBeenCalledOnce();
    expect(container().scrollLeft).toBe(4 * WIDTH);
  });

  it('leaves a scrolled book alone', async () => {
    await open('scrolled');
    expect(SkimStage.open(view, onNavigate)).toBeNull();
  });
});
