/*
 * Renders the home page and project pages from the data in projects.js.
 * Each page's <body> says where the site root is (data-root) and, on a project
 * page, which project to show (data-project).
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
          "a",
          { class: "topbar__link", href: site.github, rel: "me noopener" },
          icon("github"),
          h("span", {}, "GitHub")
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

  function pinTable(p) {
    if (!p.pins || !p.pins.length) return null;
    return h(
      "div",
      { class: "panel" },
      h("h3", { class: "panel__title" }, "Pin connections"),
      h(
        "table",
        { class: "pins" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Connects to"), h("th", { scope: "col" }, `${p.board} pin`))),
        h(
          "tbody",
          {},
          p.pins.map((row) => h("tr", {}, h("td", {}, row.signal), h("td", { class: "mono" }, row.pin)))
        )
      ),
      h("p", { class: "panel__note" }, "From the pin numbers in the code.")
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

        section(
          "What it does",
          "about",
          h("div", { class: "prose" }, (p.description || []).map((para) => h("p", {}, para))),
          p.features && p.features.length ? h("ul", { class: "features" }, p.features.map((f) => h("li", {}, f))) : null
        ),

        section(
          "Wiring",
          "wiring",
          mediaSlot(p, "wiring", { className: "wiring-diagram", zoomable: true }),
          h("div", { class: "panels" }, pinTable(p), partsList(p))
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
  else renderHome();
})();
