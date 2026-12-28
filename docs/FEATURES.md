# Feature checklist

Everything listed as done works end to end. "Tests" means automated tests cover it, "Browser" means it was exercised in a Chromium browser.

| Feature | Checked by |
| --- | --- |
| Dashboard: recent projects, import, sample, storage use | Browser |
| Import: drop, paste or choose; checks; crop; density scaling; cancel | Tests for checks, browser for the rest |
| Damaged, empty, unsupported and oversized files explained | Tests, browser |
| Analysis: palette, regions, text, images, spacing, columns, confidence with reasons | Tests, browser |
| Large images: 2880 × 12000px opened, scaled and analysed in about 2 seconds | Browser |
| Canvas: zoom, pan, select, marquee, move, resize, draw, snap, guides, rulers | Tests, browser |
| Smart pick, pixel ruler, distances between elements | Tests, browser |
| Undo, redo, keyboard shortcuts | Tests, browser |
| Layers: tree, rename, hide, lock, group, reorder, delete, filter | Tests |
| Inspector: position, size, fill, border, radius, opacity, padding, type | Tests, browser |
| Colour: palette, HEX/RGB/HSL, sampling, gradients, contrast, tokens | Tests for calculations, browser |
| Type: estimates marked, font choice by hand | Browser |
| Components: change what an element is, correct by hand | Tests, browser |
| Responsive preview: desktop, tablet, mobile | Tests, browser |
| Code: HTML, CSS, tokens and images as ZIP; project file in and out | Tests, browser |
| Compare: side by side, overlay, swipe, difference | Tests for the measure, browser |
| History: snapshots, restore, autosave, recovery after reload | Tests, browser |
| Design DNA and PDF or HTML report | Tests, browser |
| Heatmaps: density, whitespace, alignment, balance | Tests for data, browser |
| Pages: several screenshots side by side | Browser |
| English and Turkish, switchable at any time | Tests, browser |
| Welcome, guided tour and guide page | Tests, browser |
| Offline use and blocked outside connections | Browser, production build |
| Phone layout at 390px | Browser |

## Known limits

- No text recognition. Wording is typed by hand.
- Text over photographs stays part of the photograph.
- Rotated, circular or overlapping artwork is reduced to its bounding box.
- Responsive rules are generated, not recovered.
- PDF text is limited to Latin-1 and Turkish characters.
- Firefox, Safari and real touch devices have not been tested by hand.
