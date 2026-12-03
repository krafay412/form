import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium, root } from '../browser.mjs';
import { startDemoServer } from '../demo/server.mjs';
import { validateDemoUrl, validateUrl, fillDetails, uploadPdf, assertReady, submitOnce } from '../lib.mjs';

test('real demo page rehearses one submission without uploading or sending answers', async () => {
  const { server, url } = await startDemoServer();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'form-demo-test-'));
  const pdfPath = path.join(dir, 'practice.pdf');
  await fs.writeFile(pdfPath, '%PDF-1.4\n%%EOF');
  let browser;
  try {
    assert.equal(validateDemoUrl(url), url);
    assert.throws(() => validateUrl(url));
    for (const bad of ['http://localhost:1234/demo', 'https://127.0.0.1:1234/demo', 'http://127.0.0.1:1234/other', 'https://docs.google.com/forms/test']) assert.throws(() => validateDemoUrl(bad));
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 900, height: 950 } });
    const requests = [];
    page.on('request', request => requests.push({ method: request.method(), url: request.url() }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.screenshot({ path: path.join(root, 'demo-preview.png'), fullPage: true });
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    assert.equal(await page.getByText('Your response has been recorded.', { exact: true }).count(), 0);
    const profile = {
      studentName: 'Practice Student', studentId: 'DEMO-001', cnic: '12345-1234567-1',
      mobile: '03001234567', email: 'practice@example.com', guardianMobile: '03007654321',
      pdfPath, acceptUndertaking: true,
    };
    await fillDetails(page, profile);
    await uploadPdf(page, profile, { timeout: 10_000 });
    const submit = await assertReady(page, profile);
    let marked = false;
    await submitOnce(page, submit, async () => { marked = true; });
    assert.equal(marked, true);
    assert.equal(await page.getByText('Demo submissions: 1', { exact: true }).isVisible(), true);
    assert.deepEqual(errors, []);
    assert.ok(requests.every(request => request.method === 'GET' && new URL(request.url).origin === new URL(url).origin));
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.getByRole('textbox', { name: /Student Name/ }).waitFor();
    assert.equal(await page.getByRole('textbox', { name: /Student Name/ }).inputValue(), '');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    await fs.unlink(pdfPath);
    await fs.rmdir(dir);
  }
});
