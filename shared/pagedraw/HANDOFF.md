# shared/pagedraw: a printed page, drawn three ways

An app lays a page out once as shapes, text and pictures in millimetres (`page.js`, `SlopPage.create`). The same list is
shown as SVG and painted to a canvas (`screen.js`) and written to a vector PDF (`pdf.js`, with bleed and crop marks), so
preview, PNG and PDF agree. Negative coordinates reach into the bleed. `style.alpha` and `page.clip()` work in all three.

- `fonts.js`: the bundled families. The same files measure, draw and embed. Title families are WOFF2 and are unpacked with
  `vendor/woff2` (fontcreator's worker) for PDFs. A character no bundled font has asks for its Noto font (SlopFontJIT).
- `paper.js`: paper sizes.
- `art/`: vector artwork, seeded per month: `SlopArt.draw(page, style, box, { month, seed, place })`. Load `shapes.js`,
  `flora.js`, `garden.js`, `scenery.js`, `art.js`. No image files and nobody else's artwork.

Runs set in a CFF font (the Noto CJK packs) are drawn as outlines: subsetting them with fontkit loses some glyphs (成 in
成人の日). The same subsetting is used by `shared/fonts/pdf-runs.js` callers (Slop PDF, Slop Docs); not changed here.

Script order matters in `pdf.js`: `shared/fonts/bidi.js` takes `scripts.js` as it loads.
