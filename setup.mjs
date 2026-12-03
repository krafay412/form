import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { fields, undertakingText, validateProfile } from './lib.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(root, 'private');
const target = path.join(dir, 'profile.json');
const rl = createInterface({ input: process.stdin, output: process.stdout });
try {
  console.log('Your answers stay in private/profile.json on this computer (plain text).');
  console.log('Prepare one signed-consent + student CNIC + guardian CNIC PDF, under 10 MB.');
  let previous = {};
  try { previous = JSON.parse(await fs.readFile(target, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const profile = {};
  for (const [key, label] of fields) {
    profile[key] = (await rl.question(`${label}${previous[key] ? ' [Enter to keep saved value]' : ''}: `)).trim() || previous[key] || '';
  }
  const defaultSource = previous.pdfSource || 'local';
  profile.pdfSource = (await rl.question(`PDF source: local or drive [${defaultSource}]: `)).trim().toLowerCase() || defaultSource;
  if (profile.pdfSource === 'drive') {
    profile.driveFileUrl = (await rl.question('Drive PDF link [Enter to keep saved link]: ')).trim() || previous.driveFileUrl;
    profile.driveFileName = (await rl.question('Exact Drive filename [Enter to keep saved name]: ')).trim() || previous.driveFileName;
    profile.pdfPath = previous.pdfPath;
  } else {
  const rawPath = (await rl.question(`Full PDF path${previous.pdfPath ? ' [Enter to keep saved path]' : ''}: `)).trim();
  profile.pdfPath = rawPath ? path.resolve(rawPath.replace(/^['"]|['"]$/g, '')) : previous.pdfPath;
  }
  console.log('\nRead this undertaking before accepting:');
  console.log(undertakingText);
  console.log('The runner will select Yes in the undertaking question automatically, without comparing its paragraph text.');
  profile.acceptUndertaking = (await rl.question('Do you accept that undertaking? Type YES: ')).trim() === 'YES';
  await validateProfile(profile);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(target, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600 });
  console.log('\nSaved. Next: npm run signin. Tomorrow: npm start and paste the form link.');
} catch (error) {
  console.error(`Setup stopped: ${error.message}`);
  process.exitCode = 1;
} finally { rl.close(); }
