// Copy the game (the repo root) into <app>/www for the Android (Capacitor) and Linux (Electron) apps.
// Run from android-app or linux-app:  npm run stage   (the build scripts run it for you)
// Only what the game needs at runtime: no notes, app projects or the service worker (the files are already
// inside the app, and the game skips the service worker when it runs as an app).
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(fileURLToPath(new URL('..', import.meta.url)));
const root = resolve(app, '..');
const www = join(app, 'www');
const INCLUDE = ['index.html', 'manifest.webmanifest', 'version.json', 'icons', 'music', 'words.txt', 'WORDS-LICENSE.txt'];

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const item of INCLUDE) {
  const from = join(root, item);
  if (!existsSync(from)) throw new Error(`missing ${item}`);
  cpSync(from, join(www, item), { recursive: true });
}
const html = readFileSync(join(root, 'index.html'), 'utf8');
const v = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8')).version;
if (!html.includes(`GAME_VERSION = '${v}'`)) throw new Error(`index.html GAME_VERSION does not match version.json (${v})`);
// The app's own version follows version.json, so the app and the game inside it always agree.
const pkgPath = join(app, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
if (pkg.version !== v) { pkg.version = v; writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n'); }
console.log(`staged Grand Tabletop Compendium v${v} into ${www}`);
