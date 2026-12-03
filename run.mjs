import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { chromium } from './browser.mjs';
import { waitForFormOpen } from './wait-open.mjs';
import { isPracticeFormUrl, validateUrl, validateDemoUrl, validateProfile, fillDetails, uploadPdf, assertReady, submitOnce } from './lib.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const privateDir = path.join(root, 'private');
const args = process.argv.slice(2);
const allowed = new Set(['--signin', '--check', '--fill-only', '--demo', '--test-form', '--wait-open']);
if (args.some(arg => arg.startsWith('--') && !allowed.has(arg))) throw new Error('Unknown option. Use --signin, --check, --fill-only, --demo, --test-form, or --wait-open.');
const isDemo = args.includes('--demo');
const requestedTestForm = args.includes('--test-form');
let isTestForm = false;
function verifyTestForm(url, { allowClosed = false } = {}) {
  if ((requestedTestForm || isTestForm) && !isPracticeFormUrl(url, { allowClosed })) throw new Error('--test-form only supports your explicitly identified practice form.');
}
const checkUrl = isDemo ? validateDemoUrl : validateUrl;
const rl = createInterface({ input: process.stdin, output: process.stdout });
let context;
let ledgerHandle;
try {
  await fs.mkdir(privateDir, { recursive: true });
  let profile;
  let url;
  if (!args.includes('--signin')) {
    profile = JSON.parse(await fs.readFile(path.join(privateDir, 'profile.json'), 'utf8'));
    if (isDemo) profile = { ...profile, pdfSource: 'local' };
    await validateProfile(profile);
    console.log('Saved details and PDF source settings passed validation.');
    if (args.includes('--check')) {
      if (!await fs.stat(chromium.executablePath()).catch(() => null)) throw new Error('Browser is missing. Run npm run install-browser.');
      console.log('Playwright Chromium is installed. Ready to run.');
    } else {
      url = checkUrl(args.find(arg => !arg.startsWith('--')) || (await rl.question('Paste Google Form link: ')).trim());
      verifyTestForm(url);
      isTestForm = !isDemo && isPracticeFormUrl(url);
    }
  }
  if (!args.includes('--check')) {
    context = await chromium.launchPersistentContext(path.join(privateDir, isDemo ? 'demo-browser-profile' : 'browser-profile'), {
      headless: false, viewport: null, args: ['--start-maximized'],
    });
    context.setDefaultTimeout(15_000);
    const page = context.pages()[0] || await context.newPage();
    if (args.includes('--signin')) {
      await page.goto('https://accounts.google.com/');
      console.log('Sign in to the account allowed to answer the form. This dedicated browser remembers the session.');
      console.log('If Google blocks this browser, use a normal browser for sign-in and manual completion.');
      await rl.question('When signed in, press Enter here to verify, save, and close: ');
      await page.goto('https://myaccount.google.com/', { waitUntil: 'domcontentloaded', timeout: 60_000 });
      if (new URL(page.url()).hostname !== 'myaccount.google.com') throw new Error('Google sign-in was not confirmed. Complete sign-in and try npm run signin again.');
      await fs.writeFile(path.join(privateDir, 'signin-status.json'), JSON.stringify({ status: 'verified', time: new Date().toISOString() }) + '\n');
      console.log('Google account session verified and saved.');
      await context.close();
    } else {
      console.log('Checking the form: start immediately if open; otherwise check every second for up to 60 minutes.');
      await waitForFormOpen(page, url, {
        validateResolved: resolved => { checkUrl(resolved); verifyTestForm(resolved, { allowClosed: true }); },
        onStatus: console.log,
      });
      // Recheck the resolved URL after short-link redirects.
      checkUrl(page.url());
      verifyTestForm(page.url());
      isTestForm = !isDemo && isPracticeFormUrl(page.url());
      if (isDemo) {
        console.log('LOCAL DEMO: nothing will be submitted to Google. Your saved details and PDF will be used locally.');
        await rl.question('Review the blank practice form. Press Enter HERE to fill, attach, and submit the demo: ');
      }
      const resolved = new URL(page.url());
      const formIdentity = resolved.origin + resolved.pathname.replace(/\/(viewform|formResponse).*$/, '');
      const key = isDemo || isTestForm ? randomUUID() : createHash('sha256').update(formIdentity).digest('hex');
      const ledgerPath = path.join(privateDir, `${isDemo ? 'demo-' : isTestForm ? 'test-' : ''}submission-${key}.json`);
      try {
        await fs.access(ledgerPath);
        throw new Error('A submission was already attempted for this form on this computer. Inspect the browser/account before taking any further action. See README for the attempt record.');
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (isTestForm) console.log('PRACTICE FORM: repeated runs are allowed for this form. This run will submit once after answers and PDF are verified.');
      await fillDetails(page, profile);
      console.log(profile.pdfSource === 'drive' ? 'Details filled. Selecting the PDF from Drive...' : 'Details filled. Uploading PDF...');
      await uploadPdf(page, profile, { onProgress: console.log, replaceTestDraft: isTestForm });
      const submit = await assertReady(page, profile);
      if (args.includes('--fill-only')) {
        console.log('Fill-only complete. Nothing was submitted by this script. Review the open browser.');
        if (process.stdin.isTTY) await rl.question('Browser stays open for review. Press Enter here to close: ');
      } else {
        console.log('PDF attached. Submitting once...');
        await submitOnce(page, submit, async () => {
          ledgerHandle = await fs.open(ledgerPath, 'wx', 0o600);
          await ledgerHandle.writeFile(JSON.stringify({ status: 'attempted', time: new Date().toISOString() }) + '\n');
          await ledgerHandle.sync();
        });
        await ledgerHandle.close();
        ledgerHandle = undefined;
        await fs.writeFile(ledgerPath, JSON.stringify({ status: 'confirmed', time: new Date().toISOString() }) + '\n');
        console.log(isDemo ? 'DEMO SUCCESS: the local practice form confirmed one submission. Nothing was sent to Google.' : 'SUCCESS: Google displayed the standard response confirmation.');
        if (process.stdin.isTTY) await rl.question('Browser stays open for review. Press Enter here to close: ');
      }
      await context.close();
    }
  }
} catch (error) {
  // Avoid printing Playwright call logs, which can include personal answers.
  const message = error.message.split('\n')[0];
  console.error(`Stopped: ${message}`);
  if (error.code === 'ENOENT') console.error('Run npm run setup first, and check the PDF path.');
  if (context) {
    console.error(args.includes('--signin')
      ? 'The browser remains open. Complete any Google sign-in checks there. No form was submitted.'
      : 'The browser remains open. Check whether a response was recorded before submitting manually. No automatic retry will occur.');
    await rl.question('Press Enter here when finished to close the browser: ').catch(() => {});
    await context.close().catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await ledgerHandle?.close();
  rl.close();
}
