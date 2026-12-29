// Checks ChamTerm and its terminal in a real window, and prints what each check saw. Exits non-zero at the first that fails.
//
//   bun tests/window/check.ts                 the build in dist/
//   bun tests/window/check.ts <executable>    a packaged or installed app
//
// Leaves pictures of the window, in light, in dark and with text in the terminal, in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { App, within } from './app.ts';
import { scroll } from './scroll.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const launched = performance.now();
const app = await App.start(process.argv[2]);
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

/** How bright a CSS color is, from 0 to 1. */
const brightness = (color: string) => {
  const [r, g, b] = color.match(/[\d.]+/g)!.map(Number) as [number, number, number];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

type Look = { page: string; button: string; edges: string[]; width: number; height: number; font: boolean };

/** The page and a Chameleon button in one color scheme. The page has no component of its own yet, so this adds one. */
async function look(scheme: 'light' | 'dark'): Promise<Look> {
  await app.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const seen = await app.evaluate<Omit<Look, 'button' | 'edges'> & { x: number; y: number }>(`(async () => {
    await customElements.whenDefined('cw-button');
    document.querySelector('cw-button')?.remove();
    const button = Object.assign(document.createElement('cw-button'), { variant: 'tonal', textContent: 'ChamTerm' });
    button.style.cssText = 'position: fixed; top: 50%; left: 50%; z-index: 100';
    document.body.append(button);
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
  const [button, ...edges] = await app.evaluate<string[]>(`(async () => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob('${picture}'), (c) => c.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');
    canvas.drawImage(image, 0, 0);
    const scale = image.width / innerWidth;
    const color = (x, y) => 'rgb(' + [...canvas.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data].slice(0, 3).join(', ') + ')';
    return [color(${seen.x}, ${seen.y}), color(1, 1), color(innerWidth - 2, 1), color(1, innerHeight - 2), color(innerWidth - 2, innerHeight - 2)];
  })()`);
  return { ...seen, button: button!, edges };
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
  for (const { page, edges } of [light, dark]) assert.deepEqual(edges, [page, page, page, page], 'the corners of the window, against the page');
  saw('theme', `light: page ${light.page}, button ${light.button}; dark: page ${dark.page}, button ${dark.button}`);

  await app.evaluate(`document.querySelector('cw-button').remove()`);
  await app.evaluate(`document.querySelector('.xterm-helper-textarea').focus()`);

  await app.shellReady();
  saw('prompt', `the shell answered ${Math.round(performance.now() - launched)} ms after launch`);

  const windows = process.platform === 'win32';
  // What is looked for never stands in the typed line itself, which the shell shows too.
  for (let i = 1; i <= 10; i++) {
    await app.type(windows ? `echo ('héllo €' + ' ${i}')` : `echo 'héllo €'' ${i}'`);
    await app.until(`héllo € ${i}`, new RegExp(`^héllo € ${i}$`, 'mu'));
  }
  saw('unicode', 'héllo € came back intact, 10 times of 10');
  writeFileSync(`${PICTURES}/${process.platform}-terminal.png`, Buffer.from((await app.send('Page.captureScreenshot')).data, 'base64'));

  const before = await app.evaluate<number>('terminal.cols');
  await app.send('Emulation.setDeviceMetricsOverride', { width: 700, height: 500, deviceScaleFactor: 0, mobile: false });
  const size = windows ? 'echo "size $($Host.UI.RawUI.WindowSize.Width) $($Host.UI.RawUI.WindowSize.Height)"' : 'echo "size $(tput cols) $(tput lines)"';
  const [cols, rows] = await within(10, 'the terminal to take the new size', app.evaluate<[number, number]>(`(async () => {
    while (terminal.cols === ${before}) await new Promise(requestAnimationFrame);
    return [terminal.cols, terminal.rows]; })()`));
  await app.type(size);
  await app.until(`the shell to see ${cols} x ${rows}`, new RegExp(`^size ${cols} ${rows}$`, 'm'));
  await app.send('Emulation.clearDeviceMetricsOverride');
  // The shell draws its prompt again for the old size, which is not to happen in the middle of the next check.
  await within(10, 'the terminal to take its old size again', app.evaluate(`(async () => { while (terminal.cols !== ${before}) await new Promise(requestAnimationFrame); })()`));
  await app.type(size);
  await app.until('the shell to see the old size again', new RegExp(`^size ${before} \\d+$`, 'm'));
  saw('resize', `a smaller window made the terminal ${cols} x ${rows}, and the shell sees it`);

  await app.type(windows ? '1..3 | % { "piped line $_" }' : 'printf "1\\n2\\n3\\n" | while read i; do echo "piped line $i"; done');
  await app.until('the pipeline', /^piped line 1\npiped line 2\npiped line 3$/m);
  saw('pipeline', 'ran as typed');

  // The interface cannot open a second terminal yet (step 1.7), but the bridge to the host carries several.
  const both = await within(60, 'a second terminal', app.evaluate<string[]>(`(async () => {
    const element = document.createElement('div');
    element.style.cssText = 'position: fixed; inset: 0';
    document.body.append(element);
    const second = openTerminal(element);
    const has = (terminal, text) => {
      const { active } = terminal.buffer;
      for (let i = 0; i < active.length; i++) if (active.getLine(i).translateToString(true) === text) return true;
      return false;
    };
    const until = async (terminal, text) => { while (!has(terminal, text)) await new Promise(requestAnimationFrame); };
    const say = (word) => ${windows} ? "echo ('" + word + "' + '-here')\\r" : 'echo ' + word + "''-here\\r";
    while (second.buffer.active.cursorX === 0) await new Promise(requestAnimationFrame);
    second.input(say('second'));
    terminal.input(say('first'));
    await until(second, 'second-here');
    await until(terminal, 'first-here');
    const mixed = [has(terminal, 'second-here') && 'the first shows the second', has(second, 'first-here') && 'the second shows the first'];
    second.input('exit\\r');
    terminal.input(say('still'));
    await until(terminal, 'still-here');
    element.remove();
    terminal.focus();
    return mixed.filter(Boolean);
  })()`));
  assert.deepEqual(both, [], 'two terminals in one window');
  saw('two', 'a second terminal has a shell of its own, and the window outlives it');

  await app.evaluate(`location.assign('https://example.invalid/')`);
  await app.evaluate(`void window.open('https://example.invalid/')`);
  await app.type('echo page-here');
  await app.until('the page to stay', /^page-here$/m);
  assert.match(await app.evaluate('location.href'), /^file:.*index\.html$/);
  saw('page', 'cannot leave ChamTerm');

  const { fps, seconds, renderer } = await scroll(app);
  // GitHub's Linux runner has no WebGL, which the DOM renderer is for. Windows and macOS must have it.
  const webgl = process.platform !== 'linux' || await app.evaluate<boolean>(`Boolean(document.createElement('canvas').getContext('webgl2'))`);
  assert.equal(renderer, webgl ? 'webgl' : 'dom', 'what draws the terminal');
  saw('scroll', `${renderer}, ${fps.toFixed(1)} frames per second for ${seconds.toFixed(1)} s`);

  // xterm.js waits three seconds for a lost context to come back.
  if (webgl) await within(15, 'the DOM renderer to take over', app.evaluate(`(async () => {
    for (const canvas of document.querySelectorAll('.xterm-screen canvas')) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context').loseContext();
    while (!document.querySelector('.xterm-rows')) await new Promise(requestAnimationFrame); })()`));
  await app.type('echo drawn-again');
  await within(15, 'text from the DOM renderer', app.evaluate(`(async () => {
    while (!document.querySelector('.xterm-rows').textContent.includes('drawn-again')) await new Promise(requestAnimationFrame); })()`));
  saw('fallback', webgl ? 'the DOM renderer took over when the WebGL context was lost' : 'the DOM renderer draws, since there is no WebGL here');

  // An unlicensed component logs an error, as does anything the content security policy blocks.
  assert.deepEqual(app.errors, [], 'the page logged errors');
  saw('errors', 'none, so the Chameleon license holds');

  // The window can close before it answers for the last key.
  app.type('exit').catch(() => {});
  assert.equal(await within(15, 'the app to end after its shell exited', app.exited), 0, 'the exit code');
  saw('exit', 'the shell exited, the window closed and the app ended');
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  for (const logged of app.errors) console.error(`the page logged: ${logged}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
