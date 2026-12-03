import fs from 'node:fs/promises';
import path from 'node:path';
import { driveFileId, chooseDriveFile } from './drive.mjs';
import { fields, classifyTitle, canonicalKey } from './field-matching.mjs';
export { fields } from './field-matching.mjs';

export const attachmentName = profile => profile.pdfSource === 'drive' ? profile.driveFileName : path.basename(profile.pdfPath);

export const normalize = value => value.replace(/\s+/g, ' ').trim();
export const undertakingText = 'I hereby confirm that my participation in the DECS Annual Tour 2027 is entirely voluntary and based on my own free will and personal choice. I willingly accept responsibility for my decision to participate in this tour. I acknowledge that DECS and the University shall not be held responsible for any unforeseen incidents, circumstances, or issues that may arise during the tour.';
export const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const testFormId = '1FAIpQLSeNjhG4n3toSdtCF6rB6a3-o2xhs38hHQKFZ9mRs580GTPlYg';
export function isPracticeFormUrl(value, { allowClosed = false } = {}) {
  if (!testFormId) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'docs.google.com' &&
      !url.username && !url.password && !url.port &&
      (url.pathname === `/forms/d/e/${testFormId}/viewform` ||
        (allowClosed && url.pathname === `/forms/d/e/${testFormId}/closedform`));
  } catch { return false; }
}

export function validateUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !(
    (url.hostname === 'docs.google.com' && url.pathname.startsWith('/forms/')) ||
    url.hostname === 'forms.gle'
  )) throw new Error('Use an HTTPS docs.google.com/forms/ or forms.gle responder link.');
  return url.href;
}

export function validateDemoUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.pathname !== '/demo' || url.username || url.password || url.search || url.hash) {
    throw new Error('Demo mode only supports the local practice server. Run npm run demo.');
  }
  return url.href;
}

export async function validateProfile(profile) {
  for (const [key, label] of fields) {
    if (typeof profile[key] !== 'string' || !profile[key].trim()) throw new Error(`Missing ${label}. Run npm run setup.`);
  }
  if (!/^\d{5}-\d{7}-\d$/.test(profile.cnic)) throw new Error('CNIC must use 12345-1234567-1 format.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) throw new Error('Enter a valid email address.');
  if (profile.acceptUndertaking !== true) throw new Error('The undertaking must be accepted locally before this script can select Yes.');
  if (profile.pdfSource === 'drive') {
    driveFileId(profile.driveFileUrl);
    if (typeof profile.driveFileName !== 'string' || !/\.pdf$/i.test(profile.driveFileName) || /[\\/]/.test(profile.driveFileName)) throw new Error('Provide the exact Drive PDF filename.');
    return;
  }
  if (profile.pdfSource && profile.pdfSource !== 'local') throw new Error('PDF source must be local or drive.');
  if (!profile.pdfPath || path.extname(profile.pdfPath).toLowerCase() !== '.pdf') throw new Error('Provide a .pdf file path.');
  const file = await fs.stat(profile.pdfPath);
  if (!file.isFile() || file.size === 0 || file.size > 10_000_000) throw new Error('PDF must be nonempty and at most 10 MB.');
  const handle = await fs.open(profile.pdfPath, 'r');
  try {
    const header = Buffer.alloc(5);
    await handle.read(header, 0, 5, 0);
    if (header.toString() !== '%PDF-') throw new Error('The selected file does not have a PDF header.');
  } finally { await handle.close(); }
}

// Google Forms keeps each question in a role=listitem card. Match question
// headings instead of brittle generated CSS classes or numeric field order.
export async function question(page, title) {
  const key = canonicalKey(title);
  const matches = [];
  const cards = page.getByRole('listitem');
  // Read headings in one browser round trip. Never use answer values to match.
  const titles = await cards.evaluateAll(nodes => nodes.map(node => {
    const headings = node.querySelectorAll('[role="heading"],h1,h2,h3,h4,h5,h6');
    return headings.length === 1 ? headings[0].innerText : null;
  }));
  for (const [index, heading] of titles.entries()) {
    if (heading !== null && classifyTitle(heading) === key && key) matches.push(cards.nth(index));
  }
  if (matches.length !== 1) throw new Error(`Could not uniquely match question: ${title}. Found ${matches.length} candidates; complete the form manually if labels are ambiguous.`);
  return matches[0];
}

export async function fillDetails(page, profile) {
  const matched = new Map();
  for (const [key, title] of fields) matched.set(key, await question(page, title));
  for (const [key, title] of fields) {
    const input = matched.get(key).getByRole('textbox');
    if (await input.count() !== 1) throw new Error(`Expected one text field for ${title}.`);
    await input.fill(profile[key]);
    if (await input.inputValue() !== profile[key]) throw new Error(`Could not verify ${title}.`);
  }
  await fillUndertaking(page, profile);
}

async function fillUndertaking(page, profile) {
  const undertaking = await question(page, 'Undertaking: DECS Annual Tour 2027');
  if (profile.acceptUndertaking !== true) throw new Error('Undertaking has not been accepted.');
  const yes = undertaking.getByRole('radio', { name: /^Yes$/i });
  if (await yes.count() !== 1) throw new Error('Could not identify one Yes option in the undertaking question.');
  await yes.check();
  if (!await yes.isChecked()) throw new Error('The undertaking Yes option could not be verified.');
}

async function firstFileInput(page) {
  for (const frame of page.frames()) {
    const inputs = frame.locator('input[type="file"]');
    if (await inputs.count()) return inputs.first();
  }
  return null;
}

async function pickerBrowse(page) {
  for (const frame of page.frames()) {
    if (frame.isDetached()) continue;
    const browse = frame.getByRole('button', { name: /^Browse$/i });
    if (await browse.count() === 1 && await browse.isVisible() && await browse.isEnabled()) return browse;
  }
  return null;
}

async function selectPickerPdf(page, payload, timeout) {
  for (const frame of page.frames()) {
    if (/^https:\/\/docs\.google\.com\/picker(?:[/?]|$)/.test(frame.url())) {
      await frame.getByRole('button', { name: /^Browse$/i }).waitFor({ state: 'visible', timeout: Math.min(timeout, 15_000) });
    }
  }
  const browse = await pickerBrowse(page);
  if (browse) {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: Math.min(timeout, 15_000) }),
      browse.click(),
    ]);
    await chooser.setFiles(payload, { timeout });
  } else {
    const input = await firstFileInput(page);
    if (!input) throw new Error('The file picker input is no longer available.');
    await input.setInputFiles(payload, { timeout });
  }
}

async function openFilePicker(card, onProgress) {
  // aria-labelledby can override Google's visible Add file button name.
  const labelledAdd = card.locator('[role="button"][aria-label="Add file"], button[aria-label="Add file"]');
  const add = await labelledAdd.count() ? labelledAdd : card.getByRole('button', { name: /Add file/i });
  if (await add.count() !== 1) throw new Error('Could not identify one Add file control inside the upload question.');
  onProgress('Opening Google file picker...');
  await add.click();
}

export async function uploadPdf(page, profile, { timeout = 120_000, onProgress = () => {}, replaceTestDraft = false } = {}) {
  const card = await question(page, 'Upload the following documents as ONE combined PDF file:');
  const filename = attachmentName(profile);
  // Supply a browser File with an explicit PDF MIME type through Playwright.
  const filePayload = profile.pdfSource === 'drive' ? null : { name: filename, mimeType: 'application/pdf', buffer: await fs.readFile(profile.pdfPath) };
  const attached = card.getByText(filename, { exact: true });
  // A restored draft may already contain an older PDF with the same name.
  // Do not assume it is the intended file or silently replace it.
  if (await attached.count()) {
    if (!replaceTestDraft) throw new Error('A PDF with this name is already attached. Verify/remove the saved draft attachment manually, then rerun.');
    const remove = card.getByRole('button', { name: /^Remove file$/i });
    if (await remove.count() !== 1) throw new Error('Could not identify one saved test attachment to replace.');
    onProgress('Replacing the saved test-draft attachment with the current local PDF...');
    await remove.click();
    await attached.first().waitFor({ state: 'hidden', timeout });
  }
  const direct = card.locator('input[type="file"]');
  if (profile.pdfSource === 'drive') {
    await openFilePicker(card, onProgress);
    await chooseDriveFile(page, profile, { timeout, onProgress });
  } else if (await direct.count()) {
    await direct.setInputFiles(filePayload, { timeout });
  } else {
    await openFilePicker(card, onProgress);
    const deadline = Date.now() + Math.min(timeout, 20_000);
    let input;
    while (Date.now() < deadline) {
      input = await firstFileInput(page);
      if (input) break;
      // Google Drive's picker may start on Recent rather than Upload.
      for (const frame of page.frames()) {
        const tab = frame.getByRole('tab', { name: /^Upload$/i });
        if (await tab.count() && await tab.first().isVisible()) await tab.first().click();
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    if (!input) throw new Error('Google file picker was not recognized. Upload the PDF manually in the open browser; finish submission there.');
    onProgress('File picker found. Selecting local PDF...');
    let failedAt = 0;
    const onFailure = request => {
      const url = new URL(request.url());
      if (request.method() === 'POST' && /(^|\.)(google\.com|googleapis\.com)$/.test(url.hostname) && /\/upload\/drive\//.test(url.pathname)) failedAt = Date.now();
    };
    page.on('requestfailed', onFailure);
    try {
    await selectPickerPdf(page, filePayload, timeout);
    onProgress('PDF selected. Waiting for Google to attach it...');
    // Some picker versions upload immediately, others need an Upload button.
    // It may become enabled asynchronously after file selection.
    const uploadDeadline = Date.now() + timeout;
    let clickedUpload = false;
    let selectionAttempts = 1;
    while (!await attached.first().isVisible() && Date.now() < uploadDeadline) {
      // Retry only an observed failed Drive upload with an idle Browse picker.
      // Never reselect while an attachment exists, and never retry Submit.
      if (failedAt && Date.now() - failedAt > 1000 && await pickerBrowse(page)) {
        if (selectionAttempts >= 2) throw new Error('Google canceled both PDF upload attempts. Attach it manually in the open picker; no submission was attempted.');
        let busy = false;
        for (const frame of page.frames()) {
          if (!frame.isDetached() && await frame.getByRole('progressbar').filter({ visible: true }).count()) busy = true;
        }
        if (!busy && !await attached.first().isVisible()) {
          onProgress('First PDF upload failed. Retrying the attachment once...');
          failedAt = 0;
          selectionAttempts++;
          clickedUpload = false;
          await selectPickerPdf(page, filePayload, timeout);
        }
      }
      if (!clickedUpload) {
        for (const frame of page.frames()) {
          if (frame.isDetached()) continue;
          try {
            const button = frame.getByRole('button', { name: /^Upload$/i });
            if (await button.count() === 1 && await button.isVisible() && await button.isEnabled()) {
              onProgress('Confirming the picker Upload button...');
              await button.click();
              clickedUpload = true;
              break;
            }
          } catch (error) { if (!frame.isDetached()) throw error; }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    if (!await attached.first().isVisible()) throw new Error('The file picker did not attach the selected PDF before the upload timeout.');
    } finally { page.off('requestfailed', onFailure); }
  }
  await attached.first().waitFor({ state: 'visible', timeout });
  // A filename can appear before the network upload finishes. Wait for the
  // picker to disappear and progress indicators within the card to finish.
  await page.getByRole('dialog').filter({ hasText: /upload|insert file/i }).waitFor({ state: 'hidden', timeout });
  await card.getByRole('progressbar').waitFor({ state: 'hidden', timeout });
}

export async function assertReady(page, profile) {
  for (const [key, title] of fields) {
    if (await (await question(page, title)).getByRole('textbox').inputValue() !== profile[key]) throw new Error(`Value changed for ${title}.`);
  }
  const yes = (await question(page, 'Undertaking: DECS Annual Tour 2027')).getByRole('radio', { name: /^Yes$/i });
  if (!await yes.isChecked()) throw new Error('Undertaking is not selected.');
  const upload = await question(page, 'Upload the following documents as ONE combined PDF file:');
  if (!await upload.getByText(attachmentName(profile), { exact: true }).first().isVisible()) throw new Error('PDF attachment could not be verified.');
  if (await page.locator('[aria-invalid="true"]').count()) throw new Error('The form reports invalid answers. Correct them in the browser.');
  // Unknown required questions must be handled manually; never guess answers.
  for (const card of await page.getByRole('listitem').all()) {
    const heading = card.getByRole('heading').first();
    if (!await heading.count()) continue;
    const text = normalize(await heading.innerText());
    if (!text.includes('*')) continue;
    const known = classifyTitle(text) !== null;
    if (!known) throw new Error('The form contains an additional required question. Complete and submit it manually in the open browser.');
  }
  const submit = page.getByRole('button', { name: /^Submit$/i });
  if (await submit.count() !== 1 || !await submit.isEnabled()) throw new Error('A single enabled Submit button was not found. Multi-page forms require manual completion.');
  return submit;
}

export async function submitOnce(page, submit, beforeClick) {
  // The caller persists the attempt BEFORE clicking. Never retry a submission
  // after a timeout: Google may have received it even if confirmation was lost.
  await beforeClick();
  await submit.click({ timeout: 10_000 });
  await page.getByText(/Your response has been recorded\.?|Your response has been submitted\.?/i).first().waitFor({ timeout: 30_000 });
}
