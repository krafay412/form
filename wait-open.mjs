const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// This loop is used only BEFORE any answers, PDF upload, or Submit click.
// Returning from it ends polling permanently for this run.
export async function waitForFormOpen(page, url, {
  intervalMs = 1000,
  maxWaitMs = 60 * 60 * 1000,
  validateResolved = () => {},
  onStatus = () => {},
} = {}) {
  if (!Number.isFinite(intervalMs) || intervalMs < 100 || !Number.isFinite(maxWaitMs) || maxWaitMs <= 0) throw new Error('Invalid waiting interval or timeout.');
  const deadline = Date.now() + maxWaitMs;
  let navigate = true;
  let lastStatus = '';
  let lastReport = 0;
  let failures = 0;
  let checks = 0;
  const report = message => {
    if (message !== lastStatus || Date.now() - lastReport >= 5000) {
      onStatus(message);
      lastStatus = message;
      lastReport = Date.now();
    }
  };
  while (Date.now() < deadline) {
    if (page.isClosed()) throw new Error('Browser was closed while waiting. No submission was attempted.');
    let response;
    if (navigate) {
      try {
        response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: Math.min(30_000, Math.max(1, deadline - Date.now())) });
        checks++;
      } catch {
        if (page.isClosed()) throw new Error('Browser was closed while waiting. No submission was attempted.');
        failures++;
        report('Page could not load. Retrying before filling any answers...');
        await pause(Math.min(5000, Math.max(0, deadline - Date.now())));
        continue;
      }
    }
    const current = new URL(page.url());
    const body = await page.locator('body').innerText({ timeout: 2000 }).catch(() => '');
    const challenge = await page.locator('iframe[title*="recaptcha challenge" i]').filter({ visible: true }).count();
    const needsHelp = current.hostname === 'accounts.google.com' || challenge ||
      /sign in to continue|you need (?:permission|access)|request access|verify (?:that )?it.s you|unusual traffic/i.test(body);
    if (needsHelp) {
      report('Sign-in, access, or verification needs your attention in the browser. Refreshing is paused.');
      navigate = false;
      await pause(Math.min(intervalMs, Math.max(0, deadline - Date.now())));
      continue;
    }
    validateResolved(page.url());
    let hasQuestions = await page.getByRole('textbox').count() > 0;
    if (!hasQuestions) {
      for (const heading of await page.getByRole('heading').all()) {
        if (classifyTitle(await heading.innerText()) === 'studentName' && await heading.isVisible()) { hasQuestions = true; break; }
      }
    }
    const submit = page.getByRole('button', { name: /^Submit$/i });
    if (hasQuestions) {
      if (await submit.count() === 1 && await submit.isVisible() && await submit.isEnabled()) {
        report(`Form is open after ${checks} page check(s). Starting fill, PDF attachment, and one submission.`);
        return;
      }
      if (await page.getByRole('button', { name: /^Next$/i }).isVisible()) throw new Error('The open form has multiple pages. Complete it manually in the browser.');
      // Give a newly rendered form time to initialize without refreshing it.
      navigate = false;
      report('Questions are visible. Waiting for the Submit control to become ready...');
      await pause(Math.min(intervalMs, Math.max(0, deadline - Date.now())));
      continue;
    }
    const status = response?.status();
    if (status === 404 || status === 410) throw new Error('The form link was not found. Check the link before trying again.');
    if (status === 429 || status >= 500) {
      failures++;
      report('Google is busy or limiting requests. Slowing page checks temporarily...');
    } else {
      failures = 0;
      report(`Form is not open yet. Checking every ${intervalMs / 1000} second(s). Keep this window running.`);
    }
    navigate = true;
    const delay = failures ? Math.min(30_000, 5000 * 2 ** Math.min(failures - 1, 3)) : intervalMs;
    await pause(Math.min(delay, Math.max(0, deadline - Date.now())));
  }
  throw new Error('Wait limit reached before the form opened. No submission was attempted. Run waiting mode again if needed.');
}
import { classifyTitle } from './field-matching.mjs';
