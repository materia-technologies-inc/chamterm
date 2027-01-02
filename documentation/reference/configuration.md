---
kind: reference
scope: cross-cutting
status: active
confidence: high
version: '1.2'
created: 2026-12-29
updated: 2027-01-02
last-reviewed: 2026-12-30
owners:
  - Mark Stega
open-questions: []
related:
  - documentation/reference/product-requirements.md
tags:
  - configuration
  - options
---

# Configuration

ChamTerm's options are in one file, `config.toml`. The Options pane changes it, and has a link that opens it; it can be
edited by hand too. Every open instance takes a change at once.

| Platform | File |
| :------- | :--- |
| Windows | `%APPDATA%\chamterm\config.toml` |
| macOS, Linux | `$XDG_CONFIG_HOME/chamterm/config.toml`, or `~/.config/chamterm/config.toml` when that is not set |

The file is [TOML](https://toml.io), without tables: each line is a key and its value. A key that is not there has its
default, and so has every key when there is no file. ChamTerm shows what is wrong with the file above the terminals: a
wrong value has its default, and with an error in the file itself, every key has.

```toml
font-family = "Fira Code"
font-size = 13
theme = "dark"
key-new-terminal = "ctrl+alt+t"
```

## Table of Contents

- [Options](#options)
- [Keys](#keys)
- [Terminal colors](#terminal-colors)

---

## Options

| Key | Default | Meaning |
| :-- | :------ | :------ |
| `default-shell` | `""` | The shell of a new terminal, by its id: `pwsh`, `powershell`, `cmd` or `wsl:<distribution>` on Windows, and its path elsewhere, such as `/bin/zsh`. Empty is the first one found: PowerShell 7 or else Windows PowerShell, and the login shell elsewhere. |
| `hidden-shells` | `[]` | The shells that the menu beside + leaves out, by their ids, such as `["cmd", "wsl:runners"]`. The default shell is always there. |
| `font-family` | `""` | The font of the terminals, by its name. Empty is the first of Cascadia Mono, SF Mono, Menlo, Consolas, DejaVu Sans Mono and Liberation Mono that is there. |
| `font-size` | `14` | The size of the font in pixels, from 6 to 72. |
| `theme` | `"system"` | `"light"`, `"dark"`, or `"system"` for that of the operating system. |
| `group-colors` | See below | The colors that a group can have, in the order in which new groups get them: a name, the color in light and the color in dark. |
| `group-numbers-in-list` | `false` | Whether the group control shows the number of each group. |
| `group-numbers-on-tabs` | `false` | Whether each tab shows the number of its group. |
| `notifications` | `true` | Whether a desktop notification comes while the window is not focused: at once when a program waits for you or sends one itself, and when something finishes that ran long enough. |
| `notify-after` | `10` | How many seconds a command has to run before its finish brings a notification. One that finishes sooner brings none. |
| `check-for-updates` | `false` | Whether ChamTerm asks GitHub for its latest release, at most once a day, and says when there is a newer one. Only a preview says so of newer previews. It downloads nothing. With `false`, ChamTerm reaches no network at all. |

```toml
group-colors = [
  "Blue #1a5fb4 #6cb6ff",
  "Green #1a7a00 #8fd06a",
  "Orange #b84a00 #ff9f55",
  "Pink #c2186b #ff8ac0",
  "Teal #00757f #4fd8d0",
  "Purple #7a35c9 #bd97ff",
  "Yellow #806000 #f0d050",
  "Red #b3141c #ff6b6b",
]
```

## Keys

A key is written as `ctrl`, `shift`, `alt` (or `option`) and `cmd`, and then a letter, a digit, one of
`- = [ ] \ ; ' , . /` and the backtick, `f1` to `f24`, or `left`, `right`, `up`, `down`, `enter`, `tab`, `space`, `backspace`,
`delete`, `insert`, `home`, `end`, `pageup` or `pagedown`, with `+` between them. It needs `ctrl`, `alt` or `cmd`, unless it
is a function key. `""` takes the key away, and the program in the terminal gets it. A key given to one action is taken
from the action that has it by default.

| Key | Default on Windows and Linux | Default on macOS |
| :-- | :--------------------------- | :--------------- |
| `key-new-terminal` | `"ctrl+shift+t"` | `"cmd+t"` |
| `key-close-terminal` | `"ctrl+shift+w"` | `"cmd+w"` |
| `key-new-group` | `"ctrl+shift+g"` | `"shift+cmd+g"` |
| `key-groups-pane` | `"ctrl+shift+b"` | `"cmd+b"` |
| `key-copy` | `"ctrl+c"` | `"cmd+c"` |
| `key-paste` | `"ctrl+v"` | `"cmd+v"` |
| `key-split-right` | `"shift+alt+="` | `"cmd+d"` |
| `key-split-down` | `"shift+alt+-"` | `"shift+cmd+d"` |
| `key-focus-left` | `"shift+alt+left"` | `"alt+cmd+left"` |
| `key-focus-right` | `"shift+alt+right"` | `"alt+cmd+right"` |
| `key-focus-up` | `"shift+alt+up"` | `"alt+cmd+up"` |
| `key-focus-down` | `"shift+alt+down"` | `"alt+cmd+down"` |
| `key-tab-1` | `"alt+1"` | `"cmd+1"` |
| `key-tab-2` | `"alt+2"` | `"cmd+2"` |
| `key-tab-3` | `"alt+3"` | `"cmd+3"` |
| `key-tab-4` | `"alt+4"` | `"cmd+4"` |
| `key-tab-5` | `"alt+5"` | `"cmd+5"` |
| `key-tab-6` | `"alt+6"` | `"cmd+6"` |
| `key-tab-7` | `"alt+7"` | `"cmd+7"` |
| `key-tab-8` | `"alt+8"` | `"cmd+8"` |
| `key-tab-9` | `"alt+9"` | `"cmd+9"` |

`key-tab-1` to `key-tab-9` select a tab; the `focus` keys move between the terminals of a tiled group.

## Terminal colors

Each is written as `#rrggbb`. The first table counts while the theme is light, the second while it is dark.

| Key | Default |
| :-- | :------ |
| `light-background` | `"#fff7ff"` |
| `light-foreground` | `"#1e1a20"` |
| `light-cursor` | `"#1e1a20"` |
| `light-cursor-accent` | `"#fff7ff"` |
| `light-selection-background` | `"#a9c8f8"` |
| `light-black` | `"#1f1f1f"` |
| `light-red` | `"#b3261e"` |
| `light-green` | `"#116b00"` |
| `light-yellow` | `"#7a5a00"` |
| `light-blue` | `"#1a5fb4"` |
| `light-magenta` | `"#8e2c99"` |
| `light-cyan` | `"#00707a"` |
| `light-white` | `"#6b6b6b"` |
| `light-bright-black` | `"#5e5e5e"` |
| `light-bright-red` | `"#c01c28"` |
| `light-bright-green` | `"#1a7a00"` |
| `light-bright-yellow` | `"#8a6500"` |
| `light-bright-blue` | `"#2457c5"` |
| `light-bright-magenta` | `"#a13aae"` |
| `light-bright-cyan` | `"#00757f"` |
| `light-bright-white` | `"#454545"` |

| Key | Default |
| :-- | :------ |
| `dark-background` | `"#120b1a"` |
| `dark-foreground` | `"#e9e0eb"` |
| `dark-cursor` | `"#e9e0eb"` |
| `dark-cursor-accent` | `"#120b1a"` |
| `dark-selection-background` | `"#3f5486"` |
| `dark-black` | `"#858585"` |
| `dark-red` | `"#f2777a"` |
| `dark-green` | `"#8fd06a"` |
| `dark-yellow` | `"#e5c76b"` |
| `dark-blue` | `"#6cb6ff"` |
| `dark-magenta` | `"#d68cf0"` |
| `dark-cyan` | `"#5fd7d7"` |
| `dark-white` | `"#d0d0d0"` |
| `dark-bright-black` | `"#9a9a9a"` |
| `dark-bright-red` | `"#ff9a9c"` |
| `dark-bright-green` | `"#a8e890"` |
| `dark-bright-yellow` | `"#ffe08a"` |
| `dark-bright-blue` | `"#9ccfff"` |
| `dark-bright-magenta` | `"#e8b0ff"` |
| `dark-bright-cyan` | `"#8ff0f0"` |
| `dark-bright-white` | `"#ffffff"` |

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2027-01-02 | 1.2     | Mark Stega & Claude | **A table of contents** |
| 2026-12-31 | 1.1     | Mark Stega & Claude | **The color of selected text**, `light-selection-background` and `dark-selection-background`<br><br>**Moved to `documentation/`** (Mark), the layout that the Materia repositories share, with a header and this change log. Earlier changes are in Git history |
