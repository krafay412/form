import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from '../browser.mjs';
import { waitForFormOpen } from '../wait-open.mjs';
import { isPracticeFormUrl, testFormId, validateUrl } from '../lib.mjs';

const openForm = '<h3>Student Name *</h3><input aria-label="Student Name"><button>Submit</button>';
const closedForm = '<h1>Registration</h1><p>This form is no longer accepting responses.</p>';

test('wait mode opens once, pauses for human checks, and never submits while polling', async t => {
  let hits = 0;
  let render = () => ({ status: 200, body: closedForm });
  const server = http.createServer((req, res) => {
    if (req.url !== '/form') { res.writeHead(404); res.end(); return; }
    hits++;
    const { status, body, headers = {} } = render(hits);
    res.writeHead(status, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store', ...headers });
    res.end(`<html><body>${body}</body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/form`;
  const browser = await chromium.launch({ headless: true });
  try {
    await t.test('closed page is refreshed until open; no more refreshes afterward', async () => {
      hits = 0;
      render = count => ({ status: 200, body: count < 3 ? closedForm : openForm });
      const page = await browser.newPage();
      const messages = [];
      let submits = 0;
      await page.exposeFunction('recordSubmit', () => submits++);
      await page.addInitScript(() => document.addEventListener('click', event => { if (event.target.textContent === 'Submit') window.recordSubmit(); }));
      await waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 5000, onStatus: message => messages.push(message) });
      assert.equal(hits, 3);
      assert.equal(submits, 0);
      assert.ok(messages.some(message => message.includes('Form is open')));
      await new Promise(resolve => setTimeout(resolve, 250));
      assert.equal(hits, 3);
      await page.close();
    });
    await t.test('an already-open form returns on the first check', async () => {
      hits = 0;
      render = () => ({ status: 200, body: openForm });
      const page = await browser.newPage();
      await waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 5000 });
      assert.equal(hits, 1);
      await page.close();
    });
    await t.test('an open form with Fullname instead of Student Name starts immediately', async () => {
      hits = 0;
      render = () => ({ status: 200, body: openForm.replaceAll('Student Name', 'Fullname') });
      const page = await browser.newPage();
      await waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 5000 });
      assert.equal(hits, 1);
      await page.close();
    });
    await t.test('Google closedform redirect is allowed while polling the original viewform link', async () => {
      const page = await browser.newPage();
      const formPath = `/forms/d/e/${testFormId}`;
      let viewVisits = 0;
      let closedVisits = 0;
      // Serve the redirect locally so no stage of the fixture can hit Google.
      const redirectServer = http.createServer((request, response) => {
        const requested = new URL(request.url, 'http://localhost');
        if (requested.pathname === formPath + '/closedform') {
          closedVisits++;
          response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
          response.end(`<html><body>${closedForm}</body></html>`);
        } else if (++viewVisits < 3) {
          response.writeHead(302, { Location: formPath + '/closedform', 'Cache-Control': 'no-store' });
          response.end();
        } else {
          response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
          response.end(`<html><body>${openForm}</body></html>`);
        }
      });
      await new Promise(resolve => redirectServer.listen(0, '127.0.0.1', resolve));
      try {
      const base = `http://127.0.0.1:${redirectServer.address().port}${formPath}`;
      await waitForFormOpen(page, base + '/viewform?usp=header', {
        intervalMs: 100, maxWaitMs: 5000,
        validateResolved: resolved => {
          const current = new URL(resolved);
          const googleEquivalent = 'https://docs.google.com' + current.pathname + current.search;
          validateUrl(googleEquivalent);
          if (!isPracticeFormUrl(googleEquivalent, { allowClosed: true })) throw new Error('Unexpected test form');
        },
      });
      assert.equal(viewVisits, 3);
      assert.equal(closedVisits, 2);
      assert.equal(new URL(page.url()).pathname.endsWith('/viewform'), true);
      } finally {
        await page.close();
        await new Promise(resolve => redirectServer.close(resolve));
      }
    });
    await t.test('sign-in page is not refreshed while the user completes it', async () => {
      hits = 0;
      render = () => ({ status: 200, body: '<h1>Sign in to continue</h1>' });
      const page = await browser.newPage();
      let signInSeen;
      const signal = new Promise(resolve => { signInSeen = resolve; });
      const waiting = waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 5000, onStatus: message => { if (message.includes('attention')) signInSeen(); } });
      await signal;
      await new Promise(resolve => setTimeout(resolve, 250));
      assert.equal(hits, 1);
      await page.setContent(openForm);
      await waiting;
      assert.equal(hits, 1);
      await page.close();
    });
    await t.test('a rendering form is allowed to enable Submit without refresh', async () => {
      hits = 0;
      render = () => ({ status: 200, body: '<h3>Student Name *</h3><button disabled>Submit</button><script>setTimeout(()=>document.querySelector("button").disabled=false,350)</script>' });
      const page = await browser.newPage();
      await waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 5000 });
      assert.equal(hits, 1);
      await page.close();
    });
    await t.test('timeout leaves the closed form unsubmitted', async () => {
      hits = 0;
      render = () => ({ status: 200, body: closedForm });
      const page = await browser.newPage();
      await assert.rejects(waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 450 }), /Wait limit reached/);
      assert.ok(hits >= 1);
      assert.equal(await page.getByRole('button', { name: 'Submit' }).count(), 0);
      await page.close();
    });
    await t.test('missing form stops rather than polling forever', async () => {
      hits = 0;
      render = () => ({ status: 404, body: '<h1>Not found</h1>' });
      const page = await browser.newPage();
      await assert.rejects(waitForFormOpen(page, url, { intervalMs: 100, maxWaitMs: 5000 }), /not found/);
      assert.equal(hits, 1);
      await page.close();
    });
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
