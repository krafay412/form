import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDemoServer } from './demo/server.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const { server, url } = await startDemoServer();
console.log(`Local practice form: ${url}`);
console.log('The browser will open blank. Press Enter in this terminal when you want to watch automation run.');
const child = spawn(process.execPath, [path.join(root, 'run.mjs'), '--demo', url], { stdio: 'inherit' });
child.on('error', error => { console.error(error.message); server.close(); process.exitCode = 1; });
child.on('exit', code => { server.close(); process.exitCode = code ?? 1; });
process.on('SIGINT', () => { child.kill(); server.close(); });
