// Builds, packages and measures all three proofs of concept on a real Mac, and writes one report to send to Mark.
//
//   cd spikes && bun measure-mac.ts [launches]      (launches per spike after the first; default 3)
//
// Needs, before it starts: Xcode or its command line tools (swift, codesign, hdiutil), Node 26.13.1 (.node-version),
// pnpm 12.24.0 and Bun 1.4.5. The Electrobun spike downloads its tool, Hutch, into ~/.hutch, which adds itself to
// the shell's PATH.
//
// Leave the Mac alone while it runs, about 15 minutes, on mains power with the lid open: each launch brings its window
// to the front and measures scrolling there, and a window behind another, or a sleeping display, measures nothing.
//
// Each spike is built and packaged as a user would get it, launched once (the first launch, which for Electrobun
// unpacks the app), then launched again as many times as asked. Each launch runs the spike's own checks
// (bun check.ts): the window, the shell, the euro sign typed ten times, resize, a pipeline, the renderer and the
// scroll benchmark. The report goes to spikes/mac-results/; a failure in one spike does not stop the others.
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const launches = Number(process.argv[2] ?? 3);
if (process.platform !== "darwin") throw new Error("measure-mac.ts runs on macOS only");
if (!Number.isInteger(launches) || launches < 1) throw new Error(`launches must be a whole number, not ${process.argv[2]}`);

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.join(here, "mac-results");
mkdirSync(outDir, { recursive: true });
const report = path.join(outDir, `mac-${stamp}.md`);
const log = path.join(outDir, `mac-${stamp}.log`);
writeFileSync(log, "");

function say(line: string): void {
  console.log(line);
  appendFileSync(log, `${line}\n`);
}

/** Runs a command, its output to the log; returns its exit code and output. */
function run(cmd: string[], cwd: string, timeoutMs = 1_200_000): { code: number; out: string } {
  appendFileSync(log, `\n$ (${path.relative(here, cwd) || "."}) ${cmd.join(" ")}\n`);
  const result = Bun.spawnSync({ cmd, cwd, stdout: "pipe", stderr: "pipe", timeout: timeoutMs });
  const out = result.stdout.toString() + result.stderr.toString();
  appendFileSync(log, out);
  return { code: result.exitCode ?? -1, out };
}

const firstLine = (cmd: string[]) => run(cmd, here).out.trim().split("\n")[0] ?? "";

function size(p: string): number {
  const stat = lstatSync(p); // a link counts as itself, so a macOS app's frameworks are not counted twice
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(p).reduce((sum, name) => sum + size(path.join(p, name)), 0);
}
const mb = (p: string | undefined) => (p && existsSync(p) ? `${(size(p) / 2 ** 20).toFixed(1)} MB` : "—");

function find(dir: string, pattern: string): string | undefined {
  if (!existsSync(dir)) return undefined;
  const [match] = new Bun.Glob(pattern).scanSync({ cwd: dir, onlyFiles: false });
  return match ? path.join(dir, match) : undefined;
}

// The machine. Scrolling is measured in frames per second, which a 120 Hz display can raise above 60 in one engine
// and not another, so the display's refresh rate goes in the report.
say(`Measuring ChamTerm's proofs of concept on this Mac, ${launches} launches each after the first. Log: ${log}`);
const machine = [
  `- Model: ${firstLine(["sysctl", "-n", "hw.model"])}, ${firstLine(["sysctl", "-n", "machdep.cpu.brand_string"])}`,
  `- Memory: ${Math.round(Number(firstLine(["sysctl", "-n", "hw.memsize"])) / 2 ** 30)} GB`,
  `- macOS: ${firstLine(["sw_vers", "-productVersion"])} (${process.arch})`,
  `- Displays: ${
    run(["system_profiler", "SPDisplaysDataType"], here)
      .out.split("\n")
      .filter((l) => /Resolution|Refresh|UI Looks like|Main Display/.test(l))
      .map((l) => l.trim())
      .join("; ") || "unknown"
  }`,
  `- Tools: Bun ${Bun.version}, Node ${firstLine(["node", "--version"])}, pnpm ${firstLine(["pnpm", "--version"])}, ${firstLine(["swift", "--version"])}`,
  `- Commit: ${firstLine(["git", "rev-parse", "--short", "HEAD"])} on ${firstLine(["git", "rev-parse", "--abbrev-ref", "HEAD"])}`,
];
if (process.arch !== "arm64") say("Warning: this is not Apple silicon; the spikes package for arm64 only.");

type Spike = {
  name: string;
  dir: string;
  build: string[][];
  /** The disk image people download. */
  download: (dir: string) => string | undefined;
  /** The app to launch, ready to run; may copy it somewhere first. */
  app: (dir: string) => string | undefined;
  executable: string;
};

const spikes: Spike[] = [
  {
    name: "Electron",
    dir: "electron-poc",
    build: [["pnpm", "install", "--frozen-lockfile"], ["pnpm", "package"]],
    download: (dir) => find(path.join(dir, "release"), "*.dmg"),
    app: (dir) => find(path.join(dir, "release"), "mac*/*.app"),
    executable: "Contents/MacOS/ChamTerm PoC",
  },
  {
    name: "Electrobun",
    dir: "electrobun-poc",
    build: [["pnpm", "install", "--frozen-lockfile"], ["pnpm", "devkit"], ["pnpm", "package"]],
    download: (dir) => find(path.join(dir, "artifacts"), "*.dmg"),
    // As a user would: the app copied out of the disk image. Its first launch unpacks it in place.
    app: (dir) => {
      const dmg = find(path.join(dir, "artifacts"), "*.dmg");
      if (!dmg) return undefined;
      const mount = mkdtempSync(path.join(tmpdir(), "chamterm-dmg-"));
      if (run(["hdiutil", "attach", "-nobrowse", "-mountpoint", mount, dmg], here).code !== 0) return undefined;
      const inside = find(mount, "*.app");
      const target = mkdtempSync(path.join(tmpdir(), "chamterm-app-"));
      if (inside) run(["ditto", inside, path.join(target, path.basename(inside))], here);
      run(["hdiutil", "detach", mount], here);
      return inside ? path.join(target, path.basename(inside)) : undefined;
    },
    executable: "Contents/MacOS/launcher",
  },
  {
    name: "Native (Swift)",
    dir: "native-poc",
    build: [["pnpm", "install", "--frozen-lockfile"], ["pnpm", "build"], ["bash", "macos/bundle.sh"]],
    download: (dir) => path.join(dir, "build/macos/ChamTermPoC.dmg"),
    app: (dir) => path.join(dir, "build/macos/ChamTerm PoC.app"),
    executable: "Contents/MacOS/ChamTermPoC",
  },
];

type Launch = { spike: string; which: string; window: string; prompt: string; fps: string; euro: string; result: string; out: string };
const results: Launch[] = [];
const sizes: string[] = [];
const problems: string[] = [];

/** Reads one launch's check output. */
function parse(spike: string, which: string, code: number, out: string): Launch {
  const ms = (re: RegExp) => out.match(re)?.[1] ?? "—";
  const failed = out.split("\n").find((l) => l.startsWith("FAILED"));
  return {
    spike,
    which,
    window: ms(/^(?:window|ChamTerm: window created) .*?(\d+) ms/m),
    prompt: ms(/^prompt .*?(\d+) ms/m),
    fps: out.match(/fps=([\d.]+)/)?.[1] ?? "—",
    euro: /^unicode .*10 times of 10/m.test(out) ? "10 of 10" : /^unicode/m.test(out) ? "lost" : failed?.includes("echo") ? "lost" : "—",
    result: code === 0 ? "passed" : (failed ?? `failed (exit ${code})`).replace(/\|/g, "/").slice(0, 120),
    out,
  };
}

for (const spike of spikes) {
  const dir = path.join(here, spike.dir);
  say(`\n${spike.name}: building and packaging in spikes/${spike.dir}`);
  const broken = spike.build.find((cmd) => {
    say(`  ${cmd.join(" ")}`);
    return run(cmd, dir).code !== 0;
  });
  if (broken) {
    problems.push(`${spike.name}: \`${broken.join(" ")}\` failed; the log has its output`);
    say(`  failed: ${broken.join(" ")} (see the log)`);
    continue;
  }
  const app = spike.app(dir);
  if (!app || !existsSync(app)) {
    problems.push(`${spike.name}: no packaged app found`);
    say("  no packaged app found");
    continue;
  }
  const download = spike.download(dir);
  for (let i = 0; i <= launches; i++) {
    const which = i === 0 ? "first" : `${i + 1}`;
    say(`  launch ${which}: checks and scroll benchmark`);
    const { code, out } = run(["bun", "check.ts", path.join(app, spike.executable)], dir, 600_000);
    run(["pkill", "-f", app], here); // anything the app left behind, so the next launch starts clean
    const launch = parse(spike.name, which, code, out);
    results.push(launch);
    say(`    ${launch.result}; window ${launch.window} ms, shell ${launch.prompt} ms, ${launch.fps} fps, euro ${launch.euro}`);
  }
  sizes.push(`| ${spike.name} | ${mb(download)} | ${mb(app)} |`);
}

const table = (rows: string[][]) => rows.map((r) => `| ${r.join(" | ")} |`).join("\n");
const body = [
  `# ChamTerm proofs of concept on a real Mac, ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
  "",
  ...machine,
  "",
  "## Sizes",
  "",
  "Installed is the `.app` after its first launch.",
  "",
  "| Spike | Download (disk image) | Installed |",
  "| :-- | --: | --: |",
  ...sizes,
  "",
  "## Launches",
  "",
  "Window: the page painted, in ms after the process started (for Electron, the window created). Shell: the shell's first",
  "output, in ms after the page started it (for Electron, after launch). fps: the scroll benchmark. Euro: `héllo €` typed",
  "ten times.",
  "",
  table([
    ["Spike", "Launch", "Window (ms)", "Shell (ms)", "fps", "Euro", "Result"],
    [":--", ":--", "--:", "--:", "--:", ":--", ":--"],
    ...results.map((r) => [r.spike, r.which, r.window, r.prompt, r.fps, r.euro, r.result]),
  ]),
  "",
  ...(problems.length ? ["## Problems", "", ...problems.map((p) => `- ${p}`), ""] : []),
  "## What each launch printed",
  "",
  ...results.flatMap((r) => [`### ${r.spike}, launch ${r.which}`, "", "```text", r.out.trimEnd(), "```", ""]),
].join("\n");
writeFileSync(report, body);
say(`\nDone. Send Mark this report: ${report}`);
say(`(The build log, if he asks for it: ${log})`);
process.exit(problems.length || results.some((r) => r.result !== "passed") ? 1 : 0);
