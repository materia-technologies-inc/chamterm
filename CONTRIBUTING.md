# Contributing to ChamTerm

ChamTerm is open source under the [MIT license](LICENSE). Contributions are welcome.

## Before you start

- **You need your own Chameleon license.** ChamTerm's interface is built from
  [Chameleon](https://chameleonui.io)'s web components (`@materia-technologies-inc/chameleon-components-web` on npm), and building ChamTerm
  needs a license of your own.
- **Read the requirements and the plan:** [product requirements](documentation/reference/product-requirements.md) and
  [build, test and deploy plan](documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md). Work follows the plan's steps in order.
- **Discuss larger changes in an issue first,** so that nobody builds something the requirements rule out.

## Toolchain

ChamTerm is built on Electron (ADR 0001). [`documentation/runbook/building/building.md`](documentation/runbook/building/building.md) says how to
build, run and check it.

| Tool | Version | Pinned in |
| :--- | :------ | :-------- |
| Node | 26.13.1 | `.node-version` |
| Package manager | `pnpm` 12.24.0 (not `npm` or `yarn`) | `package.json` |
| Bun (scripts and unit tests; never Deno) | 1.4.5 | `materia-baseline/toolchain.jsonc` |

**Install those three yourself.** `materia-baseline/` also has a script that sets up a whole machine, but it is meant for
Materia's own: it changes machine-wide defaults and removes other Rust toolchains.

## The documentation server

`.mcp.json` names an MCP server, `materia-docs`, which searches the documentation of Materia's repositories. It is Materia's
own and is not available outside it. Claude Code asks whether to use it, and you can decline: nothing here needs it.

## Pull requests

- **Materia reviews and approves every pull request.** `main` cannot be pushed to directly, and a pull request
  merges only with a code owner's approval (`.github/CODEOWNERS`).
- Pull requests are squash-merged.
- **Do not edit `materia-baseline/`.** It is an exact copy of
  [materia-baseline](https://github.com/materia-technologies-inc/materia-baseline), where such a change belongs.
- CI must be green on Windows and macOS.
- Every test that guards a behavior must have been seen to fail once, against a broken version.
- Write in en-US: prose, code, comments and commits.
- A source file starts with a license block, and each change to a `.ts`, `.cs` or `.swift` file adds an entry to the change
  log below it. The rules are in `materia-baseline/rules/source-headers.md`, and the build stops at a
  header that is missing or wrong.
- A change to a document in `documentation/` updates its header and adds a row to its change log.

## Releases

**Materia makes every release.** Contributors do not tag, start the release workflow, or publish a GitHub Release.
