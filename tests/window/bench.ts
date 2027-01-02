/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

// Runs the scroll benchmark in ChamTerm, on a real display. Keep the window in front until it closes.
//
//   bun tests/window/bench.ts                 the build in dist/
//   bun tests/window/bench.ts <executable>    a packaged or installed app
import { App, within } from './app.ts';
import { scroll } from './scroll.ts';

const app = await App.start(process.argv[2]);
await within(30, 'the prompt', app.shellReady());
const { fps, frames, seconds, renderer } = await scroll(app);
console.log(`${process.platform}, ${renderer}: ${fps.toFixed(1)} frames per second (${frames} in ${seconds.toFixed(2)} s)`);
await app.type('exit');
await within(15, 'the app to end', app.exited);
process.exit(0);
