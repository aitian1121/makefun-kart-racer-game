// Lantern Bay Kart Cup — make.fun entry hand-in (Node 22, standard library
// only, no build step). The game itself is the static site under game/;
// this program copies game/ and screenshots/ to the output directory and
// writes dossier.json with the kit's vendored buildDossier, exactly the
// bundle the judge reads (screenshots plus a source outline).
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   (then open the printed address)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryIntoOutput(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): void {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
    console.log('Lantern Bay Kart Cup: game, screenshots and dossier.json written to ' + outputDir);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('main.ts: dossier refused: ' + err.message);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

copyEntryIntoOutput();
writeDossier();
