---
kind: plan
scope: cross-cutting
status: superseded
superseded-by: materia-baseline:README.md
confidence: medium
version: '1.6'
created: 2026-11-28
updated: 2027-01-02
last-reviewed: 2026-11-28
owners:
  - Mark Stega
open-questions: []
blocked-on: null
related:
  - documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md
tags:
  - toolchain
  - bootstrap
  - ci
---

# Chameleon environment

**This plan is replaced by
[materia-baseline](https://github.com/materia-technologies-inc/materia-baseline/blob/main/documentation/planning/materia-baseline/materia-baseline.md).**
That repository holds the tool versions, the setup scripts, the style guide and the common agent rules. ChamTerm keeps an
exact copy of one release in `materia-baseline/`.

## Change Log

| Date       | Version | Author | Change  |
| :--------- | :------ | :----- | :------ |
| 2027-01-02 | 1.6     | Mark Stega & Claude | **The header names its successor in the shared form**, `repository:path`<br><br>**No file of a private repository is named** (Mark)<br><br>**The link to the plan that replaced this one** follows its move |
| 2026-12-31 | 1.5     | Mark Stega & Claude | **Moved to `documentation/`** (Mark), the layout that the Materia repositories share, into its archive |
| 2026-12-28 | 1.4     | Mark Stega & Claude | **Replaced by materia-baseline** (Mark), which holds the toolchain and more. The earlier text is in git |
| 2026-12-10 | 1.3     | Mark Stega & Claude | **The change log is grouped by day** (Mark): one row per day, its entries newest first |
| 2026-11-28 | 1.2     | Mark Stega & Claude | **ChamTerm copies the pinned tool versions** (Mark) until this repository serves it; the copy is deleted in Phase 3<br><br>**Named `chameleon-environment`, public, MIT** (Mark); the checkout is `~/.materia/chameleon-environment/` and a repository's version file `.chameleon-environment`<br><br>**The Bun conversion finishes in chameleon first** (Mark), as the first item of Phase 1; ChamTerm never uses Deno<br><br>**Both TypeScript pins are in the standard** (Mark) until TypeScript 7 works everywhere<br><br>**Outside contributors are offered the script with its caveat** (Mark), or the versions the pinned files name. No open questions remain<br><br>**Created**, in ChamTerm until the repository exists. **One Materia standard** (Mark): one `toolchain.jsonc` for every repository, because some tools exist once per machine; repositories declare the lowest standard they build with; their own steps run as a hook; Bun replaces Deno; a GitHub Action for CI; `rust-toolchain.toml` and its kind kept in a repository and checked against the standard. Four phases, four open questions |
