# Privacy

**Your screenshots and projects stay in your browser.** PIXELMIND has no server that receives them.

## What is stored, and where

| Data | Place |
| --- | --- |
| Projects, screenshots, thumbnails, snapshots | IndexedDB database `pixelmind` |
| View preferences such as snapping and rulers | localStorage key `pixelmind.view` |
| Language | localStorage key `pixelmind.lang` |
| Whether the welcome was shown | localStorage key `pixelmind.intro` |
| App files for offline use | Browser cache `pixelmind-…` |

Data is not encrypted by the app. Anyone who can use your browser profile can open it.

## What is sent

Nothing you import or create. The app has no accounts, analytics, telemetry, error reporting, remote fonts or external images. The only requests load the app's own files. Whoever hosts those files can see ordinary web server logs, such as your IP address.

The production build enforces this with a content security policy: `connect-src 'self' blob:`, plus matching limits for scripts, images, fonts, frames and forms. The development server does not apply the policy, because live reload would break.

## Check it yourself

Open the browser's network panel while you import and export. After the first visit you can also disconnect and keep working.

## Your controls

- Delete one project from the project list.
- **Delete all local data** removes every project, image, snapshot and preference.
- Clearing site data in the browser also removes the cached app.

Deletion is permanent. Browsers may clear site data when disk space runs low, so download a project file for anything you want to keep.

## Files you download

Project files and reports contain your screenshots, and HTML exports contain images cropped from them.

## Links to other sites

The bottom bar links to the maker's GitHub and LinkedIn pages. They are plain links: nothing is loaded from those sites, and they open in a new tab only when you click them.
