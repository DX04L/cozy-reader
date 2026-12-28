import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { mountBackgroundTexture, unmountBackgroundTexture } from '@/styles/textures';

// A solid red image, so any pixel tells whether the texture shows.
const RED =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="red"/></svg>',
  );

const pixelAt = async (x: number, y: number) => {
  const base64 = await page.screenshot({ save: false, scale: 'css' });
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  return [...context.getImageData(x, y, 1, 1).data.slice(0, 3)];
};

afterEach(() => {
  unmountBackgroundTexture(document);
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '';
});

// The installed web app fixes the page; a browser tab does not.
it.each(['fixed', 'static'])('shows the texture on a %s library page', async (position) => {
  document.documentElement.style.setProperty('--bg-texture-opacity', '1');
  document.documentElement.style.setProperty('--bg-texture-blend-mode', 'normal');
  document.body.innerHTML = `<div class="library-page ${position}"
    style="position:${position};inset:0;height:100vh;background:rgb(0,0,255)"></div>`;
  mountBackgroundTexture(document, { id: 'red', name: 'Red', url: RED, loaded: true });
  expect(await pixelAt(50, 50)).toEqual([255, 0, 0]);
});
