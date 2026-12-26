// In-memory replacement for the firmware API. Never forwards requests to a device.
(() => {
  "use strict";

  const alarms = [];
  const timers = [];
  const speakers = [];
  const audioFiles = { alarm: new Map(), timer: new Map() };
  const lastFiredDay = new Map();
  let nextAlarmId = 1;
  let nextTimerId = 1;
  const allSpeakers = 4294967295;
  let audioContext;
  let audioResume;

  function reportAudioError(error) {
    const status = document.getElementById("clockStatus");
    if (status) status.textContent = `Simulation audio failed: ${error.message}`;
    else console.error("Simulation audio failed:", error);
  }

  function unlockAudio() {
    try {
      if (!audioContext) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error("Web Audio is not supported by this browser.");
        audioContext = new AudioContext();
      }
      if (audioContext.state !== "running") {
        audioResume = audioContext.resume();
        audioResume.catch(reportAudioError);
      }
    } catch (error) {
      reportAudioError(error);
    }
  }
  document.addEventListener("pointerdown", unlockAudio, true);
  document.addEventListener("keydown", unlockAudio, true);

  function selectedSpeakers(mask) {
    return speakers.some((speaker) =>
      mask === allSpeakers || (mask & (1 << (speaker.id - 1))) !== 0
    );
  }

  async function playSound(file, volume) {
    if (!audioContext) {
      throw new Error("Audio is blocked. Interact with the preview and allow browser audio.");
    }
    if (audioContext.state !== "running" && audioResume) {
      let timeout;
      try {
        await Promise.race([
          audioResume,
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(new Error("Audio is blocked. Interact with the preview and allow browser audio.")), 3000);
          }),
        ]);
      } finally {
        clearTimeout(timeout);
      }
    }
    if (audioContext.state !== "running") throw new Error("Audio is blocked. Interact with the preview and allow browser audio.");
    const gain = audioContext.createGain();
    gain.gain.value = volume / 100;
    gain.connect(audioContext.destination);
    if (!file) {
      const tone = audioContext.createOscillator();
      tone.frequency.value = 440;
      gain.gain.value *= 12000 / 32768;
      tone.connect(gain);
      tone.start();
      tone.stop(audioContext.currentTime + 0.5);
      tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      return;
    }
    const { bytes, offset, length, channels, bits, rate, align } = file;
    const samples = length / align;
    const buffer = audioContext.createBuffer(1, samples, rate);
    const output = buffer.getChannelData(0);
    const view = new DataView(bytes);
    for (let frame = 0; frame < samples; frame++) {
      let sum = 0;
      for (let channel = 0; channel < channels; channel++) {
        const position = offset + frame * align + channel * (bits / 8);
        sum += bits === 8 ? (view.getUint8(position) - 128) / 128 : view.getInt16(position, true) / 32768;
      }
      output[frame] = sum / channels;
    }
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  }

  function playEntry(kind, entry) {
    if (!selectedSpeakers(entry.speakerMask)) return;
    playSound(audioFiles[kind].get(entry.id), entry.volume).catch(reportAudioError);
  }

  function readWav(bytes) {
    const view = new DataView(bytes);
    const tag = (offset, value) => [...value].every((char, index) => view.getUint8(offset + index) === char.charCodeAt(0));
    if (bytes.byteLength < 12 || !tag(0, "RIFF") || !tag(8, "WAVE")) return null;
    const end = 8 + view.getUint32(4, true);
    if (end > bytes.byteLength || end < 12) return null;
    let format;
    let data;
    for (let cursor = 12; end - cursor >= 8 && (!format || !data);) {
      const size = view.getUint32(cursor + 4, true);
      const start = cursor + 8;
      const next = start + size + (size & 1);
      if (next > end) return null;
      if (tag(cursor, "fmt ")) {
        if (format || size < 16) return null;
        const encoding = view.getUint16(start, true);
        const channels = view.getUint16(start + 2, true);
        const rate = view.getUint32(start + 4, true);
        const byteRate = view.getUint32(start + 8, true);
        const align = view.getUint16(start + 12, true);
        const bits = view.getUint16(start + 14, true);
        if (encoding !== 1 || ![1, 2].includes(channels) || ![8, 16].includes(bits) ||
            rate < 8000 || rate > 48000 || align !== channels * bits / 8 || byteRate !== rate * align) return null;
        format = { channels, rate, align, bits };
      } else if (tag(cursor, "data")) {
        if (data) return null;
        data = { offset: start, length: size };
      }
      cursor = next;
    }
    if (!format || !data || !data.length || data.length % format.align) return null;
    return { bytes, ...format, ...data };
  }

  const text = (message, status = 200) => new Response(message, { status });
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
  const durationSeconds = (value) => {
    if (!/^\d{2}:\d{2}:\d{2}$/.test(value || "")) return 0;
    const [hours, minutes, seconds] = value.split(":").map(Number);
    if (hours > 24 || minutes > 59 || seconds > 59 ||
        (hours === 24 && (minutes || seconds))) return 0;
    return hours * 3600 + minutes * 60 + seconds;
  };
  const formatDuration = (value) => [
    Math.floor(value / 3600), Math.floor(value / 60) % 60, value % 60,
  ].map((part) => String(part).padStart(2, "0")).join(":");
  const updateTimer = (timer) => {
    if (!timer.running) return;
    timer.remainingSeconds = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
    if (!timer.remainingSeconds) {
      timer.running = false;
      playEntry("timer", timer);
    }
  };
  const pacificClock = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", weekday: "short", year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    second: "2-digit", hourCycle: "h23",
  });
  setInterval(() => {
    timers.forEach(updateTimer);
    const parts = Object.fromEntries(pacificClock.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const today = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    const day = `${parts.year}-${parts.month}-${parts.day}`;
    const time = `${parts.hour}:${parts.minute}:${parts.second}`;
    alarms.forEach((alarm) => {
      if (alarm.time !== time || !alarm.days[today] || lastFiredDay.get(alarm.id) === day) return;
      lastFiredDay.set(alarm.id, day);
      playEntry("alarm", alarm);
    });
  }, 250);
  const speakerMask = (body) => body.get("speakerAll") === "1"
    ? allSpeakers
    : body.getAll("speaker").reduce((mask, id) => mask | (1 << (Number(id) - 1)), 0) >>> 0;
  const validName = (name, max) => name && new TextEncoder().encode(name).length <= max && !/[\x00-\x1f]/.test(name);

  function parseEntry(body, kind) {
    const name = (body.get("name") || "").trim();
    if (!validName(name, 31)) return { error: "Enter a name with 1 to 31 characters." };
    const volume = Number(body.get("volume"));
    if (!Number.isInteger(volume) || volume < 1 || volume > 100) {
      return { error: `Choose a ${kind} volume from 1 to 100.` };
    }
    const entry = { name, volume, speakerMask: speakerMask(body) };
    if (kind === "alarm") {
      const time = body.get("time") || "";
      if (!/^\d{2}:\d{2}(:\d{2})?$/.test(time) ||
          Number(time.slice(0, 2)) > 23 || Number(time.slice(3, 5)) > 59 ||
          (time.length === 8 && Number(time.slice(6)) > 59)) {
        return { error: "Enter a valid alarm time." };
      }
      const days = body.getAll("day");
      if (!days.length) return { error: "Select at least one day." };
      entry.time = time.length === 5 ? time + ":00" : time;
      entry.days = Array.from({ length: 7 }, (_, index) => days.includes(String(index)));
    } else {
      const seconds = durationSeconds(body.get("duration"));
      if (!seconds) return { error: "Enter a valid timer duration." };
      entry.durationSeconds = seconds;
      entry.remainingSeconds = seconds;
      entry.running = true;
      entry.deadline = Date.now() + seconds * 1000;
    }
    return { entry };
  }

  window.fetch = async (input, options = {}) => {
    const url = new URL(input, "http://simulation.invalid");
    const method = (options.method || "GET").toUpperCase();
    const body = options.body;
    const id = Number(url.searchParams.get("id"));
    const path = url.pathname;

    if (path === "/api/speakers" && method === "GET") return json({ speakers });
    if (path === "/api/alarms" && method === "GET") return json({ clockReady: true, alarms });
    if (path === "/api/timers" && method === "GET") {
      const result = timers.map((timer) => {
        updateTimer(timer);
        return {
          ...timer,
          duration: formatDuration(timer.durationSeconds),
          remaining: formatDuration(timer.remainingSeconds),
        };
      });
      return json({ timers: result });
    }
    if (path === "/api/audio" && method === "POST") {
      const kind = url.searchParams.get("type") === "timer" ? "timer" : "alarm";
      const entry = (kind === "timer" ? timers : alarms).find((item) => item.id === id);
      if (!entry) return text(`${kind === "alarm" ? "Alarm" : "Timer"} not found.`, 404);
      const file = body instanceof FormData ? body.get("audio") : null;
      if (!(file instanceof File)) return text("No WAV file was uploaded.", 400);
      let wav;
      try {
        wav = readWav(await file.arrayBuffer());
      } catch (error) {
        return text(`Could not read the WAV file: ${error.message}`, 500);
      }
      if (!wav) return text("Unsupported WAV. Use PCM, 8/16-bit mono or stereo, 8-48 kHz.", 400);
      const current = (kind === "timer" ? timers : alarms).find((item) => item.id === id);
      if (!current) return text(`${kind === "alarm" ? "Alarm" : "Timer"} not found.`, 404);
      audioFiles[kind].set(id, wav);
      current.hasAudio = true;
      return text("WAV saved in the simulation.", 201);
    }
    if (path === "/api/test-speaker" && method === "POST") {
      if (!speakers.length) return text("Add a speaker before testing.", 404);
      try {
        await playSound(null, 70);
        return text("Simulated test tone played in this browser.", 202);
      } catch (error) {
        return text(error.message, 503);
      }
    }
    if (path === "/api/speakers/test" && method === "POST") {
      if (!speakers.some((speaker) => speaker.id === id)) return text("Speaker not found.", 404);
      try {
        await playSound(null, 70);
        return text("Simulated test tone played in this browser.", 202);
      } catch (error) {
        return text(error.message, 503);
      }
    }
    if (path === "/api/speakers" && method === "POST") {
      const name = (body.get("name") || "").trim();
      const ip = body.get("ip") || "";
      if (!validName(name, 23)) return text("Enter a speaker name with 1 to 23 characters.", 400);
      const parts = ip.split(".");
      if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)) {
        return text("Enter a valid IPv4 address.", 400);
      }
      const normalizedIp = parts.map(Number).join(".");
      if (speakers.some((speaker) => speaker.ip === normalizedIp)) return text("That IP address is already registered.", 400);
      const slot = Array.from({ length: 16 }, (_, index) => index + 1)
        .find((candidate) => !speakers.some((speaker) => speaker.id === candidate));
      if (!slot) return text("Speaker limit reached.", 400);
      speakers.push({ id: slot, name, ip: normalizedIp });
      return json({ id: slot }, 201);
    }
    if (path === "/api/speakers" && method === "DELETE") {
      const index = speakers.findIndex((speaker) => speaker.id === id);
      if (index < 0) return text("Speaker not found.", 404);
      speakers.splice(index, 1);
      [...alarms, ...timers].forEach((entry) => {
        if (entry.speakerMask !== allSpeakers) entry.speakerMask = (entry.speakerMask & ~(1 << (id - 1))) >>> 0;
      });
      return text("Speaker removed.");
    }

    const kind = path === "/api/alarms" ? "alarm" : path === "/api/timers" ? "timer" : null;
    if (!kind) return text("Unsupported simulation request.", 404);
    const entries = kind === "alarm" ? alarms : timers;
    if (method === "POST") {
      if (entries.length >= 20) return text(`${kind === "alarm" ? "Alarm" : "Timer"} limit reached.`, 400);
      const parsed = parseEntry(body, kind);
      if (parsed.error) return text(parsed.error, 400);
      const newId = kind === "alarm" ? nextAlarmId++ : nextTimerId++;
      entries.push({ ...parsed.entry, id: newId, hasAudio: false });
      return json({ id: newId }, 201);
    }
    const index = entries.findIndex((entry) => entry.id === id);
    if (index < 0) return text(`${kind === "alarm" ? "Alarm" : "Timer"} not found.`, 404);
    if (method === "DELETE") {
      entries.splice(index, 1);
      audioFiles[kind].delete(id);
      if (kind === "alarm") lastFiredDay.delete(id);
      return text("Deleted.");
    }
    if (method === "PUT") {
      const entry = entries[index];
      if (kind === "timer" && body.has("action")) {
        updateTimer(entry);
        const action = body.get("action");
        if (action === "pause") entry.running = false;
        else if (action === "reset" || action === "start") {
          if (action === "reset" || entry.remainingSeconds === 0) entry.remainingSeconds = entry.durationSeconds;
          if (!entry.running || action === "reset") entry.deadline = Date.now() + entry.remainingSeconds * 1000;
          entry.running = true;
        } else return text("Invalid timer action.", 400);
      } else {
        const parsed = parseEntry(body, kind);
        if (parsed.error) return text(parsed.error, 400);
        entries[index] = { ...parsed.entry, id, hasAudio: entry.hasAudio };
        if (kind === "alarm") lastFiredDay.delete(id);
      }
      return text("Updated.");
    }
    return text("Unsupported simulation request.", 405);
  };
})();
