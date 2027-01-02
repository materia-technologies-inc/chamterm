/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-29  Mark Stega & Claude
 *              Created
 */

// Checks how ChamTerm starts: from a shell, with and without a path, and from the desktop. Exits non-zero at the first
// check that fails.
//
//   bun tests/window/launch.ts                 the build in dist/
//   bun tests/window/launch.ts <executable>    a packaged or installed app
import { dlopen } from 'bun:ffi';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn as spawnInConsole } from 'node-pty';
import { directoryKey } from '../../src/host/directory-key.ts';
import { App, command, findPage, freePort, gone, newDirectory, portIn, temporary, testOptions, within } from './app.ts';

const executable = process.argv[2] && resolve(process.argv[2]);
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const directory = newDirectory('my code');

/** The windows still open, which a check that fails leaves behind. */
const open = new Set<App>();

/** The directory that the shell in the window works in. */
async function shellDirectory(app: App): Promise<string> {
  open.add(app);
  await app.shellReady();
  await app.type(windows ? 'echo "at:${PWD}:"' : 'echo "at:$PWD:"');
  return (await app.until('the shell to say where it is', /^at:(.+):$/m))[1]!;
}

async function close(app: App): Promise<void> {
  void app.evaluate('window.close()').catch(() => {});
  await within(15, 'the app to end', app.exited);
  open.delete(app);
}

/** Runs a command to its end. */
function runToEnd(file: string, args: string[]): Promise<{ code: number | null; errors: string }> {
  const child = spawn(file, args, { cwd: temporary, stdio: ['ignore', 'ignore', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (data: Buffer) => { errors += data; });
  return within(30, `${file} to end`, new Promise((done) => child.on('close', (code) => done({ code, errors }))));
}

async function fromShell(): Promise<void> {
  const forms: [string, string[], string][] = [['chamterm', [], directory], ['chamterm .', ['.'], directory], ['chamterm "my code"', ['my code'], temporary]];
  for (const [form, args, cwd] of forms) {
    const app = await App.start(executable, args, cwd);
    assert.equal(await shellDirectory(app), directory, form);
    await close(app);
  }
  saw('paths', 'chamterm, chamterm . and chamterm "my code" open the same directory');
}

async function wrongPath(): Promise<void> {
  const [file, ...before] = command(executable);
  const { code, errors } = await runToEnd(file, [...before, 'missing']);
  assert.equal(code, 1, 'the exit code');
  assert.ok(errors.includes(`chamterm: there is no directory ${join(temporary, 'missing')}`), errors);
  saw('mistake', 'a missing directory is an error on stderr, with exit code 1 and no window');
}

/** On Windows ChamTerm would share the console of the shell it is typed in, whose Ctrl+C and end would end it. */
async function outlivesConsole(): Promise<void> {
  const port = await freePort();
  // cmd, which keeps no history of what this types.
  const shell = spawnInConsole('cmd.exe', ['/d'], { cwd: directory, cols: 200, rows: 30, useConptyDll: true });
  let output = '';
  shell.onData((data) => {
    output += data;
    if (data.includes('\x1b[6n')) shell.write('\x1b[1;1R');
  });
  const until = async (text: string) => { while (!output.includes(text)) await Bun.sleep(20); };
  await within(15, 'cmd', until('my code>'));
  shell.write(`${command(executable).map((part) => `"${part}"`).join(' ')} ${testOptions(port).join(' ')}\r`);
  const app = await App.connect(port);
  assert.equal(await shellDirectory(app), directory);
  // Once cmd answers again, the programs in its console have had the Ctrl+C.
  shell.write('\x03');
  shell.write('echo inter^rupted\r');
  await within(15, 'cmd to answer after Ctrl+C', until('interrupted'));
  await app.type("echo ('still' + '-here')");
  await app.until('ChamTerm to outlive Ctrl+C', /^still-here$/m);
  shell.kill();
  // node-pty under Bun does not report the exit.
  await within(15, 'the console to close', gone(shell.pid));
  await app.type("echo ('and' + '-here')");
  await app.until('ChamTerm to outlive the console', /^and-here$/m);
  await close(app);
  saw('console', 'Ctrl+C in the shell that started ChamTerm, and closing it, leave ChamTerm running');
}

/** The command on macOS and Linux, in a packaged app, through a link as on PATH. */
async function shellCommand(script: string): Promise<void> {
  const chamterm = join(temporary, 'chamterm');
  symlinkSync(script, chamterm);
  const port = await freePort();
  assert.deepEqual(await runToEnd(chamterm, [...testOptions(port), 'my code']), { code: 0, errors: '' });
  const app = await App.connect(port);
  assert.equal(await shellDirectory(app), directory);
  await close(app);
  const { code, errors } = await runToEnd(chamterm, ['missing']);
  assert.equal(code, 1, 'the exit code');
  assert.equal(errors, `chamterm: there is no directory ${join(temporary, 'missing')}\n`);
  saw('command', 'bin/chamterm starts ChamTerm, returns to the shell, and reports a missing directory');
}

/** An AppImage is its own command. A shell in it gets nothing of the image's own environment. */
async function shellInImage(): Promise<void> {
  const app = await App.start(executable, [], directory);
  await shellDirectory(app);
  // ChamTerm itself has it, or this would prove nothing.
  const inImage = readdirSync('/proc').filter((id) => /^\d+$/.test(id)).some((id) => {
    try {
      return readFileSync(`/proc/${id}/environ`, 'utf8').split('\0').includes(`APPIMAGE=${executable}`);
    } catch {
      return false; // It has ended, or is another user's.
    }
  });
  assert.ok(inImage, 'no process has the environment of the image');
  await app.type('echo "image:$APPIMAGE$APPDIR:$(env | grep -c /tmp/.mount_):"');
  assert.equal((await app.until('the shell to show its environment', /^image:(.*):$/m))[1], ':0');
  await close(app);
  saw('image', 'a shell in the AppImage has the environment that ChamTerm was started with');
}

const PICKER = 'Open a directory in ChamTerm';

/** Starts ChamTerm on Windows as Explorer does, without a console, and gives its process id. */
async function startWithoutConsole(name: string): Promise<number> {
  // Electron joins the console of the process that starts it, so the one between has none. Bun ends what it started when
  // it ends itself, but for what is detached.
  const between = join(temporary, `start-${name}.cjs`);
  const started = join(temporary, `started-${name}`);
  const [file, ...before] = command(executable);
  writeFileSync(between, `const app = require('node:child_process').spawn(${JSON.stringify(file)}, ${JSON.stringify([...before, ...testOptions(0)])}, { detached: true, stdio: 'ignore' });
    require('node:fs').writeFileSync(${JSON.stringify(started)}, String(app.pid));
    app.unref();`);
  spawn(process.execPath, [between], { detached: true, stdio: 'ignore' }).unref();
  return within(15, 'the app to start', (async () => {
    for (;;) {
      const id = existsSync(started) && Number(readFileSync(started, 'utf8'));
      if (id) return id;
      await Bun.sleep(20);
    }
  })());
}

type Handle = NonNullable<ReturnType<ReturnType<typeof windowsApi>['FindWindowExW']>>;

const windowsApi = () => dlopen('user32.dll', {
  FindWindowExW: { args: ['ptr', 'ptr', 'ptr', 'ptr'], returns: 'ptr' },
  GetWindowThreadProcessId: { args: ['ptr', 'ptr'], returns: 'u32' },
  IsWindowVisible: { args: ['ptr'], returns: 'i32' },
  PostMessageW: { args: ['ptr', 'u32', 'usize', 'i64'], returns: 'i32' },
}).symbols;

/** The window with this title that a process shows on Windows. */
function visibleWindow(api: ReturnType<typeof windowsApi>, id: number, title: string): Handle | null {
  const name = Buffer.from(`${title}\0`, 'utf16le');
  const owner = new Uint32Array(1);
  const seen = new Set<Handle>();
  for (let found = api.FindWindowExW(null, null, null, name); found && !seen.has(found); found = api.FindWindowExW(null, found, null, name)) {
    seen.add(found);
    api.GetWindowThreadProcessId(found, owner);
    if (owner[0] === id && api.IsWindowVisible(found)) return found;
  }
  return null;
}

/** Starts ChamTerm as the desktop does: canceling the picker opens no window, and Open opens one in the directory shown. */
async function fromDesktopOnWindows(): Promise<void> {
  const api = windowsApi();
  const WM_COMMAND = 0x111;
  for (const button of ['cancel', 'open'] as const) {
    const id = await startWithoutConsole(button);
    try {
      const picker = await within(30, 'the picker', (async () => {
        for (;;) {
          const shown = visibleWindow(api, id, PICKER);
          if (shown) return shown;
          await Bun.sleep(50);
        }
      })());
      assert.ok(!existsSync(join(temporary, 'data', 'instances', directoryKey(homedir()))), 'an instance opened beside the picker');
      api.PostMessageW(picker, WM_COMMAND, button === 'open' ? 1 : 2, 0);
      if (button === 'open') {
        // The picker's process starts another and ends. Both could not listen on one port, so each takes a free one, which
        // Chromium writes in the data folder.
        const file = join(temporary, 'data', 'instances', directoryKey(homedir()), 'DevToolsActivePort');
        const port = await within(30, 'the instance that the picker started', (async () => {
          for (;;) {
            const written = portIn(file);
            if (written) return written;
            await Bun.sleep(50);
          }
        })());
        const app = await App.connect(port);
        assert.equal((await shellDirectory(app)).toLowerCase(), homedir().toLowerCase());
        await close(app);
      }
      await within(15, `the app to end after ${button}`, gone(id));
    } catch (error) {
      try { process.kill(id); } catch {}
      throw error;
    }
  }
  saw('desktop', 'the picker opened; Cancel ended ChamTerm with no window, and Open opened one in the directory shown');
}

async function fromDesktopOnMac(): Promise<void> {
  const port = await freePort();
  const debug = `--remote-debugging-port=${port}`;
  const run = (file: string, args: string[]) => {
    const { status, stdout, stderr } = spawnSync(file, args, { encoding: 'utf8', timeout: 60_000 });
    assert.equal(status, 0, `${file}: ${stdout}${stderr}`);
    return stdout.trim();
  };
  run('open', ['-n', '-a', executable!.replace(/\/Contents\/.*/, ''), '--args', ...testOptions(port)]);
  const id = await within(30, 'the app', (async () => {
    for (;;) {
      const found = spawnSync('pgrep', ['-f', `MacOS/ChamTerm.*${debug}`], { encoding: 'utf8' }).stdout.trim().split('\n')[0];
      if (found) return Number(found);
      await Bun.sleep(50);
    }
  })());
  try {
    const picker = run('osascript', ['-e', `tell application "System Events"
      set chamterm to first process whose unix id is ${id}
      repeat 300 times
        if (count of windows of chamterm) > 0 then exit repeat
        delay 0.1
      end repeat
      return (name of window 1 of chamterm) as text
    end tell`]);
    assert.equal(await findPage(port), undefined, 'a window opened beside the picker');
    run('osascript', ['-e', `tell application "System Events"
      set frontmost of (first process whose unix id is ${id}) to true
      key code 53
    end tell`]);
    await within(15, 'the app to end after the picker was canceled', gone(id));
    saw('desktop', `the picker opened ("${picker}"), and canceling it ended ChamTerm with no window`);
  } catch (error) {
    try { process.kill(id); } catch {}
    throw error;
  }
}

let failed = false;
try {
  const script = executable && join(executable, mac ? '../../Resources/bin/chamterm' : '../resources/bin/chamterm');
  await fromShell();
  await wrongPath();
  if (windows) await outlivesConsole();
  else if (executable?.endsWith('.AppImage')) await shellInImage();
  else if (script) {
    assert.ok(existsSync(script), `${script} is missing`);
    await shellCommand(script);
  }
  if (windows) await fromDesktopOnWindows();
  else if (mac && executable) await fromDesktopOnMac();
} catch (error) {
  failed = true;
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  await Promise.allSettled([...open].map(close));
}
process.exit(failed ? 1 : 0);
