<div align="center">

# PIXELMIND

**Turn a website screenshot into a design you can edit, measure and export.**

[![License: MIT](https://img.shields.io/badge/license-MIT-36bcd6)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)

### [Try the live demo](https://pixelmind-pink.vercel.app)

**English** · [Türkçe](README.tr.md)

</div>

![The editor with the sample page: detected layers on the left, a selected card on the canvas and its measurements on the right](docs/images/canvas.en.png)

PIXELMIND is a free, open-source studio for taking website screenshots apart. It finds boxes, colours, text and spacing with ordinary image processing, lets you correct the result on a canvas, and exports HTML, CSS, design tokens and a report. It runs entirely in your browser, in English and Turkish. There is no account, and your images are never uploaded.

## Contents

- [Why PIXELMIND](#why-pixelmind)
- [Features](#features)
- [Getting started](#getting-started)
- [First steps](#first-steps)
- [Export formats](#export-formats)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [How it works](#how-it-works)
- [Technology](#technology)
- [Privacy and security](#privacy-and-security)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [Author](#author)

## Why PIXELMIND

A screenshot shows how a page looks but not how it is built. PIXELMIND measures what the pixels can tell you:

| Question | Where to look |
| --- | --- |
| What is on this page, and how large is it? | Canvas |
| Which colours does it use, and is the text readable? | Colour |
| Which text sizes and weights are there? | Type |
| How could it adapt to a tablet or phone? | Responsive |
| How close is my version to the original? | Compare |
| What is the visual language in one page? | Report |

Every detected element shows its evidence and a score. Weak detections are marked in yellow, and estimates are labelled as estimates. The same image always gives the same result.

## Features

### Edit what was detected

- Select, move, resize, group, lock, hide and rename elements, with snapping, guides and rulers.
- Pick a missed region straight from the pixels, or draw it by hand.
- Measure distances with the pixel ruler, and see dense areas, whitespace, alignment and balance as a heatmap.
- Go back at any time with undo, snapshots and automatic saving.

### Colours, contrast and tokens

![The palette of the sample page, with the share of each colour](docs/images/color.en.png)

- Read the main colours by area in HEX, RGB or HSL, or sample an exact pixel.
- Check every text against WCAG contrast levels.
- Edit colour, spacing, radius and type tokens. Changing a colour, radius or type token updates every element that uses exactly that value.

### Layouts for three screens

![The same design at desktop, tablet and phone width](docs/images/responsive.en.png)

Decide for each element when its children stack and where it is hidden. The preview shows the same code you download. One screenshot cannot reveal the original responsive rules, so these layouts are generated from your design.

### Compare with the original

![The screenshot next to the reconstruction](docs/images/compare.en.png)

Look at both side by side, overlay them, swipe between them, or view a map of the differences.

### Clean HTML and CSS

![The exported files and the semantic HTML of the sample page](docs/images/code.en.png)

Get semantic HTML, CSS variables, shared classes and responsive breakpoints in organised files, ready to download as a ZIP.

### Design DNA

![The report: palette, spacing rhythm, corners, density, alignment and hierarchy](docs/images/report.en.png)

One page sums up the palette, spacing rhythm, corner radii, density, alignment and hierarchy. Download it as PDF or HTML.

### Learn it in two minutes

![The guided tour, pointing at the layers panel](docs/images/tour.en.png)

On the first visit, a guided tour opens a sample project and shows every part of the screen. A detailed guide covers the whole path from taking a good screenshot to downloading the code.

### Made for every screen

<img src="docs/images/phone.en.png" alt="The canvas at phone width" width="260">

The layout adapts to narrow windows, works with a keyboard and respects the reduced-motion setting.

## Getting started

The quickest way is the [live demo](https://pixelmind-pink.vercel.app). It needs no installation, and your projects stay in your browser.

To run PIXELMIND on your own computer, you need [Node.js](https://nodejs.org) 22.22.2 or newer and [Git](https://git-scm.com).

```sh
git clone https://github.com/coderpsycho81/pixelmind.git
cd pixelmind
npm install
npm run dev
```

Open the address it prints.

To build the static site and try it locally:

```sh
npm run build
npm run preview
```

`dist/` works on any static host, at the root or in a subfolder. Offline use needs HTTPS or `localhost`. Opening `dist/index.html` straight from disk does not work.

## First steps

No screenshot at hand? Choose **Open the sample** on the first page.

1. **Import** a PNG, JPEG or WebP. Crop it, and choose 2× or 3× if it comes from a high-density display.
2. **Correct** the detected elements on the canvas. Start with the yellow dashed outlines.
3. **Type the wording.** Text is found and measured but not read, so it shows as bars until you fill it in.
4. **Refine** colours, fonts and tokens.
5. **Check** the responsive layouts and compare with the original.
6. **Export** the code and the report.

Working on several pages of one site? Add them to the same project and compare their measurements and colours under **Pages**.

## Export formats

| Format | Contents |
| --- | --- |
| ZIP | HTML, CSS, design tokens and cropped images |
| CSS and JSON | Design tokens on their own |
| PDF and HTML | Design analysis report |
| Project file | The whole project as JSON, for backups and other computers. It can be imported again |

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| <kbd>V</kbd> <kbd>H</kbd> <kbd>R</kbd> <kbd>W</kbd> <kbd>M</kbd> | Select, pan, draw, smart pick, pixel ruler |
| <kbd>Ctrl</kbd> + wheel | Zoom |
| <kbd>S</kbd> | Switch between source, blend and design |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd>, <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> | Undo, redo |
| <kbd>Ctrl</kbd> + <kbd>G</kbd> | Group |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> | Move by 1px, with <kbd>Shift</kbd> by 10px |
| <kbd>?</kbd> | Help and all shortcuts |

On macOS, use Command instead of Ctrl.

## How it works

```mermaid
flowchart LR
  image[Screenshot] --> palette[Palette<br>exact and grouped colours]
  palette --> regions[Regions<br>boxes, borders, corners]
  regions --> content[Content<br>text, pictures, lines]
  content --> tree[(Editable design)]
  tree --> canvas[Canvas]
  tree --> code[HTML, CSS, tokens]
  tree --> report[Report]
```

The analysis runs in a background thread, reports its progress and can be cancelled. The canvas, the code and the report all read the same design, so your corrections appear everywhere. [Architecture](docs/ARCHITECTURE.md) describes each step.

## Technology

| Part | Built with |
| --- | --- |
| Interface | React, TypeScript, Tailwind CSS, Zustand, Lucide icons |
| Analysis | Own algorithms in TypeScript, in a Web Worker |
| Storage | IndexedDB, with a service worker for offline use |
| Exports | Own HTML, CSS and PDF writers, `fflate` for ZIP |
| Build and tests | Vite, Vitest, Testing Library, ESLint |

```text
src/domain       Projects, pages, elements, tokens and contrast
src/vision       Colour and pixel algorithms
src/analysis     The analysis pipeline and its worker
src/editor       Editor state, history and geometry
src/persistence  Local storage, autosave, snapshots, project files
src/render       Drawing a design to a canvas
src/export       HTML, CSS, tokens and reports
src/features     The screens, guide and tour
src/i18n         English and Turkish texts
tests            Unit, storage and interaction tests
docs             Architecture, privacy and feature checklist
```

## Privacy and security

- **Your images stay with you.** Analysis, storage and exports all happen in the browser.
- **No tracking.** There are no accounts, analytics, remote fonts or outside scripts.
- **Outside connections are blocked.** The published build tells the browser to refuse connections to any other site.
- **You can delete everything** with one button on the first page.

Read more in [Privacy](docs/PRIVACY.md).

## Known limitations

- **Text is not read.** You type the wording, and the original typeface cannot be recovered.
- **Text on top of photographs** stays part of the photograph.
- **Sizes, weights, corner radii and shadows are estimates.** PNG gives better results than JPEG.
- **Rotated or overlapping artwork** is reduced to its bounding box.
- **Files** can have up to 50 MB, 60 megapixels and 16,384px per side.
- **Projects live in one browser.** Clearing its site data deletes them, so download a project file as a backup.
- **Tested in Chromium browsers.** Firefox, Safari and real touch devices have not been tested by hand.

The [feature checklist](docs/FEATURES.md) shows how each part was checked.

## Contributing

Bug reports, ideas, translations and code are welcome. Before you open a pull request, run all checks:

```sh
npm run check
```

It runs the type check, ESLint, the tests and a production build. Interface texts live in `src/i18n/tr.ts`; a test fails if a Turkish text is missing.

## Author

Created by **coderpsycho**: [GitHub](https://github.com/coderpsycho81) · [LinkedIn](https://www.linkedin.com/in/coderpsycho/)

## License

[MIT](LICENSE)
