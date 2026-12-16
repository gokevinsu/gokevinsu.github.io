# gokevinsu.github.io

Portfolio site for the projects at <https://github.com/gokevinsu>. Plain HTML, CSS and
JavaScript with no build step, so GitHub Pages serves it as-is.

## Layout

```
index.html                  home page (project grid)
projects/<slug>/index.html  one small page per project
projects/<slug>/photo.jpg   project photo        (add these)
projects/<slug>/wiring.svg  wiring diagram       (add these)
assets/js/projects.js       ALL the text: titles, descriptions, parts, pins
assets/js/site.js           turns projects.js into pages
assets/css/site.css         styles
```

## Add a photo or wiring diagram

Drop the file into the project's folder with one of these names. The page picks it up
automatically, with no code change needed:

| What   | File names tried, in order                      |
|--------|-------------------------------------------------|
| Photo  | `photo.jpg`, `photo.jpeg`, `photo.png`, `photo.webp` |
| Wiring | `wiring.svg`, `wiring.png`, `wiring.jpg`        |

Until a file exists the page shows a "coming soon" placeholder. When you preview locally,
the placeholder also shows which file name to add.

Keep photos under ~500 KB (about 1600 px wide is plenty).

## Add a new project

1. Copy one of the folders in `projects/` and rename it to the repo name (e.g. `projects/wifiSend/`).
2. In that folder's `index.html`, change the three places that say the old repo name.
3. Add an entry to `window.PROJECTS` in `assets/js/projects.js` with the same `slug`.

## Preview locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` directly also works.

## Publish on GitHub Pages

1. Create a public repo named exactly `gokevinsu.github.io` under the `gokevinsu` account.
2. Push these files to its `main` branch.
3. In the repo, go to **Settings → Pages** and set the source to **Deploy from a branch**, `main`, `/ (root)`.

The site will be at <https://gokevinsu.github.io/>.
