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

import type { CwButton, CwDialog, CwTextField } from '@materia-technologies-inc/chameleon-components-web';
import type { GroupColor } from './group-colors.ts';

export type MenuPart =
  | { name: string; placeholder?: string; rename(name: string): void }
  | { color: GroupColor; colors: readonly GroupColor[]; recolor(color: GroupColor): void }
  | { choices: string[]; chosen: string; choose(choice: string): void }
  | { check: string; checked: boolean; toggle(checked: boolean): void }
  | Command
  | { label: string; items: Command[] }
  | 'line';

/** With a color, a group. */
type Command = { label: string; run(): void; disabled?: boolean; color?: GroupColor };

/** Opens a menu below a place in the window. It closes with Escape, a click elsewhere, or a choice; then `closed` runs. */
export function openMenu(label: string, at: { x: number; y: number }, parts: MenuPart[], closed: () => void): void {
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.popover = 'auto';
  menu.role = 'dialog';
  menu.ariaLabel = label;
  menu.tabIndex = -1;
  menu.append(...parts.map((part) => partOf(part, menu)));
  menu.addEventListener('keydown', moveFocus);
  menu.addEventListener('toggle', (event) => {
    if (event.target !== menu || event.newState !== 'closed') return;
    menu.remove();
    closed();
  });
  document.body.append(menu);
  menu.showPopover();
  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(4, Math.min(at.x, innerWidth - width - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(at.y, innerHeight - height - 4))}px`;
  // The keys are the menu's now, and not the terminal's. A name field takes them itself.
  menu.focus();
}

function partOf(part: MenuPart, menu: HTMLElement): HTMLElement {
  if (part === 'line') return document.createElement('hr');
  if ('name' in part) return nameField(part, menu);
  if ('recolor' in part) return colorChoice(part);
  if ('check' in part) return check(part);
  if ('choices' in part) return choice(part, menu);
  return 'items' in part ? submenu(part, menu) : command(part, menu);
}

/** The arrow keys go up and down the commands of a menu, and out of a menu in it. */
function moveFocus(event: KeyboardEvent): void {
  const menu = event.currentTarget as HTMLElement;
  const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
  const step = steps[event.key];
  if (!step || (event.target as HTMLElement).closest('.menu') !== menu) return;
  const commands = [...menu.querySelectorAll<HTMLButtonElement>(':scope > .command:not(:disabled)')];
  const at = commands.indexOf(document.activeElement as HTMLButtonElement);
  commands.at(at < 0 && step < 0 ? -1 : (at + step) % commands.length)?.focus();
  event.preventDefault();
}

/** A command that opens a menu of its own beside it. */
function submenu({ label, items }: Extract<MenuPart, { items: Command[] }>, menu: HTMLElement): HTMLElement {
  const button = command({ label, disabled: items.length === 0, run: () => {} }, menu, false);
  button.classList.add('opens');
  button.ariaHasPopup = 'dialog';
  const inner = document.createElement('div');
  inner.className = 'menu';
  inner.popover = 'auto';
  inner.role = 'dialog';
  inner.ariaLabel = label;
  inner.append(...items.map((item) => command(item, menu)));
  inner.addEventListener('keydown', moveFocus);
  button.addEventListener('click', () => {
    // Inside the menu, which stays open for it.
    menu.append(inner);
    inner.showPopover();
    const from = button.getBoundingClientRect();
    const { width, height } = inner.getBoundingClientRect();
    inner.style.left = `${Math.max(4, from.right + width + 4 > innerWidth ? from.left - width : from.right)}px`;
    inner.style.top = `${Math.max(4, Math.min(from.top, innerHeight - height - 4))}px`;
    inner.querySelector('button')?.focus();
  });
  return button;
}

function nameField({ name, placeholder, rename }: Extract<MenuPart, { name: string }>, menu: HTMLElement): HTMLElement {
  const field = document.createElement('cw-text-field') as CwTextField;
  field.label = 'Name';
  field.value = name;
  if (placeholder) field.placeholder = placeholder;
  field.addEventListener('input', () => rename(field.value));
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // Closing gives the focus back to the button that opened the menu, which the same Enter would press.
    event.preventDefault();
    menu.hidePopover();
  });
  void field.updateComplete.then(() => {
    field.focus();
    field.select();
  });
  return field;
}

function check({ check: label, checked, toggle }: Extract<MenuPart, { check: string }>): HTMLElement {
  const row = document.createElement('label');
  row.className = 'command check';
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked });
  box.addEventListener('change', () => toggle(box.checked));
  row.append(box, label);
  return row;
}

function colorChoice({ color, colors: palette, recolor }: Extract<MenuPart, { color: GroupColor }>): HTMLElement {
  const colors = document.createElement('div');
  colors.className = 'colors';
  colors.role = 'radiogroup';
  colors.ariaLabel = 'Color';
  const swatches = palette.map((each) => {
    const swatch = document.createElement('button');
    swatch.role = 'radio';
    swatch.title = each.name;
    swatch.ariaLabel = each.name;
    swatch.ariaChecked = String(each === color);
    paint(swatch, each);
    swatch.addEventListener('click', () => {
      for (const other of swatches) other.ariaChecked = String(other === swatch);
      recolor(each);
    });
    return swatch;
  });
  colors.append(...swatches);
  return colors;
}

function choice({ choices, chosen, choose }: Extract<MenuPart, { chosen: string }>, menu: HTMLElement): HTMLElement {
  const group = document.createElement('div');
  group.className = 'choice';
  group.role = 'radiogroup';
  group.append(...choices.map((each) => {
    const button = document.createElement('button');
    button.role = 'radio';
    button.textContent = each;
    button.ariaChecked = String(each === chosen);
    button.addEventListener('click', () => {
      menu.hidePopover();
      choose(each);
    });
    return button;
  }));
  return group;
}

function command({ label, run, disabled = false, color }: Command, menu: HTMLElement, closes = true): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'command';
  button.textContent = label;
  button.dataset.label = label;
  button.disabled = disabled;
  if (color) {
    paint(button, color);
    button.classList.add('of-group');
  }
  if (closes) button.addEventListener('click', () => {
    menu.hidePopover();
    run();
  });
  return button;
}

/** Hands an element a group's color, which the stylesheet uses as --group. */
export function paint(element: HTMLElement, color: GroupColor): void {
  element.style.setProperty('--group-light', color.light);
  element.style.setProperty('--group-dark', color.dark);
}

/** Asks a question that `yes` or Cancel answers. */
export function confirm(headline: string, text: string, yes: string): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement('cw-dialog') as CwDialog;
    const part = (slot: string, content: string) => Object.assign(document.createElement('div'), { slot, textContent: content });
    const actions = part('actions', '');
    let answer = false;
    const button = (label: string, value: boolean) => {
      const element = document.createElement('cw-button') as CwButton;
      element.variant = 'text';
      element.type = 'button';
      element.textContent = label;
      element.addEventListener('click', () => {
        answer = value;
        dialog.open = false;
      });
      return element;
    };
    actions.append(button('Cancel', false), button(yes, true));
    dialog.append(part('headline', headline), part('content', text), actions);
    dialog.addEventListener('toggle', (event) => {
      if ((event as ToggleEvent).newState !== 'closed') return;
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.open = true;
  });
}
