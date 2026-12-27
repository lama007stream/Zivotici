"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../core.js");

test("počáteční stav: 2 dospělí partneři + šestiletá holka", () => {
  const s = C.createInitialState();
  assert.equal(s.sims.length, 3);
  assert.deepEqual(s.sims.map(x => x.name), ["Anna", "Martin", "Elena"]);
  assert.deepEqual(s.sims.map(x => x.stage), ["adult", "adult", "child"]);
  const [anna, martin, elena] = s.sims;
  assert.equal(anna.partnerId, "martin");
  assert.equal(martin.partnerId, "anna");
  assert.ok(C.getRelation(s, "anna", "martin") >= 70);
  assert.equal(elena.ageDays, 7, "začátek dětského stupně = šestiletá");
  assert.deepEqual(elena.parentIds, ["anna", "martin"]);
  assert.equal(C.getRelation(s, "anna", "elena"), 80);
  assert.equal(C.getRelation(s, "martin", "elena"), 80);
  assert.equal(elena.partnerId, null);
  assert.equal(elena.pregnant, null);
  assert.equal(elena.careerLevel, 0);
  assert.ok(elena.traits.length >= 2 && elena.aspiration && elena.wish);
  assert.ok(s.money > 0);
  assert.ok(s.sims.every(x => x.wish));
  assert.equal(s.pets.length, 0);
  assert.equal(s.familyV303, true);
});

test("potřeby klesají s časem a drží se v rozsahu 0-100", () => {
  const s = C.createInitialState();
  const sim = s.sims[0];
  const before = { ...sim.needs };
  C.decayNeeds(sim, 600);
  for (const k of C.NEED_KEYS) {
    assert.ok(sim.needs[k] < before[k], k);
    assert.ok(sim.needs[k] >= 0 && sim.needs[k] <= 100);
  }
  C.applyNeedEffects(sim, { hunger: 500, energy: -500 });
  assert.equal(sim.needs.hunger, 100);
  assert.equal(sim.needs.energy, 0);
});

test("vlastnost ovlivňuje pokles potřeb a účinek akcí", () => {
  const s = C.createInitialState();
  const tidy = s.sims[0]; tidy.trait = "cistotny";
  const normal = s.sims[1]; normal.trait = "pracovity";
  tidy.needs.hygiene = normal.needs.hygiene = 80;
  C.decayNeeds(tidy, 600); C.decayNeeds(normal, 600);
  assert.ok(tidy.needs.hygiene > normal.needs.hygiene);
  assert.ok(C.actionEffectMultiplier(tidy, "shower", {}) > 1);
  const cook = s.sims[2]; cook.trait = "kuchar";
  assert.ok(C.actionSpeedMultiplier(cook, "cook") > 1);
});

test("nálada a popisky", () => {
  const s = C.createInitialState();
  const sim = s.sims[0];
  for (const k of C.NEED_KEYS) sim.needs[k] = 100;
  assert.equal(C.moodOf(sim), 100);
  assert.equal(C.moodLabel(100), "Skvělá");
  for (const k of C.NEED_KEYS) sim.needs[k] = 0;
  assert.equal(C.moodOf(sim), 0);
  assert.equal(C.moodLabel(0), "Mizerná");
});

test("vztahy se ořezávají na -100..100", () => {
  const s = C.createInitialState();
  C.adjustRelation(s, "anna", "martin", 500);
  assert.equal(C.getRelation(s, "martin", "anna"), 100);
  C.adjustRelation(s, "anna", "martin", -500);
  assert.equal(C.getRelation(s, "anna", "martin"), -100);
  assert.equal(C.relationLabel(80), "Nejlepší přátelé");
});

test("ekonomika: výplata roste s úrovní, účty s vylepšeními, prodej se ztrátou", () => {
  const s = C.createInitialState();
  const sim = s.sims[1];
  const pay0 = C.shiftPay(sim, 80);
  sim.careerLevel = 3;
  assert.ok(C.shiftPay(sim, 80) > pay0);
  assert.ok(C.shiftPay(sim, 100) > C.shiftPay(sim, 0));
  assert.ok(C.dailyBills({ tv2: true, pc2: true }) > C.dailyBills({}));
  const item = C.SHOP_ITEMS[0];
  assert.ok(C.sellPrice(item) < item.price);
  assert.ok(C.JOBS.length >= 4, "aspoň 4 kariérní dráhy");
});

test("kariéra: body vedou k povýšení, pracovitý rychleji", () => {
  const s = C.createInitialState();
  const sim = s.sims[0]; sim.trait = "lenoch";
  let promoted = false;
  for (let i = 0; i < 20 && !promoted; i++) promoted = C.addCareerPoints(sim, 10);
  assert.ok(promoted);
  assert.equal(sim.careerLevel, 1);
  const hard = s.sims[1]; hard.trait = "pracovity";
  const lazy = s.sims[2]; lazy.trait = "lenoch";
  C.addCareerPoints(hard, 10); C.addCareerPoints(lazy, 10);
  assert.ok(hard.careerPoints > lazy.careerPoints);
});

test("dovednosti rostou akcemi a dávají bonus", () => {
  const s = C.createInitialState();
  const sim = s.sims[0];
  const before = sim.skills.cooking;
  for (let i = 0; i < 30; i++) C.gainSkill(sim, "cook");
  assert.ok(sim.skills.cooking > before);
  assert.ok(C.skillLevel(sim.skills.cooking) >= 2);
  assert.ok(C.skillBonus(sim, "cook") > 1);
  assert.equal(C.gainSkill(sim, "toilet"), null);
  for (const key of ["cooking", "logic", "creativity", "fitness", "charisma"]) {
    assert.ok(C.SKILLS[key], key);
  }
});

test("přání: pokrok a odměna", () => {
  const s = C.createInitialState();
  const sim = s.sims[0];
  sim.wish = { id: "cook2", label: "x", icon: "🍳", action: "cook", target: 2, progress: 0, reward: 350 };
  assert.equal(C.progressWish(sim, "tv"), 0);
  assert.equal(C.progressWish(sim, "cook"), 0);
  assert.equal(C.progressWish(sim, "cook"), 350);
  assert.equal(sim.wish, null);
});

test("události: aspoň 150, každá 2-3 volby s dopady, způsobilé bez opakování", () => {
  assert.ok(C.EVENTS.length >= 150, "událostí je " + C.EVENTS.length);
  for (const ev of C.EVENTS) {
    assert.ok(ev.choices.length >= 2 && ev.choices.length <= 3, ev.id);
    assert.ok(ev.title && ev.text, ev.id);
  }
  const s = C.createInitialState();
  const seen = new Set();
  let seed = 42;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 50; i++) {
    const ev = C.pickEvent(s, rng);
    assert.ok(C.eventEligible(s, ev), ev.id);
    seen.add(ev.id);
  }
  assert.equal(seen.size, 50);
});

test("dopady volby události: peníze, vztah, potřeby, kariéra", () => {
  const s = C.createInitialState();
  const [a, b] = s.sims;
  const money0 = s.money;
  const rel0 = C.getRelation(s, a.id, b.id);
  a.needs.fun = 50;
  C.applyEventChoice(s, { effects: { money: -300, relation: 10, needs: { fun: 20 }, career: 5 } }, a, b);
  assert.equal(s.money, money0 - 300);
  assert.equal(C.getRelation(s, a.id, b.id), rel0 + 10);
  assert.equal(a.needs.fun, 70);
  assert.ok(a.careerPoints > 0);
  assert.equal(C.fillText("{name} a {other}", "Anna", "Martin"), "Anna a Martin");
});

test("mazlíčci: vytvoření, potřeby, vztah, limit", () => {
  const dog = C.makePet("dog", "Rex", "#b07a45");
  const cat = C.makePet("cat", "Micka", "#8a8f98");
  assert.equal(dog.type, "dog");
  const before = { ...dog.needs };
  C.decayPetNeeds(dog, 600, {});
  for (const k of C.PET_NEED_KEYS) assert.ok(dog.needs[k] < before[k], k);
  /* škrabadlo zpomaluje pokles zábavy kočky */
  const cat2 = C.makePet("cat", "Čert", "#333");
  cat.needs.fun = cat2.needs.fun = 80;
  C.decayPetNeeds(cat, 600, { scratcher: true });
  C.decayPetNeeds(cat2, 600, {});
  assert.ok(cat.needs.fun > cat2.needs.fun);
  C.adjustPetRelation(dog, "anna", 500);
  assert.equal(C.petRelation(dog, "anna"), 100);
  assert.ok(C.PET_LIMIT >= 2);
  assert.ok(C.PET_ACTIONS.walk.dogOnly && C.PET_ACTIONS.litter.catOnly);
});

test("romantika a těhotenství: podmínky a šance", () => {
  const s = C.createInitialState();
  const [a, b] = s.sims;
  a.partnerId = null; b.partnerId = null;
  assert.equal(C.canTryBaby(s, a, b), false, "bez partnerství ne");
  a.partnerId = b.id; b.partnerId = a.id;
  assert.equal(C.canTryBaby(s, a, b), true, "partneři se vztahem 75+ můžou");
  C.adjustRelation(s, a.id, b.id, -30);
  assert.equal(C.canTryBaby(s, a, b), false, "vztah pod 65 nestačí");
  C.adjustRelation(s, a.id, b.id, 50);
  assert.equal(C.canTryBaby(s, a, b), true);
  assert.equal(C.pregnancyChance(50), 0);
  assert.ok(C.pregnancyChance(90) > C.pregnancyChance(70));
  a.pregnant = { dueAt: s.totalMinutes + 3 * 1440, partnerId: b.id };
  assert.equal(C.canTryBaby(s, a, b), false, "už těhotná");
  assert.ok(C.SOCIAL_ACTIONS.flirt && C.SOCIAL_ACTIONS.kiss && C.SOCIAL_ACTIONS.partner && C.SOCIAL_ACTIONS.babyTry);
});

test("dítě: narození, růst miminko -> batole -> dítě", () => {
  const s = C.createInitialState();
  const baby = C.makeChild("Ema", s.sims[0], s.sims[1], 5, 72, 25);
  assert.equal(baby.stage, "baby");
  assert.deepEqual(baby.parentIds, ["anna", "martin"]);
  assert.equal(C.stageForAge(0), "baby");
  assert.equal(C.stageForAge(2), "baby");
  assert.equal(C.stageForAge(3), "toddler");
  assert.equal(C.stageForAge(6), "toddler");
  assert.equal(C.stageForAge(7), "child");
  assert.equal(C.stageLabel("toddler"), "Batole");
});

test("kalendář: roční období, počasí, svátky", () => {
  assert.equal(C.seasonOf(1).id, "jaro");
  assert.equal(C.seasonOf(8).id, "leto");
  assert.equal(C.seasonOf(15).id, "podzim");
  assert.equal(C.seasonOf(22).id, "zima");
  assert.equal(C.seasonOf(29).id, "jaro");
  assert.deepEqual(C.weatherOf(10), C.weatherOf(10), "počasí je deterministické");
  assert.ok(C.holidayOf(25));
  assert.equal(C.dayOfYear(29), 1);
  const c = C.clockOf(1440 + 8 * 60 + 30);
  assert.deepEqual([c.day, c.text], [2, "08:30"]);
});

test("save: validace a migrace proměnného počtu postaviček a mazlíčků", () => {
  const s = C.createInitialState();
  s.sims.push(C.makeChild("Jonáš", s.sims[0], s.sims[1], 3));
  s.pets.push(C.makePet("dog", "Rex", "#b07a45"));
  s.pets.push(C.makePet("cat", "Micka", "#8a8f98"));
  s.sims[0].pregnant = { dueAt: 9999, partnerId: "martin" };
  s.sims[0].partnerId = "martin"; s.sims[1].partnerId = "anna";
  const round = C.validateAndMigrate(JSON.parse(JSON.stringify(s)));
  assert.ok(round.ok, round.error);
  assert.equal(round.state.sims.length, 4);
  assert.equal(round.state.pets.length, 2);
  assert.equal(round.state.sims[3].stage, "baby");
  assert.equal(round.state.sims[0].pregnant.dueAt, 9999);
  assert.equal(round.state.sims[0].partnerId, "martin");
});

test("save: poškozená data se odmítnou nebo opraví", () => {
  assert.equal(C.validateAndMigrate(null).ok, false);
  assert.equal(C.validateAndMigrate({}).ok, false);
  assert.equal(C.validateAndMigrate({ saveVersion: 99, sims: [] }).ok, false);
  const s = C.createInitialState();
  s.sims[0].needs.hunger = 9999;
  s.sims[0].trait = "nesmysl";
  s.owned = { tv2: true, neexistuje: true };
  s.pets = [{ type: "drak", name: "X" }, C.makePet("dog", "Rex", "#000")];
  const res = C.validateAndMigrate(JSON.parse(JSON.stringify(s)));
  assert.ok(res.ok);
  assert.equal(res.state.sims[0].needs.hunger, 100);
  assert.ok(C.TRAITS[res.state.sims[0].trait]);
  assert.equal(res.state.owned.neexistuje, undefined);
  assert.equal(res.state.pets.length, 1);
});

test("obchod: mazlíčci, potřeby pro mazlíčky a vylepšení s účinky", () => {
  assert.ok(C.PET_TYPES.dog.price > 0 && C.PET_TYPES.cat.price > 0);
  const ids = C.SHOP_ITEMS.map(i => i.id);
  for (const id of ["petBowl", "petBed", "scratcher", "petToys", "crib", "tv2", "bed2", "shower2", "coffee", "console"]) {
    assert.ok(ids.includes(id), id);
  }
  const s = C.createInitialState();
  const sim = s.sims[0];
  assert.ok(C.actionEffectMultiplier(sim, "tv", { tv2: true }) > C.actionEffectMultiplier(sim, "tv", {}));
});

test("migrace v3.0.3: výchozí trojice dospělých -> rodina, jednorázově", () => {
  const old = C.createInitialState();
  delete old.familyV303;
  old.money = 4321;
  old.totalMinutes = 1440 + 9 * 60; /* den 2, 09:00 */
  old.sims[0].name = "Máma"; old.sims[1].name = "Táta"; old.sims[2].name = "Dcera";
  const elena = old.sims[2];
  elena.stage = "adult"; elena.ageDays = 40; elena.job = "sestra";
  elena.careerLevel = 3; elena.careerPoints = 50; elena.parentIds = [];
  elena.partnerId = "anna"; elena.pregnant = { dueAt: 99999, partnerId: "anna" };
  elena.hidden = true; elena.atWorkUntil = old.totalMinutes + 300;
  elena.current = { kind: "action", actionId: "work", phase: "away", remaining: 300, total: 360 };
  elena.queue = [{ kind: "action", actionId: "tv", objectId: "sofa", label: "TV", icon: "📺" }];
  old.sims[0].partnerId = null; old.sims[1].partnerId = null;
  old.relations = { "anna|martin": 20, "anna|elena": 10, "elena|martin": 15 };
  old.pets.push(C.makePet("dog", "Rex", "#b07a45"));
  old.owned = { tv2: true };
  const res = C.validateAndMigrate(JSON.parse(JSON.stringify(old)));
  assert.ok(res.ok, res.error);
  const s = res.state;
  assert.deepEqual(s.sims.map(x => x.name), ["Máma", "Táta", "Dcera"], "jména zachována");
  assert.deepEqual(s.sims.map(x => x.stage), ["adult", "adult", "child"]);
  assert.equal(s.sims[2].ageDays, 7);
  assert.deepEqual(s.sims[2].parentIds, ["anna", "martin"]);
  assert.equal(s.sims[2].hidden, false);
  assert.equal(s.sims[2].current, null);
  assert.deepEqual(s.sims[2].queue, []);
  assert.equal(s.sims[2].pregnant, null);
  assert.equal(s.sims[2].careerLevel, 0);
  assert.equal(s.sims[0].partnerId, "martin");
  assert.ok(C.getRelation(s, "anna", "martin") >= 70);
  assert.equal(C.getRelation(s, "anna", "elena"), 80);
  assert.equal(s.money, 4321, "peníze zachovány");
  assert.equal(s.pets[0].name, "Rex", "mazlíček zachován");
  assert.equal(s.owned.tv2, true, "věci zachovány");
  assert.equal(Math.floor(s.totalMinutes / 1440) + 1, 2, "den zachován");
  assert.equal(s.familyV303, true);
  /* Druhé načtení už nic nemění, ani když hráč vztahy upravil. */
  C.adjustRelation(s, "anna", "elena", -50);
  const again = C.validateAndMigrate(JSON.parse(JSON.stringify(s)));
  assert.ok(again.ok);
  assert.equal(C.getRelation(again.state, "anna", "elena"), 30);
  assert.equal(again.state.sims[2].stage, "child");
});

test("migrace v3.0.3: jiná domácnost se nemění", () => {
  const s = C.createInitialState();
  delete s.familyV303;
  s.sims[2].stage = "adult"; s.sims[2].ageDays = 40;
  s.sims.push(C.makeSim("extra", "Extra", "#111", "#222", "#f2c49b", "lenoch", "prodavac", 50, 39));
  const res = C.validateAndMigrate(JSON.parse(JSON.stringify(s)));
  assert.ok(res.ok);
  assert.equal(res.state.sims.length, 4);
  assert.equal(res.state.sims[2].stage, "adult", "Elena zůstává dospělá");
  assert.equal(res.state.familyV303, true, "příznak se nastaví i bez migrace");
});

test("hratelnost: denní cíl, přání dítěte, rodinné akce, ekonomika", () => {
  const s = C.createInitialState();
  assert.equal(C.dailyGoalDef(s).id, "dinner");
  const money0 = s.money;
  assert.equal(C.progressDailyGoal(s, "familyDinner"), 700);
  assert.equal(s.money, money0 + 700);
  assert.equal(C.progressDailyGoal(s, "familyDinner"), 0, "odměna jen jednou");
  for (let i = 0; i < 20; i++) {
    const wish = C.makeWish(() => i / 20, null, "child");
    assert.ok(!["cook", "pcwork", "exercise"].includes(wish.action), wish.action);
    assert.ok(wish.reward >= 400);
  }
  assert.ok(C.FAMILY_ACTIONS.familyStory.relation > 0);
  assert.ok(C.FAMILY_ACTIONS.familyDinner.targetEffects.hunger > 0);
  /* Ekonomika: start nestačí na všechno, výplaty účty pokryjí. */
  assert.ok(s.money < C.PET_TYPES.dog.price + 6500, "pes + velká TV ne hned");
  const pay = C.shiftPay(s.sims[0], 75) + C.shiftPay(s.sims[1], 75);
  assert.ok(pay > C.dailyBills(s.owned, s) * 2, "dvě výplaty >> účty");
  assert.ok(pay - C.dailyBills(s.owned, s) > 1000, "denní přebytek na spoření");
});
