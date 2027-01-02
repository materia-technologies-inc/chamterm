/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

// Nothing in Chromium or the page reaches the network (requirements, section 5). The one thing that may is
// src/host/update-check.ts, which does not go through Chromium.
import { app } from 'electron';

/** What the page is made of, and the developer tools. */
const LOCAL = /^(file|blob|data|devtools):/;

/** Before Electron is ready. */
export function blockNetwork(): void {
  for (const each of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings', 'no-proxy-server']) app.commandLine.appendSwitch(each);
  // Whatever Chromium still asks for, on its own or for a page, finds no address.
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
  app.on('session-created', (session) => {
    session.webRequest.onBeforeRequest((details, answer) => answer({ cancel: !LOCAL.test(details.url) }));
    // Its dictionaries come from the network.
    session.setSpellCheckerEnabled(false);
  });
  // WebRTC sends without a request.
  app.on('web-contents-created', (_, page) => page.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'));
}
