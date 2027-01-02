# ChamTerm

A fast, open-source (MIT) terminal for Windows and macOS, with Linux to follow. It is built for running CLI agents
such as Claude Code next to build and test sessions. Terminals are kept in named, colored, numbered tab groups,
shown either as a tab per terminal or tiled together in one tab.

**Status:** requirements and plan frozen; the product opens an empty window. ChamTerm is built on Electron
([ADR 0001](documentation/reference/decisions/0001-use-electron.md), 2026-12-26), chosen among three proofs of concept in `spikes/`:
Electron, Electrobun, and two native clients. The first trial, on Tauri and Rust, was removed on 2026-12-09.

**Next up:** step 1.17 of the [build, test and deploy plan](documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md).
Phase 0 and steps 1.1, 1.2, 1.5 to 1.9, 1.12, 1.14 and 1.16 are done, and steps 1.3, 1.4, 1.10, 1.11, 1.13 and 1.15 but for their
checks on Simon's Mac.

## Start here

New to the repository, as a person or an agent? Read in this order:

1. **[`CLAUDE.md`](CLAUDE.md):** the rules every agent follows before touching anything: how to work, names,
   branch permissions, testing and document conventions. People should read it too.
2. **[Product requirements](documentation/reference/product-requirements.md):** what ChamTerm does, ending with wireframes
   (section 6).
3. **[Build, test and deploy plan](documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md):** the order the work happens in.
4. **[`CONTRIBUTING.md`](CONTRIBUTING.md):** licensing, toolchain, pull requests and releases.

## The tree

```text
.
├── README.md               This guide
├── CLAUDE.md               The agent rulebook
├── CONTRIBUTING.md         How to contribute; the toolchain pins
├── LICENSE                 MIT
├── materia-baseline/       What every Materia repository shares: tool versions, setup, guides. An exact copy, never edited
├── .claude/skills/         The skills that materia-baseline puts where Claude Code finds them. Never edited
├── .claude/repository-issue/  The areas and people that an issue can name
├── startup.ps1, startup.sh  Run the setup scripts of the same names in materia-baseline/
├── src/                    The product, in three layers that the lint keeps apart
│   ├── ui/                 The interface: plain web code
│   ├── shell/              Shells and terminals: Node only
│   └── host/               Everything Electron
├── tests/
│   ├── lint/               Proves the layer rules, on one fixture per forbidden import
│   ├── pty/                The terminal session tests, in real shells; they run on Node
│   ├── measure/            Measures a packaged app: sizes, launch, frame rate, memory, power
│   └── window/             The checks in a real window
├── build/                  The icons, and what ChamTerm adds to the Windows installer
├── scripts/                The build, and the setup this repository adds
├── package.json, pnpm-lock.yaml, pnpm-workspace.yaml, tsconfig.json, vite.config.ts
├── .mcp.json               The MCP server that Claude Code offers here: Materia's documentation
├── .oxlintrc.json          The lint, with the layer rules
├── source-headers.jsonc    The license that the header of every source file names
├── .node-version           Node's pin
├── .editorconfig, .gitattributes, .gitignore
├── .github/
│   ├── CODEOWNERS          Materia approves every pull request
│   └── workflows/
│       ├── ci.yml             Checks, packages and installs the product on Windows, macOS and Linux
│       ├── release.yml        Drafts a release of what CI has checked; Materia starts it
│       ├── electron-poc.yml   Builds the Electron spike and runs its checks on Windows and macOS
│       ├── electrobun-poc.yml The same for the Electrobun spike
│       ├── native-poc.yml     The same for the native clients spike
│       ├── baseline.yml       Checks the copy of the baseline, the tool versions and the source headers
│       └── measure-mac.yml    Runs spikes/measure-mac.ts on a macOS runner, to prove the script
├── documentation/          One directory for each kind of document
│   ├── planning/           The build, test and deploy plan; plans that are over in archive/
│   ├── reference/          The requirements and the configuration
│   │   └── decisions/      Architecture decision records, one per decision, never rewritten
│   └── runbook/            Building, installing and the manual checks
└── spikes/                 Throwaway experiments, never shipped
    ├── electron-poc/       ChamTerm's terminal on Electron, xterm.js and node-pty
    ├── electrobun-poc/     The same terminal on Electrobun: the system web view and Bun's own PTY
    ├── native-poc/         The same page in two native hosts: C# with WebView2, Swift with WKWebView
    └── measure-mac.ts      Builds and measures all three on a real Mac, into spikes/mac-results/
```

### `documentation/`

| Path | What it holds |
| :--- | :------------ |
| `documentation/reference/product-requirements.md` | The requirements: concepts, instances, terminals, tab groups, the nav bar, display modes, keys, options, non-functional requirements and wireframes. Frozen at 1.0 on 2026-12-09. |
| `documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md` | The steps to build, test and release ChamTerm on Electron, from the spike. Frozen at 1.0 on 2026-12-28. |
| `documentation/reference/decisions/` | Decision records, one per decision, never rewritten or deleted. The first, 0001, chooses Electron. |
| `documentation/runbook/building/building.md` | How to build, run, check and package ChamTerm. |
| `documentation/runbook/manual-checks/manual-checks.md` | The checks a person runs on each operating system, against ChamTerm itself. |
| `documentation/runbook/installing/installing.md` | How to install ChamTerm, whose releases are not signed yet. |
| `documentation/reference/configuration.md` | Every key in `config.toml`. |

Every document but a `README.md` carries a YAML header (`kind`, `status`, `version`, `open-questions` and more) and
ends with a change log, newest first. `materia-baseline/rules/documentation.md` has the rules, and `CLAUDE.md` section 7
adds two of ChamTerm's own.

### `spikes/electron-poc/`

A proof of concept, not the product. It answers one question: can ChamTerm's terminal run well on Electron on Windows
and macOS?

| File | What it does |
| :--- | :----------- |
| `main.js` | The main process: one window, one shell through node-pty, output batched to the page |
| `preload.cjs` | The narrow bridge the page uses to reach the shell |
| `renderer/main.ts` | The page: xterm.js, colors, clickable links |
| `renderer/renderer.ts` | WebGL rendering, falling back to the DOM renderer if WebGL fails |
| `renderer/bench.ts`, `bench-scroll.ts` | The scroll benchmark: the script floods the terminal, the meter reports frames per second on screen |
| `check.ts` | Starts the app and drives it through the Chrome DevTools Protocol: shell, Unicode, resize, input, WebGL, the benchmark |
| `postinstall.mjs` | Makes node-pty's macOS spawn helper executable |
| `sizes.ts` | Measures the packaged app: download and installed sizes |
| `notes.md` | Findings: package sizes and benchmark results on each platform |

Run it from `spikes/electron-poc/`: `pnpm install`, then `pnpm start`; `bun check.ts` runs the checks, and
`pnpm package` builds the installer in `release/`.

### `spikes/electrobun-poc/` and `spikes/native-poc/`

The same terminal page in other hosts, to compare with Electron: Electrobun 2 (the system web view, with Bun as the
main process and its PTY), and two native clients (C# with WebView2 and ConPTY on Windows, Swift with WKWebView on
macOS). Their checks run inside the page, since WKWebView offers no remote debugging. Each directory's `notes.md`
says how to run it and what it found.

## License

[MIT](LICENSE). Building ChamTerm needs a Chameleon license of your own; see
[`CONTRIBUTING.md`](CONTRIBUTING.md).
