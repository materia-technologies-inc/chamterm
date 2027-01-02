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

/** How far the pointer moves, in pixels, before a press is a drag and no click. */
const DISTANCE = 6;

export type Drag = {
  /** The pointer is there, dragging. */
  move(x: number, y: number): void;
  /** It is over: dropped at a place, or given up with Escape, when there is none. */
  end(at: { x: number; y: number } | null): void;
};

/** Lets `element` be dragged with the pointer. A press that does not move stays a click. */
export function draggable(element: HTMLElement, drag: Drag): void {
  keepsFocus(element);
  element.addEventListener('pointerdown', (down) => {
    if (down.button !== 0) return;
    let dragging = false;
    const listening = new AbortController();
    const { signal } = listening;
    const end = (at: { x: number; y: number } | null) => {
      listening.abort();
      if (!dragging) return;
      drag.end(at);
      // The click that the release makes is no click on what is under it.
      const noClick = (event: Event) => { event.stopPropagation(); event.preventDefault(); };
      window.addEventListener('click', noClick, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', noClick, { capture: true }));
    };
    window.addEventListener('pointermove', (event) => {
      if (!dragging && Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < DISTANCE) return;
      if (!dragging) element.setPointerCapture(down.pointerId);
      dragging = true;
      drag.move(event.clientX, event.clientY);
    }, { signal });
    window.addEventListener('pointerup', (event) => end({ x: event.clientX, y: event.clientY }), { signal });
    window.addEventListener('pointercancel', () => end(null), { signal });
    window.addEventListener('keydown', (event) => {
      if (!dragging || event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      end(null);
    }, { signal, capture: true });
  });
}

/** The terminal keeps the keyboard when the mouse is pressed on `element`. */
export function keepsFocus(element: HTMLElement): void {
  element.addEventListener('mousedown', (event) => event.preventDefault());
}
