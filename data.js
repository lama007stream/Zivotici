/* Životíci – databáze kompletní edice v3.0.3.
   Vlastní český obsah inspirovaný mechanikami životních simulátorů.
   Žádný zkopírovaný obsah, asset, logo ani text z The Sims. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ZivoticiData = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  /* ---------- Katalog nákupu a stavby: 19 kategorií × 16 = 304 položek ---------- */
  const CATALOG_CATEGORIES = [
    { id: "pohovky", label: "Pohovky a křesla", icon: "🛋️", room: "living", need: "fun", skill: "creativity" },
    { id: "zidle", label: "Židle", icon: "🪑", room: "living", need: "social", skill: "charisma" },
    { id: "stoly", label: "Stoly", icon: "🪵", room: "kitchen", need: "social", skill: "charisma" },
    { id: "postele", label: "Postele", icon: "🛏️", room: "bedroom", need: "energy", skill: "fitness" },
    { id: "kuchyne", label: "Kuchyň", icon: "🍳", room: "kitchen", need: "hunger", skill: "cooking" },
    { id: "koupelna", label: "Koupelna", icon: "🛁", room: "bathroom", need: "hygiene", skill: "fitness" },
    { id: "elektronika", label: "Elektronika", icon: "📺", room: "living", need: "fun", skill: "logic" },
    { id: "osvetleni", label: "Osvětlení", icon: "💡", room: "living", need: "fun", skill: "creativity" },
    { id: "dekorace", label: "Dekorace", icon: "🖼️", room: "living", need: "fun", skill: "creativity" },
    { id: "koberce", label: "Koberce", icon: "🧶", room: "living", need: "energy", skill: "fitness" },
    { id: "rostliny", label: "Rostliny", icon: "🪴", room: "living", need: "fun", skill: "gardening" },
    { id: "zahrada", label: "Zahrada", icon: "🌻", room: "hallway", need: "fun", skill: "gardening" },
    { id: "bazen", label: "Bazén a voda", icon: "🏊", room: "hallway", need: "fun", skill: "fitness" },
    { id: "deti", label: "Děti", icon: "🧸", room: "bedroom", need: "fun", skill: "creativity" },
    { id: "mazlicci", label: "Mazlíčci", icon: "🐾", room: "hallway", need: "social", skill: "charisma" },
    { id: "fitness", label: "Fitness", icon: "🏋️", room: "living", need: "fun", skill: "fitness" },
    { id: "hudba", label: "Hudba", icon: "🎵", room: "living", need: "fun", skill: "music" },
    { id: "kancelar", label: "Kancelář", icon: "💻", room: "bedroom", need: "fun", skill: "logic" },
    { id: "venkovni", label: "Venkovní", icon: "⛱️", room: "hallway", need: "fun", skill: "fitness" }
  ];
  const CATALOG_BASES = {
    pohovky: [["Dvoumístná pohovka", "🛋️", 5200], ["Rohová pohovka", "🛋️", 8900], ["Čtecí křeslo", "🪑", 3400], ["Puf a otoman", "🧸", 1800]],
    zidle: [["Jídelní židle", "🪑", 1100], ["Barová stolička", "🍸", 1600], ["Houpací křeslo", "🪑", 2900], ["Zahradní lehátko", "⛱️", 2100]],
    stoly: [["Jídelní stůl", "🍽️", 4600], ["Konferenční stolek", "🪵", 2300], ["Psací stůl", "✍️", 3900], ["Toaletní stolek", "💄", 3300]],
    postele: [["Manželská postel", "🛏️", 8200], ["Jednolůžko", "🛏️", 4300], ["Patrová postel", "🛌", 6100], ["Denní lůžko", "💤", 4800]],
    kuchyne: [["Kuchyňská linka", "🍳", 14500], ["Lednice s mrazákem", "🧊", 9800], ["Trouba a sporák", "🔥", 8700], ["Kuchyňský ostrůvek", "🥣", 7600]],
    koupelna: [["Volně stojící vana", "🛁", 9200], ["Sprchový kout", "🚿", 6800], ["Dvojité umyvadlo", "🧼", 5400], ["Zrcadlová skříňka", "🪞", 3100]],
    elektronika: [["Velká televize", "📺", 11900], ["Herní počítač", "🖥️", 18900], ["Domácí kino", "🔊", 9400], ["Chytrý reproduktor", "🎙️", 2900]],
    osvetleni: [["Stojací lampa", "💡", 1900], ["Stropní lustr", "✨", 4200], ["Noční lampička", "🛋️", 900], ["Zahradní světla", "🏮", 1600]],
    dekorace: [["Obraz krajiny", "🖼️", 2400], ["Socha do rohu", "🗿", 3800], ["Nástěnné hodiny", "🕰️", 1300], ["Váza s květinami", "🏺", 1100]],
    koberce: [["Vlněný koberec", "🧶", 3600], ["Běhoun do chodby", "🧵", 1700], ["Kulatý koberec", "⭕", 2900], ["Dětský koberec", "🌈", 2100]],
    rostliny: [["Monstera", "🪴", 1200], ["Fíkus", "🌿", 1500], ["Bylinková zahrádka", "🌱", 900], ["Kvetoucí orchidej", "🌸", 1400]],
    zahrada: [["Zvýšený záhon", "🥕", 2600], ["Skleník", "🏡", 12500], ["Zahradní lavička", "🪑", 3200], ["Ohniště", "🔥", 4100]],
    bazen: [["Zahradní bazén", "🏊", 28500], ["Vířivka", "🫧", 19800], ["Sauna", "🧖", 22400], ["Vodní skluzavka", "🛝", 7600]],
    deti: [["Dětská postýlka", "👶", 4200], ["Hrací kuchyňka", "🧑‍🍳", 3500], ["Stavebnice velká", "🧱", 1800], ["Dětský stan", "⛺", 2300]],
    mazlicci: [["Pelíšek pro psa", "🐶", 1500], ["Škrabadlo pro kočku", "🐱", 1900], ["Akvárium", "🐠", 4600], ["Klec pro malého mazlíčka", "🐹", 2800]],
    fitness: [["Běžecký pás", "🏃", 13900], ["Posilovací věž", "🏋️", 11700], ["Jóga koutek", "🧘", 1600], ["Boxovací pytel", "🥊", 3900]],
    hudba: [["Klavír", "🎹", 24500], ["Kytara", "🎸", 5200], ["Housle", "🎻", 6800], ["Bicí souprava", "🥁", 9900]],
    kancelar: [["Kancelářská židle", "💺", 4100], ["Knihovna", "📚", 5600], ["Rýsovací stůl", "📐", 4700], ["Tiskárna a skener", "🖨️", 3800]],
    venkovni: [["Zahradní gril", "🍖", 5900], ["Pergola", "⛱️", 9800], ["Houpací síť", "🌴", 2200], ["Dětská houpačka", "🛝", 4400]]
  };
  const CATALOG_STYLES = [
    { suffix: "základní", mult: 1, comfort: 5, color: "#b08968", quality: "Běžné" },
    { suffix: "dub a len", mult: 1.45, comfort: 7, color: "#8a5a2e", quality: "Kvalitní" },
    { suffix: "moderní grafit", mult: 1.9, comfort: 8, color: "#3c4652", quality: "Prémiové" },
    { suffix: "luxusní samet", mult: 2.7, comfort: 10, color: "#7a4fa3", quality: "Luxusní" }
  ];
  const CATALOG = [];
  for (const cat of CATALOG_CATEGORIES) {
    for (const [name, icon, base] of CATALOG_BASES[cat.id]) {
      CATALOG_STYLES.forEach((style, i) => {
        CATALOG.push({
          id: slug(cat.id + "-" + name + "-" + style.suffix),
          label: name + " – " + style.suffix, category: cat.id, categoryLabel: cat.label,
          icon, price: Math.round(base * style.mult / 10) * 10,
          comfort: style.comfort, quality: style.quality, color: style.color,
          room: cat.room, need: cat.need, skill: cat.skill,
          effect: 8 + style.comfort * 2 + i * 2,
          w: 7 + (name.length % 5), h: 5 + (name.length % 4),
          desc: style.quality + " provedení. Použití doplní potřebu a trénuje dovednost."
        });
      });
    }
  }

  /* ---------- Stavba ---------- */
  const buildSet = (rows) => rows.map(([id, label, icon, price, color, bonus]) =>
    ({ id, label, icon, price, color, bonus }));
  const HOUSE_TEMPLATES = buildSet([
    ["garsonka", "Garsonka ve městě", "🏢", 0, "#f3dfba", 0], ["starter", "Startovací domek", "🏠", 18000, "#f7e8c9", 4],
    ["rodinny", "Rodinný dům", "🏡", 42000, "#e6d7f2", 8], ["vila", "Vila se zahradou", "🏰", 95000, "#d7ecff", 14],
    ["chata", "Chata v lese", "🌲", 26000, "#d9c7a7", 6], ["plaza", "Dům u pláže", "🏖️", 68000, "#fff0c9", 11],
    ["loft", "Městský loft", "🌆", 54000, "#e8e0d0", 9], ["farma", "Farma s pozemkem", "🚜", 73000, "#dff0c9", 12],
    ["hrad", "Malý zámek", "🏰", 180000, "#e9ddff", 20], ["ostrov", "Ostrovní sídlo", "🏝️", 240000, "#c9f2ff", 24]
  ]);
  const FLOORS = buildSet([
    ["laminat", "Laminát světlý", "🪵", 0, "#e8dcc4", 0], ["dub", "Dubové parkety", "🪵", 6500, "#c99a63", 3],
    ["dlazba", "Kamenná dlažba", "🧱", 5800, "#cfd8dc", 2], ["korek", "Korková podlaha", "🟤", 4900, "#d9b36c", 3],
    ["mramor", "Mramor", "🤍", 14200, "#f4f4f4", 6], ["beton", "Leštěný beton", "⬜", 7200, "#b8bec4", 3],
    ["bambus", "Bambus", "🎋", 8100, "#d8c690", 4], ["teraco", "Teraco", "✨", 9600, "#e6c9c9", 5],
    ["tmavy-orech", "Tmavý ořech", "🌰", 8800, "#8a5a2e", 4], ["bila-prkna", "Bílá prkna", "🤍", 5400, "#f7f0e1", 2],
    ["sachovnice", "Šachovnicová dlažba", "♟️", 6900, "#d7d7d7", 3], ["luxusni-intarzie", "Luxusní intarzie", "👑", 18500, "#a9743f", 8]
  ]);
  const WALLS = buildSet([
    ["bila", "Bílá stěna", "🤍", 0, "#fffaf0", 0], ["salvej", "Šalvějová zelená", "🌿", 2400, "#cfe3cf", 2],
    ["modra", "Nebe modrá", "💙", 2400, "#c9e4ff", 2], ["ruzova", "Pudrová růžová", "🌸", 2400, "#f6d7e0", 2],
    ["zluta", "Slunečná žlutá", "🌞", 2200, "#f7e3a1", 2], ["terakota", "Terakota", "🧡", 3200, "#e0a184", 3],
    ["tapeta-kvety", "Tapeta s květy", "🌺", 4600, "#f2d7e6", 4], ["tapeta-les", "Tapeta les", "🌲", 4600, "#cfe0c9", 4],
    ["cihla", "Přiznaná cihla", "🧱", 5800, "#d8a08a", 4], ["drevo", "Dřevěný obklad", "🪵", 6200, "#c99a63", 5],
    ["grafit", "Grafitová stěna", "🖤", 3900, "#9aa3ad", 3], ["zlata", "Zlatá tapeta", "👑", 9800, "#f2d492", 7]
  ]);
  const ROOFS = buildSet([
    ["sedlova", "Sedlová střecha", "🏠", 0, "#b56545", 0], ["valbova", "Valbová střecha", "🏡", 8500, "#8a5a2e", 3],
    ["plochá", "Plochá střecha s terasou", "🌇", 12000, "#9aa3ad", 5], ["zelena", "Zelená střecha", "🌿", 14500, "#57a773", 6],
    ["solarni", "Solární střecha", "☀️", 19800, "#2f5d8a", 8], ["tasky-cervene", "Červené tašky", "🧱", 6900, "#c0392b", 2],
    ["bridlice", "Břidlicová střecha", "⬛", 11200, "#3c4652", 5], ["sklenena", "Skleněná střecha", "🔭", 22600, "#aee2ff", 9]
  ]);
  const WINDOWS = buildSet([
    ["zakladni", "Základní okna", "🪟", 0, "#aee2ff", 0], ["francouzska", "Francouzská okna", "🌞", 7800, "#bfe3ff", 4],
    ["obloukova", "Oblouková okna", "🏛️", 9200, "#c9e4ff", 5], ["vitraz", "Vitrážová okna", "🌈", 12400, "#e6c9ff", 7],
    ["panoramaticka", "Panoramatická okna", "🏔️", 15800, "#aee2ff", 8], ["kulata", "Kulatá okna", "⭕", 6400, "#d7ecff", 3],
    ["zimni-zahrada", "Zimní zahrada", "🌴", 18900, "#c9f2d9", 9], ["chytre-stineni", "Chytré stínění", "🤖", 8400, "#9fb4ba", 5]
  ]);
  const DOORS = buildSet([
    ["zakladni", "Základní dveře", "🚪", 0, "#8a5a2e", 0], ["dubove", "Dubové dveře", "🌳", 4200, "#a9743f", 2],
    ["sklenene", "Skleněné dveře", "🪟", 5600, "#bfe3ff", 3], ["posuvne", "Posuvné dveře", "↔️", 6100, "#c99a63", 4],
    ["obloukove", "Obloukové dveře", "🏛️", 7200, "#8a6d4f", 4], ["barevne", "Barevné dveře", "🎨", 3800, "#e2543e", 2],
    ["bezpecnostni", "Bezpečnostní dveře", "🔐", 8900, "#3c4652", 5], ["zlate", "Zlaté dveře", "👑", 13500, "#f2b134", 7]
  ]);
  const POOLS = buildSet([
    ["zadny", "Bez bazénu", "🚫", 0, "#9fd08a", 0], ["nafukovaci", "Nafukovací bazén", "🛟", 2400, "#7fd4ff", 2],
    ["zahradni", "Zahradní bazén", "🏊", 28500, "#57b6e8", 8], ["virivka", "Vířivka", "🫧", 19800, "#8fd8ff", 7],
    ["sauna", "Sauna a ochlazovna", "🧖", 22400, "#c99a63", 8], ["laguna", "Laguna s vodopádem", "🌊", 52000, "#4fc3d9", 14]
  ]);
  const GARDENS = buildSet([
    ["travnik", "Trávník", "🌱", 0, "#9fd08a", 0], ["kvetinova", "Květinová zahrada", "🌸", 4200, "#f2c9d9", 3],
    ["uzitkova", "Užitková zahrada", "🥕", 5600, "#b7dd9a", 4], ["japonska", "Japonská zahrada", "🎋", 9800, "#cfe0c9", 7],
    ["sady", "Ovocný sad", "🍎", 12400, "#dff0c9", 8], ["bylinkova", "Bylinková spirála", "🌿", 4800, "#c9e6c9", 4],
    ["divoka", "Divoká louka", "🦋", 3600, "#d7ec9a", 3], ["park", "Park s jezírkem", "🦆", 16800, "#a8d8b9", 10]
  ]);
  const FENCES = buildSet([
    ["zadny", "Bez plotu", "🚫", 0, "#9fd08a", 0], ["dreveny", "Dřevěný plot", "🪵", 3800, "#a9743f", 1],
    ["zivy", "Živý plot", "🌿", 4600, "#57a773", 3], ["kovany", "Kovaný plot", "⚜️", 8900, "#3c4652", 4],
    ["kamenny", "Kamenná zídka", "🧱", 7600, "#b8a37e", 3], ["bily", "Bílý laťkový plot", "🤍", 5200, "#f7f0e1", 2],
    ["bambusovy", "Bambusový plot", "🎋", 6100, "#d8c690", 3], ["brana", "Plot s automatickou bránou", "🚗", 11800, "#8a8f98", 5]
  ]);
  const BUILD_GROUPS = [
    { id: "template", label: "Dům a pozemek", options: HOUSE_TEMPLATES },
    { id: "floor", label: "Podlaha", options: FLOORS }, { id: "wall", label: "Stěny a tapety", options: WALLS },
    { id: "roof", label: "Střecha", options: ROOFS }, { id: "window", label: "Okna", options: WINDOWS },
    { id: "door", label: "Dveře", options: DOORS }, { id: "pool", label: "Bazén", options: POOLS },
    { id: "garden", label: "Zahrada", options: GARDENS }, { id: "fence", label: "Plot", options: FENCES }
  ];

  /* ---------- Vlastnosti, aspirace, CAS ---------- */
  const TRAIT_ROWS = [
    ["kuchar", "Kuchař", "Vaří rychleji a lépe.", "cooking"], ["lenoch", "Lenoch", "Miluje odpočinek.", "energy"],
    ["spolecensky", "Společenský", "Potřebuje lidi kolem sebe.", "social"], ["pracovity", "Pracovitý", "Kariéra mu jde rychleji.", "career"],
    ["cistotny", "Čistotný", "Hygiena je pro něj samozřejmost.", "hygiene"], ["knihomol", "Knihomol", "Čtení je jeho svět.", "creativity"],
    ["aktivni", "Aktivní", "Pohyb mu dělá dobře.", "fitness"], ["romantik", "Romantik", "Lásku prožívá naplno.", "romance"],
    ["vtipalek", "Vtipálek", "Rozesměje skoro každého.", "charisma"], ["genius", "Génius", "Logika a věda mu jdou samy.", "logic"],
    ["kreativec", "Kreativec", "Tvoří, maluje a vymýšlí.", "creativity"], ["milovnik-prirody", "Milovník přírody", "Venku je nejšťastnější.", "gardening"],
    ["milovnik-zvirat", "Milovník zvířat", "Mazlíčci ho zbožňují.", "pets"], ["rodinny", "Rodinný typ", "Děti a domov jsou priorita.", "family"],
    ["ambiciozni", "Ambiciózní", "Chce stoupat výš.", "career"], ["materialista", "Materialista", "Hezké věci mu dělají radost.", "money"],
    ["setrny", "Šetrný", "Každá koruna se počítá.", "money"], ["stedry", "Štědrý", "Rád rozdává.", "social"],
    ["perfekcionista", "Perfekcionista", "Vše musí být přesně.", "logic"], ["chaotik", "Chaotik", "Pořádek je relativní.", "fun"],
    ["ranni-ptace", "Ranní ptáče", "Ráno je plný energie.", "energy"], ["nocni-sova", "Noční sova", "Žije hlavně večer.", "energy"],
    ["vegetarian", "Vegetarián", "Maso nejí, zeleninu miluje.", "cooking"], ["gurman", "Gurmán", "Dobré jídlo je zážitek.", "cooking"],
    ["sportovec", "Sportovec", "Trénink nikdy nevynechá.", "fitness"], ["jogin", "Jogín", "Klid a rovnováha.", "fitness"],
    ["hudebnik", "Hudebník", "Hudba mu zní v hlavě.", "music"], ["tanecnik", "Tanečník", "Rytmus má v krvi.", "dance"],
    ["herec", "Herec", "Pozornost mu sluší.", "acting"], ["vedec", "Vědec", "Zkoumá všechno kolem.", "science"],
    ["programator", "Programátor", "Kód je jeho jazyk.", "programming"], ["fotograf", "Fotograf", "Vidí svět v obrazech.", "photography"],
    ["spisovatel", "Spisovatel", "Příběhy mu jdou samy.", "writing"], ["malir", "Malíř", "Barvy jsou jeho řeč.", "painting"],
    ["zahradnik", "Zahradník", "Rostliny mu rostou pod rukama.", "gardening"], ["rybar", "Rybář", "Trpělivost u vody.", "fishing"],
    ["remeslnik", "Řemeslník", "Opraví skoro cokoli.", "crafting"], ["kouzelnik", "Kouzelník", "Magie ho přitahuje.", "magic"],
    ["dobrodruh", "Dobrodruh", "Cestování je jeho vášeň.", "travel"], ["domased", "Domased", "Doma je mu nejlíp.", "home"],
    ["extrovert", "Extrovert", "Večírek bez něj není večírek.", "social"], ["introvert", "Introvert", "Klid a pár blízkých lidí.", "home"],
    ["sebevedomy", "Sebevědomý", "Věří si.", "charisma"], ["stydlivy", "Stydlivý", "Nové lidi poznává pomalu.", "social"],
    ["laskavy", "Laskavý", "Pomáhá, kde může.", "family"], ["zly", "Zlomyslný", "Škádlení ho baví.", "mischief"],
    ["zartlivy", "Žárlivý", "Partnera si hlídá.", "romance"], ["verný", "Věrný", "Na vztahy se můžeš spolehnout.", "romance"],
    ["nezavisly", "Nezávislý", "Svoboda nade vše.", "travel"], ["starostlivy", "Starostlivý", "O blízké pečuje.", "family"],
    ["odvazny", "Odvážný", "Strach ho nezastaví.", "fitness"], ["opatrny", "Opatrný", "Nejdřív myslí, pak jedná.", "logic"],
    ["optimista", "Optimista", "Vidí sklenici poloplnou.", "fun"], ["pesimista", "Pesimista", "Čeká to horší.", "fun"],
    ["klidny", "Klidný", "Máloco ho rozhodí.", "energy"], ["vybusny", "Výbušný", "Rychle se naštve.", "mischief"],
    ["uklizeny", "Uklizený", "Nepořádek ho dráždí.", "hygiene"], ["bordelar", "Bordelář", "V chaosu se vyzná.", "hygiene"],
    ["milovnik-technologii", "Milovník technologií", "Novinky musí mít první.", "logic"], ["ekolog", "Ekolog", "Planeta mu není lhostejná.", "gardening"],
    ["sberatel", "Sběratel", "Sbírá poklady všeho druhu.", "collecting"], ["podnikatel", "Podnikatel", "Vidí příležitosti všude.", "money"],
    ["slavny", "Touží po slávě", "Chce být vidět.", "fame"], ["skromny", "Skromný", "Sláva ho neláká.", "home"],
    ["duchovni", "Duchovní", "Hledá smysl a klid.", "magic"], ["skeptik", "Skeptik", "Nadpřirozenu nevěří.", "logic"],
    ["milovnik-zimy", "Milovník zimy", "Sníh je radost.", "weather"], ["milovnik-leta", "Milovník léta", "Slunce a voda.", "weather"],
    ["vodomil", "Vodomil", "Plavání a bazén miluje.", "fitness"], ["kempista", "Kempista", "Stan a oheň stačí.", "travel"],
    ["kavovy-zavislak", "Kávový závislák", "Bez kávy nefunguje.", "energy"], ["cajovy-pohodar", "Čajový pohodář", "Čaj řeší skoro vše.", "home"]
  ];
  const TRAITS2 = {};
  for (const [id, label, desc, group] of TRAIT_ROWS) {
    TRAITS2[slug(id)] = { label, desc, group,
      decay: group === "energy" ? { energy: 0.8 } : group === "social" ? { social: 1.25 } :
        group === "hygiene" ? { hygiene: 0.75 } : group === "fun" ? { fun: 0.85 } : {},
      actionSpeed: {}, effect: group === "career" ? { career: 1.35 } : group === "cooking" ? { cook: 1.25 } :
        group === "social" || group === "romance" ? { social: 1.25 } : {} };
  }
  const ASPIRATION_ROWS = [
    ["sef-kuchyne", "Šéf kuchyně", "cooking", "cook"], ["vedecky-prulom", "Vědecký průlom", "science", "study"],
    ["slavny-herec", "Slavný herec", "acting", "tv"], ["mistrovsky-malir", "Mistrovský malíř", "painting", "write"],
    ["hudebni-hvezda", "Hudební hvězda", "music", "tv"], ["sportovni-legenda", "Sportovní legenda", "fitness", "exercise"],
    ["bohaty-podnikatel", "Bohatý podnikatel", "charisma", "pcwork"], ["velka-rodina", "Velká rodina", "charisma", "talk"],
    ["laska-na-cely-zivot", "Láska na celý život", "charisma", "hug"], ["zahradni-raj", "Zahradní ráj", "gardening", "plant"],
    ["sberatel-pokladu", "Sběratel pokladů", "logic", "read"], ["cestovatel", "Cestovatel světa", "fitness", "exercise"],
    ["programatorsky-guru", "Programátorský guru", "programming", "pcwork"], ["spisovatel-bestselleru", "Spisovatel bestsellerů", "writing", "write"],
    ["fotograf-sveta", "Fotograf světa", "photography", "read"], ["tanecni-mistr", "Taneční mistr", "dance", "tv"],
    ["zpevak", "Zpěvák na pódiu", "singing", "tv"], ["kouzelnik", "Velký kouzelník", "magic", "read"],
    ["remeslny-mistr", "Řemeslný mistr", "crafting", "plant"], ["rybarsky-kral", "Rybářský král", "fishing", "plant"],
    ["milovnik-zvirat", "Nejlepší přítel zvířat", "charisma", "talk"], ["spolecenska-hvezda", "Společenská hvězda", "charisma", "joke"],
    ["klidny-domov", "Klidný domov", "creativity", "read"], ["karierni-vrchol", "Kariérní vrchol", "logic", "study"],
    ["univerzitni-profesor", "Univerzitní profesor", "logic", "study"], ["restaurater", "Vlastní restaurace", "cooking", "cook"],
    ["obchodnik", "Úspěšný obchodník", "charisma", "pcwork"], ["ekologicky-hrdina", "Ekologický hrdina", "gardening", "plant"],
    ["fitness-trener", "Fitness trenér", "fitness", "exercise"], ["duchovni-cesta", "Duchovní cesta", "magic", "read"],
    ["upiri-legenda", "Upíří legenda", "magic", "read"], ["vlkodlaci-vudce", "Vůdce smečky", "fitness", "exercise"],
    ["morsky-objevitel", "Mořský objevitel", "fitness", "exercise"], ["vesmirny-prukopnik", "Vesmírný průkopník", "science", "study"],
    ["rodinny-odkaz", "Rodinný odkaz", "charisma", "talk"], ["zivot-v-pohode", "Život v pohodě", "creativity", "tv"]
  ];
  const ASPIRATIONS = ASPIRATION_ROWS.map(([id, label, skill, action], i) => ({
    id, label, icon: ["⭐", "🎯", "🏆", "🌟"][i % 4], skill, action,
    milestones: [2, 5, 10, 20].map((target, j) => ({
      label: "Milník " + (j + 1) + ": " + target + "× související akce",
      target, reward: 500 + j * 750 + i * 10
    }))
  }));
  const SKILLS2 = [
    ["cooking", "Vaření", "🍳"], ["logic", "Logika", "🧠"], ["creativity", "Kreativita", "🎨"],
    ["fitness", "Fitness", "💪"], ["charisma", "Charisma", "🗣️"], ["gardening", "Zahradničení", "🌱"],
    ["fishing", "Rybaření", "🎣"], ["painting", "Malování", "🖌️"], ["music", "Hudba", "🎵"],
    ["programming", "Programování", "💻"], ["crafting", "Řemesla", "🔨"], ["writing", "Psaní", "✍️"],
    ["photography", "Fotografie", "📷"], ["dance", "Tanec", "💃"], ["singing", "Zpěv", "🎤"],
    ["acting", "Herectví", "🎭"], ["science", "Věda", "🔬"], ["magic", "Magie", "🪄"],
    ["vampire", "Upíří schopnosti", "🧛"], ["werewolf", "Vlkodlačí schopnosti", "🐺"],
    ["parenting", "Rodičovství", "👨‍👩‍👧"], ["petTraining", "Výcvik mazlíčků", "🐾"],
    ["baking", "Pečení", "🧁"], ["mixology", "Míchání nápojů", "🍹"], ["rocket", "Raketová věda", "🚀"],
    ["archaeology", "Archeologie", "🏺"], ["herbalism", "Bylinkářství", "🌿"], ["knitting", "Pletení", "🧶"]
  ].map(([id, label, icon]) => ({ id, label, icon }));
  const CAREERS = [
    ["ucitel", "Učitel/ka", 1150, "charisma"], ["programator", "Programátor/ka", 1650, "logic"],
    ["sestra", "Zdravotní sestra/bratr", 1350, "charisma"], ["kuchar", "Kuchař/ka", 1050, "cooking"],
    ["prodavac", "Prodavač/ka", 950, "charisma"], ["ridic", "Řidič/ka", 1200, "fitness"],
    ["lekar", "Lékař/ka", 2200, "science"], ["pravnik", "Právník/čka", 2100, "logic"],
    ["herec", "Herec/herečka", 1750, "acting"], ["hudebnik", "Hudebník/ce", 1500, "music"],
    ["malir", "Malíř/ka", 1250, "painting"], ["spisovatel", "Spisovatel/ka", 1300, "writing"],
    ["vedec", "Vědec/kyně", 1950, "science"], ["astronaut", "Astronaut/ka", 2600, "rocket"],
    ["policista", "Policista/ka", 1450, "fitness"], ["hasic", "Hasič/ka", 1500, "fitness"],
    ["sportovec", "Profesionální sportovec", 1900, "fitness"], ["podnikatel", "Podnikatel/ka", 2000, "charisma"],
    ["zahradnik", "Zahradník/ce", 1100, "gardening"], ["fotograf", "Fotograf/ka", 1400, "photography"],
    ["tanecnik", "Tanečník/ce", 1350, "dance"], ["zpevak", "Zpěvák/čka", 1600, "singing"],
    ["kouzelnik", "Kouzelník/ce", 1550, "magic"], ["veterinar", "Veterinář/ka", 1800, "petTraining"]
  ].map(([id, label, basePay, skill]) => ({ id, label, basePay, skill, reqSkill: 1 }));
  const GIGS = ["Opravit sousedovi plot", "Nafotit svatbu", "Uvařit na oslavu", "Naprogramovat web",
    "Vymalovat pokoj", "Posekat zahradu", "Doučovat matematiku", "Venčit psy v ulici",
    "Uklidit po večírku", "Navrhnout logo", "Opravit počítač", "Zahrát na oslavě",
    "Přeložit texty", "Ušít kostým", "Natřít lavičky", "Odvézt nábytek",
    "Hlídat děti", "Napsat článek"].map((label, i) => ({
      id: "gig-" + i, label, icon: "🧾", pay: 600 + i * 90, hours: 2 + (i % 4), skill: SKILLS2[i % SKILLS2.length].id
    }));
  const BUSINESS_TYPES = [
    ["kavarna", "Kavárna", "☕", 45000], ["restaurace", "Restaurace", "🍽️", 85000],
    ["pekárna", "Pekárna", "🥐", 52000], ["obchod", "Obchod s dekoracemi", "🛍️", 60000],
    ["kvetinarstvi", "Květinářství", "💐", 48000], ["fitko", "Fitness studio", "🏋️", 72000],
    ["salon", "Salon krásy", "💇", 55000], ["knihkupectvi", "Knihkupectví", "📚", 50000]
  ].map(([id, label, icon, price]) => ({ id: slug(id), label, icon, price }));
  const CLUBS = ["Knižní klub", "Běžecký klub", "Klub zahrádkářů", "Hudební spolek", "Filmový klub",
    "Klub vaření", "Turistický oddíl", "Klub deskových her", "Fotoklub", "Taneční skupina",
    "Klub sběratelů", "Dobrovolníci v útulku"].map((label, i) => ({
      id: "club-" + i, label, icon: ["📚", "🏃", "🌱", "🎵", "🎬", "🍳", "🥾", "🎲", "📷", "💃", "💎", "🐾"][i],
      fee: 200 + i * 50, skill: SKILLS2[(i * 2) % SKILLS2.length].id
    }));

  /* ---------- Recepty, zahrada, sbírky ---------- */
  const RECIPE_BASES = {
    snidane: ["Ovesná kaše", "Míchaná vejce", "Palačinky", "Jogurt s ovocem", "Avokádový toast", "Lívance", "Omeleta"],
    obed: ["Kuřecí polévka", "Těstoviny s rajčaty", "Rizoto", "Grilovaný losos", "Zeleninové kari", "Burger", "Salát Caesar"],
    vecere: ["Pečené kuře", "Hovězí guláš", "Pizza domácí", "Sushi rolky", "Lasagne", "Plněné papriky", "Rybí filety"],
    dezert: ["Čokoládový dort", "Jablečný koláč", "Tiramisu", "Zmrzlinový pohár", "Panna cotta", "Bábovka", "Ovocný salát"],
    napoj: ["Limonáda", "Smoothie", "Horká čokoláda", "Ledový čaj", "Káva latte", "Zelený čaj"]
  };
  const RECIPE_VARIANTS = [
    { suffix: "klasický recept", mult: 1, skill: 0 }, { suffix: "rodinný recept", mult: 1.25, skill: 1 },
    { suffix: "gurmánská verze", mult: 1.7, skill: 3 }
  ];
  const RECIPES = [];
  for (const [course, names] of Object.entries(RECIPE_BASES)) {
    names.forEach((name, ni) => RECIPE_VARIANTS.forEach((v, vi) => {
      RECIPES.push({
        id: slug(course + "-" + name + "-" + v.suffix), label: name + " – " + v.suffix,
        course, icon: course === "napoj" ? "🥤" : course === "dezert" ? "🍰" : "🍽️",
        price: Math.round((90 + ni * 25) * v.mult), hunger: Math.round(38 * v.mult + vi * 8),
        fun: 8 + vi * 7, skillReq: v.skill,
        ingredients: course === "napoj" ? ["ovoce", "mléko"] : course === "dezert" ? ["mouka", "vejce", "ovoce"] :
          ["zelenina", "maso", "rýže"]
      });
    }));
  }
  const INGREDIENTS = ["zelenina", "ovoce", "maso", "ryby", "mléko", "vejce", "mouka", "rýže", "těstoviny", "sýr"]
    .map((label, i) => ({ id: slug(label), label, icon: ["🥦", "🍎", "🥩", "🐟", "🥛", "🥚", "🌾", "🍚", "🍝", "🧀"][i], price: 45 + i * 8 }));
  const PLANTS = ["Rajčata", "Okurky", "Papriky", "Mrkev", "Salát", "Brambory", "Cibule", "Česnek", "Dýně", "Kukuřice",
    "Jahody", "Maliny", "Borůvky", "Jablka", "Hrušky", "Švestky", "Třešně", "Hroznové víno", "Citrony", "Bylinky",
    "Máta", "Bazalka", "Rozmarýn", "Levandule", "Slunečnice", "Růže", "Tulipány", "Lilie", "Houby", "Dýně hokkaido",
    "Fazole", "Hrách", "Špenát", "Brokolice", "Květák", "Meloun"].map((label, i) => ({
      id: "plant-" + i, label, icon: ["🍅", "🥒", "🫑", "🥕", "🥬", "🥔", "🧅", "🧄", "🎃", "🌽"][i % 10],
      seedPrice: 60 + (i % 9) * 35, growDays: 2 + (i % 5), harvestValue: 180 + (i % 11) * 55
    }));
  const COLLECTIBLE_CATS = [
    ["krystaly", "Krystaly", "💎", ["Křemen", "Ametyst", "Růženín", "Citrín", "Opál", "Smaragd", "Rubín", "Safír", "Topaz", "Jantar", "Měsíční kámen", "Hematit"]],
    ["fosilie", "Fosilie", "🦴", ["Amonit", "Trilobit", "Zub dinosaura", "Otisk listu", "Mušle", "Kost", "Jantar s hmyzem", "Zkamenělé dřevo", "Korál", "Šnek", "Ryba ve skále", "Dráp"]],
    ["ryby", "Ryby", "🐟", ["Kapr", "Štika", "Pstruh", "Losos", "Okoun", "Candát", "Sumec", "Úhoř", "Lín", "Karas", "Zlatá rybka", "Koi kapr"]],
    ["hmyz", "Hmyz", "🦋", ["Motýl babočka", "Vážka", "Beruška", "Roháč", "Světluška", "Včela", "Čmelák", "Kobylka", "Můra", "Mravenec", "Pavouk", "Cvrček"]],
    ["pohlednice", "Pohlednice", "✉️", ["Praha", "Hory", "Moře", "Les", "Hrad", "Pláž", "Poušť", "Ostrov", "Město", "Vesnice", "Jezero", "Vodopád"]],
    ["mince", "Mince a poklady", "🪙", ["Stará mince", "Zlatá mince", "Stříbrný prsten", "Perla", "Klíč", "Mapa pokladu", "Medailon", "Brož", "Hodinky", "Kompas", "Lupa", "Drahokam"]]
  ];
  const COLLECTIBLES = [];
  for (const [cat, catLabel, icon, names] of COLLECTIBLE_CATS) {
    names.forEach((name, i) => COLLECTIBLES.push({
      id: slug(cat + "-" + name), label: name, category: cat, categoryLabel: catLabel, icon,
      value: 150 + i * 95 + cat.length * 20, rarity: i > 9 ? "vzácné" : i > 5 ? "neobvyklé" : "běžné"
    }));
  }

  /* ---------- Sociální interakce: 6 × 16 = 96 ---------- */
  const SOCIAL_CATS = [
    ["pratelske", "Přátelské", "💬", ["Povídat si", "Zeptat se na den", "Pochválit", "Sdílet novinku", "Pozvat na kávu", "Vyprávět příběh", "Poslechnout si", "Povzbudit", "Poděkovat", "Nabídnout pomoc", "Zavzpomínat", "Plánovat výlet", "Mluvit o koníčcích", "Omluvit se", "Přát hezký den", "Sdílet fotky"]],
    ["romanticke", "Romantické", "💘", ["Flirtovat", "Políbit", "Objetí", "Držet se za ruce", "Dát květinu", "Pozvat na rande", "Tančit spolu", "Šeptat sladká slova", "Požádat o partnerství", "Požádat o ruku", "Svatba", "Výročí oslavit", "Masáž zad", "Snídaně do postele", "Zamilovaný pohled", "Zkusit miminko"]],
    ["vtipne", "Vtipné", "😂", ["Říct vtip", "Udělat grimasu", "Lechtat", "Parodovat", "Vyprávět trapas", "Hrát si na mimy", "Tancovat bláznivě", "Zpívat falešně", "Schovat se a bafnout", "Vymyslet přezdívku", "Hrát slovní fotbal", "Dělat bubliny", "Předvádět zvíře", "Kouzelnický trik", "Vtipná fotka", "Smát se spolu"]],
    ["zlomyslne", "Zlomyslné", "😈", ["Pohádat se", "Urazit", "Pomlouvat", "Strašit", "Schovat věci", "Přidat sůl do čaje", "Ignorovat", "Posmívat se", "Vyvolat žárlivost", "Rozbít náladu", "Kritizovat", "Odstrčit", "Šířit drb", "Udělat naschvál", "Zalhat", "Rozchod navrhnout"]],
    ["rodinne", "Rodinné", "👨‍👩‍👧", ["Pochovat dítě", "Číst pohádku", "Pomoci s úkoly", "Pochválit dítě", "Učit dovednost", "Hrát deskovku", "Společná večeře", "Rodinná fotka", "Vyprávět o předcích", "Plánovat oslavu", "Uklízet spolu", "Vařit spolu", "Zahradničit spolu", "Péče o prarodiče", "Rodinná porada", "Oslavit narozeniny"]],
    ["spolecenske", "Společenské", "🎉", ["Pozvat na večírek", "Představit přátelům", "Zatančit si", "Zazpívat karaoke", "Hrát hru", "Grilovat spolu", "Jít do kina", "Sportovat spolu", "Kempovat spolu", "Rybařit spolu", "Navštívit festival", "Oslavit svátek", "Uspořádat piknik", "Jít na trh", "Dobrovolničit", "Pořádat klub"]]
  ];
  const SOCIAL2 = [];
  for (const [cat, catLabel, icon, names] of SOCIAL_CATS) {
    names.forEach((label, i) => {
      const bad = cat === "zlomyslne";
      SOCIAL2.push({
        id: slug(cat + "-" + label), label, category: cat, categoryLabel: catLabel, icon,
        duration: 10 + (i % 5) * 8,
        friendship: bad ? -(6 + i % 9) : 4 + (i % 8),
        romance: cat === "romanticke" ? 6 + (i % 10) : bad ? -4 : 1,
        effects: { social: bad ? 6 : 24 + (i % 5) * 5, fun: bad ? -10 : 12 + (i % 4) * 6 },
        sentiment: bad ? "napětí" : cat === "romanticke" ? "zamilovanost" : "blízkost"
      });
    });
  }

  /* ---------- Město, světy, sousedé, večírky ---------- */
  const PLACES = [
    ["park", "Městský park", "🌳", 0, "fun", "fitness"], ["kavarna", "Kavárna U lípy", "☕", 180, "social", "charisma"],
    ["restaurace", "Restaurace Zlatá vidlička", "🍽️", 650, "hunger", "cooking"], ["obchod", "Obchodní centrum", "🛍️", 400, "fun", "charisma"],
    ["knihovna", "Knihovna", "📚", 0, "fun", "logic"], ["posilovna", "Posilovna", "🏋️", 250, "fun", "fitness"],
    ["skola", "Škola", "🏫", 0, "social", "logic"], ["univerzita", "Univerzita", "🎓", 1200, "fun", "science"],
    ["nemocnice", "Nemocnice", "🏥", 500, "hygiene", "science"], ["plaz", "Pláž", "🏖️", 300, "fun", "fitness"],
    ["les", "Les a houby", "🌲", 0, "fun", "gardening"], ["hory", "Hory a túra", "🏔️", 450, "fun", "fitness"],
    ["poust", "Poušť a oáza", "🏜️", 900, "fun", "archaeology"], ["ostrov", "Tropický ostrov", "🏝️", 3500, "fun", "fitness"],
    ["mesto", "Velkoměsto", "🌆", 800, "social", "charisma"], ["vesnice", "Vesnice a trh", "🏘️", 200, "social", "gardening"],
    ["divadlo", "Divadlo", "🎭", 550, "fun", "acting"], ["kino", "Kino", "🎬", 320, "fun", "creativity"],
    ["muzeum", "Muzeum", "🏛️", 280, "fun", "logic"], ["zoo", "Zoo", "🦁", 420, "fun", "petTraining"],
    ["akvarium", "Akvárium", "🐠", 380, "fun", "fishing"], ["trh", "Farmářský trh", "🧺", 350, "hunger", "gardening"],
    ["kemp", "Kemp u jezera", "🏕️", 600, "energy", "fishing"], ["lyze", "Lyžařský areál", "⛷️", 1100, "fun", "fitness"],
    ["festival", "Festivalová louka", "🎪", 700, "social", "music"], ["hrbitov", "Starý hřbitov", "🪦", 0, "fun", "magic"],
    ["hrad", "Hrad na kopci", "🏰", 500, "fun", "archaeology"], ["pristav", "Přístav a lodě", "⛵", 850, "fun", "fishing"],
    ["vinařství", "Vinařství", "🍇", 750, "social", "cooking"], ["wellness", "Wellness a lázně", "🧖", 950, "hygiene", "fitness"]
  ].map(([id, label, icon, cost, need, skill]) => ({
    id: slug(id), label, icon, cost, need, skill, hours: cost > 2000 ? 12 : cost > 700 ? 6 : 3,
    desc: "Výlet mimo dům: čas, účinky na potřeby a trénink dovednosti, šance na nález do sbírky."
  }));
  const NPC_FAMILIES = [
    "Novákovi", "Dvořákovi", "Svobodovi", "Procházkovi", "Kučerovi", "Markovi", "Pospíšilovi", "Pokorní",
    "Hájkovi", "Královi", "Jelínkovi", "Růžičkovi", "Benešovi", "Fialovi", "Sedláčkovi", "Doležalovi",
    "Zemanovi", "Kolářovi"
  ].map((label, i) => ({
    id: "npc-" + i, label, icon: ["🏠", "🏡", "🌻", "🐶", "🎨", "📚"][i % 6],
    members: 2 + (i % 4), trait: TRAIT_ROWS[(i * 3) % TRAIT_ROWS.length][1],
    desc: "Sousedská domácnost: návštěvy, večírky a vztahy."
  }));
  const PARTIES = [
    ["narozeniny", "Narozeninová oslava", "🎂", 1200], ["svatba", "Svatba", "💒", 8000],
    ["grilovacka", "Grilovačka", "🍖", 1500], ["halloween", "Halloween", "🎃", 1800],
    ["vanoce", "Vánoční večírek", "🎄", 2200], ["novy-rok", "Silvestrovský večírek", "🎆", 2500],
    ["den-lasky", "Den lásky", "💘", 1000], ["festival", "Domácí festival", "🎪", 3000],
    ["babyshower", "Oslava miminka", "👶", 1100], ["vecere", "Slavnostní večeře", "🍽️", 2000],
    ["kostymni", "Kostýmní večírek", "🎭", 1700], ["bazénová", "Bazénová párty", "🏊", 1600]
  ].map(([id, label, icon, cost]) => ({ id: slug(id), label, icon, cost }));

  /* ---------- Nadpřirozeno, mazlíčci navíc, úspěchy ---------- */
  const OCCULTS = [
    ["human", "Člověk", "🧑", "Běžný život bez kouzel."], ["vampire", "Upír", "🧛", "Noční energie, žízeň a upíří schopnosti."],
    ["werewolf", "Vlkodlak", "🐺", "Smečka, běh a vlkodlačí schopnosti."], ["spellcaster", "Čaroděj/ka", "🧙", "Kouzla a elixíry."],
    ["alien", "Mimozemšťan", "👽", "Mozková energie a technologie."], ["mermaid", "Mořská panna/muž", "🧜", "Voda ji/ho nabíjí."],
    ["ghost", "Duch", "👻", "Strašení, vznášení a vzpomínky."]
  ].map(([id, label, icon, desc]) => ({ id, label, icon, desc }));
  const SPELLS = ["Uklidit kouzlem", "Uvařit kouzlem", "Opravit předmět", "Léčivé světlo", "Oživit rostlinu",
    "Přivolat déšť", "Slunečné počasí", "Zmrazit čas na chvíli", "Teleport domů", "Proměnit oblečení",
    "Zlepšit náladu", "Uspat domácnost", "Probudit všechny", "Najít ztracenou věc", "Elixír energie",
    "Elixír lásky", "Elixír mládí", "Elixír dovednosti", "Protilátka na proměnu", "Duchovní světlo",
    "Upíří rychlost", "Vlkodlačí síla", "Mořská píseň", "Mimozemská analýza"].map((label, i) => ({
      id: "spell-" + i, label, icon: ["🪄", "✨", "🔮", "🧪"][i % 4], cost: 80 + i * 25,
      skillReq: Math.floor(i / 4), need: ["fun", "energy", "hygiene", "social"][i % 4], effect: 18 + (i % 6) * 5
    }));
  const PET_TYPES2 = {
    horse: { label: "Kůň", icon: "🐴", price: 28000, names: ["Blesk", "Stella", "Vítr", "Perla"] },
    rabbit: { label: "Králík", icon: "🐰", price: 1800, names: ["Ušák", "Sněženka", "Bobo", "Kulička"] },
    hamster: { label: "Křeček", icon: "🐹", price: 900, names: ["Kulička", "Píďa", "Fousek", "Drobek"] },
    bird: { label: "Papoušek", icon: "🦜", price: 2600, names: ["Kiki", "Rio", "Pepík", "Ara"] },
    fish: { label: "Rybičky", icon: "🐠", price: 1200, names: ["Nemo", "Zlatka", "Bublinka", "Ploutvička"] }
  };
  const ACHIEVEMENTS = [
    "První výplata", "Povýšení", "První mazlíček", "Partnerství", "Svatba", "První dítě", "Druhá generace",
    "Dovednost na 10", "Bohatá domácnost", "Velký dům", "Sběratel 10 předmětů", "Sběratel 50 předmětů",
    "Cestovatel", "Podnikatel", "Slavná postavička", "Klubový člen", "Zahradník", "Kuchař mistr",
    "Večírek roku", "Nadpřirozená proměna", "Duch v domě", "Důchodce", "Univerzitní titul", "Legacy 100 bodů"
  ].map((label, i) => ({ id: "ach-" + i, label, icon: "🏆", reward: 300 + i * 100 }));
  const CHALLENGES = [
    ["chudoba", "Od nuly k bohatství", "Začni s 500 Kč a vydělej 50 000 Kč."],
    ["velka-rodina", "Velká rodina", "Vychovej 3 děti do dospělosti."],
    ["sberatel", "Muzeum doma", "Nasbírej 50 předmětů."],
    ["zahrada", "Soběstačná zahrada", "Sklid 30 plodin."],
    ["kariera", "Na vrcholu", "Dosáhni nejvyšší kariérní úrovně."],
    ["slava", "Hvězda čtvrti", "Dosáhni slávy 80."],
    ["podnik", "Rodinný podnik", "Vydělej podnikem 30 000 Kč."],
    ["nadprirozeno", "Tajemný dům", "Měj 3 nadpřirozené členy."],
    ["mazlicci", "Zvířecí ráj", "Měj 4 mazlíčky v dobré náladě."],
    ["cestovani", "Kolem světa", "Navštiv 15 míst."],
    ["legacy", "Odkaz generací", "Dosáhni 200 legacy bodů."],
    ["pohoda", "Život v pohodě", "Udrž náladu všech nad 70 po 7 dní."]
  ].map(([id, label, desc]) => ({ id, label, icon: "🎯", desc }));
  const CHEATS = [
    { code: "penize", label: "+10 000 Kč" }, { code: "potreby", label: "Doplnit potřeby vybrané postavičky" },
    { code: "dovednosti", label: "+dovednosti vybrané postavičky" }, { code: "slava", label: "+sláva" },
    { code: "mladi", label: "Omladit vybranou postavičku" }
  ];

  /* ---------- CAS volby ---------- */
  const SKIN_TONES = ["#ffe0bd", "#f6cfa8", "#f2c49b", "#e8b58c", "#c68863", "#9c6644", "#6f4e37", "#4a3226"];
  const HAIR_STYLES = ["Krátké", "Dlouhé rovné", "Kudrnaté", "Cop", "Drdol", "Mohawk", "Pleš", "Bob", "Vlny", "Dredy"];
  const OUTFIT_CATS = ["everyday", "formal", "sport", "sleep", "swim", "winter"];
  const OUTFIT_LABELS = { everyday: "Každodenní", formal: "Formální", sport: "Sportovní", sleep: "Na spaní", swim: "Plavky", winter: "Zimní" };
  const VOICES = ["Hluboký", "Střední", "Vysoký", "Chraplavý", "Jemný", "Veselý"];
  const WALKS = ["Normální", "Sebevědomá", "Líná", "Energická", "Elegantní", "Srandovní"];
  const LIKES = {
    food: ["Pizza", "Sushi", "Salát", "Burger", "Dort", "Polévka", "Těstoviny", "Ovoce"],
    color: ["Modrá", "Zelená", "Červená", "Fialová", "Žlutá", "Růžová", "Černá", "Bílá"],
    music: ["Pop", "Rock", "Klasika", "Jazz", "Elektronika", "Folk", "Hip hop", "Filmová hudba"],
    activity: ["Čtení", "Sport", "Vaření", "Hry", "Zahrada", "Tanec", "Cestování", "Malování"]
  };
  const FEARS = ["Tma", "Bouřka", "Výšky", "Pavouci", "Oheň", "Voda", "Samota", "Ztráta práce", "Nemoc", "Duchové"];
  const AGE_STAGES = [
    { id: "baby", label: "Miminko", icon: "👶", minAge: 0, maxAge: 2 },
    { id: "toddler", label: "Batole", icon: "🧒", minAge: 3, maxAge: 6 },
    { id: "child", label: "Dítě", icon: "🎒", minAge: 7, maxAge: 13 },
    { id: "teen", label: "Teenager", icon: "🧑‍🎓", minAge: 14, maxAge: 20 },
    { id: "youngAdult", label: "Mladý dospělý", icon: "🧑", minAge: 21, maxAge: 40 },
    { id: "adult", label: "Dospělý", icon: "🧑‍💼", minAge: 41, maxAge: 85 },
    { id: "senior", label: "Senior", icon: "🧓", minAge: 86, maxAge: 9999 }
  ];

  /* ---------- Příběhové události navíc: 132 (celkem s v1 přes 150) ---------- */
  const EVENT_CONTEXTS = [
    ["domov", "Doma", "🏠", null], ["prace", "V práci", "💼", { stage: "adult" }],
    ["skola", "Ve škole", "🎒", { stage: "child" }], ["mesto", "Ve městě", "🌆", null],
    ["mazlicek", "S mazlíčkem", "🐾", { pet: true }], ["pocasi", "Počasí", "🌦️", { season: "leto" }],
    ["romantika", "Romantika", "💘", { partner: true }], ["rodina", "Rodina", "👨‍👩‍👧", { child: true }],
    ["nadprirozeno", "Tajemno", "🔮", { occult: true }], ["svatek", "Svátek", "🎉", { holiday: true }],
    ["zahrada", "Zahrada", "🌻", { season: "jaro" }], ["zima", "Zima", "❄️", { season: "zima" }]
  ];
  const EVENT_INCIDENTS = [
    ["překvapení", "se stalo něco nečekaného a celá domácnost o tom mluví.", 700, 8],
    ["dilema", "stojí před rozhodnutím, které může změnit celý týden.", -400, 5],
    ["nález", "našel/našla něco cenného na nejméně čekáném místě.", 1100, 6],
    ["pozvání", "dostal/a pozvání, které se neodmítá lehce.", -300, 12],
    ["porucha", "řeší poruchu, která kazí plány na večer.", -900, -4],
    ["soutěž", "se může přihlásit do soutěže o hezkou cenu.", 900, 7],
    ["drb", "zaslechl/a drb, který se týká celé čtvrti.", 0, -6],
    ["pomoc", "může pomoct někomu, kdo to opravdu potřebuje.", 250, 14],
    ["výzva", "dostal/a výzvu, při které se ukáže charakter.", 600, 9],
    ["vzpomínka", "si vzpomněl/a na starou příhodu a chce ji oživit.", 0, 11],
    ["nákup", "vidí nabídku, která vypadá skoro moc dobře.", -700, 4]
  ];
  const EVENTS2 = [];
  for (const [ctxId, ctxLabel, icon, cond] of EVENT_CONTEXTS) {
    for (const [incId, incText, money, relation] of EVENT_INCIDENTS) {
      EVENTS2.push({
        id: "v2-" + ctxId + "-" + slug(incId),
        title: ctxLabel + ": " + incId, icon,
        text: "{name} " + incText + " {other} čeká, jak se rozhodne.",
        condition: cond,
        choices: [
          { label: "Pustit se do toho naplno", effects: { money, relation, needs: { fun: 16, energy: -10, social: 12 }, career: 5,
            diary: icon + " " + ctxLabel + " – {name} se do toho pustil/a naplno a stálo to za to." } },
          { label: "Vyřešit opatrně a společně", effects: { money: Math.round(money / 3), relation: Math.abs(relation) + 4,
            needsAll: { social: 14, fun: 8 }, diary: icon + " " + ctxLabel + " – doma se to vyřešilo společně a v klidu." } },
          { label: "Nechat to být", effects: { relation: -4, needs: { energy: 10, fun: -5 },
            diary: icon + " " + ctxLabel + " – {name} to nechal/a být a šel/šla si odpočinout." } }
        ]
      });
    }
  }

  const COUNTS = {
    catalog: CATALOG.length, catalogCategories: CATALOG_CATEGORIES.length,
    traits: Object.keys(TRAITS2).length, aspirations: ASPIRATIONS.length,
    skills: SKILLS2.length, careers: CAREERS.length, recipes: RECIPES.length,
    plants: PLANTS.length, collectibles: COLLECTIBLES.length, social: SOCIAL2.length,
    places: PLACES.length, npcFamilies: NPC_FAMILIES.length, events2: EVENTS2.length,
    spells: SPELLS.length, parties: PARTIES.length, clubs: CLUBS.length, gigs: GIGS.length
  };

  return {
    CATALOG, CATALOG_CATEGORIES, BUILD_GROUPS, HOUSE_TEMPLATES, FLOORS, WALLS, ROOFS,
    WINDOWS, DOORS, POOLS, GARDENS, FENCES, TRAITS2, ASPIRATIONS, SKILLS2, CAREERS,
    GIGS, BUSINESS_TYPES, CLUBS, RECIPES, INGREDIENTS, PLANTS, COLLECTIBLES,
    SOCIAL2, PLACES, NPC_FAMILIES, PARTIES, OCCULTS, SPELLS, PET_TYPES2,
    ACHIEVEMENTS, CHALLENGES, CHEATS, SKIN_TONES, HAIR_STYLES, OUTFIT_CATS,
    OUTFIT_LABELS, VOICES, WALKS, LIKES, FEARS, AGE_STAGES, EVENTS2, COUNTS, slug
  };
});
