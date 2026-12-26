// @vitest-environment happy-dom
import { describe, expect, test, vi } from 'vitest';
import { getRenderedRunsFromRange, getRenderedTextFromRange } from '@/utils/sel';

// Quote cards (#5830) need the passage as the reader sees it, not the raw DOM text.
const rangeOver = (html: string, from = 0, to?: number) => {
  document.body.innerHTML = `<style>.hidden { display: none; }</style><div id="root">${html}</div>`;
  const root = document.getElementById('root')!;
  const range = document.createRange();
  range.setStart(root, from);
  range.setEnd(root, to ?? root.childNodes.length);
  return range;
};

describe('getRenderedTextFromRange', () => {
  test('collapses source-formatting newlines inside a paragraph', () => {
    const range = rangeOver(
      '<p>\n Acts 8:30\n And<a><img></a>\n\n Philip<a><img></a>\n ran thither</p>' +
        '<p>\n Acts 8:31\n And he said</p>',
    );
    expect(getRenderedTextFromRange(range).trim()).toBe(
      'Acts 8:30 And Philip ran thither\nActs 8:31 And he said',
    );
  });

  test('skips content hidden with display: none, like a toggled-off translation', () => {
    const range = rangeOver(
      '<p>Understandest thou what thou readest?<font class="hidden">你所念的，你明白吗？</font></p>',
    );
    expect(getRenderedTextFromRange(range).trim()).toBe('Understandest thou what thou readest?');
  });

  test('drops ruby annotations and keeps line breaks from <br>', () => {
    const range = rangeOver('<p><ruby>漢<rt>かん</rt></ruby>字<br>second line</p>');
    expect(getRenderedTextFromRange(range).trim()).toBe('漢字\nsecond line');
  });

  test('honours partial text nodes at the range edges', () => {
    document.body.innerHTML = '<p id="p">How can I, except some man should guide me?</p>';
    const text = document.getElementById('p')!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 4);
    range.setEnd(text, 9);
    expect(getRenderedTextFromRange(range)).toBe('can I');
  });

  test('starts after a hidden ancestor of the range start', () => {
    document.body.innerHTML =
      '<p><font style="display: none">你所念的，<b id="b">你明白吗？</b></font>readest?</p>';
    const range = document.createRange();
    range.setStart(document.getElementById('b')!.firstChild!, 2);
    range.setEnd(document.body, 1);
    expect(getRenderedTextFromRange(range)).toBe('readest?');
  });

  // Reading statistics read the visible text on every page turn, and a Bible
  // book keeps thousands of verses as children of <body>.
  test('compares only the nodes in the range, not every sibling', () => {
    document.body.innerHTML = Array.from({ length: 1000 }, (_, i) => `<p>v${i}</p>`).join('');
    const range = document.createRange();
    range.setStart(document.body.children[500]!.firstChild!, 0);
    range.setEnd(document.body.children[501]!.firstChild!, 4);
    const comparePoint = vi.spyOn(range, 'comparePoint');
    const intersectsNode = vi.spyOn(range, 'intersectsNode');
    expect(getRenderedTextFromRange(range)).toBe('v500\nv501');
    expect(comparePoint.mock.calls.length + intersectsNode.mock.calls.length).toBeLessThan(10);
  });

  test('keeps whitespace in preformatted text', () => {
    const range = rangeOver('<pre>line one\n  line two</pre>');
    expect(getRenderedTextFromRange(range).trim()).toBe('line one\n  line two');
  });

  test('returns bold and italic runs from the computed styles', () => {
    const range = rangeOver(
      '<p><span style="font-weight: 700">30</span> And Philip ran thither to ' +
        '<i style="font-style: italic">him</i> , and heard</p>',
    );
    expect(getRenderedRunsFromRange(range)).toEqual([
      { text: '30', bold: true, italic: false },
      { text: ' And Philip ran thither to ', bold: false, italic: false },
      { text: 'him', bold: false, italic: true },
      { text: ' , and heard', bold: false, italic: false },
    ]);
  });
});
