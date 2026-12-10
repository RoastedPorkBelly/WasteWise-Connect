# Deployment guide

Everything here is free on a personal Google account. No credit card, no
hosting bill, no server. Budget about 30 minutes for a first run.

For what the project *is*, see **[README.md](README.md)**.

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

---

## 1. Create the Sheet and the script

1. Go to **sheets.new** and name it `WasteWise Connect`.
2. **Extensions → Apps Script**. Delete the sample code.
3. Paste in all of `Code.gs` and save.
4. Function dropdown → **setup** → **Run**.
5. Approve the permissions. The "unverified app" warning is expected for your
   own script: **Advanced → Go to (project name)**.

`setup()` creates the `Reports` tab with its headers and Status dropdown, and
returns a line naming the folder photos will go to.

> **Do not skip step 4.** Everything else will deploy happily and every report
> will still fail, with an unhelpful `Cannot read properties of null` error.
> This is the most common setup mistake.

### Where photos land

`FOLDER_ID` at the top of `Code.gs`. Take the ID from the folder's URL — the
part after `/folders/`:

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

---

## 2. Deploy it as a web app

1. **Deploy → New deployment → Web app**
2. **Execute as:** Me — **Who has access:** **Anyone**
3. **Deploy**, then copy the **Web app URL**

"Anyone" is what lets residents submit without a Google account. It exposes
only the three actions in `doPost`, not your Sheet.

> **Two traps that catch everyone.**
>
> The editor also shows a **`/dev`** URL. That one only works while you are
> signed in as the owner, so residents would get nothing. **Use `/exec`.**
>
> After you edit `Code.gs`, the old code keeps serving until you deploy again:
> **Deploy → Manage deployments → pencil → Version: New version → Deploy.**
> Creating a *new* deployment gives a different URL, which means reprinting
> stickers.

---

## 3. Configure the page

Open `index.html` and edit two marked spots near the bottom of the script:

**Marker 1** — paste your `/exec` URL:

```javascript
WasteWise.ENDPOINT = 'https://script.google.com/macros/s/AKfy.../exec';
```

Until you do, the page shows a red banner and reports cannot be sent.

**Marker 2** — the hotspot list. Edit these to match your actual stickers:

```javascript
var HOTSPOTS = {
  'TP-01': 'Main Bin Area',
  'TP-02': 'Stairwell 6A',
  ...
};
```

---

## 4. Put it online

1. Create a GitHub repo.
2. Upload **`index.html`**, `api.js` and `plate-ocr.js` — all three in the repo
   root, since the page loads the other two by relative path.
3. **Settings → Pages → Branch: main, folder: / (root) → Save**.
4. A minute later it is live at `https://<username>.github.io/<repo>/`.

---

## 5. One QR code per hotspot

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
sticker. Free "dynamic QR" services promise the same and then start charging,
leaving your stickers pointing at a dead link.

---

## 6. Telegram alerts (optional, 5 minutes)

This is what genuinely saves management effort — the report arrives in a chat
they already check instead of a dashboard they must remember to open. Photo
bytes go straight to Telegram, so the Drive files can stay private.

1. Message **@BotFather** → `/newbot` → follow the prompts.
2. Put the token in `TELEGRAM_TOKEN` in `Code.gs`.
3. Create a group with management, add your bot.
4. Send any message in the group, then open
   `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates`
5. Find `"chat":{"id":-100…}` and put it in `TELEGRAM_CHAT_ID`. Group IDs are
   negative — keep the minus sign.
6. Redeploy (see the trap in step 2).

For a Monday summary: **Triggers → Add Trigger → `weeklySummary` →
Time-driven → Week timer**.

---

## The Sheet

Management edits only **Status** and **Assigned to**. Everything else is
written by the script or read-only.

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

Statuses: `New → Received → Assigned → Cleared`, plus `Not found` for when the
spot turns out to be clear already.

> Adding columns later? Add them at the **end**. `addPlate()` writes to column 6
> by position, so inserting a column earlier puts plates in the wrong place.

For charts, connect the Sheet to **Looker Studio** (free): reports per week,
reports per hotspot, median time to clear.

### Photo access

Photos are saved to Drive under whichever account owns the script, and they are
**private to that account**. Share the Sheet with management and they will see
"Open photo" links that give them *"You need access"*.

Either share the Drive folder with them (Viewer is enough), or transfer
ownership of the whole thing — which is what the PDPA section of the README
argues for anyway. Telegram sidesteps it, since the photo arrives in the chat.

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

## Two things not to "fix" in the OCR

Both of these look like obvious improvements and are the opposite. They cost
real debugging time to find.

**Do not add `tessedit_char_whitelist`.** In Tesseract.js 5.1.1 it silently
zeroes every confidence score while still returning correct text — so the
confidence floor rejects every read, however clear the plate. Measured across
clean, blurry, low-contrast and tilted plates it changed no result either way.

**The whole-image pass filters on corrections, not confidence.** On a whole-car
photo the correct plate scores about 41 while noise off the bodywork scores 30
and still parses. What separates them is that the real plate matches a plate
shape exactly and noise needs characters changed. So that pass accepts only
zero-correction matches.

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

## Troubleshooting

| Symptom | Cause |
|---|---|
| Red banner on the page | `WasteWise.ENDPOINT` is empty — step 3 |
| `Cannot read properties of null` | `setup()` never ran — step 1 |
| Reports send but code changes do nothing | Deployed an old version — step 2 |
| Residents get nothing when scanning | Using the `/dev` URL instead of `/exec` |
| Management can't open photo links | Drive folder not shared — see *Photo access* |
| Plate never reads | First read needs a few MB downloaded; try wifi |
| 404 on GitHub Pages | Files not in repo root, or `Index.html` capitalised |
