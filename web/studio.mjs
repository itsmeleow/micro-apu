import {Voices, Player, noteName, packet, sequence, tuning} from "./core.mjs";
import {parseMidi} from "./midi.mjs";
import {MockTransport, SerialTransport} from "./transport.mjs";
import {Preview} from "./preview.mjs";

const $ = id => document.getElementById(id);
const [spec, demo] = await Promise.all(["chip.json", "demo.json"].map(async url => {
  const response = await fetch(url);
  if (!response.ok) throw Error("Could not load " + url);
  return response.json();
}));
const mock = new MockTransport();
const preview = new Preview();
let transport = mock, board = null, midi = null, source = "", beat = 0;
const keys = new Map(), pointers = new Map();
const voices = new Voices(spec, words => {
  const line = packet(words);
  transport.send(line);
  refreshVoices();
});
const player = new Player(voices, refreshPlayer);
function refreshVoices() {
  preview.update(voices.slots.map(slot => slot ? tuning(slot.note, spec).hz : 0));
  for (let i = 0; i < 2; i++) {
    const slot = voices.slots[i];
    $("voice" + i).textContent = slot ? noteName(slot.note) + " · " + tuning(slot.note, spec).hz.toFixed(1) + " Hz" : "Silent";
  }
  for (const element of $("keys").children)
    element.classList.toggle("active", voices.slots.some(slot => slot?.note === Number(element.dataset.note)));
}
function refreshPlayer() {
  $("playing").textContent = !player.track ? "Stopped" : player.timer === null ? source + " paused" : source + " playing";
  $("pause").disabled = !player.track;
  $("pause").textContent = player.timer === null && player.track ? "Resume" : "Pause";
  $("stop").disabled = !player.track;
  const activeStep = player.track && source === "Sequence" && player.timer !== null ?
    Math.floor((performance.now() - player.startTime) / beat) : -1;
  Array.from($("steps").children).forEach((step, i) => step.classList.toggle("current", i === activeStep));
}
function silence() {
  keys.clear();
  pointers.clear();
  player.stop();
}
function error(message) { $("message").textContent = message; }
$("mute").onclick = $("stop").onclick = silence;
$("preview").onchange = async event => {
  try {
    await preview.enable(event.target.checked);
    refreshVoices();
  } catch (err) {
    event.target.checked = false;
    error(err.message);
  }
};
$("pause").onclick = () => player.timer === null ? player.play() : player.pause();
function releaseKeys() {
  for (const id of keys.keys()) voices.off(id);
  for (const id of pointers.values()) voices.off(id);
  for (const key of $("keys").children) voices.off("button-" + key.dataset.note);
  keys.clear();
  pointers.clear();
}
window.addEventListener("blur", releaseKeys);
window.addEventListener("pagehide", silence);
document.addEventListener("visibilitychange", () => { if (document.hidden) releaseKeys(); });
for (let i = 0; i < 2; i++)
  $("enable" + i).onchange = event => voices.enable(i, event.target.checked);

const piano = [
  ["a",0],["w",1],["s",2],["e",3],["d",4],["f",5],["t",6],
  ["g",7],["y",8],["h",9],["u",10],["j",11],["k",12]
];
for (let i = 2; i <= 7; i++) $("octave").add(new Option(String(i), i, false, i === 4));
function rebuildKeys() {
  $("keys").replaceChildren();
  const base = 12 * (1 + Number($("octave").value));
  let whites = 0;
  for (const [letter, offset] of piano) {
    const note = base + offset, key = document.createElement("button");
    const dark = [1,3,6,8,10].includes(offset);
    key.className = "key" + (dark ? " dark" : "");
    key.dataset.note = note;
    key.setAttribute("aria-label", noteName(note) + " (" + letter.toUpperCase() + ")");
    key.append(document.createTextNode(noteName(note)));
    const hint = document.createElement("small");
    hint.textContent = letter.toUpperCase();
    key.append(hint);
    if (dark) key.style.left = `calc(6px + (100% - 12px) * ${whites / 8})`;
    else whites++;
    key.onpointerdown = event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const id = "pointer-" + event.pointerId;
      key.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, id);
      voices.on(id, note);
    };
    key.onpointerup = key.onpointercancel = key.onlostpointercapture = event => {
      const id = pointers.get(event.pointerId);
      if (id) voices.off(id);
      pointers.delete(event.pointerId);
    };
    key.onkeydown = event => {
      if ((event.key === " " || event.key === "Enter") && !event.repeat) {
        event.preventDefault(); voices.on("button-" + note, note);
      }
    };
    key.onkeyup = key.onblur = () => voices.off("button-" + note);
    $("keys").append(key);
  }
}
$("octave").onchange = () => { silence(); rebuildKeys(); };
window.addEventListener("keydown", event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      ["INPUT","SELECT","TEXTAREA"].includes(event.target.tagName)) return;
  const letter = event.key.toLowerCase();
  const key = piano.find(([name]) => name === letter);
  if (!key || keys.has(event.code)) return;
  keys.set(event.code, true);
  voices.on(event.code, 12 * (1 + Number($("octave").value)) + key[1]);
});
window.addEventListener("keyup", event => {
  if (keys.delete(event.code)) voices.off(event.code);
});

function loadDemo() {
  silence();
  $("steps").replaceChildren();
  demo.forEach((chord, i) => {
    const cell = document.createElement("div"), number = document.createElement("strong");
    cell.className = "step"; number.textContent = String(i + 1); cell.append(number);
    chord.forEach((note, part) => {
      const select = document.createElement("select");
      select.setAttribute("aria-label", `Step ${i+1}, part ${part+1}`);
      select.add(new Option("Rest", ""));
      for (let n = 35; n <= 95; n++) select.add(new Option(noteName(n), n, false, n === note));
      select.onchange = silence;
      cell.append(select);
    });
    $("steps").append(cell);
  });
}
$("demo").onclick = loadDemo;
$("sequence").onclick = () => {
  try {
    const steps = Array.from($("steps").children, cell =>
      Array.from(cell.querySelectorAll("select"), s => s.value === "" ? null : Number(s.value)));
    const bpm = $("tempo").valueAsNumber, track = sequence(steps, bpm);
    source = "Sequence"; beat = 30000 / bpm; error(""); player.play(track);
  } catch (err) { error(err.message); }
};
$("tempo").onchange = silence;
let midiRequest = 0;
async function loadMidi(name, read) {
  const request = ++midiRequest;
  silence(); midi = null; $("play-midi").disabled = true; error("");
  $("midi-info").textContent = name ? "Loading " + name + "…" : "Type 0 or type 1 · .mid / .midi";
  if (!name) return;
  try {
    const bytes = await read();
    if (request !== midiRequest) return;
    if (bytes.byteLength > 4_000_000) throw Error("MIDI file exceeds 4 MB");
    midi = parseMidi(new Uint8Array(bytes));
    $("midi-info").textContent = name + " · " + (midi.end / 1000).toFixed(1) + " s" +
      (midi.skipped.length ? " · Ignored " + midi.skipped.join(", ") : "");
    $("play-midi").disabled = false;
  } catch (err) {
    if (request !== midiRequest) return;
    $("midi-info").textContent = name;
    error(err.message);
  }
}
$("midi-song").onchange = event => {
  const name = event.target.value;
  $("midi").value = "";
  void loadMidi(name, async () => {
    const response = await fetch(encodeURIComponent(name));
    if (!response.ok) throw Error("Could not load " + name);
    return response.arrayBuffer();
  });
};
$("midi").onchange = event => {
  const file = event.target.files[0];
  $("midi-song").value = "";
  void loadMidi(file?.name, async () => {
    if (file.size > 4_000_000) throw Error("MIDI file exceeds 4 MB");
    return file.arrayBuffer();
  });
};
$("play-midi").onclick = () => { if (midi) { silence(); source = "MIDI"; player.play(midi); } };

async function disconnect(message = "") {
  const old = board;
  board = null; transport = mock;
  silence();
  $("connect").disabled = true;
  try { await old?.close(); } catch (err) { message ||= err.message; }
  $("connect").textContent = "Connect board"; $("connect").disabled = false;
  $("status").textContent = ""; $("status").classList.remove("connected"); error(message);
}
$("connect").onclick = async () => {
  if (board) return disconnect();
  if (!navigator.serial) return error("WebSerial requires a compatible Chromium browser on localhost or HTTPS.");
  $("connect").disabled = true;
  try {
    silence();
    const port = await navigator.serial.requestPort();
    const link = new SerialTransport(port, err => {
      if (transport === link) void disconnect(err.message);
    });
    board = link;
    await link.open();
    transport = link; silence();
    $("status").textContent = "Board connected"; $("status").classList.add("connected"); $("connect").textContent = "Disconnect"; error("");
    $("connect").disabled = false;
  } catch (err) { await disconnect(err.message); }
};
const tabs = [$('sequence-tab'), $('midi-tab')];
function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !active;
  }
}
for (const tab of tabs) {
  tab.onclick = () => selectTab(tab);
  tab.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] :
      tabs.find(candidate => candidate !== tab);
    selectTab(next);
    next.focus();
  };
}
rebuildKeys();
loadDemo();
