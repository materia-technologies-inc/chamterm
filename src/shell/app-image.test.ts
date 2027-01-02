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

import { expect, test } from 'bun:test';
import { appImage, withoutAppImage } from './app-image.ts';

const MOUNTED = '/tmp/.mount_ChamTe1';
const env = { APPIMAGE: '/home/ann/ChamTerm.AppImage', APPDIR: MOUNTED };

test('ChamTerm runs from an image only when its own program is in it', () => {
  expect(appImage(env, `${MOUNTED}/chamterm`)).toEqual({ file: '/home/ann/ChamTerm.AppImage', mounted: MOUNTED });
  // Started from a terminal in another program's image.
  expect(appImage(env, '/opt/ChamTerm/chamterm')).toBeNull();
  expect(appImage(env, `${MOUNTED}2/chamterm`)).toBeNull();
  expect(appImage({}, '/opt/ChamTerm/chamterm')).toBeNull();
});

test('a shell gets the environment without the image', () => {
  expect(withoutAppImage({
    ...env, ARGV0: './ChamTerm.AppImage', HOME: '/home/ann', LD_LIBRARY_PATH: `${MOUNTED}/usr/lib`,
    PATH: `${MOUNTED}:${MOUNTED}/usr/sbin:/usr/bin:/bin`, XDG_DATA_DIRS: `${MOUNTED}/usr/share/:/usr/share/`,
  }, MOUNTED)).toEqual({ HOME: '/home/ann', PATH: '/usr/bin:/bin', XDG_DATA_DIRS: '/usr/share/' });
});
