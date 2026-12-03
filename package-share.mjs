import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const exportRoot = path.join(root, 'exports', `form-runner-${stamp}`);
const folder = path.join(exportRoot, 'FormRunner');
await fs.mkdir(folder, { recursive: true });
// An explicit allowlist, not a recursive copy of the configured working folder.
const sources = [
  'browser.mjs', 'install-browser.mjs', 'setup.mjs', 'setup-drive.mjs', 'run.mjs',
  'lib.mjs', 'drive.mjs', 'field-matching.mjs', 'wait-open.mjs', 'demo.mjs',
  'demo/server.mjs', 'demo/index.html', 'demo/style.css', 'demo/demo.js', 'demo/picker.html',
  'package-lock.json', '.gitignore',
];
const manifest = [];
async function write(relative, content) {
  const destination = path.join(folder, relative);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, content);
  manifest.push({ path: relative.replaceAll('\\', '/'), sha256: createHash('sha256').update(content).digest('hex') });
}
for (const relative of sources) {
  let content = await fs.readFile(path.join(root, relative));
  if (relative === 'lib.mjs') {
    content = Buffer.from(content.toString('utf8').replace(/export const testFormId = '[^']*';/, "export const testFormId = '';"));
  }
  await write(relative, content);
}
const original = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
const scripts = Object.fromEntries(Object.entries(original.scripts).filter(([key]) => !['test-form', 'test', 'export', 'build-exe'].includes(key)));
await write('package.json', JSON.stringify({ ...original, scripts, engines: { node: '>=20' } }, null, 2) + '\n');
for (const name of ['README.md', 'INSTALL.cmd', 'SETUP.cmd', 'RUN.cmd']) await write(name, await fs.readFile(path.join(root, 'share', name)));
await write('MANIFEST.json', JSON.stringify({ edition: 'clean-shareable', privateDataIncluded: false, files: manifest.slice() }, null, 2) + '\n');

// Build-time privacy checks read local values in memory; no personal identifiers
// or Drive links are hard-coded into the source that is published to GitHub.
const forbidden = [root];
const localSource = await fs.readFile(path.join(root, 'lib.mjs'), 'utf8');
const localTestId = localSource.match(/export const testFormId = '([^']*)';/)?.[1];
if (localTestId) forbidden.push(localTestId);
try {
  const profile = JSON.parse(await fs.readFile(path.join(root, 'private', 'profile.json'), 'utf8'));
  for (const value of Object.values(profile)) if (typeof value === 'string' && value.length >= 6) forbidden.push(value);
  const driveId = profile.driveFileUrl?.match(/\/file\/d\/([^/]+)/)?.[1];
  if (driveId) forbidden.push(driveId);
} catch (error) { if (error.code !== 'ENOENT') throw error; }
for (const entry of manifest) {
  const text = await fs.readFile(path.join(folder, entry.path), 'utf8');
  if (forbidden.some(value => text.includes(value))) {
    throw new Error(`Export contains sender-specific data: ${entry.path}`);
  }
}
const zip = path.join(exportRoot, 'FormRunner-Classic-Share.zip');
const psQuote = value => "'" + value.replaceAll("'", "''") + "'";
await new Promise((resolve, reject) => {
  const child = spawn('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -LiteralPath ${psQuote(folder)} -DestinationPath ${psQuote(zip)} -CompressionLevel Optimal`], { stdio: 'inherit', windowsHide: true });
  child.on('error', reject);
  child.on('exit', code => code === 0 ? resolve() : reject(new Error(`ZIP creation exited ${code}`)));
});
console.log(JSON.stringify({ zip, folder, files: manifest.length }, null, 2));
