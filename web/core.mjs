export function noteName(note) {
  const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  return names[note % 12] + (Math.floor(note / 12) - 1);
}

export function tuning(note, spec) {
  if (!Number.isInteger(note) || note < 0 || note > 127) throw Error("Invalid MIDI note");
  const target = 440 * 2 ** ((note - 69) / 12);
  const half = Math.max(1, Math.min(spec.seeds.length, Math.round(spec.tickHz / (2 * target))));
  return {seed: spec.seeds[half - 1], hz: spec.tickHz / (2 * half)};
}

export function packet(words) {
  if (!words.length || words.length > 8 || !words.every(w =>
    Number.isInteger(w) && ((w >= 0x80 && w <= 0xbf) || (w >= 0xd0 && w <= 0xd3)))) {
    throw Error("Invalid register transaction");
  }
  return "W" + words.map(w => w.toString(16).padStart(2, "0")).join("") + "\n";
}

export class Voices {
  constructor(spec, send) {
    this.spec = spec;
    this.send = send;
    this.slots = [null, null];
    this.available = [true, true];
    this.order = 0;
  }

  mask() {
    return Number(Boolean(this.slots[0])) + 2 * Number(Boolean(this.slots[1]));
  }

  on(id, note) {
    if (this.slots.some(slot => slot?.id === id)) return;
    const {seed} = tuning(note, this.spec);
    const candidates = [0, 1].filter(i => this.available[i]);
    if (!candidates.length) return;
    const i = candidates.find(i => !this.slots[i]) ??
      candidates.reduce((a, b) => this.slots[a].order < this.slots[b].order ? a : b);
    const base = 0x80 + i * 32;
    const muted = this.mask() & ~(1 << i);
    this.slots[i] = {id, note, order: ++this.order};
    this.send([0xd0 | muted, base | (seed & 15), (base + 16) | (seed >> 4), 0xd0 | this.mask()]);
  }

  off(id) {
    const i = this.slots.findIndex(slot => slot?.id === id);
    if (i < 0) return;
    this.slots[i] = null;
    this.send([0xd0 | this.mask()]);
  }

  enable(i, enabled) {
    this.available[i] = enabled;
    if (!enabled && this.slots[i]) this.off(this.slots[i].id);
  }

  mute() {
    this.slots.fill(null);
    this.send([0xd0]);
  }
}

export function sequence(steps, bpm) {
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240) throw Error("Tempo must be 40–240 BPM");
  const events = [];
  const beat = 30000 / bpm; // one eighth note
  steps.forEach((chord, step) => chord.forEach((note, part) => {
    if (note === null) return;
    const id = `step-${step}-${part}`;
    events.push({ms: step * beat, on: true, id, note},
                {ms: (step + 0.9) * beat, on: false, id, note});
  }));
  return {events: events.sort((a, b) => a.ms - b.ms), end: steps.length * beat};
}

// Each playback has one timer. Reconstruct held notes when resuming mid-chord.
export class Player {
  constructor(voices, changed = () => {}, time = () => performance.now(),
              schedule = (callback, delay) => setTimeout(callback, delay),
              cancel = timer => clearTimeout(timer)) {
    Object.assign(this, {voices, changed, time, schedule, cancel});
    this.track = null;
    this.timer = null;
    this.offset = 0;
  }

  stop() {
    this.cancel(this.timer);
    this.timer = null;
    this.track = null;
    this.offset = 0;
    this.voices.mute();
    this.changed();
  }

  pause() {
    if (this.timer === null) return;
    this.offset = this.time() - this.startTime;
    this.cancel(this.timer);
    this.timer = null;
    this.voices.mute();
    this.changed();
  }

  play(track = this.track) {
    if (!track) return;
    if (track !== this.track) this.stop();
    this.track = track;
    this.cancel(this.timer);
    this.startTime = this.time() - this.offset;
    let index = 0;
    const held = new Map();
    while (index < track.events.length && track.events[index].ms < this.offset) {
      const event = track.events[index++];
      if (event.on) held.set(event.id, event.note);
      else held.delete(event.id);
    }
    for (const [id, note] of held) this.voices.on(id, note);
    const advance = () => {
      const now = this.time() - this.startTime;
      while (index < track.events.length && track.events[index].ms <= now) {
        const event = track.events[index++];
        if (event.on) this.voices.on(event.id, event.note);
        else this.voices.off(event.id);
      }
      if (now >= track.end) return this.stop();
      this.timer = this.schedule(advance, (track.events[index]?.ms ?? track.end) - now);
      this.changed();
    };
    advance();
  }
}
