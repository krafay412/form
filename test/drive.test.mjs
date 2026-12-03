import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '../browser.mjs';
import { driveFileId } from '../drive.mjs';
import { validateProfile, uploadPdf } from '../lib.mjs';

const id = 'target_pdf_123';
const profile = {
  studentName: 'Practice Student', studentId: 'TEST-001', cnic: '12345-1234567-1',
  mobile: '03001234567', email: 'test@example.com', guardianMobile: '03007654321',
  acceptUndertaking: true, pdfSource: 'drive', driveFileUrl: `https://drive.google.com/file/d/${id}/view`,
  driveFileName: 'practice.pdf', pdfPath: 'Z:/does-not-exist.pdf',
};
const encode = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
function fixture({ actualId = id, name = 'practice.pdf' } = {}) {
  const picker = `<button role="tab">My Drive</button><input role="combobox" aria-label="Search in Drive or paste URL"><div role="listbox"><div role="option" data-id="wrong_file_id" aria-selected="false" onclick="document.querySelectorAll('[role=option]').forEach(n=>n.setAttribute('aria-selected','false'));this.setAttribute('aria-selected','true')">practice.pdf</div><div role="option" data-id="${actualId}" aria-selected="false" onclick="document.querySelectorAll('[role=option]').forEach(n=>n.setAttribute('aria-selected','false'));this.setAttribute('aria-selected','true')">${name}</div></div><button aria-label="Insert 1 item" onclick="const selected=document.querySelector('[aria-selected=true]');parent.selectedId=selected.dataset.id;parent.document.querySelector('#attachment').textContent=selected.textContent;window.frameElement.hidden=true">Insert</button>`;
  return `<section role="listitem"><h3>Upload the following documents as ONE combined PDF file: *</h3><button onclick="document.querySelector('iframe').hidden=false">Add file</button><span id="attachment"></span></section><iframe hidden srcdoc="${encode(picker)}"></iframe>`;
}

test('Drive link parsing and Drive-only profile validation', async () => {
  assert.equal(driveFileId(profile.driveFileUrl + '?usp=drive_link'), id);
  for (const invalid of [
    'https://drive.google.com.evil.example/file/d/target/view',
    'http://drive.google.com/file/d/target/view',
    'https://user@drive.google.com/file/d/target/view',
    'https://drive.google.com/file/d/target/edit',
  ]) assert.throws(() => driveFileId(invalid));
  await validateProfile(profile); // The unavailable local backup must not be read.
  await assert.rejects(validateProfile({ ...profile, driveFileName: 'image.png' }), /PDF filename/);
});

test('Drive picker uses exact file ID and never falls back to a local upload', async t => {
  const browser = await chromium.launch({ headless: true });
  try {
    await t.test('chooses the correct ID among duplicate filenames', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture());
      let choosers = 0;
      page.on('filechooser', () => choosers++);
      await uploadPdf(page, profile, { timeout: 2000 });
      assert.equal(await page.evaluate(() => window.selectedId), id);
      assert.equal(choosers, 0);
      await page.close();
    });
    await t.test('refuses a filename match with the wrong ID', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture({ actualId: 'different_id' }));
      await assert.rejects(uploadPdf(page, profile, { timeout: 700 }));
      assert.equal(await page.evaluate(() => window.selectedId), undefined);
      await page.close();
    });
    await t.test('stops if the exact file has been renamed', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture({ name: 'renamed.pdf' }));
      await assert.rejects(uploadPdf(page, profile, { timeout: 2000 }), /file name differs/);
      assert.equal(await page.evaluate(() => window.selectedId), undefined);
      await page.close();
    });
  } finally { await browser.close(); }
});
