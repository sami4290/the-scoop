# The Scoop

A weekly news magazine for curious kids. Live at https://sami4290.github.io/the-scoop/

- `docs/` is the published app (GitHub Pages, branch main, folder /docs).
- To publish a new issue, put `index.html`, `issue.json` and `img/` from the live magazine in a folder, then run
  `python3 tools/build_site.py <that folder> docs`, commit and push. It refuses any issue not marked "published".
- Installed apps pick the new issue up by themselves the next time they are opened online.
