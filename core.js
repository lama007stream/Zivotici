/* Životíci – čistá herní logika kompletní edice (browser + Node testy). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ZivoticiCore = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  const D = (typeof module !== "undefined" && module.exports && typeof require === "function")
    ? require("./data.js") : root.ZivoticiData;

  const VERSION = "3.0.3";
  const SAVE_VERSION = 2;
  const HOUSEHOLD_LIMIT = 8;
  const NEED_KEYS = ["hunger", "energy", "hygiene", "bladder", "fun", "social"];
  const NEED_LABELS = {
    hunger: "Hlad", energy: "Energie", hygiene: "Hygiena",
    bladder: "WC", fun: "Zábava", social: "Společnost"
  };
  const NEED_ICONS = {
    hunger: "🍽️", energy: "🌙", hygiene: "🫧", bladder: "🚽", fun: "🎈", social: "💬"
  };
  /* Pokles potřeb za 1 herní hodinu. */
  const NEED_DECAY = { hunger: 4.2, energy: 3.4, hygiene: 2.2, bladder: 5.0, fun: 3.0, social: 2.6 };

  const TRAITS_BASE = {
    kuchar:     { label: "Kuchař",     desc: "Vaří rychleji a jídlo víc zasytí.",        decay: {},                 actionSpeed: { cook: 1.35 }, effect: { cook: 1.3 } },
    lenoch:     { label: "Lenoch",     desc: "Energie mu klesá pomalu, zábava rychle.",  decay: { energy: 0.65, fun: 1.4 }, actionSpeed: { sleep: 1.2, tv: 1.2 }, effect: {} },
    spolecensky:{ label: "Společenský",desc: "Potřebuje lidi, hovory mu dělají líp.",    decay: { social: 1.5 },    actionSpeed: {}, effect: { social: 1.4 } },
    pracovity:  { label: "Pracovitý",  desc: "V práci postupuje rychleji.",              decay: { fun: 1.15 },      actionSpeed: { pcwork: 1.3 }, effect: { career: 1.5 } },
    cistotny:   { label: "Čistotný",   desc: "Hygiena mu klesá pomalu, sprcha líp pomáhá.", decay: { hygiene: 0.55 }, actionSpeed: {}, effect: { shower: 1.3 } },
    knihomol:   { label: "Knihomol",   desc: "Čtení ho baví dvojnásob.",                 decay: { social: 0.7 },    actionSpeed: { read: 1.25 }, effect: { read: 1.8 } }
  };

  const TRAITS = Object.assign({}, D.TRAITS2, TRAITS_BASE);
  const JOBS = D.CAREERS;
  const CAREER_TITLES = ["Začátečník", "Pomocník", "Šikovný pracovník", "Zkušený pracovník", "Specialista",
    "Senior specialista", "Vedoucí směny", "Šéf týmu", "Ředitel oboru", "Legenda oboru"];

  /* Akce: duration = herní minuty, effects = celková změna potřeb po dokončení
     (aplikuje se průběžně), cost = cena v Kč, icon/label pro UI. */
  const ACTIONS = {
    cook:     { label: "Uvařit a najíst se", icon: "🍳", duration: 45, cost: 90,  effects: { hunger: 62, fun: 6 } },
    snack:    { label: "Dát si svačinu",     icon: "🥪", duration: 15, cost: 35,  effects: { hunger: 26 } },
    coffee:   { label: "Uvařit kávu",        icon: "☕", duration: 12, cost: 10,  effects: { energy: 18, fun: 6, bladder: -8 } },
    shower:   { label: "Sprcha",             icon: "🚿", duration: 25, cost: 0,   effects: { hygiene: 70, energy: 5 } },
    toilet:   { label: "Jít na WC",          icon: "🚽", duration: 10, cost: 0,   effects: { bladder: 85, hygiene: -4 } },
    wash:     { label: "Umýt se u umyvadla", icon: "🧼", duration: 12, cost: 0,   effects: { hygiene: 30 } },
    sleep:    { label: "Spát",               icon: "😴", duration: 360, cost: 0,  effects: { energy: 92, hunger: -10, bladder: -14, hygiene: -5 } },
    nap:      { label: "Zdřímnout si",       icon: "💤", duration: 90, cost: 0,   effects: { energy: 38, hunger: -5 } },
    tv:       { label: "Koukat na TV",       icon: "📺", duration: 60, cost: 0,   effects: { fun: 46, energy: -4, social: 6 } },
    console:  { label: "Hrát na konzoli",    icon: "🎮", duration: 60, cost: 0,   effects: { fun: 58, energy: -6 } },
    pcgame:   { label: "Hrát na počítači",   icon: "🖥️", duration: 60, cost: 0,   effects: { fun: 50, social: 10, energy: -5 } },
    pcwork:   { label: "Pracovat z domova",  icon: "💻", duration: 120, cost: 0,  effects: { fun: -12, energy: -14, hunger: -8 }, money: 420, career: 6 },
    read:     { label: "Číst knihu",         icon: "📚", duration: 45, cost: 0,   effects: { fun: 34, energy: -3 } },
    plant:    { label: "Zalít rostliny",     icon: "🪴", duration: 20, cost: 0,   effects: { fun: 18, hygiene: -3 } },
    chatTable:{ label: "Povídat u stolu",    icon: "🗣️", duration: 40, cost: 0,   effects: { social: 42, fun: 14 } },
    exercise: { label: "Cvičit",             icon: "🏋️", duration: 45, cost: 0,   effects: { fun: 22, energy: -16, hygiene: -14, hunger: -10 } },
    write:    { label: "Psát příběh",        icon: "✍️", duration: 60, cost: 0,   effects: { fun: 36, energy: -8 }, money: 180 },
    study:    { label: "Učit se / studovat", icon: "🧠", duration: 60, cost: 0,   effects: { fun: 10, energy: -10 }, career: 4 },
    school:   { label: "Jít do školy",       icon: "🎒", duration: 300, cost: 0,  effects: { energy: -22, hunger: -20, fun: -8, social: 24, hygiene: -8 } },
    work:     { label: "Jít do práce",       icon: "💼", duration: 360, cost: 0,  effects: { energy: -30, hunger: -26, fun: -16, hygiene: -12, bladder: -20, social: 12 } },
    paint:    { label: "Malovat obraz",      icon: "🎨", duration: 60, cost: 80, effects: { fun: 42, energy: -8 }, money: 260 },
    garden:   { label: "Pracovat na zahradě",icon: "🌱", duration: 60, cost: 0,  effects: { fun: 30, energy: -14, hygiene: -12, hunger: -8 } },
    fish:     { label: "Rybařit",            icon: "🎣", duration: 90, cost: 0,  effects: { fun: 38, energy: -8, hunger: -8 } },
    music:    { label: "Hrát na nástroj",    icon: "🎵", duration: 45, cost: 0,  effects: { fun: 44, social: 12 } },
    dance:    { label: "Tančit",             icon: "💃", duration: 40, cost: 0,  effects: { fun: 46, energy: -16, hygiene: -10, social: 14 } },
    sing:     { label: "Zpívat",             icon: "🎤", duration: 35, cost: 0,  effects: { fun: 40, social: 16 } },
    act:      { label: "Trénovat herectví",  icon: "🎭", duration: 50, cost: 0,  effects: { fun: 38, social: 18, energy: -10 } },
    science:  { label: "Dělat pokusy",       icon: "🔬", duration: 60, cost: 120, effects: { fun: 36, energy: -12 } },
    magic:    { label: "Trénovat magii",     icon: "🪄", duration: 50, cost: 60, effects: { fun: 42, energy: -14 } },
    craft:    { label: "Vyrábět a opravovat",icon: "🔨", duration: 60, cost: 90, effects: { fun: 34, energy: -14, hygiene: -8 }, money: 220 },
    photo:    { label: "Fotografovat",       icon: "📷", duration: 45, cost: 0,  effects: { fun: 40, social: 8 }, money: 160 },
    yoga:     { label: "Jóga a meditace",    icon: "🧘", duration: 40, cost: 0,  effects: { fun: 30, energy: 16, hygiene: -4 } },
    swim:     { label: "Plavat",             icon: "🏊", duration: 50, cost: 0,  effects: { fun: 48, energy: -18, hygiene: 24, hunger: -12 } },
    sauna:    { label: "Sauna a relax",      icon: "🧖", duration: 45, cost: 0,  effects: { fun: 36, energy: 18, hygiene: 30, bladder: -8 } },
    bake:     { label: "Péct dobroty",       icon: "🧁", duration: 55, cost: 90, effects: { hunger: 42, fun: 28 } },
    mixdrink: { label: "Míchat nápoje",      icon: "🍹", duration: 25, cost: 70, effects: { fun: 30, social: 18, bladder: -10 } },
    knit:     { label: "Plést",              icon: "🧶", duration: 50, cost: 50, effects: { fun: 34, energy: -4 }, money: 140 },
    university:{ label: "Jít na univerzitu", icon: "🎓", duration: 300, cost: 0, effects: { energy: -24, hunger: -20, fun: -4, social: 26 } },
    travel:   { label: "Výlet",              icon: "🧳", duration: 180, cost: 0,  effects: { fun: 42, social: 20, energy: -18, hunger: -14, hygiene: -8 } },
    party:    { label: "Večírek doma",       icon: "🎉", duration: 180, cost: 0,  effects: { fun: 52, social: 48, energy: -22, hunger: 18 } },
    gig:      { label: "Brigáda / zakázka",  icon: "🧾", duration: 150, cost: 0,  effects: { energy: -20, hunger: -14, fun: -8, social: 10 } }
  };

  const SOCIAL_ACTIONS = {
    talk:  { label: "Povídat si", icon: "💬", duration: 30, relation: 7,  effects: { social: 38, fun: 12 } },
    joke:  { label: "Říct vtip",  icon: "😂", duration: 15, relation: 5,  effects: { social: 24, fun: 20 } },
    hug:   { label: "Objetí",     icon: "🤗", duration: 10, relation: 9,  effects: { social: 30, fun: 10 } },
    argue: { label: "Pohádat se", icon: "💢", duration: 20, relation: -14, effects: { social: 8, fun: -14 } },
    flirt: { label: "Flirtovat",  icon: "😘", duration: 20, relation: 8,  effects: { social: 34, fun: 22 }, romance: true },
    kiss:  { label: "Políbit",    icon: "💋", duration: 10, relation: 11, effects: { social: 36, fun: 18 }, romance: true, minRelation: 35 },
    partner:{ label: "Požádat o partnerství", icon: "💍", duration: 15, relation: 15, effects: { social: 40, fun: 25 }, romance: true, minRelation: 55 },
    babyTry:{ label: "Zkusit miminko", icon: "👶", duration: 30, relation: 6, effects: { social: 30, fun: 20, energy: -12 }, romance: true, minRelation: 65, partnersOnly: true },
    wedding:{ label: "Svatba", icon: "💒", duration: 120, relation: 20, effects: { social: 55, fun: 50, energy: -18 }, romance: true, minRelation: 75, partnersOnly: true },
    divorce:{ label: "Rozvod", icon: "💔", duration: 30, relation: -35, effects: { social: -18, fun: -24 }, partnersOnly: true }
  };

  /* Společné akce rodiče + dítě (klepnutí na dítě). */
  const FAMILY_ACTIONS = {
    familyStory:    { label: "Číst pohádku",       icon: "📖", duration: 30, cost: 0,  relation: 9,
      effects: { social: 25, fun: 20 }, targetEffects: { social: 35, fun: 35, energy: -5 } },
    familyPlay:     { label: "Hrát si spolu",      icon: "🧸", duration: 35, cost: 0,  relation: 11,
      effects: { fun: 30, social: 25, energy: -8 }, targetEffects: { fun: 50, social: 40, energy: -10 } },
    familyHomework: { label: "Pomoc s úkoly",      icon: "✏️", duration: 30, cost: 0,  relation: 7,
      effects: { social: 20, fun: 8 }, targetEffects: { fun: 12, social: 25, energy: -6 } },
    familyDinner:   { label: "Společná večeře",    icon: "🍽️", duration: 45, cost: 80, relation: 10,
      effects: { hunger: 55, social: 30, fun: 18 }, targetEffects: { hunger: 60, social: 35, fun: 22 } }
  };

  const PET_TYPES = Object.assign({
    dog: { label: "Pes", icon: "🐶", price: 4500, names: ["Rex", "Bára", "Fík", "Max", "Luna", "Bobík"] },
    cat: { label: "Kočka", icon: "🐱", price: 3200, names: ["Micka", "Mourek", "Čert", "Sněžka", "Kocour", "Líza"] }
  }, D.PET_TYPES2);
  const PET_NEED_KEYS = ["hunger", "energy", "fun", "clean"];
  const PET_NEED_LABELS = { hunger: "Hlad", energy: "Energie", fun: "Zábava", clean: "Čistota" };
  const PET_DECAY = { hunger: 4.6, energy: 3.2, fun: 3.4, clean: 1.8 };
  const PET_ACTIONS = {
    feed:  { label: "Nakrmit", icon: "🥣", duration: 15, cost: 60, petEffects: { hunger: 65 }, effects: { social: 10, fun: 8 }, relation: 6 },
    play:  { label: "Hrát si", icon: "🧶", duration: 30, cost: 0, petEffects: { fun: 55, energy: -12, hunger: -8 }, effects: { fun: 26, social: 16, energy: -8 }, relation: 8 },
    cuddle:{ label: "Pohladit", icon: "🤲", duration: 10, cost: 0, petEffects: { fun: 22 }, effects: { social: 18, fun: 14 }, relation: 5 },
    walk:  { label: "Vyvenčit psa", icon: "🦮", duration: 45, cost: 0, petEffects: { fun: 40, clean: -12, energy: -18, hunger: -10 }, effects: { fun: 20, energy: -12, hygiene: -6 }, relation: 9, dogOnly: true },
    litter:{ label: "Vyčistit kočičí WC", icon: "🧹", duration: 15, cost: 20, petEffects: { clean: 65 }, effects: { hygiene: -8 }, relation: 3, catOnly: true },
    washPet:{ label: "Vykoupat", icon: "🛁", duration: 30, cost: 0, petEffects: { clean: 70, fun: -10 }, effects: { hygiene: -10, fun: 8 }, relation: 4 },
    vet:    { label: "Veterinář", icon: "🏥", duration: 90, cost: 900, petEffects: { clean: 30, fun: -6, hunger: 15 }, effects: { social: 10 }, relation: 7 },
    train:  { label: "Trénovat povely", icon: "🎾", duration: 40, cost: 0, petEffects: { fun: 38, energy: -14 }, effects: { fun: 24, energy: -10 }, relation: 9 },
    groom:  { label: "Kartáčovat a pečovat", icon: "🪮", duration: 25, cost: 0, petEffects: { clean: 45, fun: 24 }, effects: { fun: 18, social: 12 }, relation: 8 },
    ride:   { label: "Jízda na koni", icon: "🏇", duration: 70, cost: 0, petEffects: { fun: 48, energy: -20, hunger: -12 }, effects: { fun: 44, energy: -16 }, relation: 11, horseOnly: true }
  };
  const PET_LIMIT = 5;

  const SKILLS = {};
  for (const sk of D.SKILLS2) SKILLS[sk.id] = { label: sk.label, icon: sk.icon };
  const ACTION_SKILLS = {
    cook: ["cooking", 7], snack: ["cooking", 2], pcgame: ["logic", 4], pcwork: ["logic", 7],
    study: ["logic", 9], read: ["creativity", 4], write: ["creativity", 9],
    exercise: ["fitness", 9], plant: ["creativity", 3], chatTable: ["charisma", 5],
    talk: ["charisma", 5], joke: ["charisma", 6], flirt: ["charisma", 5],
    school: ["logic", 6], console: ["logic", 3], paint: ["painting", 9], garden: ["gardening", 8],
    fish: ["fishing", 8], music: ["music", 9], dance: ["dance", 8], sing: ["singing", 8],
    act: ["acting", 8], science: ["science", 9], magic: ["magic", 9], craft: ["crafting", 8],
    photo: ["photography", 8], yoga: ["fitness", 6], swim: ["fitness", 8], sauna: ["fitness", 3],
    bake: ["baking", 8], mixdrink: ["mixology", 7], knit: ["knitting", 7],
    university: ["science", 10], travel: ["photography", 4], party: ["charisma", 7], gig: ["charisma", 5],
    familyStory: ["creativity", 6], familyPlay: ["charisma", 5], familyHomework: ["logic", 6], familyDinner: ["cooking", 5]
  };
  const JOB_SKILL = {};
  for (const job of JOBS) JOB_SKILL[job.id] = job.skill;

  const WISH_TEMPLATES = [
    { id: "cook2", label: "Uvařit 2 jídla", icon: "🍳", action: "cook", target: 2, reward: 600 },
    { id: "read2", label: "Přečíst 2× knihu", icon: "📚", action: "read", target: 2, reward: 450 },
    { id: "fit2", label: "2× si zacvičit", icon: "🏋️", action: "exercise", target: 2, reward: 550 },
    { id: "talk3", label: "3× si povídat", icon: "💬", action: "talk", target: 3, reward: 450 },
    { id: "pc2", label: "2× pracovat z domova", icon: "💻", action: "pcwork", target: 2, reward: 750 },
    { id: "write1", label: "Napsat příběh", icon: "✍️", action: "write", target: 1, reward: 650 },
    { id: "tv2", label: "2× koukat na TV", icon: "📺", action: "tv", target: 2, reward: 400 },
    { id: "plant2", label: "2× zalít rostliny", icon: "🪴", action: "plant", target: 2, reward: 450 },
    { id: "study2", label: "2× studovat", icon: "🧠", action: "study", target: 2, reward: 650 },
    { id: "joke2", label: "Říct 2 vtipy", icon: "😂", action: "joke", target: 2, reward: 450 },
    { id: "family1", label: "Přečíst dítěti pohádku", icon: "📖", action: "familyStory", target: 1, reward: 600 },
    { id: "dance2", label: "2× si zatančit", icon: "💃", action: "dance", target: 2, reward: 500 }
  ];
  /* Denní cíl domácnosti: jeden na den, odměna po splnění. */
  const DAILY_GOALS = [
    { id: "dinner", label: "Společná večeře", icon: "🍽️", actions: ["familyDinner"], target: 1, reward: 700, needsChild: true },
    { id: "story", label: "Čtení pohádky", icon: "📖", actions: ["familyStory"], target: 1, reward: 550, needsChild: true },
    { id: "play", label: "Hraní s dítětem", icon: "🧸", actions: ["familyPlay", "playBaby"], target: 1, reward: 550, needsChild: true },
    { id: "pet", label: "Péče o mazlíčka 2×", icon: "🐾", actions: ["feed", "play", "cuddle", "walk", "groom", "train"], target: 2, reward: 500, needsPet: true },
    { id: "talk", label: "Povídání 3×", icon: "💬", actions: ["talk", "chatTable", "joke"], target: 3, reward: 500 },
    { id: "cook", label: "Vaření 2×", icon: "🍳", actions: ["cook", "bake", "familyDinner"], target: 2, reward: 600 },
    { id: "learn", label: "Učení 2×", icon: "🧠", actions: ["study", "read", "school", "familyHomework"], target: 2, reward: 550 }
  ];

  /* Obchod: vylepšení a dekorace. effect = násobič účinku dané akce. */
  const SHOP_ITEMS = [
    { id: "tv2",      label: "Velká TV",        icon: "📺", price: 6500, desc: "Koukání na TV baví o 60 % víc.", effect: { tv: 1.6 } },
    { id: "bed2",     label: "Lepší postel",    icon: "🛏️", price: 5200, desc: "Spánek doplní víc energie.", effect: { sleep: 1.35, nap: 1.3 } },
    { id: "shower2",  label: "Dešťová sprcha",  icon: "🚿", price: 4800, desc: "Sprcha je rychlejší a účinnější.", effect: { shower: 1.4 } },
    { id: "coffee",   label: "Kávovar",         icon: "☕", price: 2400, desc: "Odemkne akci Uvařit kávu v kuchyni.", effect: {} },
    { id: "console",  label: "Herní konzole",   icon: "🎮", price: 7200, desc: "Odemkne hraní na konzoli u TV.", effect: {} },
    { id: "pc2",      label: "Výkonné PC",      icon: "🖥️", price: 9800, desc: "Hry i práce z domova jsou účinnější.", effect: { pcgame: 1.4, pcwork: 1.4 } },
    { id: "stove2",   label: "Moderní sporák",  icon: "🍳", price: 5600, desc: "Vaření víc zasytí.", effect: { cook: 1.35 } },
    { id: "sofa2",    label: "Pohodlná pohovka",icon: "🛋️", price: 4300, desc: "TV i zdřímnutí jsou příjemnější.", effect: { tv: 1.2, nap: 1.25 } },
    { id: "plants",   label: "Sada rostlin",    icon: "🪴", price: 1200, desc: "Zelený obývák, zalévání víc baví.", effect: { plant: 1.6 } },
    { id: "painting", label: "Obraz na zeď",    icon: "🖼️", price: 1800, desc: "Hezčí obývák, malý bonus k náladě doma.", effect: { tv: 1.1, read: 1.1 } },
    { id: "rug",      label: "Měkký koberec",   icon: "🧶", price: 1500, desc: "Útulnější obývák.", effect: { tv: 1.08, chatTable: 1.15 } },
    { id: "books2",   label: "Velká knihovna",  icon: "📚", price: 3100, desc: "Čtení baví o polovinu víc.", effect: { read: 1.5 } },
    { id: "petBowl",  label: "Misky pro mazlíčky", icon: "🥣", price: 600, desc: "Krmení mazlíčků je účinnější.", effect: {}, pet: true },
    { id: "petBed",   label: "Pelíšek",         icon: "🛏️", price: 1100, desc: "Mazlíčci líp odpočívají.", effect: {}, pet: true },
    { id: "scratcher",label: "Škrabadlo",       icon: "🐾", price: 1400, desc: "Kočka se zabaví sama, nábytek přežije.", effect: {}, pet: true },
    { id: "petToys",  label: "Hračky pro mazlíčky", icon: "🧸", price: 800, desc: "Hraní s mazlíčkem víc baví.", effect: {}, pet: true },
    { id: "crib",     label: "Dětská postýlka", icon: "👶", price: 2800, desc: "Připravená pro miminko (jinak se koupí při narození).", effect: {} },
    { id: "easel",    label: "Malířský stojan", icon: "🎨", price: 2600, desc: "Psaní a tvoření víc baví.", effect: { write: 1.4, read: 1.15 } }
  ];

  /* Příběhové události (B). {name} = náhodná postavička, {other} = druhá.
     Dopady volby: money, relation (dvojice), needs (pro name), needsAll,
     career (body pro name), diary = text do deníku. */
  const EVENTS_BASE = [
    { id: "soused", title: "Soused u dveří", icon: "🚪", text: "Soused zvoní: prý mu teče voda a potřebuje rychle pomoc s ventilem. {name} je zrovna nejblíž dveřím.",
      choices: [
        { label: "Jít pomoct", effects: { relation: 6, needs: { social: 15, hygiene: -8 }, diary: "{name} pomohl/a sousedovi s ventilem. Soused slíbil domácí koláč." } },
        { label: "Poslat ho na správce", effects: { needs: { fun: 5 }, diary: "{name} poslal/a souseda na správce. Klid doma zůstal." } },
        { label: "Nedělat, že jste doma", effects: { relation: -5, needs: { fun: 10 }, diary: "Doma se hrálo na prázdný byt. Soused to asi tušil." } } ] },
    { id: "balik", title: "Záhadný balík", icon: "📦", text: "Před dveřmi leží balík bez odesílatele. Uvnitř chrastí něco kovového. {name} ho drží v ruce.",
      choices: [
        { label: "Otevřít ho", effects: { money: 800, needs: { fun: 15 }, diary: "V balíku byl nový mixér a poukaz. Nikdo neví od koho, ale funguje." } },
        { label: "Odnést na poštu", effects: { money: 200, relation: 4, diary: "Balík patřil sousedce, dala nálezné 200 Kč." } } ] },
    { id: "kocka", title: "Kočka na okně", icon: "🐱", text: "Cizí kočka sedí na parapetu a kouká dovnitř, jako by tu bydlela. {name} s {other} se dohadují, co s ní.",
      choices: [
        { label: "Dát jí misku mléka", effects: { relation: 8, needsAll: { fun: 12 }, diary: "Kočka dostala mléko a odešla jako královna. Doma bylo veselo." } },
        { label: "Zahnat ji pryč", effects: { relation: -4, needs: { fun: -5 }, diary: "Kočka odešla uraženě. {other} to {name} vyčítá." } } ] },
    { id: "sef", title: "Šéf volá večer", icon: "📞", text: "{name} zvoní telefon: šéf potřebuje do zítra hotovou práci navíc. Bude to dlouhý večer.",
      choices: [
        { label: "Vzít to", effects: { money: 1200, career: 10, needs: { energy: -20, fun: -10 }, diary: "{name} vzal/a práci navíc a šéf si toho všiml." } },
        { label: "Odmítnout, je volno", effects: { career: -4, needs: { fun: 12, energy: 8 }, diary: "{name} si chránil/a volný večer. Šéf bručel, ale přežil to." } } ] },
    { id: "vyprodej", title: "Výprodej v obchodě", icon: "🛒", text: "V obchodě za rohem mají dnes velké slevy na potraviny. {name} má chuť nakoupit do zásoby.",
      choices: [
        { label: "Nakoupit do zásoby", effects: { money: -900, needsAll: { hunger: 20 }, diary: "Lednice je plná po výprodeji. Vaření bude na pár dní levnější." } },
        { label: "Nekupovat zbytečnosti", effects: { money: 0, needs: { fun: -4 }, diary: "Výprodej se obešel bez nákupu. Peněženka děkuje." } } ] },
    { id: "porucha", title: "Kapající kohoutek", icon: "💧", text: "V koupelně kape kohoutek a v noci to zní jako buben. {name} to už nemůže poslouchat.",
      choices: [
        { label: "Zavolat instalatéra", effects: { money: -1100, needsAll: { energy: 8 }, diary: "Instalatér kohoutek opravil. Ticho v noci je k nezaplacení." } },
        { label: "Opravit svépomocí", effects: { money: -150, needs: { hygiene: -15, fun: 10 }, diary: "{name} kohoutek opravil/a sám/sama. Mokro bylo všude, ale drží to." } },
        { label: "Ignorovat", effects: { needsAll: { energy: -10 }, diary: "Kapání pokračuje. V noci se špatně spí." } } ] },
    { id: "pozvanka", title: "Pozvánka na oslavu", icon: "🎉", text: "Kamarádi zvou celou domácnost na oslavu narozenin. Bude hudba, jídlo a možná i karaoke.",
      choices: [
        { label: "Jít všichni", effects: { money: -600, relation: 10, needsAll: { social: 30, fun: 25, energy: -15 }, diary: "Oslava se povedla, karaoke přežili všichni." } },
        { label: "Zůstat doma", effects: { needsAll: { energy: 10, social: -8 }, diary: "Večer doma v klidu. Kamarádi poslali fotky." } } ] },
    { id: "ztraceny", title: "Ztracená peněženka", icon: "👛", text: "{name} nemůže najít peněženku. Naposledy byla… někde. {other} pomáhá hledat.",
      choices: [
        { label: "Prohledat celý byt", effects: { relation: 5, needs: { energy: -10 }, diary: "Peněženka byla v lednici vedle másla. Nikdo neví proč." } },
        { label: "Zablokovat kartu", effects: { money: -300, needs: { fun: -10 }, diary: "Karta zablokovaná, nová přijde poštou. Peněženka se pak našla v kapse." } } ] },
    { id: "dest", title: "Průtrž mračen", icon: "🌧️", text: "Venku leje jako z konve a {name} má vyrazit ven. Deštník je… někde v chodbě, snad.",
      choices: [
        { label: "Najít deštník a jít", effects: { needs: { hygiene: -6, fun: 5 }, diary: "{name} dorazil/a skoro suchý/á. Deštník se našel." } },
        { label: "Zůstat doma a uvařit čaj", effects: { relation: 6, needsAll: { fun: 10, social: 10 }, diary: "Deštivý den se změnil v čajový večírek doma." } } ] },
    { id: "loterie", title: "Stírací los", icon: "🎟️", text: "{name} našel/našla v kapse starý stírací los. Ještě není setřený.",
      choices: [
        { label: "Setřít ho", effects: { money: 1500, needs: { fun: 18 }, diary: "Los vyhrál 1 500 Kč! Malá výhra, velká radost." } },
        { label: "Darovat ho {other}", effects: { relation: 12, money: 500, diary: "{other} los setřel/a a vyhrál/a 500 Kč. Dělili se." } } ] },
    { id: "hadka", title: "Kdo snědl poslední řízek?", icon: "🍗", text: "V lednici chybí poslední řízek. {name} se dívá na {other} a {other} se dívá jinam.",
      choices: [
        { label: "Zasmát se tomu", effects: { relation: 7, needsAll: { fun: 12 }, diary: "Řízek snědl někdo v noci. Přiznal se smíchem, bylo odpuštěno." } },
        { label: "Vyšetřovat", effects: { relation: -10, needs: { social: -8 }, diary: "Vyšetřování řízku skončilo tichou domácností." } },
        { label: "Usmažit další", effects: { money: -250, relation: 9, needsAll: { hunger: 25 }, diary: "Usmažily se řízky nové a větší. Mír nastolen." } } ] },
    { id: "sousedka", title: "Sousedka peče", icon: "🥧", text: "Sousedka přinesla ještě teplý koláč, prý toho napekla moc. Voní to přes celou chodbu.",
      choices: [
        { label: "Pozvat ji na kávu", effects: { relation: 8, needsAll: { hunger: 18, social: 18 }, diary: "Koláč a káva se sousedkou. Příjemné odpoledne." } },
        { label: "Poděkovat a sníst sami", effects: { needsAll: { hunger: 22, fun: 8 }, diary: "Koláč zmizel rychleji, než by se slušelo přiznat." } } ] },
    { id: "vypadek", title: "Výpadek proudu", icon: "🔦", text: "Celý dům zhasl. TV, PC i lednice mlčí. {name} hledá svíčky.",
      choices: [
        { label: "Večer při svíčkách", effects: { relation: 12, needsAll: { social: 25, fun: 15 }, diary: "Výpadek proudu se změnil v nejhezčí večer týdne." } },
        { label: "Jít brzy spát", effects: { needsAll: { energy: 20, fun: -6 }, diary: "Bez proudu se šlo spát brzy. Ráno všichni čilí." } } ] },
    { id: "kurz", title: "Kurz zdarma", icon: "🎓", text: "{name} našel/našla nabídku večerního kurzu, který by pomohl v práci. Stojí ale čas i peníze.",
      choices: [
        { label: "Přihlásit se", effects: { money: -1500, career: 16, needs: { energy: -12, fun: 8 }, diary: "{name} se přihlásil/a na kurz. Investice do sebe." } },
        { label: "Teď ne", effects: { needs: { fun: 6 }, diary: "Kurz počká. Volné večery mají taky cenu." } } ] },
    { id: "bolest", title: "Bolí záda", icon: "🦴", text: "{name} si stěžuje na záda po celém dni. {other} nabízí masáž, ale trochu se u toho směje.",
      choices: [
        { label: "Masáž od {other}", effects: { relation: 10, needs: { energy: 14, fun: 10 }, diary: "Masáž pomohla a bylo u toho veselo." } },
        { label: "Koupit mast v lékárně", effects: { money: -350, needs: { energy: 8 }, diary: "Mast z lékárny zabrala do večera." } },
        { label: "Vydržet to", effects: { needs: { energy: -12, fun: -10 }, diary: "Záda bolela celý den. Příště radši masáž." } } ] },
    { id: "navsteva", title: "Nečekaná návštěva", icon: "🧳", text: "Příbuzný se ozval, že je ve městě a rád by přespal. Pohovka je volná, ale doma je trochu nepořádek.",
      choices: [
        { label: "Pozvat ho dál", effects: { money: -400, relation: 6, needsAll: { social: 28, energy: -12, hygiene: -6 }, diary: "Návštěva přespala na pohovce a vyprávěla do noci." } },
        { label: "Omluvit se, nejde to", effects: { needsAll: { social: -6, energy: 6 }, diary: "Návštěva si našla hotel. Doma zůstal klid." } } ] },
    { id: "recept", title: "Nový recept", icon: "👨‍🍳", text: "{name} našel/našla recept, který vypadá skvěle, ale potřebuje drahé suroviny.",
      choices: [
        { label: "Uvařit ho pro všechny", effects: { money: -700, relation: 9, needsAll: { hunger: 35, fun: 15 }, diary: "Nový recept byl hit. Talíře zůstaly prázdné." } },
        { label: "Uložit na později", effects: { needs: { fun: 4 }, diary: "Recept čeká na výplatu." } } ] },
    { id: "hluk", title: "Hluční sousedé", icon: "🔊", text: "Od sousedů duní hudba a je už pozdě večer. {name} zítra brzy vstává.",
      choices: [
        { label: "Slusně zaklepat", effects: { relation: 4, needsAll: { energy: 10 }, diary: "Sousedé se omluvili a ztišili to. Dobré vztahy zachovány." } },
        { label: "Zabouchat na zeď", effects: { relation: -6, needsAll: { energy: 4, fun: -6 }, diary: "Bouchání pomohlo, ale sousedé se teď tváří divně." } },
        { label: "Přidat se k nim", effects: { relation: 8, needsAll: { fun: 22, social: 20, energy: -18 }, diary: "Z hluku se stal večírek. Ráno bylo těžké." } } ] },
    { id: "vylet", title: "Slunečná sobota", icon: "☀️", text: "Venku je nádherně. {name} navrhuje výlet, {other} by radši lenošil/a doma.",
      choices: [
        { label: "Jet na výlet", effects: { money: -800, relation: 11, needsAll: { fun: 30, social: 18, energy: -14, hunger: -12 }, diary: "Výlet se povedl, fotky jsou krásné." } },
        { label: "Piknik v parku za domem", effects: { money: -250, relation: 8, needsAll: { fun: 20, hunger: 15 }, diary: "Piknik v parku stačil. Levné a milé." } },
        { label: "Zůstat doma", effects: { needsAll: { energy: 14, fun: -5 }, diary: "Slunečný den strávený doma. Aspoň se dospalo." } } ] },
    { id: "povyseni", title: "Zpráva z práce", icon: "📈", text: "{name} přišla zpráva: v práci se uvolnilo lepší místo. Hlásí se víc lidí.",
      choices: [
        { label: "Přihlásit se", effects: { career: 14, needs: { energy: -10, fun: 6 }, diary: "{name} se přihlásil/a na lepší místo. Držíme palce." } },
        { label: "Zůstat v klidu", effects: { needs: { fun: 8, energy: 6 }, diary: "{name} dal/a přednost klidu před kariérou." } } ] },
    { id: "rozbita", title: "Rozbitý hrnek", icon: "☕", text: "Oblíbený hrnek spadl a rozbil se. {name} ho měl/a roky. {other} říká, že koupí nový.",
      choices: [
        { label: "Koupit nový společně", effects: { money: -300, relation: 8, needs: { fun: 10 }, diary: "Nový hrnek je ještě hezčí. Starý se připomíná s úsměvem." } },
        { label: "Slepit střepy", effects: { relation: 5, needs: { fun: 6, hygiene: -5 }, diary: "Hrnek drží pohromadě lepidlem a vzpomínkami. Pít se z něj ale nedá." } } ] },
    { id: "film", title: "Filmový večer", icon: "🎬", text: "Dnes večer dávají film, který chtěli všichni vidět. Chybí jen popcorn a deka.",
      choices: [
        { label: "Udělat filmový večer", effects: { money: -200, relation: 9, needsAll: { fun: 28, social: 16, hunger: 10 }, diary: "Filmový večer s popcornem. Klasika, co nikdy nezklame." } },
        { label: "Každý po svém", effects: { needsAll: { fun: 10, social: -6 }, diary: "Večer každý po svém. Taky potřeba." } } ] },
    { id: "zahrada", title: "Rostlina kvete", icon: "🌸", text: "Rostlina na okně po dlouhé době vykvetla. {name} tvrdí, že je to jeho/její zásluha.",
      choices: [
        { label: "Vyfotit a pochlubit se", effects: { relation: 5, needsAll: { fun: 12, social: 10 }, diary: "Kvetoucí rostlina obletěla rodinný chat." } },
        { label: "Koupit další rostliny", effects: { money: -600, needsAll: { fun: 14 }, diary: "Okno je teď malá džungle. Hezká džungle." } } ] },
    { id: "ucet", title: "Nečekaný účet", icon: "🧾", text: "Přišel doplatek za energie. Není to málo a {name} s {other} řeší, kde ušetřit.",
      choices: [
        { label: "Zaplatit hned", effects: { money: -1800, relation: 3, diary: "Doplatek zaplacen. Bolí to, ale je klid." } },
        { label: "Šetřit na jídle", effects: { money: -900, needsAll: { hunger: -15, fun: -8 }, diary: "Týden levných jídel. Účet je menší, žaludky taky." } },
        { label: "Odložit platbu", effects: { money: -2200, relation: -5, diary: "Odložená platba se prodražila o penále. Poučení pro příště." } } ] },
    { id: "prekvapeni", title: "Malé překvapení", icon: "🎁", text: "{other} nechal/a {name} na stole malý dárek jen tak, bez důvodu.",
      choices: [
        { label: "Poděkovat a obejmout", effects: { relation: 14, needs: { social: 20, fun: 16 }, diary: "Dárek bez důvodu udělal největší radost." } },
        { label: "Oplatit překvapením", effects: { money: -500, relation: 16, needsAll: { fun: 18, social: 14 }, diary: "Překvapení se oplácelo celý týden." } } ] },
    { id: "uklid", title: "Velký úklid", icon: "🧹", text: "Doma se to začíná hromadit. {name} navrhuje velký úklid, ostatní se tváří, že neslyší.",
      choices: [
        { label: "Uklidit společně s hudbou", effects: { relation: 8, needsAll: { hygiene: 20, fun: 12, energy: -14 }, diary: "Úklid s hudbou šel rychle. Byt voní čistotou." } },
        { label: "Nechat to na jindy", effects: { needsAll: { hygiene: -8, fun: 6 }, diary: "Nepořádek počká. On nikam neuteče, bohužel." } } ] },
    { id: "sen", title: "Divný sen", icon: "💭", text: "{name} se probudil/a z divného snu, ve kterém dům uměl mluvit a stěžoval si na kapající kohoutek.",
      choices: [
        { label: "Vyprávět sen u snídaně", effects: { relation: 7, needsAll: { fun: 14, social: 12 }, diary: "Sen o mluvícím domě pobavil celou snídani." } },
        { label: "Zkontrolovat kohoutek", effects: { needs: { fun: 5, hygiene: 5 }, diary: "Kohoutek naštěstí mlčel. Sen byl jen sen." } } ] },
    { id: "pes_bota", title: "Okousaná bota", icon: "👞", text: "Někdo čtyřnohý okousal botu u dveří. {name} drží botu a kouká na mazlíčka, který dělá, že tu není.",
      choices: [
        { label: "Koupit hračku na kousání", effects: { money: -350, needs: { fun: 10 }, diary: "Nová hračka zachránila zbytek botníku." } },
        { label: "Schovat boty do skříně", effects: { needs: { fun: 6, energy: -5 }, diary: "Boty bydlí nově ve skříni. Mazlíček hledá další oběť." } } ] },
    { id: "kocka_vaza", title: "Váza na zemi", icon: "🏺", text: "Váza spadla ze stolu. Kočka sedí vedle a tváří se, že gravitaci vymyslela ona. {name} uklízí střepy.",
      choices: [
        { label: "Uklidit a zasmát se", effects: { needs: { fun: 12, hygiene: -6 }, diary: "Váza je pryč, kočka je nevinná. Aspoň podle kočky." } },
        { label: "Koupit nerozbitnou vázu", effects: { money: -500, needs: { fun: 8 }, diary: "Nová váza je z plastu. Kočka ji stejně shodí." } } ] },
    { id: "pes_park", title: "Pes chce ven", icon: "🦮", text: "Pes sedí u dveří s vodítkem v tlamě. {name} zrovna dosedl/a na pohovku.",
      choices: [
        { label: "Jít na dlouhou procházku", effects: { needs: { fun: 20, energy: -12, social: 12 }, diary: "Dlouhá procházka, pes spokojený, {name} taky." } },
        { label: "Jen krátce kolem domu", effects: { needs: { fun: 8, energy: -5 }, diary: "Krátká procházka stačila. Tentokrát." } } ] },
    { id: "zviratko_nemoc", title: "Mazlíček je smutný", icon: "🐾", text: "Mazlíček dnes nechce jíst a jen leží. {name} má starost.",
      choices: [
        { label: "Zajít k veterináři", effects: { money: -900, needs: { fun: 10, social: 8 }, diary: "Veterinář řekl, že to nic vážného není. Mazlíček už zase zlobí." } },
        { label: "Pohladit a počkat do rána", effects: { needs: { fun: 4, energy: -6 }, diary: "Do rána bylo mazlíčkovi líp. Uf." } } ] },
    { id: "soused_navsteva", title: "Soused na návštěvě", icon: "☕", text: "Soused se zastavil na kávu a přinesl domácí buchtu. {name} a {other} zrovna nic nedělají.",
      choices: [
        { label: "Pozvat ho dál", effects: { relation: 7, needsAll: { social: 26, fun: 16, hunger: 12 }, diary: "Soused na návštěvě, buchta výborná, drby čerstvé." } },
        { label: "Jen krátce u dveří", effects: { needsAll: { social: 10 }, diary: "Krátký pokec u dveří. Buchta zůstala doma." } } ] },
    { id: "dite_kresli", title: "Umělecké dílo", icon: "🖍️", text: "Na zdi se objevila kresba. Autor se hrdě hlásí. {name} řeší, jestli chválit, nebo drhnout.",
      choices: [
        { label: "Pochválit a zarámovat fotku", effects: { relation: 8, needsAll: { fun: 16 }, diary: "Kresba na zdi se stala rodinnou galerií." } },
        { label: "Společně zeď umýt", effects: { needs: { hygiene: -10, fun: 8 }, diary: "Zeď je čistá a kreslí se nově jen na papír. Snad." } } ] }
  ];
  const EVENTS = EVENTS_BASE.concat(D.EVENTS2);

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clampNeed(v) { return clamp(Math.round(v * 10) / 10, 0, 100); }

  function moodOf(sim) {
    const n = sim.needs;
    const score = n.hunger * 0.2 + n.energy * 0.22 + n.hygiene * 0.12 +
      n.bladder * 0.18 + n.fun * 0.14 + n.social * 0.14;
    return clampNeed(score);
  }
  function moodLabel(mood) {
    if (mood >= 80) return "Skvělá";
    if (mood >= 62) return "Dobrá";
    if (mood >= 45) return "Ujde to";
    if (mood >= 28) return "Špatná";
    return "Mizerná";
  }
  function moodIcon(mood) {
    if (mood >= 80) return "😄";
    if (mood >= 62) return "🙂";
    if (mood >= 45) return "😐";
    if (mood >= 28) return "😟";
    return "😫";
  }

  /* Pokles potřeb za daný počet herních minut, s vlivem vlastnosti. */
  function decayNeeds(sim, minutes, opts) {
    if (sim.occult === "ghost" || sim.alive === false) return sim.needs;
    const trait = TRAITS[sim.trait] || {};
    const factor = (opts && opts.factor) || 1;
    for (const key of NEED_KEYS) {
      let rate = NEED_DECAY[key] * (minutes / 60) * factor;
      if (trait.decay && trait.decay[key]) rate *= trait.decay[key];
      for (const tId of (sim.traits || [])) {
        const t = TRAITS[tId];
        if (t && t.decay && t.decay[key]) rate *= Math.pow(t.decay[key], 0.5);
      }
      if (sim.occult === "vampire" && key === "energy") rate *= 0.55;
      if (sim.occult === "werewolf" && key === "hunger") rate *= 1.35;
      if (sim.occult === "mermaid" && key === "hygiene") rate *= 1.3;
      if (opts && opts.skip && opts.skip.indexOf(key) >= 0) continue;
      sim.needs[key] = clampNeed(sim.needs[key] - rate);
    }
    return sim.needs;
  }

  function applyNeedEffects(sim, effects, scale) {
    const s = scale == null ? 1 : scale;
    for (const key of Object.keys(effects || {})) {
      if (NEED_KEYS.indexOf(key) < 0) continue;
      sim.needs[key] = clampNeed(sim.needs[key] + effects[key] * s);
    }
    return sim.needs;
  }

  /* Násobič účinku akce: vlastnost + koupené vylepšení. */
  function actionEffectMultiplier(sim, actionId, owned) {
    let m = 1;
    const trait = TRAITS[sim.trait] || {};
    if (trait.effect) {
      if (trait.effect[actionId]) m *= trait.effect[actionId];
      if ((actionId === "talk" || actionId === "joke" || actionId === "hug" || actionId === "chatTable") && trait.effect.social) m *= trait.effect.social;
    }
    for (const item of SHOP_ITEMS) {
      if (owned && owned[item.id] && item.effect && item.effect[actionId]) m *= item.effect[actionId];
    }
    return m;
  }
  function actionSpeedMultiplier(sim, actionId) {
    const trait = TRAITS[sim.trait] || {};
    return (trait.actionSpeed && trait.actionSpeed[actionId]) || 1;
  }

  function relationKey(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
  function getRelation(state, a, b) {
    const v = state.relations[relationKey(a, b)];
    return typeof v === "number" ? v : 0;
  }
  function adjustRelation(state, a, b, delta) {
    if (a === b) return 0;
    const key = relationKey(a, b);
    state.relations[key] = clamp(Math.round(getRelation(state, a, b) + delta), -100, 100);
    return state.relations[key];
  }
  function relationLabel(v) {
    if (v >= 70) return "Nejlepší přátelé";
    if (v >= 40) return "Blízcí";
    if (v >= 15) return "Kamarádi";
    if (v > -15) return "Neutrální";
    if (v > -40) return "Napjaté";
    if (v > -70) return "Hádají se";
    return "Nemůžou se vystát";
  }

  function jobOf(sim) { return JOBS.find(j => j.id === sim.job) || JOBS[0]; }
  /* Výplata za směnu podle povolání, úrovně a nálady při odchodu. */
  function shiftPay(sim, mood) {
    const job = jobOf(sim);
    const levelBonus = 1 + sim.careerLevel * 0.22;
    const moodBonus = 0.75 + (clamp(mood, 0, 100) / 100) * 0.4;
    const skillKey = JOB_SKILL[sim.job];
    const skillMult = 1 + (skillKey && sim.skills ? skillLevel(sim.skills[skillKey] || 0) * 0.03 : 0);
    return Math.round(job.basePay * levelBonus * moodBonus * skillMult / 10) * 10;
  }
  /* Body kariéry potřebné na další úroveň. */
  function careerNeeded(level) { return 40 + level * 35; }
  /* Přidá body kariéry, vrátí true při povýšení. */
  function addCareerPoints(sim, points) {
    const trait = TRAITS[sim.trait] || {};
    const mult = (trait.effect && trait.effect.career) || 1;
    sim.careerPoints += points * mult;
    let promoted = false;
    while (sim.careerLevel < CAREER_TITLES.length - 1 && sim.careerPoints >= careerNeeded(sim.careerLevel)) {
      sim.careerPoints -= careerNeeded(sim.careerLevel);
      sim.careerLevel += 1;
      promoted = true;
    }
    return promoted;
  }

  /* Denní účty: základ + příplatek za vlastněná vylepšení. */
  function dailyBills(owned, state) {
    let sum = 650;
    for (const item of SHOP_ITEMS) if (owned && owned[item.id]) sum += Math.round(item.price * 0.008);
    if (state) {
      ensureV2(state);
      for (const placed of state.placed) {
        const item = D.CATALOG.find(i => i.id === placed.itemId);
        if (item) sum += Math.round(item.price * 0.002);
      }
      const tpl = D.HOUSE_TEMPLATES.find(t => t.id === state.house.template);
      if (tpl) sum += Math.round(tpl.price * 0.0015);
      if (state.house.pool !== "zadny") sum += 180;
      sum += Math.abs((state.house.thermostat || 21) - 21) * 28;
      if (state.loan && state.loan.balance > 0) sum += Math.min(state.loan.balance, state.loan.daily || 250);
    }
    return sum;
  }
  function sellPrice(item) { return Math.round(item.price * 0.55 / 10) * 10; }

  function clockOf(totalMinutes) {
    const day = Math.floor(totalMinutes / 1440) + 1;
    const m = ((totalMinutes % 1440) + 1440) % 1440;
    const hh = Math.floor(m / 60), mm = Math.floor(m % 60);
    return { day, hour: hh, minute: mm, text: String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") };
  }
  const DAY_NAMES = ["Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota", "Neděle"];
  function dayName(day) { return DAY_NAMES[(day - 1) % 7]; }

  function defaultNeeds() {
    return { hunger: 78, energy: 85, hygiene: 80, bladder: 85, fun: 70, social: 72 };
  }
  function defaultSkills() {
    const out = {};
    for (const key of Object.keys(SKILLS)) out[key] = 0;
    return out;
  }
  function skillLevel(points) { return clamp(Math.floor(Math.sqrt(Math.max(0, points)) / 2.2), 0, 10); }

  function makeSim(id, name, hair, clothes, skin, trait, job, x, y) {
    return {
      id, name, hair, clothes, skin, trait, job,
      stage: "adult", ageDays: 40, bornDay: 1, birthday: 5, parentIds: [],
      partnerId: null, married: false, pregnant: null, alive: true, occult: "human",
      traits: [trait], aspiration: null, aspirationProgress: 0, aspirationMilestone: 0,
      likes: {}, dislikes: {}, fear: null, emotion: "klid", sentiments: [],
      skinTone: skin, hairStyle: "Krátké", outfits: {}, outfit: "everyday",
      voice: "Střední", walk: "Normální", fame: 0, reputation: 50,
      schoolGrade: 0, university: null, degree: false, retired: false,
      occultNeed: 80, clubs: [], inventory: [], spouseId: null,
      careerLevel: 0, careerPoints: 0, skills: defaultSkills(), wish: null,
      needs: defaultNeeds(), x, y, dir: 1, walkPhase: 0,
      path: [], queue: [], current: null, atWorkUntil: 0, hidden: false,
      bubble: "", bubbleUntil: 0, idleCheckAt: 0
    };
  }

  /* Dítě: stage baby -> toddler -> child podle ageDays (herní dny). */
  const CHILD_STAGES = D.AGE_STAGES.slice(0, 3).map(s => ({ id: s.id, label: s.label, maxAge: s.maxAge, icon: s.icon }));
  function stageForAge(ageDays) {
    for (const s of D.AGE_STAGES) if (ageDays >= s.minAge && ageDays <= s.maxAge) return s.id;
    return "senior";
  }
  function stageLabel(stage) {
    const s = D.AGE_STAGES.find(c => c.id === stage);
    return s ? s.label : stage;
  }
  function isAdultStage(stage) { return ["youngAdult", "adult", "senior"].indexOf(stage) >= 0; }
  let uidCounter = 1;
  function uid(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + (uidCounter++); }

  function makeChild(name, parentA, parentB, day, x, y) {
    const child = makeSim(uid("dite"), name,
      (parentA && parentA.hair) || "#5a3a22", "#f2b134", (parentA && parentA.skin) || "#f2c49b",
      "spolecensky", "prodavac", x == null ? 62 : x, y == null ? 18 : y);
    child.stage = "baby";
    child.ageDays = 0;
    child.traits = ["spolecensky", "aktivni"];
    child.aspiration = "velka-rodina";
    child.bornDay = day;
    child.birthday = ((day - 1) % 28) + 1;
    child.parentIds = [parentA && parentA.id, parentB && parentB.id].filter(Boolean);
    child.needs = { hunger: 70, energy: 80, hygiene: 75, bladder: 70, fun: 75, social: 80 };
    return child;
  }

  function makePet(type, name, color, x, y) {
    return {
      id: uid(type), type, name, color: color || (type === "dog" ? "#b07a45" : "#8a8f98"),
      needs: { hunger: 80, energy: 85, fun: 75, clean: 85 },
      x: x == null ? 50 : x, y: y == null ? 39 : y, dir: 1, walkPhase: 0,
      path: [], target: null, waitUntil: 0, bubble: "", bubbleUntil: 0, relations: {}
    };
  }
  function petMood(pet) {
    const n = pet.needs;
    return clampNeed(n.hunger * 0.3 + n.energy * 0.25 + n.fun * 0.25 + n.clean * 0.2);
  }
  function decayPetNeeds(pet, minutes, owned) {
    for (const key of PET_NEED_KEYS) {
      let rate = PET_DECAY[key] * (minutes / 60);
      if (key === "fun" && pet.type === "cat" && owned && owned.scratcher) rate *= 0.55;
      if (key === "energy" && owned && owned.petBed) rate *= 0.8;
      pet.needs[key] = clampNeed(pet.needs[key] - rate);
    }
    return pet.needs;
  }
  function petRelation(pet, simId) {
    const v = pet.relations && pet.relations[simId];
    return typeof v === "number" ? v : 0;
  }
  function adjustPetRelation(pet, simId, delta) {
    if (!pet.relations) pet.relations = {};
    pet.relations[simId] = clamp(Math.round(petRelation(pet, simId) + delta), -100, 100);
    return pet.relations[simId];
  }

  /* Dovednosti: přidá body, vrátí novou úroveň, pokud stoupla. */
  function gainSkill(sim, actionId) {
    const entry = ACTION_SKILLS[actionId];
    if (!entry || !sim.skills) return null;
    const key = entry[0];
    const before = skillLevel(sim.skills[key] || 0);
    sim.skills[key] = (sim.skills[key] || 0) + entry[1];
    const after = skillLevel(sim.skills[key]);
    return after > before ? { skill: key, level: after } : null;
  }
  function skillBonus(sim, actionId) {
    const entry = ACTION_SKILLS[actionId];
    if (!entry || !sim.skills) return 1;
    return 1 + skillLevel(sim.skills[entry[0]] || 0) * 0.04;
  }

  function makeWish(rng, avoidId, stage) {
    let pool = WISH_TEMPLATES.filter(w => w.id !== avoidId);
    if (stage === "child" || stage === "teen") {
      pool = pool.filter(w => ["read2", "talk3", "tv2", "plant2", "study2", "joke2", "dance2"].includes(w.id));
    }
    if (!pool.length) pool = WISH_TEMPLATES;
    const t = pool[Math.floor(rng() * pool.length)];
    return { id: t.id, label: t.label, icon: t.icon, action: t.action, target: t.target, progress: 0, reward: t.reward };
  }
  /* Posune přání po dokončené akci; vrací odměnu při splnění, jinak 0. */
  function progressWish(sim, actionId) {
    if (!sim.wish || sim.wish.action !== actionId) return 0;
    sim.wish.progress += 1;
    if (sim.wish.progress >= sim.wish.target) {
      const reward = sim.wish.reward;
      sim.wish = null;
      return reward;
    }
    return 0;
  }

  function ensureDailyGoal(state) {
    const day = clockOf(state.totalMinutes || 480).day;
    if (state.dailyGoal && state.dailyGoal.day === day &&
        DAILY_GOALS.some(g => g.id === state.dailyGoal.id)) return state.dailyGoal;
    const hasChild = (state.sims || []).some(s => ["baby", "toddler", "child", "teen"].includes(s.stage));
    const hasPet = (state.pets || []).length > 0;
    const pool = DAILY_GOALS.filter(g => (!g.needsChild || hasChild) && (!g.needsPet || hasPet));
    const goal = pool[(day - 1) % pool.length];
    state.dailyGoal = { day, id: goal.id, progress: 0, done: false };
    return state.dailyGoal;
  }
  function dailyGoalDef(state) {
    const current = ensureDailyGoal(state);
    return DAILY_GOALS.find(g => g.id === current.id) || DAILY_GOALS[0];
  }
  /* Posune denní cíl; při splnění připíše odměnu a vrátí ji, jinak 0. */
  function progressDailyGoal(state, actionId) {
    const current = ensureDailyGoal(state);
    if (current.done) return 0;
    const goal = dailyGoalDef(state);
    if (!goal.actions.includes(actionId)) return 0;
    current.progress += 1;
    if (current.progress < goal.target) return 0;
    current.done = true;
    state.money += goal.reward;
    return goal.reward;
  }

  /* Kalendář: rok = 28 herních dní, roční období po 7 dnech. */
  const SEASONS = [
    { id: "jaro", label: "Jaro", icon: "🌸" },
    { id: "leto", label: "Léto", icon: "☀️" },
    { id: "podzim", label: "Podzim", icon: "🍂" },
    { id: "zima", label: "Zima", icon: "❄️" }
  ];
  function seasonOf(day) { return SEASONS[Math.floor(((day - 1) % 28) / 7)]; }
  function dayOfYear(day) { return ((day - 1) % 28) + 1; }
  const HOLIDAYS = {
    1: { label: "Nový rok", icon: "🎆" },
    7: { label: "Jarní slavnost", icon: "🌷" },
    14: { label: "Letní festival", icon: "🎪" },
    21: { label: "Podzimní posvícení", icon: "🎃" },
    25: { label: "Štědrý den", icon: "🎄" },
    28: { label: "Silvestr", icon: "🥂" },
    4: { label: "Den lásky", icon: "💘" }, 10: { label: "Velikonoce", icon: "🐣" },
    17: { label: "Letní slunovrat", icon: "🌞" }, 20: { label: "Halloween", icon: "🎃" },
    24: { label: "Adventní trh", icon: "🕯️" }
  };
  function holidayOf(day) { return HOLIDAYS[dayOfYear(day)] || null; }
  /* Počasí deterministicky z čísla dne (stejné po načtení savu). */
  function weatherOf(day) {
    const season = seasonOf(day).id;
    let h = (day * 2654435761) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    const r = (h % 100) / 100;
    if (season === "zima") return r < 0.45 ? { id: "snih", label: "Sněží", icon: "🌨️" } : r < 0.75 ? { id: "zatazeno", label: "Zataženo", icon: "☁️" } : { id: "slunecno", label: "Slunečno", icon: "☀️" };
    if (season === "leto") return r < 0.45 ? { id: "slunecno", label: "Slunečno", icon: "☀️" } : r < 0.62 ? { id: "horko", label: "Vlna horka", icon: "🥵" } : r < 0.85 ? { id: "zatazeno", label: "Polojasno", icon: "🌤️" } : { id: "bourka", label: "Bouřka", icon: "⛈️" };
    if (season === "podzim") return r < 0.35 ? { id: "dest", label: "Prší", icon: "🌧️" } : r < 0.55 ? { id: "mlha", label: "Mlha", icon: "🌫️" } : r < 0.75 ? { id: "vitr", label: "Větrno", icon: "💨" } : { id: "slunecno", label: "Slunečno", icon: "☀️" };
    return r < 0.5 ? { id: "slunecno", label: "Slunečno", icon: "☀️" } : r < 0.8 ? { id: "zatazeno", label: "Polojasno", icon: "🌤️" } : { id: "dest", label: "Přeháňky", icon: "🌦️" };
  }

  const PREGNANCY_DAYS = 3;
  const BABY_NAMES = ["Ema", "Jonáš", "Sofie", "Matěj", "Anna", "Filip", "Klára", "Adam", "Nela", "Vojtěch"];
  /* Šance na otěhotnění při akci Zkusit miminko podle vztahu. */
  function pregnancyChance(relation) {
    if (relation < 65) return 0;
    return clamp(0.45 + (relation - 65) * 0.012, 0, 0.85);
  }
  function canTryBaby(state, a, b) {
    if (!a || !b || !isAdultStage(a.stage) || !isAdultStage(b.stage) || a.stage === "senior" || b.stage === "senior") return false;
    if (a.partnerId !== b.id || b.partnerId !== a.id) return false;
    if (a.pregnant || b.pregnant) return false;
    if (state.sims.length >= HOUSEHOLD_LIMIT) return false;
    return getRelation(state, a.id, b.id) >= 65;
  }

  /* Výchozí rodina v3.0.3: 2 dospělí partneři + šestiletá holka.
     Dětský stupeň začíná na ageDays 7 (viz AGE_STAGES), proto je věk 7. */
  function makeDefaultGirl(child, day) {
    child.stage = "child";
    child.ageDays = 7;
    child.bornDay = Math.max(1, (day || 1) - child.ageDays);
    child.parentIds = ["anna", "martin"];
    child.partnerId = null; child.spouseId = null; child.married = false;
    child.pregnant = null;
    /* Povolání dítě nemá; job je jen technický zástupný údaj jako u makeChild. */
    child.job = "prodavac"; child.careerLevel = 0; child.careerPoints = 0;
    child.retired = false; child.university = null; child.degree = false;
    child.schoolGrade = 60;
    child.trait = "spolecensky";
    child.traits = ["spolecensky", "aktivni", "vtipalek"];
    child.aspiration = "milovnik-zvirat";
    child.aspirationProgress = 0; child.aspirationMilestone = 0;
    child.hairStyle = "Cop"; child.voice = "Vysoký"; child.walk = "Energická";
    child.fear = "Tma"; child.fame = 0; child.clubs = []; child.sentiments = [];
    child.occult = "human"; child.occultNeed = 80;
    child.likes = { food: "Dort", color: "Růžová", music: "Pop", activity: "Malování" };
    child.skills = defaultSkills();
    child.skills.creativity = 15; child.skills.charisma = 15;
    const wish = WISH_TEMPLATES.find(w => w.id === "joke2");
    child.wish = { id: wish.id, label: wish.label, icon: wish.icon, action: wish.action,
      target: wish.target, progress: 0, reward: wish.reward };
    child.current = null; child.queue = []; child.path = [];
    child.hidden = false; child.atWorkUntil = 0; child.bubble = ""; child.bubbleUntil = 0;
    delete child.lastWorkDay;
    return child;
  }
  function setupDefaultFamily(state) {
    const anna = state.sims.find(s => s.id === "anna");
    const martin = state.sims.find(s => s.id === "martin");
    const elena = state.sims.find(s => s.id === "elena");
    if (!anna || !martin || !elena) return false;
    anna.partnerId = "martin"; martin.partnerId = "anna";
    if (anna.spouseId === "elena") anna.spouseId = null;
    if (martin.spouseId === "elena") martin.spouseId = null;
    if (anna.pregnant && anna.pregnant.partnerId === "elena") anna.pregnant.partnerId = "martin";
    if (martin.pregnant && martin.pregnant.partnerId === "elena") martin.pregnant.partnerId = "anna";
    makeDefaultGirl(elena, clockOf(state.totalMinutes || 480).day);
    if (!state.relations || typeof state.relations !== "object") state.relations = {};
    if (!state.romance || typeof state.romance !== "object") state.romance = {};
    delete state.romance[relationKey("anna", "elena")];
    delete state.romance[relationKey("martin", "elena")];
    const atLeast = (a, b, value) => {
      const now = getRelation(state, a, b);
      if (now < value) adjustRelation(state, a, b, value - now);
    };
    atLeast("anna", "martin", 75);
    atLeast("anna", "elena", 80);
    atLeast("martin", "elena", 80);
    const romance = getRomance(state, "anna", "martin");
    if (romance < 70) adjustRomance(state, "anna", "martin", 70 - romance);
    if (state.dailyGoal && !state.dailyGoal.progress && !state.dailyGoal.done) {
      state.dailyGoal = null; ensureDailyGoal(state);
    }
    state.familyV303 = true;
    return true;
  }

  function createInitialState() {
    const sims = [
      makeSim("anna", "Anna", "#6b3a1f", "#e2543e", "#f2c49b", "kuchar", "ucitel", 15, 26),
      makeSim("martin", "Martin", "#2e2018", "#2f5d8a", "#e8b58c", "pracovity", "programator", 28, 67),
      makeSim("elena", "Elena", "#6b3a1f", "#e56b9a", "#f6cfa8", "spolecensky", "prodavac", 63, 26)
    ];
    sims[0].birthday = 4; sims[1].birthday = 11; sims[2].birthday = 19;
    sims[0].hairStyle = "Dlouhé rovné"; sims[1].hairStyle = "Krátké";
    sims[0].skills.cooking = 30; sims[1].skills.logic = 30;
    sims[0].traits = ["kuchar", "rodinny", "gurman"]; sims[0].aspiration = "sef-kuchyne";
    sims[1].traits = ["pracovity", "genius", "introvert"]; sims[1].aspiration = "programatorsky-guru";
    sims[0].likes = { food: "Pizza", color: "Zelená", music: "Folk", activity: "Vaření" };
    sims[1].likes = { food: "Sushi", color: "Modrá", music: "Elektronika", activity: "Hry" };
    const state = {
      saveVersion: SAVE_VERSION,
      version: VERSION,
      totalMinutes: 8 * 60, /* Den 1, 08:00 */
      money: 6000,
      speed: 1,
      selectedId: "anna",
      sims,
      pets: [],
      relations: {},
      owned: {},
      diary: [],
      nextEventAt: 8 * 60 + 300,
      lastBillDay: 1,
      lastDaySeen: 1,
      neighbor: null,
      eventBag: [],
      stats: { actionsDone: 0, eventsSeen: 0, shiftsDone: 0, babiesBorn: 0, petsBought: 0 }
    };
    ensureV2(state);
    let seed = 7;
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const sim of sims) sim.wish = makeWish(rng);
    setupDefaultFamily(state);
    addDiary(state, "🏠 Rodina se nastěhovala: Anna, Martin a jejich šestiletá Elena. Jména si můžeš změnit tlačítkem ✏️ Upravit jméno a vzhled.");
    return state;
  }

  function addDiary(state, text) {
    const c = clockOf(state.totalMinutes);
    state.diary.unshift({ day: c.day, time: c.text, text });
    if (state.diary.length > 200) state.diary.length = 200;
  }

  /* Výběr události bez opakování, dokud se nevyčerpá balíček. rng: () => 0..1 */
  function pickEvent(state, rng) {
    ensureV2(state);
    state.eventBag = (state.eventBag || []).filter(id => {
      const ev = EVENTS.find(e => e.id === id);
      return ev && eventEligible(state, ev);
    });
    if (!state.eventBag || state.eventBag.length === 0) {
      state.eventBag = EVENTS.filter(e => eventEligible(state, e)).map(e => e.id);
      for (let i = state.eventBag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = state.eventBag[i]; state.eventBag[i] = state.eventBag[j]; state.eventBag[j] = t;
      }
    }
    const id = state.eventBag.pop();
    return EVENTS.find(e => e.id === id) || EVENTS[0];
  }

  function fillText(text, name, other) {
    return String(text || "").replace(/\{name\}/g, name).replace(/\{other\}/g, other);
  }

  /* Aplikuje dopady volby události. sim/other jsou objekty postaviček. */
  function applyEventChoice(state, choice, sim, other) {
    const fx = choice.effects || {};
    if (fx.money) state.money += fx.money;
    if (fx.relation && sim && other) adjustRelation(state, sim.id, other.id, fx.relation);
    if (fx.needs && sim) applyNeedEffects(sim, fx.needs);
    if (fx.needsAll) for (const s of state.sims) if (!s.hidden) applyNeedEffects(s, fx.needsAll);
    let promoted = false;
    if (fx.career && sim) promoted = addCareerPoints(sim, fx.career);
    ensureV2(state);
    state.memories.unshift("📖 " + (choice.label || "Událost"));
    state.memories = state.memories.slice(0, 60);
    return { promoted };
  }

  /* ================= Kompletní edice v2: systémy ================= */
  function defaultHouse() {
    return { template: "garsonka", floor: "laminat", wall: "bila", roof: "sedlova",
      window: "zakladni", door: "zakladni", pool: "zadny", garden: "travnik",
      fence: "zadny", thermostat: 21 };
  }
  function ensureSimV2(sim) {
    if (!Array.isArray(sim.traits) || !sim.traits.length) sim.traits = [sim.trait || "lenoch"];
    sim.traits = sim.traits.filter(t => TRAITS[t]).slice(0, 3);
    if (!sim.traits.length) sim.traits = ["lenoch"];
    sim.trait = sim.traits[0];
    if (!D.ASPIRATIONS.some(a => a.id === sim.aspiration)) sim.aspiration = null;
    sim.aspirationProgress = Math.max(0, Number(sim.aspirationProgress) || 0);
    sim.aspirationMilestone = clamp(Math.floor(Number(sim.aspirationMilestone) || 0), 0, 4);
    sim.likes = sim.likes && typeof sim.likes === "object" ? sim.likes : {};
    sim.dislikes = sim.dislikes && typeof sim.dislikes === "object" ? sim.dislikes : {};
    sim.fear = typeof sim.fear === "string" ? sim.fear : null;
    sim.emotion = typeof sim.emotion === "string" ? sim.emotion : "klid";
    sim.sentiments = Array.isArray(sim.sentiments) ? sim.sentiments.slice(0, 12) : [];
    sim.hairStyle = D.HAIR_STYLES.includes(sim.hairStyle) ? sim.hairStyle : "Krátké";
    sim.outfits = sim.outfits && typeof sim.outfits === "object" ? sim.outfits : {};
    for (const cat of D.OUTFIT_CATS) if (!sim.outfits[cat]) sim.outfits[cat] = sim.clothes || "#2f5d8a";
    sim.outfit = D.OUTFIT_CATS.includes(sim.outfit) ? sim.outfit : "everyday";
    sim.voice = D.VOICES.includes(sim.voice) ? sim.voice : "Střední";
    sim.walk = D.WALKS.includes(sim.walk) ? sim.walk : "Normální";
    sim.fame = clamp(Number(sim.fame) || 0, 0, 100);
    sim.reputation = clamp(Number(sim.reputation == null ? 50 : sim.reputation) || 0, 0, 100);
    sim.schoolGrade = clamp(Number(sim.schoolGrade) || 0, 0, 100);
    sim.university = sim.university && typeof sim.university === "object" ? sim.university : null;
    sim.degree = !!sim.degree; sim.retired = !!sim.retired;
    sim.married = !!sim.married;
    sim.alive = sim.alive !== false;
    if (!D.OCCULTS.some(o => o.id === sim.occult)) sim.occult = sim.alive ? "human" : "ghost";
    sim.occultNeed = clampNeed(Number(sim.occultNeed == null ? 80 : sim.occultNeed) || 0);
    sim.clubs = Array.isArray(sim.clubs) ? sim.clubs.filter(id => D.CLUBS.some(c => c.id === id)) : [];
    sim.inventory = Array.isArray(sim.inventory) ? sim.inventory : [];
    sim.skills = Object.assign(defaultSkills(), sim.skills || {});
    for (const k of Object.keys(SKILLS)) sim.skills[k] = Math.max(0, Number(sim.skills[k]) || 0);
    if (sim.ageDays == null) sim.ageDays = sim.stage === "adult" ? 40 : 0;
    return sim;
  }
  function ensureV2(state) {
    if (!state.house || typeof state.house !== "object") state.house = defaultHouse();
    state.house = Object.assign(defaultHouse(), state.house);
    state.house.thermostat = clamp(Number(state.house.thermostat) || 21, 16, 28);
    state.placed = Array.isArray(state.placed) ? state.placed.filter(p => p && D.CATALOG.some(i => i.id === p.itemId)) : [];
    state.inventory = Array.isArray(state.inventory) ? state.inventory : [];
    state.collection = Array.isArray(state.collection) ? state.collection.filter(id => D.COLLECTIBLES.some(c => c.id === id)) : [];
    state.pantry = state.pantry && typeof state.pantry === "object" ? state.pantry : {};
    for (const ing of D.INGREDIENTS) state.pantry[ing.id] = Math.max(0, Math.floor(Number(state.pantry[ing.id]) || 0));
    state.gardenPlots = Array.isArray(state.gardenPlots) ? state.gardenPlots : [];
    state.romance = state.romance && typeof state.romance === "object" ? state.romance : {};
    state.npcRelations = state.npcRelations && typeof state.npcRelations === "object" ? state.npcRelations : {};
    state.business = state.business && typeof state.business === "object" ? state.business : null;
    state.loan = state.loan && typeof state.loan === "object" ? state.loan : { balance: 0, daily: 250 };
    state.loan.balance = Math.max(0, Math.round(Number(state.loan.balance) || 0));
    state.legacyPoints = Math.max(0, Math.round(Number(state.legacyPoints) || 0));
    state.generation = Math.max(1, Math.floor(Number(state.generation) || 1));
    state.deceased = Array.isArray(state.deceased) ? state.deceased : [];
    state.achievements = Array.isArray(state.achievements) ? state.achievements : [];
    state.challenge = typeof state.challenge === "string" ? state.challenge : null;
    state.memories = Array.isArray(state.memories) ? state.memories.slice(0, 60) : [];
    state.settings = Object.assign({ occult: true, aging: true, autonomy: true }, state.settings || {});
    state.stats = Object.assign({ actionsDone: 0, eventsSeen: 0, shiftsDone: 0, babiesBorn: 0, petsBought: 0,
      travels: 0, parties: 0, harvests: 0, finds: 0, gigs: 0, businessEarned: 0, spells: 0, weddings: 0,
      schoolDays: 0, sleepActions: 0, dailyGoalsDone: 0, minNeedObserved: 100,
      lowNeedMinutes: 0, minMoneyObserved: state.money == null ? 0 : state.money },
      state.stats || {});
    ensureDailyGoal(state);
    if (Array.isArray(state.sims)) for (const sim of state.sims) ensureSimV2(sim);
    return state;
  }
  function catalogItem(id) { return D.CATALOG.find(i => i.id === id) || null; }
  const PLACEMENT_SLOTS = [];
  (function () {
    const rooms = { kitchen: [4, 18, 44, 29], bedroom: [54, 18, 96, 29], hallway: [4, 35, 92, 43],
      living: [4, 50, 60, 74], bathroom: [69, 58, 95, 74] };
    for (const [room, [x1, y1, x2, y2]] of Object.entries(rooms)) {
      for (let y = y1; y <= y2; y += 6) for (let x = x1; x <= x2; x += 9) {
        PLACEMENT_SLOTS.push({ room, x, y });
      }
    }
  })();
  function freeSlot(state, room) {
    const used = new Set(state.placed.map(p => p.x + "," + p.y));
    return PLACEMENT_SLOTS.find(s => s.room === room && !used.has(s.x + "," + s.y)) ||
      PLACEMENT_SLOTS.find(s => !used.has(s.x + "," + s.y)) || null;
  }
  function buyCatalogItem(state, itemId) {
    ensureV2(state);
    const item = catalogItem(itemId);
    if (!item) return { ok: false, error: "Položka neexistuje." };
    if (state.money < item.price) return { ok: false, error: "Málo peněz." };
    const slot = freeSlot(state, item.room);
    if (!slot) return { ok: false, error: "V domě už není volné místo." };
    state.money -= item.price;
    const placed = { uid: uid("vec"), itemId, x: slot.x, y: slot.y, room: slot.room, rot: 0 };
    state.placed.push(placed);
    return { ok: true, item, placed };
  }
  function sellPlaced(state, placedUid) {
    ensureV2(state);
    const idx = state.placed.findIndex(p => p.uid === placedUid);
    if (idx < 0) return { ok: false };
    const item = catalogItem(state.placed[idx].itemId);
    state.placed.splice(idx, 1);
    const price = sellPrice(item);
    state.money += price;
    return { ok: true, item, price };
  }
  function movePlaced(state, placedUid) {
    ensureV2(state);
    const placed = state.placed.find(p => p.uid === placedUid);
    if (!placed) return { ok: false };
    const used = new Set(state.placed.filter(p => p !== placed).map(p => p.x + "," + p.y));
    const candidates = PLACEMENT_SLOTS.filter(s => !used.has(s.x + "," + s.y));
    const cur = candidates.findIndex(s => s.x === placed.x && s.y === placed.y);
    const next = candidates[(cur + 1) % candidates.length];
    if (!next) return { ok: false };
    placed.x = next.x; placed.y = next.y; placed.room = next.room;
    return { ok: true, placed };
  }
  function rotatePlaced(state, placedUid) {
    const placed = (state.placed || []).find(p => p.uid === placedUid);
    if (!placed) return { ok: false };
    placed.rot = ((placed.rot || 0) + 90) % 360;
    return { ok: true, placed };
  }
  function usePlacedItem(state, sim, placedUid) {
    ensureV2(state);
    const placed = state.placed.find(p => p.uid === placedUid);
    if (!placed || !sim) return { ok: false };
    const item = catalogItem(placed.itemId);
    applyNeedEffects(sim, { [item.need]: item.effect, fun: Math.round(item.comfort * 1.5) });
    if (sim.skills && item.skill) sim.skills[item.skill] = (sim.skills[item.skill] || 0) + 5;
    return { ok: true, item };
  }
  function applyBuildOption(state, groupId, optionId) {
    ensureV2(state);
    const group = D.BUILD_GROUPS.find(g => g.id === groupId);
    if (!group) return { ok: false, error: "Skupina neexistuje." };
    const option = group.options.find(o => o.id === optionId);
    if (!option) return { ok: false, error: "Volba neexistuje." };
    if (state.house[groupId] === optionId) return { ok: false, error: "Už je nastaveno." };
    if (state.money < option.price) return { ok: false, error: "Málo peněz." };
    state.money -= option.price;
    state.house[groupId] = optionId;
    return { ok: true, option };
  }
  function houseComfort(state) {
    ensureV2(state);
    let sum = 0;
    for (const group of D.BUILD_GROUPS) {
      const opt = group.options.find(o => o.id === state.house[group.id]);
      if (opt) sum += opt.bonus || 0;
    }
    for (const p of state.placed) { const it = catalogItem(p.itemId); if (it) sum += it.comfort / 4; }
    return Math.round(sum);
  }
  function romanceKey(a, b) { return relationKey(a, b); }
  function getRomance(state, a, b) {
    ensureV2(state);
    const v = state.romance[romanceKey(a, b)];
    return typeof v === "number" ? v : 0;
  }
  function adjustRomance(state, a, b, delta) {
    ensureV2(state);
    const key = romanceKey(a, b);
    state.romance[key] = clamp(Math.round(getRomance(state, a, b) + delta), -100, 100);
    return state.romance[key];
  }
  function emotionOf(sim) {
    const mood = moodOf(sim);
    if (sim.occult === "ghost") return "👻 Duchovní klid";
    if (mood >= 82) return "🤩 Nadšený/á";
    if (mood >= 65) return "😊 Spokojený/á";
    if (mood >= 48) return "😐 Klidný/á";
    if (mood >= 32) return "😟 Napjatý/á";
    return "😫 Vyčerpaný/á";
  }
  function applySocial2(state, actor, target, interactionId) {
    ensureV2(state);
    const inter = D.SOCIAL2.find(i => i.id === interactionId);
    if (!inter || !actor || !target) return { ok: false };
    adjustRelation(state, actor.id, target.id, inter.friendship);
    adjustRomance(state, actor.id, target.id, inter.romance);
    applyNeedEffects(actor, inter.effects);
    applyNeedEffects(target, inter.effects, 0.7);
    actor.emotion = inter.sentiment; target.emotion = inter.sentiment;
    for (const sim of [actor, target]) {
      sim.sentiments.unshift({ text: inter.sentiment + " – " + inter.label, day: clockOf(state.totalMinutes).day });
      sim.sentiments = sim.sentiments.slice(0, 12);
    }
    if (inter.category === "zlomyslne") actor.reputation = clamp(actor.reputation - 3, 0, 100);
    else actor.reputation = clamp(actor.reputation + 1, 0, 100);
    if (actor.skills) actor.skills.charisma = (actor.skills.charisma || 0) + 4;
    if (inter.id === "romanticke-svatba") return marry(state, actor, target);
    if (inter.id === "zlomyslne-rozchod-navrhnout") return divorce(state, actor, target);
    return { ok: true, interaction: inter };
  }
  function marry(state, a, b) {
    ensureV2(state);
    a.partnerId = b.id; b.partnerId = a.id; a.married = true; b.married = true;
    a.spouseId = b.id; b.spouseId = a.id;
    adjustRelation(state, a.id, b.id, 15); adjustRomance(state, a.id, b.id, 20);
    state.stats.weddings++;
    addDiary(state, "💒 " + a.name + " a " + b.name + " měli svatbu!");
    state.memories.unshift("💒 Svatba: " + a.name + " a " + b.name);
    return { ok: true, married: true };
  }
  function divorce(state, a, b) {
    ensureV2(state);
    if (a.partnerId === b.id) a.partnerId = null;
    if (b.partnerId === a.id) b.partnerId = null;
    a.married = false; b.married = false; a.spouseId = null; b.spouseId = null;
    adjustRelation(state, a.id, b.id, -25); adjustRomance(state, a.id, b.id, -40);
    addDiary(state, "💔 " + a.name + " a " + b.name + " se rozešli / rozvedli.");
    return { ok: true, divorced: true };
  }
  function addSimCAS(state, opts) {
    ensureV2(state);
    if (state.sims.length >= HOUSEHOLD_LIMIT) return { ok: false, error: "Domácnost je plná (max 8)." };
    const o = opts || {};
    const stage = D.AGE_STAGES.some(s => s.id === o.stage) ? o.stage : "adult";
    const stageDef = D.AGE_STAGES.find(s => s.id === stage);
    const sim = makeSim(uid("sim"), (o.name || "Nový člen").slice(0, 20),
      o.hair || "#5a3a22", o.clothes || "#2f5d8a", o.skin || "#f2c49b",
      (o.traits && o.traits[0]) || "spolecensky", o.job || "prodavac", 50, 39.5);
    sim.stage = stage;
    sim.ageDays = stageDef.minAge + 1;
    sim.bornDay = Math.max(1, clockOf(state.totalMinutes).day - sim.ageDays);
    sim.traits = (o.traits || [sim.trait]).filter(t => TRAITS[t]).slice(0, 3);
    if (!sim.traits.length) sim.traits = ["spolecensky"];
    sim.trait = sim.traits[0];
    sim.aspiration = o.aspiration || D.ASPIRATIONS[0].id;
    sim.hairStyle = o.hairStyle || "Krátké";
    sim.voice = o.voice || "Střední"; sim.walk = o.walk || "Normální";
    sim.likes = o.likes || {}; sim.dislikes = o.dislikes || {}; sim.fear = o.fear || null;
    ensureSimV2(sim);
    state.sims.push(sim);
    addDiary(state, "👋 Do domácnosti přišel/přišla " + sim.name + " (" + stageLabel(stage) + ").");
    return { ok: true, sim };
  }
  function removeSim(state, simId) {
    ensureV2(state);
    if (state.sims.length <= 1) return { ok: false, error: "Poslední člen nemůže odejít." };
    const idx = state.sims.findIndex(s => s.id === simId);
    if (idx < 0) return { ok: false };
    const [sim] = state.sims.splice(idx, 1);
    for (const s of state.sims) if (s.partnerId === simId) { s.partnerId = null; s.married = false; }
    if (state.selectedId === simId) state.selectedId = state.sims[0].id;
    addDiary(state, "🚪 " + sim.name + " se odstěhoval/a z domácnosti.");
    return { ok: true, sim };
  }
  function familyTree(state) {
    ensureV2(state);
    const rows = state.sims.map(sim => ({
      name: sim.name, stage: stageLabel(sim.stage),
      parents: (sim.parentIds || []).map(id => {
        const p = state.sims.find(s => s.id === id) || state.deceased.find(d => d.id === id);
        return p ? p.name : "?";
      }),
      partner: sim.partnerId ? (state.sims.find(s => s.id === sim.partnerId) || {}).name || null : null
    }));
    return { generation: state.generation, legacyPoints: state.legacyPoints, rows, deceased: state.deceased };
  }
  function ageOneDay(state, rng) {
    ensureV2(state);
    const rand = rng || Math.random;
    const notes = [];
    if (state.settings.aging === false) return notes;
    for (const sim of state.sims.slice()) {
      if (sim.alive === false || sim.occult === "ghost") continue;
      sim.ageDays = (sim.ageDays || 0) + 1;
      const newStage = stageForAge(sim.ageDays);
      if (newStage !== sim.stage) {
        const old = sim.stage;
        sim.stage = newStage;
        notes.push("🎂 " + sim.name + " vyrostl/a: " + stageLabel(old) + " → " + stageLabel(newStage) + ".");
        if (newStage === "youngAdult") state.legacyPoints += 25;
        if (newStage === "senior") { sim.retired = true; notes.push("🧓 " + sim.name + " je v důchodu, pobírá penzi."); }
        if (newStage === "child") notes.push("🎒 " + sim.name + " začne chodit do školy.");
        if (newStage === "teen") notes.push("🧑‍🎓 " + sim.name + " může na brigády a později univerzitu.");
      }
      /* Smrt stářím / vzácná nehoda při kritických potřebách – šetrně, duch zůstává. */
      const deathChance = sim.stage === "senior" ? Math.max(0, (sim.ageDays - 102)) * 0.025 :
        (Math.min(sim.needs.hunger, sim.needs.energy) <= 0 ? 0.01 : 0);
      if (rand() < deathChance) {
        sim.alive = false; sim.occult = "ghost"; sim.current = null; sim.queue = []; sim.hidden = false;
        state.deceased.push({ id: sim.id, name: sim.name, day: clockOf(state.totalMinutes).day });
        state.legacyPoints += 50;
        notes.push("🕯️ " + sim.name + " v klidu odešel/odešla. Duch zůstává doma a může strašit i pomáhat.");
        state.memories.unshift("🕯️ Vzpomínka na " + sim.name);
      }
      if (sim.retired) state.money += 650;
    }
    /* Podnik, půjčka, daně */
    if (state.business) {
      const rev = Math.round((state.business.level || 1) * 900 * (0.7 + rand() * 0.7) -
        (state.business.employees || 0) * 450);
      state.money += rev;
      state.stats.businessEarned += Math.max(0, rev);
      notes.push("🏪 Podnik " + state.business.label + ": denní výsledek " + (rev >= 0 ? "+" : "") + rev + " Kč.");
    }
    if (state.loan.balance > 0) {
      const pay = Math.min(state.loan.balance, state.loan.daily || 250);
      state.loan.balance -= pay;
      notes.push("🏦 Splátka půjčky −" + pay + " Kč, zbývá " + state.loan.balance + " Kč.");
    }
    const day = clockOf(state.totalMinutes).day;
    if (day % 7 === 0) {
      const tax = Math.max(0, Math.round(state.money * 0.01));
      if (tax > 0) { state.money -= tax; notes.push("🧾 Týdenní daně a poplatky −" + tax + " Kč."); }
    }
    for (const note of notes) addDiary(state, note);
    return notes;
  }
  function transformOccult(state, sim, occultId) {
    ensureV2(state);
    if (state.settings.occult === false) return { ok: false, error: "Nadpřirozeno je vypnuté v nastavení." };
    if (!D.OCCULTS.some(o => o.id === occultId)) return { ok: false };
    sim.occult = occultId;
    if (occultId === "ghost") sim.alive = false;
    if (occultId === "human") sim.alive = true;
    sim.occultNeed = 85;
    addDiary(state, "🔮 " + sim.name + " je teď " + D.OCCULTS.find(o => o.id === occultId).label + ".");
    return { ok: true };
  }
  function castSpell(state, sim, spellId) {
    ensureV2(state);
    if (state.settings.occult === false) return { ok: false, error: "Nadpřirozeno je vypnuté." };
    const spell = D.SPELLS.find(s => s.id === spellId);
    if (!spell) return { ok: false };
    if (skillLevel(sim.skills.magic || 0) < spell.skillReq) return { ok: false, error: "Chybí úroveň magie " + spell.skillReq + "." };
    if (state.money < spell.cost) return { ok: false, error: "Málo peněz na suroviny." };
    state.money -= spell.cost;
    applyNeedEffects(sim, { [spell.need]: spell.effect, fun: 14 });
    sim.skills.magic = (sim.skills.magic || 0) + 7;
    sim.occultNeed = clampNeed((sim.occultNeed || 80) - 12);
    state.stats.spells++;
    if (spell.label.indexOf("Protilátka") >= 0) { sim.occult = "human"; sim.alive = true; }
    if (spell.label.indexOf("mládí") >= 0) { sim.ageDays = Math.max(21, sim.ageDays - 14); sim.stage = stageForAge(sim.ageDays); }
    addDiary(state, "🪄 " + sim.name + ": " + spell.label + ".");
    return { ok: true, spell };
  }
  function travelToPlace(state, sim, placeId, rng, prepaid) {
    ensureV2(state);
    const place = D.PLACES.find(p => p.id === placeId);
    if (!place || !sim) return { ok: false };
    if (!prepaid && state.money < place.cost) return { ok: false, error: "Málo peněz na výlet." };
    if (!prepaid) state.money -= place.cost;
    applyNeedEffects(sim, { [place.need]: 34, fun: 28, social: 16, energy: -14, hunger: -10 });
    if (sim.skills && place.skill) sim.skills[place.skill] = (sim.skills[place.skill] || 0) + 9;
    state.stats.travels++;
    let find = null;
    const rand = rng || Math.random;
    if (rand() < 0.55) {
      find = D.COLLECTIBLES[Math.floor(rand() * D.COLLECTIBLES.length)];
      if (!state.collection.includes(find.id)) state.collection.push(find.id);
      state.stats.finds++;
    }
    addDiary(state, place.icon + " " + sim.name + " navštívil/a " + place.label + "." +
      (find ? " Nález do sbírky: " + find.icon + " " + find.label + "." : ""));
    return { ok: true, place, find };
  }
  function hostParty(state, partyId, npcId, prepaid) {
    ensureV2(state);
    const party = D.PARTIES.find(p => p.id === partyId);
    if (!party) return { ok: false };
    if (!prepaid && state.money < party.cost) return { ok: false, error: "Málo peněz na večírek." };
    if (!prepaid) state.money -= party.cost;
    for (const sim of state.sims) if (sim.alive !== false) applyNeedEffects(sim, { fun: 36, social: 38, energy: -14, hunger: 16 });
    if (npcId) state.npcRelations[npcId] = clamp((state.npcRelations[npcId] || 0) + 18, -100, 100);
    state.stats.parties++;
    addDiary(state, party.icon + " Domácnost uspořádala: " + party.label + ".");
    state.memories.unshift(party.icon + " " + party.label);
    return { ok: true, party };
  }
  function buyIngredients(state, ingredientId, qty) {
    ensureV2(state);
    const ing = D.INGREDIENTS.find(i => i.id === ingredientId);
    if (!ing) return { ok: false };
    const n = Math.max(1, Math.floor(qty || 1));
    const cost = ing.price * n;
    if (state.money < cost) return { ok: false, error: "Málo peněz." };
    state.money -= cost;
    state.pantry[ing.id] += n;
    return { ok: true, ingredient: ing, qty: n };
  }
  function cookRecipe(state, sim, recipeId) {
    ensureV2(state);
    const recipe = D.RECIPES.find(r => r.id === recipeId);
    if (!recipe || !sim) return { ok: false };
    if (skillLevel(sim.skills.cooking || 0) < recipe.skillReq) return { ok: false, error: "Chybí vaření úroveň " + recipe.skillReq + "." };
    const missing = recipe.ingredients.filter(name => {
      const ing = D.INGREDIENTS.find(i => i.label === name);
      return !ing || state.pantry[ing.id] < 1;
    });
    if (missing.length) {
      if (state.money < recipe.price) return { ok: false, error: "Chybí suroviny: " + missing.join(", ") + "." };
      state.money -= recipe.price;
    } else {
      for (const name of recipe.ingredients) {
        const ing = D.INGREDIENTS.find(i => i.label === name);
        state.pantry[ing.id]--;
      }
    }
    const quality = 1 + skillLevel(sim.skills.cooking || 0) * 0.05;
    applyNeedEffects(sim, { hunger: recipe.hunger * quality, fun: recipe.fun });
    sim.skills.cooking = (sim.skills.cooking || 0) + 7;
    progressAspiration(state, sim, "cook");
    addDiary(state, "🍽️ " + sim.name + " uvařil/a " + recipe.label + ".");
    return { ok: true, recipe };
  }
  function plantCrop(state, plantId) {
    ensureV2(state);
    const plant = D.PLANTS.find(p => p.id === plantId);
    if (!plant) return { ok: false };
    if (state.money < plant.seedPrice) return { ok: false, error: "Málo peněz na semínka." };
    if (state.gardenPlots.length >= 12) return { ok: false, error: "Zahrada je plná (12 záhonů)." };
    state.money -= plant.seedPrice;
    const plot = { uid: uid("zahon"), plantId, plantedDay: clockOf(state.totalMinutes).day, readyDay: clockOf(state.totalMinutes).day + plant.growDays };
    state.gardenPlots.push(plot);
    return { ok: true, plant, plot };
  }
  function harvestCrop(state, plotUid, sim) {
    ensureV2(state);
    const idx = state.gardenPlots.findIndex(p => p.uid === plotUid);
    if (idx < 0) return { ok: false };
    const plot = state.gardenPlots[idx];
    const plant = D.PLANTS.find(p => p.id === plot.plantId);
    if (clockOf(state.totalMinutes).day < plot.readyDay) return { ok: false, error: "Ještě neroste, hotovo den " + plot.readyDay + "." };
    state.gardenPlots.splice(idx, 1);
    state.money += plant.harvestValue;
    state.stats.harvests++;
    if (sim && sim.skills) sim.skills.gardening = (sim.skills.gardening || 0) + 8;
    addDiary(state, "🧺 Sklizeň: " + plant.label + " prodána za " + plant.harvestValue + " Kč.");
    return { ok: true, plant, value: plant.harvestValue };
  }
  function findCollectible(state, rng) {
    ensureV2(state);
    const rand = rng || Math.random;
    const item = D.COLLECTIBLES[Math.floor(rand() * D.COLLECTIBLES.length)];
    if (!state.collection.includes(item.id)) state.collection.push(item.id);
    state.stats.finds++;
    return item;
  }
  function sellCollectible(state, collectibleId) {
    ensureV2(state);
    const idx = state.collection.indexOf(collectibleId);
    if (idx < 0) return { ok: false };
    const item = D.COLLECTIBLES.find(c => c.id === collectibleId);
    state.collection.splice(idx, 1);
    state.money += item.value;
    return { ok: true, item };
  }
  function completeGig(state, sim, gigId) {
    ensureV2(state);
    const gig = D.GIGS.find(g => g.id === gigId);
    if (!gig || !sim) return { ok: false };
    state.money += gig.pay;
    applyNeedEffects(sim, { energy: -16, hunger: -10, fun: -4, social: 10 });
    if (sim.skills && gig.skill) sim.skills[gig.skill] = (sim.skills[gig.skill] || 0) + 8;
    state.stats.gigs++;
    addDiary(state, "🧾 " + sim.name + " splnil/a zakázku „" + gig.label + "“ za " + gig.pay + " Kč.");
    return { ok: true, gig };
  }
  function buyBusiness(state, typeId) {
    ensureV2(state);
    const type = D.BUSINESS_TYPES.find(b => b.id === typeId);
    if (!type) return { ok: false };
    if (state.business) return { ok: false, error: "Už máte podnik." };
    if (state.money < type.price) return { ok: false, error: "Málo peněz." };
    state.money -= type.price;
    state.business = { typeId, label: type.label, icon: type.icon, level: 1, employees: 0 };
    addDiary(state, "🏪 Domácnost koupila podnik: " + type.label + ".");
    return { ok: true, business: state.business };
  }
  function upgradeBusiness(state, action) {
    ensureV2(state);
    if (!state.business) return { ok: false };
    if (action === "employee") {
      if (state.money < 8000) return { ok: false, error: "Málo peněz." };
      state.money -= 8000; state.business.employees++;
    } else if (action === "level") {
      const cost = state.business.level * 15000;
      if (state.money < cost) return { ok: false, error: "Málo peněz." };
      state.money -= cost; state.business.level++;
    } else if (action === "sell") {
      const type = D.BUSINESS_TYPES.find(b => b.id === state.business.typeId);
      state.money += Math.round((type ? type.price : 40000) * 0.6);
      state.business = null;
    }
    return { ok: true, business: state.business };
  }
  function joinClub(state, sim, clubId) {
    ensureV2(state);
    const club = D.CLUBS.find(c => c.id === clubId);
    if (!club || !sim) return { ok: false };
    if (sim.clubs.includes(clubId)) return { ok: false, error: "Už je členem." };
    if (state.money < club.fee) return { ok: false, error: "Málo peněz na členský poplatek." };
    state.money -= club.fee;
    sim.clubs.push(clubId);
    applyNeedEffects(sim, { social: 24, fun: 18 });
    if (sim.skills && club.skill) sim.skills[club.skill] = (sim.skills[club.skill] || 0) + 8;
    addDiary(state, club.icon + " " + sim.name + " vstoupil/a do klubu " + club.label + ".");
    return { ok: true, club };
  }
  function takeLoan(state, amount) {
    ensureV2(state);
    const n = clamp(Math.round(amount || 10000), 1000, 100000);
    state.money += n;
    state.loan.balance += Math.round(n * 1.12);
    state.loan.daily = Math.max(200, Math.round(state.loan.balance / 30));
    addDiary(state, "🏦 Půjčka " + n + " Kč, splácí se denně.");
    return { ok: true, amount: n, balance: state.loan.balance };
  }
  function progressAspiration(state, sim, actionId) {
    ensureV2(state);
    if (!sim.aspiration) return 0;
    const asp = D.ASPIRATIONS.find(a => a.id === sim.aspiration);
    if (!asp || asp.action !== actionId) return 0;
    sim.aspirationProgress++;
    let reward = 0;
    while (sim.aspirationMilestone < asp.milestones.length &&
           sim.aspirationProgress >= asp.milestones[sim.aspirationMilestone].target) {
      reward += asp.milestones[sim.aspirationMilestone].reward;
      sim.aspirationMilestone++;
    }
    if (reward) {
      state.money += reward;
      state.legacyPoints += 10;
      addDiary(state, "⭐ " + sim.name + " splnil/a milník aspirace " + asp.label + ", odměna " + reward + " Kč.");
    }
    return reward;
  }
  function checkAchievements(state) {
    ensureV2(state);
    const checks = [
      state.stats.shiftsDone >= 1, state.sims.some(s => s.careerLevel >= 1), state.stats.petsBought >= 1,
      state.sims.some(s => s.partnerId), state.stats.weddings >= 1, state.stats.babiesBorn >= 1,
      state.generation >= 2, state.sims.some(s => Object.values(s.skills).some(v => skillLevel(v) >= 10)),
      state.money >= 100000, houseComfort(state) >= 60, state.collection.length >= 10,
      state.collection.length >= 50, state.stats.travels >= 10, !!state.business,
      state.sims.some(s => s.fame >= 80), state.sims.some(s => s.clubs.length),
      state.stats.harvests >= 10, state.sims.some(s => skillLevel(s.skills.cooking || 0) >= 8),
      state.stats.parties >= 5, state.sims.some(s => s.occult !== "human"),
      state.sims.some(s => s.occult === "ghost"), state.sims.some(s => s.retired),
      state.sims.some(s => s.degree), state.legacyPoints >= 100
    ];
    const fresh = [];
    D.ACHIEVEMENTS.forEach((ach, i) => {
      if (checks[i] && !state.achievements.includes(ach.id)) {
        state.achievements.push(ach.id);
        state.money += ach.reward;
        fresh.push(ach);
        addDiary(state, "🏆 Úspěch: " + ach.label + " (+" + ach.reward + " Kč).");
      }
    });
    return fresh;
  }
  function applyCheat(state, sim, code) {
    ensureV2(state);
    const c = String(code || "").trim().toLowerCase();
    if (c === "penize") { state.money += 10000; return { ok: true, label: "+10 000 Kč" }; }
    if (c === "potreby" && sim) { for (const k of NEED_KEYS) sim.needs[k] = 100; return { ok: true, label: "Potřeby doplněny" }; }
    if (c === "dovednosti" && sim) { for (const k of Object.keys(SKILLS)) sim.skills[k] += 60; return { ok: true, label: "Dovednosti zvýšeny" }; }
    if (c === "slava" && sim) { sim.fame = clamp(sim.fame + 25, 0, 100); return { ok: true, label: "+sláva" }; }
    if (c === "mladi" && sim) { sim.ageDays = Math.max(21, sim.ageDays - 20); sim.stage = stageForAge(sim.ageDays); sim.alive = true; if (sim.occult === "ghost") sim.occult = "human"; return { ok: true, label: "Omlazeno" }; }
    return { ok: false, error: "Neznámý cheat. Zkus: penize, potreby, dovednosti, slava, mladi." };
  }
  function enrollUniversity(state, sim) {
    ensureV2(state);
    if (!sim || ["teen", "youngAdult", "adult"].indexOf(sim.stage) < 0) return { ok: false, error: "Univerzita je pro teenagery a dospělé." };
    if (sim.university) return { ok: false, error: "Už studuje." };
    if (state.money < 6000) return { ok: false, error: "Školné je 6 000 Kč." };
    state.money -= 6000;
    sim.university = { progress: 0, enrolledDay: clockOf(state.totalMinutes).day };
    addDiary(state, "🎓 " + sim.name + " nastoupil/a na univerzitu.");
    return { ok: true };
  }
  function progressUniversity(state, sim) {
    ensureV2(state);
    if (!sim.university) return { ok: false };
    sim.university.progress++;
    if (sim.university.progress >= 8) {
      sim.university = null; sim.degree = true;
      addCareerPoints(sim, 80);
      addDiary(state, "🎓 " + sim.name + " získal/a univerzitní titul!");
      return { ok: true, graduated: true };
    }
    return { ok: true, progress: sim.university.progress };
  }
  function eventEligible(state, ev) {
    ensureV2(state);
    const cond = ev.condition;
    if (!cond) return true;
    const day = clockOf(state.totalMinutes).day;
    if (cond.pet && state.pets.length === 0) return false;
    if (cond.child && !state.sims.some(s => ["baby", "toddler", "child"].includes(s.stage))) return false;
    if (cond.partner && !state.sims.some(s => s.partnerId)) return false;
    if (cond.occult && (state.settings.occult === false || !state.sims.some(s => s.occult !== "human"))) return false;
    if (cond.holiday && !holidayOf(day)) return false;
    if (cond.season && seasonOf(day).id !== cond.season) return false;
    if (cond.stage === "adult" && !state.sims.some(s => isAdultStage(s.stage))) return false;
    if (cond.stage === "child" && !state.sims.some(s => s.stage === "child" || s.stage === "teen")) return false;
    return true;
  }

  /* Ověření a migrace uloženého stavu. Vrací {ok, state} nebo {ok:false, error}. */
  function validateAndMigrate(raw) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "Uložená data nejsou objekt." };
    if (typeof raw.saveVersion !== "number") return { ok: false, error: "Chybí verze uložení." };
    if (raw.saveVersion > SAVE_VERSION) return { ok: false, error: "Uložení je z novější verze hry." };
    const hadFamilyV303 = raw.familyV303 === true;
    const base = createInitialState();
    const state = Object.assign(base, raw);
    state.familyV303 = hadFamilyV303;
    /* Přejmenování výchozí postavičky ze starších uložení. */
    const oldId = "tere" + "za", oldName = "Tere" + "za";
    const fixId = id => id === oldId ? "anna" : id;
    if (Array.isArray(state.sims)) for (const sim of state.sims) {
      if (sim.id === oldId) sim.id = "anna";
      if (sim.name === oldName) sim.name = "Anna";
      sim.partnerId = fixId(sim.partnerId);
      if (Array.isArray(sim.parentIds)) sim.parentIds = sim.parentIds.map(fixId);
      if (sim.pregnant) sim.pregnant.partnerId = fixId(sim.pregnant.partnerId);
    }
    state.selectedId = fixId(state.selectedId);
    if (state.relations && typeof state.relations === "object") {
      const fixed = {};
      for (const k of Object.keys(state.relations)) fixed[k.split("|").map(fixId).join("|")] = state.relations[k];
      state.relations = fixed;
    }
    if (Array.isArray(state.pets)) for (const pet of state.pets) {
      if (pet.relations && typeof pet.relations === "object" && oldId in pet.relations) {
        pet.relations.anna = pet.relations[oldId]; delete pet.relations[oldId];
      }
    }
    if (Array.isArray(state.diary)) for (const entry of state.diary) {
      if (entry && typeof entry.text === "string") entry.text = entry.text.split(oldName).join("Anna");
    }
    if (!Array.isArray(state.sims) || state.sims.length === 0) return { ok: false, error: "Chybí postavičky." };
    for (const sim of state.sims) {
      if (!sim.id || typeof sim.name !== "string") return { ok: false, error: "Poškozená postavička." };
      sim.needs = Object.assign(defaultNeeds(), sim.needs || {});
      for (const k of NEED_KEYS) sim.needs[k] = clampNeed(Number(sim.needs[k]) || 0);
      if (!TRAITS[sim.trait]) sim.trait = "lenoch";
      if (!JOBS.some(j => j.id === sim.job)) sim.job = JOBS[0].id;
      sim.careerLevel = clamp(Math.floor(Number(sim.careerLevel) || 0), 0, CAREER_TITLES.length - 1);
      sim.careerPoints = Math.max(0, Number(sim.careerPoints) || 0);
      sim.x = clamp(Number(sim.x) || 50, 0, 100);
      sim.y = clamp(Number(sim.y) || 40, 0, 80);
      sim.path = Array.isArray(sim.path) ? sim.path : [];
      sim.queue = Array.isArray(sim.queue) ? sim.queue : [];
      sim.current = sim.current && typeof sim.current === "object" ? sim.current : null;
      sim.atWorkUntil = Number(sim.atWorkUntil) || 0;
      sim.hidden = !!sim.hidden;
      if (!D.AGE_STAGES.some(st => st.id === sim.stage)) sim.stage = "adult";
      if (raw.saveVersion === 1 && sim.stage === "adult" && !sim.ageDays) sim.ageDays = 40;
      sim.ageDays = Math.max(0, Math.floor(Number(sim.ageDays) || 0));
      sim.bornDay = Math.max(1, Math.floor(Number(sim.bornDay) || 1));
      sim.birthday = clamp(Math.floor(Number(sim.birthday) || 5), 1, 28);
      sim.parentIds = Array.isArray(sim.parentIds) ? sim.parentIds : [];
      sim.partnerId = typeof sim.partnerId === "string" ? sim.partnerId : null;
      sim.pregnant = sim.pregnant && typeof sim.pregnant === "object" && Number(sim.pregnant.dueAt)
        ? { dueAt: Number(sim.pregnant.dueAt), partnerId: sim.pregnant.partnerId || null } : null;
      sim.skills = Object.assign(defaultSkills(), sim.skills || {});
      for (const k of Object.keys(SKILLS)) sim.skills[k] = Math.max(0, Number(sim.skills[k]) || 0);
      ensureSimV2(sim);
      sim.wish = sim.wish && WISH_TEMPLATES.some(w => w.id === sim.wish.id) ? sim.wish : null;
      sim.hair = typeof sim.hair === "string" ? sim.hair : "#5a3a22";
      sim.clothes = typeof sim.clothes === "string" ? sim.clothes : "#2f5d8a";
      sim.skin = typeof sim.skin === "string" ? sim.skin : "#f2c49b";
    }
    state.pets = Array.isArray(state.pets) ? state.pets.filter(p => p && PET_TYPES[p.type]).slice(0, PET_LIMIT) : [];
    for (const pet of state.pets) {
      pet.id = typeof pet.id === "string" ? pet.id : uid(pet.type);
      pet.name = typeof pet.name === "string" && pet.name ? pet.name : PET_TYPES[pet.type].names[0];
      pet.color = typeof pet.color === "string" ? pet.color : "#b07a45";
      pet.needs = Object.assign({ hunger: 80, energy: 85, fun: 75, clean: 85 }, pet.needs || {});
      for (const k of PET_NEED_KEYS) pet.needs[k] = clampNeed(Number(pet.needs[k]) || 0);
      pet.x = clamp(Number(pet.x) || 50, 0, 100);
      pet.y = clamp(Number(pet.y) || 39, 0, 80);
      pet.path = Array.isArray(pet.path) ? pet.path : [];
      pet.relations = pet.relations && typeof pet.relations === "object" ? pet.relations : {};
    }
    state.neighbor = state.neighbor && typeof state.neighbor === "object" ? state.neighbor : null;
    state.lastDaySeen = Math.max(1, Math.floor(Number(state.lastDaySeen) || 1));
    state.stats = Object.assign({ actionsDone: 0, eventsSeen: 0, shiftsDone: 0, babiesBorn: 0, petsBought: 0 }, state.stats || {});
    state.money = Math.round(Number(state.money) || 0);
    state.totalMinutes = Math.max(0, Number(state.totalMinutes) || 480);
    state.relations = state.relations && typeof state.relations === "object" ? state.relations : {};
    for (const k of Object.keys(state.relations)) state.relations[k] = clamp(Math.round(Number(state.relations[k]) || 0), -100, 100);
    state.owned = state.owned && typeof state.owned === "object" ? state.owned : {};
    for (const k of Object.keys(state.owned)) if (!SHOP_ITEMS.some(i => i.id === k)) delete state.owned[k];
    state.diary = Array.isArray(state.diary) ? state.diary.slice(0, 200) : [];
    state.eventBag = Array.isArray(state.eventBag) ? state.eventBag.filter(id => EVENTS.some(e => e.id === id)) : [];
    state.nextEventAt = Number(state.nextEventAt) || state.totalMinutes + 240;
    state.lastBillDay = Math.max(1, Math.floor(Number(state.lastBillDay) || 1));
    if (!state.sims.some(s => s.id === state.selectedId)) state.selectedId = state.sims[0].id;
    ensureV2(state);
    /* Jednorázová migrace v3.0.3: jen původní výchozí trojice 3 dospělých
       se změní na rodinu 2 dospělí + šestiletá holka. Jména, peníze,
       mazlíčci, den, věci i postup zůstávají; příznak brání opakování. */
    if (!hadFamilyV303) {
      const ids = state.sims.map(s => s.id).sort().join(",");
      const anna = state.sims.find(s => s.id === "anna");
      const martin = state.sims.find(s => s.id === "martin");
      const elena = state.sims.find(s => s.id === "elena");
      const adult = s => s && (s.stage === "adult" || s.stage === "youngAdult");
      if (state.sims.length === 3 && ids === "anna,elena,martin" &&
          adult(anna) && adult(martin) && adult(elena)) {
        setupDefaultFamily(state);
        addDiary(state, "👨‍👩‍👧 Domácnost je teď rodina: " + anna.name + ", " + martin.name +
          " a jejich šestiletá " + elena.name + ". Jména si můžeš změnit tlačítkem ✏️ Upravit jméno a vzhled.");
      }
      state.familyV303 = true;
    }
    state.saveVersion = SAVE_VERSION;
    state.version = VERSION;
    return { ok: true, state };
  }

  return {
    VERSION, SAVE_VERSION, HOUSEHOLD_LIMIT, DATA: D, NEED_KEYS, NEED_LABELS, NEED_ICONS, NEED_DECAY,
    TRAITS, JOBS, CAREER_TITLES, ACTIONS, SOCIAL_ACTIONS, FAMILY_ACTIONS, SHOP_ITEMS, EVENTS,
    PET_TYPES, PET_NEED_KEYS, PET_NEED_LABELS, PET_ACTIONS, PET_LIMIT,
    SKILLS, ACTION_SKILLS, JOB_SKILL, WISH_TEMPLATES, SEASONS, HOLIDAYS,
    PREGNANCY_DAYS, BABY_NAMES, CHILD_STAGES, DAILY_GOALS,
    clamp, clampNeed, moodOf, moodLabel, moodIcon, decayNeeds, applyNeedEffects,
    actionEffectMultiplier, actionSpeedMultiplier, relationKey, getRelation,
    adjustRelation, relationLabel, jobOf, shiftPay, careerNeeded, addCareerPoints,
    dailyBills, sellPrice, clockOf, dayName, defaultNeeds, defaultSkills, skillLevel,
    createInitialState, makeSim, makeChild, makePet, stageForAge, stageLabel, uid,
    petMood, decayPetNeeds, petRelation, adjustPetRelation, gainSkill, skillBonus,
    makeWish, progressWish, ensureDailyGoal, dailyGoalDef, progressDailyGoal, seasonOf, dayOfYear, holidayOf, weatherOf,
    pregnancyChance, canTryBaby, isAdultStage,
    addDiary, pickEvent, fillText, applyEventChoice, validateAndMigrate,
    ensureV2, ensureSimV2, defaultHouse, catalogItem, PLACEMENT_SLOTS, freeSlot,
    buyCatalogItem, sellPlaced, movePlaced, rotatePlaced, usePlacedItem,
    applyBuildOption, houseComfort, getRomance, adjustRomance, emotionOf,
    applySocial2, marry, divorce, addSimCAS, removeSim, familyTree, ageOneDay,
    transformOccult, castSpell, travelToPlace, hostParty, buyIngredients,
    cookRecipe, plantCrop, harvestCrop, findCollectible, sellCollectible,
    completeGig, buyBusiness, upgradeBusiness, joinClub, takeLoan,
    progressAspiration, checkAchievements, applyCheat, enrollUniversity,
    progressUniversity, eventEligible
  };
});
