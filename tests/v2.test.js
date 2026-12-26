"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../core.js");
const D = C.DATA;

test("databáze kompletní edice: minimální počty", () => {
  assert.ok(D.CATALOG.length >= 240, "katalog " + D.CATALOG.length);
  assert.ok(D.CATALOG_CATEGORIES.length >= 19);
  for (const cat of D.CATALOG_CATEGORIES) {
    assert.ok(D.CATALOG.filter(i => i.category === cat.id).length >= 8, cat.id);
  }
  assert.ok(Object.keys(C.TRAITS).length >= 60, "vlastnosti");
  assert.ok(D.ASPIRATIONS.length >= 30);
  assert.ok(Object.keys(C.SKILLS).length >= 24);
  assert.ok(C.JOBS.length >= 20);
  assert.ok(D.RECIPES.length >= 70);
  assert.ok(D.PLANTS.length >= 30);
  assert.ok(D.COLLECTIBLES.length >= 60);
  assert.ok(D.SOCIAL2.length >= 80);
  assert.ok(C.EVENTS.length >= 150, "události " + C.EVENTS.length);
  assert.ok(D.PLACES.length >= 24);
  assert.ok(D.NPC_FAMILIES.length >= 16);
  assert.ok(D.SPELLS.length >= 20);
  assert.equal(C.VERSION, "3.0.0");
  const ids = new Set(D.CATALOG.map(i => i.id));
  assert.equal(ids.size, D.CATALOG.length, "unikátní id katalogu");
  for (const item of D.CATALOG) assert.ok(item.price > 0 && item.effect > 0 && item.label, item.id);
});

test("migrace v1 save na v2.1 bez ztráty domácnosti", () => {
  const v1 = {
    saveVersion: 1, version: "1.0.0", totalMinutes: 5000, money: 7777, speed: 1,
    selectedId: "anna",
    sims: [
      { id: "anna", name: "Anna", hair: "#111", clothes: "#222", skin: "#f2c49b", trait: "kuchar",
        job: "ucitel", stage: "adult", ageDays: 0, bornDay: 1, birthday: 4, parentIds: [],
        partnerId: "martin", pregnant: null, careerLevel: 2, careerPoints: 10,
        skills: { cooking: 50 }, needs: { hunger: 60, energy: 60, hygiene: 60, bladder: 60, fun: 60, social: 60 },
        x: 20, y: 20, path: [], queue: [], current: null },
      { id: "martin", name: "Martin", hair: "#111", clothes: "#333", skin: "#e8b58c", trait: "pracovity",
        job: "programator", stage: "adult", ageDays: 0, bornDay: 1, birthday: 11, parentIds: [],
        partnerId: "anna", pregnant: null, careerLevel: 1, careerPoints: 0, skills: {},
        needs: { hunger: 70, energy: 70, hygiene: 70, bladder: 70, fun: 70, social: 70 },
        x: 30, y: 30, path: [], queue: [], current: null }
    ],
    pets: [{ id: "pes1", type: "dog", name: "Rex", color: "#b07a45",
      needs: { hunger: 80, energy: 80, fun: 80, clean: 80 }, x: 50, y: 39, path: [], relations: {} }],
    relations: { "anna|martin": 80 }, owned: { tv2: true }, diary: [], eventBag: [],
    nextEventAt: 6000, lastBillDay: 3, lastDaySeen: 4, neighbor: null,
    stats: { actionsDone: 5, eventsSeen: 2, shiftsDone: 1, babiesBorn: 0, petsBought: 1 }
  };
  const res = C.validateAndMigrate(JSON.parse(JSON.stringify(v1)));
  assert.ok(res.ok, res.error);
  assert.equal(res.state.saveVersion, 2);
  assert.equal(res.state.version, "3.0.0");
  assert.equal(res.state.money, 7777);
  assert.equal(res.state.sims.length, 2);
  assert.equal(res.state.sims[0].partnerId, "martin");
  assert.equal(C.getRelation(res.state, "anna", "martin"), 80);
  assert.equal(res.state.pets[0].name, "Rex");
  assert.ok(res.state.house && Array.isArray(res.state.placed));
  assert.ok(res.state.sims[0].traits.length >= 1);
  assert.ok(Object.keys(res.state.sims[0].skills).length >= 24);
});

test("katalog a stavba: nákup, umístění, použití, přesun, otočení, prodej", () => {
  const s = C.createInitialState();
  s.money = 200000;
  const cats = [...new Set(D.CATALOG.map(i => i.category))].slice(0, 6);
  for (const cat of cats) {
    const item = D.CATALOG.find(i => i.category === cat);
    const res = C.buyCatalogItem(s, item.id);
    assert.ok(res.ok, cat + " " + (res.error || ""));
  }
  assert.equal(s.placed.length, 6);
  const sim = s.sims[0];
  sim.needs.fun = 10;
  const used = C.usePlacedItem(s, sim, s.placed[0].uid);
  assert.ok(used.ok && sim.needs.fun > 10);
  const before = { x: s.placed[0].x, y: s.placed[0].y };
  assert.ok(C.movePlaced(s, s.placed[0].uid).ok);
  assert.ok(s.placed[0].x !== before.x || s.placed[0].y !== before.y);
  assert.ok(C.rotatePlaced(s, s.placed[0].uid).ok);
  assert.equal(s.placed[0].rot, 90);
  const money0 = s.money;
  assert.ok(C.sellPlaced(s, s.placed[0].uid).ok);
  assert.ok(s.money > money0);
  for (const group of D.BUILD_GROUPS) {
    const opt = group.options[1] || group.options[0];
    const res = C.applyBuildOption(s, group.id, opt.id);
    assert.ok(res.ok, group.id + " " + (res.error || ""));
    assert.equal(s.house[group.id], opt.id);
  }
  assert.ok(C.houseComfort(s) > 0);
});

test("CAS, životní cyklus, stárnutí, smrt a duch", () => {
  const s = C.createInitialState();
  const added = C.addSimCAS(s, { name: "Test Teen", stage: "teen",
    traits: ["aktivni", "vtipalek", "genius"], aspiration: "sportovni-legenda" });
  assert.ok(added.ok);
  assert.equal(added.sim.stage, "teen");
  assert.equal(added.sim.traits.length, 3);
  assert.ok(C.removeSim(s, added.sim.id).ok);
  const sim = s.sims[0];
  sim.ageDays = 85; sim.stage = "adult";
  let notes = C.ageOneDay(s, () => 0.99);
  assert.equal(sim.stage, "senior");
  assert.ok(sim.retired);
  assert.ok(notes.some(n => n.includes("důchodu")));
  sim.ageDays = 140;
  notes = C.ageOneDay(s, () => 0);
  assert.equal(sim.alive, false);
  assert.equal(sim.occult, "ghost");
  assert.ok(s.deceased.some(d => d.id === sim.id));
  assert.ok(s.legacyPoints > 0);
  const tree = C.familyTree(s);
  assert.ok(tree.rows.length >= 3);
});

test("nadpřirozeno: proměna, kouzla, vypínač", () => {
  const s = C.createInitialState();
  const sim = s.sims[0];
  assert.ok(C.transformOccult(s, sim, "spellcaster").ok);
  sim.skills.magic = 500;
  const res = C.castSpell(s, sim, D.SPELLS[0].id);
  assert.ok(res.ok, res.error);
  assert.ok(s.stats.spells >= 1);
  s.settings.occult = false;
  assert.equal(C.transformOccult(s, sim, "vampire").ok, false);
  assert.equal(C.castSpell(s, sim, D.SPELLS[0].id).ok, false);
  s.settings.occult = true;
  assert.ok(C.transformOccult(s, sim, "vampire").ok);
  assert.equal(sim.occult, "vampire");
});

test("město, cestování, večírek, NPC", () => {
  const s = C.createInitialState();
  s.money = 50000;
  const sim = s.sims[0];
  const res = C.travelToPlace(s, sim, D.PLACES[0].id, () => 0.1);
  assert.ok(res.ok);
  assert.ok(res.find, "nález do sbírky");
  assert.equal(s.stats.travels, 1);
  const party = C.hostParty(s, D.PARTIES[0].id, D.NPC_FAMILIES[0].id);
  assert.ok(party.ok);
  assert.ok(s.npcRelations[D.NPC_FAMILIES[0].id] > 0);
});

test("kariéry, brigády, podnik, kluby, půjčka, cheaty", () => {
  const s = C.createInitialState();
  s.money = 200000;
  assert.ok(C.JOBS.length >= 20);
  const sim = s.sims[0];
  const gig = C.completeGig(s, sim, D.GIGS[0].id);
  assert.ok(gig.ok && s.stats.gigs === 1);
  const biz = C.buyBusiness(s, D.BUSINESS_TYPES[0].id);
  assert.ok(biz.ok);
  assert.ok(C.upgradeBusiness(s, "employee").ok);
  assert.ok(C.upgradeBusiness(s, "level").ok);
  const notes = C.ageOneDay(s, () => 0.5);
  assert.ok(notes.some(n => n.includes("Podnik")));
  assert.ok(C.joinClub(s, sim, D.CLUBS[0].id).ok);
  const money0 = s.money;
  assert.ok(C.takeLoan(s, 10000).ok);
  assert.ok(s.money > money0 && s.loan.balance > 10000);
  assert.ok(C.applyCheat(s, sim, "penize").ok);
  assert.equal(C.applyCheat(s, sim, "nesmysl").ok, false);
});

test("recepty, suroviny, zahrada, sbírky", () => {
  const s = C.createInitialState();
  s.money = 50000;
  const sim = s.sims[0];
  sim.skills.cooking = 500;
  for (const ing of D.INGREDIENTS) assert.ok(C.buyIngredients(s, ing.id, 2).ok);
  sim.needs.hunger = 10;
  const cooked = C.cookRecipe(s, sim, D.RECIPES[0].id);
  assert.ok(cooked.ok, cooked.error);
  assert.ok(sim.needs.hunger > 10);
  const planted = C.plantCrop(s, D.PLANTS[0].id);
  assert.ok(planted.ok);
  assert.equal(C.harvestCrop(s, planted.plot.uid, sim).ok, false, "ještě neroste");
  s.totalMinutes += 10 * 1440;
  const harvested = C.harvestCrop(s, planted.plot.uid, sim);
  assert.ok(harvested.ok, harvested.error);
  const find = C.findCollectible(s, () => 0.2);
  assert.ok(s.collection.includes(find.id));
  assert.ok(C.sellCollectible(s, find.id).ok);
});

test("sociální interakce, romantika zvlášť, svatba a rozvod", () => {
  const s = C.createInitialState();
  const [a, b] = s.sims;
  const inter = D.SOCIAL2.find(i => i.category === "romanticke");
  const res = C.applySocial2(s, a, b, inter.id);
  assert.ok(res.ok);
  assert.ok(C.getRomance(s, a.id, b.id) > 0);
  assert.ok(C.marry(s, a, b).ok);
  assert.ok(a.married && a.partnerId === b.id);
  assert.ok(C.divorce(s, a, b).ok);
  assert.equal(a.partnerId, null);
  assert.ok(C.emotionOf(a).length > 0);
});

test("události 150+ s podmínkami a volbami", () => {
  assert.ok(C.EVENTS.length >= 150);
  for (const ev of C.EVENTS) {
    assert.ok(ev.choices.length >= 2 && ev.choices.length <= 3, ev.id);
    assert.ok(ev.title && ev.text, ev.id);
  }
  const s = C.createInitialState();
  let seed = 123;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const ev = C.pickEvent(s, rng);
    assert.ok(C.eventEligible(s, ev), ev.id);
    seen.add(ev.id);
  }
  assert.ok(seen.size >= 40, "různých událostí " + seen.size);
  const petEvent = D.EVENTS2.find(e => e.condition && e.condition.pet);
  assert.equal(C.eventEligible(s, petEvent), false, "bez mazlíčka ne");
  s.pets.push(C.makePet("dog", "Rex", "#b07a45"));
  assert.equal(C.eventEligible(s, petEvent), true);
});

test("univerzita, aspirace, úspěchy, mazlíčci navíc", () => {
  const s = C.createInitialState();
  s.money = 100000;
  const sim = s.sims[0];
  assert.ok(C.enrollUniversity(s, sim).ok);
  let graduated = false;
  for (let i = 0; i < 10 && !graduated; i++) graduated = !!C.progressUniversity(s, sim).graduated;
  assert.ok(graduated && sim.degree);
  sim.aspiration = "sef-kuchyne"; sim.aspirationProgress = 0; sim.aspirationMilestone = 0;
  let reward = 0;
  for (let i = 0; i < 3; i++) reward += C.progressAspiration(s, sim, "cook");
  assert.ok(reward > 0);
  for (const type of ["horse", "rabbit", "hamster", "bird", "fish"]) {
    assert.ok(C.PET_TYPES[type], type);
    const pet = C.makePet(type, "Test", "#888888");
    assert.equal(pet.type, type);
  }
  s.stats.shiftsDone = 1;
  const fresh = C.checkAchievements(s);
  assert.ok(fresh.length >= 1);
});

test("save v2 roundtrip a poškozená data", () => {
  const s = C.createInitialState();
  s.money = 123456;
  C.buyCatalogItem(s, D.CATALOG[10].id);
  C.applyBuildOption(s, "floor", "dub");
  s.pets.push(C.makePet("horse", "Blesk", "#8a5a2e"));
  s.version = "2.0.0"; /* save z předchozí grafické verze */
  const round = C.validateAndMigrate(JSON.parse(JSON.stringify(s)));
  assert.equal(round.state.version, "3.0.0");
  assert.ok(round.ok, round.error);
  assert.equal(round.state.placed.length, 1);
  assert.equal(round.state.house.floor, "dub");
  assert.equal(round.state.pets[0].type, "horse");
  const bad = JSON.parse(JSON.stringify(s));
  bad.placed = [{ uid: "x", itemId: "neexistuje", x: 1, y: 1 }];
  bad.sims[0].traits = ["nesmysl"];
  bad.sims[0].occult = "drak";
  const fixed = C.validateAndMigrate(bad);
  assert.ok(fixed.ok);
  assert.equal(fixed.state.placed.length, 0);
  assert.ok(C.TRAITS[fixed.state.sims[0].trait]);
  assert.equal(fixed.state.sims[0].occult, "human");
});
