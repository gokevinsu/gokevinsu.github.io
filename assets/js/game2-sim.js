/*
 * The Mini Game Console on the simulations page: the board, its buttons, and a
 * pretend computer for Mouse mode. The games themselves are in game2-firmware.js.
 */
(function () {
  "use strict";

  const STORE_KEY = "game2-sim";
  const YELLOW_FROM_ROW = 48; // the real OLED's last 16 rows are yellow, the rest cyan
  const CYAN = [111, 232, 255];
  const YELLOW = [246, 232, 60];
  const OFF = [5, 9, 12];

  const PIN = window.GAME2_PINS;
  const OPPOSITE_PIN = window.GAME2_OPPOSITE_PIN;

  // What each spot on the console is called, and the key that presses it.
  const SPOTS = new Map([
    [PIN.lu, { place: "up", name: "Left pad up", code: "KeyW", key: "W" }],
    [PIN.ll, { place: "left", name: "Left pad left", code: "KeyA", key: "A" }],
    [PIN.lr, { place: "right", name: "Left pad right", code: "KeyD", key: "D" }],
    [PIN.ld, { place: "down", name: "Left pad down", code: "KeyS", key: "S" }],
    [PIN.ls, { place: "select", name: "Left select (LS)", code: "KeyF", key: "F" }],
    [PIN.ru, { place: "up", name: "Right pad up", code: "ArrowUp", key: "↑" }],
    [PIN.rl, { place: "left", name: "Right pad left", code: "ArrowLeft", key: "←" }],
    [PIN.rr, { place: "right", name: "Right pad right", code: "ArrowRight", key: "→" }],
    [PIN.rd, { place: "down", name: "Right pad down", code: "ArrowDown", key: "↓" }],
    [PIN.rs, { place: "select", name: "Right select (RS)", code: "Enter", key: "↵" }],
  ]);
  const LEFT_PAD = [PIN.lu, PIN.ll, PIN.lr, PIN.ld, PIN.ls];
  const RIGHT_PAD = [PIN.ru, PIN.rl, PIN.rr, PIN.rd, PIN.rs];

  const HELP = {
    loading: "Starting up…",
    menu: "Menu: hold right pad ← or → to pick a mode, then press RS to open it.",
    DinoGame: "Dino: right pad ↑ jumps, ↓ ducks. Hold LS + RS to leave.",
    2048: "2048: slide the tiles with the right pad. LS + RS opens the 2048 menu, where you can save or leave.",
    FlappyBird: "Flappy Bird: right pad ↑ flaps. When you crash, RS plays again and LS goes to the menu.",
    Duel: "Duel, for two players: P1 has the left pad and LS, P2 has the right pad and RS. Hold select to charge a shot, let go to fire. First to land 10 hits wins.",
    Mouse: "Mouse: right pad moves the pointer. Left pad ↑ ↓ scroll, ← is left click, → is right click. Hold LS + RS to leave.",
    Settings: "Settings: right pad ← → picks a setting and RS opens it. Then ↑ ↓ changes it and RS goes back. Choose Back to save.",
  };

  // Stands in for the console's flash memory. Falls back to memory if the browser blocks storage.
  function createStore() {
    let data = {};
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (saved && typeof saved === "object" && !Array.isArray(saved)) data = saved;
    } catch { /* nothing usable saved */ }
    function save() {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(data));
      } catch { /* keeps working until the page is closed */ }
    }
    return {
      get: (key, fallback) => (Object.hasOwn(data, key) ? data[key] : fallback),
      put(key, value) { data[key] = value; save(); },
      remove(key) { delete data[key]; save(); },
      erase() {
        data = {};
        try { localStorage.removeItem(STORE_KEY); } catch { /* nothing was saved */ }
      },
    };
  }

  // --- the pretend computer that Mouse mode is plugged into ---------------------
  function createComputer(h) {
    const COLORS = ["#b0531c", "#1f5a43", "#2458a6", "#8a2f7d"];
    const paper = h("canvas", { class: "game2-pc__paper", width: 600, height: 300 });
    const notes = h(
      "div",
      { class: "game2-pc__notes" },
      h("p", {}, "Hold left click and move to draw."),
      h("p", {}, "Right-click anywhere for a menu."),
      h("p", {}, "Scroll this list while the pointer is on it."),
      h("p", {}, "Pointer too slow? Settings → Mouse Sensitivity goes up to 10."),
      h("p", {}, "With Mouse Accel on, the pointer starts slowly and speeds up while you hold a direction."),
      h("p", {}, "Accel Rate sets how quickly it speeds up."),
      h("p", {}, "Scroll Sensitivity changes how far each scroll goes."),
      h("p", {}, "On the real console this is your own computer's pointer, over USB."),
      h("p", {}, "You reached the end!")
    );
    const clearItem = h("div", { class: "game2-pc__item" }, "Clear drawing");
    const colorItem = h("div", { class: "game2-pc__item" }, "Change color");
    const menu = h("div", { class: "game2-pc__menu", hidden: true }, clearItem, colorItem);
    const arrow = h("div", {
      class: "game2-pc__pointer",
      html: '<svg viewBox="0 0 12 18" aria-hidden="true"><path d="M1 1v14l3.5-3.2L7 17l2.2-1-2.4-5H11z" fill="#fff" stroke="#111" stroke-linejoin="round"/></svg>',
    });
    const el = h(
      "div",
      { class: "game2-pc", hidden: true, role: "img", "aria-label": "Pretend computer screen, controlled by the console's Mouse mode" },
      h("div", { class: "game2-pc__window game2-pc__window--paint" }, h("div", { class: "game2-pc__title" }, "Paint"), paper),
      h("div", { class: "game2-pc__window" }, h("div", { class: "game2-pc__title" }, "Notes"), notes),
      menu,
      arrow
    );

    const pen = paper.getContext("2d");
    let color = 0;
    let x = null; // pointer position; set the first time the computer is shown
    let y = null;
    let drawing = false;

    function isOver(target) {
      const screen = el.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const px = screen.left + el.clientLeft + x;
      const py = screen.top + el.clientTop + y;
      return px >= box.left && px < box.right && py >= box.top && py < box.bottom;
    }

    function penPosition() {
      const screen = el.getBoundingClientRect();
      const box = paper.getBoundingClientRect();
      return [
        ((screen.left + el.clientLeft + x - box.left) * paper.width) / box.width,
        ((screen.top + el.clientTop + y - box.top) * paper.height) / box.height,
      ];
    }

    function drawTo(from) {
      pen.strokeStyle = COLORS[color];
      pen.lineWidth = 6;
      pen.lineCap = "round";
      pen.beginPath();
      pen.moveTo(...from);
      pen.lineTo(...penPosition());
      pen.stroke();
    }

    function place() {
      x = Math.min(Math.max(x, 0), el.clientWidth - 1);
      y = Math.min(Math.max(y, 0), el.clientHeight - 1);
      arrow.style.transform = `translate(${x}px, ${y}px)`;
      clearItem.classList.toggle("is-over", !menu.hidden && isOver(clearItem));
      colorItem.classList.toggle("is-over", !menu.hidden && isOver(colorItem));
    }

    return {
      el,
      show(isShown) {
        if (el.hidden === !isShown) return;
        el.hidden = !isShown;
        drawing = false;
        menu.hidden = true;
        if (!isShown) return;
        if (x === null) {
          x = el.clientWidth * 0.3;
          y = el.clientHeight * 0.55;
        }
        place();
        el.scrollIntoView({ block: "nearest" });
      },
      mouse: {
        move(dx, dy) {
          const from = drawing ? penPosition() : null;
          x += dx;
          y += dy;
          place();
          if (from) drawTo(from);
        },
        scroll(amount) {
          if (isOver(notes)) notes.scrollTop -= amount * 8;
        },
        leftButton(isDown) {
          drawing = false;
          if (!isDown) return;
          if (!menu.hidden) {
            if (isOver(clearItem)) pen.clearRect(0, 0, paper.width, paper.height);
            if (isOver(colorItem)) color = (color + 1) % COLORS.length;
            menu.hidden = true;
          } else if (isOver(paper)) {
            drawing = true;
            drawTo(penPosition());
          }
        },
        rightClick() {
          if (!menu.hidden) return; // holding the button keeps clicking
          menu.hidden = false;
          menu.style.left = `${Math.min(x, el.clientWidth - menu.offsetWidth)}px`;
          menu.style.top = `${Math.min(y, el.clientHeight - menu.offsetHeight)}px`;
          place();
        },
      },
    };
  }

  // --- the console -----------------------------------------------------------------
  window.createGame2Simulator = function (h) {
    const store = createStore();
    const computer = createComputer(h);
    let oled;
    let firmware;
    let isTurned = false; // the whole console, turned upside down in your hands

    const canvas = h("canvas", { class: "game2-sim__screen", width: 128, height: 64, role: "img" });
    const context = canvas.getContext("2d");
    const image = context.createImageData(128, 64);
    const status = h("p", { class: "game2-sim__status", "aria-live": "polite" });
    const buttonEls = new Map(); // pin -> { el, key, label }

    // --- pressing buttons ---
    // A button can be held by a key and a finger at once; it's down until both let go.
    const holders = new Map([...SPOTS.keys()].map((pin) => [pin, new Set()]));

    function hold(pin, holder) {
      holders.get(pin).add(holder);
      firmware.setButton(pin, true);
      buttonEls.get(pin).el.classList.add("is-down");
    }

    function release(pin, holder) {
      const pinHolders = holders.get(pin);
      if (!pinHolders.delete(holder) || pinHolders.size) return;
      firmware.setButton(pin, false);
      buttonEls.get(pin).el.classList.remove("is-down");
    }

    function releaseAll() {
      for (const [pin, pinHolders] of holders) {
        for (const holder of [...pinHolders]) release(pin, holder);
      }
    }

    // The button that's where `pin` normally is, from where you're looking.
    const pinInSpot = (pin) => (isTurned ? OPPOSITE_PIN.get(pin) : pin);

    function makeButton(pin) {
      const key = h("span", { class: "game2-btn__cap mono", "aria-hidden": "true" });
      const label = h("span", { class: "game2-btn__label mono", "aria-hidden": "true" });
      const el = h(
        "button",
        { type: "button", tabindex: "-1", class: `game2-btn game2-btn--${SPOTS.get(pin).place}` },
        key,
        SPOTS.get(pin).place === "select" ? label : null
      );
      el.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        event.preventDefault();
        device.focus({ preventScroll: true });
        el.setPointerCapture(event.pointerId);
        hold(pin, event.pointerId);
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        el.addEventListener(type, (event) => release(pin, event.pointerId));
      }
      // Screen readers click without pointer events.
      el.addEventListener("click", (event) => {
        if (event.detail !== 0) return;
        hold(pin, "click");
        release(pin, "click");
      });
      buttonEls.set(pin, { el, key, label });
      return el;
    }

    const pad = (name, side, pins) =>
      h("div", { class: `game2-pad game2-pad--${side}`, role: "group", "aria-label": name }, pins.map(makeButton));

    const device = h(
      "div",
      {
        class: "game2-sim__device",
        tabindex: "0",
        role: "application",
        "aria-label": "Mini Game Console. Left pad: W A S D, left select: F. Right pad: arrow keys, right select: Enter.",
      },
      pad("Left pad", "left", LEFT_PAD),
      h("div", { class: "game2-sim__oled" }, canvas),
      pad("Right pad", "right", RIGHT_PAD)
    );

    const pinForCode = new Map([...SPOTS].map(([pin, spot]) => [spot.code, pin]));
    const heldKeys = new Map(); // key code -> the pin it pressed
    device.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const pin = pinForCode.get(event.code);
      if (pin === undefined) return;
      event.preventDefault(); // also stops arrow keys from scrolling the page
      if (event.repeat || heldKeys.has(event.code)) return;
      heldKeys.set(event.code, pinInSpot(pin));
      hold(pinInSpot(pin), event.code);
    });
    device.addEventListener("keyup", (event) => {
      if (!heldKeys.has(event.code)) return;
      release(heldKeys.get(event.code), event.code);
      heldKeys.delete(event.code);
    });
    device.addEventListener("contextmenu", (event) => event.preventDefault()); // long press on a phone

    function letGo() {
      heldKeys.clear();
      releaseAll();
    }
    device.addEventListener("blur", letGo);
    window.addEventListener("blur", letGo);

    // --- drawing ---
    let shownFrame = -1;
    let shownMode = "";
    let shownFlip = null;

    function labelButtons() {
      for (const [pin, { el, key, label }] of buttonEls) {
        const spot = SPOTS.get(pinInSpot(pin));
        key.textContent = spot.key;
        el.setAttribute("aria-label", spot.name);
        // LS and RS are the firmware's names, which swap sides when its flip setting is on.
        label.textContent = (firmware.isFlipped ? OPPOSITE_PIN.get(pin) : pin) === PIN.ls ? "LS" : "RS";
      }
      device.classList.toggle("is-turned", isTurned);
    }

    function render() {
      if (oled.frame !== shownFrame) {
        shownFrame = oled.frame;
        oled.pixels.forEach((isOn, i) => {
          const lit = i >= YELLOW_FROM_ROW * 128 ? YELLOW : CYAN;
          const [r, g, b] = isOn ? lit : OFF;
          image.data.set([r, g, b, 255], i * 4);
        });
        context.putImageData(image, 0, 0);
      }
      if (firmware.mode !== shownMode || firmware.isFlipped !== shownFlip) {
        shownMode = firmware.mode;
        shownFlip = firmware.isFlipped;
        const upsideDown = shownFlip !== isTurned && shownMode !== "loading";
        status.textContent = HELP[shownMode] + (upsideDown ? " The screen is upside down: use Turn around." : "");
        canvas.setAttribute("aria-label", `OLED screen: ${shownMode}`);
        computer.show(shownMode === "Mouse");
        labelButtons();
      }
    }

    // --- power ---
    function powerOn() {
      if (firmware) letGo();
      oled = window.createOledScreen();
      firmware = window.createGame2Firmware({ oled, store, mouse: computer.mouse });
      isTurned = firmware.isFlipped; // you'd pick it up the right way round
      shownFrame = -1;
      shownMode = "";
      render();
    }

    // Runs only while the console is on screen, so games wait for you.
    let animation = null;
    let lastTime = 0;
    function tick(time) {
      const elapsed = Math.min(time - lastTime, 100); // don't race to catch up after a stall
      lastTime = time;
      if (elapsed > 0) firmware.run(elapsed);
      render();
      animation = requestAnimationFrame(tick);
    }
    function setRunning(isRunning) {
      if (isRunning === (animation !== null)) return;
      if (isRunning) {
        lastTime = performance.now();
        animation = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(animation);
        animation = null;
        letGo();
      }
    }

    // --- controls under the console ---
    function control(label, action) {
      const button = h("button", { type: "button" }, label);
      button.addEventListener("click", (event) => {
        action();
        if (event.detail > 0) device.focus({ preventScroll: true }); // clicked, not typed: keys go back to the game
      });
      return button;
    }

    // A mouse can't hold two buttons at once, and leaving a game needs both selects held.
    let bothTimer = null;
    const pressBoth = control("Hold LS + RS", () => {
      clearTimeout(bothTimer);
      hold(PIN.ls, "both");
      hold(PIN.rs, "both");
      bothTimer = setTimeout(() => {
        release(PIN.ls, "both");
        release(PIN.rs, "both");
      }, 500);
    });

    const controls = h(
      "div",
      { class: "game2-sim__controls" },
      pressBoth,
      control("Turn around", () => {
        letGo();
        isTurned = !isTurned;
        shownMode = "";
        render();
      }),
      control("Restart", powerOn),
      control("Erase saves", () => {
        if (!window.confirm("Erase this simulation's high scores, settings and saved 2048 games?")) return;
        store.erase();
        powerOn();
      })
    );

    powerOn();
    new IntersectionObserver(([entry]) => setRunning(entry.isIntersecting)).observe(device);

    return h(
      "div",
      { class: "game2-sim" },
      h(
        "p",
        { class: "game2-sim__help" },
        "Press the buttons on screen, or click the console and use your keyboard: W A S D and F for the left side, arrow keys and Enter for the right."
      ),
      device,
      status,
      computer.el,
      controls,
      h(
        "p",
        { class: "game2-sim__help" },
        "This runs the console's own game code from December 20, 2026, rewritten for the browser and timed to match the real board. Games added since then aren't here yet. High scores, settings and saved 2048 games are kept in this browser. Mouse mode moves a pretend pointer, not yours."
      )
    );
  };
})();
