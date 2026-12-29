// Pages (page.js) as a PDF with real text and shapes: the bundled fonts are embedded as subsets, a character a family
// lacks is set in Arimo or in the Noto font for its script (downloaded once, when the person agrees), right-to-left text
// runs the right way, and a print shop's bleed and crop marks can be added. Classic script (browser), after fonts.js.
// window.SlopPagePdf:
//   build(pages, { bleed = 0, marks = false, title, lang, onProgress }) -> Promise<{ bytes, missing }>
//       lang: the document's language; with its other text it says whether Chinese characters are Japanese, Korean …
//       missing: characters no font could set (written as "?")
(function () {
  'use strict';
  if (window.SlopPagePdf) return;
  const SELF = (document.currentScript && document.currentScript.src) || location.href;
  const at = (p) => new URL(p, SELF).href;
  const PT = 72 / 25.4, MARK = 6;
  const loaded = new Map();
  function script(global, path) {
    if (window[global]) return Promise.resolve();
    if (!loaded.has(path)) {
      loaded.set(path, new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = at(path);
        s.onload = () => res();
        s.onerror = () => { loaded.delete(path); s.remove(); rej(new Error('Could not load ' + path)); };
        document.head.append(s);
      }));
    }
    return loaded.get(path);
  }
  // in this order where one needs another: bidi.js takes the script tables as it loads
  const libs = () => Promise.all([script('PDFLib', '../../vendor/pdf-lib/pdf-lib.min.js'), script('fontkit', '../../vendor/fontkit/fontkit.min.js'),
    script('SlopPdfRuns', '../fonts/pdf-runs.js'), script('SlopScripts', '../fonts/scripts.js').then(() => script('SlopBidi', '../fonts/bidi.js')).then(() => script('SlopFontJIT', '../fonts/jit.js'))]);

  /** Every face a document needs: parsed once for its glyph set, embedded once. */
  function faces(doc) {
    const made = new Map();
    async function get(key, load) {
      if (!made.has(key)) {
        made.set(key, (async () => {
          // read for its glyphs at once, put into the document only when a run is set in it
          return (await load()).filter(Boolean).map((data) => {
            const face = { kit: window.fontkit.create(new Uint8Array(data)), pdf: null };
            face.embed = async () => face.pdf || (face.pdf = await window.SlopPdfRuns.embed(doc, data));
            return face;
          });
        })().catch(() => []));
      }
      return made.get(key);
    }
    const family = (id, bold, italic) => get(`${id}|${!!bold}|${!!italic}`, () => window.SlopPageFonts.bytes(id, bold, italic));
    const noto = (pack, bold) => get(`noto:${pack}|${!!bold}`, async () => [await window.SlopFontJIT.bytes(pack, { bold })]);
    return { family, noto };
  }

  const has = (face, cp) => !!face && face.kit.hasGlyphForCodePoint(cp);
  /** Spaces, digits and punctuation: set in the font of the letters around them. */
  const neutral = (ch) => /[\s0-9!-/:-@[-`{-~\u00a0-\u00bf\u2000-\u206f]/.test(ch);

  /** Which face sets each character of one text, and the faces by key. */
  async function choose(op, store, missing) {
    const own = await store.family(op.font, op.bold, op.italic), sans = await store.family('sans', op.bold, op.italic);
    const byKey = new Map([...own.map((f, i) => ['own' + i, f]), ['sans', sans[0]]]);
    const pick = new Map();
    for (const ch of new Set(op.s)) {
      const cp = ch.codePointAt(0), mine = own.findIndex((f) => has(f, cp));
      if (mine >= 0) pick.set(ch, 'own' + mine);
      else if (has(sans[0], cp)) pick.set(ch, 'sans');
      else {
        const pack = window.SlopFontJIT.packFor(cp, store.hint, store.lang);   // judged by the whole document, not one line
        const [face] = pack ? await store.noto(pack, op.bold) : [];
        if (has(face, cp)) { pick.set(ch, pack); byKey.set(pack, face); } else { missing.add(ch); pick.set(ch, null); }
      }
    }
    return { pick, byKey };
  }

  /** A run of a CFF font (the Chinese, Japanese and Korean packs) drawn as its outlines. Their subsets come out broken for
   * some characters (the font library drops subroutines a glyph needs: 成 vanished from 成人の日), so the shapes are taken
   * from the whole font instead. Sharp at any size; not selectable as text. */
  function outline(PL, page, face, text, x, y, size, c) {
    const run = face.kit.layout(text), k = size / face.kit.unitsPerEm;
    let pen = x;
    run.glyphs.forEach((glyph, i) => {
      const at = run.positions[i], d = glyph.path.scale(1, -1).toSVG();
      if (d) page.drawSvgPath(d, { x: pen + at.xOffset * k, y: y + at.yOffset * k, scale: k, color: PL.rgb(...c), borderWidth: 0 });
      pen += at.xAdvance * k;
    });
  }

  async function drawText(PL, page, op, place, store, missing) {
    const { pick, byKey } = await choose(op, store, missing);
    const text = Array.from(op.s, (ch) => (pick.get(ch) === null ? '?' : ch)).join('');
    const others = [...byKey].filter(([k, f]) => f && k !== 'sans' && !k.startsWith('own') && [...pick.values()].includes(k)).map(([, f]) => f);
    // punctuation joins its neighbours' font only when that font has it (the Arabic one has no brackets)
    const fontOf = (cp) => { const ch = String.fromCodePoint(cp); const k = pick.get(ch) || 'own0'; return neutral(ch) && k === 'own0' && others.every((f) => has(f, cp)) ? null : k; };
    const runs = window.SlopBidi.segments(text, { fontOf });
    const size = op.size * PT, c = rgb01(op.fill);
    const set = runs.map((r) => {
      const face = byKey.get(r.font || 'own0') || byKey.get('own0') || byKey.get('sans');
      return { r, face, width: (face.kit.layout(r.text).advanceWidth / face.kit.unitsPerEm) * size };
    });
    const total = set.reduce((n, x) => n + x.width, 0);
    let x = place.x(op.x) - (op.align === 'center' ? total / 2 : op.align === 'right' ? total : 0);
    for (const { r, face, width } of set) {
      if (face.kit['CFF '] && !r.rtl) outline(PL, page, face, r.text, x, place.y(op.y), size, c);
      else window.SlopPdfRuns.drawRun(PL, page, await face.embed(), { text: r.text, x, y: place.y(op.y), size, rtl: r.rtl, shaped: true }, { color: c });
      x += width;
    }
  }

  const rgb01 = (hex) => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); const n = m ? parseInt(m[1], 16) : 0x111111; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  async function greyBytes(url) {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) { const v = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = v; }
    g.putImageData(d, 0, 0);
    return (await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92))).arrayBuffer();
  }
  function pictures(doc) {
    const made = new Map();
    return (op) => {
      const key = op.ref.url + (op.grey ? '|g' : '');
      if (!made.has(key)) {
        made.set(key, (async () => {
          const data = new Uint8Array(op.grey ? await greyBytes(op.ref.url) : await (await fetch(op.ref.url)).arrayBuffer());
          return data[0] === 0x89 && data[1] === 0x50 ? doc.embedPng(data) : doc.embedJpg(data);
        })().catch(() => null));
      }
      return made.get(key);
    };
  }

  function cropMarks(PL, page, box, bleed) {
    const { x, y, w, h } = box, gap = bleed * PT + 1, len = (MARK - 1) * PT;
    const line = (x1, y1, x2, y2) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.3, color: PL.rgb(0, 0, 0) });
    for (const [cx, sx] of [[x, -1], [x + w, 1]]) for (const [cy, sy] of [[y, -1], [y + h, 1]]) {
      line(cx + sx * gap, cy, cx + sx * (gap + len), cy);
      line(cx, cy + sy * gap, cx, cy + sy * (gap + len));
    }
  }

  /** The characters neither a text's own font nor Arimo has: only for these is a Noto font asked for. */
  async function uncovered(pages, store) {
    const rest = new Set();
    for (const op of pages.flatMap((p) => p.ops.filter((o) => o.t === 'text'))) {
      const own = await store.family(op.font, op.bold, op.italic), sans = await store.family('sans', op.bold, op.italic);
      for (const ch of op.s) { const cp = ch.codePointAt(0); if (!own.some((f) => has(f, cp)) && !has(sans[0], cp)) rest.add(ch); }
    }
    return [...rest].join('');
  }

  async function build(pages, opts = {}) {
    await libs();
    const PL = window.PDFLib, bleed = opts.bleed || 0, outer = bleed + (opts.marks ? bleed + MARK : 0);
    const doc = await PL.PDFDocument.create({ updateMetadata: false });
    doc.registerFontkit(window.fontkit);
    if (opts.title) doc.setTitle(opts.title, { showInWindowTitleBar: true });
    const store = faces(doc), picture = pictures(doc), missing = new Set();
    // other scripts: ask for their fonts once, for the whole document
    const rest = await uncovered(pages, store);
    store.hint = rest;
    store.lang = opts.lang;
    if (rest) await window.SlopFontJIT.ready(rest, () => false, { lang: opts.lang }).catch(() => false);
    for (let n = 0; n < pages.length; n++) {
      const p = pages[n];
      const W = (p.w + 2 * outer) * PT, H = (p.h + 2 * outer) * PT;
      const page = doc.addPage([W, H]);
      const trim = { x: outer * PT, y: outer * PT, w: p.w * PT, h: p.h * PT };
      page.setTrimBox(trim.x, trim.y, trim.w, trim.h);
      page.setBleedBox(trim.x - bleed * PT, trim.y - bleed * PT, trim.w + 2 * bleed * PT, trim.h + 2 * bleed * PT);
      const place = { x: (mm) => (mm + outer) * PT, y: (mm) => H - (mm + outer) * PT };
      const color = (hex) => PL.rgb(...rgb01(hex));
      const paint = (op) => Object.assign({}, op.fill ? { color: color(op.fill) } : null, op.stroke ? { borderColor: color(op.stroke), borderLineCap: PL.LineCapStyle.Round } : null,
        op.alpha == null ? null : { opacity: op.alpha, borderOpacity: op.alpha });
      page.pushOperators(PL.pushGraphicsState(), PL.rectangle(trim.x - bleed * PT, trim.y - bleed * PT, trim.w + 2 * bleed * PT, trim.h + 2 * bleed * PT), PL.clip(), PL.endPath());
      for (const op of p.ops) {
        if (op.t === 'clip') page.pushOperators(PL.pushGraphicsState(), PL.rectangle(place.x(op.x), place.y(op.y + op.h), op.w * PT, op.h * PT), PL.clip(), PL.endPath());
        else if (op.t === 'unclip') page.pushOperators(PL.popGraphicsState());
        else if (op.t === 'rect' && !op.r) page.drawRectangle(Object.assign({ x: place.x(op.x), y: place.y(op.y + op.h), width: op.w * PT, height: op.h * PT, borderWidth: op.stroke ? (op.sw || 0.2) * PT : 0 }, paint(op)));
        else if (op.t === 'rect') {
          const r = Math.min(op.r, op.w / 2, op.h / 2);
          const d = `M${r} 0H${op.w - r}Q${op.w} 0 ${op.w} ${r}V${op.h - r}Q${op.w} ${op.h} ${op.w - r} ${op.h}H${r}Q0 ${op.h} 0 ${op.h - r}V${r}Q0 0 ${r} 0Z`;
          page.drawSvgPath(d, Object.assign({ x: place.x(op.x), y: place.y(op.y), scale: PT, borderWidth: op.stroke ? op.sw || 0.2 : 0 }, paint(op)));
        } else if (op.t === 'line') {
          page.drawLine({ start: { x: place.x(op.x1), y: place.y(op.y1) }, end: { x: place.x(op.x2), y: place.y(op.y2) }, thickness: op.sw * PT, color: color(op.stroke), dashArray: op.dash ? op.dash.map((v) => v * PT) : undefined, opacity: op.alpha == null ? undefined : op.alpha });
        } else if (op.t === 'circle') page.drawCircle(Object.assign({ x: place.x(op.cx), y: place.y(op.cy), size: op.r * PT, borderWidth: op.stroke ? (op.sw || 0.2) * PT : 0 }, paint(op)));
        else if (op.t === 'path') page.drawSvgPath(op.d, Object.assign({ x: place.x(0), y: place.y(0), scale: PT, borderWidth: op.stroke ? op.sw || 0.2 : 0 }, paint(op)));
        else if (op.t === 'image' && op.ref && op.ref.url) {
          const im = await picture(op);
          if (im) page.drawImage(im, { x: place.x(op.x), y: place.y(op.y + op.h), width: op.w * PT, height: op.h * PT });
        } else if (op.t === 'text') await drawText(PL, page, op, place, store, missing);
      }
      page.pushOperators(PL.popGraphicsState());
      if (opts.marks) cropMarks(PL, page, trim, bleed);
      if (opts.onProgress) opts.onProgress((n + 1) / pages.length);
      if (n % 3 === 2) await new Promise((r) => setTimeout(r, 0));
    }
    return { bytes: await doc.save(), missing: [...missing] };
  }

  window.SlopPagePdf = { build, neutral };
})();
