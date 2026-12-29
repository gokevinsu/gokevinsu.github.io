/*
 * Renders the home page and project pages from the data in projects.js.
 * Each page's <body> says where the site root is (data-root) and, on a project
 * page, which project to show (data-project) or which special page to show (data-page).
 */
(function () {
  "use strict";

  const body = document.body;
  const root = body.dataset.root || ".";
  const site = window.SITE || {};
  const projects = window.PROJECTS || [];
  const isLocalPreview =
    location.protocol === "file:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";

  // --- tiny DOM helper -------------------------------------------------------
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") el.className = value;
      else if (key === "html") el.innerHTML = value; // only used for our own icon SVGs
      else el.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat()) {
      if (child === undefined || child === null || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(child));
    }
    return el;
  }

  const icons = {
    github:
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.67.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.83-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z"/></svg>',
    camera:
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    wiring:
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="8" height="8" rx="1"/><path d="M10 8V4M14 8V4M10 20v-4M14 20v-4M8 10H4M8 14H4M20 10h-4M20 14h-4"/><circle cx="10" cy="3.5" r=".6" fill="currentColor"/><circle cx="14" cy="20.5" r=".6" fill="currentColor"/></svg>',
    arrow:
      '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
    external:
      '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3 7 9"/></svg>',
    table:
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 14.5h18M9.5 9.5V20"/></svg>',
  };
  const icon = (name, cls) => h("span", { class: "icon " + (cls || ""), html: icons[name] });

  const projectUrl = (p) => `${root}/projects/${p.slug}/`;
  const assetUrl = (p, file) =>
    /^(https?:)?\/\//.test(file) || file.startsWith("/") ? file : `${root}/projects/${p.slug}/${file}`;

  // --- image with automatic fallback ------------------------------------------
  // Tries each candidate file in turn; if none load, shows a placeholder.
  function mediaSlot(p, kind, opts) {
    const isPhoto = kind === "photo";
    const explicit = p[kind];
    const candidates = explicit
      ? [explicit]
      : isPhoto
        ? ["photo.jpg", "photo.jpeg", "photo.png", "photo.webp"]
        : ["wiring.svg", "wiring.png", "wiring.jpg"];

    const label = isPhoto ? "Photo coming soon" : "Wiring diagram coming soon";
    const hint = `Add projects/${p.slug}/${candidates[0]}`;

    const slot = h("div", { class: `media media--${kind} ${opts.className || ""}` });

    const placeholder = () =>
      h(
        "div",
        { class: "placeholder", role: "img", "aria-label": `${p.title}: ${label.toLowerCase()}` },
        icon(isPhoto ? "camera" : "wiring", "placeholder__icon"),
        h("span", { class: "placeholder__label" }, label),
        isLocalPreview ? h("code", { class: "placeholder__hint" }, hint) : null
      );

    const alt = isPhoto
      ? p.photoAlt || `Photo of the ${p.title} project`
      : p.wiringAlt || `Wiring diagram for the ${p.title} project`;

    let i = 0;
    const img = h("img", { alt, loading: opts.eager ? "eager" : "lazy", decoding: "async" });
    img.addEventListener("error", () => {
      i += 1;
      if (i < candidates.length) img.src = assetUrl(p, candidates[i]);
      else if (opts.hideIfMissing) slot.remove();
      else slot.replaceChildren(placeholder());
    });
    img.addEventListener("load", () => slot.classList.add("is-loaded"));
    img.src = assetUrl(p, candidates[0]);

    if (opts.zoomable) {
      const link = h("a", { class: "media__zoom", target: "_blank", rel: "noopener", title: "Open full size" }, img);
      img.addEventListener("load", () => link.setAttribute("href", img.currentSrc || img.src));
      slot.append(link);
    } else {
      slot.append(img);
    }
    return slot;
  }

  // --- shared chrome -----------------------------------------------------------
  function siteHeader() {
    return h(
      "header",
      { class: "topbar" },
      h(
        "div",
        { class: "wrap topbar__inner" },
        h("a", { class: "brand", href: `${root}/` }, h("span", { class: "brand__chip", "aria-hidden": "true" }), site.name),
        h(
          "nav",
          { class: "topbar__nav", "aria-label": "Site navigation" },
          h("a", { class: "topbar__link", href: `${root}/projectsimulations/` }, "Simulations"),
          h(
            "a",
            { class: "topbar__link", href: site.github, rel: "me noopener" },
            icon("github"),
            h("span", {}, "GitHub")
          )
        )
      )
    );
  }

  function siteFooter() {
    return h(
      "footer",
      { class: "footer" },
      h(
        "div",
        { class: "wrap footer__inner" },
        h("span", {}, `© ${new Date().getFullYear()} ${site.name}`),
        h("a", { href: site.github, rel: "noopener" }, "All repositories on GitHub")
      )
    );
  }

  function chip(text, cls) {
    return h("span", { class: "chip " + (cls || "") }, text);
  }

  // --- home page ---------------------------------------------------------------
  function card(p) {
    return h(
      "article",
      { class: "card" },
      mediaSlot(p, "photo", { className: "card__media" }),
      h(
        "div",
        { class: "card__body" },
        h("div", { class: "card__chips" }, chip(p.board, "chip--board")),
        h("h2", { class: "card__title" }, h("a", { href: projectUrl(p), class: "card__link" }, p.title)),
        h("p", { class: "card__repo" }, p.slug),
        h("p", { class: "card__summary" }, p.summary),
        h(
          "div",
          { class: "card__actions" },
          h("span", { class: "card__more" }, "Details", icon("arrow")),
          h("a", { class: "card__code", href: p.repo, rel: "noopener" }, icon("github"), "Code")
        )
      )
    );
  }

  function renderHome() {
    document.title = `${site.name} · Projects`;
    const app = document.getElementById("app");
    app.replaceChildren(
      siteHeader(),
      h(
        "main",
        { id: "main" },
        h(
          "section",
          { class: "hero" },
          h(
            "div",
            { class: "wrap hero__inner" + (site.heroPhoto ? " hero__inner--photo" : "") },
            h(
              "div",
              { class: "hero__text" },
              h("p", { class: "eyebrow" }, "Electronics projects"),
              h("h1", { class: "hero__title" }, site.name),
              h("p", { class: "hero__tagline" }, site.tagline)
            ),
            site.heroPhoto
              ? h(
                  "figure",
                  { class: "hero__photo" },
                  h("img", {
                    src: `${root}/${site.heroPhoto}`,
                    alt: site.heroPhotoAlt || "",
                    width: 1600,
                    height: 1205,
                    decoding: "async",
                  })
                )
              : null
          )
        ),
        h(
          "section",
          { class: "wrap", "aria-label": "Projects" },
          h("div", { class: "grid" }, projects.map(card))
        )
      ),
      siteFooter()
    );
  }

  // --- project page --------------------------------------------------------------
  function section(title, id, ...content) {
    return h(
      "section",
      { class: "section", id, "aria-labelledby": `${id}-title` },
      h("h2", { class: "section__title", id: `${id}-title` }, title),
      content
    );
  }

  // --- circuit: wiring diagram + pin table ------------------------------------
  // Both are built from p.circuit.parts, so they can never disagree.
  // A wire's `to` is either a board pin ("GPIO 15") or "<partId>:<pin>".

  function parseCircuit(p) {
    const c = p.circuit;
    if (!c || !c.parts || !c.parts.length) return null;

    const nodes = new Map();
    const board = { id: "board", label: c.boardLabel || p.board, isBoard: true, col: 0, left: [], right: [] };
    nodes.set("board", board);
    c.parts.forEach((part, i) =>
      nodes.set(part.id, { ...part, idx: i, col: null, left: [], right: [] })
    );

    const wires = [];
    for (const part of c.parts) {
      for (const w of part.wires || []) {
        const m = /^([\w-]+):(.+)$/.exec(w.to);
        const target = m && nodes.has(m[1]) ? { node: m[1], pin: m[2] } : { node: "board", pin: w.to };
        wires.push({ a: part.id, aPin: w.pin, b: target.node, bPin: target.pin, off: !!(part.off || w.off), idx: nodes.get(part.id).idx });
      }
    }

    // Columns: parts wired to the board sit next to it; parts wired only to
    // other parts sit one column further out.
    for (let changed = true; changed; ) {
      changed = false;
      for (const n of nodes.values()) {
        if (n.col !== null) continue;
        const cols = wires
          .filter((w) => w.a === n.id || w.b === n.id)
          .map((w) => nodes.get(w.a === n.id ? w.b : w.a).col)
          .filter((x) => x !== null);
        if (cols.length) {
          n.col = Math.min(...cols) + 1;
          changed = true;
        }
      }
    }
    for (const n of nodes.values()) if (n.col === null) n.col = 1;

    // Each pin goes on the side facing what it connects to.
    const addPin = (node, side, name) => {
      if (!node[side].includes(name)) node[side].push(name);
    };
    for (const w of wires) {
      const A = nodes.get(w.a);
      const B = nodes.get(w.b);
      addPin(A, B.col > A.col ? "right" : "left", w.aPin);
      addPin(B, A.col > B.col ? "right" : "left", w.bPin);
    }
    return { nodes, wires };
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs, ...children) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) el.setAttribute(k, v);
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(child));
    }
    return el;
  }

  function circuitDiagram(p) {
    const parsed = parseCircuit(p);
    if (!parsed) return null;
    const { nodes, wires } = parsed;

    const PITCH = 24; // vertical space per pin
    const CHAR = 7.4; // approx. width of one 12px monospace character
    const PAD = 12;
    const GAP_Y = 18;
    const COL_GAP = 150;
    const MARGIN = 14;

    // Size every box.
    for (const n of nodes.values()) {
      n.head = n.note ? 50 : 36;
      const rows = Math.max(n.left.length, n.right.length, 1);
      n.h = n.head + rows * PITCH + 6;
      const longest = (list) => list.reduce((m, x) => Math.max(m, [...x].length), 0);
      const pinsW = (longest(n.left) + longest(n.right)) * CHAR + (n.left.length && n.right.length ? 36 : 20);
      const headW = Math.max([...n.label].length * (CHAR + 0.8), n.note ? [...n.note].length * 6.4 : 0);
      n.w = Math.ceil(Math.max(pinsW, headW, n.isBoard ? 120 : 96) + PAD * 2);
    }

    const colsCount = Math.max(...[...nodes.values()].map((n) => n.col)) + 1;
    const columns = Array.from({ length: colsCount }, () => []);
    for (const n of nodes.values()) columns[n.col].push(n);

    const pinY = (n, side, name) => n.y + n.head + n[side].indexOf(name) * PITCH + PITCH / 2;
    const otherEnds = (n) =>
      wires
        .filter((w) => w.a === n.id || w.b === n.id)
        .map((w) => (w.a === n.id ? { node: nodes.get(w.b), pin: w.bPin } : { node: nodes.get(w.a), pin: w.aPin }));

    // Column 1: stacked in the order listed.
    let cursor = 0;
    for (const n of columns[1] || []) {
      n.y = cursor;
      cursor += n.h + GAP_Y;
    }
    // Further columns: placed beside whatever they connect to.
    for (let k = 2; k < colsCount; k++) {
      const placed = columns[k].map((n) => {
        const ys = otherEnds(n)
          .filter((e) => e.node.col < k)
          .map((e) => pinY(e.node, e.node.right.includes(e.pin) ? "right" : "left", e.pin));
        return { n, bary: ys.reduce((a, b) => a + b, 0) / (ys.length || 1) };
      });
      placed.sort((x, y) => x.bary - y.bary);
      let bottom = -Infinity;
      for (const { n, bary } of placed) {
        n.y = Math.max(bary - n.head - (n.left.length * PITCH) / 2, bottom + GAP_Y, 0);
        bottom = n.y + n.h;
      }
    }
    // Board: pins ordered to match what they connect to, so wires don't cross.
    const board = nodes.get("board");
    const targetY = (pin) => {
      const ys = wires
        .filter((w) => w.b === "board" && w.bPin === pin)
        .map((w) => {
          const n = nodes.get(w.a);
          return pinY(n, "left", w.aPin);
        });
      return ys.reduce((a, b) => a + b, 0) / ys.length;
    };
    board.right.sort((a, b) => targetY(a) - targetY(b));
    const col1Bottom = Math.max(0, ...(columns[1] || []).map((n) => n.y + n.h));
    board.y = Math.max(0, (col1Bottom - board.h) / 2);

    // Shift everything down if the board is taller than the parts column.
    const top = Math.min(...[...nodes.values()].map((n) => n.y));
    for (const n of nodes.values()) n.y += MARGIN - top;

    // Horizontal positions.
    let x = MARGIN;
    const colW = columns.map((col) => Math.max(...col.map((n) => n.w)));
    columns.forEach((col, k) => {
      for (const n of col) n.x = k === 0 ? x + colW[k] - n.w : x;
      x += colW[k] + COL_GAP;
    });
    const width = x - COL_GAP + MARGIN;
    const height = Math.max(...[...nodes.values()].map((n) => n.y + n.h)) + MARGIN;

    // Draw.
    const svg = s("svg", {
      class: "wd",
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": `Wiring diagram: ${p.board} connected to ${[...nodes.values()].filter((n) => !n.isBoard).map((n) => n.label).join(", ")}. The Pin table view lists every connection.`,
      // never shrink below readable size (scrolls instead), never blow up small diagrams
      style: `min-width:${Math.min(width, 600)}px;max-width:${Math.round(width * 1.15)}px`,
    });

    const wireEls = [];
    const wireLayer = s("g", { class: "wd-wires" });
    for (const w of wires) {
      const A = nodes.get(w.a);
      const B = nodes.get(w.b);
      const [L, Lpin, R, Rpin] = A.col < B.col ? [A, w.aPin, B, w.bPin] : [B, w.bPin, A, w.aPin];
      const x1 = L.x + L.w;
      const y1 = pinY(L, "right", Lpin);
      const x2 = R.x;
      const y2 = pinY(R, "left", Rpin);
      const dx = Math.max(40, (x2 - x1) / 2);
      const path = s("path", {
        class: `wd-wire wd-c${w.idx % 6}${w.off ? " wd-off" : ""}`,
        d: `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`,
      });
      path.dataset.a = w.a;
      path.dataset.b = w.b;
      wireEls.push(path);
      wireLayer.append(path);
    }
    svg.append(wireLayer);

    for (const n of nodes.values()) {
      const g = s("g", {
        class: `wd-node${n.isBoard ? " wd-board" : ""}${n.off ? " wd-off" : ""}`,
        tabindex: n.isBoard ? null : "0",
      });
      g.append(s("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: n.isBoard ? 10 : 8 }));
      g.append(s("text", { class: "wd-head", x: n.x + PAD, y: n.y + 23 }, n.label));
      if (n.note) g.append(s("text", { class: "wd-note", x: n.x + PAD, y: n.y + 39 }, n.note));
      for (const side of ["left", "right"]) {
        n[side].forEach((name) => {
          const y = pinY(n, side, name);
          const ex = side === "left" ? n.x : n.x + n.w;
          g.append(s("circle", { class: "wd-pad", cx: ex, cy: y, r: 3.6 }));
          g.append(
            s(
              "text",
              {
                class: "wd-pin",
                x: side === "left" ? n.x + 11 : n.x + n.w - 11,
                y: y + 4,
                "text-anchor": side === "left" ? "start" : "end",
              },
              name
            )
          );
        });
      }
      if (!n.isBoard) {
        // Hover or focus a part to highlight its wires.
        const on = () => {
          svg.classList.add("is-focus");
          g.classList.add("is-on");
          for (const el of wireEls) {
            if (el.dataset.a === n.id || el.dataset.b === n.id) {
              el.classList.add("is-on");
              wireLayer.append(el); // bring to front
            }
          }
        };
        const off = () => {
          svg.classList.remove("is-focus");
          g.classList.remove("is-on");
          for (const el of wireEls) el.classList.remove("is-on");
        };
        g.addEventListener("mouseenter", on);
        g.addEventListener("mouseleave", off);
        g.addEventListener("focus", on);
        g.addEventListener("blur", off);
      }
      svg.append(g);
    }

    return svg;
  }

  function pinTable(p) {
    const parsed = parseCircuit(p);
    if (!parsed) return null;
    const { nodes } = parsed;
    const describe = (to) => {
      const m = /^([\w-]+):(.+)$/.exec(to);
      return m && nodes.has(m[1]) ? `${nodes.get(m[1]).label} ${m[2]}` : `${p.board} ${to}`;
    };
    return h(
      "table",
      { class: "pins" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Part pin"), h("th", { scope: "col" }, "Connects to"))),
      p.circuit.parts.map((part) =>
        h(
          "tbody",
          { class: part.off ? "is-off" : null },
          h(
            "tr",
            { class: "pins__group" },
            h("th", { scope: "colgroup", colspan: 2 }, part.label, part.off ? h("span", { class: "pins__tag" }, "unplugged") : null)
          ),
          (part.wires || []).map((w) => h("tr", {}, h("td", {}, w.pin), h("td", { class: "mono" }, describe(w.to))))
        )
      )
    );
  }

  // One card, two views of the same circuit: the drawn diagram or the pin table.
  // The reader's choice is remembered across projects.
  const VIEW_KEY = "wiringView";
  function wiringViews(p) {
    const svg = circuitDiagram(p);
    if (!svg) return null;
    const count = p.circuit.parts.reduce((n, part) => n + (part.wires || []).length, 0);
    const views = [
      {
        id: "diagram",
        label: "Diagram",
        icon: "wiring",
        body: h("div", { class: "circuit__scroll" }, svg),
        caption: [
          "Drawn from the pin numbers in the code. Power and ground wires aren't shown. Point at a part to highlight its wires.",
          h("span", { class: "circuit__swipe" }, " Swipe sideways to see all of it."),
        ],
      },
      {
        id: "table",
        label: "Pin table",
        icon: "table",
        body: h("div", { class: "circuit__table" }, pinTable(p)),
        caption: ["Every connection, listed by part. Power and ground wires aren't shown."],
      },
    ];

    let saved = null;
    try { saved = localStorage.getItem(VIEW_KEY); } catch (e) { /* storage blocked */ }
    let current = views.some((v) => v.id === saved) ? saved : views[0].id;

    const tabs = views.map((v) =>
      h(
        "button",
        { type: "button", role: "tab", class: "seg__btn", id: `wv-tab-${v.id}`, "aria-controls": `wv-panel-${v.id}` },
        icon(v.icon, "icon--sm"),
        v.label
      )
    );
    const panels = views.map((v) =>
      h(
        "div",
        { role: "tabpanel", class: "circuit__view", id: `wv-panel-${v.id}`, "aria-labelledby": `wv-tab-${v.id}` },
        v.body,
        h("p", { class: "circuit__caption" }, v.caption)
      )
    );

    const select = (id, focus) => {
      current = id;
      views.forEach((v, i) => {
        const on = v.id === id;
        tabs[i].setAttribute("aria-selected", on ? "true" : "false");
        tabs[i].tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
        if (on && focus) tabs[i].focus();
      });
      try { localStorage.setItem(VIEW_KEY, id); } catch (e) { /* storage blocked */ }
    };

    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(views[i].id));
      tab.addEventListener("keydown", (e) => {
        const last = views.length - 1;
        const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(views[to].id, true);
      });
    });
    select(current);

    return h(
      "div",
      { class: "circuit" },
      h(
        "div",
        { class: "circuit__bar" },
        h("div", { class: "seg", role: "tablist", "aria-label": "Wiring view" }, tabs),
        h("span", { class: "circuit__count mono" }, `${count} connections`)
      ),
      panels
    );
  }

  function partsList(p) {
    if (!p.parts || !p.parts.length) return null;
    return h(
      "div",
      { class: "panel" },
      h("h3", { class: "panel__title" }, "Parts"),
      h("ul", { class: "parts" }, p.parts.map((x) => h("li", {}, x)))
    );
  }

  // Extra photos listed in projects.js as morePhotos: [{ file, alt, caption }]
  function morePhotos(p) {
    if (!p.morePhotos || !p.morePhotos.length) return null;
    return h(
      "div",
      { class: "more-photos" },
      p.morePhotos.map((ph) => {
        const src = assetUrl(p, ph.file);
        return h(
          "figure",
          { class: "more-photos__item" },
          h(
            "a",
            { class: "media__zoom", href: src, target: "_blank", rel: "noopener", title: "Open full size" },
            h("img", { src, alt: ph.alt || "", loading: "lazy", decoding: "async" })
          ),
          ph.caption ? h("figcaption", {}, ph.caption) : null
        );
      })
    );
  }

  function pager(p) {
    const i = projects.indexOf(p);
    const prev = projects[(i - 1 + projects.length) % projects.length];
    const next = projects[(i + 1) % projects.length];
    if (projects.length < 2) return null;
    return h(
      "nav",
      { class: "pager", "aria-label": "More projects" },
      h("a", { href: projectUrl(prev), class: "pager__link" }, h("span", { class: "pager__dir" }, "Previous"), prev.title),
      h(
        "a",
        { href: projectUrl(next), class: "pager__link pager__link--next" },
        h("span", { class: "pager__dir" }, "Next"),
        next.title
      )
    );
  }

  // --- interactive piano simulator (3-buzzer polyphony) ----------------------
  function pianoSimulator() {
    const MAX_VOICES = 3;
    const keys = [
      { note: "C",  label: "C4",  freq: 261.63, key: "~", code: "Backquote", black: false },
      { note: "C♯", label: "C♯4", freq: 277.18, key: "1", code: "Digit1",    black: true,  after: 0 },
      { note: "D",  label: "D4",  freq: 293.66, key: "2", code: "Digit2",    black: false },
      { note: "D♯", label: "D♯4", freq: 311.13, key: "3", code: "Digit3",    black: true,  after: 1 },
      { note: "E",  label: "E4",  freq: 329.63, key: "4", code: "Digit4",    black: false },
      { note: "F",  label: "F4",  freq: 349.23, key: "5", code: "Digit5",    black: false },
      { note: "F♯", label: "F♯4", freq: 369.99, key: "6", code: "Digit6",    black: true,  after: 3 },
      { note: "G",  label: "G4",  freq: 392.00, key: "7", code: "Digit7",    black: false },
      { note: "G♯", label: "G♯4", freq: 415.30, key: "8", code: "Digit8",    black: true,  after: 4 },
      { note: "A",  label: "A4",  freq: 440.00, key: "9", code: "Digit9",    black: false },
      { note: "A♯", label: "A♯4", freq: 466.16, key: "0", code: "Digit0",    black: true,  after: 5 },
      { note: "B",  label: "B4",  freq: 493.88, key: "-", code: "Minus",     black: false },
    ];
    const byCode = new Map(keys.map((k) => [k.code, k]));
    const whiteCount = keys.filter((k) => !k.black).length;

    let audioCtx = null;
    function getAudioCtx() {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return audioCtx;
    }

    const slots = Array(MAX_VOICES).fill(null); // each slot: { code, label, stop() } or null
    const activeByCode = new Map(); // code -> { slot, el }
    const keyEls = new Map();
    const buzzerEls = [];
    const statusEl = h("p", { class: "piano-sim__status", "aria-live": "polite" }, "Press ~ 1 2 3 4 5 6 7 8 9 0 - or click keys.");
    const oled = h("div", { class: "piano-sim__oled", role: "status", "aria-label": "Piano OLED display" }, "Free Play");
    const songButton = h("button", { class: "piano-sim__song-button", type: "button", "aria-pressed": "false" }, "Song button");
    const songs = window.PIANO_SONGS;
    let playingSong = false;
    let sleeping = false;
    let songIndex = 0;
    let songTimer = null;
    let idleTimer = null;
    let ignoredTimer = null;

    function updateReadout(message) {
      let activeCount = 0;
      for (let i = 0; i < MAX_VOICES; i++) {
        const entry = slots[i];
        const el = buzzerEls[i];
        el.classList.toggle("is-on", !!entry);
        el.querySelector(".buzzer-pill__note").textContent = entry ? entry.label : "—";
        if (entry) activeCount++;
      }
      if (message) {
        statusEl.textContent = message;
        statusEl.classList.add("is-warn");
        clearTimeout(ignoredTimer);
        ignoredTimer = setTimeout(() => {
          statusEl.classList.remove("is-warn");
          updateReadout();
        }, 1200);
      } else if (!statusEl.classList.contains("is-warn")) {
        statusEl.textContent = sleeping
          ? "Sleeping — press the song button to wake."
          : playingSong
            ? "Playing songs — press the song button for free play."
            : activeCount
              ? `${activeCount} / ${MAX_VOICES} buzzers active`
              : "Press ~ 1 2 3 4 5 6 7 8 9 0 - or click keys.";
      }
    }

    function scheduleSleep() {
      clearTimeout(idleTimer);
      if (playingSong || sleeping) return;
      idleTimer = setTimeout(() => {
        if (activeByCode.size) {
          scheduleSleep();
          return;
        }
        sleeping = true;
        oled.textContent = "";
        oled.setAttribute("aria-label", "Piano OLED display off");
        updateReadout();
      }, 300000);
    }

    function startVoice(k) {
      const ctx = getAudioCtx();
      if (!ctx) return () => {};
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(k.freq, now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2400, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.008);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);

      let stopped = false;
      return () => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
        osc.stop(t + 0.03);
      };
    }

    function pressKey(k) {
      if (!k || playingSong || sleeping || activeByCode.has(k.code)) return;
      scheduleSleep();
      const slotIdx = slots.indexOf(null);
      const el = keyEls.get(k.code);
      if (slotIdx === -1) {
        if (el) {
          el.classList.add("is-ignored");
          setTimeout(() => el.classList.remove("is-ignored"), 220);
        }
        updateReadout(`All ${MAX_VOICES} buzzers busy — ${k.label} ignored`);
        return;
      }
      const stop = startVoice(k);
      slots[slotIdx] = { code: k.code, label: k.label, stop };
      activeByCode.set(k.code, slotIdx);
      if (el) el.classList.add("is-active");
      updateReadout();
    }

    function releaseKey(k) {
      if (!k || !activeByCode.has(k.code)) return;
      const slotIdx = activeByCode.get(k.code);
      activeByCode.delete(k.code);
      const entry = slots[slotIdx];
      slots[slotIdx] = null;
      if (entry) entry.stop();
      const el = keyEls.get(k.code);
      if (el) el.classList.remove("is-active");
      updateReadout();
      scheduleSleep();
    }

    function releaseAll() {
      for (const k of keys) releaseKey(k);
    }

    function stopSongTone() {
      const entry = slots[0];
      if (entry && entry.code === "song") {
        entry.stop();
        slots[0] = null;
      }
      updateReadout();
    }

    function noteLabel(freq) {
      const midi = Math.round(69 + 12 * Math.log2(freq / 440));
      const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
      return `${names[(midi % 12 + 12) % 12]}${Math.floor(midi / 12) - 1}`;
    }

    function playSong() {
      const song = songs[songIndex];
      let noteIndex = 0;
      oled.textContent = song.name;
      updateReadout();

      function nextNote() {
        if (noteIndex >= song.melody.length) {
          songTimer = setTimeout(() => {
            songIndex = (songIndex + 1) % songs.length;
            playSong();
          }, 1000);
          return;
        }
        const frequency = song.melody[noteIndex];
        const duration = song.duration[noteIndex++];
        if (frequency) {
          slots[0] = { code: "song", label: noteLabel(frequency), stop: startVoice({ freq: frequency }) };
          updateReadout();
        }
        songTimer = setTimeout(() => {
          stopSongTone();
          songTimer = setTimeout(nextNote, song.gap);
        }, duration);
      }
      nextNote();
    }

    songButton.addEventListener("click", () => {
      if (sleeping) {
        sleeping = false;
        oled.setAttribute("aria-label", "Piano OLED display");
        oled.textContent = "Free Play";
        updateReadout();
        scheduleSleep();
        return;
      }
      if (playingSong) {
        playingSong = false;
        clearTimeout(songTimer);
        stopSongTone();
        songButton.setAttribute("aria-pressed", "false");
        oled.textContent = "Free Play";
        updateReadout();
        scheduleSleep();
      } else {
        releaseAll();
        clearTimeout(idleTimer);
        clearTimeout(ignoredTimer);
        statusEl.classList.remove("is-warn");
        playingSong = true;
        songButton.setAttribute("aria-pressed", "true");
        playSong();
      }
    });

    const keyboard = h("div", { class: "piano-keys", role: "group", "aria-label": "Piano keyboard" });
    const whites = h("div", { class: "piano-keys__whites" });
    keyboard.append(whites);

    for (const k of keys) {
      const btn = h(
        "button",
        {
          type: "button",
          class: `piano-key ${k.black ? "piano-key--black" : "piano-key--white"}`,
          "aria-label": `${k.label} (key ${k.key})`,
          style: k.black ? `left:${((k.after + 1) / whiteCount) * 100}%` : null,
        },
        h("span", { class: "piano-key__note" }, k.note),
        h("span", { class: "piano-key__bind mono" }, k.key)
      );
      btn.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        pressKey(k);
      });
      const end = () => releaseKey(k);
      btn.addEventListener("pointerup", end);
      btn.addEventListener("pointercancel", end);
      btn.addEventListener("lostpointercapture", end);
      keyEls.set(k.code, btn);
      if (k.black) keyboard.append(btn);
      else whites.append(btn);
    }

    for (let i = 0; i < MAX_VOICES; i++) {
      const pill = h(
        "span",
        { class: "buzzer-pill mono" },
        h("span", { class: "buzzer-pill__dot", "aria-hidden": "true" }),
        `Buzzer ${i + 1}: `,
        h("strong", { class: "buzzer-pill__note" }, "—")
      );
      buzzerEls.push(pill);
    }

    window.addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && e.target.closest && e.target.closest(".lock-sim")) return;
      const tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = byCode.get(e.code);
      if (!k) return;
      e.preventDefault();
      pressKey(k);
    });
    window.addEventListener("keyup", (e) => {
      const k = byCode.get(e.code);
      if (k) releaseKey(k);
    });
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) releaseAll();
    });

    scheduleSleep();
    return h(
      "div",
      { class: "piano-sim" },
      h(
        "div",
        { class: "piano-sim__console" },
        oled,
        h("div", { class: "piano-sim__song-control" }, songButton, h("span", {}, "Start or stop the songs"))
      ),
      h(
        "div",
        { class: "piano-sim__bar" },
        h("div", { class: "piano-sim__buzzers", "aria-label": "Active buzzers" }, buzzerEls),
        statusEl
      ),
      keyboard
    );
  }

  function renderSimulations() {
    document.title = `Project Simulations · ${site.name}`;
    document.getElementById("app").replaceChildren(
      siteHeader(),
      h(
        "main",
        { id: "main", class: "wrap narrow" },
        h(
          "header",
          { class: "project-head" },
          h("a", { class: "crumb", href: `${root}/` }, "← All projects"),
          h("h1", { class: "project-head__title" }, "Project Simulations"),
          h("p", { class: "project-head__summary" }, "Try interactive previews of these projects in your browser.")
        ),
        section(
          "Piano",
          "piano",
          h("p", {}, h("a", { href: `${root}/projects/piano/` }, "View the Piano project")),
          pianoSimulator()
        ),
        section(
          "Mini Game Console",
          "game2",
          h("p", {}, h("a", { href: `${root}/projects/game2/` }, "View the Mini Game Console project")),
          window.createGame2Simulator(h)
        ),
        section(
          "Password Lock",
          "password-lock",
          h("p", {}, h("a", { href: `${root}/projects/password-lock/` }, "View the Password Lock project")),
          window.createPasswordLockSimulator(h)
        ),
        section(
          "Speaker Alarm",
          "speakerAlarm",
          h("p", {}, h("a", { href: `${root}/projects/speakerAlarm/` }, "View the Speaker Alarm project")),
          h("p", { class: "speaker-sim__note" }, "This preview uses the latest local firmware's web page with a simulated device. Add a simulated speaker and interact with the preview to enable browser audio. Alarms and timers play through this device while the preview is open; browser audio and background restrictions may affect playback. WAV files, alarms, timers and speakers last until the preview reloads and are never sent to real speakers."),
          h("a", { href: `${root}/projectsimulations/simulation.html`, target: "_blank", rel: "noopener" }, "Open preview in a new tab"),
          h("iframe", {
            class: "speaker-sim__frame",
            src: `${root}/projectsimulations/simulation.html`,
            title: "Speaker Alarm web page simulation",
            loading: "lazy",
          })
        )
      ),
      siteFooter()
    );
  }

  function renderProject(slug) {
    const p = projects.find((x) => x.slug === slug);
    const app = document.getElementById("app");
    if (!p) {
      app.replaceChildren(
        siteHeader(),
        h("main", { class: "wrap narrow", id: "main" }, h("h1", {}, "Project not found"), h("a", { href: `${root}/` }, "Back to all projects")),
        siteFooter()
      );
      return;
    }
    document.title = `${p.title} · ${site.name}`;

    app.replaceChildren(
      siteHeader(),
      h(
        "main",
        { id: "main", class: "wrap narrow" },
        h(
          "header",
          { class: "project-head" },
          h("a", { class: "crumb", href: `${root}/` }, "← All projects"),
          h("h1", { class: "project-head__title" }, p.title),
          h("p", { class: "project-head__repo mono" }, `${site.name}/${p.slug}`),
          h("p", { class: "project-head__summary" }, p.summary),
          h(
            "div",
            { class: "project-head__meta" },
            chip(p.board, "chip--board"),
            chip(p.language),
            p.updated ? chip(`Updated ${p.updated}`) : null,
            h("a", { class: "button", href: p.repo, rel: "noopener" }, icon("github"), "View code", icon("external", "icon--sm"))
          )
        ),
        mediaSlot(p, "photo", { className: "project-photo", zoomable: true, eager: true }),
        morePhotos(p),

        section(
          "What it does",
          "about",
          h("div", { class: "prose" }, (p.description || []).map((para) => h("p", {}, para))),
          p.features && p.features.length ? h("ul", { class: "features" }, p.features.map((f) => h("li", {}, f))) : null
        ),

        p.pianoSim || p.speakerSim || p.passwordLockSim || p.game2Sim
          ? section("Try it", "try-it", h("a", { href: `${root}/projectsimulations/#${p.slug}` }, "Open simulation"))
          : null,

        section(
          "Wiring",
          "wiring",
          wiringViews(p),
          mediaSlot(p, "wiring", { className: "wiring-diagram", zoomable: true, hideIfMissing: !!p.circuit }),
          partsList(p)
        ),

        section(
          "Code",
          "code",
          h(
            "a",
            { class: "repo-card", href: p.repo, rel: "noopener" },
            icon("github", "repo-card__icon"),
            h(
              "span",
              { class: "repo-card__text" },
              h("span", { class: "repo-card__name mono" }, `${site.name}/${p.slug}`),
              h("span", { class: "repo-card__file" }, `${p.mainFile || "Source"} · ${p.language}`)
            ),
            icon("external", "repo-card__go")
          ),
          p.notes && p.notes.length ? h("ul", { class: "notes" }, p.notes.map((n) => h("li", {}, n))) : null
        ),

        pager(p)
      ),
      siteFooter()
    );
  }

  // --- go ------------------------------------------------------------------------
  if (body.dataset.project) renderProject(body.dataset.project);
  else if (body.dataset.page === "simulations") renderSimulations();
  else renderHome();
})();
