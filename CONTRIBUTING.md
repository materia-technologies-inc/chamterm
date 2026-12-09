# Contributing to ChamTerm

ChamTerm is open source under the [MIT license](LICENSE). Contributions are welcome.

## Before you start

- **You need your own Chameleon license.** ChamTerm's interface is built from
  [Chameleon](https://chameleonui.io)'s web components (`chameleon-components-web` on npm), and building ChamTerm
  needs a license of your own.
- **Read the requirements and the plan:** [product requirements](docs/product/product-requirements.md) and
  [build, test and deploy plan](docs/product/build-test-deploy-plan.md). Work follows the plan's steps in order.
- **Discuss larger changes in an issue first,** so that nobody builds something the requirements rule out.

## Toolchain

The product's technology is not chosen yet; until it is, only the Electron spike in `spikes/electron-poc/` builds.

| Tool | Version | Pinned in |
| :--- | :------ | :-------- |
| Node | 26.13.1 | `.node-version` |
| Package manager | `pnpm` 12.24.0 (not `npm` or `yarn`) | `spikes/electron-poc/package.json` |
| Bun (scripts; never Deno) | 1.4.5 | `toolchain.jsonc` |

## Pull requests

- **Materia reviews and approves every pull request.** `main` cannot be pushed to directly, and a pull request
  merges only with a code owner's approval (`.github/CODEOWNERS`).
- Pull requests are squash-merged.
- CI must be green on Windows and macOS.
- Every test that guards a behavior must have been seen to fail once, against a broken version.
- Write in en-US: prose, code, comments and commits.
- A change to a document in `docs/` updates its front matter and adds a row to its change log.

## Releases

**Materia makes every release.** Contributors do not tag, start the release workflow, or publish a GitHub Release.
