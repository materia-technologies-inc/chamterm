// Checks, on Windows, a launch as administrator in a directory whose instance is not, and the other way around. Run it as
// administrator: it starts the ordinary instances from there. Exits non-zero at the first check that fails.
//
//   bun tests/window/elevation.ts                 the build in dist/
//   bun tests/window/elevation.ts <executable>    a packaged or installed app
import { dlopen } from 'bun:ffi';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { directoryKey } from '../../src/host/directory-key.ts';
import { App, command, gone, newDirectory, temporary, testOptions, within } from './app.ts';

const executable = process.argv[2] && resolve(process.argv[2]);
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const { IsUserAnAdmin } = dlopen('shell32.dll', { IsUserAnAdmin: { args: [], returns: 'bool' } }).symbols;
if (!IsUserAnAdmin()) {
  console.error('FAILED: run this check as administrator');
  process.exit(1);
}
const user32 = dlopen('user32.dll', {
  FindWindowExW: { args: ['ptr', 'ptr', 'ptr', 'ptr'], returns: 'ptr' },
  GetWindowThreadProcessId: { args: ['ptr', 'ptr'], returns: 'u32' },
  IsWindowVisible: { args: ['ptr'], returns: 'bool' },
  SendMessageW: { args: ['ptr', 'u32', 'usize', 'i64'], returns: 'i64' },
}).symbols;
const { OpenProcess, CloseHandle } = dlopen('kernel32.dll', {
  OpenProcess: { args: ['u32', 'bool', 'u32'], returns: 'ptr' },
  CloseHandle: { args: ['ptr'], returns: 'bool' },
}).symbols;
const { NtSuspendProcess } = dlopen('ntdll.dll', { NtSuspendProcess: { args: ['ptr'], returns: 'i32' } }).symbols;

const directory = newDirectory('elevation');
/** Where Chromium writes which port it took. A launch and the instance that opens after it cannot have the same one. */
const portFile = join(temporary, 'data', 'instances', directoryKey(directory), 'DevToolsActivePort');
const started = new Set<number>();

/** Starts a command line as the basic user of the software restriction policies, who has no administrator rights. */
function startOrdinary(line: string): void {
  const { status, stdout } = spawnSync('runas.exe', ['/trustlevel:0x20000', line], { encoding: 'utf8' });
  assert.equal(status, 0, `runas: ${stdout}`);
}

/** Starts ChamTerm in the directory, as administrator or without those rights, and gives its process. */
async function launch(elevated: boolean): Promise<number> {
  const before = processes();
  rmSync(portFile, { force: true });
  const line = [...command(executable), ...testOptions(0), directory];
  if (elevated) spawn(line[0]!, line.slice(1), { stdio: ['ignore', 'ignore', 'pipe'] });
  else startOrdinary(line.map((part) => `"${part}"`).join(' '));
  return within(20, 'the launch to start', (async () => {
    for (;;) {
      const pid = processes().find((each) => !before.includes(each));
      if (pid) {
        started.add(pid);
        return pid;
      }
      await Bun.sleep(50);
    }
  })());
}

/** The processes of ChamTerm in the directory, without those that Electron starts for itself. */
function processes(): number[] {
  const query = `Get-CimInstance Win32_Process -Filter "CommandLine LIKE '%remote-debugging-port=0%' AND (Name = 'electron.exe' OR Name = 'ChamTerm.exe')" | Where-Object { $_.CommandLine.Contains('${temporary}') -and !$_.CommandLine.Contains('--type=') } | ForEach-Object ProcessId`;
  const { stdout } = spawnSync('powershell.exe', ['-NoProfile', '-Command', query], { encoding: 'utf8' });
  return stdout.split(/\s+/).filter(Boolean).map(Number);
}

/** The instance that a launch opened. */
async function opened(elevated: boolean): Promise<{ app: App; pid: number }> {
  const port = await within(30, 'the instance to open', (async () => {
    for (;;) {
      const written = existsSync(portFile) && /^\d+(?=\n)/.exec(readFileSync(portFile, 'utf8'))?.[0];
      if (written) return written;
      await Bun.sleep(50);
    }
  })());
  const app = await App.connect(port);
  await app.shellReady();
  await app.type(`echo "admin:$([Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')):"`);
  assert.equal((await app.until('the shell to say its rights', /^admin:(True|False):$/m))[1], elevated ? 'True' : 'False');
  const [pid, ...others] = processes();
  assert.ok(pid && !others.length, 'the instance is not alone');
  started.add(pid);
  return { app, pid };
}

/** The message box that a process shows. */
async function box(pid: number, what: string): Promise<number> {
  const className = Buffer.from('#32770\0', 'utf16le');
  return within(45, what, (async () => {
    for (;;) {
      const owner = new Uint32Array(1);
      for (let at = user32.FindWindowExW(null, null, className, null); at; at = user32.FindWindowExW(null, at, className, null)) {
        user32.GetWindowThreadProcessId(at, owner);
        if (owner[0] === pid && user32.IsWindowVisible(at)) return at as number;
      }
      await Bun.sleep(100);
    }
  })());
}

/** Presses a button of the question: Electron numbers them from 100. */
const press = (window: number, button: 0 | 1) => user32.SendMessageW(window as never, 0x400 + 102, 100 + button, 0);

try {
  const rights = join(temporary, 'rights.txt');
  const system = join(process.env.SystemRoot!, 'System32');
  startOrdinary(`"${system}\\cmd.exe" /c "${system}\\whoami.exe /groups > "${rights}" & echo end >> "${rights}""`);
  await within(20, 'the rights of an ordinary launch', (async () => { while (!existsSync(rights) || !/end/.test(readFileSync(rights, 'utf8'))) await Bun.sleep(50); })());
  const level = /Mandatory Label\\(\w+)/.exec(readFileSync(rights, 'utf8'))?.[1];
  saw('rights', `an ordinary launch has integrity level ${level}`);
  assert.equal(level, 'Medium', 'the integrity level of an ordinary launch');

  await launch(true);
  const first = await opened(true);
  await first.app.evaluate(`workspace.groups.rename(workspace.groups.list[0], 'kept')`);

  const refused = await launch(false);
  press(await box(first.pid, 'the question'), 1);
  await within(20, 'the launch to end', gone(refused));
  assert.deepEqual(processes(), [first.pid]);
  await first.app.type(`echo ('still' + '-here')`);
  await first.app.until('the instance to answer', /^still-here$/m);
  saw('no', 'the launch ends, and the instance goes on');

  await launch(false);
  press(await box(first.pid, 'the question'), 0);
  await within(20, 'the instance as administrator to end', gone(first.pid));
  const second = await opened(false);
  assert.equal(await second.app.evaluate('workspace.groups.list[0].name'), 'kept');
  saw('ordinary', 'an instance as administrator closes for a launch without those rights, which has its layout');

  await launch(true);
  press(await box(second.pid, 'the question'), 0);
  await within(20, 'the ordinary instance to end', gone(second.pid));
  const third = await opened(true);
  assert.equal(await third.app.evaluate('workspace.groups.list[0].name'), 'kept');
  saw('elevated', 'an ordinary instance closes for a launch as administrator, which has its layout');

  const handle = OpenProcess(0x0800, false, third.pid);
  assert.ok(handle, 'the instance cannot be suspended');
  assert.equal(NtSuspendProcess(handle), 0);
  CloseHandle(handle);
  await box(await launch(false), 'the refusal');
  process.kill(third.pid, 0);
  saw('refused', 'a launch says that it cannot open when the instance does not answer, and leaves it alone');
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
for (const pid of started) {
  try {
    process.kill(pid, 'SIGKILL');
    await within(5, 'the end', gone(pid));
  } catch {
    // It has ended.
  }
}
process.exit();
