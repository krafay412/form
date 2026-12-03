import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Set before importing Playwright: its registry reads this at module load time.
export const root = path.dirname(fileURLToPath(import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(root, 'private', 'browsers');
export const { chromium } = await import('playwright');
