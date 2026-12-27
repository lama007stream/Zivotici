/* Životíci v3.0.3 malovaná grafika – herní aplikace (canvas dům + panely). Logika v core.js, databáze v data.js. */
(function () {
  "use strict";
  const C = window.ZivoticiCore;
  const D = C.DATA;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = "zivotici-save-v1";

  /* ---------- Stav ---------- */
  let state = C.ensureV2(loadState());
  let eventOpen = false;
  let namingOpen = false;
  let sheetKind = null;      /* people | shop | diary | settings | object | pet | edit | neighbor */
  let sheetData = null;
  let overlayDepth = 0;
  let lastDomUpdate = 0;
  let lastSaveAt = 0;
  let highlightedObjectId = null;
  let highlightUntil = 0;
  let drawnLabels = [];
  let toastTimer = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const res = C.validateAndMigrate(JSON.parse(raw));
        if (res.ok) return res.state;
      }
    } catch (e) { /* poškozený save -> nová hra */ }
    return C.createInitialState();
  }
  function save(silent) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      lastSaveAt = Date.now();
      if (!silent) toast("💾 Uloženo");
    } catch (e) { if (!silent) toast("Uložení se nepovedlo"); }
  }
  function simById(id) { return state.sims.find(s => s.id === id) || null; }
  function petById(id) { return state.pets.find(p => p.id === id) || null; }
  function selected() { return simById(state.selectedId) || state.sims[0]; }
  function clock() { return C.clockOf(state.totalMinutes); }
  function fmtMoney(n) { return n.toLocaleString("cs-CZ") + " Kč"; }
  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function bubble(sim, text, minutes) {
    sim.bubble = text;
    sim.bubbleUntil = state.totalMinutes + (minutes || 25);
  }

  /* ---------- Dům: místnosti, dveře, objekty ---------- */
  const ROOMS = [
    { id: "kitchen", label: "Kuchyň", x1: 1, y1: 1, x2: 49, y2: 33, floor: "#f3dfba", door: { x: 24, y: 33.5 } },
    { id: "bedroom", label: "Ložnice", x1: 51, y1: 1, x2: 99, y2: 33, floor: "#e6d7f2", door: { x: 74, y: 33.5 } },
    { id: "hallway", label: "Chodba", x1: 1, y1: 34, x2: 99, y2: 45, floor: "#e8dcc4", door: null },
    { id: "living", label: "Obývák", x1: 1, y1: 46, x2: 65, y2: 79, floor: "#f7e8c9", door: { x: 30, y: 45.5 } },
    { id: "bathroom", label: "Koupelna", x1: 67, y1: 46, x2: 99, y2: 79, floor: "#cfe6ef", door: { x: 82, y: 45.5 } }
  ];
  function roomOf(x, y) {
    for (const r of ROOMS) if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return r;
    return ROOMS[2];
  }
  /* Cesta přes dveře a chodbu, aby se nechodilo přes zdi. */
  function pathTo(fromX, fromY, toX, toY) {
    const from = roomOf(fromX, fromY), to = roomOf(toX, toY);
    const pts = [];
    if (from.id === to.id) { pts.push({ x: toX, y: toY }); return pts; }
    if (from.door) { pts.push({ x: from.door.x, y: from.door.y }); pts.push({ x: from.door.x, y: 39.5 }); }
    else pts.push({ x: fromX, y: 39.5 });
    if (to.door) { pts.push({ x: to.door.x, y: 39.5 }); pts.push({ x: to.door.x, y: to.door.y }); }
    else pts.push({ x: toX, y: 39.5 });
    pts.push({ x: toX, y: toY });
    return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.6);
  }

  const OBJECTS = [
    { id: "fridge", kind: "fridge", label: "Lednice", icon: "🧊", x: 1, y: 6, w: 10, h: 23, spot: { x: 7, y: 31 }, actions: ["snack", "cook"] },
    { id: "stove", kind: "stove", label: "Sporák", icon: "🍳", x: 12, y: 12, w: 13, h: 15, spot: { x: 18, y: 30 }, actions: ["cook"] },
    { id: "counter", kind: "counter", label: "Kuchyňská linka", icon: "🍽️", x: 25, y: 10, w: 23, h: 16, spot: { x: 36, y: 30 }, actions: ["snack"] },
    { id: "coffeeMaker", kind: "coffee", label: "Kávovar", icon: "☕", x: 41, y: 10, w: 6, h: 8, spot: { x: 44, y: 29 }, actions: ["coffee"], visible: () => !!state.owned.coffee },
    { id: "table", kind: "table", label: "Jídelní stůl", icon: "🪑", x: 21, y: 20, w: 24, h: 16, spot: { x: 33, y: 37 }, actions: ["chatTable", "cook"], capacity: 4 },
    { id: "plantKitchen", kind: "plant", label: "Rostlina", icon: "🪴", x: 0, y: 20, w: 6, h: 10, spot: { x: 8, y: 31 }, actions: ["plant"] },
    { id: "pc", kind: "pc", label: "Počítač", icon: "🖥️", x: 64, y: 10, w: 16, h: 14, spot: { x: 70, y: 27 }, actions: ["pcwork", "pcgame", "write", "study"] },
    { id: "wardrobe", kind: "wardrobe", label: "Skříň", icon: "👕", x: 51, y: 9, w: 13, h: 20, spot: { x: 60, y: 31 }, actions: [], special: "edit" },
    { id: "bed", kind: "bed", label: "Manželská postel", icon: "🛏️", x: 65, y: 16, w: 32, h: 19, spot: { x: 62, y: 27 }, actions: ["sleep", "nap"], capacity: 2 },
    { id: "crib", kind: "crib", label: "Postýlka", icon: "👶", x: 52, y: 26, w: 13, h: 9, spot: { x: 59, y: 37 }, actions: [], special: "baby",
      visible: () => !!state.owned.crib || state.sims.some(s => s.stage === "baby") },
    { id: "bookshelf", kind: "books", label: "Knihovna", icon: "📚", x: 0, y: 47, w: 11, h: 24, spot: { x: 13, y: 68 }, actions: ["read"] },
    { id: "easel", kind: "easel", label: "Malířský stojan", icon: "🎨", x: 17, y: 47, w: 8, h: 10, spot: { x: 21, y: 60 }, actions: ["write"], visible: () => !!state.owned.easel },
    { id: "plantLiving", kind: "plant", label: "Rostliny", icon: "🪴", x: 55, y: 55, w: 8, h: 12, spot: { x: 52, y: 68 }, actions: ["plant"] },
    { id: "rug", kind: "rug", label: "Koberec / cvičení", icon: "🧘", x: 21, y: 60, w: 40, h: 20, spot: { x: 32, y: 72 }, actions: ["exercise"] },
    { id: "sofa", kind: "sofa", label: "Pohovka", icon: "🛋️", x: 3, y: 63, w: 35, h: 22, spot: { x: 20, y: 76 }, actions: ["tv", "nap"], capacity: 3, flip: true },
    { id: "tv", kind: "tv", label: "Televize", icon: "📺", x: 12, y: 46, w: 21, h: 17, spot: { x: 28, y: 66 }, actions: ["tv"] },
    { id: "console", kind: "console", label: "Herní konzole", icon: "🎮", x: 34, y: 60, w: 7, h: 6, spot: { x: 36, y: 68 }, actions: ["console"], visible: () => !!state.owned.console },
    { id: "painting", kind: "painting", label: "Obraz", icon: "🖼️", x: 17, y: 42, w: 8, h: 7, spot: { x: 21, y: 55 }, actions: ["read"], visible: () => !!state.owned.painting },
    { id: "shower", kind: "shower", label: "Sprcha", icon: "🚿", x: 69, y: 48, w: 17, h: 28, spot: { x: 77, y: 72 }, actions: ["shower"] },
    { id: "toilet", kind: "toilet", label: "WC", icon: "🚽", x: 83, y: 64, w: 10, h: 15, spot: { x: 87, y: 79 }, actions: ["toilet"] },
    { id: "sink", kind: "sink", label: "Umyvadlo", icon: "🧼", x: 90, y: 62, w: 10, h: 16, spot: { x: 91, y: 79 }, actions: ["wash"] },
    { id: "litter", kind: "litter", label: "Kočičí WC", icon: "🐾", x: 67, y: 72, w: 8, h: 7, spot: { x: 71, y: 76 }, actions: [], special: "litter",
      visible: () => state.pets.some(p => p.type === "cat") },
    { id: "petBowl", kind: "bowl", label: "Misky mazlíčků", icon: "🥣", x: 3, y: 34, w: 8, h: 6, spot: { x: 10, y: 39 }, actions: [], special: "petFeed",
      visible: () => state.pets.length > 0 },
    { id: "petBed", kind: "petbed", label: "Pelíšek", icon: "🛏️", x: 3, y: 72, w: 11, h: 8, spot: { x: 15, y: 76 }, actions: [], special: "petCuddle",
      visible: () => state.pets.length > 0 },
    { id: "scratcher", kind: "scratcher", label: "Škrabadlo", icon: "🐾", x: 58, y: 66, w: 6, h: 12, spot: { x: 55, y: 74 }, actions: [], special: "petPlay",
      visible: () => !!state.owned.scratcher },
    { id: "frontdoor", kind: "door", label: "Vstupní dveře", icon: "🚪", x: 90, y: 34, w: 10, h: 19, spot: { x: 88, y: 44 }, actions: [], special: "door" }
  ];
  function objectById(id) { return OBJECTS.find(o => o.id === id) || null; }
  function visibleObjects() { return OBJECTS.filter(o => !o.visible || o.visible()); }
  function objectCapacity(obj) { return obj.capacity || 1; }
  function objectUsers(objId, exceptId) {
    return state.sims.filter(s => s.id !== exceptId && s.current &&
      s.current.objectId === objId && (s.current.phase === "doing" || s.current.phase === "travel")).length;
  }

  /* ---------- Fronta akcí ---------- */
  function queueAction(sim, item) {
    if (sim.stage === "baby") { toast("Miminko potřebuje péči dospělých 👶"); return false; }
    if (sim.alive === false && sim.occult !== "ghost") { toast(sim.name + " už tu není."); return false; }
    if (sim.hidden) { toast(sim.name + " je právě pryč."); return false; }
    if (sim.queue.length + (sim.current ? 1 : 0) >= 5) { toast("Fronta je plná (max 5)."); return false; }
    sim.queue.push(item);
    $("hint").classList.add("gone");
    updateSimBar(true);
    return true;
  }
  function actionItem(actionId, objectId) {
    const a = C.ACTIONS[actionId];
    return { kind: "action", actionId, objectId, label: a.label, icon: a.icon };
  }
  function socialItem(actionId, targetId) {
    const a = C.SOCIAL_ACTIONS[actionId];
    const target = simById(targetId);
    return { kind: "social", actionId, targetId, label: a.label + (target ? " – " + target.name : ""), icon: a.icon };
  }
  function petItem(actionId, petId) {
    const a = C.PET_ACTIONS[actionId];
    const pet = petById(petId);
    return { kind: "pet", actionId, petId, label: a.label + (pet ? " – " + pet.name : ""), icon: a.icon };
  }
  const BABY_CARE = {
    feedBaby: { label: "Nakrmit miminko", icon: "🍼", duration: 25, effects: { hunger: 70, social: 20 }, actor: { social: 14, fun: 10 } },
    changeBaby: { label: "Přebalit", icon: "🧷", duration: 15, effects: { hygiene: 65, bladder: 60 }, actor: { hygiene: -6 } },
    holdBaby: { label: "Pochovat", icon: "🤱", duration: 20, effects: { social: 55, fun: 30, energy: 10 }, actor: { social: 20, fun: 14 } },
    playBaby: { label: "Hrát si s dítětem", icon: "🧸", duration: 30, effects: { fun: 55, social: 40, energy: -8 }, actor: { fun: 22, social: 16 } }
  };
  function babyItem(actionId, babyId) {
    const a = BABY_CARE[actionId];
    const baby = simById(babyId);
    return { kind: "baby", actionId, targetId: babyId, objectId: "crib", label: a.label + (baby ? " – " + baby.name : ""), icon: a.icon };
  }

  const FAMILY_SPOTS = { familyStory: "bookshelf", familyPlay: "rug", familyHomework: "pc", familyDinner: "table" };
  function familyItem(actionId, targetId) {
    const a = C.FAMILY_ACTIONS[actionId];
    const target = simById(targetId);
    return { kind: "family", actionId, targetId, objectId: FAMILY_SPOTS[actionId],
      label: a.label + (target ? " – " + target.name : ""), icon: a.icon };
  }
  function moveItem(x, y) {
    return { kind: "move", actionId: "move", label: "Jít sem", icon: "👣", meta: { x, y } };
  }

  function itemSpot(sim, item) {
    if (item.kind === "move") return { x: item.meta.x, y: item.meta.y };
    if (item.kind === "family") {
      const obj = objectById(item.objectId);
      return obj ? { x: obj.spot.x, y: obj.spot.y } : null;
    }
    if (item.kind === "social" || item.kind === "baby") {
      const t = simById(item.targetId);
      if (!t) return null;
      if (t.stage === "baby") { const c = objectById("crib"); return { x: c.spot.x, y: c.spot.y }; }
      return { x: C.clamp(t.x + 3.2, 3, 97), y: C.clamp(t.y + 1, 3, 77) };
    }
    if (item.kind === "pet") {
      const p = petById(item.petId);
      return p ? { x: C.clamp(p.x + 3, 3, 97), y: C.clamp(p.y + 1, 3, 77) } : null;
    }
    const obj = objectById(item.objectId);
    return obj ? { x: obj.spot.x, y: obj.spot.y } : null;
  }
  function itemDuration(sim, item) {
    let d = 30;
    if (item.kind === "action") d = C.ACTIONS[item.actionId].duration;
    else if (item.kind === "social") d = C.SOCIAL_ACTIONS[item.actionId].duration;
    else if (item.kind === "pet") d = C.PET_ACTIONS[item.actionId].duration;
    else if (item.kind === "baby") d = BABY_CARE[item.actionId].duration;
    else if (item.kind === "family") d = C.FAMILY_ACTIONS[item.actionId].duration;
    else if (item.kind === "move") d = 1;
    if (item.meta && item.meta.hours) d = item.meta.hours * 60;
    if (item.actionId === "sleep") {
      /* Spát do rána (max 8 h), když je noc. */
      const h = clock().hour;
      if (h >= 20 || h < 5) d = Math.min(480, Math.max(240, ((7 - h + 24) % 24) * 60));
    }
    return d / C.actionSpeedMultiplier(sim, item.actionId);
  }
  function itemCost(item) {
    if (item.meta && item.meta.cost != null) return item.meta.cost;
    if (item.kind === "action") return C.ACTIONS[item.actionId].cost || 0;
    if (item.kind === "pet") return C.PET_ACTIONS[item.actionId].cost || 0;
    if (item.kind === "family") return C.FAMILY_ACTIONS[item.actionId].cost || 0;
    return 0;
  }

  function startNext(sim) {
    if (sim.current || sim.queue.length === 0 || sim.hidden) return;
    /* Obsazený objekt: akce počká ve frontě a mezitím se udělá další volná. */
    let index = sim.queue.findIndex(item => {
      /* Večírek počká, až si vyčerpaná postavička zdřímne. */
      if (item.actionId === "party" && sim.needs.energy < 40) return false;
      if (!item.objectId || item.kind !== "action") return true;
      const obj = objectById(item.objectId);
      return !obj || objectUsers(obj.id, sim.id) < objectCapacity(obj);
    });
    if (index < 0) {
      bubble(sim, "⏳", 12);
      sim.idleCheckAt = 0; /* autonomie hned doplní potřebu / alternativu */
      return;
    }
    const item = sim.queue[index];
    const cost = itemCost(item);
    if (cost > state.money) {
      sim.queue.splice(index, 1);
      toast("💸 " + sim.name + ": na „" + item.label + "“ nejsou peníze.");
      return;
    }
    const spot = itemSpot(sim, item);
    if (!spot) { sim.queue.splice(index, 1); return; }
    state.money -= cost;
    sim.queue.splice(index, 1);
    const duration = itemDuration(sim, item);
    sim.current = Object.assign({}, item, {
      phase: "travel", remaining: duration, total: duration,
      spotX: spot.x, spotY: spot.y, paidCost: cost
    });
    sim.path = pathTo(sim.x, sim.y, spot.x, spot.y);
    bubble(sim, item.icon, 20);
  }

  /* Kdy se postavička vrátí z práce/školy/výletu (absolutní herní minuty). */
  function returnAt(sim) {
    if (sim.atWorkUntil && sim.atWorkUntil > state.totalMinutes) return sim.atWorkUntil;
    if (sim.current && sim.current.phase === "away") return state.totalMinutes + Math.max(0, sim.current.remaining || 0);
    return 0;
  }
  function awayWhere(sim) {
    const id = sim.current && sim.current.actionId;
    if (id === "work") return "v práci";
    if (id === "school") return "ve škole";
    if (id === "university") return "na univerzitě";
    if (id === "gig") return "na brigádě";
    if (id === "travel") return "na výletě";
    return "pryč";
  }
  function awayLabel(sim) {
    const at = returnAt(sim);
    return awayWhere(sim) + (at ? " do " + C.clockOf(at).text : "");
  }

  function cancelCurrent(sim) {
    if (!sim.current) return;
    if (sim.current.phase === "away") {
      /* Zavolat domů: postavička se hned objeví u vstupních dveří, bez výplaty. */
      const where = awayWhere(sim);
      sim.current = null;
      sim.path = [];
      sim.hidden = false;
      sim.atWorkUntil = 0;
      sim.x = 88; sim.y = 44;
      sim.idleCheckAt = state.totalMinutes + 20;
      bubble(sim, "🏠", 20);
      toast("🏠 " + sim.name + " je zpět doma (odvoláno: " + where + ").");
      C.addDiary(state, "🏠 " + sim.name + " se vrátil/a domů dřív (" + where + ").");
      updateSimBar(true);
      return;
    }
    sim.current = null;
    sim.path = [];
    bubble(sim, "✋", 10);
    updateSimBar(true);
  }

  /* Dokončení akce: peníze, kariéra, dovednosti, přání, vztahy, speciální efekty. */
  function completeAction(sim, cur) {
    state.stats.actionsDone++;
    sim.lastActionId = cur.actionId;
    sim.lastActionAt = state.totalMinutes;
    if (cur.actionId === "school") state.stats.schoolDays = (state.stats.schoolDays || 0) + 1;
    if (cur.actionId === "sleep") state.stats.sleepActions = (state.stats.sleepActions || 0) + 1;
    const gain = C.gainSkill(sim, cur.actionId);
    if (gain) {
      toast("⭐ " + sim.name + ": " + C.SKILLS[gain.skill].label + " úroveň " + gain.level);
      C.addDiary(state, "⭐ " + sim.name + " se zlepšil/a v dovednosti " + C.SKILLS[gain.skill].label + " na úroveň " + gain.level + ".");
    }
    const wishReward = C.progressWish(sim, cur.actionId);
    if (wishReward) {
      state.money += wishReward;
      toast("🎁 Přání splněno! +" + fmtMoney(wishReward));
      C.addDiary(state, "🎁 " + sim.name + " si splnil/a přání a domácnost dostala " + fmtMoney(wishReward) + ".");
      sim.wish = C.makeWish(Math.random, cur.actionId, sim.stage);
    } else if (!sim.wish && sim.stage !== "baby") sim.wish = C.makeWish(Math.random, null, sim.stage);
    const goalReward = C.progressDailyGoal(state, cur.actionId);
    if (goalReward) {
      state.stats.dailyGoalsDone = (state.stats.dailyGoalsDone || 0) + 1;
      const goal = C.dailyGoalDef(state);
      toast("🎯 Denní cíl splněn: " + goal.label + " +" + fmtMoney(goalReward));
      C.addDiary(state, "🎯 Denní cíl domácnosti splněn: " + goal.icon + " " + goal.label + ", odměna " + fmtMoney(goalReward) + ".");
    }

    C.progressAspiration(state, sim, cur.actionId);
    if (cur.kind === "action") {
      const a = C.ACTIONS[cur.actionId];
      if (cur.meta && cur.meta.placeId) {
        const res = C.travelToPlace(state, sim, cur.meta.placeId, Math.random, true);
        if (res.ok) toast(res.place.icon + " " + sim.name + " je zpět z místa " + res.place.label + (res.find ? " · nález " + res.find.label : ""));
      }
      if (cur.meta && cur.meta.partyId) C.hostParty(state, cur.meta.partyId, cur.meta.npcId, true);
      if (cur.meta && cur.meta.gigId) C.completeGig(state, sim, cur.meta.gigId);
      if (cur.actionId === "university") {
        const res = C.progressUniversity(state, sim);
        if (res.graduated) toast("🎓 " + sim.name + " má univerzitní titul!");
      }
      if (cur.actionId === "school") sim.schoolGrade = C.clamp((sim.schoolGrade || 0) + 4, 0, 100);
      if (["act", "sing", "music", "dance", "party"].includes(cur.actionId)) sim.fame = C.clamp((sim.fame || 0) + 2, 0, 100);
      if (a.money) state.money += Math.round(a.money * C.skillBonus(sim, cur.actionId));
      if (a.career && C.addCareerPoints(sim, a.career)) promotion(sim);
      if (cur.actionId === "work") finishWork(sim);
      if (cur.actionId === "school") {
        C.addDiary(state, "🎒 " + sim.name + " se vrátil/a ze školy.");
        toast("🎒 " + sim.name + " je zpět ze školy");
      }
      if (["travel", "gig", "university"].includes(cur.actionId) && !(cur.meta && cur.meta.placeId)) {
        toast(cur.icon + " " + sim.name + " je zpět doma");
        C.addDiary(state, cur.icon + " " + sim.name + " se vrátil/a domů (" + cur.label.toLowerCase() + ").");
      }
    } else if (cur.kind === "social") {
      const target = simById(cur.targetId);
      const a = C.SOCIAL_ACTIONS[cur.actionId];
      if (target) {
        /* Vztah se mění i podle nálady obou. */
        const moodFactor = (C.moodOf(sim) + C.moodOf(target)) / 200;
        const delta = a.relation > 0 ? Math.round(a.relation * (0.6 + moodFactor * 0.7)) : a.relation;
        C.adjustRelation(state, sim.id, target.id, delta);
        bubble(target, a.icon, 20);
        if (cur.actionId === "partner") becomePartners(sim, target);
        if (cur.actionId === "babyTry") tryBaby(sim, target);
        if (cur.actionId === "wedding") { C.marry(state, sim, target); toast("💒 Svatba! " + sim.name + " a " + target.name); }
        if (cur.actionId === "divorce") { C.divorce(state, sim, target); toast("💔 Rozchod: " + sim.name + " a " + target.name); }
        if (cur.actionId === "argue") C.addDiary(state, "💢 " + sim.name + " a " + target.name + " se pohádali.");
      }
    } else if (cur.kind === "family") {
      const target = simById(cur.targetId);
      const a = C.FAMILY_ACTIONS[cur.actionId];
      if (target) {
        C.adjustRelation(state, sim.id, target.id, a.relation);
        if (cur.actionId === "familyHomework") target.schoolGrade = C.clamp((target.schoolGrade || 0) + 6, 0, 100);
        bubble(target, "❤️", 25);
        toast(a.icon + " " + sim.name + " ↔ " + target.name + ": vztah " +
          C.getRelation(state, sim.id, target.id) + " (+" + a.relation + ")");
        C.addDiary(state, a.icon + " " + sim.name + ": " + a.label.toLowerCase() + " s " + target.name +
          ". Vztah je teď " + C.getRelation(state, sim.id, target.id) + ".");
      }
    } else if (cur.kind === "pet") {
      const pet = petById(cur.petId);
      if (pet) {
        C.adjustPetRelation(pet, sim.id, C.PET_ACTIONS[cur.actionId].relation);
        bubble(pet, "❤️", 20);
      }
    } else if (cur.kind === "baby") {
      const baby = simById(cur.targetId);
      if (baby) { C.adjustRelation(state, sim.id, baby.id, 6); bubble(baby, "😊", 20); }
    }
    C.checkAchievements(state);
    updateSimBar(true);
  }
  function promotion(sim) {
    const title = C.CAREER_TITLES[sim.careerLevel];
    toast("📈 Povýšení: " + sim.name + " – " + title);
    C.addDiary(state, "📈 " + sim.name + " byl/a povýšen/a na pozici " + title + " (" + C.jobOf(sim).label + ").");
  }
  function finishWork(sim) {
    const pay = C.shiftPay(sim, cur_moodAtWork(sim));
    state.money += pay;
    state.stats.shiftsDone++;
    sim.lastWorkDay = clock().day;
    const promoted = C.addCareerPoints(sim, 9 + C.moodOf(sim) / 12);
    toast("💼 " + sim.name + " z práce: +" + fmtMoney(pay));
    C.addDiary(state, "💼 " + sim.name + " se vrátil/a z práce a přinesl/a " + fmtMoney(pay) + ".");
    if (promoted) promotion(sim);
  }
  function cur_moodAtWork(sim) { return sim.moodAtWork == null ? C.moodOf(sim) : sim.moodAtWork; }

  function becomePartners(a, b) {
    if (a.partnerId === b.id) { toast("💞 " + a.name + " a " + b.name + " už jsou partneři."); return; }
    /* Případní předchozí partneři se rozejdou. */
    for (const s of state.sims) if (s.partnerId === a.id || s.partnerId === b.id) s.partnerId = null;
    a.partnerId = b.id; b.partnerId = a.id;
    C.adjustRelation(state, a.id, b.id, 10);
    toast("💍 " + a.name + " a " + b.name + " jsou teď partneři!");
    C.addDiary(state, "💍 " + a.name + " a " + b.name + " se stali partnery. Gratulujeme!");
  }
  function tryBaby(a, b) {
    const rel = C.getRelation(state, a.id, b.id);
    if (!C.canTryBaby(state, a, b)) {
      toast("👶 Teď to nejde (partnerství, vztah aspoň 65, volné místo).");
      return;
    }
    if (Math.random() < C.pregnancyChance(rel)) {
      /* Těhotná je ta, která není... vybereme náhodně jednoho z páru jako nositele. */
      const carrier = Math.random() < 0.5 ? a : b;
      const other = carrier === a ? b : a;
      carrier.pregnant = { dueAt: state.totalMinutes + C.PREGNANCY_DAYS * 1440, partnerId: other.id };
      toast("🤰 " + carrier.name + " čeká miminko!");
      C.addDiary(state, "🤰 " + carrier.name + " a " + other.name + " čekají miminko. Narodí se asi za " + C.PREGNANCY_DAYS + " dny.");
    } else {
      toast("👶 Zatím nic. Zkuste to jindy.");
      C.addDiary(state, "👶 " + a.name + " a " + b.name + " to zkoušeli, ale zatím nic.");
    }
  }

  /* ---------- Simulace ---------- */
  function moveAlongPath(entity, dtReal, speedUnits) {
    if (!entity.path || entity.path.length === 0) return true;
    let dist = speedUnits * dtReal;
    while (dist > 0 && entity.path.length) {
      const target = entity.path[0];
      const dx = target.x - entity.x, dy = target.y - entity.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.15) { entity.path.shift(); continue; }
      const step = Math.min(dist, d);
      entity.x += (dx / d) * step;
      entity.y += (dy / d) * step;
      entity.dir = dx >= 0 ? 1 : -1;
      entity.walkPhase += step * 1.6;
      dist -= step;
      if (step >= d - 0.001) entity.path.shift();
    }
    return entity.path.length === 0;
  }

  function tickSim(sim, dtGame, dtReal) {
    /* Potřeby */
    if (sim.stage === "baby") {
      C.decayNeeds(sim, dtGame, { factor: 1.35 });
      if (Math.min(sim.needs.hunger, sim.needs.hygiene, sim.needs.social) < 30) bubble(sim, "😭", 15);
      return;
    }
    const sleepingNow = sim.current && sim.current.phase === "doing" &&
      ["sleep", "nap"].includes(sim.current.actionId);
    const decayOpts = { factor: sim.hidden ? 0.3 : sleepingNow ? 0.35 : 1 };
    if (sim.pregnant) decayOpts.factor *= 1.15;
    if (sim.current && sim.current.phase === "doing") {
      const a = sim.current.actionId;
      const def = C.ACTIONS[a] || C.SOCIAL_ACTIONS[a] || C.FAMILY_ACTIONS[a] || C.PET_ACTIONS[a];
      const fx = (def && def.effects) || {};
      decayOpts.skip = C.NEED_KEYS.filter(k => (fx[k] || 0) > 0);
      if (a === "sleep" || a === "nap") decayOpts.skip.push("energy");
    }
    C.decayNeeds(sim, dtGame, decayOpts);
    /* Metriky pro simulaci + jednorázové upozornění na kritickou potřebu. */
    const lowest = Math.min(...C.NEED_KEYS.map(k => sim.needs[k]));
    if (state.stats.minNeedObserved == null || lowest < state.stats.minNeedObserved) {
      state.stats.minNeedObserved = Math.round(lowest);
      const c = clock();
      state.stats.lowNeedContext = { name: sim.name, stage: sim.stage,
        need: C.NEED_KEYS.find(k => sim.needs[k] === lowest),
        value: Math.round(lowest), day: c.day, hour: c.hour,
        current: sim.current ? sim.current.actionId + "/" + sim.current.phase : null,
        queue: sim.queue.map(q => q.actionId), hidden: !!sim.hidden };
    }
    if (lowest < 15) state.stats.lowNeedMinutes = (state.stats.lowNeedMinutes || 0) + dtGame;
    if (state.stats.minMoneyObserved == null || state.money < state.stats.minMoneyObserved)
      state.stats.minMoneyObserved = state.money;
    sim.warnedNeeds = sim.warnedNeeds || {};
    for (const key of C.NEED_KEYS) {
      if (sim.needs[key] < 25 && !sim.warnedNeeds[key] && !sim.hidden) {
        sim.warnedNeeds[key] = true;
        toast("⚠️ " + sim.name + ": " + C.NEED_ICONS[key] + " " + C.NEED_LABELS[key] + " je kritická (" + Math.round(sim.needs[key]) + ")");
        bubble(sim, C.NEED_ICONS[key], 25);
      } else if (sim.needs[key] > 45) sim.warnedNeeds[key] = false;
    }
    if (!sim.current && !sim.queue.length && !sim.hidden && state.autonomy !== false) {
      sim.idleMinutes = (sim.idleMinutes || 0) + dtGame;
      sim.maxIdleMinutes = Math.max(sim.maxIdleMinutes || 0, sim.idleMinutes);
    } else sim.idleMinutes = 0;
    if (sim.pregnant) {
      sim.needs.hunger = C.clampNeed(sim.needs.hunger - dtGame * 0.05);
      sim.needs.bladder = C.clampNeed(sim.needs.bladder - dtGame * 0.06);
    }

    /* Kritická potřeba přeruší zábavu, ať nikdo nekolabuje u televize. */
    if (sim.current && !sim.hidden && sim.current.phase !== "away") {
      const protectedActs = ["sleep", "nap", "toilet", "shower", "wash", "cook", "snack",
        "familyDinner", "move", "party"];
      const def = C.ACTIONS[sim.current.actionId] || C.SOCIAL_ACTIONS[sim.current.actionId] ||
        C.FAMILY_ACTIONS[sim.current.actionId] || {};
      const fx = def.effects || {};
      const physical = { energy: 28, hunger: 22, bladder: 22, hygiene: 18 };
      const critical = Object.keys(physical).some(k => sim.needs[k] < physical[k] && !(fx[k] > 0)) ||
        ["fun", "social"].some(k => sim.needs[k] < 12 && !(fx[k] > 0));
      if (critical && !protectedActs.includes(sim.current.actionId)) {
        sim.current = null; sim.path = []; sim.idleCheckAt = 0;
      }
    }
    if (!sim.current) {
      startNext(sim);
      if (!sim.current) autonomy(sim);
      return;
    }
    const cur = sim.current;
    if (cur.phase === "travel") {
      const speed = (state.speed === 3 ? 24 : 13) * (sim.stage === "toddler" ? 0.55 : sim.stage === "child" ? 0.85 : 1);
      const arrived = moveAlongPath(sim, dtReal, speed);
      /* Cíl se mohl pohnout (sociální/mazlíček) – přepočítat. */
      if ((cur.kind === "social" || cur.kind === "pet") && !arrived) {
        const spot = itemSpot(sim, cur);
        if (spot && Math.hypot(spot.x - cur.spotX, spot.y - cur.spotY) > 7) {
          cur.spotX = spot.x; cur.spotY = spot.y;
          sim.path = pathTo(sim.x, sim.y, spot.x, spot.y);
        }
      }
      if (arrived) {
        if (["work", "school", "travel", "gig", "university"].includes(cur.actionId)) {
          cur.phase = "away";
          sim.hidden = true;
          sim.moodAtWork = C.moodOf(sim);
          sim.atWorkUntil = state.totalMinutes + cur.remaining;
          bubble(sim, cur.icon || "🧳", 30);
          toast(cur.icon + " " + sim.name + " odchází " +
            (cur.actionId === "work" ? "do práce" : cur.actionId === "school" ? "do školy" :
             cur.actionId === "university" ? "na univerzitu" : cur.actionId === "gig" ? "na brigádu" : "na výlet") +
            ", návrat " + C.clockOf(sim.atWorkUntil).text);
          updateSimBar(true);
        } else {
          cur.phase = "doing";
          if (cur.kind === "pet") { const p = petById(cur.petId); if (p) { p.path = []; p.waitUntil = state.totalMinutes + cur.remaining; } }
          if (cur.kind === "social") { const t = simById(cur.targetId); if (t && !t.current) bubble(t, cur.icon, 20); }
        }
      }
      return;
    }
    /* doing / away: průběžné účinky */
    const used = Math.min(dtGame, cur.remaining);
    const frac = cur.total > 0 ? used / cur.total : 1;
    applyCurrentEffects(sim, cur, frac);
    cur.remaining -= dtGame;
    if (cur.remaining <= 0) {
      const done = cur;
      sim.current = null;
      sim.path = [];
      if (done.phase === "away") {
        sim.hidden = false;
        sim.x = 92; sim.y = 39.5;
        sim.atWorkUntil = 0;
      }
      completeAction(sim, done);
      startNext(sim);
    }
  }

  function applyCurrentEffects(sim, cur, frac) {
    if (cur.kind === "move") return;
    const mult = C.actionEffectMultiplier(sim, cur.actionId, state.owned) * C.skillBonus(sim, cur.actionId);
    if (cur.kind === "family") {
      const a = C.FAMILY_ACTIONS[cur.actionId];
      C.applyNeedEffects(sim, a.effects, frac * mult);
      const target = simById(cur.targetId);
      if (target) C.applyNeedEffects(target, a.targetEffects, frac);
    } else if (cur.kind === "action") {
      C.applyNeedEffects(sim, C.ACTIONS[cur.actionId].effects, frac * mult);
    } else if (cur.kind === "social") {
      const a = C.SOCIAL_ACTIONS[cur.actionId];
      C.applyNeedEffects(sim, a.effects, frac * mult);
      const target = simById(cur.targetId);
      if (target && target.stage !== "baby") C.applyNeedEffects(target, a.effects, frac * 0.7);
    } else if (cur.kind === "pet") {
      const a = C.PET_ACTIONS[cur.actionId];
      C.applyNeedEffects(sim, a.effects, frac);
      const pet = petById(cur.petId);
      if (pet) {
        let petMult = 1;
        if (cur.actionId === "feed" && state.owned.petBowl) petMult = 1.35;
        if (cur.actionId === "play" && state.owned.petToys) petMult = 1.4;
        for (const k of Object.keys(a.petEffects)) {
          pet.needs[k] = C.clampNeed(pet.needs[k] + a.petEffects[k] * frac * petMult);
        }
        if (cur.actionId === "walk") { pet.x = sim.x + 2.5; pet.y = sim.y + 1.5; pet.path = []; }
      }
    } else if (cur.kind === "baby") {
      const a = BABY_CARE[cur.actionId];
      C.applyNeedEffects(sim, a.actor, frac);
      const baby = simById(cur.targetId);
      if (baby) C.applyNeedEffects(baby, a.effects, frac);
    }
  }

  /* Autonomie v3.0.3: potřeby řeší dřív, než spadnou do červené, akce
     neopakuje dokola, dítě má režim (škola, učení, hraní, spánek včas),
     rodiče se sami starají o dítě a mazlíčky a nikdo nestojí bezcílně. */
  function autonomy(sim) {
    if (state.autonomy === false || sim.hidden || sim.alive === false) return;
    if (state.totalMinutes < sim.idleCheckAt) return;
    sim.idleCheckAt = state.totalMinutes + 3 + Math.random() * 4;
    const c = clock();
    const h = c.hour + c.minute / 60;
    const weekday = ((c.day - 1) % 7) < 5;
    const isChild = ["toddler", "child", "teen"].includes(sim.stage);
    const queued = id => (sim.current && sim.current.actionId === id) ||
      sim.queue.some(q => q.actionId === id);
    const recent = id => sim.lastActionId === id &&
      state.totalMinutes - (sim.lastActionAt || -999) < 150;
    const free = objectId => {
      const obj = objectById(objectId);
      return !obj || objectUsers(obj.id, sim.id) < objectCapacity(obj);
    };
    const tryQueue = item => {
      if (!item || queued(item.actionId)) return false;
      return queueAction(sim, item);
    };
    const pickFree = options => {
      const usable = options.filter(o => o && !queued(o.actionId) && !recent(o.actionId));
      const open = usable.filter(o => !o.objectId || free(o.objectId));
      const pool = open.length ? open : usable;
      return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    };

    /* Rodiče: péče o miminko, dítě a mazlíčky, když mají volno. */
    if (C.isAdultStage(sim.stage)) {
      const baby = state.sims.find(s => s.stage === "baby" || s.stage === "toddler");
      if (baby && !baby.hidden) {
        if (baby.needs.hunger < 45 && tryQueue(babyItem("feedBaby", baby.id))) return;
        if ((baby.needs.hygiene < 45 || baby.needs.bladder < 40) && tryQueue(babyItem("changeBaby", baby.id))) return;
        if (baby.needs.social < 45 && tryQueue(babyItem("holdBaby", baby.id))) return;
      }
      const kid = state.sims.find(s => (s.stage === "child" || s.stage === "teen") && !s.hidden);
      if (kid && sim.needs.energy > 35) {
        if (h >= 17 && h < 19.5 && kid.needs.hunger < 62 && tryQueue(familyItem("familyDinner", kid.id))) return;
        if (weekday && h >= 15 && h < 18 && (kid.schoolGrade || 0) < 85 &&
            Math.random() < 0.65 && tryQueue(familyItem("familyHomework", kid.id))) return;
        if (h >= 19 && h < 20.5 && tryQueue(familyItem("familyStory", kid.id))) return;
        if ((kid.needs.fun < 50 || kid.needs.social < 50) && Math.random() < 0.8 &&
            tryQueue(familyItem("familyPlay", kid.id))) return;
      }
      const needyPet = state.pets.find(pet => pet.needs.hunger < 45 || pet.needs.fun < 35 || pet.needs.clean < 35);
      if (needyPet) {
        const act = needyPet.needs.hunger < 45 ? "feed" :
          needyPet.type === "cat" && needyPet.needs.clean < 35 ? "litter" :
          needyPet.type === "dog" && needyPet.needs.fun < 35 ? "walk" : "play";
        if (tryQueue(petItem(act, needyPet.id))) return;
      }
    }

    /* Práce a škola ve všední den ráno. První den zůstávají všichni doma,
       ať hráč hned na začátku nekouká na prázdný dům. */
    if (c.day > 1 && weekday && h >= 7 && h < 10 && sim.lastWorkDay !== c.day) {
      /* Ranní rutina před odchodem: WC a svačina, ať potřeby nespadnou venku. */
      if (sim.needs.bladder < 78 && tryQueue(actionItem("toilet", "toilet"))) return;
      if (sim.needs.hunger < 68 && tryQueue(actionItem("snack", "fridge"))) return;
    }
    if (c.day > 1 && weekday && h >= 7.5 && h < 10 && sim.lastWorkDay !== c.day) {
      if (["youngAdult", "adult"].includes(sim.stage) && !sim.retired && sim.needs.energy > 48 && !sim.pregnant) {
        if (tryQueue(actionItem("work", "frontdoor"))) return;
      }
      if (["child", "teen"].includes(sim.stage) && sim.needs.energy > 42) {
        if (tryQueue(actionItem("school", "frontdoor"))) return;
      }
      if (sim.university && sim.needs.energy > 48) {
        if (tryQueue(actionItem("university", "frontdoor"))) return;
      }
    }

    /* Večerní rutina před spaním. */
    if ((isChild && h >= 19.5 && h < 21) || (!isChild && h >= 22 && h < 24)) {
      if (sim.needs.bladder < 82 && tryQueue(actionItem("toilet", "toilet"))) return;
      if (sim.needs.hunger < 55 && tryQueue(actionItem("snack", "fridge"))) return;
    }
    /* Spánek včas: dítě ve 20:30, dospělí v noci. */
    if (isChild && (h >= 20.5 || h < 5) && sim.needs.energy < 88) {
      if (tryQueue(actionItem("sleep", "bed"))) return;
    }
    if (!isChild && (h >= 23 || h < 5) && sim.needs.energy < 78) {
      if (tryQueue(actionItem("sleep", "bed"))) return;
    }
    /* Dítě odpoledne: úkoly/učení, pak hraní. */
    if (isChild && weekday && h >= 15 && h < 17.5 && sim.needs.energy > 50 && (sim.schoolGrade || 0) < 90 &&
        Math.random() < 0.6) {
      const item = pickFree([actionItem("study", "pc"), actionItem("read", "bookshelf")]);
      if (item && tryQueue(item)) return;
    }

    /* Potřeby s předstihem: prahy nad červenou zónou, nejurgentnější první. */
    const thresholds = { hunger: 58, energy: h >= 19 ? 55 : 45, hygiene: 48,
      bladder: 60, fun: 45, social: 45 };
    const urgent = C.NEED_KEYS
      .filter(k => sim.needs[k] < thresholds[k])
      .sort((a, b) => (sim.needs[a] - thresholds[a]) - (sim.needs[b] - thresholds[b]));
    for (const key of urgent) {
      let options = [];
      if (key === "hunger") {
        options = isChild
          ? [actionItem("snack", "fridge"), actionItem("snack", "counter")]
          : [actionItem(state.money > 120 ? "cook" : "snack", "stove"),
             actionItem("snack", "fridge"), actionItem("cook", "table")];
      } else if (key === "energy") {
        options = sim.needs.energy < 35 || h >= 20
          ? [actionItem("sleep", "bed"), actionItem("nap", "sofa"), actionItem("nap", "rug")]
          : [actionItem("nap", "sofa"), actionItem("sleep", "bed"), actionItem("nap", "rug")];
      } else if (key === "hygiene") {
        options = [actionItem("shower", "shower"), actionItem("wash", "sink")];
      } else if (key === "bladder") {
        options = [actionItem("toilet", "toilet")];
      } else if (key === "fun") {
        options = isChild
          ? [actionItem("tv", "sofa"), actionItem("read", "bookshelf"), actionItem("dance", "rug"),
             actionItem("pcgame", "pc"), actionItem("plant", "plantLiving")]
          : [actionItem("tv", "sofa"), actionItem("read", "bookshelf"), actionItem("pcgame", "pc"),
             actionItem("plant", "plantLiving"), actionItem("exercise", "rug"), actionItem("music", "sofa")];
        if (state.owned.console) options.push(actionItem("console", "console"));
      } else if (key === "social") {
        const others = state.sims.filter(s => s.id !== sim.id && !s.hidden && s.stage !== "baby");
        options = others.map(o => socialItem(Math.random() < 0.35 ? "joke" : "talk", o.id));
        options.push(actionItem("chatTable", "table"));
      }
      const item = pickFree(options);
      if (item && tryQueue(item)) return;
      /* Obsazeno: akce počká ve frontě místo odmítnutí. */
      const waiting = options.find(o => o && !queued(o.actionId));
      if (waiting && sim.needs[key] < 35 && tryQueue(waiting)) return;
    }

    /* Volný čas: přání, rodina, mazlíček, partner, dovednost – vždy něco. */
    if (sim.wish && Math.random() < 0.55) {
      const wishObjects = { cook: "stove", read: "bookshelf", exercise: "rug", pcwork: "pc",
        write: "pc", tv: "sofa", plant: "plantLiving", study: "pc", dance: "rug" };
      if (sim.wish.action === "familyStory") {
        const kid = state.sims.find(s => ["child", "teen"].includes(s.stage) && !s.hidden);
        if (kid && tryQueue(familyItem("familyStory", kid.id))) return;
      } else if (["talk", "joke"].includes(sim.wish.action)) {
        const other = state.sims.find(s => s.id !== sim.id && !s.hidden && s.stage !== "baby");
        if (other && tryQueue(socialItem(sim.wish.action, other.id))) return;
      } else if (wishObjects[sim.wish.action] && canDoAction(sim, sim.wish.action) === null) {
        const item = actionItem(sim.wish.action, wishObjects[sim.wish.action]);
        if ((!item.objectId || free(item.objectId)) && tryQueue(item)) return;
      }
    }
    if (state.pets.length && Math.random() < 0.35) {
      const pet = state.pets[Math.floor(Math.random() * state.pets.length)];
      if (tryQueue(petItem(pet.needs.fun < 60 ? "play" : "cuddle", pet.id))) return;
    }
    if (sim.partnerId && Math.random() < 0.35) {
      const partner = simById(sim.partnerId);
      if (partner && !partner.hidden && tryQueue(socialItem("hug", partner.id))) return;
    }
    const leisure = isChild
      ? [actionItem("read", "bookshelf"), actionItem("tv", "sofa"), actionItem("dance", "rug"),
         actionItem("plant", "plantLiving"), actionItem("pcgame", "pc")]
      : [actionItem("read", "bookshelf"), actionItem("tv", "sofa"), actionItem("plant", "plantLiving"),
         actionItem("chatTable", "table"), actionItem("exercise", "rug"), actionItem("write", "pc"),
         actionItem("study", "pc")];
    const item = pickFree(leisure);
    if (item) tryQueue(item);
  }

  /* Mazlíčci: potřeby + potulování po domě. */
  function tickPet(pet, dtGame, dtReal) {
    C.decayPetNeeds(pet, dtGame, state.owned);
    if (pet.needs.hunger < 28) bubble(pet, "🥣", 12);
    else if (pet.needs.fun < 28) bubble(pet, pet.type === "dog" ? "🦴" : "🧶", 12);
    const speed = state.speed === 3 ? 17 : 9;
    const arrived = moveAlongPath(pet, dtReal, speed);
    if (arrived && state.totalMinutes >= (pet.waitUntil || 0)) {
      pet.waitUntil = state.totalMinutes + 14 + Math.random() * 40;
      let tx, ty;
      if (pet.needs.energy < 32) { tx = 9; ty = 72; }              /* pelíšek */
      else if (pet.needs.hunger < 40) { tx = 12; ty = 39.5; }     /* misky */
      else if (pet.type === "cat" && state.owned.scratcher && Math.random() < 0.4) { tx = 57; ty = 71; }
      else {
        const room = ROOMS[Math.floor(Math.random() * ROOMS.length)];
        tx = room.x1 + 5 + Math.random() * (room.x2 - room.x1 - 10);
        ty = room.y1 + 5 + Math.random() * (room.y2 - room.y1 - 10);
      }
      pet.path = pathTo(pet.x, pet.y, tx, ty);
    }
  }

  /* Soused na návštěvě. */
  const NEIGHBOR_NAMES = ["Pan Novák", "Paní Dvořáková", "Soused Karel", "Sousedka Aneta", "Pan Svoboda"];
  function inviteNeighbor() {
    if (state.neighbor) { toast("Soused už je na návštěvě."); return; }
    const name = NEIGHBOR_NAMES[Math.floor(Math.random() * NEIGHBOR_NAMES.length)];
    state.neighbor = {
      name, x: 92, y: 39.5, dir: -1, walkPhase: 0, path: [],
      until: state.totalMinutes + 200, relation: 20, bubble: "👋", bubbleUntil: state.totalMinutes + 25,
      waitUntil: 0, clothes: "#8a6d3b", hair: "#444444", skin: "#e8b58c"
    };
    C.addDiary(state, "☕ " + name + " přišel/přišla na návštěvu.");
    toast("☕ " + name + " je na návštěvě");
  }
  function tickNeighbor(dtReal) {
    const n = state.neighbor;
    if (!n) return;
    if (state.totalMinutes >= n.until) {
      if (Math.hypot(n.x - 92, n.y - 39.5) > 2 && (!n.path || !n.path.length)) n.path = pathTo(n.x, n.y, 92, 39.5);
      if (moveAlongPath(n, dtReal, 12) && Math.hypot(n.x - 92, n.y - 39.5) <= 2) {
        C.addDiary(state, "👋 " + n.name + " odešel/odešla domů.");
        toast("👋 " + n.name + " odešel/odešla");
        state.neighbor = null;
      }
      return;
    }
    const arrived = moveAlongPath(n, dtReal, 8);
    if (arrived && state.totalMinutes >= (n.waitUntil || 0)) {
      n.waitUntil = state.totalMinutes + 25 + Math.random() * 35;
      const spots = [{ x: 36, y: 30 }, { x: 47, y: 64 }, { x: 30, y: 62 }, { x: 50, y: 39.5 }];
      const s = spots[Math.floor(Math.random() * spots.length)];
      n.path = pathTo(n.x, n.y, s.x, s.y);
      if (Math.random() < 0.5) bubble(n, ["💬", "☕", "😄", "🍰"][Math.floor(Math.random() * 4)], 18);
    }
  }

  /* Varování před účty večer předem, jen jednou na den. */
  function maybeBillWarning() {
    const c = clock();
    if (c.hour < 20) return;
    if (state.billWarningDay === c.day + 1) return;
    state.billWarningDay = c.day + 1;
    const bills = C.dailyBills(state.owned, state);
    toast("🧾 Zítra se strhnou účty " + fmtMoney(bills) +
      (state.money < bills ? " – pozor, peníze nemusí stačit!" : ""));
    C.addDiary(state, "🧾 Připomínka: zítra se strhnou účty " + fmtMoney(bills) + ".");
  }

  /* Přechod na nový den: účty, narozeniny, svátky, růst dětí, počasí. */
  function onNewDay(day) {
    const bills = C.dailyBills(state.owned, state);
    if (day > state.lastBillDay) {
      state.money -= bills;
      state.lastBillDay = day;
      C.addDiary(state, "🧾 Účty za bydlení: −" + fmtMoney(bills) + ".");
      if (state.money < 0) toast("⚠️ Domácnost je v minusu! Pošli někoho do práce.");
    }
    const season = C.seasonOf(day), weather = C.weatherOf(day);
    const goal = C.dailyGoalDef(state);
    C.addDiary(state, "🎯 Denní cíl: " + goal.icon + " " + goal.label +
      " (" + goal.target + "×), odměna " + fmtMoney(goal.reward) + ".");
    toast(season.icon + " Den " + day + " · " + C.dayName(day) + " · 🎯 " + goal.label);
    const holiday = C.holidayOf(day);
    if (holiday) {
      C.addDiary(state, holiday.icon + " Dnes je " + holiday.label + "!");
      for (const s of state.sims) C.applyNeedEffects(s, { fun: 14, social: 10 });
    }
    for (const sim of state.sims) {
      if (C.dayOfYear(day) === sim.birthday && day > sim.bornDay) {
        C.addDiary(state, "🎂 " + sim.name + " má narozeniny!");
        toast("🎂 " + sim.name + " má narozeniny!");
        C.applyNeedEffects(sim, { fun: 25, social: 15 });
        bubble(sim, "🎂", 60);
      }
      if (!sim.wish && sim.stage !== "baby") sim.wish = C.makeWish(Math.random, null, sim.stage);
    }
    C.ageOneDay(state);
    C.checkAchievements(state);
    for (const plot of state.gardenPlots) {
      if (plot.readyDay === day) {
        const plant = D.PLANTS.find(pl => pl.id === plot.plantId);
        toast("🧺 Ke sklizni: " + (plant ? plant.label : "úroda"));
      }
    }
    if (state.neighbor) state.neighbor.until = Math.min(state.neighbor.until, state.totalMinutes + 30);
    save(true);
  }

  /* Narození dítěte + pojmenování. */
  function checkBirths() {
    for (const sim of state.sims) {
      if (sim.pregnant && state.totalMinutes >= sim.pregnant.dueAt) {
        const partner = simById(sim.pregnant.partnerId);
        sim.pregnant = null;
        if (!state.owned.crib) {
          const cost = Math.min(2800, Math.max(0, state.money));
          state.money -= cost;
          state.owned.crib = true;
          C.addDiary(state, "👶 Koupila se dětská postýlka za " + fmtMoney(cost) + ".");
        }
        openNaming(sim, partner, false);
        return;
      }
    }
  }
  function openNaming(parentA, parentB, adopted) {
    namingOpen = true;
    const defaultName = C.BABY_NAMES[Math.floor(Math.random() * C.BABY_NAMES.length)];
    $("eventIcon").textContent = adopted ? "💛" : "👶";
    $("eventTitle").textContent = adopted ? "Adoptované miminko je doma!" : "Narodilo se miminko!";
    $("eventText").innerHTML = "Jak se bude jmenovat?<br><input type=\"text\" id=\"babyName\" maxlength=\"20\" value=\"" + defaultName + "\" style=\"margin-top:10px\">";
    const box = $("eventChoices");
    box.innerHTML = "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "event-choice";
    btn.textContent = "💛 Vítáme tě doma";
    btn.onclick = () => {
      const name = ($("babyName").value || defaultName).trim() || defaultName;
      const baby = C.makeChild(name, parentA, parentB, clock().day, 72, 25);
      state.sims.push(baby);
      for (const s of state.sims) if (s.id !== baby.id) C.adjustRelation(state, s.id, baby.id, 30);
      state.stats.babiesBorn++;
      C.addDiary(state, (adopted ? "💛 Domácnost adoptovala miminko " : "👶 Narodilo se miminko ") + name + ". Vítej doma!");
      toast("👶 Vítej doma, " + name + "!");
      namingOpen = false;
      closeOverlay();
      updateSimBar(true);
      save(true);
    };
    box.appendChild(btn);
    $("eventBackdrop").hidden = false;
    pushOverlay("naming");
  }
  function adoptBaby() {
    const adult = C.isAdultStage(selected().stage) ? selected() : state.sims.find(s => C.isAdultStage(s.stage));
    if (!adult) { toast("Adopci musí zařídit dospělý."); return; }
    if (state.sims.length >= C.HOUSEHOLD_LIMIT) { toast("Domácnost je plná (max 8)."); return; }
    if (state.money < 3000) { toast("Adopce stojí 3 000 Kč (poplatky a výbava)."); return; }
    state.money -= 3000;
    if (!state.owned.crib) state.owned.crib = true;
    closeSheet();
    openNaming(adult, adult.partnerId ? simById(adult.partnerId) : null, true);
  }

  /* Příběhové události (B). */
  const PET_EVENT_IDS = ["pes_bota", "kocka_vaza", "pes_park", "zviratko_nemoc"];
  function maybeEvent() {
    if (eventOpen || namingOpen) return;
    if (state.totalMinutes < state.nextEventAt) return;
    const h = clock().hour;
    const adultsHome = state.sims.filter(s => C.isAdultStage(s.stage) && !s.hidden && s.alive !== false);
    if (h < 7 || h >= 22 || adultsHome.length === 0) {
      state.nextEventAt = state.totalMinutes + 180;
      return;
    }
    let ev = C.pickEvent(state, Math.random);
    let guard = 0;
    while (guard++ < 10 && ((PET_EVENT_IDS.indexOf(ev.id) >= 0 && state.pets.length === 0) ||
           (ev.id === "dite_kresli" && !state.sims.some(s => s.stage === "child" || s.stage === "toddler")) ||
           !C.eventEligible(state, ev))) {
      ev = C.pickEvent(state, Math.random);
    }
    openEvent(ev, adultsHome);
  }
  function choiceHint(choice) {
    const fx = choice.effects || {};
    const parts = [];
    if (fx.money) parts.push((fx.money > 0 ? "+" : "−") + fmtMoney(Math.abs(fx.money)));
    if (fx.relation) parts.push("vztah " + (fx.relation > 0 ? "+" : "") + fx.relation);
    if (fx.career) parts.push("kariéra +");
    const needs = Object.assign({}, fx.needs || {}, fx.needsAll || {});
    for (const k of Object.keys(needs)) parts.push(C.NEED_ICONS[k] + (needs[k] > 0 ? "+" : "−"));
    return parts.join(" · ");
  }
  function openEvent(ev, adultsHome) {
    eventOpen = true;
    state.stats.eventsSeen++;
    const sim = adultsHome[Math.floor(Math.random() * adultsHome.length)];
    const others = state.sims.filter(s => s.id !== sim.id && s.stage !== "baby");
    const other = others.length ? others[Math.floor(Math.random() * others.length)] : sim;
    $("eventIcon").textContent = ev.icon;
    $("eventTitle").textContent = ev.title;
    $("eventText").textContent = C.fillText(ev.text, sim.name, other.name);
    const box = $("eventChoices");
    box.innerHTML = "";
    for (const choice of ev.choices) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "event-choice";
      btn.innerHTML = "";
      btn.appendChild(document.createTextNode(C.fillText(choice.label, sim.name, other.name)));
      const hint = choiceHint(choice);
      if (hint) {
        const small = document.createElement("small");
        small.textContent = hint;
        btn.appendChild(small);
      }
      btn.onclick = () => {
        const res = C.applyEventChoice(state, choice, sim, other);
        const hint = choiceHint(choice);
        const diaryText = (choice.effects && choice.effects.diary
          ? C.fillText(choice.effects.diary, sim.name, other.name)
          : ev.icon + " " + ev.title + ": " + C.fillText(choice.label, sim.name, other.name)) +
          (hint ? " (" + hint + ")" : "");
        C.addDiary(state, diaryText);
        if (res.promoted) promotion(sim);
        state.nextEventAt = state.totalMinutes + 720 + Math.random() * 360;
        eventOpen = false;
        closeOverlay();
        updateSimBar(true);
        save(true);
      };
      box.appendChild(btn);
    }
    $("eventBackdrop").hidden = false;
    pushOverlay("event");
  }

  /* ---------- Kreslení domu: 2.5D grafika a přehlednost v2.1 ---------- */
  const canvas = $("house");
  const ctx = canvas.getContext("2d");
  let view = { w: 360, h: 288, s: 3.6 };

  /* ---------- Malované assety v3 (generované obrázky, fallback = vektor) ---------- */
  const ART = {};
  const SPRITE_FALLBACK = {
    house: "assets/house.webp",
    anna: "assets/sim-anna.webp", martin: "assets/sim-martin.webp", elena: "assets/sim-elena.webp",
    woman: "assets/sim-woman.webp", man: "assets/sim-man.webp", child: "assets/sim-child.webp", girl: "assets/sim-girl.webp",
    senior: "assets/sim-senior.webp", baby: "assets/sim-baby.webp",
    dog: "assets/pet-dog.webp", cat: "assets/pet-cat.webp", horse: "assets/pet-horse.webp",
    rabbit: "assets/pet-rabbit.webp", hamster: "assets/pet-hamster.webp", parrot: "assets/pet-parrot.webp"
  };
  /* Obrázky jsou vložené v assets.js jako data URL; bez něj se použijí cesty do assets/. */
  const EMBEDDED_ASSETS = (typeof window !== "undefined" && window.ZIVOTICI_ASSETS) || {};
  const SPRITE_SRC = {};
  for (const key of Object.keys(SPRITE_FALLBACK)) SPRITE_SRC[key] = EMBEDDED_ASSETS[key] || SPRITE_FALLBACK[key];
  if (typeof Image !== "undefined") {
    for (const key of Object.keys(SPRITE_SRC)) {
      const img = new Image();
      img.onload = () => { img.ready = true; };
      img.onerror = () => { img.failed = true; };
      img.src = SPRITE_SRC[key];
      ART[key] = img;
    }
  }
  function artReady(key) { const img = ART[key]; return !!(img && img.ready && img.naturalWidth > 0); }
  function spriteKeyForSim(sim) {
    /* Věk má přednost před výchozím spritem: Elena je dítě, ne dospělá. */
    if (sim.stage === "baby" || sim.stage === "toddler") return "baby";
    if (sim.stage === "child" || sim.stage === "teen") {
      if (sim.id === "elena" || ["Cop", "Dlouhé rovné", "Vlny", "Bob"].includes(sim.hairStyle)) return "girl";
      return "child";
    }
    if (sim.stage === "senior") return "senior";
    if (sim.id === "anna" || sim.id === "martin" || sim.id === "elena") return sim.id;
    if (["Dlouhé rovné", "Vlny", "Dredy", "Bob", "Drdol", "Cop", "Kudrnaté"].includes(sim.hairStyle)) return "woman";
    if (["Krátké", "Mohawk", "Pleš"].includes(sim.hairStyle)) return "man";
    let hash = 0; for (const ch of String(sim.id)) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
    return hash % 2 ? "woman" : "man";
  }
  function spriteKeyForPet(pet) {
    return { dog: "dog", cat: "cat", horse: "horse", rabbit: "rabbit", hamster: "hamster", bird: "parrot" }[pet.type] || null;
  }
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    view = { w: rect.width, h: rect.height, s: rect.width / 100 };
    /* Dům vyplní vyšší plochu: svět 100×80 se jemně protáhne na výšku,
       klepání se mapuje poměrem stran, takže souřadnice sedí. */
    const yScale = Math.max(0.82, Math.min(1.45, rect.height / (92 * view.s)));
    view.yScale = yScale;
    ctx.setTransform(dpr, 0, 0, dpr * yScale, 0, 0);
  }
  window.addEventListener("resize", resizeCanvas);

  const U = v => v * view.s;
  function rr(x, y, w, h, r) {
    const s = view.s;
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo((x + r) * s, y * s);
    ctx.arcTo((x + w) * s, y * s, (x + w) * s, (y + h) * s, r * s);
    ctx.arcTo((x + w) * s, (y + h) * s, x * s, (y + h) * s, r * s);
    ctx.arcTo(x * s, (y + h) * s, x * s, y * s, r * s);
    ctx.arcTo(x * s, y * s, (x + w) * s, y * s, r * s);
    ctx.closePath();
  }
  function rrFill(x, y, w, h, r, color) { rr(x, y, w, h, r); ctx.fillStyle = color; ctx.fill(); }
  function rrStroke(x, y, w, h, r, color, lw) {
    rr(x, y, w, h, r); ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, (lw || 0.28) * view.s); ctx.stroke();
  }
  function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(U(x), U(y), U(w), U(h)); }
  function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(U(x), U(y), U(r), 0, Math.PI * 2); ctx.fill();
  }
  function ell(x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(U(x), U(y), U(rx), U(ry), 0, 0, Math.PI * 2); ctx.fill();
  }
  function poly(pts, color) {
    ctx.fillStyle = color; ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(U(p[0]), U(p[1])) : ctx.moveTo(U(p[0]), U(p[1])));
    ctx.closePath(); ctx.fill();
  }
  function line(pts, color, lw) {
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, (lw || 0.3) * view.s); ctx.lineCap = "round";
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(U(p[0]), U(p[1])) : ctx.moveTo(U(p[0]), U(p[1])));
    ctx.stroke();
  }
  function label(text, x, y, size, color, align) {
    ctx.fillStyle = color || "rgba(60,50,35,.85)";
    ctx.font = "700 " + (size || 2.6) * view.s + "px system-ui, sans-serif";
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, U(x), U(y));
  }
  function shade(hex, amt) {
    if (typeof hex !== "string" || hex[0] !== "#") return hex;
    let h = hex.slice(1);
    if (h.length === 3) h = h.split("").map(c => c + c).join("");
    const n = parseInt(h, 16);
    const f = v => Math.max(0, Math.min(255, Math.round(v + amt)));
    return "rgb(" + f(n >> 16) + "," + f((n >> 8) & 255) + "," + f(n & 255) + ")";
  }
  function shadow(x, y, w, alpha) { ell(x + w / 2, y, w / 2, Math.max(0.7, w * 0.09), "rgba(74,52,28," + (alpha || 0.20) + ")"); }
  function pill(text, x, y, size) {
    const w = text.length * (size || 2.3) * 0.62 + 2.4;
    rrFill(x, y, w, 3.6, 1.8, "rgba(255,251,240,.88)");
    rrStroke(x, y, w, 3.6, 1.8, "rgba(140,110,70,.35)", 0.16);
    label(text, x + w / 2, y + 1.85, size || 2.3, "rgba(96,72,44,.92)");
  }

  function skyColors(hour) {
    if (hour >= 7 && hour < 17) return ["#8fd0f7", "#dff4ff"];
    if (hour >= 17 && hour < 20) return ["#7a5aa8", "#ffb37a"];
    if (hour >= 5 && hour < 7) return ["#a8c8ec", "#ffe3c2"];
    return ["#1d2a4d", "#41548a"];
  }
  /* Okno na zadní stěně místnosti: rám, závěsy, výhled, parapet. */
  function drawWindow(x, y, w, h, hour, weather, season) {
    const cols = skyColors(hour);
    rrFill(x - 0.7, y - 0.7, w + 1.4, h + 1.4, 0.7, "#fffaf0");
    const grad = ctx.createLinearGradient(0, U(y), 0, U(y + h));
    grad.addColorStop(0, cols[0]); grad.addColorStop(1, cols[1]);
    ctx.fillStyle = grad; ctx.fillRect(U(x), U(y), U(w), U(h));
    /* kopce a strom venku */
    poly([[x, y + h], [x + w * 0.3, y + h * 0.55], [x + w * 0.62, y + h]], hour >= 6 && hour < 20 ? "rgba(94,158,96,.75)" : "rgba(38,58,72,.8)");
    poly([[x + w * 0.45, y + h], [x + w * 0.78, y + h * 0.48], [x + w, y + h]], hour >= 6 && hour < 20 ? "rgba(70,138,82,.8)" : "rgba(30,48,64,.85)");
    if (hour >= 6 && hour < 20) { circle(x + w * 0.8, y + h * 0.26, 1.15, "#ffd94d"); circle(x + w * 0.8, y + h * 0.26, 1.7, "rgba(255,217,77,.30)"); }
    else { circle(x + w * 0.8, y + h * 0.26, 0.95, "#f6f0d8"); circle(x + w * 0.8 + 0.45, y + h * 0.2, 0.8, cols[0]); }
    const treeColor = season.id === "jaro" ? "#f2a7c3" : season.id === "leto" ? "#4e9e57" :
      season.id === "podzim" ? "#e08a3c" : "#eef4f6";
    circle(x + w * 0.18, y + h * 0.62, 1.55, treeColor);
    circle(x + w * 0.3, y + h * 0.72, 1.1, shade(treeColor.startsWith("#") ? treeColor : "#4e9e57", -18));
    rect(x + w * 0.18 - 0.22, y + h * 0.68, 0.44, h * 0.32, "#7a5230");
    if (weather.id === "dest" || weather.id === "bourka" || weather.id === "snih") {
      const t = (Date.now() / (weather.id === "snih" ? 90 : 30)) % 3;
      for (let i = 0; i < 8; i++) {
        const px = x + 0.7 + ((i * 1.9 + t * 0.5) % Math.max(1, w - 1.4));
        const py = y + 0.5 + ((i * 1.4 + t) % Math.max(1, h - 1.4));
        if (weather.id === "snih") circle(px, py, 0.28, "rgba(255,255,255,.95)");
        else line([[px, py], [px - 0.35, py + 1.25]], "rgba(210,235,255,.9)", 0.2);
      }
    }
    /* příčky rámu */
    line([[x + w / 2, y], [x + w / 2, y + h]], "#fffaf0", 0.5);
    line([[x, y + h * 0.42], [x + w, y + h * 0.42]], "rgba(255,250,240,.85)", 0.35);
    /* závěsy */
    for (const side of [0, 1]) {
      const cx = side ? x + w - 0.4 : x + 0.4;
      poly([[cx - 1.5, y - 1.1], [cx + 1.5, y - 1.1], [cx + (side ? 0.4 : -0.4), y + h + 0.4], [cx + (side ? -1.7 : 1.7), y + h + 0.4]], side ? "#5b84a8" : "#6d97ba");
      line([[cx - 0.5, y - 0.8], [cx - 0.8, y + h]], "rgba(255,255,255,.28)", 0.28);
    }
    line([[x - 2, y - 1.25], [x + w + 2, y - 1.25]], "#8a6d4f", 0.42);
    circle(x - 2.2, y - 1.25, 0.55, "#c99a63"); circle(x + w + 2.2, y - 1.25, 0.55, "#c99a63");
    /* parapet + květina */
    rrFill(x - 1.1, y + h + 0.55, w + 2.2, 0.9, 0.4, "#f3e7d3");
    circle(x + w - 1.6, y + h + 0.1, 0.95, "#57a773");
    rrFill(x + w - 2.3, y + h + 0.35, 1.4, 1, 0.3, "#b56545");
  }
  function drawPicture(x, y, w, h, kind) {
    rrFill(x, y, w, h, 0.4, "#8a6d4f");
    rrFill(x + 0.55, y + 0.5, w - 1.1, h - 1, 0.25, kind === "leaf" ? "#eef6e6" : "#cfe9f7");
    if (kind === "leaf") {
      line([[x + w / 2, y + h - 1], [x + w / 2, y + 1.4]], "#4e8e57", 0.3);
      ell(x + w / 2 - 1, y + h * 0.42, 1, 1.7, "#6fbf7f");
      ell(x + w / 2 + 1, y + h * 0.58, 1, 1.7, "#57a773");
    } else {
      circle(x + w * 0.72, y + h * 0.34, 0.85, "#ffd94d");
      poly([[x + 0.8, y + h - 0.8], [x + w * 0.42, y + h * 0.42], [x + w * 0.68, y + h - 0.8]], "#7fb069");
      poly([[x + w * 0.45, y + h - 0.8], [x + w * 0.72, y + h * 0.52], [x + w - 0.8, y + h - 0.8]], "#4e8e57");
    }
  }
  function drawPlantAt(x, y, scale, lush) {
    const sc = scale || 1;
    shadow(x - 2.2 * sc, y + 2.6 * sc, 4.4 * sc, 0.16);
    const greens = lush ? ["#2f7d46", "#3e9e57", "#6fbf7f"] : ["#3e8e4f", "#57a773", "#8fd08a"];
    for (const [dx, dy, r, ci] of [[-1.5, -1.7, 1.5, 0], [1.4, -2, 1.6, 1], [0, -3, 1.9, 1], [-0.7, -4, 1.25, 2], [1, -3.8, 1.1, 2]])
      circle(x + dx * sc, y + dy * sc, r * sc, greens[ci]);
    poly([[x - 1.7 * sc, y + 0.2 * sc], [x + 1.7 * sc, y + 0.2 * sc], [x + 1.25 * sc, y + 2.7 * sc], [x - 1.25 * sc, y + 2.7 * sc]], "#b56545");
    rrFill(x - 1.85 * sc, y - 0.25 * sc, 3.7 * sc, 0.8 * sc, 0.35 * sc, "#c97652");
  }
  function drawLampAt(x, y, hgt) {
    shadow(x - 2, y + 0.4, 4, 0.15);
    line([[x, y], [x, y - hgt]], "#6b543a", 0.42);
    ell(x, y + 0.25, 1.7, 0.55, "#8a6d4f");
    poly([[x - 2.3, y - hgt], [x + 2.3, y - hgt], [x + 1.5, y - hgt - 3.4], [x - 1.5, y - hgt - 3.4]], "#ffd9a0");
    poly([[x - 2.3, y - hgt], [x + 2.3, y - hgt], [x + 1.9, y - hgt - 1.1], [x - 1.9, y - hgt - 1.1]], "#f2b96e");
  }

  function drawObject(obj, hour) {
    const x = obj.x, w = obj.w;
    const backWall = ["stove","counter","coffee","pc","sink"].includes(obj.kind);
    const y = obj.y + (backWall ? 3.6 : ["fridge","bed","shower","toilet","books","easel"].includes(obj.kind) ? 2.3 : 0);
    const h = backWall ? obj.h * 0.68 : obj.h;
    if (obj.kind !== "rug") shadow(x - 0.4, y + h + 0.7, w + 0.8, 0.18);
    if (obj.id === highlightedObjectId && Date.now() < highlightUntil) {
      const pulse = 0.55 + Math.sin(Date.now() / 140) * 0.2;
      rrStroke(x - 1.1, y - 1.4, w + 2.2, h + 2.6, 1.8, "rgba(46,125,79," + pulse.toFixed(2) + ")", 0.55);
      rrStroke(x - 1.8, y - 2.1, w + 3.6, h + 4, 2.2, "rgba(242,177,52,.75)", 0.32);
    }
    switch (obj.kind) {
      case "fridge": {
        rrFill(x, y, w, h, 0.9, "#eef4f6"); rrStroke(x, y, w, h, 0.9, "#a9bfc6", 0.3);
        rect(x + 0.5, y + h * 0.34, w - 1, 0.35, "#b9cdd4");
        rrFill(x + w - 1.15, y + 1.1, 0.55, 2.2, 0.25, "#9fb4ba");
        rrFill(x + w - 1.15, y + h * 0.42, 0.55, 3, 0.25, "#9fb4ba");
        circle(x + 1.8, y + 2, 0.55, "#e2543e"); circle(x + 3.1, y + 3.1, 0.55, "#57b368");
        rrFill(x + 1.2, y + 4.6, 2.6, 2, 0.25, "#fff3d6");
        label("✎", x + 2.5, y + 5.65, 1.9, "#c98a2e");
        rect(x, y + h - 0.8, w, 0.8, "#c7d8de");
        break;
      }
      case "stove": {
        const body = state.owned.stove2 ? "#46525f" : "#7c8794";
        rrFill(x, y, w, h, 0.8, shade(body, 18));
        rrFill(x, y + h * 0.52, w, h * 0.48, 0.7, body);
        rrFill(x + 1, y + h * 0.6, w - 2, h * 0.3, 0.5, "#2c333c");
        rrFill(x + 1.6, y + h * 0.65, w - 3.2, h * 0.18, 0.4, hour >= 17 || hour < 7 ? "#8a5a3a" : "#4a5a6a");
        for (const [cx, cy] of [[x + 2.7, y + 1.9], [x + w - 2.7, y + 1.9], [x + 2.7, y + h * 0.4], [x + w - 2.7, y + h * 0.4]]) {
          circle(cx, cy, 1.45, "#22262c"); circle(cx, cy, 0.95, "#3d454f"); circle(cx, cy, 0.42, "#161a1f");
        }
        /* pánev s jídlem */
        ell(x + 2.7, y + 1.9, 1.75, 1.15, "#2f353d");
        ell(x + 2.7, y + 1.85, 1.25, 0.8, "#f2b96e");
        circle(x + 2.2, y + 1.7, 0.4, "#e2543e"); circle(x + 3.2, y + 2, 0.38, "#57b368");
        line([[x + 4.3, y + 2.4], [x + 6.2, y + 3.4]], "#22262c", 0.55);
        for (let i = 0; i < 4; i++) circle(x + 2 + i * (w - 4) / 3, y + h * 0.55, 0.42, "#d7dee3");
        for (let i = 0; i < 3; i++) {
          const ph = (Date.now() / 420 + i * 0.37) % 1;
          ell(x + 2.7 + Math.sin(ph * 6.28) * 0.55, y + 0.4 - ph * 2.6, 0.55 + ph * 0.5, 0.38 + ph * 0.35,
            "rgba(255,255,255," + (0.55 * (1 - ph)).toFixed(2) + ")");
        }
        break;
      }
      case "counter": {
        rrFill(x, y, w, h, 0.7, "#b98a5c");
        rrFill(x - 0.3, y - 0.3, w + 0.6, 2.1, 0.6, "#f3e2c2");
        for (let i = 0; i < 3; i++) {
          const dx = x + 1 + i * (w - 2) / 3;
          rrStroke(dx, y + 2.5, (w - 2) / 3 - 0.7, h - 3.3, 0.4, "rgba(122,82,48,.55)", 0.22);
          rrFill(dx + (w - 2) / 6 - 1.1, y + 3, 2.2, 0.45, 0.2, "#8a6d4f");
        }
        /* dřez + kohoutek */
        rrFill(x + 2.2, y + 0.25, 6.4, 1.5, 0.6, "#b9cdd4");
        rrFill(x + 2.8, y + 0.5, 5.2, 1, 0.5, "#d7e8ee");
        line([[x + 5.4, y + 0.3], [x + 5.4, y - 1.3], [x + 6.6, y - 1.3]], "#8fa6ae", 0.5);
        /* prkénko, ovoce, konvice */
        rrFill(x + 11, y + 0.25, 3.6, 1.5, 0.5, "#d9a86c");
        circle(x + 12, y + 0.95, 0.62, "#e2543e"); circle(x + 13.3, y + 0.9, 0.58, "#f2b134");
        ell(x + w - 2.2, y + 0.95, 1.25, 0.95, "#5b6b76");
        poly([[x + w - 3.6, y + 0.7], [x + w - 4.6, y + 0.1], [x + w - 3.4, y + 1.3]], "#5b6b76");
        break;
      }
      case "coffee": {
        rrFill(x, y, w, h, 0.8, "#4a3525");
        rrFill(x + 0.8, y + 0.8, w - 1.6, 2, 0.5, "#6d4f36");
        circle(x + w / 2, y + 1.8, 0.75, "#f2b134");
        rrFill(x + w / 2 - 1.1, y + h - 2.2, 2.2, 1.6, 0.4, "#fff6e8");
        ell(x + w / 2, y + h - 2.15, 1, 0.4, "#7a4a26");
        break;
      }
      case "table": {
        for (const [cx, cy] of [[x + 3, y - 1.6], [x + w - 3, y - 1.6], [x + 3, y + h + 1.6], [x + w - 3, y + h + 1.6]]) {
          shadow(cx - 2, cy + 2, 4, 0.14);
          rrFill(cx - 2.1, cy - 2.6, 4.2, 1.5, 0.7, "#a9743f");
          rrFill(cx - 2, cy - 1.6, 4, 3.8, 1, "#c99a63");
          rrFill(cx - 1.5, cy - 1.1, 3, 2.8, 0.8, "#e8c491");
        }
        rrFill(x, y, w, h, 1.4, "#a9743f");
        rrFill(x + 0.7, y + 0.7, w - 1.4, h - 1.4, 1.1, "#c48d52");
        for (let i = 1; i < 4; i++) line([[x + 1, y + i * h / 4], [x + w - 1, y + i * h / 4]], "rgba(122,82,48,.30)", 0.2);
        for (const [px, py] of [[x + 3.4, y + 2.6], [x + w - 3.4, y + 2.6], [x + 3.4, y + h - 2.6], [x + w - 3.4, y + h - 2.6]]) {
          ell(px, py, 1.65, 1.15, "#fffdf5"); ell(px, py, 1.05, 0.72, "#f2d492");
        }
        circle(x + w / 2, y + h / 2, 1.5, "#e56b9a");
        circle(x + w / 2 - 1.1, y + h / 2 + 0.7, 0.95, "#f28bb4");
        circle(x + w / 2 + 1.1, y + h / 2 + 0.7, 0.95, "#57a773");
        rrFill(x + w / 2 - 0.65, y + h / 2 + 1.1, 1.3, 1.7, 0.4, "#7fb6c9");
        break;
      }
      case "plant": drawPlantAt(x + w / 2, y + h - 2.8, Math.min(w, h) / 6.4, !!state.owned.plants); break;
      case "pc": {
        rrFill(x, y + 2.2, w, h - 2.2, 0.7, "#9a6b42");
        rrFill(x - 0.3, y + 1.9, w + 0.6, 1.1, 0.4, "#c99a63");
        rrFill(x + 2.2, y - 1.6, w - 4.4, 4.6, 0.5, "#22262c");
        const on = hour >= 6 && hour < 23;
        rrFill(x + 2.9, y - 1, w - 5.8, 3.4, 0.35, on ? "#8fd8ff" : "#33506e");
        if (on) {
          poly([[x + 3.4, y + 2.2], [x + 6, y - 0.4], [x + 8.2, y + 2.2]], "#57a773");
          circle(x + w - 4.2, y - 0.1, 0.65, "#ffd94d");
          rect(x + 3.6, y + 0.1, 3.4, 0.5, "rgba(255,255,255,.75)");
        }
        line([[x + w / 2, y + 3], [x + w / 2, y + 3.8]], "#3c4652", 0.6);
        rrFill(x + 3.4, y + h - 1.7, w - 6.8, 1.1, 0.4, "#e8edf0");
        for (let i = 0; i < 5; i++) rect(x + 4 + i * (w - 8) / 5, y + h - 1.35, 1, 0.4, "#b9c4ca");
        ell(x + w - 2, y + h - 1.2, 0.95, 0.65, "#e2543e");
        break;
      }
      case "wardrobe": {
        rrFill(x, y, w, h, 0.8, "#a9743f");
        rrFill(x + 0.6, y + 0.6, w / 2 - 0.9, h - 1.2, 0.5, "#bd8a55");
        rrFill(x + w / 2 + 0.3, y + 0.6, w / 2 - 0.9, h - 1.2, 0.5, "#b3804c");
        rrStroke(x + 1.1, y + 1.4, w / 2 - 1.9, h - 2.8, 0.4, "rgba(122,82,48,.5)", 0.2);
        rrStroke(x + w / 2 + 0.8, y + 1.4, w / 2 - 1.9, h - 2.8, 0.4, "rgba(122,82,48,.5)", 0.2);
        circle(x + w / 2 - 0.85, y + h / 2, 0.45, "#f2d492");
        circle(x + w / 2 + 0.85, y + h / 2, 0.45, "#f2d492");
        rect(x, y, w, 0.9, "#8a5a2e");
        break;
      }
      case "bed": {
        const blanket = state.owned.bed2 ? "#8a63b8" : "#e58aa5";
        rrFill(x, y, w, h, 1.6, "#8a5a2e");
        rrFill(x + 0.5, y + 0.4, w - 1, 3.4, 1, "#a9743f");
        for (let i = 0; i < 5; i++) rect(x + 1.6 + i * (w - 3.2) / 4, y + 0.9, 0.55, 2.4, "#8a5a2e");
        rrFill(x + 0.8, y + 2.6, w - 1.6, h - 3.4, 1.2, "#fff8ec");
        rrFill(x + 1.5, y + 3.2, w * 0.4, 3.1, 1.1, "#ffffff");
        rrFill(x + w * 0.55, y + 3.2, w * 0.4, 3.1, 1.1, "#ffffff");
        rrFill(x + 2.1, y + 3.7, w * 0.4 - 1.2, 2.1, 0.9, "#f3ecdd");
        rrFill(x + w * 0.55 + 0.6, y + 3.7, w * 0.4 - 1.2, 2.1, 0.9, "#f3ecdd");
        rrFill(x + 0.8, y + h * 0.44, w - 1.6, h * 0.5, 1.2, blanket);
        rrFill(x + 0.8, y + h * 0.44, w - 1.6, 1.7, 0.8, shade(blanket, 26));
        for (let i = 0; i < 3; i++) line([[x + 2, y + h * (0.58 + i * 0.13)], [x + w - 2, y + h * (0.58 + i * 0.13)]], "rgba(255,255,255,.28)", 0.35);
        rrFill(x + w * 0.36, y + h * 0.5, w * 0.28, 2.6, 0.9, "#f2b134");
        break;
      }
      case "crib": {
        rrFill(x, y, w, h, 1.1, "#f6e3c5");
        rrFill(x + 0.9, y + 0.9, w - 1.8, h - 1.8, 0.9, "#ffe9f2");
        ell(x + w / 2, y + h / 2 + 0.6, w * 0.32, h * 0.28, "#ffd3e4");
        ctx.strokeStyle = "#c99a63"; ctx.lineWidth = Math.max(1.2, 0.34 * view.s);
        for (let i = 0; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(U(x + i * w / 6), U(y)); ctx.lineTo(U(x + i * w / 6), U(y + h)); ctx.stroke(); }
        rrStroke(x, y, w, h, 1.1, "#b98a5c", 0.42);
        circle(x + 2, y - 0.8, 0.8, "#f2b134"); circle(x + w - 2, y - 0.8, 0.8, "#7fd4ff");
        break;
      }
      case "books": {
        rrFill(x, y, w, h, 0.7, state.owned.books2 ? "#6d4a2f" : "#8a6d4f");
        const cols = ["#e2543e", "#2f5d8a", "#57b368", "#f2b134", "#7a4fa3", "#e56b9a", "#3e9e9e"];
        for (let shelf = 0; shelf < 2; shelf++) {
          const sy = y + 0.8 + shelf * (h / 2);
          for (let i = 0; i < 8; i++) {
            const bh = Math.max(0.85, h / 2 - 1.15 - (i % 3) * 0.22);
            rect(x + 0.9 + i * (w - 1.8) / 8, sy + (h / 2 - 1.05 - bh), (w - 1.8) / 8 - 0.32, bh, cols[(i + shelf * 3) % cols.length]);
          }
          rect(x + 0.5, sy + h / 2 - 1.05, w - 1, 0.5, "#5f4630");
        }
        break;
      }
      case "easel": {
        line([[x + w / 2, y - 0.6], [x + 0.4, y + h]], "#8a6d4f", 0.55);
        line([[x + w / 2, y - 0.6], [x + w - 0.4, y + h]], "#8a6d4f", 0.55);
        rrFill(x + 0.9, y + 0.6, w - 1.8, h - 2.6, 0.4, "#fffdf5");
        rrStroke(x + 0.9, y + 0.6, w - 1.8, h - 2.6, 0.4, "#c9b384", 0.25);
        circle(x + w * 0.68, y + 2.4, 1.05, "#ffd94d");
        poly([[x + 1.4, y + h - 2.4], [x + w * 0.45, y + 3.2], [x + w - 1.4, y + h - 2.4]], "#7fb069");
        break;
      }
      case "rug": {
        const base = state.owned.rug ? "#d98a63" : "#e8d5ae";
        ell(x + w / 2, y + h / 2, w / 2, h / 2, base);
        ell(x + w / 2, y + h / 2, w / 2 - 1.8, h / 2 - 1.5, shade(base, 16));
        ell(x + w / 2, y + h / 2, w / 2 - 4.2, h / 2 - 3.2, state.owned.rug ? "#f2c49b" : "#f7ecd2");
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2;
          circle(x + w / 2 + Math.cos(a) * (w / 2 - 3), y + h / 2 + Math.sin(a) * (h / 2 - 2.4), 0.55, "rgba(255,255,255,.55)");
        }
        break;
      }
      case "sofa": {
        const body = state.owned.sofa2 ? "#3e7d6b" : "#7fb069";
        rrFill(x, y - 1.8, w, 3.6, 1.6, shade(body, -22));
        rrFill(x + 1.2, y - 1.2, w / 2 - 1.8, 2.7, 1.1, shade(body, -8));
        rrFill(x + w / 2 + 0.6, y - 1.2, w / 2 - 1.8, 2.7, 1.1, shade(body, -4));
        rrFill(x - 0.6, y - 0.6, 3.2, h + 0.8, 1.5, shade(body, -14));
        rrFill(x + w - 2.6, y - 0.6, 3.2, h + 0.8, 1.5, shade(body, -14));
        rrFill(x + 2.4, y + 0.8, w / 2 - 3, h - 1.6, 1.2, shade(body, 22));
        rrFill(x + w / 2 + 0.6, y + 0.8, w / 2 - 3, h - 1.6, 1.2, shade(body, 28));
        rrFill(x + 3.4, y - 0.4, 3.6, 3.2, 0.9, "#f2b134");
        rrFill(x + w - 7, y - 0.4, 3.6, 3.2, 0.9, "#e56b9a");
        poly([[x + w - 4.6, y + 1], [x + w - 1.4, y + 1], [x + w - 1.9, y + h + 1.6], [x + w - 4.1, y + h + 1.6]], "#e8a13c");
        if (obj.flip) {
          /* Pohovka míří k TV u zadní stěny: opěradlo je dole, sedáky nahoře. */
          rrFill(x + 2.6, y - 0.9, w / 2 - 3.4, 3.9, 1.2, shade(body, 38));
          rrFill(x + w / 2 + 0.8, y - 0.9, w / 2 - 3.4, 3.9, 1.2, shade(body, 46));
          line([[x + w / 2, y - 0.6], [x + w / 2, y + 2.8]], "rgba(46,90,60,.45)", 0.35);
          rrFill(x, y + h - 2.5, w, 4.1, 1.7, shade(body, -24));
          rrFill(x + 1.2, y + h - 2, w / 2 - 1.8, 3, 1.2, shade(body, -10));
          rrFill(x + w / 2 + 0.6, y + h - 2, w / 2 - 1.8, 3, 1.2, shade(body, -6));
          rrFill(x + 3.2, y + h - 4.4, 3.8, 3.4, 0.9, "#f2b134");
          rrFill(x + w - 7, y + h - 4.4, 3.8, 3.4, 0.9, "#e56b9a");
          poly([[x + w - 4.8, y + h - 3.4], [x + w - 1.5, y + h - 3.4], [x + w - 2, y + h + 1.8], [x + w - 4.3, y + h + 1.8]], "#e8a13c");
          rrFill(x - 0.9, y - 0.4, 3.4, h + 1.2, 1.6, shade(body, -18));
          rrFill(x + w - 2.5, y - 0.4, 3.4, h + 1.2, 1.6, shade(body, -18));
          rrFill(x - 0.3, y + 0.2, 2.2, h - 0.6, 1.1, shade(body, 6));
          rrFill(x + w - 1.9, y + 0.2, 2.2, h - 0.6, 1.1, shade(body, 6));
          rect(x + 1.4, y + h + 1.2, 1.1, 1.3, "#6b543a");
          rect(x + w - 2.5, y + h + 1.2, 1.1, 1.3, "#6b543a");
        }
        break;
      }
      case "tv": {
        const big = state.owned.tv2;
        const tx = x - (big ? 2.4 : 0), tw = w + (big ? 4.8 : 0);
        rrFill(tx + 1, y + h - 0.4, tw - 2, 1.5, 0.5, "#9a6b42");
        rrFill(tx, y - 2.6, tw, h + 2.4, 0.7, "#22262c");
        const watching = state.sims.some(sm => sm.current && sm.current.actionId === "tv" && sm.current.phase === "doing");
        rrFill(tx + 0.7, y - 1.9, tw - 1.4, h + 1, 0.45, watching ? "#8fd8ff" : "#6fa8c9");
        if (watching) {
          poly([[tx + 1.2, y + h - 0.4], [tx + tw * 0.38, y - 0.6], [tx + tw * 0.62, y + h - 0.4]], "#57a773");
          poly([[tx + tw * 0.45, y + h - 0.4], [tx + tw * 0.72, y + 0.2], [tx + tw - 1.2, y + h - 0.4]], "#3e8e4f");
          circle(tx + tw - 3, y - 0.7, 0.95, "#ffd94d");
          label("▶", tx + tw / 2, y + h / 2 - 0.6, 2.6, "#ffffff");
        } else {
          poly([[tx + 1.2, y + h - 0.4], [tx + tw * 0.4, y - 0.4], [tx + tw * 0.66, y + h - 0.4]], "rgba(127,176,105,.55)");
          circle(tx + tw - 3.2, y - 0.6, 0.8, "rgba(255,217,77,.7)");
          line([[tx + 2, y + h - 1], [tx + tw * 0.45, y - 1.4]], "rgba(255,255,255,.22)", 0.8);
        }
        rect(tx + 2, y + h + 1.1, 1.1, 1.4, "#6b543a");
        rect(tx + tw - 3.1, y + h + 1.1, 1.1, 1.4, "#6b543a");
        break;
      }
      case "console":
        rrFill(x, y, w, h, 0.9, "#2b2f6e");
        rrFill(x + 0.8, y + 0.8, w - 1.6, h - 1.6, 0.6, "#3d43a0");
        circle(x + w / 2, y + h / 2, 1.15, "#7fd4ff");
        circle(x + w / 2 - 1.8, y + h / 2, 0.5, "#e56b9a");
        circle(x + w / 2 + 1.8, y + h / 2, 0.5, "#57b368");
        break;
      case "painting": drawPicture(x, y - 1.6, w, h + 2.2, "hill"); break;
      case "shower": {
        rrFill(x, y, w, h, 1.1, "#bfe3f2");
        for (let i = 1; i < 4; i++) line([[x + i * w / 4, y + 0.6], [x + i * w / 4, y + h - 0.6]], "rgba(127,182,201,.45)", 0.2);
        for (let i = 1; i < 5; i++) line([[x + 0.6, y + i * h / 5], [x + w - 0.6, y + i * h / 5]], "rgba(127,182,201,.35)", 0.2);
        rrFill(x + 0.7, y + 0.7, w - 1.4, h - 1.4, 0.9, "rgba(120,190,225,.55)");
        line([[x + 1.4, y + h - 2], [x + w - 2.4, y + 2.2]], "rgba(255,255,255,.65)", 0.7);
        line([[x + w / 2, y + 0.8], [x + w / 2, y + 2.4]], "#8fa6ae", 0.55);
        ell(x + w / 2, y + 2.8, 1.7, 0.65, state.owned.shower2 ? "#f2b134" : "#9fb4ba");
        const showering = state.sims.some(sm => sm.current && sm.current.actionId === "shower" && sm.current.phase === "doing");
        if (showering) {
          for (let i = 0; i < 7; i++) {
            const px = x + 1.1 + i * (w - 2.2) / 6;
            const off = (Date.now() / 55 + i * 1.9) % 5;
            line([[px, y + 3.8 + off], [px - 0.25, y + 5.4 + off]], "rgba(90,170,230,.9)", 0.3);
          }
        }
        rrStroke(x, y, w, h, 1.1, "#4e8aa8", 0.5);
        circle(x + w - 1.1, y + h / 2, 0.5, "#8fa6ae");
        break;
      }
      case "toilet": {
        rrFill(x + 0.5, y - 0.6, w - 1, 3.4, 0.8, "#eef4f6");
        rrStroke(x + 0.5, y - 0.6, w - 1, 3.4, 0.8, "#b9cdd4", 0.25);
        circle(x + w / 2, y + 0.7, 0.55, "#9fb4ba");
        ell(x + w / 2, y + 6.2, 3.05, 3.85, "#9fc3d2");
        ell(x + w / 2, y + 6.2, 2.9, 3.7, "#ffffff");
        ell(x + w / 2, y + 6.2, 2.15, 2.9, "#e8f2f5");
        ell(x + w / 2, y + 6.4, 1.45, 2, "#bfe0ee");
        rrFill(x + w - 0.4, y + 2.6, 1.5, 2.4, 0.5, "#ffffff");
        break;
      }
      case "sink": {
        rrFill(x, y + 1.6, w, h - 1.6, 0.7, "#b98a5c");
        rrFill(x + 0.7, y + 2.4, w / 2 - 1.1, h - 3.2, 0.4, "#c99a63");
        rrFill(x + w / 2 + 0.4, y + 2.4, w / 2 - 1.1, h - 3.2, 0.4, "#c99a63");
        rrFill(x - 0.3, y, w + 0.6, 2.2, 0.8, "#f4f8f9");
        ell(x + w / 2, y + 1.25, 2.7, 0.95, "#cfe6ef");
        line([[x + w / 2, y + 0.5], [x + w / 2, y - 1.1], [x + w / 2 + 1.2, y - 1.1]], "#8fa6ae", 0.5);
        /* zrcadlo nad umyvadlem */
        ell(x + w / 2, y - 3.6, 2.5, 2.9, "#a9c8d4");
        ell(x + w / 2, y - 3.6, 2.05, 2.45, "#dff2f7");
        line([[x + w / 2 - 1.2, y - 2.2], [x + w / 2 + 0.8, y - 5]], "rgba(255,255,255,.75)", 0.55);
        break;
      }
      case "litter":
        rrFill(x, y, w, h, 1.2, "#d9c7a7");
        ell(x + w / 2, y + h / 2, w / 2 - 0.9, h / 2 - 0.9, "#c3ab83");
        circle(x + w / 2 - 1.4, y + h / 2 - 0.6, 0.55, "#a98a5c");
        circle(x + w / 2 + 1.2, y + h / 2 + 0.7, 0.5, "#a98a5c");
        break;
      case "bowl":
        ell(x + 2.2, y + h / 2, 2.1, 1.55, "#e2543e"); ell(x + 2.2, y + h / 2 - 0.25, 1.45, 0.95, "#8a5a2e");
        circle(x + 1.7, y + h / 2 - 0.4, 0.42, "#b07a45"); circle(x + 2.7, y + h / 2 - 0.1, 0.4, "#96683a");
        ell(x + 6, y + h / 2, 2.1, 1.55, "#2f5d8a"); ell(x + 6, y + h / 2 - 0.25, 1.45, 0.95, "#aee2ff");
        break;
      case "petbed":
        ell(x + w / 2, y + h / 2, w / 2, h / 2, state.owned.petBed ? "#e56b9a" : "#c9b384");
        ell(x + w / 2, y + h / 2, w / 2 - 1.3, h / 2 - 1.1, state.owned.petBed ? "#f28bb4" : "#e0cfa8");
        ell(x + w / 2, y + h / 2, w / 3.4, h / 3.4, "rgba(255,255,255,.55)");
        break;
      case "scratcher":
        rrFill(x + 0.4, y + h - 1.6, w - 0.8, 1.6, 0.5, "#a98a5c");
        rrFill(x + 1.2, y, w - 2.4, h - 1.2, 0.9, "#d9bd8f");
        for (let i = 1; i < 6; i++) rect(x + 1.2, y + i * (h - 1.2) / 6, w - 2.4, 0.32, "#b89a6c");
        ell(x + w / 2, y + 0.4, 1.9, 1.1, "#f0dfbc");
        circle(x + w + 0.6, y + 2.6, 0.8, "#e56b9a");
        line([[x + w / 2, y + 0.8], [x + w + 0.6, y + 2]], "#8a6d4f", 0.25);
        break;
      case "door": {
        rrFill(x, y, w, h, 0.5, "#a9743f");
        rrStroke(x + 0.55, y + 0.9, w - 1.1, h * 0.38, 0.35, "rgba(122,82,48,.65)", 0.22);
        rrStroke(x + 0.55, y + h * 0.55, w - 1.1, h * 0.36, 0.35, "rgba(122,82,48,.65)", 0.22);
        circle(x + 0.85, y + h / 2, 0.5, "#f2d492");
        ell(x - 1.6, y + h + 0.9, 2.6, 0.8, "#c96f4a");
        break;
      }
      default:
        rrFill(x, y, w, h, 1, "#e5dcc8");
        rrStroke(x, y, w, h, 1, "rgba(140,110,70,.4)", 0.25);
    }
    if (["fridge", "wardrobe", "books", "bed", "counter", "stove", "pc", "sink"].includes(obj.kind)) {
      rect(x + 0.4, y + h - 0.55, w - 0.8, 0.55, "rgba(90,65,40,.28)");
      rect(x + w - 0.55, y + 0.6, 0.55, h - 1.1, "rgba(90,65,40,.20)");
    }
  }

  function drawHair(sim, x, headY, r, sc) {
    const hair = sim.stage === "senior" ? "#cfd4d8" : sim.hair;
    const style = sim.hairStyle || "Krátké";
    if (style === "Pleš") {
      ctx.beginPath(); ctx.arc(U(x), U(headY - r * 0.18), U(r * 1.02), Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = hair; ctx.lineWidth = Math.max(1.5, 0.5 * sc * view.s); ctx.stroke();
      return;
    }
    if (style === "Dlouhé rovné" || style === "Vlny" || style === "Dredy") {
      rrFill(x - r * 1.12, headY - r * 0.9, r * 0.62, r * 2.9, r * 0.3, hair);
      rrFill(x + r * 0.5, headY - r * 0.9, r * 0.62, r * 2.9, r * 0.3, shade(hair, -12));
      if (style === "Dredy") for (let i = -2; i <= 2; i++) line([[x + i * r * 0.42, headY - r * 0.7], [x + i * r * 0.5, headY + r * 1.9]], shade(hair, 22), 0.34 * sc);
    }
    if (style === "Cop") {
      line([[x + r * 0.75, headY - r * 0.5], [x + r * 1.35, headY + r * 1.7]], hair, 0.85 * sc);
      circle(x + r * 1.38, headY + r * 1.85, r * 0.3, "#e56b9a");
    }
    if (style === "Drdol") circle(x, headY - r * 1.25, r * 0.52, hair);
    if (style === "Mohawk") poly([[x - r * 0.34, headY - r * 0.75], [x, headY - r * 1.95], [x + r * 0.34, headY - r * 0.75]], hair);
    if (style === "Kudrnaté") {
      for (const [dx, dy, rr2] of [[-0.75, -0.55, 0.62], [0, -0.95, 0.72], [0.75, -0.55, 0.62], [-0.95, 0.05, 0.5], [0.95, 0.05, 0.5]])
        circle(x + dx * r, headY + dy * r, rr2 * r, hair);
      return;
    }
    /* čepička vlasů */
    ctx.beginPath(); ctx.arc(U(x), U(headY - r * 0.16), U(r * 1.04), Math.PI * 0.98, Math.PI * 2.02);
    ctx.closePath(); ctx.fillStyle = hair; ctx.fill();
    if (style === "Bob") {
      rrFill(x - r * 1.1, headY - r * 0.55, r * 0.62, r * 1.65, r * 0.3, hair);
      rrFill(x + r * 0.48, headY - r * 0.55, r * 0.62, r * 1.65, r * 0.3, shade(hair, -12));
    }
    line([[x - r * 0.55, headY - r * 0.88], [x + r * 0.35, headY - r * 1.02]], "rgba(255,255,255,.30)", 0.3 * sc);
  }

  function drawSim(sim, hour) {
    const stageScale = { baby: 0.62, toddler: 0.78, child: 0.95, teen: 1.12, youngAdult: 1.28, adult: 1.32, senior: 1.24 };
    const sc = stageScale[sim.stage] || 1.3;
    const outfitColor = (sim.outfits && sim.outfits[sim.outfit || "everyday"]) || sim.clothes;
    const sleeping = sim.current && (sim.current.actionId === "sleep" || sim.current.actionId === "nap") && sim.current.phase === "doing";
    let x = sim.x, y = sim.y;
    if (sim.stage === "baby") { x = 58.5; y = 30.5; }
    if (sleeping && sim.current.objectId === "bed") { x = 82; y = 25; }
    if (sleeping && sim.current.objectId === "sofa") { x = 20; y = 74; }
    if (sim.occult === "ghost") ctx.globalAlpha = 0.6;
    ell(x, y + 4.9 * sc, 3 * sc, 1 * sc, "rgba(74,52,28,.26)");
    if (sim.id === state.selectedId) {
      ctx.beginPath(); ctx.ellipse(U(x), U(y + 4.9 * sc), U(4.1 * sc), U(1.45 * sc), 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#2e7d4f"; ctx.lineWidth = Math.max(2, 0.55 * view.s); ctx.stroke();
      poly([[x - 1.1, Math.max(1.2, y - 14.6 * sc)], [x + 1.1, Math.max(1.2, y - 14.6 * sc)], [x, Math.max(2.6, y - 13.2 * sc)]], "#2e7d4f");
    }
    const walking = sim.path && sim.path.length > 0;
    const swing = walking ? Math.sin(sim.walkPhase * 2.4) : 0;
    const bob = walking ? Math.abs(Math.sin(sim.walkPhase * 2.4)) * 0.45 * sc : 0;
    const hunch = sim.stage === "senior" ? 0.7 : 0;
    if (sleeping) {
      rrFill(x - 5.6 * sc, y - 1.7 * sc, 11.2 * sc, 4 * sc, 1.9 * sc, outfitColor);
      rrFill(x - 5.6 * sc, y - 1.7 * sc, 11.2 * sc, 1.5 * sc, 0.8 * sc, shade(outfitColor, 24));
      circle(x - 6 * sc, y + 0.2 * sc, 2.35 * sc, sim.skin);
      drawHair(sim, x - 6 * sc, y + 0.2 * sc, 2.35 * sc, sc);
      circle(x - 6.7 * sc, y + 0.45 * sc, 0.28 * sc, "#333");
      label("💤", x + 2.2, y - 4.6, 3.6);
    } else if (sim.stage === "baby") {
      ell(x, y + 2.1, 3.1, 1.9, outfitColor);
      circle(x, y - 0.7, 2.5, sim.skin);
      ctx.beginPath(); ctx.arc(U(x), U(y - 1.3), U(2.5), Math.PI, Math.PI * 2);
      ctx.fillStyle = sim.hair; ctx.fill();
      circle(x - 0.85, y - 0.55, 0.3, "#333"); circle(x + 0.85, y - 0.55, 0.3, "#333");
      ell(x - 1.45, y + 0.25, 0.55, 0.38, "rgba(242,140,160,.75)");
      ell(x + 1.45, y + 0.25, 0.55, 0.38, "rgba(242,140,160,.75)");
      line([[x - 0.55, y + 0.35], [x + 0.55, y + 0.35]], "#b56545", 0.3);
    } else {
      const hipY = y + 1.7 * sc - bob;
      /* nohy + boty */
      const pants = sim.stage === "child" || sim.stage === "teen" ? "#5b7fa6" : "#3c4a5e";
      line([[x - 0.9 * sc, hipY], [x - 1.25 * sc + swing * 1.5 * sc, y + 4.7 * sc]], pants, 1.05 * sc);
      line([[x + 0.9 * sc, hipY], [x + 1.25 * sc - swing * 1.5 * sc, y + 4.7 * sc]], shade(pants, -14), 1.05 * sc);
      ell(x - 1.35 * sc + swing * 1.5 * sc, y + 4.95 * sc, 1.05 * sc, 0.5 * sc, "#f4f0e6");
      ell(x + 1.35 * sc - swing * 1.5 * sc, y + 4.95 * sc, 1.05 * sc, 0.5 * sc, "#e8e2d2");
      /* tělo: tričko/šaty, pásek, límec */
      const topY = y - 3.1 * sc - bob + hunch * 0.4;
      poly([[x - 2.5 * sc, topY + 0.8 * sc], [x + 2.5 * sc, topY + 0.8 * sc],
            [x + 2.15 * sc, hipY + 0.7 * sc], [x - 2.15 * sc, hipY + 0.7 * sc]], outfitColor);
      poly([[x + 0.7 * sc, topY + 0.8 * sc], [x + 2.5 * sc, topY + 0.8 * sc],
            [x + 2.15 * sc, hipY + 0.7 * sc], [x + 0.7 * sc, hipY + 0.7 * sc]], shade(outfitColor, -20));
      ell(x, topY + 0.85 * sc, 1.25 * sc, 0.62 * sc, shade(outfitColor, 34));
      rect(x - 2.25 * sc, hipY + 0.15 * sc, 4.5 * sc, 0.65 * sc, shade(outfitColor, -34));
      if (sim.pregnant) ell(x, y + 0.7 * sc - bob, 2.25 * sc, 2 * sc, shade(outfitColor, 12));
      /* ruce s dlaněmi */
      const shY = topY + 1.3 * sc;
      line([[x - 2.35 * sc, shY], [x - 3.5 * sc - swing * 1.1 * sc, y + 1.5 * sc - bob]], outfitColor, 1 * sc);
      line([[x + 2.35 * sc, shY], [x + 3.5 * sc + swing * 1.1 * sc, y + 1.5 * sc - bob]], shade(outfitColor, -16), 1 * sc);
      circle(x - 3.55 * sc - swing * 1.1 * sc, y + 1.75 * sc - bob, 0.62 * sc, sim.skin);
      circle(x + 3.55 * sc + swing * 1.1 * sc, y + 1.75 * sc - bob, 0.62 * sc, sim.skin);
      if (sim.stage === "senior") line([[x + 3.4 * sc, y + 1.6 * sc], [x + 4.1 * sc, y + 4.9 * sc]], "#8a6d4f", 0.42 * sc);
      if (sim.stage === "child" || sim.stage === "teen") {
        rrFill(x + 2.5 * sc, topY + 1.2 * sc, 2 * sc, 3.1 * sc, 0.8 * sc, "#e2543e");
        rrFill(x + 2.9 * sc, topY + 2 * sc, 1.2 * sc, 1.4 * sc, 0.5 * sc, "#f2b134");
      }
      /* krk + hlava + obličej */
      rect(x - 0.7 * sc, topY - 0.5 * sc, 1.4 * sc, 1.3 * sc, shade(sim.skin, -16));
      const headY = y - 5.6 * sc - bob + hunch;
      const headX = x + hunch * 0.55;
      circle(headX, headY, 2.55 * sc, sim.skin);
      ell(headX - 1.55 * sc, headY + 0.85 * sc, 0.72 * sc, 0.5 * sc, "rgba(242,140,160,.65)");
      ell(headX + 1.55 * sc, headY + 0.85 * sc, 0.72 * sc, 0.5 * sc, "rgba(242,140,160,.65)");
      circle(headX - 0.92 * sc, headY + 0.05 * sc, 0.34 * sc, "#2c2620");
      circle(headX + 0.92 * sc, headY + 0.05 * sc, 0.34 * sc, "#2c2620");
      circle(headX - 0.8 * sc, headY - 0.08 * sc, 0.12 * sc, "#ffffff");
      circle(headX + 1.04 * sc, headY - 0.08 * sc, 0.12 * sc, "#ffffff");
      const mood = C.moodOf(sim);
      if (mood >= 45) {
        ctx.beginPath(); ctx.arc(U(headX), U(headY + 0.75 * sc), U(0.95 * sc), Math.PI * 0.15, Math.PI * 0.85);
        ctx.strokeStyle = "#a85a44"; ctx.lineWidth = Math.max(1.2, 0.3 * sc * view.s); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(U(headX), U(headY + 1.75 * sc), U(0.85 * sc), Math.PI * 1.15, Math.PI * 1.85);
        ctx.strokeStyle = "#a85a44"; ctx.lineWidth = Math.max(1.2, 0.3 * sc * view.s); ctx.stroke();
      }
      drawHair(sim, headX, headY, 2.55 * sc, sc);
      if (sim.occult && sim.occult !== "human") label(faceOf(sim), x - 4.1 * sc, headY - 2.2 * sc, 3.1);
    }
    /* jméno s pozadím + tečka nálady */
    let nameY = Math.max(3.4, y - 11.3 * sc);
    const nw = sim.name.length * 1.55 + 2.6;
    for (let guard = 0; guard < 4; guard++) {
      const clash = drawnLabels.some(L => Math.abs(L.x - x) < (L.w + nw) / 2 + 0.8 && Math.abs(L.y - nameY) < 4.1);
      if (!clash) break;
      nameY = Math.max(3.2, nameY - 4.2);
    }
    drawnLabels.push({ x, y: nameY, w: nw });
    rrFill(x - nw / 2, nameY - 1.85, nw, 3.7, 1.85, "rgba(255,251,240,.92)");
    rrStroke(x - nw / 2, nameY - 1.85, nw, 3.7, 1.85, "rgba(140,110,70,.35)", 0.16);
    label(sim.name, x - 0.7, nameY + 0.08, 2.45, "#2c3a30");
    const mood = C.moodOf(sim);
    circle(x + nw / 2 - 1.35, nameY, 0.72, mood >= 62 ? "#57b368" : mood >= 40 ? "#f2b134" : "#e2543e");
    /* bublina akce */
    if (sim.bubble && state.totalMinutes < sim.bubbleUntil) {
      const bText = String(sim.bubble);
      const bSize = bText.length <= 2 ? 3.6 : 2.15;
      const bw = Math.max(6.2, bText.length * bSize * 0.62 + 2.2);
      const bx = Math.min(97 - bw / 2, x + 5.2 * sc + bw / 4), by = Math.max(4.2, Math.min(y - 8.4 * sc, nameY + 4.6));
      circle(bx - bw / 2 + 0.6, by + 3.1, 0.7, "rgba(255,255,255,.95)");
      circle(bx - bw / 2 + 1.7, by + 2.2, 1, "rgba(255,255,255,.95)");
      rrFill(bx - bw / 2, by - 2.7, bw, 5.4, 2.4, "rgba(255,255,255,.97)");
      rrStroke(bx - bw / 2, by - 2.7, bw, 5.4, 2.4, "rgba(140,110,70,.4)", 0.2);
      label(bText, bx, by + 0.05, bSize, "#2c3a30");
    }
    ctx.globalAlpha = 1;
  }

  function drawPet(pet) {
    const x = pet.x, y = pet.y;
    const walking = pet.path && pet.path.length > 0;
    const bob = walking ? Math.abs(Math.sin(pet.walkPhase * 2.6)) * 0.55 : 0;
    const wag = Math.sin(Date.now() / 160 + pet.walkPhase) * 0.8;
    if (pet.type === "fish") {
      ell(x, y, 4.6, 3.4, "rgba(170,220,240,.75)");
      rrStroke(x - 4.6, y - 3.4, 9.2, 6.8, 2.4, "#7fb6c9", 0.3);
      ell(x - 0.8, y + 0.4, 2.1, 1.25, "#f28c3c");
      poly([[x + 1.1, y + 0.4], [x + 3, y - 0.9], [x + 3, y + 1.7]], "#e5762a");
      circle(x - 1.9, y + 0.1, 0.32, "#22262c");
      circle(x + 2.6, y - 1.8, 0.45, "rgba(255,255,255,.8)");
      circle(x + 3.4, y - 2.6, 0.32, "rgba(255,255,255,.8)");
    } else if (pet.type === "bird") {
      line([[x - 3.4, y + 1.6], [x + 3.4, y + 1.6]], "#8a6d4f", 0.6);
      ell(x, y - 0.8 - bob, 2.5, 3, pet.color);
      ell(x + 0.4, y - 0.2 - bob, 1.5, 2, shade(pet.color, 42));
      circle(x + 0.7, y - 3.6 - bob, 1.65, shade(pet.color, 18));
      poly([[x + 2.1, y - 3.7 - bob], [x + 3.7, y - 3.2 - bob], [x + 2.1, y - 2.8 - bob]], "#f2b134");
      circle(x + 1.1, y - 3.9 - bob, 0.32, "#22262c");
      poly([[x - 1.8, y + 0.8 - bob], [x - 4.2, y + 3.2], [x - 0.8, y + 2.2 - bob]], shade(pet.color, -24));
    } else if (pet.type === "rabbit" || pet.type === "hamster") {
      const sc = pet.type === "rabbit" ? 1.15 : 0.8;
      ell(x, y + 2.3 * sc, 3.2 * sc, 0.9 * sc, "rgba(74,52,28,.22)");
      ell(x, y - bob, 3.1 * sc, 2.3 * sc, pet.color);
      circle(x + 2.9 * sc, y - 1.1 * sc - bob, 1.85 * sc, shade(pet.color, 14));
      if (pet.type === "rabbit") {
        ell(x + 2.3 * sc, y - 4.4 * sc - bob, 0.72 * sc, 2.2 * sc, pet.color);
        ell(x + 3.7 * sc, y - 4.4 * sc - bob, 0.72 * sc, 2.2 * sc, shade(pet.color, -10));
        ell(x + 2.3 * sc, y - 4.4 * sc - bob, 0.34 * sc, 1.5 * sc, "#f2a7c3");
        ell(x + 3.7 * sc, y - 4.4 * sc - bob, 0.34 * sc, 1.5 * sc, "#f2a7c3");
      } else {
        circle(x + 1.9 * sc, y - 2.7 * sc - bob, 0.85 * sc, shade(pet.color, -14));
        circle(x + 3.9 * sc, y - 2.7 * sc - bob, 0.85 * sc, shade(pet.color, -14));
      }
      circle(x + 3.6 * sc, y - 1.5 * sc - bob, 0.34 * sc, "#22262c");
      ell(x + 4.55 * sc, y - 0.7 * sc - bob, 0.5 * sc, 0.38 * sc, "#e56b9a");
      circle(x - 3.2 * sc, y - 0.4 * sc - bob, 1.05 * sc, "#ffffff");
    } else {
      /* pes, kočka, kůň */
      const sc = pet.type === "horse" ? 1.75 : pet.type === "cat" ? 0.95 : 1.15;
      const d = pet.dir || 1;
      ell(x, y + 2.9 * sc, 3.6 * sc, 1 * sc, "rgba(74,52,28,.24)");
      /* ocas */
      ctx.strokeStyle = shade(pet.color, -16); ctx.lineWidth = Math.max(2, 0.85 * sc * view.s); ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(U(x - 3.3 * sc * d), U(y - 0.7 * sc - bob));
      ctx.quadraticCurveTo(U(x - 5.2 * sc * d), U(y - 2.4 * sc - bob + wag * 0.4), U(x - 5.4 * sc * d), U(y - 4.1 * sc - bob + wag));
      ctx.stroke();
      /* nohy */
      for (const lx of [-2.3, -1.2, 1.4, 2.5]) {
        const step = walking ? Math.sin(pet.walkPhase * 2.6 + lx * 2) * 0.7 * sc : 0;
        line([[x + lx * sc, y + 1.2 * sc - bob], [x + lx * sc + step, y + 3 * sc]], shade(pet.color, -22), 0.85 * sc);
        ell(x + lx * sc + step, y + 3.1 * sc, 0.75 * sc, 0.42 * sc, shade(pet.color, -34));
      }
      /* tělo + skvrny */
      ell(x, y - 0.5 * sc - bob, 3.7 * sc, 2.25 * sc, pet.color);
      ell(x - 1.2 * sc, y - 1.1 * sc - bob, 1.5 * sc, 0.95 * sc, shade(pet.color, 30));
      ell(x + 1.5 * sc, y + 0.2 * sc - bob, 1.25 * sc, 0.85 * sc, shade(pet.color, -18));
      if (pet.type === "horse") {
        poly([[x + 2.6 * sc * d, y - 1.4 * sc - bob], [x + 4.6 * sc * d, y - 4.6 * sc - bob],
              [x + 6 * sc * d, y - 4.2 * sc - bob], [x + 4 * sc * d, y - 0.6 * sc - bob]], pet.color);
        line([[x + 3.4 * sc * d, y - 4.4 * sc - bob], [x + 2.2 * sc * d, y - 1 * sc - bob]], "#4a3525", 1.1 * sc);
        ell(x + 5.9 * sc * d, y - 4.3 * sc - bob, 1.7 * sc, 1.15 * sc, shade(pet.color, 14));
        circle(x + 5.1 * sc * d, y - 4.9 * sc - bob, 0.34 * sc, "#22262c");
        poly([[x + 4.3 * sc * d, y - 5.6 * sc - bob], [x + 4.9 * sc * d, y - 7 * sc - bob], [x + 5.5 * sc * d, y - 5.5 * sc - bob]], shade(pet.color, -14));
        rrFill(x - 1.9 * sc, y - 2.9 * sc - bob, 3.8 * sc, 1.7 * sc, 0.7 * sc, "#c96f4a");
      } else {
        circle(x + 3.9 * sc * d, y - 1.9 * sc - bob, 2.05 * sc, shade(pet.color, 10));
        if (pet.type === "cat") {
          for (const e of [-1.15, 1.15]) {
            poly([[x + (3.9 * d + e - 0.7) * sc, y - 3.4 * sc - bob],
                  [x + (3.9 * d + e) * sc, y - 5.3 * sc - bob],
                  [x + (3.9 * d + e + 0.7) * sc, y - 3.4 * sc - bob]], pet.color);
            poly([[x + (3.9 * d + e - 0.34) * sc, y - 3.6 * sc - bob],
                  [x + (3.9 * d + e) * sc, y - 4.7 * sc - bob],
                  [x + (3.9 * d + e + 0.34) * sc, y - 3.6 * sc - bob]], "#f2a7c3");
          }
          for (const sgn of [-1, 1]) {
            line([[x + (4.9 * d) * sc, y - 1.5 * sc - bob], [x + (6.6 * d) * sc, y - (1.9 + sgn * 0.45) * sc - bob]], "rgba(90,80,70,.65)", 0.18);
          }
        } else {
          ell(x + 2.9 * sc * d, y - 2.9 * sc - bob, 0.95 * sc, 1.7 * sc, shade(pet.color, -34));
          ell(x + 5.6 * sc * d, y - 1.3 * sc - bob, 1.25 * sc, 0.9 * sc, shade(pet.color, 26));
          circle(x + 6.6 * sc * d, y - 1.5 * sc - bob, 0.5 * sc, "#33302c");
          ell(x + 5.9 * sc * d, y - 0.35 * sc - bob, 0.62 * sc, 0.85 * sc, "#f28bb4");
        }
        circle(x + 4.55 * sc * d, y - 2.25 * sc - bob, 0.36 * sc, "#22262c");
        circle(x + 4.68 * sc * d, y - 2.38 * sc - bob, 0.13 * sc, "#ffffff");
        if (pet.type === "cat") ell(x + 5.75 * sc * d, y - 1.55 * sc - bob, 0.42 * sc, 0.32 * sc, "#e56b9a");
        /* obojek */
        ctx.beginPath(); ctx.arc(U(x + 3.4 * sc * d), U(y - 1.2 * sc - bob), U(1.75 * sc), Math.PI * 0.25, Math.PI * 0.95);
        ctx.strokeStyle = "#e2543e"; ctx.lineWidth = Math.max(1.6, 0.5 * sc * view.s); ctx.stroke();
        circle(x + 3.4 * sc * d, y + 0.75 * sc - bob, 0.45 * sc, "#f2d492");
      }
    }
    const nw = pet.name.length * 1.45 + 2.4;
    rrFill(x - nw / 2, y - 8.6, nw, 3.4, 1.7, "rgba(255,251,240,.9)");
    label(pet.name, x, y - 6.85, 2.3, "#2c3a30");
    if (pet.bubble && state.totalMinutes < pet.bubbleUntil) label(pet.bubble, x + 4.6, y - 8.4, 3.2);
  }

  /* Podlaha místnosti: prkna / dlažba / koberec v chodbě. */
  function drawFloor(room, floorOpt) {
    const w = room.x2 - room.x1, h = room.y2 - room.y1;
    const tile = room.id === "bathroom" || room.id === "kitchen";
    const base = tile ? room.floor : (floorOpt ? floorOpt.color : room.floor);
    rect(room.x1, room.y1, w, h, base);
    if (tile) {
      const tileCol = room.id === "bathroom" ? "rgba(70,130,165,.55)" : "rgba(180,140,90,.32)";
      ctx.strokeStyle = tileCol; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = room.x1 + 6; gx < room.x2; gx += 6) { ctx.moveTo(U(gx), U(room.y1)); ctx.lineTo(U(gx), U(room.y2)); }
      for (let gy = room.y1 + 6; gy < room.y2; gy += 6) { ctx.moveTo(U(room.x1), U(gy)); ctx.lineTo(U(room.x2), U(gy)); }
      ctx.stroke();
      for (let gx = room.x1 + 3; gx < room.x2; gx += 12)
        for (let gy = room.y1 + 3; gy < room.y2; gy += 12)
          circle(gx, gy, 0.4, room.id === "bathroom" ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.4)");
    } else {
      /* dřevěná prkna */
      for (let gy = room.y1 + 4.5; gy < room.y2; gy += 4.5) {
        line([[room.x1, gy], [room.x2, gy]], "rgba(150,105,60,.28)", 0.22);
        const off = ((gy * 7) % 17);
        for (let gx = room.x1 + off; gx < room.x2; gx += 17)
          line([[gx, gy - 4.5], [gx, gy]], "rgba(150,105,60,.22)", 0.2);
      }
      for (let i = 0; i < 5; i++) {
        const gy = room.y1 + 3 + i * (h - 6) / 5;
        line([[room.x1 + 2, gy], [room.x2 - 2, gy]], "rgba(255,240,210,.20)", 0.5);
      }
    }
    if (room.id === "hallway") {
      rrFill(10, 37.1, 78, 5.8, 2.2, "#cf8460");
      rrFill(12, 37.9, 74, 4.2, 1.8, "#e2a075");
      for (let gx = 15; gx < 88; gx += 9) {
        poly([[gx, 38.2], [gx + 2.2, 40], [gx, 41.8], [gx - 2.2, 40]], "rgba(255,240,210,.55)");
      }
    }
    if (room.id === "bedroom") {
      ell(74, 25.5, 13, 5.4, "rgba(190,160,220,.30)");
      ell(74, 25.5, 10.5, 4.3, "rgba(220,200,240,.38)");
    }
    if (room.id === "bathroom") {
      rrFill(74, 62, 15, 6, 2, "rgba(255,255,255,.55)");
      for (let i = 0; i < 4; i++) rect(75.5 + i * 3.6, 62.8, 1.8, 4.4, "rgba(127,182,201,.5)");
    }
  }
  /* Zadní stěna s výškou, lištou a dekoracemi. */
  function drawBackWall(room, wallOpt, hour, weather, season) {
    const wallH = room.id === "hallway" ? 3.2 : 8.6;
    const base = wallOpt ? wallOpt.color : "#f3e3c8";
    const roomTint = { kitchen: "#f7e3bd", bedroom: "#e9ddf5", living: "#f9ecd2", bathroom: "#d9edf5", hallway: "#f1e4c8" }[room.id];
    rect(room.x1, room.y1, room.x2 - room.x1, wallH, wallOpt ? base : roomTint);
    /* tapeta: jemné svislé pruhy */
    for (let gx = room.x1 + 4; gx < room.x2; gx += 4)
      rect(gx, room.y1, 1.6, wallH, "rgba(255,255,255,.20)");
    /* horní římsa a spodní lišta */
    rect(room.x1, room.y1, room.x2 - room.x1, 0.85, "rgba(255,252,244,.95)");
    rect(room.x1, room.y1 + wallH - 0.85, room.x2 - room.x1, 0.85, "#fffaf0");
    rect(room.x1, room.y1 + wallH, room.x2 - room.x1, 0.55, "rgba(120,90,55,.28)");
    if (room.id === "kitchen") {
      drawWindow(33, 1.4, 12, 6.2, hour, weather, season);
      /* police s kořenkami a hrníčky */
      rect(3.5, 2.15, 19, 0.65, "#a9743f");
      const jarCols = ["#e2543e", "#f2b134", "#57b368", "#7fb6c9", "#e56b9a", "#f28c3c"];
      jarCols.forEach((c, i) => {
        rrFill(4.4 + i * 3.05, 0.45, 2.1, 1.7, 0.35, c);
        rect(4.4 + i * 3.05, 0.45, 2.1, 0.45, "rgba(255,255,255,.55)");
      });
      /* hodiny */
      circle(46.2, 4.8, 1.8, "#fffdf5");
      ctx.beginPath(); ctx.arc(U(46.2), U(4.8), U(1.8), 0, Math.PI * 2);
      ctx.strokeStyle = "#8a6d4f"; ctx.lineWidth = Math.max(1.4, 0.35 * view.s); ctx.stroke();
      line([[46.2, 4.8], [46.2, 3.7]], "#3c4652", 0.32);
      line([[46.2, 4.8], [47.1, 5.3]], "#3c4652", 0.32);
    } else if (room.id === "bedroom") {
      drawWindow(60.5, 1.5, 12.5, 6.9, hour, weather, season);
      drawPicture(91.5, 1.8, 6.4, 5.4, "hill");
      /* světelný řetěz */
      ctx.strokeStyle = "rgba(140,110,70,.55)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(U(52), U(1.6));
      ctx.quadraticCurveTo(U(75), U(4.6), U(98), U(1.6)); ctx.stroke();
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const px = 52 + 46 * t, py = 1.6 + 2 * t * (1 - t) * 3;
        circle(px, py + 0.55, 0.5, i % 2 ? "#ffd94d" : "#f2a7c3");
      }
    } else if (room.id === "living") {
      drawWindow(53, 47.2, 11.5, 6.9, hour, weather, season);
      drawPicture(17.5, 47.6, 6.8, 5.6, "leaf");
      drawPicture(18.5, 47.8, 4.6, 4.4, "hill");
      /* police s rostlinou */
      rect(30, 52.6, 9, 0.6, "#a9743f");
      circle(32.2, 51.4, 1.25, "#57a773");
      rrFill(31.5, 52, 1.5, 1.1, 0.3, "#b56545");
      rrFill(35.4, 50.9, 2.4, 1.7, 0.3, "#e56b9a");
    } else if (room.id === "bathroom") {
      drawWindow(84, 47.2, 8.5, 6.2, hour, weather, season);
      /* ručník */
      line([[68.5, 49.6], [74.5, 49.6]], "#8fa6ae", 0.45);
      rrFill(69.4, 49.8, 4.2, 4.6, 0.7, "#57b6a8");
      rect(69.4, 53.2, 4.2, 0.8, "#3e968a");
      /* polička s lahvičkami */
      rect(92.5, 52.4, 6, 0.55, "#a9743f");
      ["#e56b9a", "#7fd4ff", "#f2b134"].forEach((c, i) => rrFill(93 + i * 1.9, 50.9, 1.3, 1.5, 0.3, c));
    } else if (room.id === "hallway") {
      drawPicture(12, 34.35, 5.4, 2.7, "leaf");
      drawPicture(56, 34.35, 5.4, 2.7, "hill");
      /* věšák s kabáty */
      line([[84, 35], [93, 35]], "#8a6d4f", 0.45);
      poly([[85.2, 35.2], [87.4, 35.2], [88, 38.6], [84.6, 38.6]], "#5b84a8");
      poly([[88.6, 35.2], [90.8, 35.2], [91.4, 38.2], [88, 38.2]], "#c96f4a");
    }
  }

  function drawPlaced(placed) {
    const item = C.catalogItem(placed.itemId);
    if (!item) return;
    const w = placed.rot === 90 || placed.rot === 270 ? item.h : item.w;
    const h = placed.rot === 90 || placed.rot === 270 ? item.w : item.h;
    const x = placed.x, y = placed.y;
    shadow(x - 0.3, y + h + 0.6, w + 0.6, 0.18);
    /* tělo věci s čelní stěnou (hloubka) */
    rrFill(x, y + h * 0.62, w, h * 0.38, 0.9, shade(item.color, -30));
    rrFill(x, y, w, h * 0.72, 1, item.color);
    rrFill(x + 0.6, y + 0.55, w - 1.2, h * 0.72 - 1.1, 0.8, shade(item.color, 20));
    line([[x + 1, y + h * 0.36], [x + w - 1, y + h * 0.36]], "rgba(255,255,255,.35)", 0.3);
    /* nožky */
    rect(x + 0.8, y + h - 0.4, 0.9, 0.9, "rgba(90,65,40,.8)");
    rect(x + w - 1.7, y + h - 0.4, 0.9, 0.9, "rgba(90,65,40,.8)");
    /* ikona v bílém medailonu */
    circle(x + w / 2, y + h * 0.38, Math.min(w, h) * 0.3, "rgba(255,253,245,.92)");
    label(item.icon, x + w / 2, y + h * 0.4, Math.min(3.6, Math.min(w, h) * 0.42));
  }


  /* ---------- Malovaná scéna v3 ---------- */
  function drawSpriteImg(key, cx, feetY, height, flip, tilt) {
    const img = ART[key];
    if (!artReady(key)) return false;
    const w = height * img.naturalWidth / img.naturalHeight;
    ctx.save();
    ctx.translate(U(cx), U(feetY));
    if (tilt) ctx.rotate(tilt);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, U(-w / 2), U(-height), U(w), U(height));
    ctx.restore();
    return true;
  }
  function namePill(x, y, name, mood, outfit) {
    const nw = Math.max(9, name.length * 1.62 + 3.4);
    let nameY = Math.max(3.4, y);
    for (let guard = 0; guard < 4; guard++) {
      const clash = drawnLabels.some(L => Math.abs(L.x - x) < (L.w + nw) / 2 + 0.8 && Math.abs(L.y - nameY) < 4.1);
      if (!clash) break;
      nameY = Math.max(3.2, nameY - 4.2);
    }
    drawnLabels.push({ x, y: nameY, w: nw });
    rrFill(x - nw / 2, nameY - 1.9, nw, 3.8, 1.9, "rgba(255,251,240,.94)");
    rrStroke(x - nw / 2, nameY - 1.9, nw, 3.8, 1.9, outfit || "rgba(140,110,70,.4)", 0.34);
    label(name, x - 0.8, nameY + 0.08, 2.5, "#2c3a30");
    if (mood != null) circle(x + nw / 2 - 1.45, nameY, 0.75, mood >= 62 ? "#57b368" : mood >= 40 ? "#f2b134" : "#e2543e");
    return nameY;
  }
  function bubblePainted(x, y, text) {
    if (!text) return;
    const bText = String(text);
    const bSize = bText.length <= 2 ? 3.8 : 2.2;
    const bw = Math.max(6.4, bText.length * bSize * 0.62 + 2.4);
    const bx = Math.max(bw / 2 + 1, Math.min(99 - bw / 2, x));
    const by = Math.max(4.4, y);
    circle(bx - bw / 2 + 0.8, by + 3.2, 0.7, "rgba(255,255,255,.96)");
    circle(bx - bw / 2 + 2, by + 2.3, 1.05, "rgba(255,255,255,.96)");
    rrFill(bx - bw / 2, by - 2.8, bw, 5.6, 2.6, "rgba(255,255,255,.98)");
    rrStroke(bx - bw / 2, by - 2.8, bw, 5.6, 2.6, "rgba(140,110,70,.4)", 0.2);
    label(bText, bx, by + 0.05, bSize, "#2c3a30");
  }
  function drawSimPainted(sim) {
    const key = spriteKeyForSim(sim);
    if (!artReady(key)) { drawSim(sim, clock().hour); return; }
    const heights = { baby: 8.5, toddler: 10.5, child: 13.5, teen: 16.5, youngAdult: 18.5, adult: 19, senior: 17.5 };
    const height = heights[sim.stage] || 18.5;
    const sleeping = sim.current && (sim.current.actionId === "sleep" || sim.current.actionId === "nap") && sim.current.phase === "doing";
    let x = sim.x, feetY = sim.y + 5.4;
    if (sim.stage === "baby") { x = 58.5; feetY = 34.5; }
    if (sleeping && sim.current.objectId === "bed") { x = 82; feetY = 31; }
    if (sleeping && sim.current.objectId === "sofa") { x = 20; feetY = 80; }
    const walking = sim.path && sim.path.length > 0;
    const bob = walking ? Math.abs(Math.sin(sim.walkPhase * 2.4)) * 0.85 : Math.sin(Date.now() / 900 + x) * 0.14;
    const tilt = walking ? Math.sin(sim.walkPhase * 2.4) * 0.045 : 0;
    if (sim.occult === "ghost") ctx.globalAlpha = 0.62;
    ell(x, feetY + 0.35, height * 0.24, height * 0.055, "rgba(74,52,28,.30)");
    if (sim.id === state.selectedId) {
      ctx.beginPath(); ctx.ellipse(U(x), U(feetY + 0.35), U(height * 0.3), U(height * 0.075), 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#2e7d4f"; ctx.lineWidth = Math.max(2, 0.55 * view.s); ctx.stroke();
    }
    if (sleeping) {
      ctx.save();
      ctx.translate(U(x), U(feetY - 1.6));
      ctx.rotate(-Math.PI / 2 + 0.12);
      const img = ART[key], w = height * 0.92 * img.naturalWidth / img.naturalHeight;
      ctx.drawImage(img, U(-w / 2), U(-height * 0.92), U(w), U(height * 0.92));
      ctx.restore();
      label("💤", x + 6.5, feetY - 7.5, 4);
    } else {
      drawSpriteImg(key, x, feetY - bob, height, (sim.dir || 1) < 0, tilt);
      if (sim.pregnant) label("🤰", x + height * 0.22, feetY - height * 0.42, 3.6);
    }
    const outfit = (sim.outfits && sim.outfits[sim.outfit || "everyday"]) || sim.clothes;
    const nameY = namePill(x, feetY - height - 2.6 - bob, sim.name, C.moodOf(sim), outfit);
    if (sim.occult && sim.occult !== "human") label(faceOf(sim), x - height * 0.3, feetY - height - 1, 3.4);
    if (sim.bubble && state.totalMinutes < sim.bubbleUntil)
      bubblePainted(x + height * 0.34, Math.min(feetY - height + 3.4, nameY + 5.2), sim.bubble);
    ctx.globalAlpha = 1;
  }
  function drawPetPainted(pet) {
    const key = spriteKeyForPet(pet);
    if (!key || !artReady(key)) { drawPet(pet); return; }
    const heights = { dog: 9.5, cat: 8, horse: 15, rabbit: 7, hamster: 5.5, bird: 8 };
    const height = heights[pet.type] || 8;
    const walking = pet.path && pet.path.length > 0;
    const bob = walking ? Math.abs(Math.sin(pet.walkPhase * 2.6)) * 0.6 : 0;
    const feetY = pet.y + 3.6;
    ell(pet.x, feetY + 0.3, height * 0.34, height * 0.07, "rgba(74,52,28,.28)");
    /* sprity mazlíčků míří doprava, při chůzi doleva se zrcadlí */
    drawSpriteImg(key, pet.x, feetY - bob, height, (pet.dir || 1) < 0, walking ? Math.sin(pet.walkPhase * 2.6) * 0.03 : 0);
    namePill(pet.x, feetY - height - 2.2 - bob, pet.name, null, pet.color);
    if (pet.bubble && state.totalMinutes < pet.bubbleUntil)
      bubblePainted(pet.x + height * 0.4, feetY - height + 2.6, pet.bubble);
  }
  function drawPlacedPainted(placed) {
    const item = C.catalogItem(placed.itemId);
    if (!item) return;
    const w = placed.rot === 90 || placed.rot === 270 ? item.h : item.w;
    const h = placed.rot === 90 || placed.rot === 270 ? item.w : item.h;
    const cx = placed.x + w / 2, cy = placed.y + h / 2;
    shadow(placed.x - 0.3, placed.y + h + 0.6, w + 0.6, 0.2);
    rrFill(placed.x, placed.y + h * 0.55, w, h * 0.45, 1, shade(item.color, -32));
    rrFill(placed.x, placed.y, w, h * 0.68, 1.1, item.color);
    rrFill(placed.x + 0.6, placed.y + 0.55, w - 1.2, h * 0.68 - 1.1, 0.9, shade(item.color, 24));
    circle(cx, placed.y + h * 0.36, Math.min(w, h) * 0.32, "rgba(255,253,245,.95)");
    label(item.icon, cx, placed.y + h * 0.38, Math.min(3.8, Math.min(w, h) * 0.45));
  }
  function drawHousePainted() {
    const c = clock();
    const weather = C.weatherOf(c.day);
    const season = C.seasonOf(c.day);
    ctx.drawImage(ART.house, 0, 0, U(100), U(92));
    drawnLabels = [];
    /* věci, které na malovaném pozadí nejsou: postýlka, kávovar, konzole, stojan,
       obraz, kočičí WC, misky, pelíšek, škrabadlo + katalogové věci */
    const extraKinds = ["crib", "coffee", "console", "easel", "painting", "litter", "bowl", "petbed", "scratcher"];
    const entities = [];
    for (const obj of visibleObjects()) {
      if (extraKinds.includes(obj.kind))
        entities.push({ base: obj.y + obj.h + 2, draw: () => drawObject(obj, c.hour) });
    }
    for (const placed of state.placed) {
      const item = C.catalogItem(placed.itemId);
      const ph = item ? (placed.rot === 90 || placed.rot === 270 ? item.w : item.h) : 6;
      entities.push({ base: placed.y + ph, draw: () => drawPlacedPainted(placed) });
    }
    if (state.house.pool !== "zadny") {
      const poolOpt = D.POOLS.find(o => o.id === state.house.pool);
      entities.push({ base: 91, draw: () => {
        ell(16, 88.5, 13, 3.1, "rgba(90,190,235,.9)");
        ell(16, 88.2, 11.4, 2.5, poolOpt ? poolOpt.color : "#57b6e8");
        label(poolOpt ? poolOpt.icon + " " + poolOpt.label : "🏊 Bazén", 16, 88.3, 2.2, "#ffffff");
      } });
    }
    if (state.gardenPlots.length) {
      entities.push({ base: 91, draw: () => {
        rrFill(76, 85.4, 20, 5.4, 1.6, "rgba(122,82,48,.92)");
        for (let i = 0; i < Math.min(6, state.gardenPlots.length); i++) {
          circle(79 + i * 3, 87.4, 1.25, "#57a773");
          circle(79 + i * 3, 86.6, 0.75, "#8fd08a");
        }
        label("🌱 " + state.gardenPlots.length, 86, 89.9, 2.1, "#ffffff");
      } });
    }
    for (const sim of state.sims) if (!sim.hidden)
      entities.push({ base: sim.stage === "baby" ? 34.5 : sim.y + 5.4, draw: () => drawSimPainted(sim) });
    for (const pet of state.pets) entities.push({ base: pet.y + 3.6, draw: () => drawPetPainted(pet) });
    if (state.neighbor) {
      const n = state.neighbor;
      entities.push({ base: n.y + 5.4, draw: () => drawSimPainted(Object.assign(
        { id: "neighbor", stage: "adult", needs: C.defaultNeeds(), current: null, path: n.path, pregnant: null, hairStyle: "Krátké" }, n)) });
    }
    entities.sort((a, b) => a.base - b.base).forEach(e => e.draw());
    /* zvýraznění klepnutého nábytku na malovaném pozadí */
    if (highlightedObjectId && Date.now() < highlightUntil) {
      const obj = objectById(highlightedObjectId);
      if (obj) {
        const pulse = 0.6 + Math.sin(Date.now() / 140) * 0.25;
        rrStroke(obj.x - 0.8, obj.y - 0.8, obj.w + 1.6, obj.h + 1.6, 2, "rgba(46,125,79," + pulse.toFixed(2) + ")", 0.6);
        rrStroke(obj.x - 1.6, obj.y - 1.6, obj.w + 3.2, obj.h + 3.2, 2.6, "rgba(242,177,52,.8)", 0.34);
      }
    }
    /* roční období + počasí */
    if (season.id === "zima") rect(0, 0, 100, 92, "rgba(220,238,250,.16)");
    if (season.id === "podzim") rect(0, 0, 100, 92, "rgba(232,150,60,.10)");
    if (weather.id === "dest" || weather.id === "bourka" || weather.id === "snih") {
      const snow = weather.id === "snih";
      ctx.strokeStyle = snow ? "rgba(255,255,255,.9)" : "rgba(110,165,220,.38)";
      ctx.lineWidth = Math.max(1, 0.16 * view.s);
      ctx.beginPath();
      const t = Date.now() / (snow ? 46 : 13);
      for (let i = 0; i < 42; i++) {
        const px = (i * 13.7 + t * (snow ? 0.4 : 1.6)) % 100;
        const py = 80 + (i * 29.3 + t * (snow ? 2.2 : 7)) % 12;
        ctx.moveTo(U(px), U(py));
        ctx.lineTo(U(px - (snow ? 0.12 : 0.55)), U(py + (snow ? 0.5 : 1.9)));
      }
      ctx.stroke();
    }
    /* den / noc + teplé světlo lamp na malovaných pozicích */
    const h = c.hour + c.minute / 60;
    let darkness = 0;
    if (h < 5.5 || h >= 21) darkness = 0.38;
    else if (h < 7.5) darkness = 0.38 - (h - 5.5) / 2 * 0.38;
    else if (h >= 18.5) darkness = (h - 18.5) / 2.5 * 0.38;
    if (darkness > 0.01) {
      rect(0, 0, 100, 92, "rgba(24,32,64," + darkness.toFixed(3) + ")");
      for (const [lx, ly] of [[36, 7], [94, 20], [35, 50], [93, 60], [72, 14], [14, 58]]) {
        const grad = ctx.createRadialGradient(U(lx), U(ly), 0, U(lx), U(ly), U(15));
        grad.addColorStop(0, "rgba(255,214,140,.5)");
        grad.addColorStop(1, "rgba(255,214,140,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(U(lx), U(ly), U(15), 0, Math.PI * 2); ctx.fill();
      }
    }
    if (weather.id === "bourka") label("⛈️", 50, 39.5, 4.2);
  }
  function drawHouse() {
    if (artReady("house")) drawHousePainted();
    else drawHouseVector();
  }

  function drawHouseVector() {
    const c = clock();
    const weather = C.weatherOf(c.day);
    const season = C.seasonOf(c.day);
    /* okolí domu: trávník, stromy, chodník */
    const grass = season.id === "zima" ? "#e8f1f4" : season.id === "podzim" ? "#cdb37a" : "#8fc47c";
    rect(0, 0, 100, 92, grass);
    const gardenOpt = D.GARDENS.find(o => o.id === state.house.garden);
    if (gardenOpt && season.id !== "zima") rect(0, 0, 100, 92, gardenOpt.color);
    for (let i = 0; i < 26; i++) {
      const gx = (i * 37.7) % 100, gy = (i * 23.3) % 92;
      circle(gx, gy, 0.55, season.id === "zima" ? "rgba(255,255,255,.8)" : "rgba(70,140,80,.35)");
    }
    const floorOpt = D.FLOORS.find(o => o.id === state.house.floor);
    const wallOpt = D.WALLS.find(o => o.id === state.house.wall);
    /* podlahy, pak zadní stěny */
    for (const room of ROOMS) drawFloor(room, floorOpt);
    for (const room of ROOMS) drawBackWall(room, wallOpt, c.hour, weather, season);
    /* zahrada před domem (svět je 100×92, dům končí na y=80) */
    rect(0, 80, 100, 12, season.id === "zima" ? "#eef4f6" : season.id === "podzim" ? "#c9a86a" : "#7fb069");
    for (let gx = 2; gx < 100; gx += 6) {
      line([[gx, 91.4], [gx + 1.2, 89.6]], season.id === "zima" ? "rgba(180,205,220,.8)" : "rgba(62,120,70,.55)", 0.32);
      if (season.id !== "zima" && gx % 18 === 2) circle(gx + 2.4, 88.6, 0.62, ["#e56b9a", "#f2b134", "#ffffff"][(gx / 6 | 0) % 3]);
    }
    poly([[88, 92], [92.5, 80], [97, 80], [99, 92]], "#d9c7a7");
    poly([[89.4, 92], [93.2, 80], [95.6, 80], [97.4, 92]], "#e8dcc4");
    for (const [tx, ts] of [[7, 0.95], [30, 0.75], [58, 0.85], [80, 0.7]]) {
      rect(tx - 0.55 * ts, 85.2, 1.1 * ts, 5.4 * ts, "#7a5230");
      circle(tx, 83.4, 3.4 * ts, season.id === "zima" ? "#dfe9ee" : season.id === "podzim" ? "#e08a3c" : season.id === "jaro" ? "#f2a7c3" : "#4e9e57");
      circle(tx - 2.3 * ts, 85, 2.2 * ts, season.id === "zima" ? "#eef4f6" : "#57a773");
      circle(tx + 2.3 * ts, 85, 2.2 * ts, season.id === "zima" ? "#eef4f6" : "#3e8e4f");
    }
    for (let fx = 1; fx < 99; fx += 4.4) rect(fx, 90.7, 0.75, 1.5, "#a9743f");
    rect(0, 90.9, 100, 0.42, "#8a5a2e");
    /* bazén, plot, záhony */
    if (state.house.pool !== "zadny") {
      const poolOpt = D.POOLS.find(o => o.id === state.house.pool);
      shadow(1.6, 45.2, 15.8, 0.2);
      rrFill(2, 35, 15, 9.6, 2.4, "#e8f4f8");
      rrFill(2.9, 35.9, 13.2, 7.8, 2, poolOpt ? poolOpt.color : "#57b6e8");
      for (let i = 0; i < 3; i++)
        line([[4.5 + i * 4.4, 38.6 + (i % 2)], [7.5 + i * 4.4, 38.6 + (i % 2)]], "rgba(255,255,255,.65)", 0.45);
      label(poolOpt ? poolOpt.icon + " " + poolOpt.label : "🏊 Bazén", 9.5, 41.8, 2.1, "#ffffff");
    }
    if (state.gardenPlots.length) {
      rrFill(80, 73.6, 18.4, 5.2, 1.4, "#8a6a48");
      for (let i = 0; i < Math.min(6, state.gardenPlots.length); i++) {
        circle(82.6 + i * 2.9, 75.6, 1.15, "#57a773");
        circle(82.6 + i * 2.9, 74.9, 0.7, "#7fc48a");
      }
      label("🌱 " + state.gardenPlots.length, 89.2, 77.9, 2, "#ffffff");
    }
    /* Hloubka: koberec a podlahové věci první, zbytek společně podle paty (y). */
    drawnLabels = [];
    const entities = [];
    for (const obj of visibleObjects()) {
      if (obj.kind === "rug") drawObject(obj, c.hour);
      else entities.push({ base: obj.y + obj.h + 2, draw: () => drawObject(obj, c.hour) });
    }
    for (const placed of state.placed) {
      const item = C.catalogItem(placed.itemId);
      const ph = item ? (placed.rot === 90 || placed.rot === 270 ? item.w : item.h) : 6;
      entities.push({ base: placed.y + ph, draw: () => drawPlaced(placed) });
    }
    entities.push({ base: 78.5, draw: () => drawLampAt(61.8, 77.8, 8.5) });
    entities.push({ base: 77.5, draw: () => drawPlantAt(96.8, 76.5, 0.95, true) });
    /* kuchyňský ostrůvek / dekorace proti prázdné podlaze */
    entities.push({ base: 26.5, draw: () => {
      ell(15, 25.8, 8.5, 3.2, "rgba(207,132,96,.45)");
      ell(15, 25.8, 6.8, 2.4, "rgba(226,160,117,.5)");
    } });
    entities.push({ base: 76, draw: () => {
      /* konferenční stolek mezi pohovkou a TV */
      shadow(36, 63.4, 10, 0.16);
      ell(41, 61.6, 5.6, 2.3, "#a9743f");
      ell(41, 61.15, 4.9, 1.9, "#c48d52");
      rrFill(38.8, 60.2, 3, 1.6, 0.4, "#7a4fa3");
      circle(44, 61.1, 0.85, "#fff6e8"); ell(44, 60.95, 0.62, 0.36, "#7a4a26");
    } });
    /* vnitřní zdi: tlusté, s horní hranou a mezerami pro dveře */
    const wallSeg = (x1, y1, x2, y2) => {
      line([[x1, y1 + 0.55], [x2, y2 + 0.55]], "rgba(120,90,55,.35)", 1.15);
      line([[x1, y1], [x2, y2]], "#a98a68", 1.05);
      line([[x1, y1 - 0.42], [x2, y2 - 0.42]], "#fff6e6", 0.5);
    };
    wallSeg(50, 1, 50, 33);
    wallSeg(1, 33.5, 20, 33.5); wallSeg(28, 33.5, 70, 33.5); wallSeg(78, 33.5, 99, 33.5);
    wallSeg(1, 45.5, 26, 45.5); wallSeg(34, 45.5, 78, 45.5); wallSeg(86, 45.5, 99, 45.5);
    wallSeg(66, 46, 66, 79);
    /* dveřní zárubně */
    for (const [dx, dy] of [[24, 33.5], [74, 33.5], [30, 45.5], [82, 45.5]]) {
      rect(dx - 4.2, dy - 0.75, 0.9, 1.5, "#8a6d4f");
      rect(dx + 3.3, dy - 0.75, 0.9, 1.5, "#8a6d4f");
      ell(dx, dy + 0.4, 3.6, 0.85, "rgba(190,150,100,.45)");
    }
    /* vnější zeď domu */
    ctx.strokeStyle = "#8a6d4f"; ctx.lineWidth = Math.max(3, 0.95 * view.s);
    ctx.strokeRect(U(0.8), U(0.8), U(98.4), U(78.4));
    ctx.strokeStyle = "rgba(255,246,230,.9)"; ctx.lineWidth = Math.max(1.2, 0.4 * view.s);
    ctx.strokeRect(U(0.35), U(0.35), U(99.3), U(79.3));
    if (state.house.fence !== "zadny") {
      ctx.strokeStyle = "#8a5a2e"; ctx.lineWidth = Math.max(2, 0.5 * view.s);
      ctx.setLineDash([5, 3.5]); ctx.strokeRect(U(0.25), U(0.25), U(99.5), U(79.5)); ctx.setLineDash([]);
    }
    /* popisky místností v rozích s pozadím, nic nepřekrývají */
    pill("Kuchyň", 1.8, 29.2, 2.15);
    pill("Ložnice", 51.8, 29.2, 2.15);
    pill("Chodba", 1.8, 34.4, 2.15);
    pill("Obývák", 1.8, 74.6, 2.15);
    pill("Koupelna", 67.4, 74.6, 2.15);
    /* postavičky a mazlíčci ve stejné hloubce jako nábytek */
    for (const sim of state.sims) if (!sim.hidden)
      entities.push({ base: (sim.stage === "baby" ? 28 : sim.y + 5), draw: () => drawSim(sim, c.hour) });
    for (const pet of state.pets) entities.push({ base: pet.y + 3.4, draw: () => drawPet(pet) });
    if (state.neighbor) {
      const n = state.neighbor;
      entities.push({ base: n.y + 5, draw: () => drawSim(Object.assign({ id: "neighbor", stage: "adult", needs: C.defaultNeeds(), current: null, path: n.path, pregnant: null }, n), c.hour) });
    }
    entities.sort((a, b) => a.base - b.base).forEach(e => e.draw());
    /* den / noc + teplé světlo lamp */
    const h = c.hour + c.minute / 60;
    let darkness = 0;
    if (h < 5.5 || h >= 21) darkness = 0.36;
    else if (h < 7.5) darkness = 0.36 - (h - 5.5) / 2 * 0.36;
    else if (h >= 18.5) darkness = (h - 18.5) / 2.5 * 0.36;
    if (darkness > 0.01) {
      rect(0, 0, 100, 92, "rgba(24,32,64," + darkness.toFixed(3) + ")");
      for (const [lx, ly] of [[36, 20], [88, 12], [47, 62], [83, 56], [64.5, 68], [46.8, 23]]) {
        const grad = ctx.createRadialGradient(U(lx), U(ly), 0, U(lx), U(ly), U(14));
        grad.addColorStop(0, "rgba(255,214,140,.55)");
        grad.addColorStop(1, "rgba(255,214,140,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(U(lx), U(ly), U(14), 0, Math.PI * 2); ctx.fill();
        circle(lx, ly, 0.85, "#ffe2a3");
      }
    }
    if (weather.id === "bourka") label("⛈️", 50, 39.5, 4.2);
  }

  /* ---------- Překryvy a Android Back ---------- */
  let overlayStack = [];
  let suppressPops = 0;
  function pushOverlay(kind) {
    overlayStack.push(kind);
    try { history.pushState({ zivotici: overlayStack.length }, ""); } catch (e) { /* file:// */ }
  }
  function hideKind(kind) {
    if (kind === "sheet") {
      $("sheet").hidden = true;
      $("sheetBackdrop").hidden = true;
      sheetKind = null; sheetData = null;
      setActiveTab("home");
    } else if (kind === "event" || kind === "naming") {
      $("eventBackdrop").hidden = true;
      if (kind === "event") eventOpen = false;
      if (kind === "naming") namingOpen = false;
    }
  }
  function closeOverlay() {
    if (!overlayStack.length) { hideKind("sheet"); hideKind("event"); return; }
    const kind = overlayStack.pop();
    hideKind(kind);
    suppressPops++;
    try { history.back(); } catch (e) { suppressPops = 0; }
  }
  function closeSheet() {
    if (sheetKind) {
      /* Zavřít jen sheet, i kdyby nad ním byla událost. */
      const idx = overlayStack.lastIndexOf("sheet");
      if (idx === overlayStack.length - 1) { closeOverlay(); return; }
      if (idx >= 0) overlayStack.splice(idx, 1);
      hideKind("sheet");
    }
  }
  window.addEventListener("popstate", () => {
    if (suppressPops > 0) { suppressPops--; return; }
    if (!overlayStack.length) return;
    const kind = overlayStack[overlayStack.length - 1];
    if (kind === "naming") {
      /* Pojmenování miminka nejde přeskočit. */
      try { history.pushState({ zivotici: overlayStack.length }, ""); } catch (e) {}
      toast("👶 Nejdřív pojmenuj miminko.");
      return;
    }
    overlayStack.pop();
    if (kind === "event") state.nextEventAt = state.totalMinutes + 150;
    hideKind(kind);
  });

  function esc(text) {
    return String(text == null ? "" : text).replace(/[&<>"']/g, ch =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }
  function faceOf(sim) {
    if (sim.occult && sim.occult !== "human") {
      const occ = D.OCCULTS.find(o => o.id === sim.occult);
      if (occ) return occ.icon;
    }
    if (sim.stage === "baby") return "👶";
    if (sim.stage === "toddler") return "🧒";
    if (sim.stage === "child") return "🎒";
    if (sim.stage === "teen") return "🧑‍🎓";
    if (sim.stage === "senior") return "🧓";
    return C.moodIcon(C.moodOf(sim));
  }

  /* Portrét postavičky jako SVG obličej (vlasy, pleť, oblečení, nálada). */
  function portraitSvg(sim) {
    const outfit = (sim.outfits && sim.outfits[sim.outfit || "everyday"]) || sim.clothes || "#2f5d8a";
    const hair = sim.stage === "senior" ? "#cfd4d8" : (sim.hair || "#5a3a22");
    const mood = C.moodOf(sim);
    const mouth = mood >= 45 ? "M22 35 Q28 40 34 35" : "M22 38 Q28 34 34 38";
    const longHair = ["Dlouhé rovné", "Vlny", "Dredy", "Bob"].includes(sim.hairStyle);
    const bun = sim.hairStyle === "Drdol" ? '<circle cx="28" cy="7" r="6" fill="' + hair + '"/>' : "";
    const mohawk = sim.hairStyle === "Mohawk" ? '<path d="M24 14 L28 1 L32 14 Z" fill="' + hair + '"/>' : "";
    const bald = sim.hairStyle === "Pleš";
    return '<svg viewBox="0 0 56 56" width="46" height="46" aria-hidden="true">' +
      '<circle cx="28" cy="28" r="27" fill="#eaf6ec"/>' +
      (longHair ? '<rect x="12" y="12" width="9" height="34" rx="4.5" fill="' + hair + '"/><rect x="35" y="12" width="9" height="34" rx="4.5" fill="' + hair + '"/>' : "") +
      bun + mohawk +
      '<path d="M12 56 Q14 42 28 42 Q42 42 44 56 Z" fill="' + outfit + '"/>' +
      '<circle cx="28" cy="27" r="15" fill="' + (sim.skin || "#f2c49b") + '"/>' +
      (bald ? "" : '<path d="M13 27 A15 15 0 0 1 43 27 L43 22 A15 13 0 0 0 13 22 Z" fill="' + hair + '"/>') +
      '<circle cx="22.5" cy="28" r="1.9" fill="#2c2620"/><circle cx="33.5" cy="28" r="1.9" fill="#2c2620"/>' +
      '<ellipse cx="18.5" cy="33" rx="3" ry="2" fill="rgba(242,140,160,.65)"/>' +
      '<ellipse cx="37.5" cy="33" rx="3" ry="2" fill="rgba(242,140,160,.65)"/>' +
      '<path d="' + mouth + '" stroke="#a85a44" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      (sim.occult && sim.occult !== "human" ? '<text x="43" y="16" font-size="13">' + faceOf(sim) + "</text>" : "") +
      "</svg>";
  }

  /* ---------- Horní lišta + pruh postavičky ---------- */
  let portraitsSig = "";
  let queueSig = "";
  function updateTopbar() {
    const c = clock();
    $("moneyVal").textContent = fmtMoney(state.money);
    $("moneyPill").style.color = state.money < 0 ? "#c0392b" : "";
    $("clockVal").textContent = "Den " + c.day + " · " + C.dayName(c.day).slice(0, 2) + " " + c.text;
    const season = C.seasonOf(c.day), weather = C.weatherOf(c.day);
    $("weatherPill").textContent = season.icon + " " + weather.icon + " " + weather.label;
    document.querySelectorAll(".speed button").forEach(btn => {
      btn.classList.toggle("active", Number(btn.dataset.speed) === state.speed);
    });
  }
  /* Když jsou všichni pryč, dům není chyba – řekneme to nahlas nad domem. */
  function updateAwayBanner() {
    const banner = $("awayBanner");
    if (!banner) return;
    const alive = state.sims.filter(s => s.alive !== false);
    const away = alive.filter(s => s.hidden);
    if (!alive.length || away.length !== alive.length) { banner.hidden = true; return; }
    const places = [...new Set(away.map(awayWhere))];
    const first = Math.min(...away.map(returnAt).filter(Boolean));
    banner.textContent = "🧳 Všichni jsou " + (places.length === 1 ? places[0] : "pryč") + "." +
      (first && isFinite(first) ? " Vrátí se v " + C.clockOf(first).text + "." : "") +
      " Zavolat domů jde ✕ u akce dole.";
    banner.hidden = false;
  }
  function updateSimBar(force) {
    updateTopbar();
    const sim = selected();
    const sig = state.sims.map(s => s.id + s.name + s.stage +
      (s.hidden ? "h" + (s.current ? s.current.actionId : "") + Math.round(returnAt(s)) : C.moodLabel(C.moodOf(s))) +
      (s.pregnant ? "p" : "")).join(",") +
      "|" + state.pets.map(p => p.id + p.name).join(",") + "|" + state.selectedId;
    if (force || sig !== portraitsSig) {
      portraitsSig = sig;
      const box = $("portraits");
      const scroll = box.scrollLeft;
      box.innerHTML = "";
      for (const s of state.sims) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "portrait" + (s.id === state.selectedId ? " selected" : "");
        btn.setAttribute("role", "option");
        btn.innerHTML = "<span class=\"face\"><img class=\"portrait-img\" alt=\"\" src=\"" + SPRITE_SRC[spriteKeyForSim(s)] + "\" onerror=\"this.outerHTML=\'" + "👤" + "\'\"></span>" +
          "<span class=\"pname\">" + esc(s.name) + "</span>" +
          "<span class=\"pmood" + (s.hidden ? " away" : "") + "\">" + (s.hidden ? esc(awayLabel(s)).replace(" do ", "<br>do ") : C.moodLabel(C.moodOf(s))) + "</span>" +
          (s.pregnant ? "<span class=\"badge\">🤰</span>" : "");
        btn.onclick = () => { state.selectedId = s.id; updateSimBar(true); };
        box.appendChild(btn);
      }
      for (const pet of state.pets) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "portrait pet";
        btn.innerHTML = "<span class=\"face\">" + (spriteKeyForPet(pet) ? "<img class=\"portrait-img pet-img\" alt=\"\" src=\"" + SPRITE_SRC[spriteKeyForPet(pet)] + "\">" : C.PET_TYPES[pet.type].icon) + "</span>" +
          "<span class=\"pname\">" + esc(pet.name) + "</span>" +
          "<span class=\"pmood\">" + C.moodLabel(C.petMood(pet)) + "</span>";
        btn.onclick = () => openPetSheet(pet.id);
        box.appendChild(btn);
      }
      box.scrollLeft = scroll;
    }
    updateAwayBanner();
    $("selectedName").textContent = sim.name + " · " + C.stageLabel(sim.stage) + (sim.occult !== "human" ? " " + faceOf(sim) : "") +
      (sim.pregnant ? " 🤰" : "") + (sim.partnerId && simById(sim.partnerId) ? " 💞 " + simById(sim.partnerId).name : "");
    const mood = C.moodOf(sim);
    $("selectedMood").textContent = (sim.hidden ? "🧳 " + awayLabel(sim) + " · " : "") +
      C.moodIcon(mood) + " " + C.moodLabel(mood) +
      (C.isAdultStage(sim.stage) ? " · " + (sim.retired ? "Důchod" : C.jobOf(sim).label) : "");
    const wishEl = $("selectedWish");
    if (sim.wish) {
      wishEl.hidden = false;
      wishEl.textContent = "🎁 " + sim.wish.icon + " " + sim.wish.label + " (" + sim.wish.progress + "/" + sim.wish.target + ")";
    } else wishEl.hidden = true;
    const goalEl = $("selectedGoal");
    if (goalEl) {
      const goal = C.dailyGoalDef(state);
      const current = state.dailyGoal;
      goalEl.textContent = "🎯 " + goal.icon + " " + goal.label + " (" +
        Math.min(current.progress, goal.target) + "/" + goal.target + ")" +
        (current.done ? " ✓" : " · +" + fmtMoney(goal.reward));
    }

    const needsBox = $("needs");
    needsBox.innerHTML = C.NEED_KEYS.map(key => {
      const v = Math.round(sim.needs[key]);
      const cls = v >= 55 ? "good" : v >= 32 ? "mid" : "bad";
      return "<div class=\"need\"><div class=\"nlabel\"><span>" + C.NEED_ICONS[key] + " " + C.NEED_LABELS[key] +
        "</span><span>" + v + "</span></div><div class=\"bar\"><div class=\"fill " + cls +
        "\" style=\"width:" + v + "%\"></div></div></div>";
    }).join("");

    const items = [];
    if (sim.current) items.push({ item: sim.current, current: true });
    sim.queue.forEach((item, i) => items.push({ item, queueIndex: i }));
    const qSig = sim.id + "|" + items.map(x => x.item.label +
      (x.current ? "*" + (sim.hidden ? Math.round(returnAt(sim)) : "") : "")).join(",");
    if (force || qSig !== queueSig) {
      queueSig = qSig;
      const row = $("queueRow");
      row.innerHTML = "";
      if (!items.length) {
        row.innerHTML = "<span class=\"qempty\">" + (sim.stage === "baby"
          ? "Miminko čeká na péči. Klepni na postýlku."
          : "Klepni na nábytek v domě a vyber akci.") + "</span>";
      }
      for (const entry of items) {
        const chip = document.createElement("span");
        chip.className = "qchip" + (entry.current ? " current" : "");
        const isAway = entry.current && sim.hidden;
        chip.innerHTML = esc(entry.item.icon + " " + entry.item.label +
          (isAway ? " · do " + C.clockOf(returnAt(sim)).text : "")) + " ";
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "✕";
        cancel.title = isAway ? "Zavolat " + sim.name + " domů" : "Zrušit akci";
        cancel.setAttribute("aria-label", isAway
          ? "Zavolat " + sim.name + " domů"
          : "Zrušit akci " + entry.item.label);
        cancel.onclick = () => {
          if (entry.current) cancelCurrent(sim);
          else { sim.queue.splice(entry.queueIndex, 1); updateSimBar(true); }
        };
        chip.appendChild(cancel);
        row.appendChild(chip);
      }
      if (items.length) {
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "qclear";
        clear.textContent = "🗑️ Zrušit celou frontu";
        clear.onclick = () => {
          sim.queue = [];
          if (sim.current) cancelCurrent(sim);
          toast("🗑️ Fronta " + sim.name + " zrušena");
          updateSimBar(true);
        };
        row.appendChild(clear);
      }
    }
  }

  /* ---------- Panely ---------- */
  function setActiveTab(tab) {
    document.querySelectorAll("#tabs button").forEach(btn =>
      btn.classList.toggle("active", btn.dataset.tab === tab));
  }
  function openSheet(kind, title, html, data) {
    const wasOpen = !!sheetKind;
    sheetKind = kind;
    sheetData = data || null;
    $("sheetTitle").textContent = title;
    const body = $("sheetBody");
    const scroll = wasOpen ? body.scrollTop : 0;
    body.innerHTML = html;
    $("sheet").hidden = false;
    $("sheetBackdrop").hidden = false;
    body.scrollTop = scroll;
    if (!wasOpen) pushOverlay("sheet");
  }
  function refreshSheet() {
    if (!sheetKind) return;
    const kind = sheetKind, data = sheetData;
    if (kind === "people") openPeopleSheet();
    else if (kind === "city") openCitySheet();
    else if (kind === "build" || kind === "shop") openBuildSheet();
    else if (kind === "diary") openDiarySheet();
    else if (kind === "settings") openSettingsSheet();
    else if (kind === "object") openObjectSheet(data);
    else if (kind === "pet") openPetSheet(data);
    else if (kind === "placed") openPlacedSheet(data);
    else if (kind === "edit") openEditSheet(data);
    else if (kind === "pets") openPetsSheet();
    else if (kind === "family") openFamilySheet(data);
  }

  function canDoAction(sim, actionId) {
    if (sim.stage === "baby") return "Miminko to neumí";
    if (sim.stage === "toddler") {
      return ["snack", "nap", "sleep", "tv"].indexOf(actionId) >= 0 ? null : "Batole to ještě neumí";
    }
    if (actionId === "work") return ["youngAdult", "adult"].includes(sim.stage) && !sim.retired ? null : "Do práce chodí dospělí (ne důchodci)";
    if (actionId === "school") return ["child", "teen"].includes(sim.stage) ? null : "Do školy chodí děti a teenageři";
    if (actionId === "university") return sim.university ? null : "Nejdřív se přihlas na univerzitu v Lidé";
    if (["child", "teen"].includes(sim.stage) && ["pcwork", "coffee", "mixdrink"].indexOf(actionId) >= 0) return "To je pro dospělé";
    return null;
  }
  function actionButtonHtml(actionId, objectId) {
    const a = C.ACTIONS[actionId];
    const sim = selected();
    const reason = canDoAction(sim, actionId) || (a.cost > state.money ? "Málo peněz" : null);
    const dur = a.duration >= 60 ? Math.round(a.duration / 60 * 10) / 10 + " h" : a.duration + " min";
    const fx = Object.entries(a.effects || {}).filter(([, v]) => Math.abs(v) >= 14)
      .sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 2)
      .map(([k, v]) => C.NEED_LABELS[k] + " " + (v > 0 ? "+" : "−")).join(" · ");
    const moneyFx = a.money ? " · +" + fmtMoney(a.money) : "";
    const obj = objectById(objectId);
    const occupied = obj && objectUsers(obj.id, sim.id) >= objectCapacity(obj);
    return "<button type=\"button\" class=\"action-btn\" data-act=\"" + actionId + "\" data-obj=\"" + objectId + "\"" +
      (reason ? " disabled" : "") + "><span class=\"aicon\">" + a.icon + "</span><span>" + a.label +
      "<small>" + (reason || dur + (a.cost ? " · " + fmtMoney(a.cost) : "") + (fx ? " · " + fx : "") + moneyFx +
        (occupied ? " · ⏳ obsazeno, počká ve frontě" : "")) + "</small></span></button>";
  }

  function openObjectSheet(objectId) {
    const obj = objectById(objectId);
    if (!obj) return;
    const sim = selected();
    let html = "<p class=\"muted\">Akci udělá <b>" + esc(sim.name) + "</b>. Vyber jinou postavičku dole v portrétech.</p>";
    if (obj.special === "edit") {
      html += "<div class=\"action-grid\"><button type=\"button\" class=\"action-btn wide\" data-edit=\"" + sim.id +
        "\"><span class=\"aicon\">👕</span><span>Upravit postavičku " + esc(sim.name) +
        "<small>jméno, barvy, vlastnost, povolání</small></span></button></div>";
    } else if (obj.special === "baby") {
      const kids = state.sims.filter(s => s.stage === "baby" || s.stage === "toddler" || s.stage === "child");
      if (!kids.length) html += "<p>Postýlka je připravená. Miminko může přijít přes partnerství a akci „Zkusit miminko“, nebo adopcí v Nastavení.</p>";
      for (const kid of kids) {
        html += "<h3>" + faceOf(kid) + " " + esc(kid.name) + " · " + C.stageLabel(kid.stage) + "</h3><div class=\"action-grid\">";
        for (const careId of Object.keys(BABY_CARE)) {
          const care = BABY_CARE[careId];
          if (kid.stage === "child" && careId !== "playBaby") continue;
          html += "<button type=\"button\" class=\"action-btn\" data-baby=\"" + careId + "\" data-kid=\"" + kid.id + "\">" +
            "<span class=\"aicon\">" + care.icon + "</span><span>" + care.label + "<small>" + care.duration + " min</small></span></button>";
        }
        html += "</div>";
      }
    } else if (obj.special === "door") {
      html += "<div class=\"action-grid\">";
      html += actionButtonHtml("work", "frontdoor");
      html += actionButtonHtml("school", "frontdoor");
      html += "<button type=\"button\" class=\"action-btn\" data-invite=\"1\"><span class=\"aicon\">☕</span><span>Pozvat souseda<small>na návštěvu domů</small></span></button>";
      for (const pet of state.pets.filter(p => p.type === "dog")) {
        html += "<button type=\"button\" class=\"action-btn\" data-petact=\"walk\" data-pet=\"" + pet.id +
          "\"><span class=\"aicon\">🦮</span><span>Vyvenčit " + esc(pet.name) + "<small>45 min</small></span></button>";
      }
      html += "</div>";
    } else if (obj.special === "litter" || obj.special === "petFeed" || obj.special === "petCuddle" || obj.special === "petPlay") {
      const actId = obj.special === "litter" ? "litter" : obj.special === "petFeed" ? "feed" :
        obj.special === "petCuddle" ? "cuddle" : "play";
      html += "<div class=\"action-grid\">";
      for (const pet of state.pets) {
        if (actId === "litter" && pet.type !== "cat") continue;
        const a = C.PET_ACTIONS[actId];
        html += "<button type=\"button\" class=\"action-btn\" data-petact=\"" + actId + "\" data-pet=\"" + pet.id + "\">" +
          "<span class=\"aicon\">" + a.icon + "</span><span>" + a.label + " – " + esc(pet.name) +
          "<small>" + a.duration + " min" + (a.cost ? " · " + fmtMoney(a.cost) : "") + "</small></span></button>";
      }
      html += "</div>";
    } else {
      const extra = {
        stove: ["bake", "mixdrink"], fridge: ["bake"], pc: ["science", "magic"],
        easel: ["paint", "photo"], rug: ["yoga", "dance"], sofa: ["sing", "act", "music"],
        plantLiving: ["garden", "fish"], plantKitchen: ["garden"], table: ["knit", "craft"]
      }[obj.id] || [];
      const allActions = [...new Set(obj.actions.concat(extra))];
      html += "<div class=\"action-grid\">" + allActions.map(a => actionButtonHtml(a, obj.id)).join("") + "</div>";
      if (obj.id === "stove" || obj.id === "fridge" || obj.id === "counter") {
        html += "<h3>🍽️ Recepty (" + D.RECIPES.length + ")</h3><p class=\"muted\">Suroviny v lednici: " +
          D.INGREDIENTS.map(i => i.icon + " " + state.pantry[i.id]).join(" · ") + "</p>";
        html += "<div class=\"action-grid\">" + D.RECIPES.slice(0, 12).map(r =>
          "<button type=\"button\" class=\"action-btn\" data-recipe=\"" + r.id + "\"><span class=\"aicon\">" + r.icon +
          "</span><span>" + esc(r.label) + "<small>" + fmtMoney(r.price) + " · vaření " + r.skillReq + "+</small></span></button>").join("") + "</div>";
        html += "<button type=\"button\" class=\"big-btn secondary\" data-open-diary=\"1\">📖 Všechny recepty, zahrada a sbírky</button>";
      }
      if (state.house.pool !== "zadny" && obj.id === "rug") {
        html += "<div class=\"action-grid\">" + actionButtonHtml("swim", obj.id) + actionButtonHtml("sauna", obj.id) + "</div>";
      }
      if (obj.id === "sofa" && state.owned.console) {
        html = html.replace("</div>", actionButtonHtml("console", "console") + "</div>");
      }
      if (obj.id === "counter" && !state.owned.coffee) {
        html += "<p class=\"muted\">☕ S kávovarem z obchodu tu přibude vaření kávy.</p>";
      }
    }
    openSheet("object", obj.icon + " " + obj.label, html, objectId);
    setActiveTab("home");
  }

  function familyButtonsHtml(actor, kid) {
    if (!C.isAdultStage(actor.stage) || !["child", "teen"].includes(kid.stage)) return "";
    let html = "<h3>👨‍👩‍👧 Společně s " + esc(kid.name) + "</h3><div class=\"action-grid\">";
    for (const actId of Object.keys(C.FAMILY_ACTIONS)) {
      const a = C.FAMILY_ACTIONS[actId];
      const fx = Object.entries(a.targetEffects || {}).filter(([, v]) => v >= 20)
        .map(([k]) => C.NEED_LABELS[k] + " +").slice(0, 2).join(" · ");
      html += "<button type=\"button\" class=\"action-btn\" data-family=\"" + actId +
        "\" data-target=\"" + kid.id + "\"><span class=\"aicon\">" + a.icon + "</span><span>" + a.label +
        "<small>" + a.duration + " min" + (a.cost ? " · " + fmtMoney(a.cost) : "") +
        " · vztah +" + a.relation + (fx ? " · " + fx : "") + "</small></span></button>";
    }
    return html + "</div>";
  }
  function openFamilySheet(kidId) {
    const kid = simById(kidId);
    if (!kid) return;
    const actor = C.isAdultStage(selected().stage) ? selected() :
      state.sims.find(s => C.isAdultStage(s.stage) && !s.hidden);
    if (!actor) { toast("Nejdřív vyber dospělého."); return; }
    state.selectedId = actor.id;
    const rel = C.getRelation(state, actor.id, kid.id);
    let html = "<p class=\"muted\">" + esc(actor.name) + " a " + esc(kid.name) +
      " · vztah <b>" + rel + "</b> · " + C.stageLabel(kid.stage) +
      (kid.stage === "child" ? " · škola ve všední dny · známky " + Math.round(kid.schoolGrade || 0) : "") + "</p>";
    html += familyButtonsHtml(actor, kid);
    html += socialButtonsHtml(actor, kid);
    openSheet("family", "👨‍👩‍👧 " + kid.name, html, kidId);
    setActiveTab("home");
    updateSimBar(true);
  }

  function openPetSheet(petId) {
    const pet = petById(petId);
    if (!pet) return;
    const sim = selected();
    const type = C.PET_TYPES[pet.type];
    let html = "<p class=\"muted\">Akce udělá <b>" + esc(sim.name) + "</b>. Vztah k " + esc(sim.name) + ": <b>" +
      C.petRelation(pet, sim.id) + "</b> · Nálada: " + C.moodLabel(C.petMood(pet)) + "</p>";
    html += "<div class=\"card\">" + C.PET_NEED_KEYS.map(key => {
      const v = Math.round(pet.needs[key]);
      const cls = v >= 55 ? "good" : v >= 32 ? "mid" : "bad";
      return "<div class=\"need\"><div class=\"nlabel\"><span>" + C.PET_NEED_LABELS[key] + "</span><span>" + v +
        "</span></div><div class=\"bar\"><div class=\"fill " + cls + "\" style=\"width:" + v + "%\"></div></div></div>";
    }).join("") + "</div>";
    html += "<div class=\"action-grid\">";
    for (const actId of Object.keys(C.PET_ACTIONS)) {
      const a = C.PET_ACTIONS[actId];
      if (a.dogOnly && pet.type !== "dog") continue;
      if (a.catOnly && pet.type !== "cat") continue;
      if (a.horseOnly && pet.type !== "horse") continue;
      html += "<button type=\"button\" class=\"action-btn\" data-petact=\"" + actId + "\" data-pet=\"" + pet.id + "\">" +
        "<span class=\"aicon\">" + a.icon + "</span><span>" + a.label + "<small>" + a.duration + " min" +
        (a.cost ? " · " + fmtMoney(a.cost) : "") + "</small></span></button>";
    }
    html += "</div>";
    openSheet("pet", type.icon + " " + pet.name, html, petId);
    setActiveTab("home");
  }

  function relationBarHtml(value) {
    const pct = Math.abs(value) / 2;
    const style = value >= 0 ? "left:50%;width:" + pct + "%" : "right:50%;width:" + pct + "%";
    return "<div class=\"rel-bar\"><div class=\"rel-fill " + (value >= 0 ? "pos" : "neg") + "\" style=\"" + style + "\"></div></div>";
  }
  function socialButtonsHtml(actor, target) {
    if (actor.id === target.id || actor.stage === "baby" || target.stage === "baby") return "";
    const rel = C.getRelation(state, actor.id, target.id);
    let html = "<div class=\"chip-row\">";
    for (const actId of Object.keys(C.SOCIAL_ACTIONS)) {
      const a = C.SOCIAL_ACTIONS[actId];
      let reason = null;
      if (a.romance && (!C.isAdultStage(actor.stage) || !C.isAdultStage(target.stage))) continue;
      if (actId === "wedding" && actor.married && actor.partnerId === target.id) continue;
      if (actId === "divorce" && actor.partnerId !== target.id) continue;
      if (a.minRelation && rel < a.minRelation) reason = "vztah " + a.minRelation + "+";
      if (actId === "partner" && actor.partnerId === target.id) continue;
      if (actId === "babyTry" && !C.canTryBaby(state, actor, target)) {
        reason = actor.partnerId !== target.id ? "nejdřív partnerství" : "vztah 65+ a místo";
      }
      const fx = Object.entries(a.effects || {}).filter(([, v]) => v >= 14)
        .map(([k]) => C.NEED_LABELS[k] + " +").slice(0, 2).join(" · ");
      html += "<button type=\"button\" class=\"chip-btn" + (a.romance ? " romance" : "") + "\" data-social=\"" + actId +
        "\" data-target=\"" + target.id + "\"" + (reason ? " disabled title=\"" + reason + "\"" : "") + ">" +
        a.icon + " " + a.label + " <small>(" + (reason || a.duration + " min · vztah " +
          (a.relation > 0 ? "+" : "") + a.relation + (fx ? " · " + fx : "")) + ")</small></button>";
    }
    return html + "</div>";
  }

  function openPeopleSheet() {
    const actor = selected();
    let html = "<p class=\"muted\">Sociální akce dělá vybraná postavička <b>" + esc(actor.name) + "</b> (změníš dole v portrétech).</p>";
    for (const sim of state.sims) {
      const mood = C.moodOf(sim);
      html += "<div class=\"card\"><div class=\"card-head\"><span class=\"face\">" + faceOf(sim) + "</span><div>" +
        "<b>" + esc(sim.name) + "</b>" + (sim.pregnant ? " 🤰" : "") +
        (sim.partnerId && simById(sim.partnerId) ? " 💞 " + esc(simById(sim.partnerId).name) : "") +
        "<div class=\"sub\">" + (sim.stage === "adult"
          ? C.jobOf(sim).label + " · " + C.CAREER_TITLES[sim.careerLevel] + " · " + C.TRAITS[sim.trait].label
          : C.stageLabel(sim.stage) + (sim.stage === "child" ? " · škola ve všední dny" : "") +
            (sim.parentIds.length ? " · rodiče: " + sim.parentIds.map(id => { const p = simById(id); return p ? esc(p.name) : "?"; }).join(", ") : "")) +
        " · Nálada " + C.moodLabel(mood) + "</div></div></div>";
      if (sim.wish) html += "<p>🎁 Přání: " + sim.wish.icon + " " + esc(sim.wish.label) + " (" + sim.wish.progress + "/" + sim.wish.target + ") · odměna " + fmtMoney(sim.wish.reward) + "</p>";
      if (sim.stage !== "baby") {
        html += "<div class=\"skill-grid\">" + Object.keys(C.SKILLS).map(key => {
          const lvl = C.skillLevel(sim.skills[key] || 0);
          return "<div><div class=\"skill-head\"><span>" + C.SKILLS[key].icon + " " + C.SKILLS[key].label +
            "</span><span>" + lvl + "/10</span></div><div class=\"bar\"><div class=\"fill\" style=\"width:" + lvl * 10 + "%\"></div></div></div>";
        }).join("") + "</div>";
      }
      for (const other of state.sims) {
        if (other.id === sim.id) continue;
        const rel = C.getRelation(state, sim.id, other.id);
        html += "<div class=\"rel-row\"><span class=\"who\">" + esc(sim.name) + " ↔ " + esc(other.name) + "</span>" +
          relationBarHtml(rel) + "<span class=\"rel-val\">" + rel + " · " + C.relationLabel(rel) + "</span></div>";
      }
      for (const pet of state.pets) {
        const rel = C.petRelation(pet, sim.id);
        html += "<div class=\"rel-row\"><span class=\"who\">" + esc(sim.name) + " ↔ " + C.PET_TYPES[pet.type].icon + " " + esc(pet.name) + "</span>" +
          relationBarHtml(rel) + "<span class=\"rel-val\">" + rel + "</span></div>";
      }
      html += socialButtonsHtml(actor, sim);
      html += "<div class=\"chip-row\">";
      if (sim.stage === "adult") html += "<button type=\"button\" class=\"chip-btn\" data-work=\"" + sim.id + "\">💼 Jít do práce</button>";
      if (sim.stage === "child") html += "<button type=\"button\" class=\"chip-btn\" data-school=\"" + sim.id + "\">🎒 Jít do školy</button>";
      html += "<button type=\"button\" class=\"chip-btn\" data-select=\"" + sim.id + "\">👆 Vybrat</button>";
      html += "<button type=\"button\" class=\"chip-btn\" data-edit=\"" + sim.id + "\">✏️ Upravit</button>";
      html += "</div></div>";
    }
    if (state.pets.length) {
      html += "<h3>🐾 Mazlíčci</h3>";
      for (const pet of state.pets) {
        html += "<div class=\"card\"><div class=\"card-head\"><span class=\"face\">" + C.PET_TYPES[pet.type].icon + "</span><div>" +
          "<b>" + esc(pet.name) + "</b><div class=\"sub\">" + C.PET_TYPES[pet.type].label + " · Nálada " +
          C.moodLabel(C.petMood(pet)) + " · Hlad " + Math.round(pet.needs.hunger) + " · Zábava " + Math.round(pet.needs.fun) +
          "</div></div></div><div class=\"chip-row\"><button type=\"button\" class=\"chip-btn\" data-petopen=\"" + pet.id + "\">🐾 Akce s mazlíčkem</button></div></div>";
      }
    }
    html += "<div class=\"chip-row\"><button type=\"button\" class=\"chip-btn\" data-invite=\"1\">☕ Pozvat souseda na návštěvu</button>" +
      "<button type=\"button\" class=\"chip-btn\" data-adopt=\"1\">💛 Adoptovat miminko (3 000 Kč)</button></div>";
    openSheet("people", "👥 Lidé a vztahy", html);
    setActiveTab("people");
  }

  const HAIR_COLORS = ["#2e2018", "#6b3a1f", "#b07a45", "#d9b36c", "#3a2a4a", "#8a8f98", "#c0392b", "#2f5d8a"];
  const CLOTHES_COLORS = ["#e2543e", "#2f5d8a", "#57b368", "#7a4fa3", "#f2b134", "#e56b9a", "#3e7d6b", "#3c4652"];
  const PET_COLORS = ["#b07a45", "#5a4632", "#e8e0d0", "#8a8f98", "#333333", "#d98e4a", "#f2c49b"];
  let editDraft = null;
  function openEditSheet(simId) {
    const sim = simById(simId);
    if (!sim) return;
    editDraft = { id: sim.id, hair: sim.hair, clothes: sim.clothes };
    let html = "<label class=\"field\" for=\"editName\">Jméno</label>" +
      "<input type=\"text\" id=\"editName\" maxlength=\"20\" value=\"" + esc(sim.name) + "\">";
    html += "<label class=\"field\">Barva vlasů</label><div class=\"swatches\">" +
      HAIR_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === sim.hair ? " sel" : "") +
        "\" data-hair=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Vlasy " + c + "\"></button>").join("") + "</div>";
    html += "<label class=\"field\">Barva oblečení</label><div class=\"swatches\">" +
      CLOTHES_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === sim.clothes ? " sel" : "") +
        "\" data-clothes=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Oblečení " + c + "\"></button>").join("") + "</div>";
    html += "<label class=\"field\" for=\"editTrait\">Vlastnost</label><select id=\"editTrait\">" +
      Object.keys(C.TRAITS).map(key => "<option value=\"" + key + "\"" + (key === sim.trait ? " selected" : "") + ">" +
        C.TRAITS[key].label + " – " + C.TRAITS[key].desc + "</option>").join("") + "</select>";
    if (sim.stage === "adult") {
      html += "<label class=\"field\" for=\"editJob\">Povolání (kariérní dráha)</label><select id=\"editJob\">" +
        C.JOBS.map(job => "<option value=\"" + job.id + "\"" + (job.id === sim.job ? " selected" : "") + ">" +
          job.label + " · základ " + fmtMoney(job.basePay) + "/směna · pomáhá " +
          C.SKILLS[C.JOB_SKILL[job.id]].label + "</option>").join("") + "</select>";
      html += "<p class=\"muted\">Kariéra: " + C.CAREER_TITLES[sim.careerLevel] + " · body " +
        Math.floor(sim.careerPoints) + "/" + C.careerNeeded(sim.careerLevel) + " na další úroveň.</p>";
    }
    html += "<button type=\"button\" class=\"big-btn\" data-save-edit=\"1\">💾 Uložit postavičku</button>";
    html += "<button type=\"button\" class=\"big-btn secondary\" data-back-people=\"1\">← Zpět na Lidé</button>";
    openSheet("edit", "✏️ " + sim.name, html, simId);
    setActiveTab("people");
  }

  let petDraftColor = PET_COLORS[0];
  function openShopSheet() {
    let html = "<p class=\"muted\">Peníze: <b>" + fmtMoney(state.money) + "</b> · Denní účty: " + fmtMoney(C.dailyBills(state.owned)) + "</p>";
    html += "<h3>🐾 Mazlíčci (" + state.pets.length + "/" + C.PET_LIMIT + ")</h3>";
    if (state.pets.length) {
      html += state.pets.map(pet => "<p>" + C.PET_TYPES[pet.type].icon + " <b>" + esc(pet.name) + "</b> · " +
        C.PET_TYPES[pet.type].label + " · nálada " + C.moodLabel(C.petMood(pet)) + "</p>").join("");
    }
    html += "<div class=\"pet-form\"><input type=\"text\" id=\"petName\" maxlength=\"20\" placeholder=\"Jméno mazlíčka (nebo nech prázdné)\"></div>";
    html += "<label class=\"field\">Barva srsti</label><div class=\"swatches\">" +
      PET_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === petDraftColor ? " sel" : "") +
        "\" data-petcolor=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Srst " + c + "\"></button>").join("") + "</div>";
    html += "<div class=\"shop-grid\">";
    for (const typeId of Object.keys(C.PET_TYPES)) {
      const t = C.PET_TYPES[typeId];
      const disabled = state.pets.length >= C.PET_LIMIT || state.money < t.price;
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + t.icon + "</span><b>" + t.label + "</b>" +
        "<span class=\"sdesc\">Chodí po domě, má potřeby a vztahy. " +
        (typeId === "dog" ? "Potřebuje venčení." : "Potřebuje kočičí WC a škrabadlo.") + "</span>" +
        "<span class=\"sprice\">" + fmtMoney(t.price) + "</span>" +
        "<button type=\"button\" class=\"buy-btn\" data-buypet=\"" + typeId + "\"" + (disabled ? " disabled" : "") + ">" +
        (state.pets.length >= C.PET_LIMIT ? "Plná domácnost" : "Koupit") + "</button></div>";
    }
    html += "</div>";
    html += "<h3>🛋️ Vylepšení a dekorace</h3><div class=\"shop-grid\">";
    for (const item of C.SHOP_ITEMS) {
      const owned = !!state.owned[item.id];
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + item.icon + "</span>" +
        (owned ? "<span class=\"owned-tag\">✓ Doma</span>" : "") +
        "<b>" + item.label + "</b><span class=\"sdesc\">" + item.desc + "</span>" +
        "<span class=\"sprice\">" + fmtMoney(item.price) + "</span>" +
        (owned
          ? "<button type=\"button\" class=\"buy-btn sell\" data-sell=\"" + item.id + "\">Prodat za " + fmtMoney(C.sellPrice(item)) + "</button>"
          : "<button type=\"button\" class=\"buy-btn\" data-buy=\"" + item.id + "\"" + (state.money < item.price ? " disabled" : "") + ">Koupit</button>") +
        "</div>";
    }
    html += "</div><p class=\"muted\">Prodej vrací 55 % ceny. Vylepšení mírně zvyšují denní účty.</p>";
    openSheet("shop", "🛒 Obchod", html);
    setActiveTab("shop");
  }

  function openDiarySheet() {
    const c = clock();
    let html = "<h3>📅 Kalendář</h3><p>" + C.seasonOf(c.day).icon + " " + C.seasonOf(c.day).label +
      " · " + C.weatherOf(c.day).icon + " " + C.weatherOf(c.day).label + " · Den " + c.day + " (" + C.dayName(c.day) + ")</p>";
    const upcoming = [];
    for (let d = c.day; d < c.day + 14; d++) {
      const holiday = C.holidayOf(d);
      if (holiday) upcoming.push("Den " + d + ": " + holiday.icon + " " + holiday.label);
      for (const sim of state.sims) {
        if (C.dayOfYear(d) === sim.birthday && d > sim.bornDay) upcoming.push("Den " + d + ": 🎂 Narozeniny – " + sim.name);
      }
      for (const sim of state.sims) {
        if (sim.pregnant && Math.floor(sim.pregnant.dueAt / 1440) + 1 === d) upcoming.push("Den " + d + ": 👶 Termín porodu – " + sim.name);
      }
    }
    html += upcoming.length ? upcoming.map(u => "<p>" + esc(u) + "</p>").join("") : "<p class=\"muted\">Příštích 14 dní nic zvláštního.</p>";
    html += "<h3>📖 Deník domácnosti</h3>";
    if (!state.diary.length) html += "<p class=\"muted\">Zatím prázdný.</p>";
    html += state.diary.map(entry =>
      "<div class=\"diary-entry\"><span class=\"when\">Den " + entry.day + "<br>" + esc(entry.time) + "</span><span>" +
      esc(entry.text) + "</span></div>").join("");
    openSheet("diary", "📖 Deník", html);
    setActiveTab("diary");
  }

  function exportCode() {
    return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  }
  function openSettingsSheet() {
    let html = "<h3>🎮 Hra</h3>";
    html += "<p><label><input type=\"checkbox\" id=\"autonomyToggle\"" + (state.autonomy !== false ? " checked" : "") +
      "> Autonomie postaviček (samy řeší potřeby, práci a školu)</label></p>";
    html += "<div class=\"chip-row\"><button type=\"button\" class=\"chip-btn\" data-invite=\"1\">☕ Pozvat souseda</button>" +
      "<button type=\"button\" class=\"chip-btn\" data-adopt=\"1\">💛 Adoptovat miminko (3 000 Kč)</button></div>";
    html += "<h3>💾 Uložení</h3><p class=\"muted\">Hra se ukládá automaticky do tohoto prohlížeče. Kód níže si můžeš zkopírovat jako zálohu nebo přenos na jiný mobil.</p>";
    html += "<textarea id=\"saveCode\" readonly>" + esc(exportCode()) + "</textarea>";
    html += "<button type=\"button\" class=\"big-btn secondary\" data-copy-save=\"1\">📋 Kopírovat kód uložení</button>";
    html += "<label class=\"field\" for=\"importCode\">Načíst kód uložení</label>" +
      "<textarea id=\"importCode\" placeholder=\"Sem vlož kód…\"></textarea>" +
      "<button type=\"button\" class=\"big-btn secondary\" data-import-save=\"1\">📥 Načíst uložení</button>";
    html += "<h3>🏠 Nová hra</h3><p class=\"muted\">Smaže současnou domácnost a začne znovu s Annou, Martinem a jejich šestiletou Elenou. Jména si pak můžeš přepsat tlačítkem ✏️ Upravit jméno a vzhled.</p>" +
      "<button type=\"button\" class=\"big-btn danger\" data-new-game=\"1\">🗑️ Začít novou hru</button>";
    html += "<h3>ℹ️ Jak hrát</h3><p>Klepni na nábytek a vyber akci. Klepni na postavičku nebo portrét pro výběr. " +
      "V záložce Lidé najdeš vztahy, dovednosti, flirt i partnerství. V obchodě koupíš psa, kočku i vylepšení domu. " +
      "Příběhové události se objevují samy v čase. Hra běží offline.</p>" +
      "<p class=\"muted\">Životíci v" + C.VERSION + " · původní česká hra, bez externích assetů.</p>";
    openSheet("settings", "⚙️ Nastavení", html);
    setActiveTab("settings");
    const toggle = $("autonomyToggle");
    if (toggle) toggle.onchange = () => { state.autonomy = toggle.checked; save(true); toast(toggle.checked ? "🤖 Autonomie zapnutá" : "✋ Autonomie vypnutá"); };
  }

  /* Klikání v panelu (delegace). */
  $("sheetBody").addEventListener("click", (ev) => {
    const btn = ev.target.closest("button");
    if (!btn || btn.disabled) return;
    const d = btn.dataset;
    const actor = selected();
    if (d.act) {
      if (queueAction(actor, actionItem(d.act, d.obj))) { toast(actor.name + ": " + C.ACTIONS[d.act].label); closeSheet(); }
    } else if (d.social) {
      if (queueAction(actor, socialItem(d.social, d.target))) { closeSheet(); }
    } else if (d.petact) {
      if (queueAction(actor, petItem(d.petact, d.pet))) { closeSheet(); }
    } else if (d.family) {
      if (queueAction(actor, familyItem(d.family, d.target))) { closeSheet(); }
    } else if (d.baby) {
      if (queueAction(actor, babyItem(d.baby, d.kid))) { closeSheet(); }
    } else if (d.select) {
      state.selectedId = d.select; updateSimBar(true); refreshSheet();
    } else if (d.edit) {
      openEditSheet(d.edit);
    } else if (btn.hasAttribute("data-open-pets")) {
      openPetsSheet();
    } else if (d.work) {
      const sim = simById(d.work);
      if (sim && queueAction(sim, actionItem("work", "frontdoor"))) closeSheet();
    } else if (d.school) {
      const sim = simById(d.school);
      if (sim && queueAction(sim, actionItem("school", "frontdoor"))) closeSheet();
    } else if (d.petopen) {
      openPetSheet(d.petopen);
    } else if (d.invite) {
      inviteNeighbor(); closeSheet();
    } else if (d.adopt) {
      adoptBaby();
    } else if (d.hair) {
      editDraft.hair = d.hair;
      btn.parentElement.querySelectorAll(".swatch").forEach(el => el.classList.toggle("sel", el === btn));
    } else if (d.clothes) {
      editDraft.clothes = d.clothes;
      btn.parentElement.querySelectorAll(".swatch").forEach(el => el.classList.toggle("sel", el === btn));
    } else if (d.petcolor) {
      petDraftColor = d.petcolor;
      btn.parentElement.querySelectorAll(".swatch").forEach(el => el.classList.toggle("sel", el === btn));
    } else if (d.saveEdit !== undefined && d.saveEdit !== null && btn.hasAttribute("data-save-edit")) {
      const sim = simById(editDraft.id);
      if (sim) {
        const name = ($("editName").value || sim.name).trim();
        if (name) sim.name = name.slice(0, 20);
        sim.hair = editDraft.hair;
        sim.clothes = editDraft.clothes;
        sim.trait = $("editTrait").value;
        const jobSel = $("editJob");
        if (jobSel && jobSel.value !== sim.job) {
          sim.job = jobSel.value;
          C.addDiary(state, "💼 " + sim.name + " má nové povolání: " + C.jobOf(sim).label + ".");
        }
        toast("✏️ " + sim.name + " uložen/a");
        save(true);
        updateSimBar(true);
        openPeopleSheet();
      }
    } else if (btn.hasAttribute("data-back-people")) {
      openPeopleSheet();
    } else if (d.buy) {
      const item = C.SHOP_ITEMS.find(i => i.id === d.buy);
      if (item && state.money >= item.price && !state.owned[item.id]) {
        state.money -= item.price;
        state.owned[item.id] = true;
        C.addDiary(state, "🛒 Koupeno: " + item.icon + " " + item.label + " za " + fmtMoney(item.price) + ".");
        toast(item.icon + " " + item.label + " je doma!");
        save(true); updateSimBar(true); openShopSheet();
      }
    } else if (d.sell) {
      const item = C.SHOP_ITEMS.find(i => i.id === d.sell);
      if (item && state.owned[item.id]) {
        delete state.owned[item.id];
        state.money += C.sellPrice(item);
        C.addDiary(state, "🛒 Prodáno: " + item.label + " za " + fmtMoney(C.sellPrice(item)) + ".");
        save(true); updateSimBar(true); openShopSheet();
      }
    } else if (d.buypet) {
      const type = C.PET_TYPES[d.buypet];
      if (type && state.pets.length < C.PET_LIMIT && state.money >= type.price) {
        state.money -= type.price;
        const nameInput = $("petName");
        const name = (nameInput && nameInput.value.trim()) ||
          type.names[Math.floor(Math.random() * type.names.length)];
        const pet = C.makePet(d.buypet, name.slice(0, 20), petDraftColor, 90, 39.5);
        state.pets.push(pet);
        state.stats.petsBought++;
        C.addDiary(state, type.icon + " Domácnost má nového mazlíčka: " + pet.name + " (" + type.label.toLowerCase() + ").");
        toast(type.icon + " Vítej doma, " + pet.name + "!");
        save(true); updateSimBar(true);
        if (sheetKind === "pets") openPetsSheet(); else openShopSheet();
      }
    } else if (btn.hasAttribute("data-copy-save")) {
      const code = $("saveCode");
      code.select();
      if (navigator.clipboard) navigator.clipboard.writeText(code.value).then(() => toast("📋 Kód zkopírován"), () => toast("Kód označ a zkopíruj ručně."));
      else toast("Kód označ a zkopíruj ručně.");
    } else if (btn.hasAttribute("data-import-save")) {
      try {
        const raw = JSON.parse(decodeURIComponent(escape(atob($("importCode").value.trim()))));
        const res = C.validateAndMigrate(raw);
        if (!res.ok) { toast("⚠️ " + res.error); return; }
        state = res.state;
        if (state.autonomy === undefined) state.autonomy = true;
        portraitsSig = ""; queueSig = "";
        save(true); updateSimBar(true); closeSheet();
        toast("📥 Uložení načteno");
      } catch (e) { toast("⚠️ Kód se nepodařilo načíst."); }
    } else if (btn.hasAttribute("data-new-game")) {
      if (btn.dataset.confirm) {
        state = C.createInitialState();
        state.autonomy = true;
        portraitsSig = ""; queueSig = "";
        save(true); updateSimBar(true); closeSheet();
        toast("🏠 Nová domácnost je tu!");
      } else {
        btn.dataset.confirm = "1";
        btn.textContent = "⚠️ Opravdu smazat a začít znovu?";
      }
    }
  });
  $("sheetClose").addEventListener("click", closeSheet);
  $("sheetBackdrop").addEventListener("click", closeSheet);

  /* Záložky a rychlost */
  document.querySelectorAll("#tabs button").forEach(btn => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      if (tab === "home") { closeSheet(); setActiveTab("home"); }
      else if (tab === "city") openCitySheet();
      else if (tab === "people") openPeopleSheet();
      else if (tab === "build") openBuildSheet();
      else if (tab === "diary") openDiarySheet();
      else if (tab === "settings") openSettingsSheet();
    });
  });
  document.querySelectorAll(".speed button").forEach(btn => {
    btn.addEventListener("click", () => {
      state.speed = Number(btn.dataset.speed);
      updateTopbar();
      save(true);
    });
  });

  /* Klepnutí na dům */
  canvas.addEventListener("click", (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / rect.width * 100;
    const y = (ev.clientY - rect.top) / rect.height * 92;
    $("hint").classList.add("gone");
    if (state.neighbor && Math.hypot(state.neighbor.x - x, state.neighbor.y - y) < 4.5) {
      openNeighborSheet();
      return;
    }
    let bestSim = null, bestDist = 5;
    for (const sim of state.sims) {
      if (sim.hidden) continue;
      const sx = sim.stage === "baby" ? 58.5 : sim.x;
      const sy = sim.stage === "baby" ? 30.5 : sim.y;
      const dist = Math.hypot(sx - x, sy - y);
      if (dist < bestDist) { bestDist = dist; bestSim = sim; }
    }
    if (bestSim) {
      if (bestSim.stage === "baby") { state.selectedId = bestSim.id; updateSimBar(true); openObjectSheet("crib"); return; }
      if (["child", "teen"].includes(bestSim.stage) && C.isAdultStage(selected().stage) &&
          selected().id !== bestSim.id) { openFamilySheet(bestSim.id); return; }
      state.selectedId = bestSim.id;
      updateSimBar(true);
      toast(faceOf(bestSim) + " " + bestSim.name + " · " + C.moodLabel(C.moodOf(bestSim)) + " nálada");
      return;
    }
    for (const pet of state.pets) {
      if (Math.hypot(pet.x - x, pet.y - y) < 4.5) { openPetSheet(pet.id); return; }
    }
    for (const placed of state.placed.slice().reverse()) {
      const item = C.catalogItem(placed.itemId);
      if (!item) continue;
      const w = placed.rot === 90 || placed.rot === 270 ? item.h : item.w;
      const h = placed.rot === 90 || placed.rot === 270 ? item.w : item.h;
      if (x >= placed.x - 0.5 && x <= placed.x + w + 0.5 && y >= placed.y - 0.5 && y <= placed.y + h + 0.5) {
        openPlacedSheet(placed.uid);
        return;
      }
    }
    const objs = visibleObjects().slice().sort((a, b) => (a.w * a.h) - (b.w * b.h));
    for (const obj of objs) {
      if (x >= obj.x - 1 && x <= obj.x + obj.w + 1 && y >= obj.y - 1 && y <= obj.y + obj.h + 1) {
        highlightedObjectId = obj.id;
        highlightUntil = Date.now() + 2600;
        openObjectSheet(obj.id);
        return;
      }
    }
    /* Klepnutí na podlahu: vybraná postavička tam dojde. */
    const sim = selected();
    if (sim && !sim.hidden && sim.stage !== "baby") {
      const tx = C.clamp(x, 3, 97), ty = C.clamp(y, 3, 88);
      if (queueAction(sim, moveItem(tx, ty))) toast("👣 " + sim.name + " jde na označené místo");
    }
  });
  function openNeighborSheet() {
    const n = state.neighbor;
    if (!n) return;
    const actor = selected();
    let html = "<p class=\"muted\">Soused na návštěvě. Vztah: <b>" + n.relation + "</b>. Akce dělá " + esc(actor.name) + ".</p>";
    html += "<div class=\"action-grid\">" +
      "<button type=\"button\" class=\"action-btn\" data-neighbor=\"talk\"><span class=\"aicon\">💬</span><span>Povídat si<small>společnost +</small></span></button>" +
      "<button type=\"button\" class=\"action-btn\" data-neighbor=\"joke\"><span class=\"aicon\">😂</span><span>Říct vtip<small>zábava +</small></span></button>" +
      "<button type=\"button\" class=\"action-btn wide\" data-neighbor=\"leave\"><span class=\"aicon\">👋</span><span>Rozloučit se<small>soused půjde domů</small></span></button></div>";
    openSheet("neighbor", "☕ " + n.name, html);
    setActiveTab("home");
  }
  $("sheetBody").addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-neighbor]");
    if (!btn || !btn.dataset.neighbor || !state.neighbor) return;
    const actor = selected();
    if (btn.dataset.neighbor === "leave") {
      state.neighbor.until = state.totalMinutes;
      toast("👋 " + state.neighbor.name + " se loučí");
    } else {
      const a = C.SOCIAL_ACTIONS[btn.dataset.neighbor];
      C.applyNeedEffects(actor, a.effects);
      state.neighbor.relation = C.clamp(state.neighbor.relation + a.relation, -100, 100);
      bubble(state.neighbor, a.icon, 25);
      bubble(actor, a.icon, 25);
      const wishReward = C.progressWish(actor, btn.dataset.neighbor);
      if (wishReward) { state.money += wishReward; toast("🎁 Přání splněno! +" + fmtMoney(wishReward)); actor.wish = C.makeWish(Math.random); }
      updateSimBar(true);
    }
    closeSheet();
  });

  /* ================= Kompletní edice v2: panely ================= */
  let catalogQuery = "", catalogCat = "vse", cityQuery = "", recipeQuery = "";
  function normText(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function v2btn(action, label, attrs, cls) {
    return "<button type=\"button\" class=\"" + (cls || "chip-btn") + "\" data-v2=\"" + action + "\" " + (attrs || "") + ">" + label + "</button>";
  }
  function queueMeta(sim, actionId, objectId, meta, label, icon) {
    const item = actionItem(actionId, objectId);
    item.meta = meta; if (label) item.label = label; if (icon) item.icon = icon;
    return queueAction(sim, item);
  }

  function openCitySheet() {
    const sim = selected();
    let html = "<p class=\"muted\">Výlet dělá <b>" + esc(sim.name) + "</b>. Cestování trvá herní čas, stojí peníze, trénuje dovednost a může přinést nález do sbírky.</p>";
    html += "<div class=\"search-row\"><input type=\"text\" id=\"citySearch\" placeholder=\"🔎 Hledat místo…\" value=\"" + esc(cityQuery) + "\"></div>";
    const places = D.PLACES.filter(pl => normText(pl.label).includes(normText(cityQuery)));
    html += "<h3>🌆 Místa a světy (" + places.length + "/" + D.PLACES.length + ")</h3><div class=\"shop-grid\">";
    for (const pl of places) {
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + pl.icon + "</span><b>" + esc(pl.label) + "</b>" +
        "<span class=\"sdesc\">" + esc(pl.desc) + "</span><span class=\"sprice\">" + fmtMoney(pl.cost) + " · " + pl.hours + " h</span>" +
        v2btn("travel", "🧳 Vyrazit", "data-place=\"" + pl.id + "\"", "buy-btn") + "</div>";
    }
    html += "</div><h3>🏘️ Sousedské domácnosti (" + D.NPC_FAMILIES.length + ")</h3>";
    for (const fam of D.NPC_FAMILIES) {
      const rel = state.npcRelations[fam.id] || 0;
      html += "<div class=\"card\"><div class=\"card-head\"><span class=\"face\">" + fam.icon + "</span><div><b>" + esc(fam.label) +
        "</b><div class=\"sub\">" + fam.members + " členové · " + esc(fam.trait) + " · vztah " + rel + "</div></div></div>" +
        "<div class=\"chip-row\">" + v2btn("visit-npc", "☕ Navštívit", "data-npc=\"" + fam.id + "\"") +
        v2btn("invite-npc", "🏠 Pozvat domů", "data-npc=\"" + fam.id + "\"") + "</div></div>";
    }
    html += "<h3>🎉 Večírky a události</h3><div class=\"shop-grid\">";
    for (const party of D.PARTIES) {
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + party.icon + "</span><b>" + esc(party.label) + "</b>" +
        "<span class=\"sprice\">" + fmtMoney(party.cost) + "</span>" +
        v2btn("party", "🎉 Uspořádat", "data-party=\"" + party.id + "\"", "buy-btn") + "</div>";
    }
    html += "</div>";
    openSheet("city", "🌆 Město a světy", html);
    setActiveTab("city");
  }

  function openPetsSheet() {
    let html = "<p class=\"muted\">Peníze: <b>" + fmtMoney(state.money) + "</b> · Mazlíčci doma: <b>" +
      state.pets.length + "/" + C.PET_LIMIT + "</b>. Nejdřív napiš jméno a vyber barvu srsti, pak klepni na Koupit.</p>";
    if (state.pets.length) {
      html += state.pets.map(pet => "<p>" + C.PET_TYPES[pet.type].icon + " <b>" + esc(pet.name) + "</b> · " +
        C.PET_TYPES[pet.type].label + " · nálada " + C.moodLabel(C.petMood(pet)) + "</p>").join("");
    }
    html += "<label class=\"field\" for=\"petName\">Jméno mazlíčka</label>" +
      "<div class=\"pet-form\"><input type=\"text\" id=\"petName\" maxlength=\"20\" placeholder=\"Jméno (nebo nech prázdné)\"></div>";
    html += "<label class=\"field\">Barva srsti</label><div class=\"swatches\">" +
      PET_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === petDraftColor ? " sel" : "") +
        "\" data-petcolor=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Srst\"></button>").join("") + "</div>";
    html += "<div class=\"shop-grid\">";
    for (const typeId of Object.keys(C.PET_TYPES)) {
      const t = C.PET_TYPES[typeId];
      const full = state.pets.length >= C.PET_LIMIT;
      const disabled = full || state.money < t.price;
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + t.icon + "</span><b>" + t.label + "</b>" +
        "<span class=\"sdesc\">Vlastní potřeby, vztahy a péče" + (typeId === "horse" ? ", jízda na koni" : "") + ".</span>" +
        "<span class=\"sprice\">" + fmtMoney(t.price) + "</span>" +
        "<button type=\"button\" class=\"buy-btn\" data-buypet=\"" + typeId + "\"" + (disabled ? " disabled" : "") + ">" +
        (full ? "Plná domácnost" : state.money < t.price ? "Málo peněz" : "Koupit") + "</button></div>";
    }
    html += "</div><p class=\"muted\">Po koupi se mazlíček objeví v domě a v portrétech dole. Klepnutím na něj mu zadáš péči.</p>";
    openSheet("pets", "🐾 Koupit mazlíčka", html);
    setActiveTab("people");
  }

  function openBuildSheet() {
    let html = "<p class=\"muted\">Peníze: <b>" + fmtMoney(state.money) + "</b> · Pohodlí domu: <b>" + C.houseComfort(state) +
      "</b> · Denní účty: " + fmtMoney(C.dailyBills(state.owned, state)) + "</p>";
    html += "<h3>🏗️ Stavba domu</h3>";
    for (const group of D.BUILD_GROUPS) {
      const current = group.options.find(o => o.id === state.house[group.id]);
      html += "<details class=\"card\"><summary>" + esc(group.label) + ": " + (current ? current.icon + " " + esc(current.label) : "—") + "</summary><div class=\"chip-row\">";
      for (const opt of group.options) {
        const active = state.house[group.id] === opt.id;
        html += v2btn("build", opt.icon + " " + esc(opt.label) + (active ? " ✓" : " · " + fmtMoney(opt.price)),
          "data-group=\"" + group.id + "\" data-option=\"" + opt.id + "\"" + (active || state.money < opt.price ? " disabled" : ""));
      }
      html += "</div></details>";
    }
    html += "<h3>🛋️ Katalog (" + D.CATALOG.length + " položek, " + D.CATALOG_CATEGORIES.length + " kategorií)</h3>";
    html += "<div class=\"search-row\"><input type=\"text\" id=\"catalogSearch\" placeholder=\"🔎 Hledat nábytek…\" value=\"" + esc(catalogQuery) + "\">" +
      "<select id=\"catalogCat\"><option value=\"vse\">Všechny kategorie</option>" +
      D.CATALOG_CATEGORIES.map(c => "<option value=\"" + c.id + "\"" + (catalogCat === c.id ? " selected" : "") + ">" +
        c.icon + " " + esc(c.label) + "</option>").join("") + "</select></div>";
    const items = D.CATALOG.filter(it =>
      (catalogCat === "vse" || it.category === catalogCat) &&
      normText(it.label + " " + it.categoryLabel).includes(normText(catalogQuery)));
    html += "<p class=\"progress-note\">Zobrazeno " + Math.min(items.length, 80) + " z " + items.length + " položek. Koupená věc se umístí do domu, jde použít, přesunout, otočit i prodat.</p>";
    html += "<div class=\"shop-grid\">";
    for (const item of items.slice(0, 80)) {
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + item.icon + "</span><b>" + esc(item.label) + "</b>" +
        "<span class=\"sdesc\">" + esc(item.categoryLabel) + " · pohodlí " + item.comfort + "/10 · " + esc(item.quality) + " provedení</span>" +
        "<span class=\"sprice\">" + fmtMoney(item.price) + "</span>" +
        v2btn("buy-catalog", "Koupit a umístit", "data-item=\"" + item.id + "\"" + (state.money < item.price ? " disabled" : ""), "buy-btn") +
        v2btn("detail", "ℹ️ Detail", "data-item=\"" + item.id + "\"", "buy-btn sell") +
        "<span class=\"sdesc\" id=\"detail-" + item.id + "\" hidden>" + esc(item.desc) + " Účinek +" + item.effect +
        " na potřebu, trénuje " + esc((C.SKILLS[item.skill] || {}).label || item.skill) + ".</span></div>";
    }
    html += "</div>";
    if (state.placed.length) {
      html += "<h3>🏠 Umístěné věci (" + state.placed.length + ")</h3>";
      for (const placed of state.placed) {
        const item = C.catalogItem(placed.itemId);
        if (!item) continue;
        html += "<div class=\"card\"><b>" + item.icon + " " + esc(item.label) + "</b><div class=\"sub\">Místnost: " + esc(placed.room) +
          " · otočení " + (placed.rot || 0) + "°</div><div class=\"chip-row\">" +
          v2btn("use-placed", "▶ Použít", "data-uid=\"" + placed.uid + "\"") +
          v2btn("move-placed", "↔ Přesunout", "data-uid=\"" + placed.uid + "\"") +
          v2btn("rotate-placed", "🔄 Otočit", "data-uid=\"" + placed.uid + "\"") +
          v2btn("sell-placed", "💰 Prodat " + fmtMoney(C.sellPrice(item)), "data-uid=\"" + placed.uid + "\"") +
          "</div></div>";
      }
    }
    html += "<h3>🐾 Mazlíčci (" + state.pets.length + "/" + C.PET_LIMIT + ")</h3>";
    html += "<div class=\"pet-form\"><input type=\"text\" id=\"petName\" maxlength=\"20\" placeholder=\"Jméno mazlíčka (nebo nech prázdné)\"></div>";
    html += "<label class=\"field\">Barva srsti</label><div class=\"swatches\">" +
      PET_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === petDraftColor ? " sel" : "") +
        "\" data-petcolor=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Srst " + c + "\"></button>").join("") + "</div>";
    html += "<div class=\"shop-grid\">";
    for (const typeId of Object.keys(C.PET_TYPES)) {
      const t = C.PET_TYPES[typeId];
      const disabled = state.pets.length >= C.PET_LIMIT || state.money < t.price;
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + t.icon + "</span><b>" + t.label + "</b>" +
        "<span class=\"sdesc\">Vlastní potřeby, vztahy, péče" + (typeId === "horse" ? ", jízda na koni" : "") + ".</span>" +
        "<span class=\"sprice\">" + fmtMoney(t.price) + "</span>" +
        "<button type=\"button\" class=\"buy-btn\" data-buypet=\"" + typeId + "\"" + (disabled ? " disabled" : "") + ">Koupit</button></div>";
    }
    html += "</div><h3>⭐ Vylepšení z v1</h3><div class=\"shop-grid\">";
    for (const item of C.SHOP_ITEMS) {
      const owned = !!state.owned[item.id];
      html += "<div class=\"shop-item\"><span class=\"sicon\">" + item.icon + "</span>" +
        (owned ? "<span class=\"owned-tag\">✓ Doma</span>" : "") + "<b>" + item.label + "</b>" +
        "<span class=\"sdesc\">" + item.desc + "</span><span class=\"sprice\">" + fmtMoney(item.price) + "</span>" +
        (owned ? "<button type=\"button\" class=\"buy-btn sell\" data-sell=\"" + item.id + "\">Prodat za " + fmtMoney(C.sellPrice(item)) + "</button>"
          : "<button type=\"button\" class=\"buy-btn\" data-buy=\"" + item.id + "\"" + (state.money < item.price ? " disabled" : "") + ">Koupit</button>") + "</div>";
    }
    html += "</div>";
    openSheet("build", "🛋️ Stavba a obchod", html);
    setActiveTab("build");
  }
  function openShopSheet() { openBuildSheet(); }

  function openPlacedSheet(uidValue) {
    const placed = state.placed.find(p => p.uid === uidValue);
    if (!placed) return;
    const item = C.catalogItem(placed.itemId);
    if (!item) return;
    let html = "<p>" + item.icon + " <b>" + esc(item.label) + "</b></p><p class=\"muted\">" + esc(item.desc) +
      " Pohodlí " + item.comfort + "/10, účinek +" + item.effect + ".</p><div class=\"chip-row\">" +
      v2btn("use-placed", "▶ Použít (" + esc(selected().name) + ")", "data-uid=\"" + placed.uid + "\"") +
      v2btn("move-placed", "↔ Přesunout", "data-uid=\"" + placed.uid + "\"") +
      v2btn("rotate-placed", "🔄 Otočit", "data-uid=\"" + placed.uid + "\"") +
      v2btn("sell-placed", "💰 Prodat " + fmtMoney(C.sellPrice(item)), "data-uid=\"" + placed.uid + "\"") + "</div>";
    openSheet("placed", item.icon + " " + item.label, html, uidValue);
    setActiveTab("home");
  }

  function skillRowsHtml(sim, limit) {
    const entries = Object.keys(C.SKILLS).map(key => [key, C.skillLevel(sim.skills[key] || 0)])
      .sort((a, b) => b[1] - a[1]);
    const shown = limit ? entries.slice(0, limit) : entries;
    return "<div class=\"skill-grid\">" + shown.map(([key, lvl]) =>
      "<div><div class=\"skill-head\"><span>" + C.SKILLS[key].icon + " " + C.SKILLS[key].label +
      "</span><span>" + lvl + "/10</span></div><div class=\"bar\"><div class=\"fill\" style=\"width:" + lvl * 10 + "%\"></div></div></div>").join("") + "</div>";
  }

  function openPeopleSheet() {
    const actor = selected();
    let html = "<p class=\"muted\">Akce dělá vybraná postavička <b>" + esc(actor.name) + "</b>. Domácnost " +
      state.sims.length + "/" + C.HOUSEHOLD_LIMIT + " · Generace " + state.generation + " · Legacy body " + state.legacyPoints + "</p>";
    html += "<button type=\"button\" class=\"big-btn\" data-open-pets=\"1\">🐾 Koupit mazlíčka (pes 4 500 Kč · kočka 3 200 Kč)</button>";
    for (const sim of state.sims) {
      const asp = D.ASPIRATIONS.find(a => a.id === sim.aspiration);
      html += "<div class=\"card\"><div class=\"card-head\"><span class=\"face\">" + faceOf(sim) + "</span><div><b>" + esc(sim.name) +
        "</b>" + (sim.pregnant ? " 🤰" : "") + (sim.married ? " 💒" : sim.partnerId ? " 💞" : "") +
        "<div class=\"sub\">" + C.stageLabel(sim.stage) + " · věk " + sim.ageDays + " dní · " + C.emotionOf(sim) +
        (C.isAdultStage(sim.stage) ? " · " + (sim.retired ? "Důchod" : C.jobOf(sim).label + " (" + C.CAREER_TITLES[sim.careerLevel] + ")") : "") +
        (sim.degree ? " · 🎓 titul" : "") + (sim.university ? " · 🎓 studuje " + sim.university.progress + "/8" : "") +
        "</div><div class=\"sub\">Vlastnosti: " + sim.traits.map(t => esc(C.TRAITS[t].label)).join(", ") +
        (asp ? " · Aspirace: " + asp.icon + " " + esc(asp.label) + " (milník " + sim.aspirationMilestone + "/4)" : "") +
        " · Sláva " + Math.round(sim.fame) + " · Pověst " + Math.round(sim.reputation) + "</div></div>" +
        "<button type=\"button\" class=\"chip-btn card-edit\" data-edit=\"" + sim.id + "\">✏️ Upravit</button></div>";
      if (sim.wish) html += "<p>🎁 Přání: " + sim.wish.icon + " " + esc(sim.wish.label) + " (" + sim.wish.progress + "/" + sim.wish.target + ")</p>";
      if (sim.stage !== "baby") {
        html += skillRowsHtml(sim, 6);
        html += "<details><summary>Všechny dovednosti (" + D.SKILLS2.length + ")</summary>" + skillRowsHtml(sim, 0) + "</details>";
      }
      for (const other of state.sims) {
        if (other.id === sim.id) continue;
        const rel = C.getRelation(state, sim.id, other.id);
        const rom = C.getRomance(state, sim.id, other.id);
        html += "<div class=\"rel-row\"><span class=\"who\">" + esc(sim.name) + " ↔ " + esc(other.name) + "</span>" +
          relationBarHtml(rel) + "<span class=\"rel-val\">💬" + rel + " 💘" + rom + "</span></div>";
      }
      html += socialButtonsHtml(actor, sim);
      html += familyButtonsHtml(actor, sim);
      if (actor.id !== sim.id && actor.stage !== "baby" && sim.stage !== "baby") {
        html += "<div class=\"search-row\"><select id=\"social2-" + sim.id + "\">" +
          D.SOCIAL2.map(i => "<option value=\"" + i.id + "\">" + i.icon + " " + esc(i.categoryLabel) + ": " + esc(i.label) + "</option>").join("") +
          "</select>" + v2btn("social2", "▶ Udělat", "data-target=\"" + sim.id + "\"") + "</div>";
      }
      html += "<div class=\"chip-row\">";
      if (["youngAdult", "adult"].includes(sim.stage) && !sim.retired) html += "<button type=\"button\" class=\"chip-btn\" data-work=\"" + sim.id + "\">💼 Práce</button>";
      if (["child", "teen"].includes(sim.stage)) html += "<button type=\"button\" class=\"chip-btn\" data-school=\"" + sim.id + "\">🎒 Škola</button>";
      if (!sim.university && !sim.degree) html += v2btn("university", "🎓 Univerzita 6 000 Kč", "data-sim=\"" + sim.id + "\"");
      if (C.isAdultStage(sim.stage) && !sim.retired) html += v2btn("retire", "🧓 Důchod", "data-sim=\"" + sim.id + "\"");
      html += "<button type=\"button\" class=\"chip-btn\" data-select=\"" + sim.id + "\">👆 Vybrat</button>";
      if (state.sims.length > 1) html += v2btn("remove-sim", "🚪 Odstěhovat", "data-sim=\"" + sim.id + "\"");
      html += "</div>";
      html += "<div class=\"search-row\"><select id=\"club-" + sim.id + "\">" +
        D.CLUBS.map(c => "<option value=\"" + c.id + "\">" + c.icon + " " + esc(c.label) + " · " + fmtMoney(c.fee) + "</option>").join("") +
        "</select>" + v2btn("join-club", "🎉 Vstoupit do klubu", "data-sim=\"" + sim.id + "\"") + "</div>";
      if (state.settings.occult !== false) {
        html += "<div class=\"search-row\"><select id=\"occult-" + sim.id + "\">" +
          D.OCCULTS.map(o => "<option value=\"" + o.id + "\"" + (sim.occult === o.id ? " selected" : "") + ">" + o.icon + " " + esc(o.label) + "</option>").join("") +
          "</select>" + v2btn("transform", "🔮 Proměnit", "data-sim=\"" + sim.id + "\"") + "</div>";
        html += "<div class=\"search-row\"><select id=\"spell-" + sim.id + "\">" +
          D.SPELLS.map(sp => "<option value=\"" + sp.id + "\">" + sp.icon + " " + esc(sp.label) + " · " + fmtMoney(sp.cost) + "</option>").join("") +
          "</select>" + v2btn("cast", "🪄 Kouzlit", "data-sim=\"" + sim.id + "\"") + "</div>";
      }
      html += "</div>";
    }
    if (state.pets.length) {
      html += "<h3>🐾 Mazlíčci</h3>";
      for (const pet of state.pets) {
        html += "<div class=\"card\"><b>" + C.PET_TYPES[pet.type].icon + " " + esc(pet.name) + "</b><div class=\"sub\">" +
          C.PET_TYPES[pet.type].label + " · nálada " + C.moodLabel(C.petMood(pet)) + "</div>" +
          "<div class=\"chip-row\"><button type=\"button\" class=\"chip-btn\" data-petopen=\"" + pet.id + "\">🐾 Akce s mazlíčkem</button></div></div>";
      }
    }
    const tree = C.familyTree(state);
    html += "<h3>🌳 Rodokmen · generace " + tree.generation + " · legacy " + tree.legacyPoints + " bodů</h3>";
    html += tree.rows.map(r => "<p>" + esc(r.name) + " (" + esc(r.stage) + ")" +
      (r.parents.length ? " · rodiče: " + r.parents.map(esc).join(", ") : "") +
      (r.partner ? " · partner: " + esc(r.partner) : "") + "</p>").join("");
    if (tree.deceased.length) html += "<p class=\"muted\">🕯️ Vzpomínáme: " + tree.deceased.map(d => esc(d.name)).join(", ") + "</p>";
    html += "<h3>➕ Vytvořit člena domácnosti (CAS)</h3>";
    html += "<label class=\"field\">Jméno</label><input type=\"text\" id=\"casName\" maxlength=\"20\" placeholder=\"Jméno\">";
    html += "<label class=\"field\">Věková fáze</label><select id=\"casStage\">" +
      D.AGE_STAGES.map(s => "<option value=\"" + s.id + "\">" + s.icon + " " + s.label + "</option>").join("") + "</select>";
    for (let i = 1; i <= 3; i++) {
      html += "<label class=\"field\">Vlastnost " + i + "</label><select id=\"casTrait" + i + "\">" +
        Object.keys(C.TRAITS).map(t => "<option value=\"" + t + "\">" + esc(C.TRAITS[t].label) + " – " + esc(C.TRAITS[t].desc) + "</option>").join("") + "</select>";
    }
    html += "<label class=\"field\">Životní cíl</label><select id=\"casAspiration\">" +
      D.ASPIRATIONS.map(a => "<option value=\"" + a.id + "\">" + a.icon + " " + esc(a.label) + "</option>").join("") + "</select>";
    html += "<label class=\"field\">Účes / hlas / chůze / strach</label><div class=\"search-row\">" +
      "<select id=\"casHairStyle\">" + D.HAIR_STYLES.map(h => "<option>" + h + "</option>").join("") + "</select>" +
      "<select id=\"casVoice\">" + D.VOICES.map(v => "<option>" + v + "</option>").join("") + "</select>" +
      "<select id=\"casWalk\">" + D.WALKS.map(w => "<option>" + w + "</option>").join("") + "</select>" +
      "<select id=\"casFear\">" + D.FEARS.map(f => "<option>" + f + "</option>").join("") + "</select></div>";
    html += v2btn("add-sim", "➕ Přidat do domácnosti", "", "big-btn");
    html += "<div class=\"chip-row\"><button type=\"button\" class=\"chip-btn\" data-invite=\"1\">☕ Pozvat souseda</button>" +
      "<button type=\"button\" class=\"chip-btn\" data-adopt=\"1\">💛 Adoptovat miminko (3 000 Kč)</button></div>";
    openSheet("people", "👥 Lidé, rodina a CAS", html);
    setActiveTab("people");
  }

  function openEditSheet(simId) {
    const sim = simById(simId);
    if (!sim) return;
    editDraft = { id: sim.id, hair: sim.hair, clothes: sim.clothes, skin: sim.skin };
    let html = "<label class=\"field\">Jméno</label><input type=\"text\" id=\"editName\" maxlength=\"20\" value=\"" + esc(sim.name) + "\">";
    html += "<label class=\"field\">Pleť</label><div class=\"swatches\">" +
      D.SKIN_TONES.map(c => "<button type=\"button\" class=\"swatch" + (c === sim.skin ? " sel" : "") +
        "\" data-v2=\"skin\" data-color=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Pleť\"></button>").join("") + "</div>";
    html += "<label class=\"field\">Barva vlasů</label><div class=\"swatches\">" +
      HAIR_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === sim.hair ? " sel" : "") +
        "\" data-hair=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Vlasy\"></button>").join("") + "</div>";
    html += "<label class=\"field\">Účes</label><select id=\"editHairStyle\">" +
      D.HAIR_STYLES.map(h => "<option" + (h === sim.hairStyle ? " selected" : "") + ">" + h + "</option>").join("") + "</select>";
    for (const cat of D.OUTFIT_CATS) {
      html += "<label class=\"field\">Oblečení: " + D.OUTFIT_LABELS[cat] + "</label><div class=\"swatches\">" +
        CLOTHES_COLORS.map(c => "<button type=\"button\" class=\"swatch" + (c === sim.outfits[cat] ? " sel" : "") +
          "\" data-v2=\"outfit\" data-cat=\"" + cat + "\" data-color=\"" + c + "\" style=\"background:" + c + "\" aria-label=\"Oblečení\"></button>").join("") + "</div>";
    }
    html += "<label class=\"field\">Právě nosí</label><select id=\"editOutfit\">" +
      D.OUTFIT_CATS.map(cat => "<option value=\"" + cat + "\"" + (cat === sim.outfit ? " selected" : "") + ">" + D.OUTFIT_LABELS[cat] + "</option>").join("") + "</select>";
    for (let i = 0; i < 3; i++) {
      html += "<label class=\"field\">Vlastnost " + (i + 1) + "</label><select id=\"editTrait" + i + "\">" +
        Object.keys(C.TRAITS).map(t => "<option value=\"" + t + "\"" + (sim.traits[i] === t ? " selected" : "") + ">" +
          esc(C.TRAITS[t].label) + " – " + esc(C.TRAITS[t].desc) + "</option>").join("") + "</select>";
    }
    html += "<label class=\"field\">Životní cíl</label><select id=\"editAspiration\">" +
      D.ASPIRATIONS.map(a => "<option value=\"" + a.id + "\"" + (a.id === sim.aspiration ? " selected" : "") + ">" + a.icon + " " + esc(a.label) + "</option>").join("") + "</select>";
    html += "<div class=\"search-row\"><select id=\"editVoice\">" + D.VOICES.map(v => "<option" + (v === sim.voice ? " selected" : "") + ">" + v + "</option>").join("") + "</select>" +
      "<select id=\"editWalk\">" + D.WALKS.map(w => "<option" + (w === sim.walk ? " selected" : "") + ">" + w + "</option>").join("") + "</select>" +
      "<select id=\"editFear\">" + D.FEARS.map(f => "<option" + (f === sim.fear ? " selected" : "") + ">" + f + "</option>").join("") + "</select></div>";
    for (const kind of Object.keys(D.LIKES)) {
      html += "<label class=\"field\">Oblíbené: " + kind + "</label><select id=\"like-" + kind + "\">" +
        D.LIKES[kind].map(v => "<option" + ((sim.likes || {})[kind] === v ? " selected" : "") + ">" + v + "</option>").join("") + "</select>";
    }
    if (C.isAdultStage(sim.stage)) {
      html += "<label class=\"field\">Kariéra (" + D.CAREERS.length + " drah)</label><select id=\"editJob\">" +
        C.JOBS.map(job => "<option value=\"" + job.id + "\"" + (job.id === sim.job ? " selected" : "") + ">" +
          esc(job.label) + " · " + fmtMoney(job.basePay) + "/směna · " + esc(C.SKILLS[job.skill].label) + "</option>").join("") + "</select>";
    }
    html += v2btn("save-edit2", "💾 Uložit postavičku", "data-sim=\"" + sim.id + "\"", "big-btn");
    html += "<button type=\"button\" class=\"big-btn secondary\" data-back-people=\"1\">← Zpět na Lidé</button>";
    openSheet("edit", "✏️ CAS: " + sim.name, html, simId);
    setActiveTab("people");
  }

  function openDiarySheet() {
    const c = clock();
    let html = "<h3>📅 Kalendář a tradice</h3><p>" + C.seasonOf(c.day).icon + " " + C.seasonOf(c.day).label +
      " · " + C.weatherOf(c.day).icon + " " + C.weatherOf(c.day).label + " · Den " + c.day + " (" + C.dayName(c.day) + ")" +
      " · Termostat " + state.house.thermostat + " °C</p>";
    const upcoming = [];
    for (let d = c.day; d < c.day + 28; d++) {
      const holiday = C.holidayOf(d);
      if (holiday) upcoming.push("Den " + d + ": " + holiday.icon + " " + holiday.label);
      for (const sim of state.sims) {
        if (C.dayOfYear(d) === sim.birthday && d > sim.bornDay) upcoming.push("Den " + d + ": 🎂 Narozeniny – " + sim.name);
        if (sim.pregnant && Math.floor(sim.pregnant.dueAt / 1440) + 1 === d) upcoming.push("Den " + d + ": 👶 Termín porodu – " + sim.name);
      }
    }
    html += upcoming.slice(0, 14).map(u => "<p>" + esc(u) + "</p>").join("") || "<p class=\"muted\">Nic zvláštního.</p>";
    html += "<h3>🏆 Úspěchy " + state.achievements.length + "/" + D.ACHIEVEMENTS.length + "</h3><p>" +
      D.ACHIEVEMENTS.map(a => "<span class=\"tag\">" + (state.achievements.includes(a.id) ? "✓ " : "") + esc(a.label) + "</span>").join("") + "</p>";
    html += "<h3>🎯 Výzvy a scénáře</h3><div class=\"search-row\"><select id=\"challengeSel\">" +
      D.CHALLENGES.map(ch => "<option value=\"" + ch.id + "\"" + (state.challenge === ch.id ? " selected" : "") + ">" +
        ch.icon + " " + esc(ch.label) + " – " + esc(ch.desc) + "</option>").join("") + "</select>" +
      v2btn("challenge", "🎯 Vybrat výzvu", "") + "</div>";
    html += "<h3>🍽️ Recepty (" + D.RECIPES.length + ") a lednice</h3>";
    html += "<p class=\"muted\">Suroviny: " + D.INGREDIENTS.map(i => i.icon + " " + esc(i.label) + " ×" + state.pantry[i.id]).join(" · ") + "</p>";
    html += "<div class=\"chip-row\">" + D.INGREDIENTS.map(i =>
      v2btn("buy-ingredient", i.icon + " " + esc(i.label) + " " + fmtMoney(i.price), "data-ing=\"" + i.id + "\"")).join("") + "</div>";
    html += "<div class=\"search-row\"><input type=\"text\" id=\"recipeSearch\" placeholder=\"🔎 Hledat recept…\" value=\"" + esc(recipeQuery) + "\"></div>";
    const recipes = D.RECIPES.filter(r => normText(r.label).includes(normText(recipeQuery)));
    html += "<div class=\"action-grid\">" + recipes.slice(0, 36).map(r =>
      "<button type=\"button\" class=\"action-btn\" data-v2=\"recipe\" data-recipe=\"" + r.id + "\"><span class=\"aicon\">" + r.icon +
      "</span><span>" + esc(r.label) + "<small>" + esc(r.course) + " · " + fmtMoney(r.price) + " · vaření " + r.skillReq + "+</small></span></button>").join("") + "</div>";
    html += "<h3>🌱 Zahrada (" + D.PLANTS.length + " rostlin, záhonů " + state.gardenPlots.length + "/12)</h3>";
    for (const plot of state.gardenPlots) {
      const plant = D.PLANTS.find(pl => pl.id === plot.plantId);
      html += "<p>" + (plant ? plant.icon + " " + esc(plant.label) : "?") + " · hotovo den " + plot.readyDay + " " +
        v2btn("harvest", "🧺 Sklidit", "data-plot=\"" + plot.uid + "\"") + "</p>";
    }
    html += "<div class=\"chip-row\">" + D.PLANTS.map(pl =>
      v2btn("plant", pl.icon + " " + esc(pl.label) + " " + fmtMoney(pl.seedPrice), "data-plant=\"" + pl.id + "\"")).join("") + "</div>";
    html += "<h3>💎 Sbírka " + state.collection.length + "/" + D.COLLECTIBLES.length + "</h3>";
    if (!state.collection.length) html += "<p class=\"muted\">Zatím prázdná. Jezdi na výlety, rybař a hledej poklady.</p>";
    for (const id of state.collection) {
      const item = D.COLLECTIBLES.find(x => x.id === id);
      if (item) html += "<p>" + item.icon + " <b>" + esc(item.label) + "</b> · " + esc(item.categoryLabel) + " · " + esc(item.rarity) +
        " · " + fmtMoney(item.value) + " " + v2btn("sell-collectible", "💰 Prodat", "data-item=\"" + item.id + "\"") + "</p>";
    }
    html += "<div class=\"chip-row\">" + v2btn("find-collectible", "🔎 Hledat poklad v okolí", "") + "</div>";
    if (state.memories.length) {
      html += "<h3>📸 Vzpomínky a fotky</h3>" + state.memories.slice(0, 20).map(m => "<p>" + esc(m) + "</p>").join("");
    }
    html += "<h3>📖 Deník domácnosti</h3>";
    html += state.diary.map(entry =>
      "<div class=\"diary-entry\"><span class=\"when\">Den " + entry.day + "<br>" + esc(entry.time) + "</span><span>" +
      esc(entry.text) + "</span></div>").join("") || "<p class=\"muted\">Zatím prázdný.</p>";
    openSheet("diary", "📖 Příběhy, deník a sbírky", html);
    setActiveTab("diary");
  }

  function openSettingsSheet() {
    const sim = selected();
    let html = "<h3>🎮 Hra a statistiky</h3><p>Životíci v" + C.VERSION + " kompletní edice · katalog " + D.CATALOG.length +
      " · událostí " + C.EVENTS.length + " · receptů " + D.RECIPES.length + " · míst " + D.PLACES.length + "</p>";
    html += "<p class=\"muted\">Akcí " + state.stats.actionsDone + " · směn " + state.stats.shiftsDone +
      " · výletů " + state.stats.travels + " · večírků " + state.stats.parties + " · zakázek " + state.stats.gigs +
      " · sklizní " + state.stats.harvests + " · nálezů " + state.stats.finds + " · kouzel " + state.stats.spells + "</p>";
    html += "<p><label><input type=\"checkbox\" id=\"autonomyToggle\"" + (state.autonomy !== false ? " checked" : "") + "> Autonomie postaviček</label></p>";
    html += "<p><label><input type=\"checkbox\" id=\"occultToggle\"" + (state.settings.occult !== false ? " checked" : "") + "> Nadpřirozeno (upíři, vlkodlaci, magie…)</label></p>";
    html += "<p><label><input type=\"checkbox\" id=\"agingToggle\"" + (state.settings.aging !== false ? " checked" : "") + "> Stárnutí a životní cyklus</label></p>";
    html += "<label class=\"field\">Termostat: <span id=\"thermoVal\">" + state.house.thermostat + "</span> °C (ovlivňuje účty)</label>" +
      "<input type=\"range\" id=\"thermostat\" min=\"16\" max=\"28\" step=\"1\" value=\"" + state.house.thermostat + "\" style=\"width:100%\">";
    html += "<h3>🧾 Brigády a freelance</h3><div class=\"chip-row\">" +
      D.GIGS.map(g => v2btn("gig", g.icon + " " + esc(g.label) + " · " + fmtMoney(g.pay), "data-gig=\"" + g.id + "\"")).join("") + "</div>";
    html += "<h3>🏪 Vlastní podnik / restaurace</h3>";
    if (state.business) {
      html += "<p>" + state.business.icon + " <b>" + esc(state.business.label) + "</b> · úroveň " + state.business.level +
        " · zaměstnanci " + state.business.employees + " · vyděláno " + fmtMoney(state.stats.businessEarned) + "</p>" +
        "<div class=\"chip-row\">" + v2btn("business", "👥 Přijmout zaměstnance 8 000 Kč", "data-action=\"employee\"") +
        v2btn("business", "⬆ Vylepšit podnik", "data-action=\"level\"") +
        v2btn("business", "💰 Prodat podnik", "data-action=\"sell\"") + "</div>";
    } else {
      html += "<div class=\"shop-grid\">" + D.BUSINESS_TYPES.map(b =>
        "<div class=\"shop-item\"><span class=\"sicon\">" + b.icon + "</span><b>" + esc(b.label) + "</b>" +
        "<span class=\"sprice\">" + fmtMoney(b.price) + "</span>" +
        v2btn("buy-business", "Koupit podnik", "data-business=\"" + b.id + "\"" + (state.money < b.price ? " disabled" : ""), "buy-btn") + "</div>").join("") + "</div>";
    }
    html += "<h3>🏦 Půjčka</h3><p>Zůstatek půjčky: <b>" + fmtMoney(state.loan.balance) + "</b>, denní splátka " + fmtMoney(state.loan.daily || 250) + "</p>" +
      "<div class=\"chip-row\">" + [5000, 10000, 25000, 50000].map(n =>
        v2btn("loan", "Půjčit " + fmtMoney(n), "data-amount=\"" + n + "\"")).join("") + "</div>";
    html += "<h3>🎩 Cheaty (vlastní kódy)</h3><p class=\"muted\">penize · potreby · dovednosti · slava · mladi</p>" +
      "<div class=\"search-row\"><input type=\"text\" id=\"cheatCode\" placeholder=\"Kód cheatu\">" +
      v2btn("cheat", "Použít cheat", "") + "</div>";
    html += "<div class=\"chip-row\"><button type=\"button\" class=\"chip-btn\" data-invite=\"1\">☕ Pozvat souseda</button>" +
      "<button type=\"button\" class=\"chip-btn\" data-adopt=\"1\">💛 Adoptovat miminko (3 000 Kč)</button></div>";
    html += "<h3>💾 Uložení</h3><p class=\"muted\">Autosave do prohlížeče, save z v1 se migruje na v2 bez ztráty domácnosti.</p>";
    html += "<textarea id=\"saveCode\" readonly>" + esc(exportCode()) + "</textarea>";
    html += "<button type=\"button\" class=\"big-btn secondary\" data-copy-save=\"1\">📋 Kopírovat kód uložení</button>";
    html += "<label class=\"field\">Načíst kód uložení</label><textarea id=\"importCode\" placeholder=\"Sem vlož kód…\"></textarea>" +
      "<button type=\"button\" class=\"big-btn secondary\" data-import-save=\"1\">📥 Načíst uložení</button>";
    html += "<h3>🏠 Nová hra</h3><button type=\"button\" class=\"big-btn danger\" data-new-game=\"1\">🗑️ Začít novou hru</button>";
    html += "<h3>ℹ️ Jak hrát</h3><p>Klepni na nábytek, postavičku, mazlíčka i umístěné věci. Město = výlety a večírky, " +
      "Stavba = katalog a dům, Příběhy = recepty, zahrada, sbírky a deník, Lidé = CAS, vztahy, kluby a nadpřirozeno.</p>";
    openSheet("settings", "⚙️ Více a nastavení", html);
    setActiveTab("settings");
    const toggle = $("autonomyToggle");
    if (toggle) toggle.onchange = () => { state.autonomy = toggle.checked; save(true); };
    const occ = $("occultToggle");
    if (occ) occ.onchange = () => { state.settings.occult = occ.checked; save(true); toast(occ.checked ? "🔮 Nadpřirozeno zapnuté" : "🧑 Nadpřirozeno vypnuté"); };
    const aging = $("agingToggle");
    if (aging) aging.onchange = () => { state.settings.aging = aging.checked; save(true); };
    const thermo = $("thermostat");
    if (thermo) thermo.oninput = () => {
      state.house.thermostat = Number(thermo.value);
      $("thermoVal").textContent = thermo.value;
      save(true);
    };
  }

  function afterV2(msg) {
    if (msg) toast(msg);
    C.checkAchievements(state);
    save(true); updateSimBar(true); refreshSheet();
  }
  $("sheetBody").addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-v2]");
    if (!btn || btn.disabled) return;
    const d = btn.dataset, sim = selected();
    const val = (id) => { const el = $(id); return el ? el.value : ""; };
    if (d.v2 === "travel") {
      const place = D.PLACES.find(p => p.id === d.place);
      if (place && queueMeta(sim, "travel", "frontdoor", { placeId: place.id, cost: place.cost, hours: place.hours },
        "Výlet: " + place.label, place.icon)) { toast(place.icon + " " + sim.name + " vyráží: " + place.label); closeSheet(); }
    } else if (d.v2 === "party") {
      const party = D.PARTIES.find(p => p.id === d.party);
      if (party && queueMeta(sim, "party", "table", { partyId: party.id, cost: party.cost, hours: 3 },
        party.label, party.icon)) { toast(party.icon + " Večírek se chystá"); closeSheet(); }
    } else if (d.v2 === "visit-npc" || d.v2 === "invite-npc") {
      const fam = D.NPC_FAMILIES.find(f => f.id === d.npc);
      if (fam) {
        state.npcRelations[fam.id] = C.clamp((state.npcRelations[fam.id] || 0) + 12, -100, 100);
        C.applyNeedEffects(sim, { social: 34, fun: 22, energy: -8 });
        C.addDiary(state, fam.icon + (d.v2 === "visit-npc" ? " Návštěva u " : " Na návštěvě byli ") + fam.label + ".");
        if (d.v2 === "invite-npc") inviteNeighbor();
        afterV2(fam.icon + " " + fam.label + ": vztah " + state.npcRelations[fam.id]);
      }
    } else if (d.v2 === "build") {
      const res = C.applyBuildOption(state, d.group, d.option);
      afterV2(res.ok ? res.option.icon + " " + res.option.label + " hotovo" : "⚠️ " + res.error);
    } else if (d.v2 === "buy-catalog") {
      const res = C.buyCatalogItem(state, d.item);
      if (res.ok) C.addDiary(state, "🛋️ Koupeno a umístěno: " + res.item.label + ".");
      afterV2(res.ok ? res.item.icon + " " + res.item.label + " je v domě" : "⚠️ " + res.error);
    } else if (d.v2 === "detail") {
      const el = $("detail-" + d.item);
      if (el) el.hidden = !el.hidden;
    } else if (d.v2 === "use-placed") {
      const res = C.usePlacedItem(state, sim, d.uid);
      afterV2(res.ok ? res.item.icon + " " + sim.name + " použil/a " + res.item.label : "⚠️ Nejde použít");
    } else if (d.v2 === "move-placed") {
      afterV2(C.movePlaced(state, d.uid).ok ? "↔ Věc přesunuta" : "⚠️ Není kam přesunout");
    } else if (d.v2 === "rotate-placed") {
      afterV2(C.rotatePlaced(state, d.uid).ok ? "🔄 Otočeno" : "⚠️ Nejde otočit");
    } else if (d.v2 === "sell-placed") {
      const res = C.sellPlaced(state, d.uid);
      afterV2(res.ok ? "💰 Prodáno za " + fmtMoney(res.price) : "⚠️ Nejde prodat");
    } else if (d.v2 === "social2") {
      const target = simById(d.target);
      const res = C.applySocial2(state, sim, target, val("social2-" + d.target));
      afterV2(res.ok ? res.interaction.icon + " " + res.interaction.label : "⚠️ Nejde");
    } else if (d.v2 === "add-sim") {
      const res = C.addSimCAS(state, {
        name: val("casName") || "Nový člen", stage: val("casStage"),
        traits: [val("casTrait1"), val("casTrait2"), val("casTrait3")],
        aspiration: val("casAspiration"), hairStyle: val("casHairStyle"),
        voice: val("casVoice"), walk: val("casWalk"), fear: val("casFear")
      });
      afterV2(res.ok ? "👋 Vítej, " + res.sim.name + "!" : "⚠️ " + res.error);
    } else if (d.v2 === "remove-sim") {
      if (btn.dataset.confirm) {
        const res = C.removeSim(state, d.sim);
        afterV2(res.ok ? "🚪 " + res.sim.name + " se odstěhoval/a" : "⚠️ " + res.error);
      } else { btn.dataset.confirm = "1"; btn.textContent = "⚠️ Opravdu odstěhovat?"; }
    } else if (d.v2 === "university") {
      const res = C.enrollUniversity(state, simById(d.sim));
      afterV2(res.ok ? "🎓 Přihlášeno na univerzitu" : "⚠️ " + res.error);
    } else if (d.v2 === "retire") {
      const s2 = simById(d.sim);
      if (s2) { s2.retired = true; C.addDiary(state, "🧓 " + s2.name + " odešel/odešla do důchodu."); }
      afterV2("🧓 Důchod nastaven");
    } else if (d.v2 === "join-club") {
      const res = C.joinClub(state, simById(d.sim), val("club-" + d.sim));
      afterV2(res.ok ? res.club.icon + " " + res.club.label : "⚠️ " + res.error);
    } else if (d.v2 === "transform") {
      const res = C.transformOccult(state, simById(d.sim), val("occult-" + d.sim));
      afterV2(res.ok ? "🔮 Proměna hotová" : "⚠️ " + (res.error || "Nejde"));
    } else if (d.v2 === "cast") {
      const res = C.castSpell(state, simById(d.sim), val("spell-" + d.sim));
      afterV2(res.ok ? res.spell.icon + " " + res.spell.label : "⚠️ " + res.error);
    } else if (d.v2 === "skin") {
      editDraft.skin = d.color;
      btn.parentElement.querySelectorAll(".swatch").forEach(el => el.classList.toggle("sel", el === btn));
    } else if (d.v2 === "outfit") {
      const s2 = simById(editDraft.id);
      if (s2) s2.outfits[d.cat] = d.color;
      btn.parentElement.querySelectorAll(".swatch").forEach(el => el.classList.toggle("sel", el === btn));
    } else if (d.v2 === "save-edit2") {
      const s2 = simById(d.sim);
      if (s2) {
        const name = (val("editName") || s2.name).trim();
        if (name) s2.name = name.slice(0, 20);
        s2.hair = editDraft.hair; s2.skin = editDraft.skin; s2.clothes = s2.outfits.everyday;
        s2.hairStyle = val("editHairStyle"); s2.outfit = val("editOutfit");
        s2.traits = [val("editTrait0"), val("editTrait1"), val("editTrait2")].filter(Boolean);
        s2.trait = s2.traits[0];
        s2.aspiration = val("editAspiration"); s2.voice = val("editVoice");
        s2.walk = val("editWalk"); s2.fear = val("editFear");
        for (const kind of Object.keys(D.LIKES)) s2.likes[kind] = val("like-" + kind);
        const job = val("editJob");
        if (job && job !== s2.job) { s2.job = job; C.addDiary(state, "💼 " + s2.name + " má novou kariéru: " + C.jobOf(s2).label + "."); }
        C.ensureSimV2(s2);
        toast("✏️ " + s2.name + " uložen/a");
        save(true); updateSimBar(true); openPeopleSheet();
      }
    } else if (d.v2 === "recipe") {
      const res = C.cookRecipe(state, sim, d.recipe);
      afterV2(res.ok ? "🍽️ " + res.recipe.label + " hotovo" : "⚠️ " + res.error);
    } else if (d.v2 === "buy-ingredient") {
      const res = C.buyIngredients(state, d.ing, 3);
      afterV2(res.ok ? res.ingredient.icon + " Nakoupeno 3× " + res.ingredient.label : "⚠️ " + res.error);
    } else if (d.v2 === "plant") {
      const res = C.plantCrop(state, d.plant);
      afterV2(res.ok ? res.plant.icon + " Zasazeno: " + res.plant.label : "⚠️ " + res.error);
    } else if (d.v2 === "harvest") {
      const res = C.harvestCrop(state, d.plot, sim);
      afterV2(res.ok ? "🧺 Sklizeň +" + fmtMoney(res.value) : "⚠️ " + res.error);
    } else if (d.v2 === "find-collectible") {
      const item = C.findCollectible(state);
      C.applyNeedEffects(sim, { fun: 18, energy: -8 });
      afterV2(item.icon + " Nález: " + item.label);
    } else if (d.v2 === "sell-collectible") {
      const res = C.sellCollectible(state, d.item);
      afterV2(res.ok ? "💰 Prodáno za " + fmtMoney(res.item.value) : "⚠️ Nejde prodat");
    } else if (d.v2 === "challenge") {
      state.challenge = val("challengeSel");
      const ch = D.CHALLENGES.find(x => x.id === state.challenge);
      afterV2(ch ? "🎯 Výzva: " + ch.label : "🎯 Výzva vybrána");
    } else if (d.v2 === "gig") {
      const gig = D.GIGS.find(g => g.id === d.gig);
      if (gig && queueMeta(sim, "gig", "frontdoor", { gigId: gig.id, cost: 0, hours: gig.hours }, gig.label, gig.icon)) {
        toast(gig.icon + " " + sim.name + " jde na zakázku"); closeSheet();
      }
    } else if (d.v2 === "buy-business") {
      const res = C.buyBusiness(state, d.business);
      afterV2(res.ok ? "🏪 Podnik koupen: " + res.business.label : "⚠️ " + res.error);
    } else if (d.v2 === "business") {
      const res = C.upgradeBusiness(state, d.action);
      afterV2(res.ok ? "🏪 Podnik aktualizován" : "⚠️ " + res.error);
    } else if (d.v2 === "loan") {
      const res = C.takeLoan(state, Number(d.amount));
      afterV2("🏦 Půjčka +" + fmtMoney(res.amount));
    } else if (d.v2 === "cheat") {
      const res = C.applyCheat(state, sim, val("cheatCode"));
      afterV2(res.ok ? "🎩 Cheat: " + res.label : "⚠️ " + res.error);
    }
  });
  $("sheetBody").addEventListener("input", (ev) => {
    const id = ev.target.id;
    if (!["catalogSearch", "citySearch", "recipeSearch"].includes(id)) return;
    if (id === "catalogSearch") catalogQuery = ev.target.value;
    if (id === "citySearch") cityQuery = ev.target.value;
    if (id === "recipeSearch") recipeQuery = ev.target.value;
    const pos = ev.target.selectionStart;
    refreshSheet();
    const el = $(id);
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  });
  $("sheetBody").addEventListener("change", (ev) => {
    if (ev.target.id === "catalogCat") { catalogCat = ev.target.value; refreshSheet(); }
  });

  /* ---------- Hlavní smyčka ---------- */
  let lastFrame = performance.now();
  let lastDay = clock().day;
  function frame(now) {
    const dtReal = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const speed = (eventOpen || namingOpen) ? 0 : state.speed;
    if (speed > 0) {
      const dtGame = dtReal * 1.6 * speed;
      state.totalMinutes += dtGame;
      const day = clock().day;
      if (day !== lastDay) { lastDay = day; onNewDay(day); }
      for (const sim of state.sims) tickSim(sim, dtGame, dtReal);
      for (const pet of state.pets) tickPet(pet, dtGame, dtReal);
      tickNeighbor(dtReal);
      checkBirths();
      maybeBillWarning();
      maybeEvent();
      if (Date.now() - lastSaveAt > 10000) save(true);
    }
    drawHouse();
    if (now - lastDomUpdate > 280) {
      lastDomUpdate = now;
      updateSimBar(false);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Nápověda / první spuštění ---------- */
  function closeOnboarding() {
    $("onboarding").hidden = true;
    try { localStorage.setItem("zivotici-onboarding-v22", "1"); } catch (e) {}
  }
  function openHelp() {
    openSheet("help", "❓ Jak hrát Životíky",
      "<div class=\"help-steps\">" +
      "<p><b>1. Klepni na nábytek</b> v domě a vyber akci. U tlačítka vidíš čas, cenu a účinek, třeba Hlad +.</p>" +
      "<p><b>2. Dole vyber postavičku</b> v portrétech. Pod domem jsou její potřeby a fronta akcí, ✕ akci zruší.</p>" +
      "<p><b>3. Záložky dole</b>: Město = výlety a místa, Lidé = vztahy a úprava, Stavba = katalog a dům, Příběhy = deník a recepty, Více = nastavení a uložení.</p>" +
      "<p>Začínáš s rodinou: <b>2 dospělí a šestiletá holka</b>. <b>Jméno a vzhled</b> změníš tlačítkem ✏️ Upravit jméno a vzhled pod domem (nebo ✏️ Upravit v záložce Lidé) a <b>mazlíčka koupíš</b> tlačítkem 🐾 Koupit mazlíčka pod domem nebo nahoře v záložce Lidé.</p>" +
      "<p><b>Klepnutí na podlahu</b> pošle vybranou postavičku na místo, <b>klepnutí na dítě</b> otevře společné akce (pohádka, hraní, úkoly, večeře). Obsazený nábytek počká ve frontě a celou frontu zrušíš tlačítkem 🗑️ pod domem. Každý den má domácnost <b>denní cíl 🎯</b> s odměnou a večer přijde varování před účty.</p>" +
      "<p class=\"muted\">Nahoře jsou peníze, čas, počasí a rychlost ⏸ ▶ ⏩. Android Back zavře otevřený panel nebo událost. Hra se ukládá sama do telefonu a po instalaci na plochu funguje offline.</p></div>");
    setActiveTab("home");
  }
  $("helpBtn").addEventListener("click", openHelp);
  $("editSelectedBtn").addEventListener("click", () => openEditSheet(selected().id));
  $("buyPetBtn").addEventListener("click", openPetsSheet);
  $("onboardingDone").addEventListener("click", closeOnboarding);
  $("onboardingSkip").addEventListener("click", closeOnboarding);

  /* ---------- Start ---------- */
  if (state.autonomy === undefined) state.autonomy = true;
  C.ensureV2(state);
  $("versionLabel").textContent = "v" + C.VERSION;
  resizeCanvas();
  updateSimBar(true);
  setActiveTab("home");
  try {
    if (!localStorage.getItem("zivotici-onboarding-v22")) $("onboarding").hidden = false;
  } catch (e) { /* soukromý režim */ }
  window.addEventListener("beforeunload", () => save(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(true); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline režim je bonus */ });
  }
  requestAnimationFrame(frame);
})();
