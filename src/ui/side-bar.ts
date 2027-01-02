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

import type { CwToggleIconButton } from '@materia-technologies-inc/chameleon-components-web';
import { draggable } from './drag.ts';
import { icon, iconButton } from './icons.ts';

export type Pane = 'groups' | 'options';

const TITLES = { groups: 'Groups', options: 'Options' } as const;

/** The primary nav bar, and the side pane that its icons open (requirements 3.4). Both are remembered for the directory. */
export class SideBar {
  /** Where the open pane's content goes. */
  readonly content = document.createElement('div');
  private readonly buttons = new Map<Pane, CwToggleIconButton>();
  private readonly title = document.createElement('h2');

  /** `changed` hears that a pane opened or closed. */
  constructor(nav: HTMLElement, private readonly pane: HTMLElement, private readonly changed: () => void) {
    for (const name of ['groups', 'options'] as const) {
      const button = document.createElement('cw-toggle-icon-button') as CwToggleIconButton;
      button.variant = 'standard';
      button.title = TITLES[name];
      button.setAttribute('aria-label', TITLES[name]);
      button.append(icon(name));
      button.addEventListener('change', () => this.toggle(name));
      nav.append(button);
      this.buttons.set(name, button);
    }
    const close = iconButton('close', 'Close the side pane');
    close.addEventListener('click', () => this.show(null));
    const heading = document.createElement('header');
    heading.append(this.title, close);
    this.content.className = 'content';
    pane.append(heading, this.content);

    const over = (x: number) => x < innerWidth / 2 ? 'left' : 'right';
    draggable(nav, {
      move: (x) => { document.body.dataset.drop = over(x); },
      end: (at) => {
        delete document.body.dataset.drop;
        if (at) this.edge = over(at.x);
      },
    });
    this.edge = localStorage.getItem('nav-edge') === 'right' ? 'right' : 'left';
    const remembered = localStorage.getItem('pane');
    this.show(remembered === 'groups' || remembered === 'options' ? remembered : null);
  }

  get open(): Pane | null {
    return this.pane.hidden ? null : this.pane.dataset.pane as Pane;
  }

  /** Opens a pane, or closes it when it is the one that is open. */
  toggle(pane: Pane): void {
    this.show(this.open === pane ? null : pane);
  }

  private show(pane: Pane | null): void {
    this.pane.hidden = pane === null;
    if (pane) {
      this.pane.dataset.pane = pane;
      this.title.textContent = TITLES[pane];
    }
    for (const [name, button] of this.buttons) button.selected = name === pane;
    localStorage.setItem('pane', pane ?? '');
    this.changed();
  }

  private set edge(edge: 'left' | 'right') {
    document.body.dataset.nav = edge;
    localStorage.setItem('nav-edge', edge);
  }
}
