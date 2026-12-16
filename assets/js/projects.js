/*
 * Site content. Edit this file to change text, add projects, or reorder them.
 *
 * Photos are found automatically by file name — no edit here needed:
 *   projects/<slug>/photo.jpg   (or .png / .webp)
 *
 * Wiring diagrams and pin tables are drawn from each project's `circuit`.
 * A hand-drawn diagram (e.g. from Fritzing) can be added as
 *   projects/<slug>/wiring.svg  (or .png / .jpg)
 * and is shown under the drawn one.
 * To use a different file name, set `photo` or `wiring` on the project below.
 * Extra photos: list them in `morePhotos` ({ file, alt, caption }); see game2.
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
    // Wiring: each part lists its pins and what they connect to.
    // "GPIO 15" = a board pin; "amp:OUT+" = pin OUT+ on the part with id "amp".
    circuit: {
      parts: [
        {
          id: "amp",
          label: "I2S amplifier",
          note: "e.g. MAX98357A",
          wires: [
            { pin: "LRC", to: "GPIO 15" },
            { pin: "BCLK", to: "GPIO 16" },
            { pin: "DIN", to: "GPIO 17" },
            { pin: "SD", to: "GPIO 18" },
          ],
        },
        {
          id: "speaker",
          label: "Speaker",
          note: "8 Ω, 2 W",
          wires: [
            { pin: "+", to: "amp:OUT+" },
            { pin: "−", to: "amp:OUT−" },
          ],
        },
      ],
    },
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
    circuit: {
      parts: [
        {
          id: "keys",
          label: "12 key buttons",
          note: "other leg to GND",
          wires: [
            { pin: "C", to: "GP4" },
            { pin: "C♯", to: "GP2" },
            { pin: "D", to: "GP5" },
            { pin: "D♯", to: "GP3" },
            { pin: "E", to: "GP13" },
            { pin: "F", to: "GP12" },
            { pin: "F♯", to: "GP6" },
            { pin: "G", to: "GP11" },
            { pin: "G♯", to: "GP7" },
            { pin: "A", to: "GP14" },
            { pin: "A♯", to: "GP8" },
            { pin: "B", to: "GP15" },
          ],
        },
        {
          id: "song",
          label: "Song button",
          note: "other leg to GND",
          wires: [{ pin: "SW", to: "GP16" }],
        },
        {
          id: "buzzers",
          label: "Buzzers",
          wires: [
            { pin: "1", to: "GP18" },
            { pin: "2", to: "GP19" },
            { pin: "3", to: "GP20" },
          ],
        },
        {
          id: "oled",
          label: "OLED 128×64",
          note: "SSD1306, I2C",
          wires: [
            { pin: "SDA", to: "GP0" },
            { pin: "SCL", to: "GP1" },
          ],
        },
      ],
    },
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
    language: "C++ · Arduino",
    updated: "Oct 2026",
    photoAlt:
      "Front of the console: a small OLED screen on a breadboard between two groups of push buttons arranged like game-controller D-pads",
    morePhotos: [
      {
        file: "back.jpg",
        alt: "Back of the console: an ESP32-S3 board plugged into a second breadboard, wired to the front",
        caption: "The back: two breadboards stacked back to back, with the ESP32-S3 underneath and the screen and buttons on top.",
      },
    ],
    summary:
      "A handheld with two button D-pads and an OLED. It plays Flappy Bird and plugs into a computer as a USB mouse.",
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
      "10 push buttons: two D-pads (up / down / left / right) plus a select button for each side",
      "Two half-size breadboards, stacked back to back",
      "SSD1306 128×64 I2C OLED",
    ],
    circuit: {
      parts: [
        {
          id: "left",
          label: "Left D-pad",
          note: "other leg to GND",
          wires: [
            { pin: "Up", to: "GPIO 5" },
            { pin: "Down", to: "GPIO 7" },
            { pin: "Left", to: "GPIO 4" },
            { pin: "Right", to: "GPIO 6" },
            { pin: "Select", to: "GPIO 15" },
          ],
        },
        {
          id: "oled",
          label: "OLED 128×64",
          note: "SSD1306, I2C",
          wires: [
            { pin: "SDA", to: "GPIO 16" },
            { pin: "SCL", to: "GPIO 17" },
          ],
        },
        {
          id: "right",
          label: "Right D-pad",
          note: "other leg to GND",
          wires: [
            { pin: "Up", to: "GPIO 12" },
            { pin: "Down", to: "GPIO 10" },
            { pin: "Left", to: "GPIO 11" },
            { pin: "Right", to: "GPIO 13" },
            { pin: "Select", to: "GPIO 9" },
          ],
        },
      ],
    },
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
    circuit: {
      parts: [
        {
          id: "lcd",
          label: "16×2 LCD",
          wires: [
            { pin: "RS", to: "D9" },
            { pin: "E", to: "D8" },
            { pin: "D4", to: "D2" },
            { pin: "D5", to: "D3" },
            { pin: "D6", to: "D4" },
            { pin: "D7", to: "D5" },
          ],
        },
        {
          id: "servo",
          label: "Servo",
          note: "unplugged for now",
          off: true,
          wires: [{ pin: "Signal", to: "D8" }],
        },
        {
          id: "mcp",
          label: "MCP23017",
          note: "I/O expander",
          wires: [
            { pin: "SDA", to: "A4 (SDA)" },
            { pin: "SCL", to: "A5 (SCL)" },
          ],
        },
        {
          id: "rtc",
          label: "DS3231 clock",
          wires: [
            { pin: "SDA", to: "A4 (SDA)" },
            { pin: "SCL", to: "A5 (SCL)" },
          ],
        },
        {
          id: "keypad",
          label: "4×4 keypad",
          wires: [
            { pin: "Row 1", to: "mcp:GPA0" },
            { pin: "Row 2", to: "mcp:GPA1" },
            { pin: "Row 3", to: "mcp:GPA2" },
            { pin: "Row 4", to: "mcp:GPA3" },
            { pin: "Col 1", to: "mcp:GPA4" },
            { pin: "Col 2", to: "mcp:GPA5" },
            { pin: "Col 3", to: "mcp:GPA6" },
            { pin: "Col 4", to: "mcp:GPA7" },
          ],
        },
        {
          id: "reed",
          label: "Reed switch",
          note: "door sensor",
          wires: [{ pin: "SW", to: "mcp:GPB7" }],
        },
        {
          id: "led",
          label: "RGB LED",
          wires: [
            { pin: "R", to: "A0" },
            { pin: "G", to: "A1" },
            { pin: "B", to: "A2" },
          ],
        },
        {
          id: "joystick",
          label: "Joystick",
          note: "unplugged for now",
          off: true,
          wires: [{ pin: "X", to: "A3" }],
        },
        { id: "buzzer", label: "Buzzer", wires: [{ pin: "+", to: "D13" }] },
        { id: "inside", label: "Inside button", wires: [{ pin: "SW", to: "D7" }] },
      ],
    },
    notes: [
      "The servo and joystick are unplugged for now because their pins overlap with the LCD. Flags at the top of the sketch turn them back on.",
    ],
  },
];
