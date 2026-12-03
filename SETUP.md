# Setup for new users

These instructions are for the npm program in this repository on Windows.
Each person must enter their own answers, use their own PDF, and sign in to
their own Google account. No personal setup is included in the repository.

## 1. Requirements and download

Install Node.js **20 or newer**, including npm. Install Git if using `git clone`,
or use GitHub's **Code → Download ZIP** and extract it into a writable folder.
The browser download requires internet and sufficient free space on that drive.

With Git, open PowerShell and run:

```powershell
git clone https://github.com/krafay412/form.git
cd form
```

If you downloaded a ZIP, open PowerShell in the extracted folder that contains
`package.json`. Do not run the program from inside the ZIP.

## 2. Install dependencies and Chromium

```powershell
npm ci
npm run install-browser
```

Chromium and download staging files stay under this project's `private` folder.
You do not need to connect your everyday Chrome profile to the runner.

## 3. Enter your own details and choose a PDF

```powershell
npm run setup
```

Enter your student name, NU ID, CNIC in `12345-1234567-1` format, personal mobile,
email, and parent/guardian contact number. Then select `local` or `drive`.

- **Local:** enter a full PDF path on your computer. Quoted paths with spaces work.
  The file must have a valid PDF header and be at most 10,000,000 bytes.
- **Drive:** enter your own `https://drive.google.com/file/d/FILE_ID/view` link
  and the exact PDF filename, including `.pdf`. Use the account that can select
  this file in My Drive. The runner verifies the ID and name before inserting it.

Prepare one combined PDF containing the signed consent and required CNIC
documents. Check the real form's requirements; the screenshot's limit is 10 MB.
The runner does not verify the document's contents or signatures.

Read the undertaking displayed in setup. Type `YES` only if you accept selecting
Yes in the live undertaking. The runner selects Yes directly, without comparing
the live paragraph against the displayed example. Review the actual terms.

Saved answers stay in `private/profile.json` as plain text. They are not printed
by readiness checks, and the private folder is ignored by Git.

## 4. Sign in and check readiness

```powershell
npm run signin
```

Sign in in the Chromium window. Complete any verification yourself, return to
PowerShell, and press Enter when prompted to verify/save and close the browser.

```powershell
npm run check
```

Sessions normally persist in the dedicated profile, but Google can expire them
or require verification again. Check sign-in shortly before registration. Close
the sign-in browser before starting another runner instance.

## 5. Run the actual form

```powershell
npm run form -- "REAL_FORM_LINK"
```

Replace `REAL_FORM_LINK` with the whole responder link. Keep the quotes,
especially when it contains `?` or `&`.

If already open, the runner fills immediately. If closed, it refreshes the
original responder URL with one-second pauses between checks for up to one hour.
Google's `/closedform` redirect is supported. Polling ends before filling begins.
The program then fills recognized fields, selects undertaking Yes, attaches the
PDF, verifies the form, and attempts Submit once.

Keep the computer awake, online, and the terminal/browser open. Access checks,
verification, and changed questions may require manual attention. No seat or
exact completion time is guaranteed.

To fill and attach but submit yourself:

```powershell
npm run preview -- "REAL_FORM_LINK"
```

Preview still performs a real file attachment and may create a Google Forms
draft. Do not rerun after manually submitting without checking the result.

## Change settings or practice

```powershell
npm run setup                    # Update details / source, Enter keeps saved values
npm run drive                    # Update Drive PDF link and filename only
npm run demo                     # Local demo; configure a local backup PDF first
npm test                         # Automated local tests, not Google submissions
```

The built-in `test-form` command targets the maintainer's practice form and can
submit a real test response. Use the local demo for practice without contacting it.

## Common problems

- **node/npm not recognized:** install Node with npm, then reopen PowerShell.
- **npm.ps1 is blocked by PowerShell:** use `npm.cmd` in place of `npm`, for
  example `npm.cmd run form -- "REAL_FORM_LINK"`. No system policy change is needed.
- **Missing browser:** rerun `npm run install-browser`.
- **Browser profile in use:** finish and close the previous runner browser first.
- **Drive file not found/name changed:** run `npm run drive`; verify account access
  and the exact filename. The runner never silently chooses a different document.
- **PDF already attached to a draft:** verify/remove the existing attachment in
  the form before rerunning. Test mode can replace the maintainer test attachment.
- **Unknown or ambiguous field / extra required question:** the runner stops
  without guessing or automatically submitting. Finish manually in the open
  browser, or update the label mappings before a fresh attempt.
- **Timeout after Submit:** the response may already have arrived. Check Google
  and any receipt before retrying. An attempt record blocks another automatic
  attempt for a real form. Remove it only after establishing that no submission
  occurred; never remove a confirmed record to duplicate a registration.

## Privacy

Do not commit or share `private/`, PDFs, browser profiles, response records, or
Google cookies. Everyone should clone a clean copy and configure it separately.
Share source or a clean export, not your configured project directory.
