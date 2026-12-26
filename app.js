// Shortcuts and key colours ($ finds an element by its id)
const IOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform == "MacIntel" && navigator.maxTouchPoints > 1);
const $ = (i) => document.getElementById(i),
  L = "ABCDE",
  C = ["#d93025", "#e37400", "#188038", "#1a73e8", "#9334e6"];
const MODES = ["Patch", "Effects", "Custom"];

// Default button settings
const DEF = {
  ch: 1,
  Effects: [
    ["EFX", 2],
    ["Amp", 3],
    ["Mod", 6],
    ["Delay", 7],
    ["Reverb", 8],
  ].map((a) => ({ n: a[0], cc: a[1], on: 100, off: 0 })),
  Custom: [...L].map((l) => ({ n: "Custom " + l, cc: "", on: 100, off: 0 })),
  Tap: { n: "Tap", cc: "", on: 100, off: 0 },
  Vol: { n: "Volume", cc: 72 },
};
let cfg = JSON.parse(JSON.stringify(DEF)),
  mode = 0,
  bank = 0,
  patch = -1,
  state = {},
  access,
  out;
try {
  Object.assign(cfg, JSON.parse(localStorage.mg30 || "{}"));
} catch (e) {}

// Screen messages and MIDI sending
const say = (t) => ($("info").textContent = t);
const pname = (p) => String((p >> 2) + 1).padStart(2, "0") + "ABCD"[p % 4];
function send(bytes) {
  if (!out) {
    say("Not connected");
    return false;
  }
  try {
    out.send(bytes);
    say(
      "Sent " +
        ((bytes[0] & 240) == 192
          ? "PC " + bytes[1]
          : "CC " + bytes[1] + " = " + bytes[2]),
    );
    return true;
  } catch (e) {
    say("Send failed. Reconnect.");
    return false;
  }
}
const cc = (n, v) =>
  n === "" ? (say("No CC set. Tap Edit buttons."), false) : send([175 + cfg.ch, +n, +v]);

// Connect to the pedal
function pick() {
  const list = [...access.outputs.values()].filter((o) => o.state != "disconnected");
  out = list.find((o) => /mg|nux/i.test(o.name)) || list[0];
  $("con").textContent = out ? "Connected" : "Connect";
  say(out ? out.name : "No pedal found. Check cable and OTG.");
}
$("con").onclick = async () => {
  if (!navigator.requestMIDIAccess)
    return say(
      IOS
        ? "Safari has no MIDI. Open this page in the Web MIDI Browser app."
        : "No MIDI here. Use Chrome.",
    );
  try {
    access = await navigator.requestMIDIAccess();
    access.onstatechange = pick;
    pick();
  } catch (e) {
    say("MIDI permission blocked");
  }
};

// Draw the screen and keys
function draw() {
  const m = MODES[mode];
  $("mode").textContent = "Mode: " + m;
  $("big").textContent = sampling
    ? playing
      ? "♪ " + playing
      : page
        ? "7–10"
        : "1–6"
    : m == "Patch"
      ? String(bank + 1).padStart(2, "0") +
        (patch >= 0 && patch >> 2 == bank ? "ABCD"[patch % 4] : "-")
      : m;
  $("down").disabled = $("up").disabled = m != "Patch";
  const keys = $("keys");
  keys.innerHTML = "";
  keys.classList.toggle("samples", sampling);
  const key = (label, name, color, on, press) => {
    const b = document.createElement("button");
    b.className = "k";
    b.style.setProperty("--c", color);
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    b.style.setProperty("--t", r * 0.3 + g * 0.6 + bl * 0.1 > 150 ? "#202124" : "#fff");
    if (on) b.classList.add("on");
    b.textContent = label;
    const s = document.createElement("small");
    s.textContent = name;
    b.append(s);
    b.onclick = press;
    keys.append(b);
    return b;
  };
  const buzz = () => navigator.vibrate && navigator.vibrate(30);
  if (sampling) {
    // page 0 shows samples 1-6, page 1 shows 7-10
    $("down").disabled = page == 0;
    $("up").disabled = page == 1;
    for (let n = page * 6 + 1; n <= Math.min(10, page * 6 + 6); n++) {
      const f = sample(n);
      key(
        n,
        f ? f.name.replace(/\.(mp3|wav)$/i, "") : "Add audio",
        C[(n - 1) % 5],
        playing == n,
        () => {
          buzz();
          f ? play(n) : choose(n);
        },
      );
    }
    key("←", "Back", C[4], false, () => {
      sampling = false;
      draw();
    });
    return;
  }
  [...L].forEach((l, i) => {
    const p = bank * 4 + i;
    if (i == 4) {
      key(l, "Samples", C[i], !!playing, () => {
        buzz();
        sampling = true;
        page = 0;
        draw();
      });
      return;
    }
    const b = key(
      l,
      m == "Patch" ? (p < 128 ? pname(p) : "--") : cfg[m][i].n,
      C[i],
      m == "Patch" ? p == patch : state[m + i],
    );
    if (m == "Patch" && p > 127) b.disabled = true;
    b.onclick = null;
    b.onpointerdown = () => {
      if (b.disabled) return;
      let ok;
      if (m == "Patch") {
        ok = send([191 + cfg.ch, p]);
        if (ok) {
          patch = p;
          state = {};
        }
      } else {
        const x = cfg[m][i];
        ok = cc(x.cc, state[m + i] ? x.off : x.on);
        if (ok) state[m + i] = !state[m + i];
      }
      if (ok) {
        buzz();
        draw();
      }
    };
  });
}

// Theme: background colour or image
let bgUrl;
const DEF_C = [...C];
try {
  JSON.parse(localStorage.mg30keys).forEach((c, i) => (C[i] = c));
} catch (e) {}

function saveColors() {
  try {
    localStorage.mg30keys = JSON.stringify(C);
  } catch (e) {}
  draw();
}

// One colour picker for each key
const pickers = [...L].map((l, i) => {
  const label = document.createElement("label"),
    input = document.createElement("input");
  input.type = "color";
  input.oninput = () => {
    C[i] = input.value;
    saveColors();
  };
  label.append(l + " ", input, " ");
  $("cols").append(label);
  return input;
});

// Picture or video inside the screen box
let shown, shownUrl, media;
function showDisplay() {
  const f = files.lcd;
  $("nodisp").hidden = !f;
  if (shown === f) return;
  shown = f;
  if (media) media.remove();
  URL.revokeObjectURL(shownUrl);
  media = null;
  $("lcd").classList.toggle("media", !!f);
  if (!f) return;
  const video = f.blob.type.startsWith("video/");
  media = document.createElement(video ? "video" : "img");
  media.id = "lcdmedia";
  if (video) media.muted = media.loop = media.autoplay = media.playsInline = true;
  media.onerror = () => say("Cannot show this file. Try another one.");
  media.src = shownUrl = URL.createObjectURL(f.blob);
  $("lcd").prepend(media);
}
$("disp").onclick = () => {
  $("dfile").value = "";
  $("dfile").click();
};
$("dfile").onchange = () => {
  const f = $("dfile").files[0];
  if (!f) return;
  files.lcd = { name: f.name, blob: f };
  store("lcd", files.lcd);
  showDisplay();
};
function dropDisplay() {
  delete files.lcd;
  store("lcd");
  showDisplay();
}
$("nodisp").onclick = dropDisplay;

function paint() {
  showDisplay();
  pickers.forEach((p, i) => (p.value = C[i]));
  URL.revokeObjectURL(bgUrl);
  const f = files.bg;
  bgUrl = f && URL.createObjectURL(f.blob);
  document.body.style.background = f ? `url("${bgUrl}") center/cover no-repeat` : "";
  $("noimg").disabled = !f;
}

function dropImage() {
  delete files.bg;
  store("bg");
  paint();
}
$("theme").onclick = () => {
  paint();
  $("td").showModal();
};
$("img").onclick = () => {
  $("pic").value = "";
  $("pic").click();
};
$("pic").onchange = () => {
  const f = $("pic").files[0];
  if (!f) return;
  files.bg = { name: f.name, blob: f };
  store("bg", files.bg);
  paint();
};
$("noimg").onclick = dropImage;
$("tdef").onclick = () => {
  C.splice(0, 5, ...DEF_C);
  saveColors();
  dropImage();
  dropDisplay();
};
$("tclose").onclick = () => $("td").close();

// Sample player and saved files
let page = 0,
  sampling = false,
  playing = 0,
  slot = 0,
  url,
  db;
// Your samples: put sample1 ... sample10 (.mp3 or .wav) next to index.html.
// Change the names here. They show on the buttons.
const MY_NAMES = Array.from({ length: 10 }, (_, i) => `Sample ${i + 1}`);
const mine = {};
const sample = (n) => files[n] || mine[n];
MY_NAMES.forEach(async (name, i) => {
  try {
    // use the MP3 if there is one, otherwise the WAV
    let r = await fetch(`sample${i + 1}.mp3`).catch(() => null);
    if (!r || !r.ok) r = await fetch(`sample${i + 1}.wav`);
    if (!r.ok) return;
    mine[i + 1] = { name, blob: await r.blob() };
    draw();
    if ($("dlg").open) form();
  } catch (e) {}
});
const files = {},
  player = new Audio();
function stop() {
  player.pause();
  playing = 0;
}
function play(n) {
  if (playing == n) {
    stop();
    say("Stopped");
    draw();
    return;
  }
  stop();
  URL.revokeObjectURL(url);
  url = URL.createObjectURL(sample(n).blob);
  player.src = url;
  playing = n;
  say("Playing " + sample(n).name);
  draw();
  player.play().catch((e) => {
    if (e.name != "AbortError") {
      playing = 0;
      draw();
      say("Cannot play this file. Try another file.");
    }
  });
}
player.onended = () => {
  playing = 0;
  say("Sample finished");
  draw();
};
function choose(n) {
  slot = n;
  $("file").value = "";
  $("file").click();
}
function store(n, v) {
  if (!db) return say("This will be lost when you close the app");
  const t = db.transaction("s", "readwrite");
  v ? t.objectStore("s").put(v, n) : t.objectStore("s").delete(n);
  t.onabort = () => say("Not enough storage to save this file");
}
$("file").onchange = () => {
  const f = $("file").files[0];
  if (!f) return;
  const n = slot;
  if (playing == n) stop();
  files[n] = { name: f.name, blob: f };
  say("Added sample " + n);
  store(n, files[n]);
  draw();
  form();
};
try {
  const q = indexedDB.open("mg30", 1);
  q.onupgradeneeded = () => q.result.createObjectStore("s");
  q.onsuccess = () => {
    db = q.result;
    const c = db.transaction("s").objectStore("s").openCursor();
    c.onsuccess = () => {
      const r = c.result;
      if (r) {
        files[r.key] = r.value;
        r.continue();
      } else {
        paint();
        draw();
      }
    };
  };
} catch (e) {}

// Top and bank buttons
$("mode").onclick = () => {
  sampling = false;
  mode = (mode + 1) % 3;
  draw();
};
$("up").onclick = () => {
  if (sampling) {
    page = 1;
    return draw();
  }
  bank = Math.min(31, bank + 1);
  draw();
};
$("down").onclick = () => {
  if (sampling) {
    page = 0;
    return draw();
  }
  bank = Math.max(0, bank - 1);
  draw();
};
$("tap").onclick = () => cc(cfg.Tap.cc, cfg.Tap.on);
$("full").onclick = async () => {
  try {
    await document.documentElement.requestFullscreen();
    await screen.orientation.lock("landscape");
  } catch (e) {
    say(
      IOS
        ? "For full screen: Share, then Add to Home Screen"
        : "Rotate your phone sideways",
    );
  }
  try {
    await navigator.wakeLock.request("screen");
  } catch (e) {}
};

// Edit buttons window
const rows = () => [...cfg.Effects.slice(0, 4), ...cfg.Custom.slice(0, 4), cfg.Tap];
function form() {
  $("ch").value = cfg.ch;
  $("tb").innerHTML = "<tr><td>Name<td>CC<td>On<td>Off</tr>";
  rows().forEach((r) => {
    const tr = $("tb").insertRow();
    ["n", "cc", "on", "off"].forEach((k) => {
      const td = tr.insertCell();
      if (!(k in r)) return;
      const i = document.createElement("input");
      if (k != "n") {
        i.type = "number";
        i.min = 0;
        i.max = 127;
      }
      i.value = r[k];
      i.onchange = () =>
        (r[k] =
          k == "n" || i.value === "" ? i.value : Math.max(0, Math.min(127, +i.value)));
      td.append(i);
    });
  });
  $("sm").innerHTML = "";
  for (let n = 1; n <= 10; n++) {
    const tr = $("sm").insertRow(),
      f = sample(n);
    tr.insertCell().textContent = n;
    tr.insertCell().textContent = f ? f.name : "Empty";
    const btn = (t, fn) => {
      const b = document.createElement("button");
      b.textContent = t;
      b.onclick = fn;
      tr.insertCell().append(b);
    };
    btn(sample(n) ? "Replace" : "Add audio", () => choose(n));
    if (files[n])
      btn("Remove", () => {
        if (playing == n) stop();
        delete files[n];
        store(n);
        draw();
        form();
      });
  }
}
$("set").onclick = () => {
  form();
  $("dlg").showModal();
};
$("save").onclick = () => {
  cfg.ch = Math.max(1, Math.min(16, +$("ch").value || 1));
  try {
    localStorage.mg30 = JSON.stringify(cfg);
  } catch (e) {}
  $("dlg").close();
  draw();
};
$("reset").onclick = () => {
  cfg = JSON.parse(JSON.stringify(DEF));
  form();
};

// Start the app
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("sw.js").catch(() => {});
paint();
draw();