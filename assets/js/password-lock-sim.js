(function () {
  "use strict";

  window.createPasswordLockSimulator = function (h) {
    const menuItems = ["Clear Logs", "Export Logs", "Set RTC", "Change User PIN", "Exit Menu"];
    const clockSteps = [
      { label: "Set Year (YY):", min: 0, max: 99 },
      { label: "Set Month:", min: 1, max: 12 },
      { label: "Set Day:", min: 1, max: 31 },
      { label: "Set Hour:", min: 0, max: 23 },
      { label: "Set Min:", min: 0, max: 59 },
      { label: "Set Sec:", min: 0, max: 59 },
    ];
    let userPin = "1111";
    const adminPin = "0000";
    let mode = "user";
    let input = "";
    let newPin = "";
    let showPin = false;
    let attempts = 0;
    let lockedOut = false;
    let adminFromLockout = false;
    let menuIndex = 0;
    let latchUnlocked = false;
    let doorOpen = false;
    let openedSinceUnlock = false;
    let clockOffset = 0;
    let clockValues = [];
    let logs = [];
    let messageTimer = null;

    const line1 = h("div", {});
    const line2 = h("div", {});
    const display = h("div", { class: "lock-sim__display", role: "status", "aria-live": "polite", "aria-label": "Lock display" }, line1, line2);
    const indicator = h("span", { class: "lock-sim__indicator" });
    const status = h("p", { class: "lock-sim__status", "aria-live": "polite" });
    const doorButton = h("button", { type: "button" }, "Open door");
    const exportOutput = h("pre", { class: "lock-sim__logs", hidden: true });

    function render() {
      let title = lockedOut ? "LOCKOUT" : "Enter Password:";
      let second = showPin ? input : "*".repeat(input.length);
      if (mode === "admin") title = "Admin PIN:";
      else if (mode === "menu") {
        title = `> ${menuItems[menuIndex]}`;
        second = `  ${menuItems[(menuIndex + 1) % menuItems.length]}`;
      } else if (mode === "confirm-clear") {
        title = "Confirm Clear?";
        second = "A=YES  C=NO";
      } else if (mode === "new-pin") title = "New User PIN:";
      else if (mode === "confirm-pin") title = "Confirm PIN:";
      else if (mode === "clock") {
        title = clockValues.length === clockSteps.length ? "Press # to Save" : clockSteps[clockValues.length].label;
        second = input;
      }
      line1.textContent = title;
      line2.textContent = second || "\u00a0";
      indicator.className = `lock-sim__indicator ${lockedOut ? "is-locked-out" : latchUnlocked ? "is-unlocked" : ""}`;
      status.textContent = `${lockedOut ? "Keypad locked out" : "Keypad ready"} · Latch ${latchUnlocked ? "unlocked" : "locked"} · Door ${doorOpen ? "open" : "closed"}`;
      doorButton.textContent = doorOpen ? "Close door" : "Open door";
    }

    function message(text) {
      clearTimeout(messageTimer);
      render();
      line1.textContent = text;
      line2.textContent = "\u00a0";
      messageTimer = setTimeout(render, 2000);
    }

    function logEvent(type) {
      logs.push(`${new Date(Date.now() + clockOffset).toLocaleString()}  ${type}`);
      if (logs.length > 25) logs.shift();
    }

    function unlock() {
      latchUnlocked = true;
      openedSinceUnlock = doorOpen;
    }

    function press(key) {
      clearTimeout(messageTimer);
      if (key === "D") {
        mode = "user";
        input = "";
        newPin = "";
        render();
        return;
      }
      if (mode === "confirm-clear") {
        if (key === "A") {
          logs = [];
          exportOutput.hidden = true;
          mode = "menu";
          message("Logs Cleared");
        } else if (key === "C") {
          mode = "menu";
          message("Cancelled");
        } else render();
        return;
      }
      if (key === "A" && mode === "user") {
        adminFromLockout = lockedOut;
        mode = "admin";
        input = "";
        render();
        return;
      }
      if ((lockedOut && mode !== "admin") || mode === "menu") {
        render();
        return;
      }
      if (/^[0-9]$/.test(key)) input = (input + key).slice(0, mode === "clock" ? 2 : 4);
      else if (key === "C") input = "";
      else if (key === "*" && mode !== "clock") showPin = !showPin;
      else if (key === "#") {
        if (mode === "user") {
          if (input === userPin) {
            attempts = 0;
            unlock();
            input = "";
            message("Access Granted");
          } else {
            attempts++;
            input = "";
            if (attempts >= 3) {
              lockedOut = true;
              logEvent("LOCKOUT");
              message("LOCKOUT");
            } else message("Access Denied");
          }
          return;
        }
        if (mode === "admin") {
          if (input === adminPin) {
            lockedOut = false;
            attempts = 0;
            unlock();
            mode = adminFromLockout ? "user" : "menu";
            menuIndex = 0;
            input = "";
            render();
          } else {
            logEvent("ADMIN_FAIL");
            mode = "user";
            input = "";
            message("BAD ADMIN PIN");
          }
          return;
        }
        if (mode === "new-pin") {
          if (input.length !== 4) {
            input = "";
            message("Need 4 digits");
          } else {
            newPin = input;
            input = "";
            mode = "confirm-pin";
            render();
          }
          return;
        }
        if (mode === "confirm-pin") {
          const matches = input === newPin;
          if (matches) userPin = newPin;
          input = "";
          newPin = "";
          mode = "menu";
          message(matches ? "PIN Saved" : "PIN Mismatch");
          return;
        }
        if (mode === "clock") {
          if (clockValues.length === clockSteps.length) {
            const [year, month, day, hour, minute, second] = clockValues;
            const date = new Date(2000 + year, month - 1, day, hour, minute, second);
            if (date.getFullYear() !== 2000 + year || date.getMonth() !== month - 1 || date.getDate() !== day) {
              clockValues = [];
              input = "";
              message("Invalid date");
              return;
            }
            clockOffset = date.getTime() - Date.now();
            mode = "menu";
            message("RTC SET OK");
          } else {
            const step = clockSteps[clockValues.length];
            const value = Number(input);
            if (!input || value < step.min || value > step.max) {
              input = "";
              message("Invalid value");
              return;
            }
            clockValues.push(value);
            input = "";
            render();
          }
          return;
        }
      }
      render();
    }

    const keypad = h("div", { class: "lock-sim__keypad", role: "group", "aria-label": "Password lock keypad" });
    for (const key of ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"]) {
      const button = h("button", { type: "button", "aria-label": `Key ${key}` }, key);
      button.addEventListener("click", () => press(key));
      keypad.append(button);
    }

    function menuButton(label, action) {
      const button = h("button", { type: "button" }, label);
      button.addEventListener("click", () => {
        if (mode !== "menu") {
          message("Open admin menu");
          return;
        }
        clearTimeout(messageTimer);
        action();
      });
      return button;
    }

    const controls = h(
      "div",
      { class: "lock-sim__controls" },
      h("span", {}, "Virtual joystick:"),
      menuButton("Previous", () => { menuIndex = (menuIndex + menuItems.length - 1) % menuItems.length; render(); }),
      menuButton("Next", () => { menuIndex = (menuIndex + 1) % menuItems.length; render(); }),
      menuButton("Select", () => {
        if (menuIndex === 0) mode = "confirm-clear";
        else if (menuIndex === 1) {
          exportOutput.hidden = false;
          exportOutput.textContent = logs.length ? logs.join("\n") : "No logs to export.";
          message("EXPORTING... DONE");
          return;
        } else if (menuIndex === 2) {
          clockValues = [];
          mode = "clock";
        } else if (menuIndex === 3) mode = "new-pin";
        else mode = "user";
        input = "";
        render();
      })
    );
    doorButton.addEventListener("click", () => {
      doorOpen = !doorOpen;
      if (latchUnlocked && doorOpen) openedSinceUnlock = true;
      if (latchUnlocked && !doorOpen && openedSinceUnlock) latchUnlocked = false;
      render();
    });
    const insideButton = h("button", { type: "button" }, "Inside unlock");
    insideButton.addEventListener("click", () => { unlock(); message("Inside unlock"); });
    const panel = h(
      "div",
      { class: "lock-sim", tabindex: "0", "aria-label": "Password lock simulation" },
      h("p", { class: "lock-sim__help" }, "Demo user PIN: 1111 · Admin PIN: 0000. Press # to submit, C to clear, * to show or hide digits, and D to cancel. A opens admin (hold A on the device)."),
      h("div", { class: "lock-sim__device" }, display, keypad),
      h("div", { class: "lock-sim__state" }, indicator, status),
      h("div", { class: "lock-sim__controls" }, doorButton, insideButton),
      controls,
      exportOutput,
      h("p", { class: "lock-sim__help" }, "Browser-only demonstration: changes and logs reset on reload. The latch, door, clock and joystick are virtual; the physical servo and joystick are currently disconnected. Sound and keypad spam protection are not simulated.")
    );
    panel.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const key = event.key.toUpperCase();
      if (!/^[0-9A-D*#]$/.test(key)) return;
      event.preventDefault();
      press(key);
    });
    render();
    return panel;
  };
})();
