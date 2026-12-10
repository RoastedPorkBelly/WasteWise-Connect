# WasteWise Connect

**A QR-code waste reporting system for Desa Mentari Block 6, Petaling Jaya.**

Residents scan a sticker at a rubbish hotspot, photograph the problem, and tap
one button. The report reaches building management with the photo, the location
and a timestamp — and the resident can see when it gets cleared.

Built for a community where many people are not confident with apps. The whole
report takes **three taps and no typing at all**.

🔗 **[Try it](https://roastedporkbelly.github.io/WasteWise-Connect/?h=TP-01)** ·
📋 **[Deployment guide](SETUP.md)**

---

## The app

| | | |
|:--:|:--:|:--:|
| <img src="docs/screenshots/01-home.png" width="230"> | <img src="docs/screenshots/02-photo.png" width="230"> | <img src="docs/screenshots/03-problem.png" width="230"> |
| **1.** The QR code opens here, location already known | **2.** Take a photo, or pick one from the gallery | **3.** One of three problems — no typing |
| <img src="docs/screenshots/04-sent.png" width="230"> | <img src="docs/screenshots/05-plate.png" width="230"> | <img src="docs/screenshots/06-status.png" width="230"> |
| **4.** Sent. The vehicle step is optional | **5.** The plate is read on the phone itself | **6.** Come back any time to see progress |

---

## The problem it addresses

Block 6 of Desa Mentari is low-cost high-rise housing. Rubbish is collected
daily, but the bins are sized for residents only — and non-residents drive in
to dump their waste there. The bins overflow, rubbish accumulates around the
disposal area, and some residents throw bags from windows and stairwells.

The result is pests, odour, blocked drains and a genuine health risk to the
people living nearest the bins. Research on illegal dumping in Selangor points
to weak monitoring and enforcement as a major contributing factor.

Residents had no practical way to report any of it, and management had no
record to act on.

---

## How the loop works

1. **Scan** — the sticker opens the page with its hotspot already filled in, so
   the resident never names a place.
2. **Report** — photo, one of three problems, Send.
3. **Triage** — the report arrives as a row in a Google Sheet and, optionally,
   in a Telegram group management already uses.
4. **Close** — management sets a status; the resident sees how far it has got.

Step 4 is the one that matters. Without visible progress, reporting feels like
shouting into a void and nobody does it twice.

---

## Designed for low digital literacy

Every one of these was a deliberate constraint, not an oversight.

**No typing, anywhere.** Every input is a tap or a photo. A text field is where
people who aren't confident with phones give up.

**No account, no login.** Scanning opens the report immediately. Report numbers
are kept in the phone's own storage so "Check your report" works without one.

**Location comes from the QR code** — not from the resident, and not from GPS,
which is unreliable indoors and needs a permission prompt.

**Three taps, start to finish.** Report Rubbish → camera → problem → Send.

**The optional step comes last.** The vehicle plate is offered *after* the
report is already filed, so an optional extra can never cost someone their
report.

**Photos are compressed on the phone** — about 250 KB, down from 3–5 MB. On
mobile data an uncompressed upload is a 30-second wait and an abandoned report.

---

## Features

### For residents

- Report in three taps with no typing and no account
- Camera **or** gallery — photograph it now, or send one from earlier
- Collection times and disposal guidance at the same QR code
- Live status of your own report: *Sent → Management received it → Cleared*
- Optional vehicle plate capture when you see someone dumping

### For management

No app to install. They work from a Google Sheet and only ever edit two
columns — a **Status** dropdown and **Assigned to**. The resident's status
screen reads both straight back.

- Every report as a row: photo, hotspot, problem, timestamp
- Optional Telegram alerts, with the photo attached, in a group they already use
- Weekly summary of reports and clearances
- **Photo provenance**: whether a photo came from the camera just now or from
  the gallery, plus its original EXIF timestamp — so a week-old photo can be
  told from a fresh one

### Number plate recognition

Non-residents driving in to dump is the root cause, so the app can read a
vehicle's plate using **Tesseract.js, entirely on the resident's phone**. Only
the plate text is sent; the photo never leaves the device.

The value isn't one incident — it's that **the same plate across several
reports** becomes evidence the council can act on.

| Reads reliably | Does not read |
|---|---|
| Clean, blurry and low-contrast plates | **Plates tilted more than a few degrees** |
| Unframed whole-car photos (second pass) | Very short plates (`BMW 1`) |
| Digit-leading plates (`6D 4923 Q`) | |
| Letter suffixes (`WD 7788 A`) | |

**Nothing wrong is ever accepted.** Below the confidence floor, or where the
text doesn't match a plate shape, it returns nothing and says so — the photo
still goes to management, who can read it themselves. A wrong plate on a
dumping report is worse than no plate at all.

---

## Built with

| Layer | Technology | Cost |
|---|---|---|
| Resident app | Vanilla HTML/CSS/JS, no framework | — |
| Hosting | GitHub Pages | Free |
| OCR | Tesseract.js (on-device) | Free |
| Backend | Google Apps Script | Free |
| Database & dashboard | Google Sheets | Free |
| Photo storage | Google Drive | Free |
| Alerts | Telegram Bot API | Free |

**The entire software stack costs nothing to run**, with no server to maintain
after handover. The only real expense is printing and laminating the stickers.

---

## Privacy and data protection

The vehicle plate feature is the part with a legal dimension. Under Malaysia's
**PDPA 2010**, a number plate becomes personal data once it is tied to a person.

- The Sheet and the Drive folder are owned by **Block 6 management**, not by the
  student team
- A retention period is agreed in writing before deployment
- Plates are visible to management only — never shown back to residents
- Management acts on the **photo**; the plate string only groups repeat reports
- Report photos are processed on the device and sent only to the community's own
  Google account

---

## Deploying it

See **[SETUP.md](SETUP.md)** for the full walkthrough: creating the Sheet and
Apps Script backend, deploying the page, generating the QR codes, and the
configuration reference.

---

## Project context

Built for **Community Service for Planetary Health (MPU)** at Sunway
University, in partnership with the Desa Mentari community development team.

**Targets:** 5 QR hotspots installed, 50 residents reached, and a 20% reduction
in rubbish accumulation around the Block 6 disposal area, measured by
before/after photographs scored 1 (clean) to 5 (overflowing).

**Aligned with** UN Sustainable Development Goals **11** (Sustainable Cities and
Communities) and **12** (Responsible Consumption and Production).
