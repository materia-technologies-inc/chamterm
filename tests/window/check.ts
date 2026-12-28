// Checks ChamTerm in a real window, and prints what each check saw. Exits non-zero at the first that fails.
//
//   bun tests/window/check.ts                 the build in dist/
//   bun tests/window/check.ts <executable>    a packaged or installed app
//
// Leaves a picture of the window in light and in dark in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { App, within } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const app = await App.start(process.argv[2]);
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

/** How bright a CSS color is, from 0 to 1. */
const brightness = (color: string) => {
  const [r, g, b] = color.match(/[\d.]+/g)!.map(Number) as [number, number, number];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

type Look = { page: string; button: string; width: number; height: number; font: boolean };

async function look(scheme: 'light' | 'dark'): Promise<Look> {
  await app.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const seen = await app.evaluate<Omit<Look, 'button'> & { x: number; y: number }>(`(async () => {
    await customElements.whenDefined('cw-button');
    const button = document.querySelector('cw-button');
    await button.updateComplete;
    await document.fonts.ready;
    // The theme comes after the elements, once Chameleon has loaded its color code.
    while (!getComputedStyle(document.documentElement).getPropertyValue('--ct-sys-color-surface')) await new Promise(requestAnimationFrame);
    const { x, y, width, height } = button.getBoundingClientRect();
    return { page: getComputedStyle(document.body).backgroundColor, width, height, x: x + 12, y: y + height / 2,
      font: document.fonts.check('500 14px "Noto Sans"') };
  })()`);
  // Chameleon's shadow roots are closed, so the button's color is read from the picture, left of its label. Its colors
  // change with a transition: the picture is taken again until two in a row are the same.
  let picture = '';
  for (let previous = null; previous !== picture;) {
    previous = picture;
    picture = (await app.send('Page.captureScreenshot')).data;
  }
  mkdirSync(PICTURES, { recursive: true });
  writeFileSync(`${PICTURES}/${process.platform}-${scheme}.png`, Buffer.from(picture, 'base64'));
  const button = await app.evaluate<string>(`(async () => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob('${picture}'), (c) => c.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');
    canvas.drawImage(image, 0, 0);
    const scale = image.width / innerWidth;
    return 'rgb(' + [...canvas.getImageData(Math.round(${seen.x} * scale), Math.round(${seen.y} * scale), 1, 1).data].slice(0, 3).join(', ') + ')';
  })()`);
  return { ...seen, button };
}

try {
  assert.equal(await app.evaluate('document.title'), 'ChamTerm');
  if (process.platform === 'win32') {
    const title = Bun.spawnSync(['powershell.exe', '-NoProfile', '-Command', `(Get-Process -Id ${app.process.pid}).MainWindowTitle`]).stdout.toString().trim();
    assert.equal(title, 'ChamTerm', 'the title Windows shows');
  }
  if (process.platform === 'darwin') {
    const asked = Bun.spawnSync(['osascript', '-e', `tell application "System Events" to get name of window 1 of (first process whose unix id is ${app.process.pid})`]);
    assert.equal(asked.stdout.toString().trim(), 'ChamTerm', `the title macOS shows: ${asked.stderr}`);
  }
  saw('title', 'ChamTerm');

  assert.equal(await app.evaluate('chamterm.platform'), process.platform);
  assert.equal(await app.evaluate('typeof require + typeof process + typeof module'), 'undefined'.repeat(3), 'the page must have no Node');
  saw('bridge', 'the page has the bridge, and no Node');

  const light = await within(10, 'the light theme', look('light'));
  const dark = await within(10, 'the dark theme', look('dark'));
  assert.ok(light.width > 40 && light.height > 20, `cw-button is ${light.width} x ${light.height}`);
  assert.ok(light.font, 'Noto Sans is not loaded');
  saw('cw-button', `rendered, ${Math.round(light.width)} x ${Math.round(light.height)}`);

  assert.ok(brightness(light.page) > 0.8, `the page in light is ${light.page}`);
  assert.ok(brightness(dark.page) < 0.2, `the page in dark is ${dark.page}`);
  assert.ok(new Set([light.button, light.page, dark.button, dark.page]).size === 4, `cw-button is ${light.button} in light and ${dark.button} in dark`);
  saw('theme', `light: page ${light.page}, button ${light.button}; dark: page ${dark.page}, button ${dark.button}`);

  // An unlicensed component logs an error, as does anything the content security policy blocks.
  assert.deepEqual(app.errors, [], 'the page logged errors');
  saw('errors', 'none, so the Chameleon license holds');

  await app.evaluate('setTimeout(() => window.close())');
  assert.equal(await within(15, 'the app to end after its window closed', app.exited), 0, 'the exit code');
  saw('exit', 'the window closed and the app ended');
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  for (const logged of app.errors) console.error(`the page logged: ${logged}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
