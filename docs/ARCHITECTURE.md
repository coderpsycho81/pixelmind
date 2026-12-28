# Architecture

A static React and TypeScript app. No backend, no runtime network requests beyond its own files.

## Modules

| Folder | Responsibility | May depend on |
| --- | --- | --- |
| `src/domain` | Types for projects, pages, elements, tokens and snapshots; tree operations; tokens; contrast; image file checks | `vision/color` |
| `src/vision` | Colour maths and pixel algorithms on plain arrays, no DOM; `color.ts` is shared by all modules | `domain` types |
| `src/analysis` | Runs the algorithms in order, builds the element tree, computes metrics, worker and its client | `vision`, `domain` |
| `src/editor` | Editor state, history, geometry, view state | `domain` |
| `src/persistence` | IndexedDB, autosave, snapshots, project files | `domain`, `editor` (autosave only) |
| `src/render` | Draws a design to a canvas; bitmap cache; difference map | `domain`, `persistence` (image loading) |
| `src/export` | HTML, CSS, tokens, PDF and HTML reports | `domain`, `analysis/metrics` |
| `src/sample` | Draws the two sample pages | `render` |
| `src/features` | Screens | everything above |
| `src/i18n` | Current language, Turkish texts | |
| `src/ui`, `src/app` | Shared controls, routing, downloads | |

## Data model

A `Project` holds `Page`s and one set of `DesignTokens`. A `Page` has screenshot metadata, an immutable `analysis` and an editable `design`.

A `DesignDocument` is a flat map of elements plus ordered child lists. Rectangles use page coordinates, so moving a parent translates its descendants. Padding is derived from geometry and never stored, which means it cannot go stale.

Each element carries `evidence`: whether it was detected or drawn by hand, the source rectangle, a confidence score and the reasons for it. Text fields also record whether a value is an estimate or was edited.

## Analysis pipeline

It runs in a Web Worker and reports each stage.

1. **Prepare.** Decode, and reduce very large images.
2. **Palette.** Histogram of 32,768 bins. Exact values covering 1% or more of the page become fixed centres, the rest are clustered with k-means in OKLab. Flat colours come back as exact pixel values.
3. **Segment.** Union-find joins neighbouring pixels of similar colour.
4. **Surfaces.** Segments that fit a rounded rectangle become boxes. Corner radius comes from the area missing at the corners. Border, shadow and linear gradient are fitted where the pixels support them.
5. **Ink.** Pixels that differ from the surface below them are grouped into marks, pictures and dividers.
6. **Text.** Marks are joined into lines and blocks. Size comes from letter height, weight from stroke thickness. Light text on dark is corrected, because browsers draw it heavier.
7. **Compose.** Nesting, repeated structure and position suggest headers, navigation, cards, buttons and inputs.
8. **Measure.** Gaps, alignment lines, columns, radii, type sizes, density and visual balance. A spacing unit is only reported if it fits better than chance.

The same input gives the same result. Cancelling terminates the worker.

## Editor

The state lives in one Zustand store. A drag is a gesture: previews change the document, and one history entry is added at the end. History keeps references to immutable documents, so steps share unchanged elements.

One canvas renderer draws the editor, thumbnails and comparisons. Outlines, handles and measurements are SVG on top.

## Storage

IndexedDB database `pixelmind`, version 1, with stores `projects`, `images`, `thumbnails` and `snapshots`. Edits are saved half a second after the last change and when the page is hidden. An automatic snapshot is taken after every five minutes of editing, and the latest 15 are kept. Images that no longer belong to a page are removed when the project is next opened, so undo stays safe within a session.

Project files are JSON with embedded images. Imports are validated field by field and get new ids.

## Export

`layout.ts` infers rows, columns and stacks by repeatedly cutting a group along empty gaps. `html.ts` turns that into grid and flex rules with breakpoints at 1024px and 640px, and merges identical rules into shared classes. The Responsive screen shows this same output in sandboxed frames without scripts, so the preview matches the download.

The PDF writer is a small module of its own. It uses the standard Helvetica fonts, and draws the marks of ğ, ş and İ itself, because many viewers substitute a font without them. Other characters outside Latin-1 are simplified or replaced by `?`.

## Build

Two small Vite plugins in `vite.config.ts` add the content security policy and generate `sw.js`, which caches exactly the files of that build.

## Dependencies

React, Zustand (state), idb (IndexedDB promises), fflate (ZIP), lucide-react (icons) and Instrument Sans (bundled font). Three.js was considered and left out, since nothing here is three-dimensional.

## Languages

The interface is in English and Turkish. The English sentence is the key: `tr('Delete {0}', name)` looks it up in `src/i18n/tr.ts`. Text saved with a project or thrown as an error, such as element names, history steps and warnings, is always stored in English and translated when shown with `trStored`. Projects therefore read correctly after a language switch, and names people type stay untouched. Exported HTML and CSS keep the stored English names.

A test collects every `tr` key in the source and fails if a Turkish text or a placeholder is missing. To add a language, extend `Lang` and add a second dictionary; the guide texts in `features/guide/content.ts` hold both languages side by side.

## Guide and tour

`features/guide` holds the guide page, the first-visit welcome and the tour. The tour points at parts of the real screen marked with `data-tour`. If a part is hidden, for example on a phone, the card is shown in the middle.
