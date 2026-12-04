// Farlight Survey — a 2D space exploration game, handed in for make.fun.
//
// The game itself is the static site in game/ (open game/index.html in a
// desktop browser; it plays fully offline). This program is the courier:
// it carries game/ and screenshots/ into the output directory and writes
// dossier.json there with the vendored make.fun library, so the judge can
// read a summary of the entry. It only ever copies files into the output
// directory — it never deletes, renames or edits anything, and running it
// twice leaves exactly the same bytes behind.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces on an entry like this one. They are passed
// to buildDossier so a local run refuses anything the real gate would
// refuse, instead of handing in a dossier the judge cannot use.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Copy the playable game across. cpSync with recursive copies the whole
// tree and overwrites files from an earlier run with identical bytes,
// which is what makes a second run a no-op rather than a surprise.
mkdirSync(outDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });

// Screenshots ride along the same way; the folder is created first so an
// entry with its shots already in place and one without behave alike.
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// Finally the dossier itself. buildDossier reads the output tree back and
// summarises it; if anything breaks a cap it raises DossierError, and the
// honest thing to do is say so on stderr and fail the run, because the
// grader would refuse the same entry and a silent pass helps nobody.
try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const bytes = Buffer.byteLength(dossier);
  console.log(`main.ts: handed in Farlight Survey (game/ + screenshots/ copied, dossier.json ${bytes} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
