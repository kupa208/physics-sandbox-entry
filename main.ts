// ToppleWorks — the hand-in program for the make.fun physics sandbox
// game bounty (Node 22, standard library only).
//
// The game is the game/ folder beside this file: static files, no
// build step, nothing fetched. This program copies game/ and
// screenshots/ into the output directory and writes the dossier the
// judge reads, using the kit's vendored library — vendor/makefun-game.ts
// stays exactly as the kit shipped it, because the scorer expects the
// dossier byte for byte.
//
// Run it locally the same way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's own limits for a game entry: at most 4 screenshots of
// 256 KiB each, the dossier's text capped at 160 KiB. The game itself
// is small — a hand-rolled engine and four scene builders.
const caps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  app_max_files: 993,
  app_max_bytes: 16_777_216,
};

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('dossier written:', dossier.length, 'bytes');
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused:', err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
