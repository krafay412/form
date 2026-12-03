import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '../browser.mjs';
import { fields, undertakingText, validateProfile, validateUrl, fillDetails, uploadPdf, assertReady, submitOnce } from '../lib.mjs';

const uploadTitle = 'Upload the following documents as ONE combined PDF file:';
const encode = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

function fixture({ picker = false, delayedUpload = false, extra = false, changedUndertaking = false, googleLabels = false, testConsent = false, browseRequired = false, failUploads = 0 } = {}) {
  const attach = "window.parent.document.querySelector('#attachment').textContent=this.files[0].name; window.frameElement.hidden=true";
  const selection = failUploads ? `window.parent.selectionAttempts=(window.parent.selectionAttempts||0)+1;if(window.parent.selectionAttempts<=${failUploads}){this.value='';fetch('https://clients6.google.com/upload/drive/v2internal/files',{method:'POST',body:'fixture'}).catch(()=>{});}else{${attach}}` : attach;
  const pickerBody = browseRequired
    ? `<input type="file" hidden><button onclick="document.querySelector('input').onchange=function(){${selection}};document.querySelector('input').click()">Browse</button>`
    : `<button role="tab" onclick="document.querySelector('input').hidden=false">Upload</button><input type="file" hidden onchange="${delayedUpload ? `setTimeout(()=>document.querySelector('#uploadButton').disabled=false, 350)` : attach}">${delayedUpload ? `<button id="uploadButton" disabled onclick="window.parent.document.querySelector('#attachment').textContent=document.querySelector('input').files[0].name;window.frameElement.hidden=true">Upload</button>` : ''}`;
  return `<html><body>
    ${fields.map(([, label]) => `<section role="listitem"><h3>${label} *</h3><input type="text"></section>`).join('')}
    <section role="listitem"><h3>Undertaking:${googleLabels ? '' : ' '}DECS Annual Tour 2027 *</h3>${testConsent ? '' : `<p>${encode(undertakingText)}${changedUndertaking ? ' Changed terms.' : ''}</p>`}<label><input type="radio" name="agree">${testConsent ? 'yes' : 'Yes'}</label></section>
    <section role="listitem" id="upload"><h3 id="upload-title">${googleLabels ? 'Upload the following documents as one' : uploadTitle} *</h3>${picker ? `<button ${googleLabels ? 'aria-label="Add file" aria-labelledby="upload-title" role="button"' : ''} onclick="document.querySelector('iframe').hidden=false">Add file</button>` : '<input type="file" accept="application/pdf" onchange="document.querySelector(\'#attachment\').textContent=this.files[0].name">'}<span id="attachment"></span></section>
    ${extra ? '<section role="listitem"><h3>New required question *</h3><input></section>' : ''}
    <button id="submit" onclick="window.submissions++; document.body.innerHTML=\'<p>Your response has been recorded.</p>\'">Submit</button>
    <script>window.submissions=0;</script>
    ${picker ? `<iframe hidden srcdoc="${encode(pickerBody)}"></iframe>` : ''}
    </body></html>`;
}

test('local PDF validation, direct upload, picker upload, and safe single submission', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'form-runner-test-'));
  const pdfPath = path.join(dir, 'test.pdf');
  await fs.writeFile(pdfPath, '%PDF-1.4\n%%EOF');
  const profile = {
    studentName: 'Test Student', studentId: 'TEST-123', cnic: '12345-1234567-1',
    mobile: '03001234567', email: 'test@example.com', guardianMobile: '03007654321',
    pdfPath, acceptUndertaking: true,
  };
  const browser = await chromium.launch({ headless: true });
  try {
    await t.test('rejects bad PDF and non-Google URL', async () => {
      await validateProfile(profile);
      assert.throws(() => validateUrl('https://evil.example/forms/'));
      assert.throws(() => validateUrl('http://docs.google.com/forms/example'));
      assert.equal(validateUrl('https://forms.gle/example'), 'https://forms.gle/example');
      await fs.writeFile(path.join(dir, 'fake.pdf'), 'not a PDF');
      await assert.rejects(validateProfile({ ...profile, pdfPath: path.join(dir, 'fake.pdf') }), /PDF header/);
      await assert.rejects(validateProfile({ ...profile, acceptUndertaking: false }), /undertaking/);
    });
    for (const mode of ['direct', 'picker', 'delayed']) {
      await t.test(`${mode} upload and submit`, async () => {
        const page = await browser.newPage();
        await page.setContent(fixture({ picker: mode !== 'direct', delayedUpload: mode === 'delayed' }));
        await fillDetails(page, profile);
        await uploadPdf(page, profile, { timeout: 5000 });
        const submit = await assertReady(page, profile);
        let marked = false;
        await submitOnce(page, submit, async () => {
          assert.equal(await page.evaluate(() => window.submissions), 0);
          marked = true;
        });
        assert.equal(marked, true);
        assert.equal(await page.evaluate(() => window.submissions), 1);
        await page.close();
      });
    }
    await t.test('additional required question stops auto submission', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture({ extra: true }));
      await fillDetails(page, profile);
      await uploadPdf(page, profile);
      await assert.rejects(assertReady(page, profile), /additional required question/);
      assert.equal(await page.evaluate(() => window.submissions), 0);
      await page.close();
    });
    await t.test('live Google accessible-name override, abbreviated title, and test-only undertaking', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture({ picker: true, googleLabels: true, testConsent: true, browseRequired: true }));
      assert.equal(await page.getByRole('button', { name: /Add file/ }).count(), 0);
      await fillDetails(page, profile);
      assert.equal(await page.getByRole('radio').isChecked(), true);
      await uploadPdf(page, profile, { timeout: 5000 });
      await assertReady(page, profile);
      assert.equal(await page.evaluate(() => window.submissions), 0);
      await page.close();
    });
    await t.test('undertaking Yes is selected without matching paragraph wording', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture({ changedUndertaking: true }));
      await fillDetails(page, profile);
      assert.equal(await page.getByRole('radio').isChecked(), true);
      await page.close();
    });
    await t.test('saved attachment stops ordinary mode but test mode replaces it', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture());
      await fillDetails(page, profile);
      await uploadPdf(page, profile);
      await assert.rejects(uploadPdf(page, profile), /already attached/);
      await page.locator('#upload').evaluate(card => {
        const button = document.createElement('button');
        button.textContent = 'Remove file';
        button.onclick = () => { document.querySelector('#attachment').textContent = ''; window.removed = true; button.remove(); };
        card.append(button);
      });
      await uploadPdf(page, profile, { replaceTestDraft: true });
      assert.equal(await page.evaluate(() => window.removed), true);
      await assertReady(page, profile);
      await page.close();
    });
    for (const failUploads of [1, 2]) {
      await t.test(failUploads === 1 ? 'retries one canceled Drive attachment and succeeds' : 'stops after two failed attachments without submission', async () => {
        const page = await browser.newPage();
        await page.route('https://clients6.google.com/upload/drive/**', route => route.abort('aborted'));
        await page.setContent(fixture({ picker: true, browseRequired: true, failUploads }));
        await fillDetails(page, profile);
        const messages = [];
        const upload = uploadPdf(page, profile, { timeout: 8000, onProgress: message => messages.push(message) });
        if (failUploads === 1) {
          await upload;
          await assertReady(page, profile);
        } else {
          await assert.rejects(upload, /both PDF upload attempts/);
        }
        assert.equal(await page.evaluate(() => window.selectionAttempts), 2);
        assert.equal(messages.filter(message => message.includes('Retrying')).length, 1);
        assert.equal(await page.evaluate(() => window.submissions), 0);
        await page.close();
      });
    }
    await t.test('attempt-record failure prevents clicking Submit', async () => {
      const page = await browser.newPage();
      await page.setContent(fixture());
      const submit = page.getByRole('button', { name: 'Submit', exact: true });
      await assert.rejects(submitOnce(page, submit, async () => { throw new Error('record failed'); }), /record failed/);
      assert.equal(await page.evaluate(() => window.submissions), 0);
      await page.close();
    });
  } finally {
    await browser.close();
    // Delete only the known fixture files created above, without recursive removal.
    for (const name of ['test.pdf', 'fake.pdf']) await fs.unlink(path.join(dir, name)).catch(() => {});
    await fs.rmdir(dir);
  }
});
