/*
 * game2.ino (https://github.com/gokevinsu/game2) ported to JavaScript, as of
 * commit ac39737 (December 20, 2026) plus the Duel select-button fix.
 *
 * Functions keep their firmware names and order, so when the sketch changes,
 * make the same change here. What's different from the sketch:
 *   - Time is simulated. delay() and redrawing the OLED move the clock forward
 *     by as long as they take on the board, because the games' speed depends on it.
 *   - Settings, high scores and 2048 games go to `store` instead of flash. Writes
 *     to it can't fail halfway, so the sketch's storage-error screens are left out.
 *   - A quick tap counts until the firmware next checks that button (see TAP_MS).
 */
(function () {
  "use strict";

  // Button pins, as in the sketch: right/left pad, then up/down/left/right/select.
  const PINS = { ru: 12, rd: 10, rl: 11, rr: 13, rs: 9, lu: 5, ld: 7, ll: 4, lr: 6, ls: 15 };
  const { ru, rd, rl, rr, rs, lu, ld, ll, lr, ls } = PINS;

  // The button you'd be touching in the same spot if the console were turned upside down.
  const OPPOSITE_PIN = new Map([
    [ru, ld], [rd, lu], [rl, lr], [rr, ll], [rs, ls],
    [lu, rd], [ld, ru], [ll, rr], [lr, rl], [ls, rs],
  ]);

  // Sending one frame to the OLED: about 1,060 bytes at 400 kHz, 9 bits each.
  const DISPLAY_MS = 24;
  // The menu only checks its buttons about six times a second, so a fast click
  // could fall between two checks. A tap waits this long to be noticed.
  const TAP_MS = 250;

  const WHITE = 1;
  const BLACK = 0;

  const modes = ["menu", "DinoGame", "2048", "FlappyBird", "Duel", "Mouse", "Settings"];

  /*
   * oled:    from createOledScreen()
   * store:   { get(key, fallback), put(key, value), remove(key) }
   * mouse:   { move(dx, dy), scroll(amount), leftButton(isDown), rightClick() }
   * random01: like Math.random
   */
  function createGame2Firmware({ oled: display, store, mouse, random01 = Math.random }) {
    // --- board -----------------------------------------------------------------
    let clock = 0;
    const millis = () => Math.floor(clock);
    const delay = (ms) => { clock += ms; };
    const random = (min, max) => min + Math.floor(random01() * (max - min)); // max not included

    function showDisplay() {
      display.display();
      clock += DISPLAY_MS;
    }

    const heldPins = new Set();
    const unseenPins = new Set(); // pressed, but not checked by the firmware yet
    const tappedPins = new Map(); // let go before being checked: pin -> when
    const checkedPins = new Set(); // checked during this loop()

    function setButton(pin, isDown) {
      if (isDown === heldPins.has(pin)) return;
      if (isDown) {
        heldPins.add(pin);
        unseenPins.add(pin);
        tappedPins.delete(pin);
      } else {
        heldPins.delete(pin);
        if (unseenPins.delete(pin)) tappedPins.set(pin, clock);
      }
    }

    function forgetCheckedTaps() {
      for (const pin of checkedPins) {
        unseenPins.delete(pin);
        tappedPins.delete(pin);
      }
      checkedPins.clear();
      for (const [pin, releasedAt] of tappedPins) {
        if (clock - releasedAt >= TAP_MS) tappedPins.delete(pin);
      }
    }

    // --- settings and saves ------------------------------------------------------
    let mouseSensitivity = 5;
    let scrollSensitivity = 1;
    let mouseAccelerationEnabled = false;
    let mouseAccelerationRate = 5;
    let orientationFlipped = false;
    let settingsDirty = false;
    let highScoresDirty = false;
    let flappyHighScore = 0;
    let dinoHighScore = 0;
    let game2048BestScore = 0;
    const max2048Saves = 8;
    const no2048SaveSlot = 255;
    const save2048Key = (slot) => `2048S${slot}`;
    const last2048GameKey = "2048Last";
    const last2048SlotKey = "2048LastSlot";
    let saved2048Count = 0;

    function storedInt(key, fallback, min, max) {
      const value = store.get(key, fallback);
      return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
    }

    function loadSettingsFromNVS() {
      const maxScore = 0xffffffff;
      mouseSensitivity = storedInt("mouseSens", 5, 1, 10);
      scrollSensitivity = storedInt("scrollSens", 1, 1, 10);
      mouseAccelerationEnabled = store.get("mouseAccel", false) === true;
      mouseAccelerationRate = storedInt("mouseAccelRate", 5, 1, 10);
      orientationFlipped = store.get("flipOrient", false) === true;
      flappyHighScore = storedInt("flappyHigh", 0, 0, maxScore);
      dinoHighScore = storedInt("dinoHigh", 0, 0, maxScore);
      game2048BestScore = storedInt("2048BestTile", 0, 0, maxScore);
      saved2048Count = storedInt("2048Slots", 0, 0, max2048Saves);
    }

    function saveSettingsToNVS() {
      store.put("mouseSens", mouseSensitivity);
      store.put("scrollSens", scrollSensitivity);
      store.put("mouseAccel", mouseAccelerationEnabled);
      store.put("mouseAccelRate", mouseAccelerationRate);
      store.put("flipOrient", orientationFlipped);
      store.put("flappyHigh", flappyHighScore);
      store.put("dinoHigh", dinoHighScore);
      store.put("2048BestTile", game2048BestScore);
      settingsDirty = false;
      highScoresDirty = false;
    }

    // True while the button is held (the sketch's readButton(pin) == LOW).
    function pressed(pin) {
      const wired = orientationFlipped ? OPPOSITE_PIN.get(pin) : pin;
      checkedPins.add(wired);
      return heldPins.has(wired) || tappedPins.has(wired);
    }

    let cnt = 0;

    // --- flappy bird: drawing ------------------------------------------------------
    let flappyStarted = false;
    let flappyGameOver = false;
    let flappyPaused = false;
    let flappyBirdY = 0;
    let flappyBirdVy = 0;
    let flappyScore = 0;
    let flappyPipesPassed = 0;
    let flappyLastFrame = 0;
    let flappyPauseUntil = 0;
    let flappyPipes = [];

    function startFlappyGame() {
      flappyStarted = true;
      flappyGameOver = false;
      flappyBirdY = 0;
      flappyBirdVy = 0;
      flappyScore = 0;
      flappyPipesPassed = 0;
      flappyLastFrame = millis();
      flappyPaused = true;
      flappyPauseUntil = millis() + 1400;
      flappyPipes = [0, 1, 2].map((i) => ({ x: 90 + i * 58, gapY: random(4, 19), gapHeight: 36 }));
    }

    function flappyCollides(pipe) {
      const birdLeft = 20;
      const birdRight = 28;
      const birdTop = flappyBirdY;
      const birdBottom = flappyBirdY + 8;
      if (birdRight >= pipe.x && birdLeft <= pipe.x + 6) {
        if (birdTop < pipe.gapY || birdBottom > pipe.gapY + pipe.gapHeight) return true;
      }
      return birdBottom >= 54;
    }

    function drawFlappyBird() {
      const y = flappyBirdY;
      const wingsUp = Math.floor(millis() / 120) % 2 === 0;
      if (wingsUp) {
        display.fillTriangle(20, y + 4, 23, y, 26, y + 4, WHITE);
        display.drawLine(22, y + 4, 23, y + 2, BLACK);
      } else {
        display.fillTriangle(20, y + 4, 23, y + 8, 26, y + 4, WHITE);
        display.drawLine(22, y + 4, 23, y + 6, BLACK);
      }
      display.fillTriangle(20, y + 4, 17, y + 2, 18, y + 6, WHITE);
      display.fillRoundRect(19, y + 3, 9, 5, 2, WHITE);
      display.fillCircle(26, y + 3, 3, WHITE);
      display.drawPixel(27, y + 2, BLACK);
      display.fillTriangle(28, y + 3, 31, y + 4, 28, y + 5, WHITE);
    }

    function printAt(x, y, text) {
      display.setCursor(x, y);
      display.print(text);
    }

    function drawFlappyGame(showPausePrompt = false) {
      display.clearDisplay();
      display.drawLine(0, 54, 127, 54, WHITE);
      for (const { x, gapY, gapHeight } of flappyPipes) {
        display.fillRect(x, 0, 6, gapY, WHITE);
        const lowerPipeY = gapY + gapHeight;
        if (lowerPipeY < 54) display.fillRect(x, lowerPipeY, 6, 54 - lowerPipeY, WHITE);
      }
      drawFlappyBird();
      display.setTextSize(1);
      display.setTextColor(WHITE);
      printAt(2, 56, `Score:${flappyScore}`);
      printAt(72, 56, `Hi:${flappyHighScore}`);
      if (showPausePrompt) printAt(24, 18, "Ready?");
      showDisplay();
    }

    function drawFlappyGameOver() {
      display.clearDisplay();
      display.setTextSize(2);
      display.setTextColor(WHITE);
      printAt(20, 10, "OVER");
      display.setTextSize(1);
      printAt(10, 34, `Score:${flappyScore}`);
      printAt(10, 46, "RS=Retry  LS=Menu");
      showDisplay();
    }

    // --- menu and settings -----------------------------------------------------------
    let mode = 0;
    let waitForMenuRelease = false;
    const viewingModes = modes.slice(1);
    let viewingMode = 0;
    let settingsOption = 0;
    let waitForSettingsRelease = false;
    const viewingSettingsOptions = [
      "Mouse Sensitivity", "Scroll Sensitivity", "Mouse Accel", "Accel Rate", "Flip Screen & Buttons", "Back",
    ];
    let viewingSettingsOption = 0;

    function returnToSettings() {
      settingsOption = 0;
      waitForSettingsRelease = true;
    }

    function changeMouseSensitivity() {
      if (pressed(ru)) {
        mouseSensitivity = Math.min(mouseSensitivity + 1, 10);
        settingsDirty = true;
      }
      if (pressed(rd)) {
        mouseSensitivity = Math.max(mouseSensitivity - 1, 1);
        settingsDirty = true;
      }
      if (pressed(rs)) returnToSettings();
      printCenteredText(`Mouse Sensitivity: ${mouseSensitivity}`, 1);
    }

    function changeScrollSensitivity() {
      if (pressed(ru)) {
        scrollSensitivity = Math.min(scrollSensitivity + 1, 10);
        settingsDirty = true;
      }
      if (pressed(rd)) {
        scrollSensitivity = Math.max(scrollSensitivity - 1, 1);
        settingsDirty = true;
      }
      if (pressed(rs)) returnToSettings();
      printCenteredText(`Scroll Sensitivity: ${scrollSensitivity}`, 1);
    }

    function changeMouseAcceleration() {
      if (pressed(ru)) {
        mouseAccelerationEnabled = true;
        settingsDirty = true;
      }
      if (pressed(rd)) {
        mouseAccelerationEnabled = false;
        settingsDirty = true;
      }
      if (pressed(rs)) returnToSettings();
      printCenteredText(`Acceleration: ${mouseAccelerationEnabled ? "On" : "Off"}`, 1);
    }

    function changeMouseAccelerationRate() {
      if (pressed(ru) && mouseAccelerationRate < 10) {
        mouseAccelerationRate++;
        settingsDirty = true;
      }
      if (pressed(rd) && mouseAccelerationRate > 1) {
        mouseAccelerationRate--;
        settingsDirty = true;
      }
      if (pressed(rs)) returnToSettings();
      printCenteredText(`Accel Rate: ${mouseAccelerationRate}`, 1);
    }

    function changeOrientation() {
      const upPressed = pressed(ru);
      const downPressed = pressed(rd);
      const confirmPressed = pressed(rs);
      if (upPressed) {
        orientationFlipped = true;
        settingsDirty = true;
      }
      if (downPressed) {
        orientationFlipped = false;
        settingsDirty = true;
      }
      display.setFlipped(orientationFlipped);
      if (confirmPressed) returnToSettings();
      printCenteredText(`Flip: ${orientationFlipped ? "On" : "Off"}`, 1);
    }

    function back() {
      if (settingsDirty) saveSettingsToNVS();
      mode = 0;
      settingsOption = 0;
      waitForMenuRelease = true;
    }

    const settingsFunctionList = [
      changeMouseSensitivity,
      changeScrollSensitivity,
      changeMouseAcceleration,
      changeMouseAccelerationRate,
      changeOrientation,
      back,
    ];

    // --- dino game ---------------------------------------------------------------------
    const dinoBitmap = [
      0x00, 0xfc, 0x01, 0xfe, 0x01, 0xbe, 0x01, 0xfe,
      0x01, 0xf0, 0x01, 0xfc, 0x83, 0xe0, 0x87, 0xf8,
      0xcf, 0xe8, 0xff, 0xe0, 0x7f, 0xc0, 0x3f, 0x80,
      0x1d, 0x80, 0x18, 0x80, 0x10, 0x80, 0x18, 0xc0,
    ];
    const pteroUpBitmap = [
      0x0c, 0x00, 0x0e, 0x00, 0x0f, 0x00, 0x0f, 0x80,
      0x1f, 0x80, 0x3f, 0x80, 0x7f, 0xc0, 0xff, 0xf0,
      0x3f, 0xf8, 0x0f, 0xfc, 0x03, 0xfc, 0x00, 0x7e,
      0x00, 0x1c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];
    const pteroDownBitmap = [
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x18, 0x00, 0x3c, 0x00, 0x7e, 0x00, 0xff, 0xf0,
      0x3f, 0xf8, 0x0f, 0xfc, 0x03, 0xfc, 0x03, 0xee,
      0x03, 0xc0, 0x03, 0x80, 0x03, 0x00, 0x02, 0x00,
    ];
    const dinoGroundY = 54;
    const dinoX = 10;
    const dinoWidth = 16;
    const dinoHeight = 16;
    const dinoDuckHeight = 9;
    const dinoFlyerWidth = 16;
    const dinoFlyerHeight = 16;
    const dinoObstacleSlots = 3;
    const float = Math.fround; // the sketch's jump maths uses 32-bit floats
    let dinoObstacles = [];
    let dinoStarted = false;
    let dinoGameOver = false;
    let dinoY = dinoGroundY - dinoHeight;
    let dinoVy = 0;
    let dinoJumpScale = 1;
    let dinoScore = 0;
    let dinoWavesPassed = 0;
    let dinoJumpWasPressed = false;
    let dinoDucking = false;
    let dinoLastFrame = 0;
    let dinoExitHoldStart = 0;

    function spawnDinoObstacle(x) {
      if (random(0, 4) === 0) {
        return { x, hasFlyingDino: true, flyingDinoY: dinoGroundY - random(25, 30), cacti: [] };
      }
      const cactusCount = random(1, 4);
      const cacti = [];
      let offset = 0;
      for (let i = 0; i < cactusCount; i++) {
        const width = random(7, 10);
        const height = random(12, 21);
        cacti.push({ offset, width, height });
        offset += width + random(2, 5);
      }
      return { x, hasFlyingDino: false, flyingDinoY: 0, cacti };
    }

    function dinoObstacleWidth(obstacle) {
      if (obstacle.hasFlyingDino) return dinoFlyerWidth;
      const lastCactus = obstacle.cacti[obstacle.cacti.length - 1];
      return lastCactus.offset + lastCactus.width;
    }

    function dinoObstacleSpeed() {
      return Math.min(4 + Math.floor(dinoWavesPassed / 8), 7);
    }

    function spawnInitialDinoObstacles() {
      dinoObstacles = [];
      let nextX = 128;
      for (let i = 0; i < dinoObstacleSlots; i++) {
        const obstacle = spawnDinoObstacle(nextX);
        dinoObstacles.push(obstacle);
        nextX += dinoObstacleWidth(obstacle) + dinoObstacleSpeed() * random(12, 29);
      }
    }

    function startDinoGame() {
      dinoStarted = true;
      dinoGameOver = false;
      dinoY = dinoGroundY - dinoHeight;
      dinoVy = 0;
      dinoJumpScale = 1;
      dinoDucking = false;
      dinoScore = 0;
      dinoWavesPassed = 0;
      spawnInitialDinoObstacles();
      dinoJumpWasPressed = pressed(ru);
      dinoLastFrame = millis();
    }

    function drawDinoCactus(cactusX, { width, height }) {
      const cactusTop = dinoGroundY - height;
      const trunkWidth = Math.floor(width / 3);
      const trunkX = cactusX + Math.floor((width - trunkWidth) / 2);
      display.fillRect(trunkX, cactusTop, trunkWidth, height, WHITE);
      const branchY = cactusTop + Math.floor(height / 2);
      display.fillRect(cactusX, branchY, trunkX - cactusX + trunkWidth, 2, WHITE);
      display.fillRect(cactusX, branchY - 3, 2, 5, WHITE);
      const rightBranchX = trunkX + trunkWidth - 1;
      const rightBranchY = cactusTop + Math.floor(height / 3);
      display.fillRect(rightBranchX, rightBranchY, cactusX + width - rightBranchX, 2, WHITE);
      display.fillRect(cactusX + width - 2, rightBranchY - 3, 2, 5, WHITE);
    }

    function drawDinoScene() {
      display.clearDisplay();
      display.drawLine(0, dinoGroundY, 127, dinoGroundY, WHITE);

      for (const obstacle of dinoObstacles) {
        if (obstacle.hasFlyingDino) {
          const pteroBitmap = Math.floor(millis() / 120) % 2 === 0 ? pteroUpBitmap : pteroDownBitmap;
          display.drawBitmap(obstacle.x, obstacle.flyingDinoY, pteroBitmap, dinoFlyerWidth, dinoFlyerHeight, WHITE);
        }
        for (const cactus of obstacle.cacti) drawDinoCactus(obstacle.x + cactus.offset, cactus);
      }

      if (dinoDucking) {
        const duckY = dinoGroundY - dinoDuckHeight;
        display.fillTriangle(dinoX + 5, duckY + 5, dinoX, duckY + 3, dinoX + 2, duckY + 8, WHITE);
        display.fillRoundRect(dinoX + 3, duckY + 3, 11, 6, 2, WHITE);
        display.fillRoundRect(dinoX + 9, duckY, 6, 6, 2, WHITE);
        display.fillRect(dinoX + 13, duckY + 2, 3, 3, WHITE);
        display.drawPixel(dinoX + 13, duckY + 1, BLACK);
      } else {
        display.drawBitmap(dinoX, Math.trunc(dinoY), dinoBitmap, dinoWidth, dinoHeight, WHITE);
      }

      display.setTextSize(1);
      display.setTextColor(WHITE);
      printAt(2, 56, `Score:${dinoScore}`);
      printAt(72, 56, `Hi:${dinoHighScore}`);
      showDisplay();
    }

    function drawDinoGameOver() {
      display.clearDisplay();
      display.setTextSize(2);
      display.setTextColor(WHITE);
      printAt(8, 8, "GAME OVER");
      display.setTextSize(1);
      printAt(10, 32, `Score:${dinoScore}`);
      printAt(10, 40, `Hi:${dinoHighScore}`);
      printAt(10, 52, "RS=Retry LS=Menu");
      showDisplay();
    }

    function dinoCollides() {
      const playerTop = dinoDucking ? dinoGroundY - dinoDuckHeight : dinoY;
      const playerBottom = dinoDucking ? dinoGroundY : float(dinoY + dinoHeight);
      const playerRight = dinoX + dinoWidth;
      for (const obstacle of dinoObstacles) {
        if (obstacle.hasFlyingDino) {
          const overlapsHorizontally = playerRight > obstacle.x && dinoX < obstacle.x + dinoFlyerWidth;
          const overlapsVertically =
            playerBottom > obstacle.flyingDinoY && playerTop < obstacle.flyingDinoY + dinoFlyerHeight;
          if (overlapsHorizontally && overlapsVertically) return true;
        }
        for (const cactus of obstacle.cacti) {
          const cactusX = obstacle.x + cactus.offset;
          const overlapsHorizontally = playerRight > cactusX && dinoX < cactusX + cactus.width;
          if (overlapsHorizontally && playerBottom > dinoGroundY - cactus.height) return true;
        }
      }
      return false;
    }

    function DinoGame() {
      if (!dinoStarted) startDinoGame();

      if (dinoGameOver) {
        if (highScoresDirty) saveSettingsToNVS();
        drawDinoGameOver();
        if (pressed(rs)) {
          startDinoGame();
          delay(200);
        }
        if (pressed(ls)) {
          mode = 0;
          viewingMode = 0;
          dinoStarted = false;
          waitForMenuRelease = true;
          delay(200);
        }
        return;
      }

      const rsPressed = pressed(rs);
      const lsPressed = pressed(ls);
      if (rsPressed && lsPressed) {
        if (dinoExitHoldStart === 0) dinoExitHoldStart = millis();
        if (millis() - dinoExitHoldStart > 300) {
          if (highScoresDirty) saveSettingsToNVS();
          mode = 0;
          viewingMode = 0;
          dinoStarted = false;
          waitForMenuRelease = true;
          dinoExitHoldStart = 0;
          return;
        }
      } else {
        dinoExitHoldStart = 0;
      }

      const now = millis();
      if (now - dinoLastFrame > 50) {
        dinoLastFrame = now;
        const jumpPressed = pressed(ru);
        const onGround = dinoY === dinoGroundY - dinoHeight;
        dinoDucking = pressed(rd) && onGround;
        if (jumpPressed && !dinoJumpWasPressed && onGround && !dinoDucking) {
          dinoJumpScale = float(dinoObstacleSpeed() / 4);
          dinoVy = float(float(-7.3) * dinoJumpScale);
        }
        dinoJumpWasPressed = jumpPressed;

        const gravityScale = float(dinoJumpScale * dinoJumpScale);
        dinoVy = float(dinoVy + float(float(dinoVy < 0 ? 0.65 : 0.75) * gravityScale));
        dinoY = float(dinoY + dinoVy);
        if (dinoY >= dinoGroundY - dinoHeight) {
          dinoY = dinoGroundY - dinoHeight;
          dinoVy = 0;
          dinoJumpScale = 1;
        }

        const obstacleSpeed = dinoObstacleSpeed();
        dinoScore += obstacleSpeed;
        if (dinoScore > dinoHighScore) {
          dinoHighScore = dinoScore;
          highScoresDirty = true;
        }
        for (let i = 0; i < dinoObstacleSlots; i++) {
          const obstacle = dinoObstacles[i];
          obstacle.x -= obstacleSpeed;
          if (obstacle.x + dinoObstacleWidth(obstacle) < 0) {
            dinoWavesPassed++;
            let farthestRight = 128;
            dinoObstacles.forEach((other, j) => {
              if (j !== i) farthestRight = Math.max(farthestRight, other.x + dinoObstacleWidth(other));
            });
            const nextX = farthestRight + dinoObstacleSpeed() * random(12, 29);
            dinoObstacles[i] = spawnDinoObstacle(nextX);
          }
        }
        if (dinoCollides()) dinoGameOver = true;
      }
      drawDinoScene();
    }

    // --- 2048 ----------------------------------------------------------------------------
    const board2048Size = 4;
    const board2048X = 5;
    const board2048Y = 10;
    const board2048CellWidth = 28;
    const board2048CellHeight = 12;
    const board2048Gap = 2;
    let board2048 = Array(16).fill(0); // row by row
    let score2048 = 0;
    let game2048Started = false;
    let game2048Over = false;
    let game2048WasPressed = [false, false, false, false]; // up, down, left, right
    let game2048MenuOpen = false;
    let game2048MenuWaitRelease = false;
    let game2048ChordWasPressed = false;
    let game2048MenuWasPressed = [false, false, false, false, false, false]; // + select, back
    let game2048MovesSinceAutoSave = 0;
    let game2048LastAutoSaveScore = 0;
    let game2048ActiveSaveSlot = no2048SaveSlot;
    let game2048MenuPage = 0;
    let game2048MenuSelection = 0;
    let game2048MenuFirstVisible = 0;
    let game2048SavedSlotNumber = 0;
    let game2048SaveNoticeStarted = 0;
    let game2048NeedsTile8 = false;

    const readRightPad = () => [pressed(ru), pressed(rd), pressed(rl), pressed(rr)];

    function spawn2048Tile() {
      const empty = [];
      board2048.forEach((value, i) => { if (value === 0) empty.push(i); });
      if (empty.length === 0) return;
      const index = random(0, empty.length);
      board2048[empty[index]] = random(0, 10) === 0 ? 4 : 2;
    }

    function update2048Score() {
      score2048 = Math.max(...board2048);
      if (score2048 > game2048BestScore) {
        game2048BestScore = score2048;
        highScoresDirty = true;
        saveSettingsToNVS();
      }
    }

    function start2048Game() {
      board2048 = Array(16).fill(0);
      score2048 = 0;
      game2048Over = false;
      game2048Started = true;
      game2048ActiveSaveSlot = no2048SaveSlot;
      spawn2048Tile();
      spawn2048Tile();
      update2048Score();
      game2048MovesSinceAutoSave = 0;
      game2048LastAutoSaveScore = score2048;
      game2048WasPressed = readRightPad();
    }

    function collapse2048Line(input) {
      const compact = input.filter((value) => value !== 0);
      const output = [];
      for (let i = 0; i < compact.length; i++) {
        let value = compact[i];
        if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
          value *= 2;
          i++;
        }
        output.push(value);
      }
      while (output.length < board2048Size) output.push(0);
      return output;
    }

    function board2048HasMoves() {
      return board2048.some((value, i) => {
        const row = Math.floor(i / board2048Size);
        const column = i % board2048Size;
        return (
          value === 0 ||
          (row + 1 < board2048Size && value === board2048[i + board2048Size]) ||
          (column + 1 < board2048Size && value === board2048[i + 1])
        );
      });
    }

    // direction: 0 up, 1 down, 2 left, 3 right
    function move2048(direction) {
      let moved = false;
      for (let line = 0; line < board2048Size; line++) {
        const cells = [0, 1, 2, 3].map((position) => {
          const along = direction % 2 === 0 ? position : board2048Size - 1 - position;
          return direction < 2 ? along * board2048Size + line : line * board2048Size + along;
        });
        const output = collapse2048Line(cells.map((cell) => board2048[cell]));
        cells.forEach((cell, position) => {
          if (board2048[cell] !== output[position]) moved = true;
          board2048[cell] = output[position];
        });
      }
      if (!moved) return false;
      spawn2048Tile();
      update2048Score();
      game2048Over = !board2048HasMoves();
      return true;
    }

    function draw2048Board() {
      display.clearDisplay();
      display.setTextSize(1);
      display.setTextColor(WHITE);
      printAt(2, 0, `S:${score2048}`);
      printAt(68, 0, `B:${game2048BestScore}`);
      board2048.forEach((value, i) => {
        const x = board2048X + (i % board2048Size) * (board2048CellWidth + board2048Gap);
        const y = board2048Y + Math.floor(i / board2048Size) * (board2048CellHeight + board2048Gap);
        if (value === 0) {
          display.drawRoundRect(x, y, board2048CellWidth, board2048CellHeight, 2, WHITE);
          return;
        }
        display.fillRoundRect(x, y, board2048CellWidth, board2048CellHeight, 2, WHITE);
        display.setTextColor(BLACK);
        if (value < 10000) {
          const textWidth = String(value).length * 6;
          printAt(x + (board2048CellWidth - textWidth) / 2, y + 2, value);
        } else {
          printAt(x + 5, y + 2, `${Math.floor(value / 1000)}k`);
        }
        display.setTextColor(WHITE);
      });
      showDisplay();
    }

    function draw2048GameOver() {
      display.clearDisplay();
      display.setTextColor(WHITE);
      display.setTextSize(2);
      printAt(20, 8, "NO MOVES");
      display.setTextSize(1);
      printAt(10, 32, `Score:${score2048}`);
      printAt(10, 40, `Best:${game2048BestScore}`);
      printAt(10, 52, "RS=Retry RS+LS=Menu");
      showDisplay();
    }

    function current2048Save() {
      return { tiles: [...board2048], highestTile: score2048, gameOver: game2048Over };
    }

    function read2048Save(key) {
      const save = store.get(key, null);
      const isValid =
        save &&
        Array.isArray(save.tiles) &&
        save.tiles.length === 16 &&
        save.tiles.every((tile) => tile === 0 || (Number.isInteger(tile) && tile >= 2 && tile <= 131072)) &&
        Math.max(...save.tiles) >= 8 &&
        typeof save.gameOver === "boolean";
      return isValid ? save : null;
    }

    function storeLast2048Game() {
      store.put(last2048GameKey, current2048Save());
      store.put(last2048SlotKey, game2048ActiveSaveSlot);
    }

    function save2048Game(overwriteOldest) {
      if (score2048 < 8) return false;
      let targetSlot = game2048ActiveSaveSlot;
      if (targetSlot >= saved2048Count) {
        if (saved2048Count < max2048Saves) {
          targetSlot = saved2048Count;
          saved2048Count++;
          store.put("2048Slots", saved2048Count);
        } else if (overwriteOldest) {
          for (let i = 0; i + 1 < max2048Saves; i++) store.put(save2048Key(i), store.get(save2048Key(i + 1), null));
          targetSlot = max2048Saves - 1;
        } else {
          return false;
        }
      }
      store.put(save2048Key(targetSlot), current2048Save());
      game2048ActiveSaveSlot = targetSlot;
      storeLast2048Game();
      return true;
    }

    function save2048AutoCheckpoint() {
      if (score2048 < 8) return;
      storeLast2048Game();
      game2048MovesSinceAutoSave = 0;
      game2048LastAutoSaveScore = score2048;
    }

    function record2048Move() {
      if (game2048MovesSinceAutoSave < 20) game2048MovesSinceAutoSave++;
      if (score2048 >= 8 && (game2048MovesSinceAutoSave >= 20 || score2048 > game2048LastAutoSaveScore)) {
        save2048AutoCheckpoint();
      }
    }

    function resume2048Save(save, slot) {
      board2048 = [...save.tiles];
      game2048Over = save.gameOver;
      game2048Started = true;
      game2048ActiveSaveSlot = slot;
      update2048Score();
      game2048MovesSinceAutoSave = 0;
      game2048LastAutoSaveScore = score2048;
      game2048WasPressed = readRightPad();
    }

    function loadLast2048Game() {
      const save = read2048Save(last2048GameKey);
      if (!save) return false;
      const savedSlot = store.get(last2048SlotKey, no2048SaveSlot);
      resume2048Save(save, savedSlot < saved2048Count ? savedSlot : no2048SaveSlot);
      return true;
    }

    function clearLast2048Game() {
      store.remove(last2048GameKey);
      store.remove(last2048SlotKey);
      game2048ActiveSaveSlot = no2048SaveSlot;
    }

    function deleteCurrent2048Game() {
      const slot = game2048ActiveSaveSlot;
      if (slot < saved2048Count) {
        for (let i = slot; i + 1 < saved2048Count; i++) store.put(save2048Key(i), store.get(save2048Key(i + 1), null));
        saved2048Count--;
        store.remove(save2048Key(saved2048Count));
        store.put("2048Slots", saved2048Count);
      }
      clearLast2048Game();
      game2048Started = false;
    }

    function load2048Game(slot) {
      const save = read2048Save(save2048Key(slot));
      if (!save) return;
      resume2048Save(save, slot);
      game2048MenuOpen = false;
    }

    // Drops saves that can't be read and closes the gaps, so slots are always 0, 1, 2...
    function cleanup2048Saves() {
      const storedLastSlot = store.get(last2048SlotKey, no2048SaveSlot);
      let compactedLastSlot = no2048SaveSlot;
      const validSaves = [];
      for (let slot = 0; slot < max2048Saves; slot++) {
        const save = read2048Save(save2048Key(slot));
        if (!save) continue;
        if (slot === storedLastSlot) compactedLastSlot = validSaves.length;
        validSaves.push(save);
      }
      for (let slot = 0; slot < max2048Saves; slot++) {
        if (slot < validSaves.length) store.put(save2048Key(slot), validSaves[slot]);
        else store.remove(save2048Key(slot));
      }
      saved2048Count = validSaves.length;
      store.put("2048Slots", saved2048Count);
      if (read2048Save(last2048GameKey)) {
        store.put(last2048SlotKey, compactedLastSlot);
      } else {
        store.remove(last2048GameKey);
        store.remove(last2048SlotKey);
      }
    }

    function open2048Menu() {
      if (highScoresDirty) saveSettingsToNVS();
      game2048MenuOpen = true;
      game2048MenuPage = 0;
      game2048MenuSelection = 0;
      game2048MenuWaitRelease = true;
    }

    function exit2048ToMenu() {
      if (highScoresDirty) saveSettingsToNVS();
      mode = 0;
      viewingMode = 0;
      game2048Started = false;
      game2048MenuOpen = false;
      waitForMenuRelease = true;
    }

    function save2048AndExit(overwriteOldest) {
      game2048NeedsTile8 = false;
      if (!save2048Game(overwriteOldest)) return;
      game2048MovesSinceAutoSave = 0;
      game2048LastAutoSaveScore = score2048;
      game2048SavedSlotNumber = game2048ActiveSaveSlot + 1;
      game2048SaveNoticeStarted = 0;
      game2048MenuPage = 3;
      game2048MenuWaitRelease = true;
    }

    function draw2048Menu() {
      display.clearDisplay();
      display.setTextSize(1);
      display.setTextColor(WHITE);

      if (game2048MenuPage === 0) {
        printAt(2, 1, "2048 MENU");
        const options = ["Save and Exit", "Don't Save and Exit", "Open Game", "New Game", "Delete Current Game"];
        options.forEach((option, i) => {
          printAt(4, 8 + i * 9, (i === game2048MenuSelection ? ">" : " ") + option);
        });
        printAt(2, 56, game2048NeedsTile8 ? "REACH TILE 8 TO SAVE" : "RS=Select LS=Resume");
      } else if (game2048MenuPage === 1) {
        printAt(2, 1, "OPEN GAME");
        printAt(94, 1, `${saved2048Count === 0 ? 0 : game2048MenuSelection + 1}/${saved2048Count}`);
        if (saved2048Count === 0) {
          printAt(12, 27, "NO SAVED GAMES");
        } else {
          for (let row = 0; row < 4; row++) {
            const slot = game2048MenuFirstVisible + row;
            if (slot >= saved2048Count) break;
            printAt(8, 12 + row * 10, `${slot === game2048MenuSelection ? ">" : " "}#${slot + 1}`);
          }
        }
        printAt(2, 54, "RS=Open LS=Back");
      } else if (game2048MenuPage === 2) {
        printAt(2, 5, "ALL 8 SAVES FULL");
        printAt(2, 23, "Overwrite oldest #1?");
        printAt(2, 48, "RS=Overwrite LS=Cancel");
      } else if (game2048MenuPage === 3) {
        printAt(4, 19, `SAVED TO SLOT #${game2048SavedSlotNumber}`);
        printAt(19, 40, "EXITING...");
      } else {
        printAt(4, 8, "DELETE CURRENT GAME?");
        printAt(
          4,
          23,
          game2048ActiveSaveSlot < saved2048Count ? `SAVED GAME #${game2048ActiveSaveSlot + 1}` : "UNSAVED GAME"
        );
        printAt(2, 48, "RS=Delete LS=Cancel");
      }
      showDisplay();
    }

    function goTo2048MenuPage(page, selection) {
      game2048MenuPage = page;
      game2048MenuSelection = selection;
      game2048MenuWaitRelease = true;
    }

    function handle2048Menu() {
      const nowPressed = [...readRightPad(), pressed(rs), pressed(ls)];
      const [upTapped, downTapped, leftTapped, rightTapped, selectTapped, backTapped] = nowPressed.map(
        (isDown, i) => isDown && !game2048MenuWasPressed[i]
      );
      game2048MenuWasPressed = nowPressed;

      if (game2048MenuWaitRelease) {
        if (!nowPressed.includes(true)) {
          game2048MenuWaitRelease = false;
          if (game2048MenuPage === 3) game2048SaveNoticeStarted = millis();
        }
        return;
      }

      if (game2048MenuPage === 0) {
        if (upTapped || leftTapped) {
          game2048MenuSelection = (game2048MenuSelection + 4) % 5;
          game2048NeedsTile8 = false;
        } else if (downTapped || rightTapped) {
          game2048MenuSelection = (game2048MenuSelection + 1) % 5;
          game2048NeedsTile8 = false;
        }
        if (backTapped) {
          game2048MenuOpen = false;
          game2048NeedsTile8 = false;
          return;
        }
        if (selectTapped) {
          if (game2048MenuSelection === 0) {
            if (score2048 < 8) {
              game2048NeedsTile8 = true;
            } else if (saved2048Count === max2048Saves && game2048ActiveSaveSlot >= saved2048Count) {
              goTo2048MenuPage(2, 0);
            } else {
              save2048AndExit(false);
            }
          } else if (game2048MenuSelection === 1) {
            clearLast2048Game();
            exit2048ToMenu();
          } else if (game2048MenuSelection === 2) {
            game2048MenuFirstVisible = 0;
            goTo2048MenuPage(1, 0);
          } else if (game2048MenuSelection === 3) {
            clearLast2048Game();
            start2048Game();
            game2048MenuOpen = false;
            game2048NeedsTile8 = false;
          } else {
            goTo2048MenuPage(4, 4);
          }
        }
      } else if (game2048MenuPage === 1) {
        if (saved2048Count > 0) {
          if (upTapped || leftTapped) {
            game2048MenuSelection = (game2048MenuSelection + saved2048Count - 1) % saved2048Count;
          } else if (downTapped || rightTapped) {
            game2048MenuSelection = (game2048MenuSelection + 1) % saved2048Count;
          }
          if (game2048MenuSelection < game2048MenuFirstVisible) {
            game2048MenuFirstVisible = game2048MenuSelection;
          } else if (game2048MenuSelection >= game2048MenuFirstVisible + 4) {
            game2048MenuFirstVisible = game2048MenuSelection - 3;
          }
        }
        if (backTapped) {
          game2048MenuFirstVisible = 0;
          goTo2048MenuPage(0, 2);
        } else if (selectTapped && saved2048Count > 0) {
          load2048Game(game2048MenuSelection);
        }
      } else if (game2048MenuPage === 2) {
        if (backTapped) {
          game2048NeedsTile8 = false;
          goTo2048MenuPage(0, 0);
        } else if (selectTapped) {
          save2048AndExit(true);
        }
      } else if (game2048MenuPage === 3) {
        if (millis() - game2048SaveNoticeStarted >= 1800) exit2048ToMenu();
      } else if (backTapped) {
        goTo2048MenuPage(0, 4);
      } else if (selectTapped) {
        deleteCurrent2048Game();
        exit2048ToMenu();
      }
    }

    function Game2048() {
      if (!game2048Started && !loadLast2048Game()) start2048Game();

      const rsPressed = pressed(rs);
      const lsPressed = pressed(ls);
      const exitChordPressed = rsPressed && lsPressed;
      const exitChordTapped = exitChordPressed && !game2048ChordWasPressed;
      game2048ChordWasPressed = exitChordPressed;

      if (exitChordTapped && !game2048MenuOpen) open2048Menu();

      if (game2048MenuOpen) {
        handle2048Menu();
        if (game2048MenuOpen) {
          draw2048Menu();
        } else if (game2048Started) {
          if (game2048Over) draw2048GameOver();
          else draw2048Board();
        }
        return;
      }

      if (game2048Over) {
        if (highScoresDirty) saveSettingsToNVS();
        draw2048GameOver();
        if (rsPressed && !lsPressed) {
          clearLast2048Game();
          start2048Game();
          delay(200);
        }
        return;
      }

      const nowPressed = readRightPad();
      const direction = nowPressed.findIndex((isDown, i) => isDown && !game2048WasPressed[i]);
      if (direction !== -1 && move2048(direction)) record2048Move();
      game2048WasPressed = nowPressed;
      draw2048Board();
    }

    // --- flappy bird -----------------------------------------------------------------------
    function FlappyBird() {
      if (!flappyStarted) startFlappyGame();

      if (flappyPaused) {
        drawFlappyGame(true);
        if (millis() >= flappyPauseUntil) flappyPaused = false;
        return;
      }

      if (flappyGameOver) {
        if (highScoresDirty) saveSettingsToNVS();
        drawFlappyGameOver();
        if (pressed(rs)) {
          startFlappyGame();
          delay(200);
        }
        if (pressed(ls)) {
          mode = 0;
          viewingMode = 0;
          flappyStarted = false;
          flappyGameOver = false;
          delay(200);
        }
        return;
      }

      const now = millis();
      if (now - flappyLastFrame > 70) {
        flappyLastFrame = now;
        if (pressed(ru) && flappyBirdY > 0) flappyBirdVy = -4;
        flappyBirdVy += 1;
        flappyBirdY += flappyBirdVy;
        if (flappyBirdY < 0) {
          flappyBirdY = 0;
          flappyBirdVy = 0;
        }
        let pipeSpeed = 2;
        if (flappyPipesPassed > 20) pipeSpeed += Math.floor((flappyPipesPassed - 20 + 4) / 5);
        pipeSpeed = Math.min(pipeSpeed, 6);
        flappyScore += pipeSpeed;
        if (flappyScore > flappyHighScore) {
          flappyHighScore = flappyScore;
          highScoresDirty = true;
        }
        for (const pipe of flappyPipes) {
          pipe.x -= pipeSpeed;
          if (pipe.x < -6) {
            pipe.x = 128;
            pipe.gapY = random(4, 19);
            flappyPipesPassed++;
          }
          if (flappyCollides(pipe)) flappyGameOver = true;
        }
      }
      drawFlappyGame();
    }

    // --- two-player shooter duel -------------------------------------------------------------
    // Player 0 (P1) is the left pad, player 1 (P2) is the right pad.
    const duelShotCount = 32;
    const duelMaxChargeMs = 1500;
    const duelMaxShotDamage = 3;
    const duelBaseShotSpeed = 3;
    const duelMaxShotSpeed = 6;
    let duelPlayers = [];
    let duelShots = [];
    let duelNextShot = 0;
    let duelStarted = false;
    let duelGameOver = false;
    let duelSelectWasPressed = [false, false];
    let duelCharging = [false, false];
    let duelChargeStarted = [0, 0];
    let duelLastMove = 0;
    let duelLastShotMove = 0;

    function startDuelGame() {
      duelPlayers = [
        { x: 16, y: 32, directionX: 1, directionY: 0, hits: 0, alive: true },
        { x: 111, y: 32, directionX: -1, directionY: 0, hits: 0, alive: true },
      ];
      duelShots = Array(duelShotCount).fill(null);
      duelNextShot = 0;
      duelGameOver = false;
      duelStarted = true;
      duelLastMove = millis();
      duelLastShotMove = millis();
      duelSelectWasPressed = [pressed(ls), pressed(rs)];
      duelCharging = [false, false];
    }

    function drawDuelPlayer(player) {
      const sideX = -player.directionY * 4;
      const sideY = player.directionX * 4;
      display.fillTriangle(
        player.x + player.directionX * 6,
        player.y + player.directionY * 6,
        player.x - player.directionX * 4 + sideX,
        player.y - player.directionY * 4 + sideY,
        player.x - player.directionX * 4 - sideX,
        player.y - player.directionY * 4 - sideY,
        WHITE
      );
    }

    function drawDuelGame() {
      display.clearDisplay();
      display.setTextSize(1);
      display.setTextColor(WHITE);
      printAt(2, 1, `P1:${duelPlayers[0].hits}/10`);
      printAt(78, 1, `P2:${duelPlayers[1].hits}/10`);

      for (let i = 0; i < 2; i++) {
        const barX = i === 0 ? 2 : 66;
        display.drawRect(barX, 10, 60, 4, WHITE);
        if (duelCharging[i]) {
          const chargeTime = millis() - duelChargeStarted[i];
          const chargeWidth = Math.min(56, Math.floor((chargeTime * 56) / duelMaxChargeMs));
          display.fillRect(barX + 2, 12, chargeWidth, 1, WHITE);
        }
      }

      for (let y = 12; y < 53; y += 6) display.drawPixel(64, y, WHITE);
      for (const shot of duelShots) {
        if (shot) display.fillCircle(shot.x, shot.y, 2 + Math.floor((shot.damage - 1) / 2), WHITE);
      }
      for (const player of duelPlayers) if (player.alive) drawDuelPlayer(player);
      printAt(19, 56, "RS / LS = SHOOT");
      showDisplay();
    }

    function drawDuelGameOver() {
      display.clearDisplay();
      display.setTextSize(2);
      display.setTextColor(WHITE);
      printAt(16, 8, duelPlayers[0].alive ? "P1 WINS!" : "P2 WINS!");
      display.setTextSize(1);
      printAt(18, 30, "10 hits - you win!");
      printAt(16, 43, "RS = Retry");
      printAt(16, 55, "LS = Menu");
      showDisplay();
    }

    function moveDuelPlayer(player, upPin, downPin, leftPin, rightPin) {
      if (!player.alive) return;
      let directionX = 0;
      let directionY = 0;
      if (pressed(upPin)) directionY = -1;
      else if (pressed(downPin)) directionY = 1;
      else if (pressed(leftPin)) directionX = -1;
      else if (pressed(rightPin)) directionX = 1;
      if (directionX === 0 && directionY === 0) return;

      player.directionX = directionX;
      player.directionY = directionY;
      player.x = Math.min(Math.max(player.x + directionX * 2, 7), 120);
      player.y = Math.min(Math.max(player.y + directionY * 2, 18), 46);
    }

    function shootDuelShot(playerIndex, heldFor) {
      const player = duelPlayers[playerIndex];
      if (!player.alive) return;
      const chargeTime = Math.min(heldFor, duelMaxChargeMs);
      duelShots[duelNextShot] = {
        x: player.x + player.directionX * 8,
        y: player.y + player.directionY * 8,
        directionX: player.directionX,
        directionY: player.directionY,
        owner: playerIndex,
        damage: 1 + Math.floor((chargeTime * (duelMaxShotDamage - 1)) / duelMaxChargeMs),
        speed: duelBaseShotSpeed + Math.floor((chargeTime * (duelMaxShotSpeed - duelBaseShotSpeed)) / duelMaxChargeMs),
      };
      duelNextShot = (duelNextShot + 1) % duelShotCount;
    }

    function updateDuelShots() {
      for (let i = 0; i < duelShotCount; i++) {
        const shot = duelShots[i];
        if (!shot) continue;
        shot.x += shot.directionX * shot.speed;
        shot.y += shot.directionY * shot.speed;
        if (shot.x < 0 || shot.x > 127 || shot.y < 10 || shot.y > 54) {
          duelShots[i] = null;
          continue;
        }

        const target = duelPlayers[1 - shot.owner];
        const dx = shot.x - target.x;
        const dy = shot.y - target.y;
        const hitRadius = 5 + 2 + Math.floor((shot.damage - 1) / 2);
        if (target.alive && dx * dx + dy * dy <= hitRadius * hitRadius) {
          duelShots[i] = null;
          target.hits = Math.min(target.hits + shot.damage, 10);
          if (target.hits >= 10) {
            target.alive = false;
            duelGameOver = true;
            break;
          }
        }
      }
    }

    function DuelGame() {
      if (!duelStarted) {
        startDuelGame();
        drawDuelGame();
        return;
      }

      const selectPressed = [pressed(ls), pressed(rs)];
      const selectWasPressed = duelSelectWasPressed;
      const selectTapped = selectPressed.map((isDown, i) => isDown && !selectWasPressed[i]);
      duelSelectWasPressed = selectPressed;

      if (duelGameOver) {
        if (selectTapped[1] && !selectPressed[0]) {
          startDuelGame();
        } else if (selectTapped[0] && !selectPressed[1]) {
          duelStarted = false;
          mode = 0;
          viewingMode = 0;
          waitForMenuRelease = true;
        }
        drawDuelGameOver();
        return;
      }

      if (!(selectPressed[0] && selectPressed[1])) {
        for (let i = 0; i < 2; i++) {
          if (selectTapped[i]) {
            duelCharging[i] = true;
            duelChargeStarted[i] = millis();
          } else if (!selectPressed[i] && selectWasPressed[i] && duelCharging[i]) {
            shootDuelShot(i, millis() - duelChargeStarted[i]);
            duelCharging[i] = false;
          }
        }
      } else {
        duelCharging = [false, false];
      }

      const now = millis();
      if (now - duelLastMove >= 45) {
        duelLastMove = now;
        moveDuelPlayer(duelPlayers[0], lu, ld, ll, lr);
        moveDuelPlayer(duelPlayers[1], ru, rd, rl, rr);
      }
      if (now - duelLastShotMove >= 30) {
        duelLastShotMove = now;
        updateDuelShots();
      }
      if (duelGameOver) drawDuelGameOver();
      else drawDuelGame();
    }

    // --- mouse ---------------------------------------------------------------------------------
    const pointer = { speed: 1, lastAcceleration: 0, wasEnabled: false, previousRate: 5 };
    let mouseExitHoldStart = 0;
    let mouseLeftDown = false;

    function mouseMovementSpeed() {
      const now = millis();
      let startingSpeed = 1;
      let accelerationInterval = 200;
      if (mouseAccelerationRate < 5) {
        accelerationInterval += (5 - mouseAccelerationRate) * 75;
      } else if (mouseAccelerationRate > 5) {
        accelerationInterval -= (mouseAccelerationRate - 5) * 25;
        startingSpeed += Math.floor((mouseAccelerationRate - 5 + 2) / 3);
      }

      if (!mouseAccelerationEnabled) {
        pointer.speed = startingSpeed;
        pointer.lastAcceleration = now;
        pointer.wasEnabled = false;
        return mouseSensitivity;
      }
      if (!pointer.wasEnabled || pointer.previousRate !== mouseAccelerationRate) {
        pointer.speed = startingSpeed;
        pointer.lastAcceleration = now;
        pointer.wasEnabled = true;
        pointer.previousRate = mouseAccelerationRate;
      }

      if (!readRightPad().includes(true)) {
        pointer.speed = startingSpeed;
        pointer.lastAcceleration = now;
      } else if (pointer.speed < mouseSensitivity && now - pointer.lastAcceleration >= accelerationInterval) {
        pointer.speed++;
        pointer.lastAcceleration = now;
      }
      pointer.speed = Math.min(pointer.speed, mouseSensitivity);
      return pointer.speed;
    }

    function setMouseLeft(isDown) {
      if (isDown === mouseLeftDown) return;
      mouseLeftDown = isDown;
      mouse.leftButton(isDown);
    }

    function MouseEmulator() {
      const rsPressed = pressed(rs);
      const lsPressed = pressed(ls);
      if (rsPressed && lsPressed) {
        if (mouseExitHoldStart === 0) mouseExitHoldStart = millis();
        if (millis() - mouseExitHoldStart > 200) {
          mode = 0;
          waitForMenuRelease = true;
        }
      } else {
        mouseExitHoldStart = 0;
      }

      const movementSpeed = mouseMovementSpeed();
      if (pressed(ru)) mouse.move(0, -movementSpeed);
      if (pressed(rd)) mouse.move(0, movementSpeed);
      if (pressed(rl)) mouse.move(-movementSpeed, 0);
      if (pressed(rr)) mouse.move(movementSpeed, 0);
      if (pressed(lu)) mouse.scroll(scrollSensitivity);
      if (pressed(ld)) mouse.scroll(-scrollSensitivity);
      setMouseLeft(pressed(ll));
      if (pressed(lr)) {
        mouse.rightClick();
        delay(20 + 50);
      }
      printCenteredText("mouse active", 1);
    }

    // --- settings ---------------------------------------------------------------------------------
    function Settings() {
      if (cnt % 20 !== 0) return;
      if (waitForSettingsRelease) {
        if (!pressed(rs)) waitForSettingsRelease = false;
        return;
      }

      if (settingsOption === 0) {
        if (pressed(rs)) {
          settingsOption = viewingSettingsOption + 1;
          waitForSettingsRelease = true;
          return;
        }
        const count = viewingSettingsOptions.length;
        if (pressed(rr)) viewingSettingsOption = (viewingSettingsOption + 1) % count;
        if (pressed(rl)) viewingSettingsOption = (viewingSettingsOption + count - 1) % count;
        printCenteredText(viewingSettingsOptions[viewingSettingsOption], 1);
      } else {
        settingsFunctionList[settingsOption - 1]();
      }
    }

    const gameList = [DinoGame, Game2048, FlappyBird, DuelGame, MouseEmulator, Settings];

    // --- setup and loop -----------------------------------------------------------------------------
    let loading = null; // the loading screen, until the menu starts

    // The sketch also waits up to 2 s for a serial monitor here. That's skipped.
    function setup() {
      display.setFlipped(false);
      display.clearDisplay();
      display.display();
      loadSettingsFromNVS();
      cleanup2048Saves();
      delay(500);
      display.setFlipped(orientationFlipped);
      loading = { durationMs: random(1500, 2500), startTime: millis() };
    }

    function loop() {
      cnt++;
      delay(5);
      if (mode === 0) {
        if (waitForMenuRelease) {
          const rsPressed = pressed(rs);
          const lsPressed = pressed(ls);
          if (!rsPressed && !lsPressed) waitForMenuRelease = false;
        } else if (cnt % 15 === 0) {
          if (pressed(rs)) {
            mode = viewingMode + 1;
            if (mode === 6) waitForSettingsRelease = true;
          }
          const count = viewingModes.length;
          if (pressed(rr)) viewingMode = (viewingMode + 1) % count;
          if (pressed(rl)) viewingMode = (viewingMode + count - 1) % count;
        }
      }
      if (mode > 0) gameList[mode - 1]();
      if (cnt % 4 === 0 && mode === 0) printCenteredText(viewingModes[viewingMode], 2);
    }

    // One frame of the sketch's loading bar, or the blank screen that follows it.
    function drawLoadingScreen({ durationMs, startTime, isFull }) {
      if (isFull) {
        loading = null;
        display.clearDisplay();
        showDisplay();
        return;
      }
      const progressTime = Math.min(millis() - startTime, durationMs);
      const t = float(progressTime / durationMs);
      const eased = float(float(t * t) * t);
      const barX = 14;
      const barY = 35;
      const barWidth = 100;
      const barHeight = 12;
      const fillWidth = Math.trunc(float(eased * barWidth));
      display.clearDisplay();
      display.setTextSize(1);
      display.setTextColor(WHITE);
      printAt(40, 20, "LOADING...");
      display.drawRect(barX, barY, barWidth, barHeight, WHITE);
      display.fillRect(barX + 2, barY + 2, Math.max(fillWidth - 4, 0), barHeight - 4, WHITE);
      printAt(53, 53, `${Math.trunc(float(eased * 100))}%`);
      showDisplay();
      delay(15);
      if (progressTime === durationMs) {
        loading.isFull = true;
        delay(500);
      }
    }

    function printCenteredText(text, size) {
      display.clearDisplay();
      display.setTextSize(size);
      display.setTextColor(WHITE);
      const bounds = display.textBounds(text);
      printAt(Math.floor((128 - bounds.width) / 2), Math.floor((64 - bounds.height) / 2), text);
      showDisplay();
    }

    function step() {
      if (loading) drawLoadingScreen(loading);
      else loop();
      forgetCheckedTaps();
    }

    setup();
    let runUntil = clock;

    return {
      setButton,
      // Runs the firmware for this many milliseconds of its own time.
      run(ms) {
        runUntil += ms;
        while (clock < runUntil) step();
      },
      get mode() { return loading ? "loading" : modes[mode]; },
      get isFlipped() { return orientationFlipped; },
    };
  }

  window.createGame2Firmware = createGame2Firmware;
  window.GAME2_PINS = PINS;
  window.GAME2_OPPOSITE_PIN = OPPOSITE_PIN;
})();
