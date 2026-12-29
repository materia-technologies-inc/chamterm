// Measures a packaged ChamTerm on Windows or macOS, and writes a report to release/measurements/.
//
//   bun tests/measure/measure.ts [--quick] [--energy] <executable> [<installer or disk image>]
//
//   --quick     one launch, and no wait for a quiet Mac: whether the script works, for CI
//   --energy    macOS: the power used without ChamTerm, by an idle instance and by one scrolling. Asks for your password,
//               since powermetrics runs as root. Do it on a laptop with nothing else running; a virtual machine, a CI
//               runner among them, has no such figures
//
// Leave the computer alone while it runs, a few minutes: a covered window or a locked screen draws no frames.
// On Windows, measure an app on the C: drive, after a run that does not count: a new copy starts slowly at first, and on a
// ReFS drive PowerShell from the Microsoft Store starts slowly in every instance.
import { spawn } from 'node:child_process';
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus, loadavg, release, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { App, newDirectory, within } from '../window/app.ts';
import { scroll } from '../window/scroll.ts';
import { appDirectory, median, parsePower, processes, run, split, tree } from './processes.ts';

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const energy = args.includes('--energy');
const [executable, installer] = args.filter((arg) => !arg.startsWith('--')).map((file) => resolve(file));
if (!executable) throw new Error('name the executable to measure');
const mac = process.platform === 'darwin';
if (!mac && process.platform !== 'win32') throw new Error('measures on Windows and macOS only');
if (energy && !mac) throw new Error('--energy is for macOS');

const LAUNCHES = quick ? 1 : 5;
const TERMINALS = 10;
const INSTANCES = quick ? 2 : 5;
const POWER_SAMPLES = 20;
const directory = appDirectory(executable);
const lines: string[] = [];
const say = (line: string) => { console.log(line); lines.push(line); };

/** A file's or a directory's size; a link counts as itself, so that a macOS framework counts once. */
function size(path: string): number {
  const stat = lstatSync(path);
  return stat.isDirectory() ? readdirSync(path).reduce((sum, name) => sum + size(join(path, name)), 0) : stat.size;
}
const mb = (bytes: number) => `${Math.round(bytes / 2 ** 20)} MB`;
const spread = (values: number[], digits = 0) => `${median(values).toFixed(digits)} (${Math.min(...values).toFixed(digits)}–${Math.max(...values).toFixed(digits)})`;

/** Waits up to five minutes until background work on a Mac has settled; Windows has no load average. */
async function quiet(): Promise<void> {
  if (!mac || quick) return;
  const busy = Math.max(2, availableParallelism() * 0.15);
  for (const deadline = Date.now() + 300_000; loadavg()[0]! > busy;) {
    if (Date.now() > deadline) return say(`- Still busy after 5 minutes: load ${loadavg()[0]!.toFixed(1)}`);
    await Bun.sleep(5000);
  }
}

/** Starts ChamTerm and waits for its prompt. Gives the ms from launch until the window opened, painted and had a prompt. */
async function launch(directory = 'work'): Promise<{ app: App; window: number; paint: number; prompt: number }> {
  const app = await App.start(executable, [], newDirectory(directory));
  // The window opens empty and at once loads the page, whose clock starts there.
  const [window, paint, prompt] = await within(60, 'the prompt', app.evaluate<[number, number, number]>(`(async () => {
    const time = (name) => performance.getEntriesByName(name)[0]?.startTime;
    while (time('first-paint') === undefined || time('prompt') === undefined) await new Promise(requestAnimationFrame);
    return [0, time('first-paint'), time('prompt')].map((ms) => performance.timeOrigin + ms - ${app.launched});
  })()`));
  await app.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  return { app, window, paint, prompt };
}

/** Closes the window as its close button does, which ends the shells in it. */
async function close(app: App): Promise<void> {
  void app.evaluate('window.close()').catch(() => {});
  await within(15, 'the app to end', app.exited);
}

/** The memory of the instances together, once two samples in a row are within 2 percent. */
async function memory(...apps: App[]): Promise<ReturnType<typeof split>> {
  const sample = () => {
    const all = processes();
    return split(apps.flatMap(({ process }) => tree(all, process.pid!)), directory);
  };
  let last = sample();
  for (let i = 0; i < 15; i++) {
    await Bun.sleep(2000);
    const next = sample();
    if (Math.abs(next.app - last.app) < last.app * 0.02) return next;
    last = next;
  }
  say('- Memory did not settle within the samples taken');
  return last;
}

/** The median power of the whole machine over 20 seconds, in mW. */
async function power(): Promise<number> {
  await Bun.sleep(5000);
  const child = Bun.spawn(['sudo', 'powermetrics', '--samplers', 'cpu_power,gpu_power', '-i', '1000', '-n', String(POWER_SAMPLES)], { stdout: 'pipe', stderr: 'pipe' });
  const [output, errors] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  const samples = parsePower(output);
  if (samples.length === 0) throw new Error(`powermetrics gave no power (code ${await child.exited}): ${(errors || output).slice(0, 500)}`);
  return median(samples);
}

if (energy) run('sudo', ['-v']);
// Keeps the display awake while this runs.
if (mac) spawn('caffeinate', ['-dimsu', '-w', String(process.pid)], { stdio: 'ignore' });

say(`# ChamTerm measured, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC${quick ? ' (quick: only checks the script)' : ''}`);
say('');
say(`- System: ${mac ? `macOS ${run('sw_vers', ['-productVersion']).trim()}, ${run('sysctl', ['-n', 'hw.model']).trim()}` : `Windows ${release()}`}, ${cpus()[0]?.model.trim()}, ${Math.round(totalmem() / 2 ** 30)} GB`);
say(`- Script: ${run('git', ['-C', import.meta.dir, 'rev-parse', '--short', 'HEAD']).trim()}; app: ${executable}`);
if (installer) say(`- Download: ${mb(size(installer))}`);
say(`- Installed: ${mb(size(directory))}`);

if (energy) {
  await quiet();
  const without = await power();
  const { app } = await launch();
  const idle = await power();
  const scrolling = scroll(app, POWER_SAMPLES + 15);
  const busy = await power();
  await scrolling;
  await close(app);
  say(`- Power, median of ${POWER_SAMPLES} s: ${without} mW without ChamTerm, ${idle} mW with an idle instance (+${idle - without}), ${busy} mW scrolling (+${busy - without})`);
}

const times: { window: number; paint: number; prompt: number; fps: number }[] = [];
let renderer = '';
for (let i = 0; i <= LAUNCHES; i++) {
  await quiet();
  const { app, ...ms } = await launch();
  const scrolled = await scroll(app);
  await close(app);
  renderer = scrolled.renderer;
  const row = `window ${ms.window.toFixed(0)} ms, painted ${ms.paint.toFixed(0)} ms, prompt ${ms.prompt.toFixed(0)} ms, ${scrolled.fps.toFixed(1)} fps`;
  if (i === 0) say(`- First launch of the run: ${row}`);
  else {
    console.log(`  launch ${i + 1}: ${row}`);
    times.push({ ...ms, fps: scrolled.fps });
  }
}
say(`- The next ${LAUNCHES}, median (range), from launch: window open ${spread(times.map(({ window }) => window))} ms, painted ${spread(times.map(({ paint }) => paint))} ms, first prompt ${spread(times.map(({ prompt }) => prompt))} ms`);
say(`- Scrolling: ${spread(times.map(({ fps }) => fps), 1)} frames per second, ${renderer}`);

const show = ({ app, shells, count }: ReturnType<typeof split>) => `${mb(app)} in ${count} processes, and ${mb(shells)} for the shells`;
const apps = [(await launch()).app];
const idle = await memory(...apps);
say(`- Memory, one idle instance: ${show(idle)}`);
for (let i = 1; i < INSTANCES; i++) apps.push((await launch(`work-${i}`)).app);
const several = await memory(...apps);
say(`- Memory, ${INSTANCES} idle instances: ${show(several)}; ${mb(several.app / INSTANCES)} each`);
await Promise.all(apps.map(close));

const { app } = await launch();
// Each lies over the one before, which is then hidden, as a tab behind another is.
await within(120, `${TERMINALS} terminals`, app.evaluate(`(async () => {
  let before = document.getElementById('terminal-view');
  for (let i = 1; i < ${TERMINALS}; i++) {
    const element = document.createElement('div');
    element.style.cssText = 'position: fixed; inset: 0';
    document.body.append(element);
    before.style.display = 'none';
    before = element;
    const { buffer } = openTerminal(element);
    while (buffer.active.cursorX === 0) await new Promise(requestAnimationFrame);
  }
})()`));
const ten = await memory(app);
say(`- Memory, one instance with ${TERMINALS} terminals: ${show(ten)}; ${mb((ten.app - idle.app) / (TERMINALS - 1))} for each terminal after the first`);
await close(app);

const reports = join(import.meta.dir, '../../release/measurements');
mkdirSync(reports, { recursive: true });
const report = join(reports, `${process.platform}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.md`);
writeFileSync(report, `${lines.join('\n')}\n`);
console.log(`\nThe report: ${report}`);
process.exit(0);
