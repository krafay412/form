# Google Form Runner

Playwright automation for the DECS tour registration form: fill saved answers,
select undertaking **Yes**, attach a local or Google Drive PDF, and submit once.
If the form is closed, it checks the original responder link until it opens.

This repository contains the current npm program, with flexible field matching
and one-second pauses between page checks. It is not the standalone EXE edition.

## New users

Follow **[SETUP.md](SETUP.md)** for installation, personal details, PDF selection,
Google sign-in, and troubleshooting. Everyone uses their own local setup/account.

```powershell
git clone https://github.com/krafay412/form.git
cd form
npm ci
npm run install-browser
npm run setup
npm run signin
npm run check
```

## Run

```powershell
npm run form -- "REAL_FORM_LINK"
```

Use a Google Forms responder link and quote the entire URL. The browser starts
after the link is supplied. If closed, it refreshes with a one-second pause
between completed checks for up to 60 minutes, then fills and attaches the PDF.
Network and page-loading time add to that interval. If already open, it starts
immediately. Keep the computer awake, connected, and the browser/terminal open.

Before Submit, the runner verifies the saved answers, undertaking selection,
PDF attachment, validation state, and known required questions. Submission is
attempted once; a local record prevents automatically resubmitting a real form.
Google can still require sign-in/verification. A confirmed response does not
guarantee a seat.

## Flexible matching

| Saved answer | Accepted examples |
| --- | --- |
| Student name | Student Name, Full Name, Fullname, Name |
| NU ID | NU Student ID, University ID, Student ID, Roll Number |
| CNIC | CNIC Number, CNIC No., CNIC |
| Student mobile | Mobile, Phone Number, Personal Contact Number |
| Email | Email Address, Email, E-mail |
| Guardian mobile | Parent/Guardian Contact, Guardian Phone, Father Mobile |

Matching uses bounded words and aliases rather than field order. Student and
guardian fields stay separate. Duplicate/missing matches stop instead of guessing;
unknown required questions and multi-page forms prevent automatic submission.
This version does not perform best-effort partial filling.

The runner selects the **Yes** radio option within the undertaking/declaration
question. It does not compare the paragraph wording, so review the live terms
yourself. Other Yes answers elsewhere on the form are not selected.

## Commands

```powershell
npm run setup                    # Change details / local or Drive PDF source
npm run drive                    # Change the Drive link and exact PDF filename
npm run signin                   # Sign in or verify the saved Google session
npm run check                    # Validate settings and installed Chromium
npm run preview -- "FORM_LINK"    # Fill and attach without automatic submission
npm run demo                     # Local simulated form; needs local PDF backup
npm run test-form                # Maintainer's practice form; allows repeat runs
npm test                         # Local automated tests; no real form submission
npm run export                   # Generate a clean sharing ZIP on Windows
```

The practice-form repeat exception is limited to the exact maintainer test form
identified in source. It does not apply to real registration links.

## Local data

`private/profile.json` stores personal answers and PDF settings as plain text.
`private/browser-profile/` stores the dedicated Chromium session. PDFs, private
data, browser binaries, dependencies, logs, and generated exports are ignored by
Git. Never upload your configured `private` folder or share browser sessions.

The Google Drive mode selects the exact file ID/name through the normal picker;
it does not change sharing or upload local PDF bytes. Google still copies or
attaches the selected document. The local demo simulates uploads and is not a
benchmark of Google's Drive picker.
