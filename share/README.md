# Form Runner — classic flexible-matching edition

This is the npm version with the screenshot's fields and flexible title matching.
It starts immediately if the form is open, otherwise refreshes every second for
up to 60 minutes. After matching and verifying the answers and PDF, it submits once.

Supported labels include Student Name / Full Name / Fullname / Name,
NU Student ID / University ID / Roll Number, CNIC Number / CNIC No., and
common student-mobile, email, and parent/guardian-contact variations.
Student and guardian fields stay separate. Ambiguous/missing matches stop rather
than guessing. The runner selects the undertaking's Yes option directly without
comparing its paragraph wording; review the live undertaking yourself beforehand.
Unknown required questions prevent automatic submission. Multi-page forms need
manual completion. This edition has no EXE menu, browser preloading, clipboard
watcher, half-second background checks, or best-effort partial-fill mode.

## Install and set up on a friend's Windows computer

1. Install Node.js 20 or newer with npm.
2. Extract the whole ZIP to a writable folder. Do not run inside the ZIP.
3. Double-click INSTALL.cmd. It installs Playwright and Chromium; internet and
   sufficient free disk space are needed.
4. Double-click SETUP.cmd. Enter your own details and select your own local PDF
   or Drive PDF link plus its exact filename. Read the undertaking before accepting.
5. Sign in to your own Google account in Chromium. Return to the terminal and
   press Enter to verify/save the session.

Equivalent PowerShell commands inside the extracted folder:

```powershell
npm ci
npm run install-browser
npm run setup
npm run signin
npm run check
```

## Run when the link arrives

Open PowerShell in the extracted folder:

```powershell
npm run form -- "REAL_FORM_LINK"
```

Quote the entire URL. Or double-click RUN.cmd and paste the link when prompted.
Keep the computer awake, online, and browser/terminal open. Google can still
require sign-in or verification. No seat or exact submission time is guaranteed.

Useful commands:

```powershell
npm run setup                    # Change your details or PDF source
npm run drive                    # Change your Drive link and PDF filename
npm run signin                   # Verify/renew the saved Google session
npm run check                    # Validate local setup
npm run preview -- "FORM_LINK"    # Fill/attach without automatic submission
npm run demo                     # Local rehearsal; requires local PDF backup
```

## Files and privacy

The package starts empty: no sender details, documents, Drive link, Google
cookies, response records, or private practice-form exception are included.
Every person must configure their own answers and sign in themselves.

Personal data and sessions are saved locally in `private/`. Do not share a
configured folder. Send friends only the original clean ZIP.

For Drive mode, the same signed-in account must be able to select that exact PDF.
The runner uses My Drive's URL search and verifies file ID/name. Google still
copies/attaches the document. Local PDFs must be valid and under 10 MB.

The runner records an attempt before clicking Submit and never retries submission.
If confirmation is lost, check the browser/receipt before retrying. Do not remove
a confirmed response record to duplicate a real registration. The local demo
is a simulated form, not a live Google Form.
