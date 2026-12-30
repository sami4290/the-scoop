# The Scoop

A weekly news magazine for curious kids. Live at https://sami4290.github.io/the-scoop/

- `docs/` is the published app (GitHub Pages, branch main, folder /docs).
- To publish a new issue, put `index.html`, `issue.json` and `img/` from the live magazine in a folder, then run
  `python3 tools/build_site.py <that folder> docs`, commit and push. It refuses any issue not marked "published".
- Installed apps pick the new issue up by themselves the next time they are opened online.

## Notifications

- `supabase/functions/push/` is the code that sends them; `supabase/migrations/` holds the database changes. Neither deploys from GitHub: they are applied to Supabase by hand.
- New-issue alert: 7:30am UK, once per issue. Halfway reminder: 4pm UK on the Friday, Saturday and Sunday before the next issue, only to devices that switched reminders on and have not read half the stories.
- The app reports only the number of the latest issue a device got halfway through. Which stories were read stays on the device.
