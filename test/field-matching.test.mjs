import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '../browser.mjs';
import { classifyTitle } from '../field-matching.mjs';
import { fields, undertakingText, fillDetails, assertReady, uploadPdf } from '../lib.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

test('screenshot headings and bounded aliases map to the intended answers', () => {
  const examples = {
    studentName: ['Student Name *', 'Fullname', 'Full Name', 'Name', 'Your Full Name (as per CNIC)', 'Student’s full name'],
    studentId: ['NU Student ID *', 'NU ID', 'University ID', 'Student ID', 'Roll Number', 'RollNo.', 'Registration Number'],
    cnic: ['CNIC Number *', 'CNIC No.', 'CNIC', 'National ID Number'],
    mobile: ['Student Mobile Number *', 'Mobile', 'Phone Number', 'Personal Contact Number', 'WhatsApp Number'],
    email: ['Email Address *', 'Email', 'E-mail ID', 'Student Email'],
    guardianMobile: ['Parent/Guardian Contact Number *', 'Guardian’s phone', 'Parent Contact', 'Father Mobile Number', 'Emergency Contact Number'],
    undertaking: ['Undertaking: DECS Annual Tour 2027 *', 'Undertaking', 'Declaration: DECS Annual Tour 2027'],
    upload: ['Upload the following documents as ONE combined PDF file: *', 'Upload the following documents as one *', 'Attach Combined PDF', 'Upload Documents'],
  };
  for (const [key, titles] of Object.entries(examples)) for (const title of titles) assert.equal(classifyTitle(title), key, title);
  for (const title of [
    'Guardian Name', 'Parent CNIC', 'Father Email', 'University Name', 'Company Name',
    'Roommate Full Name', 'Username', 'Filename', 'Alternate Phone', 'Email or Mobile',
    'Student and Guardian Contact', 'Name and Phone', 'Upload CNIC', 'Room preference',
  ]) assert.equal(classifyTitle(title), null, title);
});

test('aliases fill a reordered form correctly and ambiguity stops before filling', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'field-match-test-'));
  const pdfPath = path.join(dir, 'sample.pdf');
  await fs.writeFile(pdfPath, '%PDF-1.4\n%%EOF');
  const profile = {
    studentName: 'Student Example', studentId: 'NU-123', cnic: '12345-1234567-1', mobile: '03001111111',
    email: 'example@example.com', guardianMobile: '03002222222', acceptUndertaking: true, pdfPath,
  };
  const aliases = { studentName: 'Fullname', studentId: 'Roll Number', cnic: 'CNIC No.', mobile: 'Personal Phone', email: 'E-mail', guardianMobile: 'Guardian Contact' };
  const card = ([key]) => `<section role="listitem"><h3>${aliases[key]} *</h3><input data-key="${key}"></section>`;
  const form = (extra = '', changed = false) => fields.toReversed().map(card).join('') + extra +
    `<section role="listitem"><h3>Declaration *</h3><p>${undertakingText}${changed ? ' Additional terms.' : ''}</p><label><input type="radio">Yes</label></section>` +
    '<section role="listitem"><h3>Attach Combined PDF *</h3><input type="file" onchange="document.querySelector(\'#attached\').textContent=this.files[0].name"><span id="attached"></span></section><button>Submit</button>';
  const browser = await chromium.launch({ headless: true });
  try {
    await t.test('reordered aliases preserve student and guardian assignments through final checks', async () => {
      const page = await browser.newPage();
      await page.setContent(form());
      await fillDetails(page, profile);
      for (const [key] of fields) assert.equal(await page.locator(`[data-key="${key}"]`).inputValue(), profile[key]);
      await uploadPdf(page, profile);
      await assertReady(page, profile);
      await page.close();
    });
    await t.test('two name questions cause a stop with all text answers empty', async () => {
      const page = await browser.newPage();
      await page.setContent(form('<section role="listitem"><h3>Name *</h3><input></section>'));
      await assert.rejects(fillDetails(page, profile), /uniquely match.*Student Name/);
      assert.equal(await page.getByRole('textbox').evaluateAll(nodes => nodes.every(node => node.value === '')), true);
      await page.close();
    });
    await t.test('unrecognized required question prevents submission', async () => {
      const page = await browser.newPage();
      await page.setContent(form('<section role="listitem"><h3>Room preference *</h3><input></section>'));
      await fillDetails(page, profile);
      await uploadPdf(page, profile);
      await assert.rejects(assertReady(page, profile), /additional required question/);
      await page.close();
    });
    await t.test('a renamed undertaking selects Yes without paragraph comparison', async () => {
      const page = await browser.newPage();
      await page.setContent(form('', true));
      await fillDetails(page, profile);
      assert.equal(await page.getByRole('radio').isChecked(), true);
      await page.close();
    });
    await t.test('an unrelated Yes option is not selected', async () => {
      const page = await browser.newPage();
      await page.setContent(form('<section role="listitem"><h3>Other question</h3><label><input id="other-yes" type="radio">Yes</label></section>'));
      await fillDetails(page, profile);
      assert.equal(await page.locator('#other-yes').isChecked(), false);
      await page.close();
    });
    await t.test('missing or duplicate undertaking Yes options cause a stop', async () => {
      for (const markup of [form().replace('>Yes</label>', '>No</label>'), form().replace('>Yes</label>', '>Yes</label><label><input type="radio">Yes</label>')]) {
        const page = await browser.newPage();
        await page.setContent(markup);
        await assert.rejects(fillDetails(page, profile), /one Yes option/);
        await page.close();
      }
    });
  } finally {
    await browser.close();
    await fs.unlink(pdfPath);
    await fs.rmdir(dir);
  }
});
