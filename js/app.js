// app.js: the screens of LearnWord and what each button does.
//
// Screens (the part after # in the address picks the screen):
//   #/            Home: save a new word + your word list
//   #/word/<id>   Word card: pronunciation, audio, meaning, examples, review buttons
//   #/settings    Reminder pattern, hours, today's lineup
//   #/setup       Connect the app to your private GitHub repo (one time)

import { getConfig, isConfigured, readJson, saveConfig, testConnection, updateJson } from "./github.js";
import { speak } from "./speech.js";

const $view = document.getElementById("view");
const LADDER_DAYS = [1, 2, 4, 7, 15, 30]; // same ladder as scripts/common.py
const TYPES = ["auto", "word", "phrase", "idiom", "slang"];
const EMPTY = { version: 1, words: [] };

let words = JSON.parse(localStorage.getItem("lw_cache") || "null") || EMPTY;
let filter = "all";
let search = "";
let pollTimer = null;

// ---------- small helpers ----------
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
const addDays = (iso, n) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
};
const typeOf = (w) => (w.type && w.type !== "auto" ? w.type : w.detectedType || "word");

function cache(data) {
  words = data;
  localStorage.setItem("lw_cache", JSON.stringify(data));
}

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2500);
}

async function refresh() {
  const { data } = await readJson("words.json", EMPTY);
  cache(data);
  return data;
}

// While a word is still "pending", check GitHub every 10 seconds (for up to 3 minutes)
// so its card appears on its own once the robot finishes.
function watchPending() {
  clearInterval(pollTimer);
  let tries = 0;
  pollTimer = setInterval(async () => {
    tries++;
    if (tries > 18 || !words.words.some((w) => w.status === "pending")) return clearInterval(pollTimer);
    await refresh().catch(() => {});
    // Don't redraw while you're typing, or your text would vanish.
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if (!typing) route();
  }, 10000);
}

// ---------- router ----------
function route() {
  const hash = location.hash || "#/";
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("on", hash === a.getAttribute("href")));
  if (!isConfigured() && hash !== "#/setup") return (location.hash = "#/setup");
  if (hash.startsWith("#/word/")) return renderWord(decodeURIComponent(hash.slice(7)));
  if (hash === "#/settings") return renderSettings();
  if (hash === "#/setup") return renderSetup();
  return renderHome();
}
window.addEventListener("hashchange", route);

// ---------- Home ----------
function renderHome() {
  const list = words.words
    .filter((w) => filter === "all" || typeOf(w) === filter)
    .filter((w) => !search || w.text.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.added.localeCompare(a.added));

  $view.innerHTML = `
    <form id="add" class="card">
      <input id="term" placeholder="Heard a new word or phrase?" autocomplete="off" autocapitalize="none" required />
      <div class="chips" id="typePick">
        ${TYPES.map((t, i) => `<button type="button" data-type="${t}" class="chip ${i === 0 ? "on" : ""}">${t === "auto" ? "Auto" : cap(t)}</button>`).join("")}
      </div>
      <button class="primary" type="submit">Save</button>
    </form>

    <div class="row">
      <input id="search" placeholder="Search your words" value="${esc(search)}" />
    </div>
    <div class="chips" id="filter">
      ${["all", "word", "phrase", "idiom", "slang"].map((t) => `<button data-f="${t}" class="chip ${filter === t ? "on" : ""}">${t === "all" ? "All" : t === "slang" ? "Slang" : cap(t) + "s"}</button>`).join("")}
    </div>

    <p class="muted">${words.words.length} saved</p>
    <ul class="list">
      ${list.map((w) => `
        <li><a href="#/word/${encodeURIComponent(w.id)}">
          <span class="term">${esc(w.text)}</span>
          <span class="badge ${typeOf(w)}">${typeOf(w)}</span>
          ${w.status === "pending" ? `<span class="dot pending" title="Getting details"></span>` : ""}
          ${w.status === "error" ? `<span class="dot error" title="Needs retry"></span>` : ""}
        </a></li>`).join("") || `<li class="muted empty">No words yet. Save your first one above.</li>`}
    </ul>`;

  let pickedType = "auto";
  $view.querySelector("#typePick").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    pickedType = b.dataset.type;
    $view.querySelectorAll("#typePick .chip").forEach((c) => c.classList.toggle("on", c === b));
  };
  $view.querySelector("#filter").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) { filter = b.dataset.f; renderHome(); }
  };
  $view.querySelector("#search").oninput = (e) => {
    search = e.target.value;
    renderHome();
    const s = $view.querySelector("#search");
    s.focus();
    s.setSelectionRange(s.value.length, s.value.length);
  };
  $view.querySelector("#add").onsubmit = async (e) => {
    e.preventDefault();
    const text = $view.querySelector("#term").value.trim();
    if (!text) return;
    if (words.words.some((w) => w.text.toLowerCase() === text.toLowerCase())) return toast("Already saved!");
    const btn = e.target.querySelector(".primary");
    btn.disabled = true;
    btn.textContent = "Saving…";
    try {
      const added = await saveWord(text, pickedType);
      toast(added ? "Saved! Details arrive in about a minute." : "Already saved!");
      renderHome();
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
      btn.textContent = "Save";
    }
  };
}


// Save one new word to words.json. Used by the Save button AND by Siri's link.
// Returns false if the word was already saved (checked against the newest file on GitHub).
async function saveWord(text, type = "auto") {
  const word = {
    id: "w" + Date.now() + Math.floor(Math.random() * 900 + 100),
    text,
    type: TYPES.includes(type) ? type : "auto",
    added: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
    status: "pending",
  };
  const { data, result } = await updateJson("words.json", EMPTY, (d) => {
    if (d.words.some((w) => w.text.toLowerCase() === text.toLowerCase())) return false;
    d.words.push(word);
    return true;
  }, `Add "${text}"`);
  cache(data);
  if (result) watchPending();
  return result;
}

// ---------- Siri link: .../learnword-app/?add=bite%20the%20bullet ----------
// The Siri Shortcut opens this address. We read the word from the address,
// save it like the Save button would, and show a big "Saved" message.
function takeWordFromLink() {
  const params = new URLSearchParams(location.search);
  const text = (params.get("add") || "").trim();
  if (!text) return null;
  // Remove ?add=... from the address so a page refresh can't save it twice.
  history.replaceState(null, "", location.pathname + location.hash);
  return { text, type: (params.get("type") || "auto").toLowerCase() };
}

function banner(html, kind) {
  const b = document.getElementById("banner");
  b.className = "show " + kind;
  b.innerHTML = html;
  clearTimeout(banner.t);
  banner.t = setTimeout(() => (b.className = ""), 6000);
}

async function handleSiriLink() {
  const fromLink = takeWordFromLink() || JSON.parse(localStorage.getItem("lw_waiting") || "null");
  if (!fromLink) return;
  if (!isConfigured()) {
    // Not connected yet: remember the word and save it right after Setup.
    localStorage.setItem("lw_waiting", JSON.stringify(fromLink));
    return;
  }
  localStorage.removeItem("lw_waiting");
  banner(`Saving “${esc(fromLink.text)}”…`, "busy");
  try {
    const added = await saveWord(fromLink.text, fromLink.type);
    banner(added ? `✅ Saved “${esc(fromLink.text)}”<small>Details arrive in about a minute.</small>`
                 : `👍 “${esc(fromLink.text)}” was already saved`, "ok");
    if (!location.hash.startsWith("#/word/")) location.hash = "#/";
    route();
  } catch (err) {
    banner(`❌ Couldn't save “${esc(fromLink.text)}”<small>${esc(err.message)}</small>`, "bad");
  }
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Word card ----------
function renderWord(id) {
  const w = words.words.find((x) => x.id === id);
  if (!w) {
    $view.innerHTML = `<p class="muted">Loading…</p>`;
    refresh().then((d) => (d.words.some((x) => x.id === id) ? renderWord(id) : ($view.innerHTML = `<p>Word not found.</p><a href="#/">Back</a>`)));
    return;
  }
  const c = w.card || {};
  const say = c.normalized || w.text;

  $view.innerHTML = `
    <a href="#/" class="back">‹ Words</a>
    <div class="card word">
      <h1>${esc(say)}</h1>
      <span class="badge ${typeOf(w)}">${typeOf(w)}</span>
      <div class="audio">
        <button id="normal" class="round" aria-label="Play normal speed">🔊</button>
        <button id="slow" class="round" aria-label="Play slowly">🐢</button>
      </div>
      ${w.status === "pending" ? `<p class="muted">⏳ Getting pronunciation, meaning and examples… (about a minute)</p>` : ""}
      ${w.status === "error" ? `<p class="error">Couldn't get the details: ${esc(w.error || "")}</p><button id="retry" class="primary">Try again</button>` : ""}
      ${c.syllables ? `<p class="syll">${esc(c.syllables)}</p>` : ""}
      ${c.ipa ? `<p class="muted ipa">/${esc(c.ipa.replace(/^\/|\/$/g, ""))}/</p>` : ""}
      ${c.meaning ? `<h2>Meaning</h2><p>${esc(c.meaning)}</p>` : ""}
      ${(c.examples || []).length ? `<h2>In real life</h2>` : ""}
      ${(c.examples || []).map((ex) => `
        <div class="example">
          <p class="situation">${esc(ex.situation)}</p>
          ${(ex.lines || []).map((l) => `<p class="line">${esc(l)} <button class="mini" data-say="${esc(l.replace(/^[AB]:\s*/, ""))}">🔊</button></p>`).join("")}
        </div>`).join("")}
    </div>

    ${w.status === "ready" ? `
    <div class="card">
      <p class="muted">${reviewNote(w)}</p>
      <div class="two">
        <button id="knew" class="good">Knew it ✅</button>
        <button id="learning" class="again">Still learning 🔁</button>
      </div>
    </div>` : ""}

    <button id="delete" class="link danger">Delete this word</button>`;

  $view.querySelector("#normal").onclick = () => speak(say);
  $view.querySelector("#slow").onclick = () => speak(say, true);
  $view.querySelectorAll("[data-say]").forEach((b) => (b.onclick = () => speak(b.dataset.say)));

  const knew = $view.querySelector("#knew");
  if (knew) knew.onclick = () => review(w.id, true);
  const learning = $view.querySelector("#learning");
  if (learning) learning.onclick = () => review(w.id, false);

  const retry = $view.querySelector("#retry");
  if (retry) retry.onclick = () => change(w.id, (x) => { x.status = "pending"; delete x.error; }, `Retry "${w.text}"`, "Trying again…").then(watchPending);

  $view.querySelector("#delete").onclick = async () => {
    if (!confirm(`Delete "${w.text}"?`)) return;
    const { data } = await updateJson("words.json", EMPTY, (d) => { d.words = d.words.filter((x) => x.id !== w.id); }, `Delete "${w.text}"`);
    cache(data);
    location.hash = "#/";
  };

  if (w.status === "pending") watchPending();
}

function reviewNote(w) {
  if (!w.reviews || !w.reviews.length) return "Tap one after a reminder. It decides when this word comes back.";
  const days = LADDER_DAYS[w.box || 0];
  return `Step ${(w.box || 0) + 1} of ${LADDER_DAYS.length}: next review ${w.nextReview} (every ${days} day${days > 1 ? "s" : ""}).`;
}

// Leitner spaced repetition: "Knew it" climbs one step, "Still learning" goes back to step 1.
function review(id, knewIt) {
  return change(id, (w) => {
    const today = todayISO();
    w.box = knewIt ? Math.min((w.box || 0) + 1, LADDER_DAYS.length - 1) : 0;
    w.nextReview = addDays(today, LADDER_DAYS[w.box]);
    w.reviews = [...(w.reviews || []), { date: today, result: knewIt ? "knew" : "learning" }].slice(-30);
  }, `Review "${id}"`, knewIt ? "Nice! It'll come back later." : "Got it, you'll see it again tomorrow.");
}

async function change(id, fn, message, doneMsg) {
  try {
    const { data } = await updateJson("words.json", EMPTY, (d) => {
      const w = d.words.find((x) => x.id === id);
      if (w) fn(w);
    }, message);
    cache(data);
    toast(doneMsg);
    route();
  } catch (err) {
    toast(err.message);
  }
}

// ---------- Settings ----------
async function renderSettings() {
  $view.innerHTML = `<p class="muted">Loading settings…</p>`;
  let settings, schedule;
  try {
    [{ data: settings }, { data: schedule }] = await Promise.all([
      readJson("settings.json", {}),
      readJson("schedule.json", {}),
    ]);
  } catch (err) {
    $view.innerHTML = `<p class="error">${esc(err.message)}</p>`;
    return;
  }
  const s = { pattern: "morning_random", customMorning: 2, customRandom: 4, morningStart: 7, morningEnd: 9, dayEnd: 21, sameDayBoost: true, timezone: "America/Chicago", ...settings };
  const patterns = [
    ["morning_random", "Morning + random", "2 between morning hours, then 4 at random times"],
    ["morning_kick", "Morning kick", "3 in the morning only"],
    ["random_all_day", "Random all day", "5 to 8 at random times"],
    ["custom", "Custom", "Pick your own numbers below"],
  ];
  const hour = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;
  const hourSelect = (name, val, min, max) =>
    `<select name="${name}">${Array.from({ length: max - min + 1 }, (_, i) => min + i).map((h) => `<option value="${h}" ${h === val ? "selected" : ""}>${hour(h)}</option>`).join("")}</select>`;

  // schedule.json keeps a few days: { days: { "2026-12-16": [...] } } (older files: { date, items })
  const lineup = (schedule && schedule.days && schedule.days[todayISO()]) || (schedule && schedule.date === todayISO() ? schedule.items || [] : []);

  $view.innerHTML = `
    <form id="settings">
      <div class="card">
        <h2>Reminder pattern</h2>
        ${patterns.map(([v, label, desc]) => `
          <label class="radio"><input type="radio" name="pattern" value="${v}" ${s.pattern === v ? "checked" : ""}/>
            <span><b>${label}</b><br/><small class="muted">${desc}</small></span></label>`).join("")}
        <div class="row nums">
          <label>Morning <input type="number" name="customMorning" min="0" max="10" value="${s.customMorning}"/></label>
          <label>Random <input type="number" name="customRandom" min="0" max="15" value="${s.customRandom}"/></label>
        </div>
      </div>
      <div class="card">
        <h2>Hours</h2>
        <label class="line-label">Morning starts ${hourSelect("morningStart", s.morningStart, 5, 11)}</label>
        <label class="line-label">Morning ends ${hourSelect("morningEnd", s.morningEnd, 6, 12)}</label>
        <label class="line-label">Last reminder before ${hourSelect("dayEnd", s.dayEnd, 13, 23)}</label>
        <label class="radio"><input type="checkbox" name="sameDayBoost" ${s.sameDayBoost ? "checked" : ""}/>
          <span><b>Same-day boost</b><br/><small class="muted">A new word comes back ~2 hours later and in the evening</small></span></label>
      </div>
      <button class="primary" type="submit">Save settings</button>
      <p class="muted small">Changes apply from tomorrow morning's plan.</p>
    </form>

    <div class="card">
      <h2>Today's lineup</h2>
      ${lineup.length ? `<ul class="lineup">${lineup.map((i) => `<li><span>${new Date(i.time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span> <a href="#/word/${encodeURIComponent(i.wordId)}">${esc(i.text)}</a></li>`).join("")}</ul>` : `<p class="muted">Nothing planned yet today. Plans are booked a day ahead, several checks a day.</p>`}
    </div>

    <a class="link" href="#/setup">Connection settings</a>`;

  $view.querySelector("#settings").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const next = {
      pattern: f.get("pattern"),
      customMorning: +f.get("customMorning"),
      customRandom: +f.get("customRandom"),
      morningStart: +f.get("morningStart"),
      morningEnd: +f.get("morningEnd"),
      dayEnd: +f.get("dayEnd"),
      sameDayBoost: f.get("sameDayBoost") === "on",
    };
    if (next.morningEnd <= next.morningStart) return toast("Morning must end after it starts.");
    if (next.dayEnd <= next.morningEnd) return toast("Last reminder must be after the morning.");
    try {
      await updateJson("settings.json", {}, (d) => Object.assign(d, next), "Update settings");
      toast("Settings saved.");
    } catch (err) {
      toast(err.message);
    }
  };
}

// ---------- Setup ----------
// If Siri sent a word before this browser was connected, say so clearly.
function waitingNote() {
  const w = JSON.parse(localStorage.getItem("lw_waiting") || "null");
  return w ? `<p class="error">Siri sent “${esc(w.text)}”, but this browser isn't connected yet. Paste your token below and it will be saved right away.</p>` : "";
}

function renderSetup() {
  const c = getConfig();
  $view.innerHTML = `
    <div class="card">
      <h2>Connect your words</h2>
      <p class="muted">One-time setup. Your token is stored only on this phone. See SETUP.md, step 2.</p>
      ${waitingNote()}
      <form id="setup">
        <label>GitHub username<input name="owner" value="${esc(c.owner)}" autocapitalize="none"/></label>
        <label>Private words repo<input name="repo" value="${esc(c.repo)}" autocapitalize="none"/></label>
        <label>Token<input name="token" type="password" value="${esc(c.token)}" placeholder="github_pat_…" autocapitalize="none"/></label>
        <button class="primary" type="submit">Connect</button>
      </form>
    </div>`;
  $view.querySelector("#setup").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    saveConfig({ owner: f.get("owner"), repo: f.get("repo"), token: f.get("token") });
    try {
      await testConnection();
      await refresh();
      toast("Connected!");
      location.hash = "#/";
      handleSiriLink();
    } catch (err) {
      toast(err.message);
    }
  };
}

// ---------- start ----------
handleSiriLink(); // first, so a word from Siri is remembered before any screen shows
route();
if (isConfigured()) {
  refresh()
    .then(() => { if (!["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) route(); })
    .catch((err) => toast(err.message));
}
