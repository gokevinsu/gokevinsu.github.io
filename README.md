# gokevinsu.github.io

Portfolio site for the projects at <https://github.com/gokevinsu>. Plain HTML, CSS and
JavaScript with no build step, so GitHub Pages serves it as-is.

## Layout

```
index.html                  home page (project grid)
projects/<slug>/index.html  one small page per project
projects/<slug>/photo.jpg   project photo        (add these)
projects/<slug>/wiring.svg  optional hand-drawn wiring diagram
projectsimulations/         interactive project simulations
assets/js/projects.js       ALL the content: text, parts, and each project's circuit
assets/js/site.js           turns projects.js into pages
assets/css/site.css         styles
```

The Speaker Alarm preview uses a snapshot of the `PAGE` HTML from the local
firmware sketch in `projectsimulations/simulation.html`. When the firmware
page changes, replace that snapshot and keep the `simulation.js` script tag in
its head. `simulation.js` provides an in-memory stand-in for the device API.
WAV uploads stay in browser memory and are lost on reload. Add a simulated
speaker and interact with the preview to enable audio playback; the browser may
restrict audio or timers in background tabs. No real speakers are contacted.

The Password Lock simulation uses demo PINs 1111 (user) and 0000 (admin).
Its latch, door, clock and joystick are virtual, and its changes and logs reset
on reload. It does not simulate sound or the firmware's keypad spam protection.

The Piano simulation's song button toggles between free play and the firmware's
15-song playlist. The OLED shows the current mode or song and sleeps after five
minutes of inactivity; the song button wakes it.

The Mini Game Console simulation is `game2.ino` as of December 20, 2026 (commit `ac39737`,
plus the Duel select-button fix), rewritten in JavaScript. Games and settings added to the
sketch since then aren't in it yet. Functions have the same names in the same order, so
changes to the sketch can be copied across to its file:

- `assets/js/game2-firmware.js`: the games, menus and settings, plus the board's timing
- `assets/js/oled-screen.js`: the screen, with the font and shapes from the Adafruit GFX library
- `assets/js/game2-sim.js`: the buttons, keyboard and Mouse mode's pretend computer

High scores, settings and saved 2048 games are kept in the browser's local storage. The game
only runs while the console is on screen. Its speed assumes each screen redraw takes 24 ms
(`DISPLAY_MS`), worked out from the OLED library's 400 kHz bus speed rather than measured.

## Add a photo

Drop the file into the project's folder as `photo.jpg` (or `.jpeg`, `.png`, `.webp`).
The page picks it up automatically. Until then it shows a "coming soon" placeholder; when
you preview locally, the placeholder also shows which file name to add.

More photos: put them in the same folder and list them under `morePhotos` in
`projects.js` (see `game2` for an example).

Before adding a phone photo, remove its location data (GPS) — phones save where the
photo was taken inside the file. Keep photos under ~500 KB (about 1600 px wide is plenty).

## Wiring diagrams

Each project's wiring diagram **and** its pin table are drawn by the page from the
`circuit` in `projects.js`, so they always agree. Each part lists its pins and what each
one connects to:

```js
circuit: {
  parts: [
    {
      id: "amp",                    // short name, used to wire other parts to this one
      label: "I2S amplifier",       // shown in the box
      note: "e.g. MAX98357A",       // optional second line
      wires: [
        { pin: "LRC", to: "GPIO 15" },   // to a pin on the main board
      ],
    },
    {
      id: "speaker",
      label: "Speaker",
      wires: [
        { pin: "+", to: "amp:OUT+" },    // to pin OUT+ on the part with id "amp"
      ],
    },
  ],
},
```

- Use the same board pin name everywhere it's shared (like `"A4 (SDA)"` for an I2C bus)
  and the diagram joins them on one pin.
- Add `off: true` to a part that's unplugged for now; it's drawn dashed.
- Power and ground wires are left out to keep diagrams readable.

To also show a hand-drawn diagram (from Fritzing, Wokwi, or a photo of a sketch), save it as
`wiring.svg`, `wiring.png` or `wiring.jpg` in the project folder. It appears under the
drawn one.

## Add a new project

1. Copy one of the folders in `projects/` and rename it to the repo name (e.g. `projects/wifiSend/`).
2. In that folder's `index.html`, change the three places that say the old repo name.
3. Add an entry to `window.PROJECTS` in `assets/js/projects.js` with the same `slug`,
   including its `circuit` (see above).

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
