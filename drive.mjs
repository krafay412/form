export function driveFileId(value) {
  const url = new URL(value);
  const match = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/view)?\/?$/);
  if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com' || url.username || url.password || url.port || !match) {
    throw new Error('Use an HTTPS drive.google.com/file/d/FILE_ID/view link.');
  }
  return match[1];
}

export async function chooseDriveFile(page, profile, { timeout, onProgress }) {
  const id = driveFileId(profile.driveFileUrl);
  const url = `https://drive.google.com/file/d/${id}/view`;
  const deadline = Date.now() + Math.min(timeout, 20_000);
  let picker;
  while (Date.now() < deadline) {
    for (const frame of page.frames()) {
      if (frame.isDetached()) continue;
      if (await frame.getByRole('tab', { name: /^My Drive$/i }).count()) { picker = frame; break; }
    }
    if (picker) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!picker) throw new Error('The Google My Drive picker was not found. No local upload was attempted.');
  await picker.getByRole('tab', { name: /^My Drive$/i }).click();
  onProgress('Looking up the exact PDF link in My Drive...');
  const search = picker.getByRole('combobox', { name: /^Search in Drive or paste URL$/i });
  await search.fill(url);
  await search.press('Enter');
  // Match the immutable Drive ID, never the first filename search result.
  const file = picker.locator(`[data-id="${id}"]`);
  await file.waitFor({ state: 'visible', timeout });
  if (!((await file.innerText()).includes(profile.driveFileName))) throw new Error('The Drive file name differs from the saved name. Update Drive setup before submitting.');
  const selected = () => file.evaluate(node => node.closest('[role="option"]')?.getAttribute('aria-selected') === 'true');
  if (!await selected()) await file.click();
  if (!await selected()) throw new Error('Could not verify selection of the exact Drive PDF.');
  const insert = picker.getByRole('button', { name: /^Insert(?: 1 item)?$/i });
  if (await insert.count() !== 1) throw new Error('Could not identify a single Insert action in the Drive picker.');
  onProgress('Inserting the selected Drive PDF into the form...');
  await insert.click();
}
