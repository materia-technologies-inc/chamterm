/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

// Runs the machine's own default shell in a real pseudoterminal. On Node, not Bun: node-pty gives no output under Bun on
// macOS and Linux (https://github.com/oven-sh/bun/issues/25822). The tests run at the same time, each with a session of its own, because a shell can take seconds to
// start.
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { after, describe, test } from 'node:test';
import { shellProfiles } from '../../src/shell/profiles.ts';
import { type Session, startSession } from '../../src/shell/session.ts';

const WINDOWS = process.platform === 'win32';
const directory = realpathSync.native(mkdtempSync(join(tmpdir(), 'chamterm-session-')));
const started: Session[] = [];

/** A program that starts itself once more, and stays, as its child does, until it is ended. */
const stay = join(directory, 'stay.mjs');
writeFileSync(stay, `import { spawn } from 'node:child_process';
  console.log(process.argv[2] + '=' + process.pid + ':');
  if (!process.argv[2].endsWith('-child')) spawn(process.execPath, [import.meta.filename, process.argv[2] + '-child'], { stdio: 'inherit' });
  setInterval(() => {}, 1000);`);
const inBackground = (name: string) => WINDOWS ? `Start-Process -NoNewWindow '${process.execPath}' '${stay}','${name}'` : `'${process.execPath}' '${stay}' ${name} &`;

after(async () => {
  await Promise.all(started.map((session) => session.end()));
  rmSync(directory, { recursive: true, force: true });
});

/** A session in the default shell, and a way to wait for its output. Wide, so that no line wraps. */
async function start(shell?: { file: string; args: string[]; env?: Record<string, string> }) {
  if (!shell) {
    const { file, args, env } = (await shellProfiles())[0]!;
    // What the tests type stays out of the user's PowerShell history.
    shell = { file, args: WINDOWS ? [...args, '; Set-PSReadLineOption -HistorySaveStyle SaveNothing'] : args, ...(env ? { env } : {}) };
  }
  const decoder = new StringDecoder('utf8');
  // The latest output only, and a count of the carets in all of it: a flood comes in thousands of small pieces.
  let recent = '';
  let carets = 0;
  let wake = () => {};
  const session = startSession({
    shell, cwd: directory, cols: 300, rows: 50,
    output: (more) => {
      const text = decoder.write(Buffer.from(more));
      // ConPTY asks the terminal where the cursor is, and waits for the answer. The question can be split in two.
      const questions = (recent.slice(-3) + text).split('\x1b[6n').length - 1;
      for (let i = 0; i < questions; i++) session.write('\x1b[1;1R');
      carets += text.split('^').length - 1;
      recent = (recent + text).slice(-20_000);
      wake();
    },
  });
  started.push(session);
  const seen = () => recent;
  /** Waits until the output matches; the test's own time limit ends a wait that never does. */
  const until = async (pattern: RegExp) => {
    for (;;) {
      const match = pattern.exec(seen());
      if (match) return match;
      await new Promise<void>((resolve) => { wake = resolve; });
    }
  };
  return { session, seen, carets: () => carets, until, type: (line: string) => session.write(`${line}\r`) };
}

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe('a terminal session', { concurrency: true, timeout: 15_000 }, () => {
  // The output looked for never stands in the typed line itself, which the shell shows too.
  test('echo returns its output', async () => {
    const { type, until } = await start();
    type(WINDOWS ? 'echo ("ret" + "urned")' : "echo ret''urned");
    await until(/returned/);
  });

  test('the shell starts in the directory asked for', async () => {
    const { type, until } = await start();
    type(WINDOWS ? 'echo ("a" + "t:${PWD}:")' : `echo a''"t:$PWD:"`);
    assert.equal((await until(/at:([^\r\n]+):/))[1], directory);
  });

  test('a resize reaches the program', async () => {
    const { session, type, until } = await start();
    session.resize(123, 45);
    type(WINDOWS ? 'echo "size:$($Host.UI.RawUI.WindowSize.Height) $($Host.UI.RawUI.WindowSize.Width):"' : 'echo "size:$(stty size):"');
    assert.equal((await until(/size:(\d+ \d+):/))[1], '45 123');
  });

  test('all output has come by the time the exit is reported', async () => {
    const { session, seen, type } = await start();
    type(WINDOWS ? '1..500 | % { "row$_" }; "la" + "st"; exit' : "for i in $(seq 500); do echo row$i; done; echo la''st; exit");
    await session.exited;
    assert.match(seen(), /last\r?\n/);
  });

  test('a paused session holds its program back, loses nothing, and can be ended', async () => {
    const { session, carets, type, until } = await start();
    const program = join(directory, 'flood.mjs');
    // Counts on the side what it could write, 1 MB at a time.
    writeFileSync(program, `import { appendFileSync } from 'node:fs';
      console.log('flood' + '-starts');
      const block = Buffer.from('^'.repeat(1023) + '\\n').toString().repeat(1024);
      for (let i = 1; i <= 20; i++) { await new Promise((done) => process.stdout.write(block, done)); appendFileSync(process.argv[2], '.'); }
      console.log('flood' + '-ends');`);
    const progress = join(directory, 'flood.txt');
    writeFileSync(progress, '');
    type(`${WINDOWS ? '& ' : ''}'${process.execPath}' '${program}' '${progress}'`);
    await until(/flood-starts/);
    session.pause();
    // It comes to a stop once every buffer on the way is full: two looks half a second apart see the same.
    const written = () => readFileSync(progress, 'utf8').length;
    for (let before = -1; before !== written();) {
      before = written();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.ok(written() < 20, `it wrote ${written()} MB while the session was paused`);
    session.resume();
    await until(/flood-ends/);
    assert.equal(carets(), 20 * 1024 * 1023);
    session.pause();
    await session.end();
  });

  test('a session is busy while a program runs in it, in front or in the background', async () => {
    const { session, type, until } = await start();
    type(WINDOWS ? "echo ('re' + 'ady')" : "echo re''ady");
    await until(/ready/);
    assert.equal(await session.busy(), false);
    type(inBackground('busy'));
    const pid = Number((await until(/busy=(\d+):/))[1]);
    assert.equal(await session.busy(), true);
    assert.ok((await session.programs()).includes(pid));
    await session.end();
    assert.equal(await session.busy(), false);
  });

  test('the exit code is reported, and a resize or a write after the exit does nothing', async () => {
    const { session, type } = await start();
    type('exit 3');
    assert.equal(await session.exited, 3);
    session.resize(80, 24);
    session.write('x');
    assert.equal(await session.end(), 3);
  });

  test('ending a session leaves no process behind, in front, in the background or below another', async () => {
    const { session, type, until } = await start();
    type(inBackground('back'));
    const pids = [Number((await until(/back=(\d+):/))[1]), Number((await until(/back-child=(\d+):/))[1]), session.pid];
    type(`${WINDOWS ? '& ' : ''}'${process.execPath}' '${stay}' front`);
    pids.push(Number((await until(/front=(\d+):/))[1]), Number((await until(/front-child=(\d+):/))[1]));
    assert.ok(!pids.includes(0));
    assert.deepEqual(pids.filter(isRunning), pids);
    await session.end();
    while (pids.some(isRunning)) await new Promise(setImmediate);
  });

  test('héllo € typed ten times comes back intact', async () => {
    const { type, until } = await start();
    for (let i = 1; i <= 10; i++) type(WINDOWS ? `echo ('héllo €' + ${i} + ':')` : `echo 'héllo €'${i}':'`);
    for (let i = 1; i <= 10; i++) await until(new RegExp(`héllo €${i}:`));
  });

  test('PowerShell reports its directory and each finished command, and keeps the prompt of the user', async (t) => {
    const shell = (await shellProfiles()).find(({ file }) => /[\\/]pwsh(\.exe)?$/.test(file));
    if (!shell) return t.skip('no PowerShell 7 here: install it from https://aka.ms/powershell, then run this file');
    const { type, until } = await start({ ...shell, args: [...shell.args, '; Set-PSReadLineOption -HistorySaveStyle SaveNothing'] });
    const seen = join(directory, 'my code');
    mkdirSync(seen);
    await until(/\]9;9;[^>]*chamterm-session-/);
    type(`cd '${seen}'`);
    await until(/\]9;9;[^>]*my code/);
    // As a profile sets a prompt, which looks at whether the last command failed.
    type("$global:ChamTermPrompt = { ('failed', 'worked')[[int]$?] + '>' }; Get-Item nothing-here -ErrorAction SilentlyContinue");
    await until(/failed>/);
    type("echo ('o' + 'k')");
    await until(/ok[^]*\]133;D..\]133;A[^]*worked>/);
  });

  for (const name of WINDOWS ? [] : ['zsh', 'bash']) {
    test(`${name} says when a command has finished, and reads the startup files of the user`, async (t) => {
      const shell = (await shellProfiles()).find(({ file }) => file.endsWith(`/${name}`));
      // Linux's runner has no zsh; macOS's has both.
      if (!shell && process.platform === 'linux' && name === 'zsh') return t.skip('no zsh here: `sudo apt install zsh`, then run this file');
      assert.ok(shell, `${name} is not found`);
      const home = join(directory, `home of ${name}`);
      mkdirSync(home);
      const files = name === 'zsh' ? ['.zshenv', '.zshrc'] : process.platform === 'darwin' ? ['.bash_profile'] : ['.bashrc'];
      for (const file of files) writeFileSync(join(home, file), `READ="$READ${file} "\nPS1='${name === 'zsh' ? '%?' : '$?'}>'\n`);
      const { type, until } = await start({ ...shell, env: { ...shell.env, HOME: home } });
      await until(/\]133;D..\]133;A[^]*0>/);
      type('echo "read:$READ:${ZDOTDIR-none}:"; (exit 7)');
      assert.equal((await until(/read:([^:\r\n$]*:[^:\r\n]*):/))[1], `${files.join(' ')} :none`);
      await until(/\]133;D..\]133;A[^]*7>/);
    });
  }

  if (WINDOWS) {
    test('a shell in WSL says when a command has finished, and where it is', async (t) => {
      const shell = (await shellProfiles()).find(({ id }) => id.startsWith('wsl:Ubuntu'));
      // The Windows runner has no distribution.
      if (!shell) return t.skip('no Ubuntu in WSL here: `wsl --install Ubuntu`, then run this file');
      const { type, until } = await start(shell);
      await until(/\]133;D[^]*\]133;A/);
      type("unset HISTFILE; PS1='$?>'; cd /usr/bin; (exit 7)");
      await until(/\]133;D[^]*\]133;A[^]*\]9;9;\\\\wsl[^\\]*\\Ubuntu[^\\]*\\usr\\bin[^]*7>/);
      type('cd /mnt/c; echo "read:${CHAMTERM_INTEGRATION-none}:$(alias ls)"');
      await until(/\]9;9;C:\\[^]*0>/);
      // From the user's own .bashrc, which Ubuntu gives everyone.
      await until(/read:none:alias ls/);
    });

    test('Command Prompt says where it is', async () => {
      const { type, until } = await start((await shellProfiles()).find(({ id }) => id === 'cmd'));
      type('cd /d C:\\Windows');
      await until(/\]9;9;C:\\Windows[^]*C:\\Windows>/);
    });
  }

  // Windows ends a console's programs itself; there is nothing for them to ignore.
  if (!WINDOWS) {
    test('a shell that ignores the request to end is killed', async () => {
      const { session, until } = await start({ file: '/bin/sh', args: ['-c', "trap '' HUP; echo ready; while :; do sleep 0.1; done"] });
      await until(/ready/);
      await session.end();
      assert.ok(!isRunning(session.pid));
    });
  }

  test('a shell that cannot be started reports an exit', async () => {
    const file = join(directory, 'not-a-program.exe');
    writeFileSync(file, 'text');
    const { session } = await start({ file, args: [] });
    assert.notEqual(await session.exited, 0);
  });

  test('the exit is reported while a program that the shell left behind still runs', async () => {
    const { session, type, until } = await start();
    type(inBackground('left'));
    await until(/left-child=\d+:/);
    type(WINDOWS ? 'exit 4' : 'disown; exit 4');
    assert.equal(await session.exited, 4);
  });
});
