/**
 * plate-ocr.js
 * Malaysian number-plate recognition with Tesseract.js.
 * WasteWise Connect — Desa Mentari Block 6.
 *
 * Everything here runs on the resident's phone. The photo never leaves the
 * device; only the recognised plate string is sent with the report.
 *
 * Load Tesseract before this file:
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js"></script>
 *   <script src="plate-ocr.js"></script>
 *
 * Minimal use:
 *   const img    = await PlateOCR.fileToImage(fileInput.files[0]);
 *   const result = await PlateOCR.read(img);
 *   // { ok: true, plate: "WXY 1234", confidence: 87, corrections: 1, raw: "WXY1Z34" }
 *
 * Call PlateOCR.dispose() when the user leaves the reporting flow — the
 * worker holds about 30 MB.
 */
var PlateOCR = (function () {
  'use strict';

  /* The guide box drawn on the camera screen sits at 78% width, 3:1, centred
     in a 4:3 frame. These fractions match it with a little padding, so we only
     ever run OCR on the plate instead of the whole street. */
  var DEFAULT_CROP = { x: 0.08, y: 0.30, w: 0.84, h: 0.40 };
  var DEFAULT_MIN_CONFIDENCE = 60;
  var UPSCALE = 2;

  /* The whole-image pass scores much lower than a framed read — a correct
     plate in a whole-car shot comes back around 40 — so it gets its own floor
     and leans on an exact shape match instead. See scanWholeImage(). */
  var WHOLE_IMAGE_MIN_CONFIDENCE = 30;

  /* Malaysian plates run letters-then-digits, so the same misread can be
     resolved by position: "0" is an O in the letter group and a zero in the
     digit group. */
  var AS_LETTER = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B' };
  var AS_DIGIT  = { 'O': '0', 'Q': '0', 'D': '0', 'I': '1', 'L': '1', 'Z': '2',
                    'S': '5', 'G': '6', 'B': '8' };

  var workerPromise = null;

  /* ---------------------------------------------------------------- worker */

  function getWorker(logger) {
    if (!workerPromise) {
      workerPromise = Tesseract.createWorker('eng', 1, logger ? { logger: logger } : undefined)
        .then(function (worker) {
          return worker.setParameters({
            /* PSM 7: treat the crop as one line of text. */
            tessedit_pageseg_mode: '7'

            /* Deliberately NO tessedit_char_whitelist.
               In Tesseract.js 5.1.1, setting a whitelist silently zeroes every
               confidence score — top level, block and word — while still
               returning correct text. With minConfidence at 60 that rejects
               every read, however clear the plate.
               Measured across clean, blurry, low-contrast and tilted test
               plates it changed no result either way, so it was costing the
               only signal that catches a bad read: a misread "BMW 1" as
               "BUW 1" scores 39 and gets rejected, where a good read scores
               around 90. parsePlate() below strips punctuation and fixes
               letter/digit confusion, which is what the whitelist was for. */
          }).then(function () { return worker; });
        })
        .catch(function (err) {
          workerPromise = null;
          throw err;
        });
    }
    return workerPromise;
  }

  function dispose() {
    if (!workerPromise) return Promise.resolve();
    var p = workerPromise;
    workerPromise = null;
    return p.then(function (w) { return w.terminate(); }).catch(function () {});
  }

  /* ---------------------------------------------------------- preprocessing */

  function sourceSize(src) {
    if (src.naturalWidth) return { w: src.naturalWidth, h: src.naturalHeight };
    if (src.videoWidth)   return { w: src.videoWidth,   h: src.videoHeight };
    return { w: src.width, h: src.height };
  }

  /**
   * Crop to the guide box, upscale, convert to greyscale and stretch the
   * contrast so the full 0–255 range is used. Phone photos of plates are
   * usually low-contrast and slightly small for Tesseract; this fixes both.
   */
  function preprocess(source, crop, scale) {
    var size = sourceSize(source);
    var sx = Math.round(size.w * crop.x);
    var sy = Math.round(size.h * crop.y);
    var sw = Math.round(size.w * crop.w);
    var sh = Math.round(size.h * crop.h);

    var canvas = document.createElement('canvas');
    canvas.width  = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));

    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var px = image.data;
    var grey = new Uint8ClampedArray(px.length / 4);
    var min = 255, max = 0;

    for (var i = 0, j = 0; i < px.length; i += 4, j++) {
      var v = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
      grey[j] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }

    var range = Math.max(1, max - min);
    for (var k = 0, m = 0; k < px.length; k += 4, m++) {
      var s = ((grey[m] - min) * 255 / range) | 0;
      px[k] = px[k + 1] = px[k + 2] = s;
    }

    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  /* ---------------------------------------------------------------- parsing */

  /**
   * Plate shapes seen on Malaysian vehicles, matched against the text with all
   * separators stripped. A read matching one of these is taken at face value.
   *
   * The second shape matters: "6D 4923 Q" is a real plate, and treating every
   * plate as letters-then-digits used to "correct" its leading 6 into a G.
   */
  var SHAPES = [
    /^([A-Z]{1,3})(\d{1,4})([A-Z]?)$/,     /* WXY 1234, WD 7788 A */
    /^(\d[A-Z]{1,2})(\d{1,4})([A-Z]?)$/    /* 6D 4923 Q           */
  ];

  function format(prefix, digits, suffix) {
    return prefix + ' ' + digits + (suffix ? ' ' + suffix : '');
  }

  /**
   * Turn raw OCR text into a Malaysian plate.
   *
   * First it checks whether the text already reads as a plate and leaves it
   * alone if so. Only when nothing matches does it assume letters-then-digits
   * and start fixing OCR confusions by position, keeping whichever split needs
   * the fewest corrections.
   */
  function parsePlate(rawText, confidence) {
    var conf = Math.round(confidence || 0);
    var s = String(rawText || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (s.length < 2 || s.length > 8) {
      return { ok: false, confidence: conf, raw: rawText };
    }

    /* 1. Already a plate: do not touch it. Correcting a correct read is worse
          than failing to read at all, because it accuses the wrong vehicle. */
    for (var sh = 0; sh < SHAPES.length; sh++) {
      var hit = SHAPES[sh].exec(s);
      if (hit) {
        return {
          ok: true,
          plate: format(hit[1], hit[2], hit[3]),
          corrections: 0,
          confidence: conf,
          raw: rawText
        };
      }
    }

    /* 2. Not a clean plate: assume letters-then-digits and repair by position. */
    var best = null;

    for (var tail = 0; tail <= 1; tail++) {
      for (var n = 1; n <= 3; n++) {
        var digitCount = s.length - n - tail;
        if (digitCount < 1 || digitCount > 4) continue;

        var fixes = 0;
        var bad = false;
        var letters = '';
        var digits = '';
        var suffix = '';
        var c, idx;

        for (idx = 0; idx < n; idx++) {
          c = s.charAt(idx);
          if (c >= '0' && c <= '9') {
            if (!AS_LETTER[c]) { bad = true; break; }
            c = AS_LETTER[c];
            fixes++;
          }
          letters += c;
        }
        if (bad) continue;

        for (idx = n; idx < n + digitCount; idx++) {
          c = s.charAt(idx);
          if (c >= 'A' && c <= 'Z') {
            if (!AS_DIGIT[c]) { bad = true; break; }
            c = AS_DIGIT[c];
            fixes++;
          }
          digits += c;
        }
        if (bad) continue;

        if (tail) {
          c = s.charAt(s.length - 1);
          if (c >= '0' && c <= '9') {
            if (!AS_LETTER[c]) continue;
            c = AS_LETTER[c];
            fixes++;
          }
          suffix = c;
        }

        if (best === null || fixes < best.fixes) {
          best = { fixes: fixes, plate: format(letters, digits, suffix) };
        }
      }
    }

    if (!best) return { ok: false, confidence: conf, raw: rawText };

    return {
      ok: true,
      plate: best.plate,
      corrections: best.fixes,
      confidence: conf,
      raw: rawText
    };
  }

  /* ------------------------------------------------------------------- read */

  /**
   * @param {HTMLImageElement|HTMLVideoElement|HTMLCanvasElement} source
   * @param {object} [options] crop, scale, minConfidence, logger
   * @returns {Promise<{ok, plate?, confidence, corrections?, raw, canvas}>}
   */
  function read(source, options) {
    var opts = options || {};
    var crop = opts.crop || DEFAULT_CROP;
    var floor = opts.minConfidence == null ? DEFAULT_MIN_CONFIDENCE : opts.minConfidence;
    var canvas;

    try {
      canvas = preprocess(source, crop, opts.scale || UPSCALE);
    } catch (err) {
      return Promise.reject(err);
    }

    return getWorker(opts.logger).then(function (worker) {

      /* Pass 1 — the guide box, read as one line of text. This is the good
         case: the resident framed the plate the way the screen asked. */
      return recognizeWith(worker, canvas, 7).then(function (out) {
        var parsed = parsePlate(out.data.text, out.data.confidence);

        if (parsed.ok && parsed.confidence >= floor) {
          parsed.canvas = canvas;
          parsed.pass = 'framed';
          return parsed;
        }

        /* Pass 2 — the whole photo, every line. A gallery photo of a whole car
           has the plate somewhere in the frame rather than filling it, and a
           single-line read of that returns nothing at all. Costs about another
           second, and only runs when pass 1 found nothing usable. */
        return scanWholeImage(worker, source).then(function (found) {
          if (found) {
            found.canvas = canvas;
            found.pass = 'whole-image';
            return found;
          }

          /* Below the floor we return ok:false rather than a guess. A wrong
             plate on a dumping report is worse than no plate — the photo still
             reaches management, who can read it themselves. */
          return {
            ok: false,
            confidence: parsed.confidence,
            raw: parsed.raw,
            canvas: canvas,
            reason: parsed.ok ? 'low-confidence' : 'no-plate-pattern'
          };
        });
      });
    });
  }

  function recognizeWith(worker, canvas, psm) {
    return worker
      .setParameters({ tessedit_pageseg_mode: String(psm) })
      .then(function () { return worker.recognize(canvas); });
  }

  /**
   * PSM 6 reads the image as a block of text; check every line it finds.
   *
   * Confidence is useless as the filter here. On a whole-car photo the correct
   * plate line scores about 41 while noise off the bodywork ("bt 2 Ii os p")
   * scores 30 and still parses once the repair step has had a go at it.
   *
   * What does separate them is corrections: the real plate matches a plate
   * shape exactly, and every noise line needs characters changed to get there.
   * So this pass accepts ONLY exact shape matches, and keeps the confidence
   * floor low because a correct read genuinely scores low here.
   */
  function scanWholeImage(worker, source) {
    var full;
    try {
      full = preprocess(source, { x: 0, y: 0, w: 1, h: 1 }, 2);
    } catch (err) {
      return Promise.resolve(null);
    }

    return recognizeWith(worker, full, 6).then(function (out) {
      var lines = (out.data && out.data.lines) || [];
      var best = null;

      for (var i = 0; i < lines.length; i++) {
        var p = parsePlate(lines[i].text, lines[i].confidence);
        if (!p.ok) continue;
        if (p.corrections !== 0) continue;
        if (p.confidence < WHOLE_IMAGE_MIN_CONFIDENCE) continue;
        if (!best || p.confidence > best.confidence) best = p;
      }
      return best;
    });
  }

  /* ---------------------------------------------------------------- helpers */

  /** Turn a file from <input type="file" capture="environment"> into an <img>. */
  function fileToImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read that photo.')); };
      img.src = url;
    });
  }

  /** Preload the worker while the resident is still aiming the camera. */
  function warmUp() {
    return getWorker().then(function () { return true; }).catch(function () { return false; });
  }

  return {
    read: read,
    parsePlate: parsePlate,
    preprocess: preprocess,
    fileToImage: fileToImage,
    warmUp: warmUp,
    dispose: dispose,
    DEFAULT_CROP: DEFAULT_CROP
  };
})();


/* =======================================================================
   WIRING IT INTO THE REPORT PAGE

   <input type="file" accept="image/*" capture="environment" id="plateInput" hidden>
   <button id="shootPlate">Tap here</button>

   document.getElementById('shootPlate').addEventListener('click', function () {
     PlateOCR.warmUp();                       // starts the ~2 MB download early
     document.getElementById('plateInput').click();
   });

   document.getElementById('plateInput').addEventListener('change', async function (e) {
     const file = e.target.files[0];
     if (!file) return;

     showReadingState();

     try {
       const img = await PlateOCR.fileToImage(file);
       const r   = await PlateOCR.read(img, {
         logger: m => console.log(m.status, m.progress)
       });

       if (r.ok) {
         showPlate(r.plate, r.confidence);    // never as confirmed — see below
       } else {
         showUnreadable();                    // photo still goes with the report
       }
     } catch (err) {
       showUnreadable();                      // offline, or Tesseract failed to load
     }
   });

   Two rules worth keeping when you write the submit handler:

   1. Send the photo with the report whether or not OCR succeeded. The photo is
      the evidence; the plate string is only an index that lets management group
      repeat offenders.

   2. Never display the plate to the resident as confirmed, and never show
      another resident's plate at all. Label it "read from photo, not verified"
      and keep it visible to management only. Under the PDPA 2010 the plate is
      personal data once it is tied to a person, so management — not your group —
      must be the party holding it, with a stated retention period.
   ======================================================================= */
