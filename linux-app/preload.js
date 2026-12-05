// Tells the game it's running as the Linux app (window.kgDesktop): no service worker, no Install button,
// updates come from GitHub Releases. Nothing else is exposed to the page.
'use strict';
const { contextBridge } = require('electron');

const arg = process.argv.find(a => a.startsWith('--kg-version='));
contextBridge.exposeInMainWorld('kgDesktop', Object.freeze({
  platform: process.platform,
  version: arg ? arg.slice('--kg-version='.length) : '',
}));
