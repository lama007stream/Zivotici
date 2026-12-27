"use strict";
/* Runtime simulace skutečného app.js přes DOM stub: 30 herních dní při 3×.
   Spuštění: node tests/runtime-sim.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("node:assert/strict");
const root = path.join(__dirname, "..");
/* Pevné semínko: simulace je opakovatelná. */
let seed = 20261227;
Math.random = () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
  x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
  return ((x ^ x >>> 14) >>> 0) / 4294967296;
};

class El {
  constructor(tag) {
    this.tagName = (tag || "div").toUpperCase();
    this.children = []; this.dataset = {}; this.style = {};
    this.classList = { _s: new Set(),
      add: (c) => this.classList._s.add(c), remove: (c) => this.classList._s.delete(c),
      toggle: (c, force) => { if (force) this.classList._s.add(c); else this.classList._s.delete(c); },
      contains: (c) => this.classList._s.has(c) };
    this._listeners = {}; this.hidden = false; this.value = ""; this.textContent = "";
    this.scrollLeft = 0; this.scrollTop = 0; this.disabled = false;
  }
  set innerHTML(v) { this._html = v; this.children = []; }
  get innerHTML() { return this._html || ""; }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  setAttribute() {} getAttribute() { return null; }
  hasAttribute(name) { return name in this.dataset || this._attrs && this._attrs[name]; }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 390, height: 304 }; }
  getContext() {
    const grad = { addColorStop() {} };
    return new Proxy({}, { get: (t, k) => {
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
      if (typeof k === "string") return t[k] !== undefined ? t[k] : () => {};
      return undefined;
    }, set: (t, k, v) => { t[k] = v; return true; } });
  }
  focus() {} select() {} setSelectionRange() {}
  closest() { return this._closest || null; }
}
const elements = new Map();
function el(id) {
  if (!elements.has(id)) { const e = new El("div"); e.id = id; elements.set(id, e); }
  return elements.get(id);
}
const tabs = ["home", "city", "people", "build", "diary", "settings"].map(tab => {
  const b = new El("button"); b.dataset.tab = tab; return b;
});
const speeds = [0, 1, 3].map(speed => {
  const b = new El("button"); b.dataset.speed = String(speed); return b;
});
let rafCallback = null;
const storage = new Map();
const sandbox = {
  console, Math, JSON, Date, performance: { now: () => 0 },
  setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {},
  localStorage: {
    getItem: (k) => storage.has(k) ? storage.get(k) : null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  },
  navigator: {},
  location: { protocol: "http:", hostname: "localhost" },
  history: { pushState() {}, back() {} },
  requestAnimationFrame: (fn) => { rafCallback = fn; },
  btoa: (s) => Buffer.from(s, "binary").toString("base64"),
  atob: (s) => Buffer.from(s, "base64").toString("binary"),
  escape, unescape
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.document = {
  getElementById: el,
  createElement: (tag) => new El(tag),
  createTextNode: (text) => { const e = new El("span"); e.textContent = text; return e; },
  querySelectorAll: (sel) => sel.includes("#tabs") ? tabs : sel.includes(".speed") ? speeds : [],
  addEventListener() {}
};
sandbox.addEventListener = () => {};
el("eventBackdrop").hidden = true;
el("sheet").hidden = true;
el("sheetBackdrop").hidden = true;
vm.createContext(sandbox);
for (const file of ["data.js", "core.js", "app.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), sandbox, { filename: file });
}
function clickSheet(dataset) {
  const btn = new El("button");
  btn.dataset = dataset;
  btn._attrs = {};
  for (const key of Object.keys(dataset)) {
    const attr = "data-" + key.replace(/[A-Z]/g, c => "-" + c.toLowerCase());
    btn._attrs[attr] = "1";
  }
  btn.parentElement = new El("div");
  const ev = { target: { closest: () => btn } };
  for (const fn of el("sheetBody")._listeners.click || []) fn(ev);
}
function openTab(tab) {
  const btn = tabs.find(b => b.dataset.tab === tab);
  for (const fn of btn._listeners.click || []) fn();
}
/* Interakce přes skutečné panely a handlery */
openTab("settings");
el("cheatCode").value = "penize";
for (let i = 0; i < 12; i++) clickSheet({ v2: "cheat" });
openTab("build");
const catalog = sandbox.ZivoticiData.CATALOG;
for (const cat of ["pohovky", "kuchyne", "elektronika", "zahrada", "hudba", "deti"]) {
  const item = catalog.find(i => i.category === cat && i.price < 6000) || catalog.find(i => i.category === cat);
  clickSheet({ v2: "buy-catalog", item: item.id });
}
clickSheet({ v2: "build", group: "floor", option: "dub" });
clickSheet({ v2: "build", group: "pool", option: "nafukovaci" });
clickSheet({ buypet: "dog" });
clickSheet({ buypet: "cat" });
openTab("city");
clickSheet({ v2: "travel", place: "park" });
openTab("people");
el("casName").value = "Simulační Teen";
el("casStage").value = "teen";
el("casTrait1").value = "aktivni"; el("casTrait2").value = "vtipalek"; el("casTrait3").value = "genius";
el("casAspiration").value = "sportovni-legenda";
el("casHairStyle").value = "Kudrnaté"; el("casVoice").value = "Veselý";
el("casWalk").value = "Energická"; el("casFear").value = "Tma";
clickSheet({ v2: "add-sim" });
el("occult-anna").value = "spellcaster";
clickSheet({ v2: "transform", sim: "anna" });
el("social2-martin").value = "romanticke-flirtovat";
clickSheet({ v2: "social2", target: "martin" });
openTab("settings");
clickSheet({ v2: "cheat" }); /* prázdný kód: nesmí spadnout */
el("cheatCode").value = "penize";
clickSheet({ v2: "cheat" });
clickSheet({ v2: "gig", gig: "gig-0" });
openTab("settings");
el("cheatCode").value = "potreby";
clickSheet({ v2: "cheat" }); /* doplnit potřeby, ať večírek nepřeruší vyčerpání */
openTab("city");
clickSheet({ v2: "party", party: "grilovacka" });
openTab("settings");
clickSheet({ v2: "buy-business", business: "kavarna" });
openTab("people");
el("spell-anna").value = "spell-0";
clickSheet({ v2: "cast", sim: "anna" });
clickSheet({ adopt: "1" });
if (el("eventChoices").children[0] && el("eventChoices").children[0].onclick) {
  el("babyName").value = "Simulační Miminko";
  el("eventChoices").children[0].onclick();
}
openTab("diary");
clickSheet({ v2: "buy-ingredient", ing: "zelenina" });
clickSheet({ v2: "plant", plant: "plant-0" });
clickSheet({ v2: "find-collectible" });
/* Rodinná akce klepnutím přes panel + klepnutí na podlahu */
openTab("people");
clickSheet({ family: "familyStory", target: "elena" });
for (const fn of el("house")._listeners.click || []) fn({ clientX: 195, clientY: 130 });
/* Rychlost 3× a 30 herních dní */
for (const fn of speeds[2]._listeners.click || []) fn();
let now = 0, frames = 0, eventsClicked = 0;
const targetFrames = 92000; /* 0,48 herní minuty / snímek při 3× */
while (frames < targetFrames) {
  const cb = rafCallback; rafCallback = null;
  assert.ok(cb, "requestAnimationFrame běží");
  now += 100; frames++;
  cb(now);
  if (!el("eventBackdrop").hidden && el("eventChoices").children.length) {
    const btn = el("eventChoices").children[0];
    if (btn.onclick) { btn.onclick(); eventsClicked++; }
  }
}
const raw = storage.get("zivotici-save-v1");
assert.ok(raw, "autosave existuje");
const state = JSON.parse(raw);
const day = Math.floor(state.totalMinutes / 1440) + 1;
console.log(JSON.stringify({
  frames, day, money: state.money, sims: state.sims.map(s => s.name + ":" + s.stage + ":" + s.occult),
  pets: state.pets.map(p => p.type + ":" + p.name), placed: state.placed.length,
  house: state.house, stats: state.stats, eventsClicked,
  diary: state.diary.length, collection: state.collection.length
}, null, 2));
assert.ok(day >= 30, "aspoň 30 herních dní, je " + day);
assert.ok(state.placed.length >= 4, "umístěný nábytek");
assert.ok(state.pets.length >= 2, "mazlíčci");
assert.ok(state.sims.length >= 4, "CAS člen");
assert.ok(state.sims.some(s => s.occult === "spellcaster"), "nadpřirozená proměna");
assert.ok(state.stats.actionsDone > 100, "dokončené akce " + state.stats.actionsDone);
assert.ok(state.stats.eventsSeen >= 5, "události " + state.stats.eventsSeen);
assert.ok(state.stats.parties >= 1, "večírek");
assert.ok(state.business, "podnik");
assert.ok(state.stats.spells >= 1, "kouzlo");
assert.ok(state.sims.some(s => s.name === "Simulační Miminko"), "dítě");
for (const sim of state.sims) {
  for (const [k, v] of Object.entries(sim.needs)) {
    assert.ok(v >= 0 && v <= 100, sim.name + " " + k + "=" + v);
  }
}
assert.ok(state.money > -200000, "peníze v rozumných mezích: " + state.money);
/* Hratelnost v3.0.3: potřeby, stání, peníze, škola a spánek dítěte */
assert.ok(state.stats.minNeedObserved >= 0, "nejnižší potřeba " + state.stats.minNeedObserved);
assert.ok(state.stats.lowNeedMinutes < 300, "minut pod 15: " + state.stats.lowNeedMinutes);
assert.ok(state.stats.minMoneyObserved > -5000, "nejnižší peníze " + state.stats.minMoneyObserved);
assert.ok(state.stats.schoolDays >= 8, "školních dní " + state.stats.schoolDays);
assert.ok(state.stats.sleepActions >= 15, "spánků " + state.stats.sleepActions);
assert.ok(state.stats.dailyGoalsDone >= 3, "denních cílů " + state.stats.dailyGoalsDone);
for (const sim of state.sims) {
  assert.ok((sim.maxIdleMinutes || 0) < 45,
    sim.name + " stál/a bez akce " + Math.round(sim.maxIdleMinutes || 0) + " min");
}
console.log(JSON.stringify({ gameplay: {
  minNeed: state.stats.minNeedObserved,
  lowNeedMinutes: Math.round(state.stats.lowNeedMinutes),
  minMoney: state.stats.minMoneyObserved,
  schoolDays: state.stats.schoolDays,
  sleepActions: state.stats.sleepActions,
  dailyGoalsDone: state.stats.dailyGoalsDone,
  maxIdle: state.sims.map(s => s.name + ":" + Math.round(s.maxIdleMinutes || 0))
} }));
console.log("RUNTIME SIM OK");
