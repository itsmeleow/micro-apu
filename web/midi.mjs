// Standard MIDI file types 0 and 1, metrical time. Chunk readers enforce bounds.
class Reader {
  constructor(bytes) {
    this.bytes = bytes;
    this.pos = 0;
  }
  take(length) {
    if (length > this.bytes.length - this.pos) throw Error("Truncated MIDI chunk");
    const result = this.bytes.subarray(this.pos, this.pos + length);
    this.pos += length;
    return result;
  }
  number(length) {
    let value = 0;
    for (const byte of this.take(length)) value = value * 256 + byte;
    return value;
  }
  variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const byte = this.number(1);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
    throw Error("Invalid MIDI variable-length quantity");
  }
  chunk(tag) {
    if (String.fromCharCode(...this.take(4)) !== tag) throw Error("Expected " + tag);
    return new Reader(this.take(this.number(4)));
  }
}

export function parseMidi(bytes) {
  if (bytes.length > 4_000_000) throw Error("MIDI file exceeds 4 MB");
  const file = new Reader(bytes);
  const header = file.chunk("MThd");
  const format = header.number(2), count = header.number(2), ppq = header.number(2);
  if (format > 1 || !count || (format === 0 && count !== 1)) throw Error("Expected MIDI type 0 or 1");
  if (!ppq || ppq >= 32768) throw Error("Only metrical MIDI timing is supported");
  const raw = [], skipped = new Set();
  let endTick = 0;
  for (let track = 0; track < count; track++) {
    const data = file.chunk("MTrk");
    let tick = 0, running = 0;
    for (;;) {
      tick += data.variable();
      let status = data.bytes[data.pos];
      if (status >= 128) data.pos++;
      else if (running) status = running;
      else throw Error("Missing MIDI event status");
      if (status === 255) {
        running = 0;
        const type = data.number(1);
        const meta = new Reader(data.take(data.variable()));
        if (type === 47) {
          if (meta.bytes.length || data.pos !== data.bytes.length) throw Error("Invalid end of track");
          break;
        }
        if (type === 81) {
          if (meta.bytes.length !== 3) throw Error("Invalid tempo");
          const tempo = meta.number(3);
          if (tempo === 0) throw Error("Zero tempo");
          raw.push({tick, tempo});
        } else skipped.add("metadata");
      } else if (status === 240 || status === 247) {
        running = 0;
        data.take(data.variable());
        skipped.add("SysEx");
      } else {
        if (status < 128 || status >= 240) throw Error("Invalid channel status");
        running = status;
        const kind = status >> 4, channel = status & 15;
        const values = data.take(kind === 12 || kind === 13 ? 1 : 2);
        if (values.some(byte => byte >= 128)) throw Error("Invalid channel data byte");
        if (channel === 9) skipped.add("percussion");
        else if (kind === 8 || kind === 9) {
          raw.push({tick, key: channel * 128 + values[0], note: values[0], on: kind === 9 && values[1] > 0});
        } else skipped.add("controllers, instruments or expression");
      }
      if (raw.length > 150_000) throw Error("Too many MIDI events");
    }
    endTick = Math.max(endTick, tick);
  }
  if (file.pos !== bytes.length) throw Error("Unexpected data after MIDI tracks");
  raw.sort((a, b) => a.tick - b.tick);
  const pending = new Map(), events = [];
  let tick = 0, ms = 0, tempo = 500000, serial = 0;
  for (const event of raw) {
    ms += (event.tick - tick) * tempo / ppq / 1000;
    tick = event.tick;
    if (event.tempo) {
      tempo = event.tempo;
      continue;
    }
    const queue = pending.get(event.key) ?? [];
    let id;
    if (event.on) {
      id = "midi-" + serial++;
      queue.push(id);
      pending.set(event.key, queue);
    } else {
      id = queue.shift();
      if (id === undefined) continue;
      if (!queue.length) pending.delete(event.key);
    }
    events.push({ms, on: event.on, id, note: event.note});
  }
  return {events, end: ms + (endTick - tick) * tempo / ppq / 1000, skipped: [...skipped]};
}
