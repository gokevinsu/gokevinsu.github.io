/*
 * A 128×64 one-colour screen with the drawing commands the game2 firmware uses.
 *
 * The font and the shape-drawing steps are ported from the Adafruit GFX Library
 * so that every pixel lands where it does on the real OLED:
 * https://github.com/adafruit/Adafruit-GFX-Library
 *
 * BSD 2-Clause License
 *
 * Copyright (c) 2012 Adafruit Industries.  All rights reserved.  SPDX-License-Identifier: BSD-2-Clause
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * - Redistributions of source code must retain the above copyright notice,
 *   this list of conditions and the following disclaimer.
 * - Redistributions in binary form must reproduce the above copyright notice,
 *   this list of conditions and the following disclaimer in the documentation
 *   and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 */
(function () {
  "use strict";

  // Classic 5×7 font, characters 32 to 126. Five bytes each: one per column, lowest bit on top.
  const FONT =
    "000000000000005f00000007000700147f147f14242a7f2a12231308646236495620500008070300001c2241000041221c00" +
    "2a1c7f1c2a08083e080800807030000808080808000060600020100804023e5149453e00427f400072494949462141494d33" +
    "1814127f1027454545393c4a49493141211109073649494936464949291e0000140000004034000000081422411414141414" +
    "004122140802015909063e415d594e7c1211127c7f494949363e414141227f4141413e7f494949417f090909013e41415173" +
    "7f0808087f00417f41002040413f017f081422417f404040407f021c027f7f0408107f3e4141413e7f090909063e4151215e" +
    "7f09192946264949493203017f01033f4040403f1f2040201f3f4038403f631408146303047804036159494d43007f414141" +
    "0204081020004141417f04020102044040404040000307080020545478407f284444383844444428384444287f3854545418" +
    "00087e090218a4a49c787f0804047800447d40002040403d007f1028440000417f40007c047804787c080404783844444438" +
    "fc1824241818242418fc7c08040408485454542404043f44243c4040207c1c2040201c3c4030403c44281028444c9090907c" +
    "4464544c440008364100000077000000413608000201020402";
  const FIRST_CHAR = 32;

  window.createOledScreen = function () {
    const width = 128;
    const height = 64;
    const drawing = new Uint8Array(width * height); // what the firmware is drawing
    const pixels = new Uint8Array(width * height); // what the screen is showing
    let flipped = false;
    let cursorX = 0;
    let cursorY = 0;
    let textSize = 1;
    let textColor = 1;

    function drawPixel(x, y, color) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const at = y * width + x;
      drawing[flipped ? drawing.length - 1 - at : at] = color;
    }

    function fillRect(x, y, w, h, color) {
      for (let row = y; row < y + h; row++) {
        for (let column = x; column < x + w; column++) drawPixel(column, row, color);
      }
    }

    function drawRect(x, y, w, h, color) {
      fillRect(x, y, w, 1, color);
      fillRect(x, y + h - 1, w, 1, color);
      fillRect(x, y, 1, h, color);
      fillRect(x + w - 1, y, 1, h, color);
    }

    function drawLine(x0, y0, x1, y1, color) {
      const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
      if (steep) [x0, y0, x1, y1] = [y0, x0, y1, x1];
      if (x0 > x1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
      const dx = x1 - x0;
      const dy = Math.abs(y1 - y0);
      const step = y0 < y1 ? 1 : -1;
      let err = Math.trunc(dx / 2);
      for (; x0 <= x1; x0++) {
        if (steep) drawPixel(y0, x0, color);
        else drawPixel(x0, y0, color);
        err -= dy;
        if (err < 0) {
          y0 += step;
          err += dx;
        }
      }
    }

    // Walks an eighth of a circle, calling visit(x, y) at each step.
    function circleSteps(r, visit) {
      let f = 1 - r;
      let ddx = 1;
      let ddy = -2 * r;
      let x = 0;
      let y = r;
      while (x < y) {
        if (f >= 0) {
          y--;
          ddy += 2;
          f += ddy;
        }
        x++;
        ddx += 2;
        f += ddx;
        visit(x, y);
      }
    }

    // sides: 1 = right half, 2 = left half, 3 = both. stretch makes the halves taller.
    function fillHalfCircles(x0, y0, r, sides, stretch, color) {
      let previousX = 0;
      let previousY = r;
      const extra = stretch + 1;
      circleSteps(r, (x, y) => {
        if (x < y + 1) {
          if (sides & 1) fillRect(x0 + x, y0 - y, 1, 2 * y + extra, color);
          if (sides & 2) fillRect(x0 - x, y0 - y, 1, 2 * y + extra, color);
        }
        if (y !== previousY) {
          if (sides & 1) fillRect(x0 + previousY, y0 - previousX, 1, 2 * previousX + extra, color);
          if (sides & 2) fillRect(x0 - previousY, y0 - previousX, 1, 2 * previousX + extra, color);
          previousY = y;
        }
        previousX = x;
      });
    }

    function fillCircle(x, y, r, color) {
      fillRect(x, y - r, 1, 2 * r + 1, color);
      fillHalfCircles(x, y, r, 3, 0, color);
    }

    function fillRoundRect(x, y, w, h, radius, color) {
      const r = Math.min(radius, Math.trunc(Math.min(w, h) / 2));
      fillRect(x + r, y, w - 2 * r, h, color);
      fillHalfCircles(x + w - r - 1, y + r, r, 1, h - 2 * r - 1, color);
      fillHalfCircles(x + r, y + r, r, 2, h - 2 * r - 1, color);
    }

    function drawRoundRect(x, y, w, h, radius, color) {
      const r = Math.min(radius, Math.trunc(Math.min(w, h) / 2));
      fillRect(x + r, y, w - 2 * r, 1, color);
      fillRect(x + r, y + h - 1, w - 2 * r, 1, color);
      fillRect(x, y + r, 1, h - 2 * r, color);
      fillRect(x + w - 1, y + r, 1, h - 2 * r, color);
      const left = x + r;
      const right = x + w - r - 1;
      const top = y + r;
      const bottom = y + h - r - 1;
      circleSteps(r, (a, b) => {
        for (const [dx, dy] of [[a, b], [b, a]]) {
          drawPixel(left - dx, top - dy, color);
          drawPixel(right + dx, top - dy, color);
          drawPixel(right + dx, bottom + dy, color);
          drawPixel(left - dx, bottom + dy, color);
        }
      });
    }

    function fillTriangle(ax, ay, bx, by, cx, cy, color) {
      let p0 = [ax, ay];
      let p1 = [bx, by];
      let p2 = [cx, cy];
      if (p0[1] > p1[1]) [p0, p1] = [p1, p0];
      if (p1[1] > p2[1]) [p1, p2] = [p2, p1];
      if (p0[1] > p1[1]) [p0, p1] = [p1, p0];
      const [x0, y0] = p0;
      const [x1, y1] = p1;
      const [x2, y2] = p2;
      const span = (a, b, y) => fillRect(Math.min(a, b), y, Math.abs(b - a) + 1, 1, color);

      if (y0 === y2) {
        const left = Math.min(x0, x1, x2);
        span(left, Math.max(x0, x1, x2), y0);
        return;
      }
      const last = y1 === y2 ? y1 : y1 - 1;
      let y = y0;
      for (; y <= last; y++) {
        span(
          x0 + Math.trunc(((x1 - x0) * (y - y0)) / (y1 - y0)),
          x0 + Math.trunc(((x2 - x0) * (y - y0)) / (y2 - y0)),
          y
        );
      }
      for (; y <= y2; y++) {
        span(
          x1 + Math.trunc(((x2 - x1) * (y - y1)) / (y2 - y1)),
          x0 + Math.trunc(((x2 - x0) * (y - y0)) / (y2 - y0)),
          y
        );
      }
    }

    // Rows of bytes, highest bit on the left.
    function drawBitmap(x, y, bytes, w, h, color) {
      const rowBytes = Math.ceil(w / 8);
      for (let row = 0; row < h; row++) {
        for (let column = 0; column < w; column++) {
          if (bytes[row * rowBytes + (column >> 3)] & (0x80 >> (column & 7))) {
            drawPixel(x + column, y + row, color);
          }
        }
      }
    }

    // Moves the cursor like the library does: text that doesn't fit wraps to the next line.
    function eachChar(text, start, visit) {
      let { x, y } = start;
      for (const char of String(text)) {
        if (x + textSize * 6 > width) {
          x = 0;
          y += textSize * 8;
        }
        visit(char, x, y);
        x += textSize * 6;
      }
      return { x, y };
    }

    function print(text) {
      const end = eachChar(text, { x: cursorX, y: cursorY }, (char, x, y) => {
        const glyph = (char.charCodeAt(0) - FIRST_CHAR) * 10;
        for (let column = 0; column < 5; column++) {
          const bits = parseInt(FONT.substr(glyph + column * 2, 2), 16) || 0;
          for (let row = 0; row < 8; row++) {
            if (bits & (1 << row)) {
              fillRect(x + column * textSize, y + row * textSize, textSize, textSize, textColor);
            }
          }
        }
      });
      cursorX = end.x;
      cursorY = end.y;
    }

    function textBounds(text) {
      let right = 0;
      let bottom = 0;
      eachChar(text, { x: 0, y: 0 }, (char, x, y) => {
        right = Math.max(right, x + textSize * 6);
        bottom = Math.max(bottom, y + textSize * 8);
      });
      return { width: right, height: bottom };
    }

    return {
      width,
      height,
      pixels,
      frame: 0, // goes up by one each time the screen is redrawn
      clearDisplay: () => drawing.fill(0),
      display() {
        pixels.set(drawing);
        this.frame++;
      },
      // The console's screen is mounted so that "not flipped" reads upright.
      setFlipped(value) { flipped = value; },
      setCursor(x, y) { cursorX = x; cursorY = y; },
      setTextSize(size) { textSize = size; },
      setTextColor(color) { textColor = color; },
      print,
      textBounds,
      drawPixel,
      drawLine,
      drawRect,
      fillRect,
      drawRoundRect,
      fillRoundRect,
      fillCircle,
      fillTriangle,
      drawBitmap,
    };
  };
})();
