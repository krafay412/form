import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { root } from './browser.mjs';

const temp = path.join(root, 'private', 'downloads');
await fs.mkdir(temp, { recursive: true });
const child = spawn(process.execPath, [path.join(root, 'node_modules', 'playwright', 'cli.js'), 'install', 'chromium'], {
  stdio: 'inherit', env: { ...process.env, TMP: temp, TEMP: temp, TMPDIR: temp },
});
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
