import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Voices, Player, tuning, packet, sequence} from "./core.mjs";
import {MockTransport, SerialTransport} from "./transport.mjs";
import {parseMidi} from "./midi.mjs";

const spec = JSON.parse(readFileSync(new URL("./chip.json", import.meta.url)));
const mock = () => {
  const transport = new MockTransport();
  const voices = new Voices(spec, words => transport.send(packet(words)));
  return {voices, transport};
};

test("tuning clamps to both endpoints and matches shared bus examples", () => {
  assert.equal(tuning(0, spec).seed, spec.seeds.at(-1));
  assert.equal(tuning(127, spec).seed, spec.seeds[0]);
  assert.equal(tuning(69, spec).seed, 101);
  for (const {notes, packet: expected} of spec.examples) {
    const words = [0xd0];
    notes.forEach((note, i) => {
      const {seed} = tuning(note, spec), base = 128 + i * 32;
      words.push(base | (seed & 15), (base + 16) | (seed >> 4));
    });
    words.push(0xd0 | ((1 << notes.length) - 1));
    assert.equal(packet(words), expected);
  }
  assert.throws(() => tuning(128, spec));
  assert.throws(() => packet([0xe0]));
});

test("steal oldest, ignore stale key-up and respect muted channels", () => {
  const {voices, transport} = mock();
  voices.on("a", 60); voices.on("b", 64); voices.on("c", 67);
  assert.deepEqual(voices.slots.map(v => v.id), ["c", "b"]);
  voices.off("a"); assert.equal(voices.mask(), 3);
  voices.enable(1, false); voices.on("d", 71);
  assert.equal(voices.slots[0].id, "d");
  assert.equal(voices.mask(), 1);
  voices.mute(); assert.equal(transport.last, "Wd0");
});

test("sequencer rests, playback cancellation and resume mid-note", () => {
  const track = sequence([[60, 64], [null, 67]], 120);
  assert.equal(track.end, 500);
  assert.equal(track.events.length, 6);
  assert.throws(() => sequence([], 0));
  let time = 0, callback;
  const {voices, transport} = mock();
  const player = new Player(voices, () => {}, () => time, cb => { callback = cb; return 1; },
                            () => { callback = null; });
  player.play(track); assert.equal(voices.mask(), 3);
  time = 100; player.pause(); assert.equal(transport.last, "Wd0");
  time = 700; player.play(); assert.equal(voices.mask(), 3);
  time = 850; callback(); assert.equal(voices.slots[0].note, 67);
  player.stop(); assert.equal(callback, null); assert.equal(voices.mask(), 0);
});

function midiFile(...tracks) {
  const ascii = s => [...Buffer.from(s)];
  const header = [...ascii("MThd"), 0,0,0,6, 0,Number(tracks.length > 1), 0,tracks.length, 0,96];
  return Uint8Array.from([...header, ...tracks.flatMap(track =>
    [...ascii("MTrk"), 0,0,0,track.length, ...track])]);
}
const end = [0,255,47,0];

test("type 1 tempo map, running status, repeated note ownership, percussion", () => {
  const tempo = [0,255,81,3,7,161,32, 96,255,81,3,3,208,144, ...end];
  const notes = [0,144,60,127, 48,60,90, 48,60,0, 96,128,60,0,
                 0,153,36,90, ...end];
  const track = parseMidi(midiFile(tempo, notes));
  assert.deepEqual(track.events.map(e => e.ms), [0,250,500,750]);
  assert.deepEqual(track.events.map(e => e.id), ["midi-0","midi-1","midi-0","midi-1"]);
  assert.deepEqual(track.skipped, ["percussion"]);
  assert.equal(track.end, 750);
});

test("type 0 velocity-zero releases and malformed MIDI chunks", () => {
  const bytes = midiFile([0,144,60,80, 96,60,0, ...end]);
  assert.deepEqual(parseMidi(bytes).events.map(e => e.on), [true,false]);
  for (const broken of [bytes.slice(0,-1), midiFile([0,60,0,...end]),
    midiFile([128,128,128,128,0,...end]), midiFile([0,255,81,1,5,...end]),
    midiFile([0,144,255,1,...end]), midiFile([0,255,47,0,0])])
    assert.throws(() => parseMidi(broken));
});

test("serial stream handshake, ordered writes, explicit mute on close", async () => {
  const lines = [];
  let input;
  const port = {
    readable: new ReadableStream({start(controller) { input = controller; }}),
    writable: new WritableStream({write(value) {
      const line = new TextDecoder().decode(value);
      lines.push(line);
      if (line === "?\n") {
        input.enqueue(new TextEncoder().encode("AP"));
        input.enqueue(new TextEncoder().encode("U1\r\n"));
      }
    }}),
    async open() {}, async close() {}
  };
  const link = new SerialTransport(port, error => assert.fail(error.message));
  await link.open();
  link.send("Wd1\n"); await link.queue;
  await link.close();
  assert.deepEqual(lines, ["?\n","Wd1\n","Wd0\n"]);
});
