/*
 * Site content. Edit this file to change text, add projects, or reorder them.
 *
 * Photos and wiring diagrams are found automatically by file name — no edit here needed:
 *   projects/<slug>/photo.jpg   (or .png / .webp)
 *   projects/<slug>/wiring.svg  (or .png / .jpg)
 * To use a different file name, set `photo` or `wiring` on the project below.
 *
 * DRAFT NOTE: descriptions were written from reading the code. Boards marked
 * in `boardGuess` were inferred from the libraries the code uses — confirm them.
 */

window.SITE = {
  name: "gokevinsu",
  tagline:
    "Things I've built with microcontrollers — buttons, buzzers, screens, speakers, and the code that runs them.",
  github: "https://github.com/gokevinsu",
  // Home page photo (path from the site root). Set to null to hide it.
  heroPhoto: "assets/kevin-soldering.jpg",
  heroPhotoAlt: "Kevin in safety glasses soldering a circuit board at his electronics workbench",
};

window.PROJECTS = [
  {
    slug: "speakerAlarm",
    title: "Speaker Alarm",
    repo: "https://github.com/gokevinsu/speakerAlarm",
    mainFile: "speakerAlarm.ino",
    board: "ESP32-S3",
    language: "C++ · Arduino",
    updated: "Nov 2026",
    photoAlt:
      "ESP32 board connected by colored jumper wires to a small amplifier board and a round 8 Ω speaker",
    summary:
      "A Wi-Fi alarm clock with no screen or buttons. You set alarms and timers from a web page the board serves itself.",
    description: [
      "The ESP32-S3 joins the home Wi-Fi, sets its clock from internet time servers, and hosts its own web page at speakeralarm.local. From any phone or laptop on the same network you can add, edit and delete alarms and countdown timers.",
      "When an alarm goes off, sound plays through an I2S amplifier and speaker: either a built-in tone or a WAV file you uploaded through the same page.",
    ],
    features: [
      "Up to 20 named alarms, each with its own time, volume and days of the week",
      "Up to 20 countdown timers",
      "Upload a custom WAV file as the alarm sound (stored in the board's flash)",
      "Clock set automatically over NTP, Pacific time with daylight saving",
      "Alarms are saved to flash and survive a power cut",
      "Open it at http://speakeralarm.local/ or by IP address",
    ],
    parts: [
      "ESP32-S3 development board",
      "I2S class-D amplifier with a shutdown/enable pin (e.g. MAX98357A)",
      "8 Ω, 2 W speaker",
      "USB power",
    ],
    pins: [
      { signal: "Amp LRC (word select)", pin: "GPIO 15" },
      { signal: "Amp BCLK (bit clock)", pin: "GPIO 16" },
      { signal: "Amp DIN (audio data)", pin: "GPIO 17" },
      { signal: "Amp SD (enable)", pin: "GPIO 18" },
    ],
    notes: [
      "Wi-Fi name and password go in secrets.h, which is kept out of git. Copy secrets.example.h to get started.",
    ],
  },

  {
    slug: "piano",
    title: "Piano",
    repo: "https://github.com/gokevinsu/piano",
    mainFile: "piano.ino",
    board: "Raspberry Pi Pico",
    language: "C++ · Arduino",
    updated: "Nov 2026",
    photoAlt:
      "Hand-soldered perfboard with a Raspberry Pi Pico, three round buzzers, a small OLED screen and two rows of push buttons",
    summary:
      "A 12-key piano with three buzzers for chords, 15 built-in songs, and an OLED that shows what's playing.",
    description: [
      "Twelve push buttons cover one octave from middle C, sharps included. Each key you hold is sent to its own buzzer, so up to three notes sound at once.",
      "A separate song button switches from free play to a jukebox that plays 15 tunes in a row, with each title on the 128×64 OLED. Press it again to go back to free play.",
      "After five minutes with no key presses the Pico turns off the screen and goes into dormant sleep. The song button wakes it.",
    ],
    features: [
      "12 keys: C4 to B4 with all five sharps",
      "Chords of up to three notes (one buzzer per note)",
      "15 songs, from Happy Birthday and Ode to Joy to Frère Jacques",
      "Song title shown on the OLED",
      "Low-power dormant sleep after 5 minutes idle",
    ],
    parts: [
      "Raspberry Pi Pico",
      "13 push buttons (12 keys + song button)",
      "3 passive piezo buzzers",
      "SSD1306 128×64 I2C OLED",
    ],
    pins: [
      { signal: "Key C", pin: "GP4" },
      { signal: "Key C♯", pin: "GP2" },
      { signal: "Key D", pin: "GP5" },
      { signal: "Key D♯", pin: "GP3" },
      { signal: "Key E", pin: "GP13" },
      { signal: "Key F", pin: "GP12" },
      { signal: "Key F♯", pin: "GP6" },
      { signal: "Key G", pin: "GP11" },
      { signal: "Key G♯", pin: "GP7" },
      { signal: "Key A", pin: "GP14" },
      { signal: "Key A♯", pin: "GP8" },
      { signal: "Key B", pin: "GP15" },
      { signal: "Song button", pin: "GP16" },
      { signal: "Buzzer 1 / 2 / 3", pin: "GP18 / GP19 / GP20" },
      { signal: "OLED SDA / SCL", pin: "GP0 / GP1" },
    ],
    notes: [
      "Buttons connect their pin to GND; the Pico's internal pull-ups do the rest.",
    ],
  },

  {
    slug: "game2",
    title: "Mini Game Console",
    repo: "https://github.com/gokevinsu/game2",
    mainFile: "game2.ino",
    board: "ESP32-S3",
    boardGuess: true,
    language: "C++ · Arduino",
    updated: "Oct 2026",
    summary:
      "A handheld with two five-way controls and an OLED. It plays Flappy Bird and plugs into a computer as a USB mouse.",
    description: [
      "An ESP32-S3 drives a menu on a 128×64 OLED. Flappy Bird is playable, with pause, retry and a high score that survives power-off. Dino and Tetris have menu slots waiting to be filled in.",
      "In Mouse mode the board's native USB makes it show up on a computer as a real mouse: the right-hand control moves the pointer, the left-hand one scrolls and clicks. Mouse and scroll speed are adjustable in Settings and saved to flash.",
    ],
    features: [
      "Flappy Bird with a saved high score",
      "USB mouse: move, scroll, left click and right click",
      "Adjustable mouse and scroll sensitivity, remembered across restarts",
      "Dino and Tetris: in progress",
    ],
    parts: [
      "ESP32-S3 board (needs native USB for mouse mode)",
      "Two 5-way controls (up / down / left / right / press)",
      "SSD1306 128×64 I2C OLED",
    ],
    pins: [
      { signal: "Right: up / down", pin: "GPIO 12 / 10" },
      { signal: "Right: left / right", pin: "GPIO 11 / 13" },
      { signal: "Right: press", pin: "GPIO 9" },
      { signal: "Left: up / down", pin: "GPIO 5 / 7" },
      { signal: "Left: left / right", pin: "GPIO 4 / 6" },
      { signal: "Left: press", pin: "GPIO 15" },
      { signal: "OLED SDA / SCL", pin: "GPIO 16 / 17" },
    ],
    notes: [],
  },

  {
    slug: "password-lock",
    title: "Password Lock",
    repo: "https://github.com/gokevinsu/password-lock",
    mainFile: "password_lock.ino",
    board: "Arduino Uno",
    boardGuess: true,
    language: "C++ · Arduino",
    updated: "Jul 2026",
    summary:
      "A keypad door lock with user and admin PINs, lockout after three wrong tries, and a timestamped event log.",
    description: [
      "A 4×4 keypad, read through an MCP23017 I/O expander, takes a 4-digit PIN shown on a 16×2 LCD. Three wrong guesses lock the keypad out.",
      "An admin PIN opens a menu to clear or export the log, set the real-time clock and change the user PIN. Events like admin failures and lockouts are stored in EEPROM with the time from a DS3231 clock, so the log survives a power cut.",
      "A reed switch senses whether the door is shut, a button on the inside unlocks it from the other side, and an RGB LED plus a buzzer give feedback on every key press.",
    ],
    features: [
      "User PIN and separate admin PIN, both stored in EEPROM",
      "Lockout after 3 failed attempts",
      "Admin menu: clear logs, export logs, set clock, change user PIN",
      "Event log with real-time-clock timestamps",
      "Door-closed sensing with a reed switch and magnet",
      "Colour-coded RGB LED and buzzer feedback",
    ],
    parts: [
      "Arduino Uno",
      "4×4 membrane keypad",
      "MCP23017 I2C I/O expander",
      "16×2 character LCD",
      "DS3231 real-time clock module",
      "Reed switch + magnet",
      "RGB LED, buzzer, push button",
      "Servo for the latch (currently disconnected)",
    ],
    pins: [
      { signal: "LCD RS / E", pin: "D9 / D8" },
      { signal: "LCD D4–D7", pin: "D2, D3, D4, D5" },
      { signal: "I2C SDA / SCL (MCP23017, DS3231)", pin: "A4 / A5" },
      { signal: "Keypad rows", pin: "MCP GPA0–GPA3" },
      { signal: "Keypad columns", pin: "MCP GPA4–GPA7" },
      { signal: "Reed switch", pin: "MCP GPB7" },
      { signal: "RGB LED R / G / B", pin: "A0 / A1 / A2" },
      { signal: "Buzzer", pin: "D13" },
      { signal: "Inside button", pin: "D7" },
      { signal: "Joystick X (disconnected)", pin: "A3" },
      { signal: "Servo (disconnected)", pin: "D8" },
    ],
    notes: [
      "The servo and joystick are unplugged for now because their pins overlap with the LCD. Flags at the top of the sketch turn them back on.",
    ],
  },
];
