# WasteWise Connect

A QR-code waste reporting system for **Desa Mentari Block 6**, Petaling Jaya.

A resident scans a sticker at a rubbish hotspot, photographs the problem, and
taps one of three buttons. The report reaches building management with the
photo, the hotspot and a timestamp. Management clears it and the resident can
see that it happened.

Everything runs free on a personal Google account. No credit card, no hosting
bill, no server. The only real cost is printing the stickers.

---

## How the loop works

1. **Scan.** The QR sticker opens the page with its hotspot already filled in,
   so the resident never names a place.
2. **Report.** Photo, then one of three problems, then Send. Three taps, no
   typing, no account.
3. **Triage.** The report lands as a row in a Google Sheet and, optionally, in
   a Telegram group management already uses. They set a status and assign it.
4. **Close.** The resident reopens the page and sees how far it has got.

Step 4 is what makes people report a second time. Without it, reporting feels
like shouting into a void.

---

## The pieces

| File | Runs where | Job |
|---|---|---|
| `index.html` | GitHub Pages | The page residents get from the QR code |
| `api.js` | Resident's phone | Compresses the photo, reads its EXIF date, posts the report |
| `plate-ocr.js` | Resident's phone | Optional number-plate reading |
| `Code.gs` | Google Apps Script | Saves reports, serves status, alerts management |
| Google Sheet | Google | The database **and** the management dashboard |
| Drive folder | Google | Photo storage |
| `wastewise-connect.html` | Anywhere | Demo for presenting — simulated, needs no backend |

`index.html` is the one you deploy. `wastewise-connect.html` fakes the camera
and the plate read so it runs on a laptop with no internet and talks to
nothing — use it when demonstrating, so a dropped connection can't spoil it.

**Management never installs an app.** They get a Sheet and a chat group, both
of which they already know how to use.

---

## Design decisions worth knowing

These shaped the code, so changing them has knock-on effects.

**No typing anywhere.** Every input is a tap or a photo. The target users are
not confident with apps, and a text field is where people give up.

**No account, no login.** Scanning opens the report immediately. Report numbers
are remembered in the phone's own storage so "Check your report" works without
one.

**Location comes from the QR code**, never from the resident and never from GPS
(which is unreliable indoors and needs a permission prompt).

**The plate step comes after the report is sent**, not before. A report is
never held hostage to an optional extra.

**Photos are compressed on the phone** before upload — 1600px, JPEG quality
0.75, roughly 250 KB. On mobile data an uncompressed photo is a 30-second wait
and a resident who gives up.

---

## Setup

### 1. Create the Sheet and the script

1. Go to **sheets.new** and name it `WasteWise Connect`.
2. **Extensions → Apps Script**. Delete the sample code.
3. Paste in all of `Code.gs` and save.
4. Function dropdown → **setup** → **Run**.
5. Approve the permissions. The "unverified app" warning is expected for your
   own script: **Advanced → Go to (project name)**.

`setup()` creates the `Reports` tab with its headers and Status dropdown, and
returns a line naming the folder photos will go to. If you skip this step
everything else still deploys but every report fails — that is the single most
common setup mistake.

**Where photos land** is `FOLDER_ID` at the top of `Code.gs`. Take the ID from
the folder's URL — the part after `/folders/`:

```
https://drive.google.com/drive/folders/1UT06ApF7tHnezVxyLiId8kxltNp9zm7P
                                       ^------------ this ------------^
```

Leave it empty and `setup()` creates a folder called `WasteWise Photos`
instead. Change it later and re-run `setup()` to move where new photos go;
photos already saved stay put.

> `Run` failing with "FOLDER_ID could not be opened" means the ID is wrong, or
> that folder belongs to a different Google account than the one running the
> script.

### 2. Deploy it as a web app

1. **Deploy → New deployment → Web app**
2. **Execute as:** Me — **Who has access:** **Anyone**
3. **Deploy**, then copy the **Web app URL** (it ends in `/exec`)

"Anyone" is what lets residents submit without a Google account. It exposes
only the three actions in `doPost`, not your Sheet.

> **Two traps.** The editor also shows a `/dev` URL — that one only works while
> you are signed in as the owner, so residents would get nothing. Use `/exec`.
>
> And after you edit `Code.gs`, the old code keeps serving until you deploy
> again: **Deploy → Manage deployments → pencil → Version: New version →
> Deploy**. Creating a *new* deployment gives a different URL, which means
> reprinting stickers.

### 3. Configure the page

Open `index.html` and edit two marked spots near the bottom:

- **Marker 1** — paste your `/exec` URL into `WasteWise.ENDPOINT`. Until you
  do, the page shows a red banner and reports cannot be sent.
- **Marker 2** — the hotspot list. Edit the five names to match your stickers.

### 4. Put it online

1. Create a GitHub repo.
2. Upload **`index.html`**, `api.js` and `plate-ocr.js` — all three in the repo
   root, since the page loads the other two by relative path.
3. **Settings → Pages → Branch: main, folder: / (root) → Save**.
4. A minute later it is live at `https://<username>.github.io/<repo>/`.

### 5. One QR code per hotspot

Each sticker carries its hotspot in the URL:

```
https://<username>.github.io/<repo>/?h=TP-01   Main Bin Area
https://<username>.github.io/<repo>/?h=TP-02   Stairwell 6A
https://<username>.github.io/<repo>/?h=TP-03   Back Lane
https://<username>.github.io/<repo>/?h=TP-04   Carpark Edge
https://<username>.github.io/<repo>/?h=TP-05   Level 3 Corridor
```

Generate the QR codes from those URLs with any free generator.

**Point them at a URL you control.** Because the destination is your own Pages
address, you can change the page or move the backend later without reprinting a
sticker. Free "dynamic QR" services promise the same thing and then start
charging, leaving your stickers pointing at a dead link.

### 6. Telegram alerts (optional, 5 minutes)

This is the part that genuinely saves management effort — the report arrives in
a chat they already check instead of a dashboard they must remember to open.
Photo bytes go straight to Telegram, so the Drive files can stay private.

1. Message **@BotFather** → `/newbot` → follow the prompts.
2. Put the token in `TELEGRAM_TOKEN` in `Code.gs`.
3. Create a group with management, add your bot.
4. Send any message in the group, then open
   `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates`
5. Find `"chat":{"id":-100…}` and put it in `TELEGRAM_CHAT_ID`. Group IDs are
   negative — keep the minus sign.
6. Redeploy.

For a Monday summary: **Triggers → Add Trigger → `weeklySummary` →
Time-driven → Week timer**.

---

## How management uses it

They work out of the Sheet and only ever **edit two columns**:

- **Status** — a dropdown: `New → Received → Assigned → Cleared`, plus
  `Not found` for when they check and the spot is already clear
- **Assigned to** — who is handling it

The resident's status screen reads both straight back. There is no separate
dashboard, deliberately: one fewer thing to learn, and one fewer thing to
maintain after the project ends.

### The full sheet

| Col | Header | Written by |
|---|---|---|
| A | Report no. | script |
| B | Sent at | script |
| C | Hotspot | script |
| D | Problem | script |
| E | Photo | script (link) |
| F | Vehicle plate | script |
| G | **Status** | **management** |
| H | **Assigned to** | **management** |
| I | Cleared at | management |
| J | Notes | management |
| K | Photo taken | script |
| L | Photo from | script |

**Photo from** and **Photo taken** are there to judge how fresh a photo is.
`Camera` means taken in the app just now. `Gallery` means chosen from the phone's
photo roll, so it could be from any time or place — and **Photo taken** carries
the photo's own EXIF timestamp when it has one. A gallery photo with no
timestamp deserves more scepticism than one dated this morning.

> Adding columns later? Add them at the **end**. `addPlate()` writes to column 6
> by position, so inserting a column earlier puts plates in the wrong place.

For charts, connect the Sheet to **Looker Studio** (free): reports per week,
reports per hotspot, median time to clear.

---

## Number plate reading

Optional, offered on the "Report sent" screen. The resident photographs the
vehicle, the plate is read **on their phone** by Tesseract.js, and only the
plate text is sent — the photo never leaves the device.

The point is not one incident. It is that **the same plate appearing across
several reports** is evidence the council can act on.

### How it reads

Two passes, the second only if the first finds nothing:

1. **Framed** — crops to the on-screen guide box and reads it as a single line.
   This is the good case, around 90% confidence.
2. **Whole image** — reads the entire photo as a block and checks every line
   found. This is what makes an unframed gallery photo work. Costs about an
   extra second.

Before either pass the image is cropped, upscaled 2×, converted to greyscale
and contrast-stretched.

Afterwards, `parsePlate()` checks the text against known Malaysian plate shapes
— `WXY 1234` and the digit-leading `6D 4923 Q`. **A read matching a shape is
left alone.** Only when nothing matches does it repair characters by position,
exploiting the fact that plates run letters-then-digits: a `0` is an `O` in the
letter group and a zero in the digit group.

### What it will and won't read

| | |
|---|---|
| ✅ Clean, blurry, low-contrast, framed plates | ~90% confidence |
| ✅ Unframed whole-car photos | ~40%, via the second pass |
| ✅ Digit-leading plates (`6D 4923 Q`) | correct |
| ✅ Letter suffixes (`WD 7788 A`) | correct |
| ❌ **Plates tilted more than a few degrees** | fails outright |
| ❌ Very short plates (`BMW 1`) | misread, then rejected |

**Nothing wrong is ever accepted.** Below 60% confidence, or where the text
doesn't match a plate shape, it returns nothing and says the plate wasn't clear
— the photo still goes to management, who can read it themselves. A wrong plate
on a dumping report is worse than no plate.

**Tilt is the known weakness.** People photographing a car from the pavement
tilt the phone. If real-world use disappoints, deskewing before OCR is where to
look first.

### Two things not to change

**Do not add `tessedit_char_whitelist`.** It looks like an obvious accuracy win
and it is the opposite. In Tesseract.js 5.1.1 it silently zeroes every
confidence score while still returning correct text — so the confidence floor
rejects every read, however clear. Measured across clean, blurry, low-contrast
and tilted plates it changed no result either way.

**The whole-image pass filters on corrections, not confidence.** On a whole-car
photo the correct plate scores about 41 while noise off the bodywork scores 30
and still parses. What separates them is that the real plate matches a shape
exactly and noise needs characters changed. So that pass accepts only
zero-correction matches.

---

## Configuration reference

**`Code.gs`**

| Setting | Default | What it does |
|---|---|---|
| `FOLDER_ID` | *(your folder)* | Where photos go. Empty = create one by name |
| `SHEET_NAME` | `Reports` | Tab name |
| `START_NUMBER` | `147` | First report is this + 1 |
| `TELEGRAM_TOKEN` | *(empty)* | Empty disables alerts |
| `TELEGRAM_CHAT_ID` | *(empty)* | Negative for groups |

**`api.js`**

| Setting | Default | What it does |
|---|---|---|
| `MAX_EDGE` | `1600` | Longest photo edge after compression |
| `QUALITY` | `0.75` | JPEG quality |
| `TIMEOUT_MS` | `45000` | Give up on a slow upload |

**`plate-ocr.js`**

| Setting | Default | What it does |
|---|---|---|
| `DEFAULT_MIN_CONFIDENCE` | `60` | Framed-pass floor |
| `WHOLE_IMAGE_MIN_CONFIDENCE` | `30` | Second-pass floor (lower by design) |
| `DEFAULT_CROP` | centre 84%×40% | Must match the on-screen guide box |
| `UPSCALE` | `2` | Higher is not better — 4× made reads worse |

---

## Testing before you go to site

1. **Open the `/exec` URL in a browser.** You should see
   `{"ok":true,"service":"WasteWise Connect",…}`. If not, step 2 is wrong.
2. **Send a real report from your phone** at `?h=TP-01`. A row should appear
   within seconds with a working photo link.
3. **Change the Status in the Sheet** and confirm the resident status screen
   picks it up.
4. **Try the gallery button** as well as the camera.
5. **Turn on airplane mode and send.** You should get "No connection", with
   your photo still on screen — not a blank page or a browser error.
6. **Try a plate photo on wifi first.** The first read downloads a few MB of
   Tesseract data and can take 20–30 seconds; after that it is cached.

Do steps 2 and 5 **on mobile data, not campus wifi**. The upload path is what
most often disappoints on site.

---

## Quotas

Free personal account, per day: **20,000** URL Fetch calls, **90 minutes**
script runtime, **15 GB** Drive storage shared across the account.

At 50 residents and roughly one report per hotspot per week you use well under
1% of any of these. At ~250 KB a photo, 15 GB holds roughly 60,000 reports.

---

## Before you collect a single plate

The plate feature is the one part with a legal dimension. Under the **PDPA
2010** a plate becomes personal data once it is tied to a person.

- The Sheet and the Drive folder must be owned by **Block 6 management**, not
  by the student group
- Agree a retention period in writing before deploying — 90 days is defensible
- Plates are visible to management only, never shown back to residents
- Management acts on the **photo**; the plate string only groups repeat reports

Settle this with the community leaders in the same conversation where you ask
permission to install the stickers. It is much harder to raise after you have
started collecting.

### A note on photo access

Photos are saved to Drive under whichever Google account owns the script, and
they are **private to that account**. Share the Sheet with management and they
will see "Open photo" links that give them *"You need access"*.

Either share the Drive folder with them (Viewer is enough), or transfer
ownership of the whole thing — which is what the PDPA point above argues for
anyway. Telegram sidesteps it entirely, since the photo itself arrives in the
chat.
