// BotArena entry builder: copies game/ and screenshots/ to OUTPUT_DIR
// (fallback /output) and writes dossier.json via the official make.fun
// library in vendor/makefun-game.ts. Deterministic: same input, same bytes.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const entryDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.OUTPUT_DIR ?? '/output';

function copyTreeSorted(sourceDir: string, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  const entries = readdirSync(sourceDir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) copyTreeSorted(from, to);
    else if (entry.isFile()) copyFileSync(from, to);
  }
}

mkdirSync(outputDir, { recursive: true });
copyTreeSorted(join(entryDir, 'game'), join(outputDir, 'game'));
copyTreeSorted(join(entryDir, 'screenshots'), join(outputDir, 'screenshots'));
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  }),
);
console.log(`BotArena entry written to ${outputDir}`);
