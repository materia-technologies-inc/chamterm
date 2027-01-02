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

import type { CwButton, CwCheckbox, CwSelect, CwSelectOption, CwTextField } from '@materia-technologies-inc/chameleon-components-web';
import { DARK, LIGHT } from './colors.ts';
import { defaultFont } from './fonts.ts';
import { GROUP_COLORS } from './group-colors.ts';
import type { Shell } from './host.ts';
import { icon } from './icons.ts';
import { keyOf, KEYS, readKey } from './keys.ts';
import { colorKey, type Colors, defaultShell, FONT_SIZES, groupColorText, offeredShells, type Options } from './options.ts';

export type OptionsPaneEvents = {
  /** Sets keys of the config file; null takes one out, and its default counts again. */
  set(changes: Record<string, unknown>): void;
  openFile(): void;
  forgetLayout(): void;
};

/** The side pane that sets the options (requirements 6.6). It is made once and then follows the config file. */
export class OptionsPane {
  private readonly element = document.createElement('div');
  /** Each shows what the options are now. */
  private readonly followers: ((options: Options, shells: Shell[], defaults: Options) => void)[] = [];
  private defaults: Options | undefined;

  constructor(private readonly events: OptionsPaneEvents) {
    this.element.className = 'options';
    const shell = this.select('Default shell', 'default-shell', (options, shells) => ({
      items: offeredShells(shells, options).map(({ id: value, name }) => ({ value, name })), chosen: defaultShell(shells, options)?.id ?? '',
    }));
    const font = this.field('Font', 'font-family', (options) => options.fontFamily || defaultFont(), (text) => text.trim() || defaultFont());
    // Emptied, it has the default one again.
    font.addEventListener('change', () => { font.value = font.value.trim() || defaultFont(); });
    const size = this.number('Font size', 'font-size', (options) => options.fontSize, FONT_SIZES.least, FONT_SIZES.most);
    const theme = this.select('Theme', 'theme', (options) => ({
      items: [{ value: 'system', name: 'System' }, { value: 'light', name: 'Light' }, { value: 'dark', name: 'Dark' }], chosen: options.theme,
    }));
    const least = this.number('Only after this many seconds', 'notify-after', (options) => options.notifyAfter, 0, 86_400);
    least.supportingText = 'A command that finishes sooner does not notify you. A program that waits for you does so at once.';
    this.element.append(
      shell, font, size, theme,
      heading('Shells in the menu'),
      this.shells(),
      heading('Group numbers'),
      this.flag('In the group list', 'group-numbers-in-list', (options) => options.numbersInList),
      this.flag('On the tabs', 'group-numbers-on-tabs', (options) => options.numbersOnTabs),
      heading('Notifications'),
      this.flag('Notify me while I am in another window', 'notifications', (options) => options.notifications),
      least,
      heading('Updates'),
      this.flag('Ask GitHub once a day', 'check-for-updates', (options) => options.checkForUpdates),
      section('Group colors', this.groupColors()),
      section('Terminal colors', this.colors()),
      section('Keys', this.keys()),
      command('Open config.toml', 'open-config', () => events.openFile()),
      command('Forget saved layout…', 'forget-layout', () => events.forgetLayout()),
    );
  }

  /** Puts the options in the side pane. */
  attach(pane: HTMLElement): void {
    if (this.element.parentElement !== pane) pane.replaceChildren(this.element);
  }

  show(options: Options, shells: Shell[], defaults: Options): void {
    this.defaults = defaults;
    for (const follow of this.followers) follow(options, shells, defaults);
  }

  /** Sets a key; one that gets its default is taken out of the file. */
  private set(key: string, value: unknown, otherwise: unknown): void {
    this.events.set({ [key]: JSON.stringify(value) === JSON.stringify(otherwise) ? null : value });
  }

  private select(label: string, key: string, of: (options: Options, shells: Shell[]) => { items: { value: string; name: string }[]; chosen: string }): HTMLElement {
    const select = document.createElement('cw-select') as CwSelect;
    select.label = label;
    select.dataset.key = key;
    let made = '';
    select.addEventListener('input', () => {
      // The first shell is the default one, whichever that is on the machine.
      const first = key === 'default-shell' ? (select.querySelector('cw-select-option') as CwSelectOption | null)?.value : 'system';
      this.set(key, select.value, first);
    });
    this.followers.push((options, shells) => {
      const { items, chosen } = of(options, shells);
      if (JSON.stringify(items) !== made) {
        made = JSON.stringify(items);
        select.replaceChildren(...items.map(({ value, name }) => {
          const option = document.createElement('cw-select-option') as CwSelectOption;
          option.value = value;
          option.textContent = name;
          // In place of Chameleon's own, which is a letter of an icon font.
          const check = icon('check');
          check.slot = 'start';
          option.append(check);
          return option;
        }));
      }
      select.value = chosen;
    });
    return select;
  }

  private field(label: string, key: string, of: (options: Options) => unknown, read: (text: string) => unknown): CwTextField {
    const field = document.createElement('cw-text-field') as CwTextField;
    field.label = label;
    field.dataset.key = key;
    field.addEventListener('change', () => {
      const value = read(field.value);
      field.error = value === undefined;
      if (value !== undefined) this.set(key, value, of(this.defaults!));
    });
    this.followers.push((options) => {
      // Not under the user's hands.
      if (field.contains(document.activeElement) || document.activeElement === field && Number(field.value) !== of(options) && field.value !== of(options)) return;
      field.value = String(of(options));
      field.error = false;
    });
    return field;
  }

  private number(label: string, key: string, of: (options: Options) => number, least: number, most: number): CwTextField {
    const field = this.field(label, key, of, (text) => {
      const value = Number(text);
      const good = text.trim() !== '' && value >= least && value <= most;
      field.errorText = good ? '' : `From ${least} to ${most}`;
      return good ? value : undefined;
    });
    field.inputMode = 'decimal';
    return field;
  }

  private flag(label: string, key: string, of: (options: Options) => boolean): HTMLElement {
    const box = document.createElement('cw-checkbox') as CwCheckbox;
    box.dataset.key = key;
    box.setAttribute('aria-label', label);
    box.addEventListener('change', () => this.set(key, box.checked, of(this.defaults!)));
    this.followers.push((options) => { box.checked = of(options); });
    return flagRow(box, label);
  }

  /** A checkbox for each shell of this machine. That of the default one stays on. */
  private shells(): HTMLElement {
    const rows = document.createElement('div');
    rows.className = 'shell-rows';
    let made = '';
    let hidden: readonly string[] = [];
    this.followers.push((options, shells) => {
      hidden = options.hiddenShells;
      if (JSON.stringify(shells) !== made) {
        made = JSON.stringify(shells);
        rows.replaceChildren(...shells.map(({ id, name }) => {
          const box = document.createElement('cw-checkbox') as CwCheckbox;
          box.dataset.shell = id;
          box.setAttribute('aria-label', name);
          box.addEventListener('change', () => {
            const others = hidden.filter((each) => each !== id);
            this.set('hidden-shells', box.checked ? others : [...others, id], []);
          });
          return flagRow(box, name);
        }));
      }
      const offered = offeredShells(shells, options);
      for (const box of rows.querySelectorAll<CwCheckbox>('cw-checkbox')) {
        box.checked = offered.some(({ id }) => id === box.dataset.shell);
        box.disabled = box.dataset.shell === defaultShell(shells, options)?.id;
      }
    });
    return rows;
  }

  private groupColors(): HTMLElement[] {
    const rows = document.createElement('div');
    rows.className = 'color-rows';
    let shown = '';
    this.followers.push(({ groupColors }) => {
      const now = groupColors.map(groupColorText);
      if (JSON.stringify(now) === shown) return;
      shown = JSON.stringify(now);
      const change = (at: number, to: { light?: string; dark?: string }) =>
        this.set('group-colors', groupColors.map((color, i) => groupColorText(i === at ? { ...color, ...to } : color)), GROUP_COLORS.map(groupColorText));
      rows.replaceChildren(...head(), ...groupColors.flatMap(({ name, light, dark }, at) => [
        text(name), colorInput(`${name}, light`, light, (color) => change(at, { light: color })), colorInput(`${name}, dark`, dark, (color) => change(at, { dark: color })),
      ]));
    });
    return [rows, this.reset(() => ['group-colors'])];
  }

  private colors(): HTMLElement[] {
    const rows = document.createElement('div');
    rows.className = 'color-rows';
    const names = Object.keys(LIGHT) as (keyof Colors)[];
    rows.append(...head(), ...names.flatMap((name) => {
      const words = name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
      const label = words[0]!.toUpperCase() + words.slice(1);
      return [text(label), ...(['light', 'dark'] as const).map((theme) => {
        const key = colorKey(theme, name);
        const input = colorInput(`${label}, ${theme}`, '#000000', (color) => this.set(key, color, (theme === 'light' ? LIGHT : DARK)[name]));
        input.dataset.key = key;
        this.followers.push(({ colors }) => { input.value = colors[theme][name]; });
        return input;
      })];
    }));
    return [rows, this.reset(() => names.flatMap((name) => [colorKey('light', name), colorKey('dark', name)]))];
  }

  private keys(): HTMLElement[] {
    const rows = document.createElement('div');
    rows.className = 'key-rows';
    rows.append(...KEYS.flatMap(({ name, label }) => {
      const input = document.createElement('input');
      input.className = 'key';
      input.dataset.key = `key-${name}`;
      input.ariaLabel = label;
      input.placeholder = 'None';
      input.title = 'Press the key; Backspace for none';
      input.spellcheck = false;
      const take = (key: string) => {
        input.value = key;
        this.set(`key-${name}`, key, this.defaults!.keys[name]);
      };
      input.addEventListener('keydown', (event) => {
        const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
        if (plain && (event.key === 'Backspace' || event.key === 'Delete')) take('');
        else {
          const key = readKey(keyOf(event) ?? '');
          if (key) take(key);
          // Tab goes on to the next field, and Escape and Enter are nothing here.
          else if (plain && event.key === 'Tab') return;
        }
        event.preventDefault();
      });
      this.followers.push(({ keys }) => { input.value = keys[name]!; });
      return [text(label), input];
    }));
    return [rows, this.reset(() => KEYS.map(({ name }) => `key-${name}`))];
  }

  private reset(keys: () => string[]): HTMLElement {
    const button = document.createElement('button');
    button.className = 'command reset';
    button.textContent = 'Back to the defaults';
    button.addEventListener('click', () => this.events.set(Object.fromEntries(keys().map((key) => [key, null]))));
    return button;
  }
}

function flagRow(box: CwCheckbox, label: string): HTMLElement {
  const row = document.createElement('label');
  row.className = 'flag';
  row.append(box, label);
  return row;
}

function heading(label: string): HTMLElement {
  return Object.assign(document.createElement('h3'), { textContent: label });
}

function command(label: string, name: string, run: () => void): HTMLElement {
  const button = document.createElement('cw-button') as CwButton;
  button.type = 'button';
  button.variant = 'text';
  button.className = name;
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

function text(content: string): HTMLElement {
  return Object.assign(document.createElement('span'), { textContent: content });
}

const head = () => [text(''), text('Light'), text('Dark')];

/** A part that opens with a click: few change it. */
function section(label: string, content: HTMLElement[]): HTMLElement {
  const details = document.createElement('details');
  details.append(Object.assign(document.createElement('summary'), { textContent: label }), ...content);
  return details;
}

function colorInput(label: string, color: string, chosen: (color: string) => void): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'color';
  input.value = color;
  input.ariaLabel = label;
  input.addEventListener('change', () => chosen(input.value));
  return input;
}
