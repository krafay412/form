import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { validateProfile } from './lib.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(root, 'private', 'profile.json');
const rl = createInterface({ input: process.stdin, output: process.stdout });
try {
  const profile = JSON.parse(await fs.readFile(target, 'utf8'));
  profile.pdfSource = 'drive';
  profile.driveFileUrl = process.argv[2] || (await rl.question('Drive PDF link: ')).trim();
  profile.driveFileName = process.argv[3] || (await rl.question('Exact Drive filename (including .pdf): ')).trim();
  await validateProfile(profile);
  await fs.writeFile(target, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600 });
  console.log('Saved Google Drive PDF selection. Your other saved details and local backup path were preserved.');
} catch (error) { console.error(error.message.split('\n')[0]); process.exitCode = 1; }
finally { rl.close(); }
