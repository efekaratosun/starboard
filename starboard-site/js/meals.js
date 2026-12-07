"use strict";

/* ---- beslenme ---- */
const norm = s => s.toLowerCase()
  .replace(/ı/g,"i").replace(/ş/g,"s").replace(/ğ/g,"g")
  .replace(/ü/g,"u").replace(/ö/g,"o").replace(/ç/g,"c")
  /* "İ".toLowerCase() geriye i + birleşik nokta bırakıyor; ayrıştırıp temizliyoruz. */
  .normalize("NFD").replace(/[\u0300-\u036f]/g,"");

function allFoods(){
  return Object.entries(FOODS).filter(([, f]) => !f.cigYenmez)
    .concat(Object.entries(state?.customFoods || {}));
}

function logTotals(entry){
  const t = { kcal:0, p:0, c:0, f:0, alk:0, lif:0 };
  const micros = new Set();
  for (const it of (entry.log || [])){
    t.p += it.p * it.g/100; t.c += it.c * it.g/100; t.f += it.f * it.g/100;
    t.alk += (it.alk || 0) * it.g/100;
    t.lif += (it.lif || 0) * it.g/100;
    t.kcal += foodEnergyPer100(it) * it.g/100;
    (it.v || []).forEach(x => micros.add(x));
  }
  return { kcal:Math.round(t.kcal), p:Math.round(t.p), c:Math.round(t.c),
           f:Math.round(t.f), alk:Math.round(t.alk), lif:Math.round(t.lif), micros };
}

/* Lif için yaygın referans: 1000 kcal başına ~14 g. */
const fiberTarget = program => Math.round(program.kcal / 1000 * 14);

/* Günlükte kayıt varsa günün kalorisi oradan gelir; elle girilen değeri ezer. */
function syncKcal(entry){
  if (entry.log && entry.log.length){ entry.kcal = logTotals(entry).kcal; delete entry.kcalManual; }
  else if (entry.logCleared) { delete entry.kcal; delete entry.logCleared; delete entry.kcalManual; }
}

function mealsView(program){
  const entry = ensureDay(vKey());
  const body = mealTab === "recipes" ? recipesView()
             : mealTab === "list" ? shoppingView()
             : logView(program, entry);
  return `<div class="seg">
    ${[["log",tx("Bugün")],["recipes",tx("Tarifler")],["list",tx("Liste")]].map(([k,l]) =>
      `<button data-meal-tab="${k}" aria-current="${(mealTab === "recipes" || mealTab === "list" ? mealTab : "log")===k}">${l}</button>`).join("")}
  </div>` + body;
}

/* Tarif makroları malzemelerden hesaplanıyor, ayrıca girilmiyor. */
function recipeMacros(r){
  let g = 0, p = 0, c = 0, f = 0, alk = 0, lif = 0, kcal = 0;
  const v = new Set();
  for (const [k, grams] of r.ing){
    const food = FOODS[k];
    if (!food) continue;
    g += grams;
    p += food.p*grams/100; c += food.c*grams/100; f += food.f*grams/100; alk += (food.alk||0)*grams/100; lif += (food.lif||0)*grams/100;
    kcal += foodEnergyPer100(food)*grams/100;
    (food.v || []).forEach(x => v.add(x));
  }
  const srv = r.srv || 1;
  return {
    gPer: Math.round(g / srv),
    per100: { kcal:kcal/g*100, p: p/g*100, c: c/g*100, f: f/g*100, alk: alk/g*100, lif: lif/g*100 },
    serving: { kcal:Math.round(kcal/srv), p:Math.round(p/srv), c:Math.round(c/srv),
               f:Math.round(f/srv), alk:Math.round(alk/srv), lif:Math.round(lif/srv) },
    v: [...v]
  };
}

function recipeCard(r, idx){
  const m = recipeMacros(r);
  const open = recipeOpen === idx;
  return `<section>
    <div class="item rec" data-recipe="${idx}">${iconBox(r.i)}
      <div class="item-main"><h3>${r.n}</h3>
        <p>${tx("{0} · {1} porsiyon · P{2} K{3} Y{4} · lif {5} g", [(exText(r.t)), (r.srv), (m.serving.p), (m.serving.c), (m.serving.f), (m.serving.lif)])}</p></div>
      <span class="k num">${tx("{0} kcal", [(m.serving.kcal)])}</span>
    </div>
    ${open ? `<div class="rec-body">
      <h4>${tx("Malzemeler ({0} porsiyon)", [(r.srv)])}</h4>
      ${r.ing.map(([k,g]) => { const f = FOODS[k]; return f
        ? `<div class="rec-ing"><span>${f.n}</span><span>${f.unit ? `${Math.round(g/f.unit)} ${f.unitName}` : `${g} g`}</span></div>` : ""; }).join("")}
      <h4>${tx("Hazırlanışı")}</h4>
      <ol>${r.steps.map(s => `<li>${s}</li>`).join("")}</ol>
      <button class="ghost" data-recipe-add="${idx}" style="margin-top:6px">${tx("Günlüğüme 1 porsiyon ekle")}</button>
    </div>` : ""}
  </section>`;
}

/* Tarifin türü de aranabilsin: "balık" yazınca hamsi ve somon tarifleri de çıksın. */
const CAT_WORDS = { fish:tx("balık deniz ürünü"), poultry:tx("tavuk kümes beyaz et"), meat:tx("et kırmızı et kıyma"),
  legume:"baklagil bakliyat", veg:tx("sebze zeytinyağlı"), grain:tx("tahıl hamur pilav"),
  dairy:tx("süt ürünü yoğurt"), egg:tx("yumurta kahvaltı"), nuts:tx("kuruyemiş"), potato:"patates", bread:"hamur", fruit:tx("meyve tatlı") };

/* Parantezli ekleri at: "Pilav (pişmiş)" → "pilav" */
const plainName = n => norm(n.replace(/\s*\(.*?\)/g, "").trim());

/* Bir besin için tarif bağlantısı: kendisi bir yemekse o tarif,
   değilse onu malzeme olarak kullanan tarifler. */
const visibleRecipe = r => r.ing.every(([k]) => automaticFoodAllowed(k));

function recipeFor(key){
  const f = foodOf(key);
  if (!f) return null;
  const n = plainName(f.n);
  if (n.length < 3) return null;
  /* Sadece tam ad eşleşmesi "bu besinin tarifi" sayılır. Alt dize eşleşmesi
     "Yumurta" → "Yumurtalı ıspanak" gibi yanıltıcı bağlantılar üretiyordu. */
  const idx = RECIPES.findIndex(r => visibleRecipe(r) && plainName(r.n) === n);
  const uses = RECIPES.filter(r => visibleRecipe(r) && r.ing.some(([k]) => k === key)).length;
  if (idx < 0 && !uses) return null;
  return { idx, uses, q: f.n.replace(/\s*\(.*?\)/g, "").trim() };
}

function recipeList(){
  const q = norm(recipeQuery.trim());
  if (!q) return "";
  const hits = RECIPES.map((r,i) => [r,i]).filter(([r]) => visibleRecipe(r) && (
    matchScore(r.n, q) > 0
    || norm(CAT_WORDS[r.i] || "").includes(q)
    || r.ing.some(([k]) => FOODS[k] && norm(FOODS[k].n).includes(q))));
  if (!hits.length) return `<section><div class="empty">${tx("\"{0}\" için tarif bulunamadı. Yemek adı ya da malzeme adıyla arayabilirsin.", [esc(recipeQuery)])}</div></section>`;
  return hits.map(([r,i]) => recipeCard(r,i)).join("");
}

function recipesView(){
  return `
  <section>
    <input id="rec-q" type="search" aria-label="${tx("Tarif ara")}" placeholder="${tx("Ara: karnıyarık, mercimek, tavuk…")}" value="${esc(recipeQuery)}" autocomplete="off">
  </section>
  <div id="rec-results">${recipeList()}</div>`;
}

function macroRow(label, got, target, unit, ic, color){
  const c = got > target * 1.1 ? "over" : (color || "band");
  return `<div class="macro">${iconBox(ic)}<div class="lbl">${label}
    <div class="mbar"><i style="width:${clamp(got/target*100,0,100)}%;background:var(--${c})"></i></div></div>
    <span class="v num"><span data-count="m-${ic}" data-v="${got}">${got}</span>${unit}<span class="tgt">/ ${target}${unit}</span></span></div>`;
}

/* Ayın durumu (saf): aydınlık oran (0 karanlık, 1 dolunay), hedef aşıldı mı, kalan ya da fazla miktar.
   Aşım yalnızca hedefin üstünde başlar (eşitlikte "0 kaldı", dolunay ama aşım yok). */
function moonInfo(got, target){
  const t = target > 0 ? target : 0;
  const over = t > 0 && got > t;
  return { pct: t ? clamp(got / t, 0, 1) : 0, over, left: Math.max(t - got, 0), extra: over ? got - t : 0 };
}

/* Gölge dairesinin yatay kayması (saf, çizim birimi): oran x çap kadar sola. 0'da gölge ayı tamamen örter,
   1'de ayın dışına çıkar ve dolunay kalır. */
const MOON_R = 34;
const moonShift = pct => +(-2 * MOON_R * clamp(pct, 0, 1)).toFixed(1);

function moonCraters(id, limit = Infinity){
  let seed = 0;
  for (const letter of id) seed = Math.imul(31, seed) + letter.charCodeAt(0);
  // Mulberry32: aynı makro her çizimde aynı yüzeyi kullanır.
  const random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
  const count = 6 + Math.floor(random() * 4);
  const large = 1 + Math.floor(random() * 2);
  const medium = Math.min(2 + Math.floor(random() * 2), count - large - 2);
  const craters = [];
  // Önce büyük kraterleri yerleştir, ardından boşlukları küçüklerle doldur.
  for (let i = 0; i < Math.min(count, limit); i++){
    const [min, max] = i < large ? [5.5, 7] : i < large + medium ? [3, 4] : [1.3, 2.2];
    const r = +(min + random() * (max - min)).toFixed(1);
    while (true){
      const angle = random() * 2 * Math.PI;
      const distance = (MOON_R - r - 1.5) * Math.sqrt(random());
      const x = +(48 + Math.cos(angle) * distance).toFixed(1);
      const y = +(48 + Math.sin(angle) * distance).toFixed(1);
      if (craters.some(c => Math.hypot(x - c.x, y - c.y) < r + c.r + 2)) continue;
      craters.push({x, y, r});
      break;
    }
  }
  return craters.map(({x, y, r}) =>
    `<g class="mn-crater" aria-hidden="true">
      <circle cx="${x}" cy="${y}" r="${r}"/>
      <path d="M ${x - r} ${y} a ${r} ${r} 0 0 0 ${r} ${r}"/>
    </g>`).join("");
}

const MOON_SPARK_CENTERS = { kcal:[74, 22], protein:[22, 22], carb:[74, 74], fat:[22, 74] };

/* Özetin dört ayı: makro renginde dolu daire, üstünde zemin renginde (-soft) aynı yarıçaplı gölge dairesi;
   gölge ayın içine kırpılır ve moonShift kadar kayar. Altında ad, büyük rakamla kalan miktar (aşılınca +fazlalık)
   ve küçük yazıyla tüketilen / hedef. Sayfaya girerken gölge sıfırdan kayarak açılır (.fx-moon),
   sayfa içinde eski değerinden yenisine geçer; hareket azaltmada doğrudan son değerde durur. */
const _moonPrev = {};
let moonTab = "meals";   /* ayların gösterildiği sekme: girişte gölge sıfırdan açılsın diye */
function macroMoon(label, got, target, unit, id){
  const R = moonInfo(got, target);
  const to = moonShift(R.pct);
  const glow = R.pct.toFixed(3);
  const blur = (R.pct * 2.8).toFixed(2);
  const entering = render.lastTab !== moonTab || !!navDir;
  const still = entering || reduceMotion();
  const from = still ? to : _moonPrev[id] === undefined ? 0 : _moonPrev[id];
  _moonPrev[id] = to;
  const n = R.over ? R.extra : R.left;
  const [sparkX, sparkY] = MOON_SPARK_CENTERS[id];
  const say = R.over ? tx("{0}: {1} {2} aşıldı", [label, fmtN(n), unit]) : tx("{0}: {1} {2} kaldı", [label, fmtN(n), unit]);
  return `<div class="moon${id === "kcal" ? " moon-kcal" : ""}${R.over ? " over" : ""}" role="img" aria-label="${say}" style="--c:var(--moon-${id});--cs:var(--moon-${id}-soft);--mk:var(--moon-mark-${id})">
    <div class="mn-r">
      <svg viewBox="0 0 96 96" aria-hidden="true">
        <defs>
          <clipPath id="mn-c-${id}"><circle cx="48" cy="48" r="${MOON_R}"/></clipPath>
          <radialGradient id="mn-g-${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        </defs>
        <g class="mn-halo" aria-hidden="true" style="--mn-level:${glow};--mn-blur:${blur}px">
          <circle cx="48" cy="48" r="${MOON_R}"/>
        </g>
        <circle class="mn-lit" cx="48" cy="48" r="${MOON_R}"/>
        <circle cx="48" cy="48" r="${MOON_R}" fill="url(#mn-g-${id})"/>
        ${moonCraters(id)}
        <g clip-path="url(#mn-c-${id})"><circle class="mn-sh${entering ? " fx-moon" : ""}" cx="48" cy="48" r="${MOON_R}" style="transform:translateX(${from}px)" data-to="${to}"/></g>
        ${R.pct > 0.6 ? `<path class="mn-spark" aria-hidden="true" transform="translate(${sparkX} ${sparkY})" d="M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6Z"/>` : ""}
        ${R.over ? `<circle class="mn-over-ring" cx="48" cy="48" r="${MOON_R - 5}" fill="none" stroke-width="5"/>
        <g class="mn-over-mark" aria-hidden="true">
          <rect x="43.5" y="29" width="9" height="23" rx="4.5"/>
          <circle cx="48" cy="62.5" r="4.5"/>
        </g>` : ""}
      </svg>
    </div>
    <div class="mn-t" aria-hidden="true"><b>${label}</b><span class="mn-v num">${R.over ? "+" : ""}<span data-count="m-${id}-${R.over ? "x" : "l"}" data-v="${n}">${fmtN(n)}</span></span><span class="mn-u">${R.over ? unit : unit === "kcal" ? tx("kcal kaldı") : tx("g kaldı")}</span><i>${fmtN(got)} / ${fmtN(target)} ${unit}</i></div>
  </div>`;
}

/* Dört ay + yağ oranı notu. Bugün sayfasının üstünde durur (Beslenme'den buraya taşındı).
   tabName: ayların hangi sekmede çizildiği (girişte gölgenin sıfırdan açılması için). */
function moonsBlock(entry, program, tabName){
  moonTab = tabName || "meals";
  const tot = logTotals(entry);
  return `<div class="moons">
      ${macroMoon(tx("Kalori"), tot.kcal, program.kcal, "kcal", "kcal")}
      ${macroMoon(tx("Protein"), tot.p, program.protein, "g", "protein")}
      ${macroMoon(tx("Karbonhidrat"), tot.c, program.carb, "g", "carb")}
      ${macroMoon(tx("Yağ"), tot.f, program.fat, "g", "fat")}
    </div>
    ${program.lbm != null ? `<p class="metric-note">${tx("Yağ oranı kalori tahminine katıldı.")}</p>` : ""}`;
}

/* Lif ve mikro besinler tek katlanır bölümde: ana özet dört ayla kalır. */
let openMicroSource = null;

function detailSection(tot, program){
  const target = fiberTarget(program);
  const covered = Object.keys(NUTRIENTS).filter(k => tot.micros.has(k)).length;
  const groups = [
    [tx("Vitaminler"), ["A", "C", "D", "E", "K", "B6", "B12", "folat"]],
    [tx("Mineraller"), ["demir", "kalsiyum", "magnezyum", "potasyum", "çinko"]],
    [tx("Omega-3"), ["omega3"]]
  ];
  return fold("detail", tx("Ayrıntılar"), tx("Lif {0}/{1} g · {2}/14 mikro", [tot.lif, target, covered]), `
    ${macroRow(tx("Lif"), tot.lif, target, " g", "veg", "ml")}
    ${groups.map(([title, keys]) => {
      const missing = keys.filter(k => !tot.micros.has(k));
      const received = keys.filter(k => tot.micros.has(k));
      return `<div class="micro-group">
        <h3 class="micro-title${missing.length ? "" : " complete"}">${title}<span>${received.length}/${keys.length}</span></h3>
        <div class="pills">
          ${missing.map(k => `<button class="pill micro-missing" data-micro-source="${k}" aria-expanded="${openMicroSource === k}" aria-controls="micro-source-${k}">${NUTRIENTS[k].n}</button>`).join("")}
          ${received.map(k => `<span class="pill"><svg class="ico" aria-hidden="true"><use href="#i-check"/></svg>${NUTRIENTS[k].n}</span>`).join("")}
        </div>
        ${missing.map(k => `<div class="micro-source" id="micro-source-${k}"${openMicroSource === k ? "" : " hidden"}>${esc(tx("Şuralardan alabilirsin: {0}", [NUTRIENTS[k].src]))}</div>`).join("")}
      </div>`;
    }).join("")}`);
}

function cheatMealBands(program){
  const R = kcalRange(program, state.profile), band = { lo: R.lo, hi: R.hi };
  return Object.fromEntries(Object.keys(state.days || {}).map(k => [k, band]));
}

function cheatImmuneNow(program, nowDay){
  if (typeof cheatAccountAfterDay !== "function") return { meal: 0, day: 0 };
  const target = program.kcal, mealIds = userMeals().map(m => m.id);
  const bands = cheatMealBands(program);
  const keys = Object.keys(state.days || {}).sort().filter(k => cheatEditable(k, nowDay));
  let pSum = 0, kParts = [], immune = { meal: 0, day: 0 };
  let prevRights = cheatRights(0, 0, target);
  for (const k of keys){
    const entry = state.days[k] || {};
    const sc = cheatDayScore(entry, mealIds, bands[k] || {}, target, k, nowDay);
    pSum += sc.P;
    kParts.push(sc.K);
    const rights = cheatRights(pSum, cheatKTotal(kParts), target);
    immune = cheatAccountAfterDay({ immune }, prevRights, rights, sc.kind).immune;
    prevRights = rights;
  }
  return immune;
}

function cheatLiveAccount(program, period){
  const nowDay = today4();
  let account = {
    P: period.P, K: period.K,
    immune: cheatImmuneNow(program, nowDay),
    lastUse: (state.cheat && state.cheat.lastUse) || null
  };
  const target = program.kcal;
  for (const u of ((state.cheat && state.cheat.uses) || [])){
    if (!u || (u.kind !== "meal" && u.kind !== "day") || typeof u.day !== "string") continue;
    if (!cheatEditable(u.day, nowDay)) continue;
    const next = cheatSpend(account, u.kind, target);
    if (next) account = next;
  }
  return account;
}

/* Kaçamak hakkı: Bugün sekmesinde; uygun değilse ya da bekleme varsa gizlenir. */
function cheatMealUsePanel(program){
  if (!program || !onToday()
      || typeof cheatEligible !== "function" || !cheatEligible(state.profile)
      || typeof cheatPeriod !== "function" || typeof cheatUseReady !== "function") return "";
  const lastUse = state.cheat && state.cheat.lastUse;
  const nowDay = today4();
  if (!cheatUseReady(lastUse, nowDay)) return "";
  const mealIds = userMeals().map(m => m.id);
  const bands = cheatMealBands(program);
  const period = cheatPeriod(state.days, mealIds, program.kcal, bands, nowDay);
  if (!(period.meal > 0 || period.day > 0)) return "";
  const account = cheatLiveAccount(program, period);
  const canMeal = period.meal > 0 && cheatSpend({ ...account }, "meal", program.kcal);
  const canDay = period.day > 0 && cheatSpend({ ...account }, "day", program.kcal);
  if (!canMeal && !canDay) return "";
  const B = period.B || cheatB(program.kcal);
  return `<section class="cht" style="margin:0 4px 14px" role="region" aria-label="${tx("Ödül öğünü durumu")}">
    <p class="metric-note" style="margin:0 0 10px">${tx("Ekstra bütçe: {0} / {1} kcal", [fmtN(B), fmtN(2 * B)])}</p>
    <div class="row">${canMeal
      ? `<button type="button" data-cheat-use="meal">${tx("Kaçamak öğünü")} · ${tx("{0} kcal", [fmtN(period.meal)])}</button>` : ""
    }${canDay
      ? `<button type="button" class="ghost" data-cheat-use="day">${tx("Kaçamak günü")} · ${tx("{0} kcal", [fmtN(period.day)])}</button>` : ""
    }</div>
  </section>`;
}

async function useCheatAllowance(kind, program){
  if (!program || kind !== "meal" && kind !== "day"
      || typeof cheatSpend !== "function" || typeof cheatUseReady !== "function") return;
  const nowDay = today4();
  if (!cheatUseReady(state.cheat && state.cheat.lastUse, nowDay)) return;
  const mealIds = userMeals().map(m => m.id);
  const bands = cheatMealBands(program);
  const period = cheatPeriod(state.days, mealIds, program.kcal, bands, nowDay);
  const kcal = kind === "day" ? period.day : period.meal;
  if (!(kcal > 0)) return;
  const label = kind === "day" ? tx("Kaçamak günü") : tx("Kaçamak öğünü");
  const yes = await askSheet({
    title: tx("{0} kullanılsın mı?", [label]),
    body: tx("Ekstra {0} kcal bütçe açılır; düzen puanı ve esneme payından düşülür.", [fmtN(kcal)]),
    ok: tx("Kullan"), cancel: tx("Vazgeç")
  });
  if (!yes) return;
  const spent = cheatSpend(cheatLiveAccount(program, period), kind, program.kcal);
  if (!spent){ toast(tx("Şu an kullanılamıyor.")); return; }
  if (!state.cheat) state.cheat = { uses: [], lastUse: null };
  state.cheat.uses = (state.cheat.uses || []).concat([{ day: nowDay, kind }]);
  state.cheat.lastUse = spent.lastUse;
  await saveState(state); render();
  toast(tx("{0} kaydedildi. 7 gün sonra tekrar kullanabilirsin.", [label]));
}

function logView(program, entry){
  const log = entry.log || [];
  const tot = logTotals(entry);
  /* Öneri yalnızca bugün için; günün planı alışveriş listesiyle aynı sıradan gelir. */
  const plan = onToday() ? buildMeals(program, planDay() + mealVariant) : null;
  const sug = k => suggestedMeal(entry, plan, k);
  const anySug = !!plan && slotList().some(([k]) => openSuggestions.has(k) && sug(k));
  const off = plan ? plan.total.kcal - program.kcal : 0;

  const left = program.kcal - tot.kcal;
  return `
  <div class="mt-sum"><div class="mt-sum-r"><span><b class="num">${fmtN(Math.abs(Math.round(left)))}</b> <i>${left < 0 ? tx("kcal aşıldı") : tx("kcal kaldı")}</i></span>
    <span class="num">${tx("{0} / {1} kcal", [fmtN(Math.round(tot.kcal)), fmtN(program.kcal)])}</span></div>
    <div class="mt-bar${left < 0 ? " over" : ""}"><i style="width:${clamp(tot.kcal / program.kcal * 100, 0, 100).toFixed(0)}%"></i></div>
    ${log.length ? detailSection(tot, program) : ""}</div>
  ${favBlock(entry)}
  ${cheatMealUsePanel(program)}

  ${onToday() && anySug && Math.abs(off) > program.kcal * 0.08
    ? `<div class="metric-note" style="margin:0 4px 10px"><b class="out">${tx("Öneri hedeften {0} kcal {1}.", [Math.abs(off), off > 0 ? tx("yüksek") : tx("düşük")])}</b></div>` : ""}

  ${mealCards(entry, sug)}
  ${mealManager()}
  ${savedManager()}
  <div class="foot">${tx("Değerler ortalamadır.")}</div>`;
}

/* Boş öğünün o günkü önerisi; dolu öğünde, geçmiş günde ya da öğün doluysa yok. */
function suggestedMeal(entry, plan, slot){
  if (!plan || !onToday() || addOpen === slot || itemsOfSlot(entry.log, slot).length) return null;
  const m = plan.meals.find(x => x.slot === slot);
  return m && m.items.length ? m : null;
}

function suggestionHTML(m, label){
  const added = m.items.filter(i => i.key && i.g && foodOf(i.key));
  const kcal = added.reduce((a, i) => a + foodKcal(foodOf(i.key), i.g), 0);
  const row = i => {
    const f = i.key ? foodOf(i.key) : null;
    const name = f ? esc(f.n) : esc(i.text);
    const rec = i.key ? recipeFor(i.key) : null;
    const amt = f && i.g ? ` <span class="sug-g">${esc(shortAmount(i.key, i.g))}</span>` : "";
    return `<div class="item">${iconBox(i.icon)}
      ${rec ? `<button class="item-main tap" data-recipefor="${i.key}"><h3>${name}${amt}</h3></button><svg class="ico chev" aria-hidden="true"><use href="#i-next"/></svg>`
            : `<div class="item-main"><h3>${name}${amt}</h3></div>`}
      ${i.fixed ? `<button class="del" data-fixdel="${m.slot}|${i.key}" aria-label="${name}, ${tx("Kaldır")}">×</button>`
        : i.key ? `<button class="del" data-mex="${i.key}" aria-label="${name}, ${tx("Bu besini önerilerden çıkar")}">×</button>` : ""}
    </div>`;
  };
  return `<div class="sug" role="group" aria-label="${tx("Öneri")}">
    <div class="sug-h"><span>${tx("Öneri")}</span><span class="num">${tx("{0} kcal", [kcal])}</span></div>
    ${m.items.map(row).join("")}
    ${added.length ? `<div class="row" style="margin-top:10px">
      <button data-sug-add="${m.slot}" aria-label="${esc(label)}, ${tx("Ekle")}">${tx("Ekle")}</button>
      <button class="ghost" data-sug-other="${m.slot}" aria-label="${esc(label)}, ${tx("Başka")}">${tx("Başka")}</button>
    </div>` : ""}
  </div>`;
}

/* Önerilen tabağın tamamını tek dokunuşla günlüğe ekler; toast'tan geri alınır. */
let sugBusy = false;
const openSuggestions = new Set();
async function addSuggested(entry, slot){
  if (sugBusy || !onToday()) return null;
  sugBusy = true;
  try {
    const program = currentProgram();
    if (!program) return null;
    const m = suggestedMeal(entry, buildMeals(program, planDay() + mealVariant), slot);
    const items = m ? m.items.filter(i => i.key && i.g && foodOf(i.key)) : [];
    if (!items.length || !(await guardKcal(entry))) return null;
    const day = vKey(), snap = logSnap(entry);
    const added = items.map(i => addFoodDirect(entry, i.key, Math.round(i.g), slot)).filter(Boolean);
    if (!added.length) return null;
    await saveState(state); render();
    toastUndo(tx("{0} eklendi · {1} kcal", [m.name, logTotals({ log: added }).kcal]), day, added.map(it => it.id), snap);
    return added;
  } finally { sugBusy = false; }
}

/* ---- dünün aynısı ----
   Kalemler kimlikleriyle birlikte kopyalanmaz; her kopya yeni kimlik alır
   ki düzenleme ve silme iki günü birden etkilemesin. */
/* Gün değişince açık kalan besin ekleme paneli, arama ve düzenleme
   yanlış güne yazılıyormuş gibi görünüyordu; gün değiştiren yollar sıfırlar. */
function resetMealUI(){
  openSuggestions.clear();
  addOpen = null; logPick = null; logQuery = ""; editLog = null;
  mealAddOpen = false; saveMealOpen = null; myFoodsOpen = false; myFoodEdit = null;
}

/* ---- kayıtlı öğünler ----
   Sık yenen bir öğün (birden çok kalem) adıyla saklanır ve tek dokunuşla
   herhangi bir öğüne eklenir. Kalemlerin kaydedildiği andaki değerleri saklanır:
   kendi yiyeceğin sonradan silinse de kayıtlı öğün bozulmaz. */
let saveMealOpen = null;
const savedMeals = () => state.savedMeals || [];
const itemsKcal = items => Math.round(items.reduce((a,it) => a + foodEnergyPer100(it)*it.g/100, 0));
/* Bir öğünün günlükteki kalemleri; öğünü belirtilmemiş eski kayıtlar son öğüne düşer. */
function itemsOfSlot(log, slot){
  const list = slotList(), known = new Set(list.map(([k]) => k));
  const fallback = list.length ? list[list.length-1][0] : "aksam";
  return (log || []).filter(x => { const s = x.slot || fallback; return (known.has(s) ? s : "__other") === slot; });
}
function saveMealForm(items){
  const name = items.slice(0, 2).map(it => it.n.replace(/\s*\(.*?\)/g, "")).join(", ") + (items.length > 2 ? "…" : "");
  return `<div class="pick" style="margin-top:12px">
    <div class="field"><label for="sm-name">${tx("Kayıtlı öğünün adı")}</label>
      <input id="sm-name" type="text" maxlength="40" value="${esc(name)}" autocomplete="off"></div>
    <div class="row"><button id="sm-save">${tx("Kaydet")}</button>
      <button class="ghost" id="sm-cancel" style="flex:0 0 100px">${tx("Vazgeç")}</button></div>
  </div>`;
}
function savedChips(){
  const list = savedMeals();
  if (!list.length) return "";
  return `<div class="metric-note" style="margin:0 0 8px">${tx("Kayıtlı öğünlerin")}</div>
    <div class="chips" style="margin:0 0 12px">${list.map(s =>
      `<button class="chip" data-saved-add="${s.id}">${esc(s.name)} · ${tx("{0} kcal", [(itemsKcal(s.items))])}</button>`).join("")}</div>`;
}
function savedManager(){
  const list = savedMeals();
  if (!list.length) return "";
  return fold("saved", tx("Kayıtlı öğünler"), list.length, list.map(s => `<div class="rt">${iconBox(s.items[0] && s.items[0].i || "grain")}
      <div class="m"><h3>${esc(s.name)}</h3><p>${tx("{0} kalem · {1} kcal", [(s.items.length), (itemsKcal(s.items))])}</p></div>
      <button class="del" data-saved-del="${s.id}" aria-label="${esc(s.name)}, ${tx("Kayıtlı öğünü sil")}">×</button>
    </div>`).join(""));
}

function ydayLog(){
  const p = state.days[shiftDays(vKey(), -1)];
  return (p && p.log) ? p.log : [];
}
function copyItems(entry, items, slot){
  entry.log = entry.log || [];
  const ids = [];
  for (const it of items){
    const id = Date.now() + Math.random();
    ids.push(id);
    const copy = { ...it, id, alk:it.alk || 0 };
    entry.log.push(slot ? { ...copy, slot } : copy);
  }
  return ids;
}

/* Öğünün alt sayfasında boş öğünün önerisi: tek satır, tek dokunuşla eklenir; içindekiler isteğe bağlı. */
function sheetSug(m, k, label){
  const added = m.items.filter(i => i.key && i.g && foodOf(i.key));
  const kcal = added.reduce((a, i) => a + foodKcal(foodOf(i.key), i.g), 0);
  const names = m.items.map(i => { const f = i.key ? foodOf(i.key) : null; return esc(f ? f.n : i.text); }).join(" · ");
  return `<div class="mt-sheet-sug"><div class="mt-sug"><div class="mt-sug-h"><span>${tx("Öneri")}</span>${added.length ? `<span class="num">${tx("{0} kcal", [kcal])}</span>` : ""}</div>
    <div class="mt-sug-t">${names}</div></div>
    ${added.length ? `<button class="mt-sug-go" data-mt-sug="${k}" aria-label="${esc(label)}, ${tx("Öneriyi ekle")}">${tx("Ekle · {0} kcal", [kcal])}</button>` : ""}
    <button class="link mt-sug-other" data-mt-other="${k}">${tx("Başka öneri")}</button></div>`;
}

/* Her öğün kendi kartı: o öğünün kayıtları ve besin eklemesi bir arada. */
/* Alt sayfa uygulama açıldığında açık gelmesin: önceki oturumdan kalan açık öğünler bir kez kapatılır. */
let _mealSheetsReset = false;
function mealCards(entry, sug){
  if (!_mealSheetsReset){
    _mealSheetsReset = true;
    const f = state.ui && state.ui.fold;
    if (f) for (const k of Object.keys(f)) if (k.startsWith("meal_")) f[k] = false;
  }
  const log = entry.log || [];
  const list = slotList();
  const known = new Set(list.map(([k]) => k));
  const fallback = list.length ? list[list.length-1][0] : "aksam";
  const slotOf = x => { const sId = x.slot || fallback; return known.has(sId) ? sId : "__other"; };

  /* Gün akışı: sıradaki öğün = bugün, son dolu öğünden sonraki ilk boş öğün (hiç dolu yoksa ilk boş). */
  let nowSlot = null;
  if (onToday()){
    const filled = list.map(([k]) => log.some(x => slotOf(x) === k));
    const last = filled.lastIndexOf(true);
    const i = filled.findIndex((f, ix) => !f && ix > last);
    nowSlot = i >= 0 ? list[i][0] : null;
  }
  const foodNames = it => it.map(x => esc(x.n.replace(/\s*\(.*?\)/g, ""))).slice(0, 3).join(", ") + (it.length > 3 ? "…" : "");
  const nodeSvg = st => `<span class="mt-n" aria-hidden="true"><svg viewBox="-14 -14 28 28">${st === "done" ? '<circle class="h" r="13"/><path class="a" transform="scale(1.7)" d="M0-6.5 1.6-1.6 6.5 0 1.6 1.6 0 6.5-1.6 1.6-6.5 0-1.6-1.6Z"/>' : st === "now" ? '<circle class="d" r="11"/><circle class="r" r="4.5"/>' : '<circle class="r" r="5"/>'}</svg></span>`;

  const cards = list.map(([k,l]) => {
    const items = log.filter(x => slotOf(x) === k);
    const yIt = items.length ? [] : ydayLog().filter(x => slotOf(x) === k);
    const sm = !items.length && sug ? sug(k) : null;
    const expanded = !!sm && openSuggestions.has(k);
    const isNow = nowSlot === k, st = items.length ? "done" : isNow ? "now" : "empty";
    return `<div class="mt-i mt-${st}">${nodeSvg(st)}` + fold("meal_" + k, esc(l), items.length ? tx("{0} kcal", [itemsKcal(items)]) : `<span class="meal-empty">${tx("boş")}</span>`, `
      ${sm && !expanded && addOpen !== k ? sheetSug(sm, k, l) : ""}
      ${addOpen !== k ? `<div class="row meal-actions">
        <button${sm && !expanded ? ' class="ghost"' : ""} data-addfood="${k}">${tx("Besin ekle")}</button>
        ${sm ? `<button class="ghost" data-sug-toggle="${k}" aria-expanded="${expanded}" aria-controls="meal-sug-${k}" aria-label="${esc(l)}, ${tx("Öneriler")}">${tx("İçindekiler")}</button>` : ""}
      </div>` : ""}
      ${items.length ? items.map(logLine).join("")
        : expanded || addOpen === k ? ""
        : `<div class="empty">${tx("Bu öğüne henüz bir şey eklemedin.")}</div>`}
      ${sm ? `<div id="meal-sug-${k}"${expanded ? "" : " hidden"}>${expanded ? suggestionHTML(sm, l) : ""}</div>` : ""}
      ${saveMealOpen === k && items.length ? saveMealForm(items)
        : items.length >= 2 && addOpen !== k ? `<button class="link" data-savemeal="${k}" style="margin-top:10px">${tx("Bu öğünü kaydet")}</button>` : ""}
      ${addOpen === k ? addPanel()
        : yIt.length ? `<button class="ghost rep" data-copymeal="${k}" style="margin-top:8px">
          ${tx("↺ {0} aynı ({1} kalem · {2} kcal)", [onToday() ? tx("Dünküyle") : tx("Bir önceki günle"), yIt.length, itemsKcal(yIt)])}</button>` : ""}
      <button type="button" class="mt-x" aria-label="Kapat">×</button>
    `, addOpen === k || saveMealOpen === k || expanded, items.length ? foodNames(items) : isNow ? tx("Sıradaki öğün") : "")
      + `<button class="mt-plus" data-mt-add="${k}" aria-label="${esc(l)}, ${tx("Besin ekle")}">+</button>`
      + `</div>`;
  });

  const other = log.filter(x => slotOf(x) === "__other");
  if (other.length) cards.push(`<div class="mt-i mt-done">${nodeSvg("done")}` + fold("meal___other", tx("Diğer"), tx("{0} kcal", [itemsKcal(other)]),
    other.map(logLine).join("") + `<button type="button" class="mt-x" aria-label="Kapat">×</button>`, false, foodNames(other)) + `</div>`);

  return `<div class="mt">${cards.join("")}</div>`;
}

/* ---- kendi yiyeceklerim ----
   Günlük kalemleri eklendikleri andaki değerleri (ad, makrolar, lif, mikro besinler)
   kendi içinde taşır; k yalnızca "sık yediklerin" ve porsiyon ölçüsü içindir. Bu yüzden
   bir yiyeceği düzenlemek ya da silmek geçmiş günleri değiştirmez ve şema sürümü artmaz.
   Silinen yiyeceğin geçmiş kalemlerinde ad ve değerler durur, yalnızca porsiyon
   ölçüsü ("2 dilim") yerine gram yazılır. */
let myFoodsOpen = false, myFoodEdit = null;
const myFoodList = () => Object.entries(state.customFoods || {}).filter(([, f]) => f && typeof f.n === "string")
  .sort((a, b) => a[1].n.localeCompare(b[1].n, locale()));

function myFoodPre(key){
  const f = (state.customFoods || {})[key];
  return { edit: key, bc: f.bc, n: f.n, p: f.p, c: f.c, f: f.f, alk: f.alk, lif: f.lif,
    kcal100: f.kcal100, cancel: true, title: f.bc ? tx("Barkod {0}", [esc(f.bc)]) : null };
}

function myFoodsHTML(){
  return myFoodList().map(([k, f]) => {
    const open = myFoodEdit === k;
    return `<div class="item mf-row">${iconBox(f.i || "grain")}
      <button class="item-main tap" data-mf-edit="${esc(k)}" aria-expanded="${open}" aria-label="${esc(f.n)}, ${tx("Düzenle")}">
        <h3>${esc(f.n)}${f.bc ? `<span class="bc-mark" role="img" aria-label="${tx("Barkodlu ürün")}">${icon("barcode")}</span>` : ""}</h3>
<p>${f.br ? esc(f.br) + " · " : ""}${tx("100 g: {0} kcal", [(Math.round(foodEnergyPer100(f)))])}</p></button>
      <button class="del" data-mf-del="${esc(k)}" aria-label="${esc(f.n)}, ${tx("Sil")}">×</button>
    </div>${open ? `<div id="mf-edit">${customFoodForm(myFoodPre(k))}</div>` : ""}`;
  }).join("");
}

function myFoodsBlock(){
  if (!myFoodList().length) return "";
  return `<button class="ghost" id="mf-toggle" aria-expanded="${myFoodsOpen}" style="margin-top:10px">${tx("Kendi yiyeceklerim")}</button>
    ${myFoodsOpen ? `<div id="mf-box">${myFoodsHTML()}</div>` : ""}`;
}

/* Başka bir form (elle tanımlama, barkod önizleme) açılırken kimlikler çakışmasın. */
function closeMyFoodEdit(){
  const box = document.getElementById("mf-edit");
  if (box) box.remove();
  myFoodEdit = null;
  document.querySelectorAll("[data-mf-edit]").forEach(b => b.setAttribute("aria-expanded", "false"));
}

function deleteCustomFood(key){
  const cf = state.customFoods;
  if (!cf || !cf[key]) return false;
  delete cf[key];
  if (!Object.keys(cf).length){ delete state.customFoods; myFoodsOpen = false; }
  const mp = state.mealPrefs;
  if (mp){
    if (Array.isArray(mp.exclude)) mp.exclude = mp.exclude.filter(k => k !== key);
    for (const s of Object.keys(mp.fixed || {})) mp.fixed[s] = (mp.fixed[s] || []).filter(x => x.k !== key);
  }
  if (state.shopping && state.shopping.checked) delete state.shopping.checked[key];
  if (logPick === key) logPick = null;
  if (myFoodEdit === key) myFoodEdit = null;
  return true;
}

function foodSearchPlaceholder(slot){
  const category = userMeals().find(meal => meal.id === slot)?.cat ?? LEGACY_MEALS[slot]?.cat;
  switch (category){
    case "kahvalti": return tx("Ara: haşlanmış yumurta, beyaz peynir, yeşil zeytin…");
    case "ogle": return tx("Ara: mercimek çorbası, tavuk göğsü, pirinç pilavı…");
    case "aksam": return tx("Ara: somon, bulgur pilavı, çoban salata…");
    case "ara": return tx("Ara: elma, yoğurt, badem…");
    default: return tx("Ara: muz, yulaf, domates…");
  }
}

/* Arama paneli açık olduğu öğünün kartının içinde durur; öğün zaten belli
   olduğu için ayrıca "hangi öğün" sormaya gerek kalmıyor. */
function addPanel(){
  /* Barkod düğmesi yalnızca iPhone uygulamasında; web'de panel eskisiyle aynı kalır. */
  const bc = barcodeAvailable();
  return `<div class="pick" style="margin-top:12px">
    ${quickChips()}
    ${savedChips()}
    <input id="food-q" type="text" aria-label="${tx("Besin ara")}" placeholder="${esc(foodSearchPlaceholder(addOpen))}" value="${esc(logQuery)}" autocomplete="off">
    <div class="res" id="food-results">${resultsHTML()}</div>
    ${logPick ? pickCard() : ""}
    <div class="row" style="margin-top:12px">
      ${bc ? `<button class="ghost" id="bc-scan">${tx("Barkod okut")}</button>` : ""}
      <button class="ghost" id="custom-toggle">${tx("Kendim tanımlayayım")}</button>
      ${bc ? "" : `<button class="ghost" id="add-close" style="flex:0 0 92px">${tx("Kapat")}</button>`}
    </div>
    ${myFoodsBlock()}
    ${bc ? `<button class="ghost" id="add-close" style="margin-top:10px">${tx("Kapat")}</button>` : ""}
    ${bc ? `<div id="bc-box" aria-live="polite"></div>` : ""}
    <div id="custom-form"></div>
  </div>`;
}

/* "Kendi besinin" formu; barkod akışı da kullanır (barcode.js). pre (hepsi isteğe bağlı):
   n, p, c, f, alk, lif, kcal100 ile alanlar önceden dolar; notes [[html, uyarı mı]]; title ve saveLabel
   html'dir; bc barkod numarası, br marka, serving porsiyon gramı, src:"off";
   requireAll: üç makro da dolu olmalı (boş "bilinmiyor" demek, 0 yazılırsa 0'dır). */
const FOOD_MACROS = ["p", "c", "f"];
const FOOD_VALUES = [...FOOD_MACROS, "lif", "alk"];
const FOOD_FIELDS = { p:"cf-p", c:"cf-c", f:"cf-f", lif:"cf-l", alk:"cf-alk" };

function customFoodValueError(food){
  const outside = FOOD_VALUES.find(k => !inRange(food[k], 0, 100));
  if (outside) return { fields:[outside], message:"100 gram için 0 ile 100 arasında bir sayı gir." };
  const combined = food.alk ? [...FOOD_MACROS, "alk"] : FOOD_MACROS;
  if (combined.reduce((total, k) => total + food[k], 0) > 105)
    return { fields:combined, message:"Protein, karbonhidrat, yağ ve varsa alkolün toplamı 105 gramı geçmesin." };
  if (food.lif > food.c + 1)
    return { fields:["lif", "c"], message:"Lif, karbonhidrattan en fazla 1 gram fazla olabilir." };
  return null;
}

function customFoodForm(pre){
  pre = pre || {};
  const val = v => v == null ? "" : esc(String(v));
  return `<div class="pick" id="cf-card">
    <h3>${pre.title || tx("Kendi besinin")}</h3>
    ${(pre.notes || []).map(([html, warn]) => `<div class="metric-note${warn ? " cf-warn" : ""}" style="margin-bottom:8px">${html}</div>`).join("")}
    <div class="field"><label for="cf-n">${tx("Ad")}</label><input id="cf-n" type="text" placeholder="${tx("Annemin mercimek köftesi")}" value="${val(pre.n)}"${pre.bc || pre.edit ? ' maxlength="80"' : ""}></div>
    <div class="row">
      <div class="field"><label for="cf-p">${tx("Protein")}</label><input id="cf-p" type="number" inputmode="decimal" placeholder="g/100g" value="${val(pre.p)}"></div>
      <div class="field"><label for="cf-c">${tx("Karb.")}</label><input id="cf-c" type="number" inputmode="decimal" placeholder="g/100g" value="${val(pre.c)}"></div>
      <div class="field"><label for="cf-f">${tx("Yağ")}</label><input id="cf-f" type="number" inputmode="decimal" placeholder="g/100g" value="${val(pre.f)}"></div>
    </div>
    <div class="row">
      <div class="field"><label for="cf-l">${tx("Lif")}</label><input id="cf-l" type="number" inputmode="decimal" placeholder="g/100g" value="${val(pre.lif)}"></div>
      ${pre.alk != null && pre.alk !== 0 ? `<div class="field"><label for="cf-alk">${tx("Alkol")}</label><input id="cf-alk" type="number" inputmode="decimal" placeholder="g/100g" value="${val(pre.alk)}"></div>` : ""}
    </div>
    <div class="field"><label for="cf-kcal-label">${tx("Etiketteki kalori (100 g)")}</label>
      <input id="cf-kcal-label" type="number" inputmode="numeric" placeholder="${tx("İsteğe bağlı")}" value="${val(pre.kcal100)}"></div>
    <div class="row">
      <div class="metric-note" id="cf-kcal" style="align-self:center"></div>
    </div>
    <div class="metric-note cf-warn" id="cf-err" role="alert"></div>
    ${pre.cancel ? `<div class="row"><button id="cf-save">${pre.saveLabel || tx("Kaydet")}</button>
      <button class="ghost" id="cf-cancel" style="flex:0 0 100px">${tx("Vazgeç")}</button></div>`
      : `<button id="cf-save">${pre.saveLabel || tx("Kaydet")}</button>`}
    <div class="metric-note" style="margin-top:10px">${tx("Değerler 100 g başına.")}</div>
  </div>`;
}

function wireCustomForm(box, pre){
  pre = pre || {};
  const $ = id => box.querySelector("#" + id);
  const field = k => $(FOOD_FIELDS[k]);
  const read = k => {
    const input = field(k);
    if (!input) return 0;
    if (input.validity.badInput) return NaN;
    return input.value === "" ? null : input.valueAsNumber;
  };
  const readLabelKcal = () => {
    const input = $("cf-kcal-label");
    if (!input || input.validity.badInput || input.value === "") return null;
    const n = input.valueAsNumber;
    return Number.isFinite(n) && n >= 0 && n <= 950 ? n : NaN;
  };
  const showKcal = () => {
    const labelK = readLabelKcal();
    if (Number.isNaN(labelK)) { $("cf-kcal").textContent = ""; return; }
    if (labelK !== null) { $("cf-kcal").textContent = tx("{0} kcal / 100 g", [Math.round(labelK)]); return; }
    const values = Object.fromEntries([...FOOD_MACROS, "alk"].map(k => {
      const n = read(k);
      return [k, inRange(n, 0, 100) ? n : 0];
    }));
    $("cf-kcal").textContent = tx("≈ {0} kcal / 100 g", [Math.round(kcalFromMacros(values))]);
  };
  const inputs = [$("cf-n"), $("cf-kcal-label"), ...FOOD_VALUES.map(field).filter(Boolean)];
  const clearError = () => {
    $("cf-err").textContent = "";
    inputs.forEach(el => el.removeAttribute("aria-invalid"));
  };
  inputs.forEach(el => {
    el.setAttribute("aria-describedby", "cf-err");
    el.oninput = () => { clearError(); showKcal(); };
  });
  showKcal();
  /* Çağıranlar mesajı tx() ile çevirerek verir; fail yalnızca gösterir. */
  const fail = (message, fields) => {
    $("cf-err").textContent = message;
    fields.forEach(el => el.setAttribute("aria-invalid", "true"));
    fields[0]?.focus();
  };
  const cancel = $("cf-cancel");
  if (cancel) cancel.onclick = () => { myFoodEdit = null; render(); };
  $("cf-save").onclick = async () => {
    clearError();
    const n = $("cf-n").value.trim();
    if (!n) return fail(tx("Bir ad yaz."), [$("cf-n")]);
    const values = Object.fromEntries(FOOD_VALUES.map(k => [k, read(k)]));
    const missing = FOOD_MACROS.filter(k => values[k] === null);
    if (missing.length) return fail(tx("Protein, karbonhidrat ve yağı 100 gram için gir."), missing.map(field));
    values.lif ??= 0;
    values.alk ??= 0;
    const problem = customFoodValueError(values);
    if (problem) return fail(tx(problem.message), problem.fields.map(field).filter(Boolean));
    const labelK = readLabelKcal();
    if (Number.isNaN(labelK))
      return fail(tx("Etiket kalorisi 0 ile 950 arasında bir sayı olmalı."), [$("cf-kcal-label")]);
    const kcalPatch = labelK === null ? {} : { kcal100: Math.round(labelK) };
    const { p, c, f, lif, alk } = values;
    /* Düzenleme: yalnızca ad ve değerler değişir; barkod, marka, porsiyon, kaynak ve anahtar kalır. */
    if (pre.edit){
      const rec = (state.customFoods || {})[pre.edit];
      if (!rec) return fail(tx("Bu besin artık listede yok."), []);
      Object.assign(rec, { n: n.slice(0, 80), p, c, f, lif, ...kcalPatch });
      /* Etiket kalorisi alanı boşaltıldıysa kayıttaki eski değer kalmasın. */
      if (labelK === null) delete rec.kcal100;
      if (field("alk")) rec.alk = alk;
      myFoodEdit = null;
      await saveState(state); render();
      toast(tx("{0} kaydedildi.", [`“${rec.n}”`]));
      return;
    }
    state.customFoods = state.customFoods || {};
    let key;
    if (pre.bc){
      /* Etiket kalorisi alanı boşaltıldıysa saveBarcodeFood eski kcal100'u silmeli: açıkça null gönder.
         (Alan doluysa yuvarlanmış değer iletilir; edit yolu zaten labelK === null ik delete ediyor.) */
      key = saveBarcodeFood(pre.bc, { n, p, c, f, alk, lif, br: pre.br, serving: pre.serving, src: pre.src, kcal100: labelK === null ? null : Math.round(labelK) });
    } else {
      key = "cf_" + Date.now();
      while (Object.hasOwn(state.customFoods, key)) key += "_";
      state.customFoods[key] = { n, p, c, f, alk:0, lif, i: "grain", ...kcalPatch };
    }
    logPick = key; logQuery = n;
    await saveState(state); render();
    if (pre.bc){
      const el = document.getElementById("pick-amt");
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };
}

function mealManager(){
  const list = userMeals();
  const shares = mealShares(list);
  return fold("mymeals", tx("Öğünlerim"), list.length, `
    ${list.map((m,i) => `<div class="rt">${iconBox(m.cat === "kahvalti" ? "egg" : m.cat === "ara" ? "fruit" : "grain")}
      <div class="m"><h3>${esc(mealName(m))}</h3><p>${tx("günlük hedefin %{0} kadarı · {1}:00 civarı", [(Math.round(shares[i]*100)), (m.h)])}</p></div>
      ${list.length > 1 ? `<button class="del" data-meal-del="${m.id}" aria-label="${tx("Öğünü kaldır")}">×</button>` : ""}
    </div>`).join("")}
    ${mealAddOpen ? `<div class="pick">
      <div class="field"><label for="ml-name">${tx("Öğün adı")}</label>
        <input id="ml-name" type="text" placeholder="${tx("Örn. Öğle yemeği")}" autocomplete="off"></div>
      <label>${tx("Ne zaman")}</label>
      <div class="chips">${MEAL_TIMES.map(x =>
        `<button class="chip${mealAddTime===x.key?" sel":""}" data-meal-time="${x.key}">${x.label}</button>`).join("")}</div>
      <div class="row" style="margin-top:14px">
        <button id="ml-save">${tx("Ekle")}</button>
        <button class="ghost" id="ml-cancel" style="flex:0 0 100px">${tx("Vazgeç")}</button>
      </div>    </div>` : `<button class="ghost" id="ml-add" style="margin-top:12px">${tx("Öğün ekle")}</button>`}`);
}

function logBySlot(log){
  const list = slotList();
  const known = new Set(list.map(([k]) => k));
  /* Öğünü belirtilmemiş eski kayıtlar son öğüne düşer. */
  const fallback = list.length ? list[list.length-1][0] : "aksam";
  const slotOf = x => { const sId = x.slot || fallback; return known.has(sId) ? sId : "__other"; };
  const groups = list.map(([k,l]) => [k, l, log.filter(x => slotOf(x) === k)]);
  const other = log.filter(x => slotOf(x) === "__other");
  if (other.length) groups.push(["__other", tx("Diğer"), other]);
  return groups.filter(([,,items]) => items.length).map(([,l,items]) => {
const kc = items.reduce((a,it) => a + foodEnergyPer100(it)*it.g/100, 0);
    return `<div class="slot-head"><span>${l}</span><span class="num">${tx("{0} kcal", [(Math.round(kc))])}</span></div>
      ${items.map(logLine).join("")}`;
  }).join("");
}

function logLine(it){
  const open = editLog === String(it.id);
  return `<div class="log-line${open ? " editing" : ""}">${iconBox(it.i || "grain")}
    <button class="m log-tap" data-log-edit="${it.id}" aria-expanded="${open}" aria-label="${esc(it.n)}, ${tx("porsiyonu düzenle")}">
      <span class="lt-h">${esc(it.n)}</span><span class="lt-p">${amountText(it)} · P${Math.round(it.p*it.g/100)} K${Math.round(it.c*it.g/100)} Y${Math.round(it.f*it.g/100)}</span></button>
<span class="k num">${tx("{0} kcal", [(Math.round(foodEnergyPer100(it)*it.g/100))])}</span>
    <button class="del" data-log-del="${it.id}" aria-label="${tx("Sil")}">×</button></div>
    ${open ? logEditor(it) : ""}`;
}

/* Günlükteki bir kalemin porsiyonunu ve öğününü değiştirme paneli */
function portionChips(f){
  const P = porsOf(f);
  if (f && f.unit) return [1,2,3].map(c => [c * f.unit, `${c} ${f.unitName}`]);
  if (P.length){
    const a = P[0];
    const seen = new Set();
    return (a.s || porSteps(a.g)).map(c => [Math.round(c*a.g), `${nfmt(c)} ${a.n}`])
      .concat(P.slice(1).map(x => [x.g, `1 ${x.n}`]))
      .concat([[100, "100 g"]])
      .filter(([,l]) => seen.has(l) ? false : (seen.add(l), true));
  }
  return [50,100,150,200].map(c => [c, `${c} g`]);
}
function logEditor(it){
  const f = it.k ? foodOf(it.k) : null;
  const unit = f && f.unit;
  const val = unit ? +(it.g / f.unit).toFixed(2) : it.g;
  return `<div class="pick log-edit">
    <div class="lbl-row"><label for="le-amt">${tx("Miktar ({0})", [(unit ? esc(f.unitName) : "g")])}</label>
<span class="lbl-v num" id="le-kcal">${tx("{0} kcal", [(Math.round(foodEnergyPer100(it)*it.g/100))])}</span></div>
    <div class="le-row">
      <button class="lf-sb" data-le-step="-1" aria-label="${tx("Azalt")}">−</button>
      <input id="le-amt" type="number" inputmode="decimal" value="${val}" data-unit="${unit ? f.unit : 1}">
      <button class="lf-sb" data-le-step="1" aria-label="${tx("Artır")}">+</button>
    </div>
    <div class="chips">${portionChips(f).map(([g,l]) => `<button class="chip${Math.abs(g - it.g) < 1 ? " sel" : ""}" data-le-g="${g}">${esc(l)}</button>`).join("")}</div>
    <label for="le-slot" style="margin-top:12px">${tx("Öğün")}</label>
    <select id="le-slot">${slotList().map(([k,l]) => `<option value="${k}"${(it.slot || "") === k ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>
    <div class="row" style="margin-top:14px">
      <button id="le-save">${tx("Kaydet")}</button>
      <button class="ghost" id="le-cancel" style="flex:0 0 100px">${tx("Vazgeç")}</button>
    </div>
  </div>`;
}

function favBlock(entry){
  /* Sık yediklerin artık yalnızca öğün sayfasında; ana sayfada yalnızca dünü kopyalama bağlantısı kalır. */
  const y = shiftDays(vKey(), -1);
  const yLog = (state.days[y] && state.days[y].log) || [];
  if (!yLog.length) return "";
  return `<section class="favs"><button class="link" id="copy-y">${tx("↺ {0} tamamını kopyala ({1} kalem)", [(onToday() ? tx("Dünün") : tx("Bir önceki günün")), (yLog.length)])}</button></section>`;
}

function amountText(it){
  const f = foodOf(it.k);
  if (f && f.unit) { const u = it.g / f.unit; return `${Number.isInteger(u)?u:u.toFixed(1)} ${f.unitName} (${it.g} g)`; }
  /* Gramaj bir porsiyonun tam katıysa "2 dilim (60 g)" diye göster. */
  for (const x of porsOf(f)){
    const u = it.g / x.g;
    const r = Math.round(u * 2) / 2;
    if (r >= 0.5 && Math.abs(u - r) < 0.06) return `${nfmt(r)} ${x.n} (${it.g} g)`;
  }
  return `${it.g} g`;
}

/* Kategori: besinde açıkça yazılıysa o, yoksa simgesinden türetilir. */
const ICON_CAT = { poultry:"et", meat:"et", fish:"balik", dairy:"sut", egg:"kahvaltilik",
  grain:"tahil", bread:"tahil", legume:"baklagil", veg:"sebze", potato:"sebze",
  fruit:"meyve", nuts:"kuruyemis", oil:"yag", avocado:"meyve" };

const foodCat = f => f.cat || ICON_CAT[f.i] || "tahil";

/* Satır, "+" ile tek dokunuşta ekleneceği miktarı ve kalorisini gösterir;
   satıra dokunmak miktar kartını açar. */
function foodRow(k, f, habits){
  const g = defaultGrams(k, habits);
  const amount = amountText({ k, g });
  return `<div class="item">${iconBox(f.i || "grain")}
    <button class="item-main tap" data-food="${k}"><h3>${esc(f.n)}</h3><p>${esc(amount)} · ${tx("{0} kcal", [foodKcal(f, g)])}</p></button>
    <button class="add" data-qadd="${k}" data-qg="${g}" aria-label="${esc(f.n)}, ${esc(shortAmount(k, g))}, ${tx("Ekle")}">+</button></div>`;
}

/* Kelime sırasından bağımsız arama: sorgudaki her kelime adın bir kelimesinde
   geçmeli. Tam kelime > kelime başı > kelime içi diye puanlanır, böylece
   "hindi" yazınca "Hindi salam" "Hindistan cevizi"nden önce gelir. */
function matchScore(text, q, fuzzy){
  const words = norm(text).split(/[^a-z0-9]+/).filter(Boolean);
  const toks = norm(q).split(/[^a-z0-9]+/).filter(Boolean);
  if (!toks.length) return 0;
  /* Türkçe ünsüz yumuşaması: ek alınca sondaki k→ğ, p→b, t→d, ç→c olur
     ("ekmek" → "ekmeği"). Normalleştirmede ğ→g olduğu için bunları da dene. */
  /* Yalnız verimli olan k→ğ ve p→b; t→d "süt"ü "suda" ile eşleştiriyordu. */
  const soft = t => {
    const m = { k:"g", p:"b" };
    const last = t[t.length-1];
    return t.length >= 3 && m[last] ? t.slice(0,-1) + m[last] : null;
  };
  let score = 0;
  for (const t of toks){
    let best = 0;
    const ts = soft(t);
    for (const w of words){
      if (w === t) { best = 3; break; }
      /* "ekmeği" = "ekmek"in kendisi; kısa ekli yumuşamış hal tam eşleşme sayılır */
      if (ts && w.startsWith(ts) && w.length - ts.length <= 2) { best = 3; break; }
      if (w.startsWith(t) || (ts && w.startsWith(ts))) best = Math.max(best, 2);
      else if (t.length >= 3 && w.includes(t)) best = Math.max(best, 1);
    }
    /* Yazım hatası: yalnızca hiçbir şey bulunamayınca denenir (fuzzy). */
    if (!best && fuzzy && /[a-z]/.test(t) && words.some(w => nearWord(t, w))) best = 0.5;
    if (!best) return 0;
    score += best;
  }
  return score;
}
/* İki sözcük arası uzaklık: eksik, fazla, yanlış ya da yer değiştirmiş harf 1 sayılır. */
function editDist(a, b){
  let p2 = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++){
    const c = [i];
    for (let j = 1; j <= b.length; j++){
      let v = Math.min(p[j] + 1, c[j-1] + 1, p[j-1] + (a[i-1] === b[j-1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) v = Math.min(v, p2[j-2] + 1);
      c[j] = v;
    }
    p2 = p; p = c;
  }
  return p[b.length];
}
/* Dört harften kısa sözcüklerde hata payı yok; 4–7 harfte 1, 8 ve üstünde 2.
   Yarım yazılmış sözcük de (başı tutuyorsa) yakın sayılır. */
function nearWord(t, w){
  if (t.length < 4) return false;
  const max = t.length >= 8 ? 2 : 1;
  if (Math.abs(w.length - t.length) <= max && editDist(t, w) <= max) return true;
  return w.length > t.length && editDist(t, w.slice(0, t.length)) <= max;
}
/* Ad eşleşmesi takma ad eşleşmesinden biraz öne geçer. */
function foodScore(f, q, fuzzy){
  const a = matchScore(f.n, q, fuzzy);
  if (a) return a + 0.5;
  return f.a ? matchScore(f.n + " " + f.a, q, fuzzy) : 0;
}
/* Bir besinin ne kadar "temel" olduğu: hazır öğün setlerinde ve tariflerde
   kaç kez geçtiği. Eşit puanlı aramada "Tavuk göğsü" "Tavuk şiş"in önüne geçsin. */
let POP_CACHE = null;
function foodPop(k){
  if (!POP_CACHE){
    POP_CACHE = {};
    for (const set of MEAL_SETS) for (const m of set.meals)
      for (const x of [m.p, m.c, m.f]) POP_CACHE[x] = (POP_CACHE[x]||0) + 1;
    for (const r of RECIPES) for (const [x] of r.ing) POP_CACHE[x] = (POP_CACHE[x]||0) + 1;
  }
  return POP_CACHE[k] || 0;
}

function searchFoods(q, limit){
  const use = foodUsage();
  /* Eşit puanda önce sık kullandığın besin, sonra kendi besinlerin (customFoods),
     sonra temel besin (spor ürünü ya da atıştırmalık değil), en sonda kısa ad:
     "yulaf" → önce Yulaf ezmesi, sonra barı. */
  const side = f => (f.cat === "spor" || f.cat === "ara") ? 1 : 0;
  const own = k => FOODS[k] ? 0 : 1;      /* 1: kullanıcının kendi besini */
  /* Kendi besin adını zaten bilirsin: yalnızca parça eşleşse bile tam kelime
     eşleşmesi kadar öne geçer, yoksa binlerce kaydın arasında kaybolur. */
  const OWN_BONUS = 2;
  const rank = fuzzy => allFoods()
    .map(([k,f]) => [k, f, foodScore(f, q, fuzzy)])
    .filter(x => x[2] > 0);
  /* Hiçbir şey bulunamadıysa küçük yazım hatalarına tolerans ("peynr", "tavk"). */
  let rows = rank(false);
  if (!rows.length) rows = rank(true);
  return rows
    .sort((a,b) => (b[2] + OWN_BONUS*own(b[0])) - (a[2] + OWN_BONUS*own(a[0]))
                 || (use[b[0]]||0) - (use[a[0]]||0)
                 || side(a[1]) - side(b[1]) || foodPop(b[0]) - foodPop(a[0])
                 || a[1].n.length - b[1].n.length)
    .slice(0, limit)
    .map(([k,f]) => [k,f]);
}

function resultsHTML(){
  const q = norm(logQuery.trim());
  if (q.length >= 2){
    const hits = searchFoods(logQuery, 12);
    const habits = foodHabits();
    if (!hits.length) return `<div class="empty" style="padding-top:12px">${tx("Bulunamadı. Aşağıdan kendin tanımlayabilirsin.")}</div>`;
    return hits.map(([k,f]) => foodRow(k, f, habits)).join("");
  }
  return "";
}

/* Porsiyon çokluğu, bir porsiyonun ağırlığına göre seçilir:
   "1 dilim ekmek" ile "10 adet zeytin" aynı listeden gelmemeli. */
/* Porsiyon tek nesne ya da liste olabilir; ilki birincil ölçüdür. */
const porsOf = f => !f || !f.por ? [] : Array.isArray(f.por) ? f.por : [f.por];
function porSteps(g){
  if (g >= 250) return [0.5, 1, 1.5];   /* nar, greyfurt, kase çorba */
  if (g >= 10)  return [1, 2, 3];       /* dilim, adet, bardak, kaşık */
  return [2, 5, 10];                    /* zeytin, sarımsak dişi gibi küçükler */
}
/* Ondalık ayırıcı dile göre: Türkçede virgül, İngilizcede nokta. */
const nfmt = n => Number.isInteger(n) || LANG !== "tr" ? String(n) : String(n).replace(".", ",");

function pickCard(){
  const f = foodOf(logPick);
  if (!f) return "";
  /* Miktar, satırdaki "+" ile eklenecek olanla başlar: son yediğin ya da 1 porsiyon. */
  const g0 = defaultGrams(logPick);
  const def = f.unit ? +(g0 / f.unit).toFixed(2) : g0;
  /* Birimli besinlerde giriş birim cinsinden; diğerlerinde gram,
     porsiyon rozetleri gram alanını doldurur. */
  const P = porsOf(f);
  let chips;
  if (f.unit) chips = [1,2,3].map(c => [c, `${c} ${f.unitName}`]);
  else if (P.length) {
    const a = P[0];
    chips = (a.s || porSteps(a.g)).map(c => [Math.round(c*a.g), `${nfmt(c)} ${a.n}`])
      .concat(P.slice(1).map(x => [x.g, `1 ${x.n}`]))
      .concat([[100, "100 g"]]);
    /* Aynı etiketi iki kez gösterme; aynı gramaj farklı adla gelebilir
       ("10 adet" ile "1 dürüm" ikisi de 200 g ama kullanıcı için farklı). */
    const seen = new Set();
    chips = chips.filter(([,l]) => seen.has(l) ? false : (seen.add(l), true));
  }
  else chips = [50,100,150,200].map(c => [c, `${c} g`]);
  return `<div class="pick" style="background:var(--surface);margin-top:14px">
    <h3>${esc(f.n)}</h3>
    <div class="lbl-row"><label for="pick-amt">${tx("Miktar ({0})", [(f.unit ? esc(f.unitName) : "g")])}</label>
      <span class="lbl-v num" id="pick-kcal">${tx("{0} kcal", [foodKcal(f, g0)])}</span></div>
    <div class="le-row">
      <button class="lf-sb" data-pick-step="-1" aria-label="${tx("Azalt")}">−</button>
      <input id="pick-amt" type="number" inputmode="decimal" value="${def}" data-unit="${f.unit || 1}">
      <button class="lf-sb" data-pick-step="1" aria-label="${tx("Artır")}">+</button>
    </div>
    <div class="chips">${chips.map(([v,l]) => `<button class="chip${Math.abs(v - def) < 0.01 ? " sel" : ""}" data-amt="${v}">${esc(l)}</button>`).join("")}</div>
    ${f.unit ? `<div class="metric-note" style="margin-top:9px">1 ${esc(f.unitName)} ≈ ${f.unit} g</div>`
      : P.length ? `<div class="metric-note" style="margin-top:9px">${P.map(x => `1 ${esc(x.n)} ≈ ${x.g} g`).join(" · ")}</div>` : ""}
    <div class="row" style="margin-top:14px">
      <button id="pick-add">${tx("Ekle")}</button>
      <button class="ghost" id="pick-cancel" style="flex:0 0 100px">${tx("Vazgeç")}</button>
    </div>
  </div>`;
}

/* Öneri tercihleri sayfada durmaz; "Ayarla" bir pencerede açar. Değişiklik hemen
   kaydedilir ve arkadaki sayfa (öneriler, tarifler) yeniden çizilir. */
function prefsBody(){
  const prefs = mealPrefs();
  return `<label for="cuisine-sel">${tx("Mutfak")}</label>
    <select id="cuisine-sel" style="margin-bottom:14px">${Object.entries(CUISINES)
      .map(([k,l]) => `<option value="${k}"${currentCuisine()===k?" selected":""}>${l}</option>`).join("")}</select>
    <label for="diet-sel">${tx("Beslenme türü")}</label>
    <select id="diet-sel" style="margin-bottom:14px">${dietOptions(currentDiet())
      .map(([k,l]) => `<option value="${k}"${currentDiet()===k?" selected":""}>${l}</option>`).join("")}</select>
    <div class="chips">
      <button class="chip${prefs.useMine?" sel":""}" id="use-mine" aria-pressed="${!!prefs.useMine}">
        <svg class="ico" style="width:14px;height:14px;flex:0 0 14px;vertical-align:-2px" aria-hidden="true"><use href="#i-repeat"/></svg>
        ${tx("Sık yediğim besinlerle kur")}</button>
    </div>
    ${currentDiet() !== "hepsi" && INTL_DIETS.includes(currentDiet()) ? `<div class="metric-note" style="margin-top:10px">${tx("Etin kesim şekli bilinemez; paketin etiketine bak.")}</div>` : ""}
    ${prefs.exclude.length ? `<div style="margin-top:14px">
      <div class="metric-note" style="margin-bottom:8px">${tx("Önerilerden çıkardıkların:")}</div>
      <div class="chips">${prefs.exclude.map(k => `<button class="chip" data-munex="${k}">
        ${esc((foodOf(k)||{n:k}).n)} <span style="opacity:.6">${tx("geri al")}</span></button>`).join("")}</div>
    </div>` : ""}`;
}

function openPrefsSheet(){
  const el = document.createElement("div");
  el.className = "sheet-bg";
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pf-t">
    <div class="sheet-h"><b id="pf-t">${tx("Önerileri kendine göre ayarla")}</b><button class="sheet-x" aria-label="${tx("Kapat")}">×</button></div>
    <div id="pf-body"></div>
    <button id="pf-ok" style="margin-top:16px">${tx("Tamam")}</button>
  </div>`;
  document.body.appendChild(el);
  const box = el.querySelector("#pf-body");
  const close = () => sheetOut(el);
  const save = async focusId => {
    await saveState(state); render(); draw();
    const f = el.querySelector("#" + focusId) || el.querySelector("#pf-ok");
    if (f) f.focus();
  };
  function draw(){
    box.innerHTML = prefsBody();
    const cs = box.querySelector("#cuisine-sel");
    cs.onchange = () => { mealPrefs().cuisine = cs.value; return save("cuisine-sel"); };
    const ds = box.querySelector("#diet-sel");
    ds.onchange = () => { mealPrefs().diet = ds.value; return save("diet-sel"); };
    box.querySelector("#use-mine").onclick = () => { const p = mealPrefs(); p.useMine = !p.useMine; return save("use-mine"); };
    box.querySelectorAll("[data-munex]").forEach(b => b.onclick = () => {
      const p = mealPrefs(); p.exclude = p.exclude.filter(k => k !== b.dataset.munex); return save("pf-ok");
    });
  }
  draw();
  el.onclick = ev => { if (ev.target === el) close(); };
  el.querySelector(".sheet-x").onclick = close;
  el.querySelector("#pf-ok").onclick = close;
  el.querySelector("#pf-ok").focus();
  return el;
}

function wireMeals(entry){
  wireShopping();
  wireFolds();
  /* ayların gölgesi eski yerinden yenisine kayar */
  const shades = app.querySelectorAll(".mn-sh[data-to]");
  if (shades.length) requestAnimationFrame(() => requestAnimationFrame(() => shades.forEach(c => { c.style.transform = `translateX(${c.dataset.to}px)`; })));
  app.querySelectorAll("[data-meal-tab]").forEach(b => b.onclick = () => {
    if (b.dataset.mealTab === mealTab) return;
    navTo(() => { mealTab = b.dataset.mealTab; render(); window.scrollTo(0,0); }, segDir(b), "k-seg");
  });

  const rq = document.getElementById("rec-q");
  if (rq) {
    /* Odak kaybolmasın diye sadece sonuç listesini tazeliyoruz. */
    rq.oninput = () => { recipeQuery = rq.value; recipeOpen = null;
      document.getElementById("rec-results").innerHTML = recipeList(); bindRecipes(entry); };
  }
  bindRecipes(entry);
  wireMealsRest(entry);
}

function bindRecipes(entry){
  app.querySelectorAll("[data-recipe]").forEach(b => b.onclick = () => {
    const i = Number(b.dataset.recipe);
    recipeOpen = recipeOpen === i ? null : i;
    document.getElementById("rec-results").innerHTML = recipeList();
    bindRecipes(entry);
  });

  app.querySelectorAll("[data-recipe-add]").forEach(b => b.onclick = async (ev) => {
    ev.stopPropagation();
    const r = RECIPES[Number(b.dataset.recipeAdd)];
    if (!r || !visibleRecipe(r) || !(await guardKcal(entry))) return;
    const m = recipeMacros(r);
    entry.log = entry.log || [];
    entry.log.push({ id:Date.now()+Math.random(), n:r.n + " (1 porsiyon)", g:m.gPer,
      p:+m.per100.p.toFixed(1), c:+m.per100.c.toFixed(1), f:+m.per100.f.toFixed(1),
alk:+m.per100.alk.toFixed(1), lif:+m.per100.lif.toFixed(1), kcal100:m.per100.kcal, v:m.v, i:r.i, slot: defaultSlot() });
    syncKcal(entry);
    mealTab = "log"; recipeOpen = null; recipeQuery = "";
    await saveState(state); render(); window.scrollTo(0,0);
  });
}

function wireMealsRest(entry){
  const program = currentProgram();
  app.querySelectorAll("[data-cheat-use]").forEach(b => b.onclick = () => useCheatAllowance(b.dataset.cheatUse, program));
  app.querySelectorAll("[data-micro-source]").forEach(b => b.onclick = () => {
    const key = b.dataset.microSource;
    const previous = app.querySelector('[data-micro-source][aria-expanded="true"]');
    if (previous) {
      previous.setAttribute("aria-expanded", "false");
      document.getElementById(previous.getAttribute("aria-controls")).hidden = true;
    }
    openMicroSource = openMicroSource === key ? null : key;
    if (openMicroSource === key) {
      b.setAttribute("aria-expanded", "true");
      document.getElementById(b.getAttribute("aria-controls")).hidden = false;
    }
  });

  app.querySelectorAll("[data-sug-toggle]").forEach(b => b.onclick = () => {
    const slot = b.dataset.sugToggle;
    if (openSuggestions.has(slot)) openSuggestions.delete(slot);
    else openSuggestions.add(slot);
    render();
    const selector = isOpen("meal_" + slot) || openSuggestions.has(slot) ? "data-sug-toggle" : "data-fold";
    const value = selector === "data-fold" ? "meal_" + slot : slot;
    app.querySelector(`[${selector}="${value}"]`)?.focus({ preventScroll: true });
  });
  app.querySelectorAll("[data-sug-add],[data-mt-sug]").forEach(b => b.onclick = () => addSuggested(entry, b.dataset.sugAdd || b.dataset.mtSug));
  app.querySelectorAll("[data-sug-other],[data-mt-other]").forEach(b => b.onclick = () => { mealVariant++; render(); });
  /* alt sayfa: karartılmış alana dokunmak ya da Esc kapatır */
  app.querySelectorAll(".mt-i").forEach(el => el.addEventListener("click", e => {
    if (e.target === el && el.querySelector(":scope > section.fold:not(.shut)")) el.querySelector(".fold-h").click();
  }));
  /* alt sayfanın bağımsız kapatma düğmesi: ilgili başlığın click() mantığını kullanır */
  app.querySelectorAll(".mt-x").forEach(b => b.onclick = (ev) => {
    ev.stopPropagation();
    const h = b.closest("section.fold")?.querySelector(".fold-h");
    if (h) h.click();
  });

  app.querySelectorAll("[data-mex]").forEach(b => b.onclick = async () => {
    const prefs = mealPrefs();
    if (!prefs.exclude.includes(b.dataset.mex)) prefs.exclude.push(b.dataset.mex);
    await saveState(state); render();
  });

  app.querySelectorAll("[data-recipefor]").forEach(b => b.onclick = () => {
    const rec = recipeFor(b.dataset.recipefor);
    if (!rec) return;
    mealTab = "recipes";
    recipeQuery = rec.q;
    recipeOpen = rec.idx >= 0 ? rec.idx : null;
    render(); window.scrollTo(0,0);
  });

  app.querySelectorAll("[data-fixdel]").forEach(b => b.onclick = async () => {
    const [slot, key] = b.dataset.fixdel.split("|");
    const prefs = mealPrefs();
    const list = prefs.fixed[slot] || [];
    const i = list.findIndex(x => x.k === key);
    if (i >= 0) list.splice(i, 1);
    await saveState(state); render();
  });

  app.querySelectorAll("[data-fav]").forEach(b => b.onclick = () =>
    quickAdd(entry, b.dataset.fav, Number(b.dataset.favG), { slot: b.dataset.favSlot || null }));

  /* kayıtlı öğünler */
  app.querySelectorAll("[data-savemeal]").forEach(b => b.onclick = () => {
    saveMealOpen = b.dataset.savemeal; render();
    const el = document.getElementById("sm-name");
    if (el){ el.focus(); el.select(); }
  });
  const smc = document.getElementById("sm-cancel");
  if (smc) smc.onclick = () => { saveMealOpen = null; render(); };
  const sms = document.getElementById("sm-save");
  if (sms) sms.onclick = async () => {
    const items = itemsOfSlot(entry.log, saveMealOpen);
    if (!items.length){ saveMealOpen = null; render(); return; }
    const name = document.getElementById("sm-name").value.trim().slice(0, 40) || slotLabel(saveMealOpen);
    /* Kimlik ve öğün kayda girmez: eklenirken yenileri verilir. */
    const clean = items.map(({ id, slot, ...rest }) => rest);
    state.savedMeals = savedMeals().concat([{ id: "s" + Date.now().toString(36), name, items: clean }]);
    saveMealOpen = null;
    await saveState(state); render();
    toast(tx("{0} kaydedildi.", [(`“${name}”`)]));
  };
  app.querySelectorAll("[data-saved-add]").forEach(b => b.onclick = async () => {
    const s = savedMeals().find(x => x.id === b.dataset.savedAdd);
    if (!s) return;
    if (!(await guardKcal(entry))) return;
    const slot = addOpen || defaultSlot();
    const day = vKey(), snap = logSnap(entry);
    const ids = copyItems(entry, s.items, slot);
    syncKcal(entry);
    logQuery = ""; logPick = null;
    await saveState(state); render();
    toastUndo(tx("{0} eklendi ({1} kalem).", [(`“${s.name}”`), (s.items.length)]), day, ids, snap);
  });
  app.querySelectorAll("[data-saved-del]").forEach(b => b.onclick = async () => {
    state.savedMeals = savedMeals().filter(x => x.id !== b.dataset.savedDel);
    if (!state.savedMeals.length) delete state.savedMeals;
    await saveState(state); render();
  });

  app.querySelectorAll("[data-copymeal]").forEach(b => b.onclick = async () => {
    const list = slotList(), known = new Set(list.map(([x]) => x));
    const fallback = list.length ? list[list.length-1][0] : "aksam";
    const slot = b.dataset.copymeal;
    const items = ydayLog().filter(x => {
      const sId = x.slot || fallback;
      return (known.has(sId) ? sId : "__other") === slot;
    });
    if (!items.length) return;
    if (!(await guardKcal(entry))) return;
    const day = vKey(), snap = logSnap(entry);
    const ids = copyItems(entry, items);
    syncKcal(entry);                 /* günlük doldu, günün kalorisi de güncellensin */
    await saveState(state); render();
    toastUndo(tx("{0} kalem kopyalandı.", [(items.length)]), day, ids, snap);
  });

  app.querySelectorAll("[data-addfood],[data-mt-add]").forEach(b => b.onclick = () => {
    addOpen = b.dataset.addfood || b.dataset.mtAdd;
    logQuery = ""; logPick = null; myFoodsOpen = false; myFoodEdit = null;
    render();
    const el = document.getElementById("food-q");
    if (el){
      /* Dokunulacak sık yediklerin varsa klavye açılıp onları örtmesin. */
      if (!quickFoods(addOpen).length) el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior:"smooth", block:"center" });
    }
  });
  const addClose = document.getElementById("add-close");
  if (addClose) addClose.onclick = () => { addOpen = null; logPick = null; logQuery = ""; myFoodsOpen = false; myFoodEdit = null; render(); };

  const mfToggle = document.getElementById("mf-toggle");
  if (mfToggle) mfToggle.onclick = () => { myFoodsOpen = !myFoodsOpen; myFoodEdit = null; render(); };
  app.querySelectorAll("[data-mf-edit]").forEach(b => b.onclick = () => {
    myFoodEdit = myFoodEdit === b.dataset.mfEdit ? null : b.dataset.mfEdit;
    logPick = null;
    render();
    const box = document.getElementById("mf-edit");
    if (box){ box.scrollIntoView({ behavior:"smooth", block:"center" }); }
  });
  const mfEdit = document.getElementById("mf-edit");
  if (mfEdit && myFoodEdit && foodOf(myFoodEdit)) wireCustomForm(mfEdit, myFoodPre(myFoodEdit));
  app.querySelectorAll("[data-mf-del]").forEach(b => b.onclick = async () => {
    const key = b.dataset.mfDel, f = foodOf(key);
    if (!f) return;
    const yes = await askSheet({ title: tx("“{0}” silinsin mi?", [esc(f.n)]), body: "", ok: tx("Sil"), cancel: tx("Vazgeç") });
    if (!yes) return;
    deleteCustomFood(key);
    await saveState(state); render();
  });

  const mlAdd = document.getElementById("ml-add");
  if (mlAdd) mlAdd.onclick = () => { mealAddOpen = true; render(); };
  const mlCancel = document.getElementById("ml-cancel");
  if (mlCancel) mlCancel.onclick = () => { mealAddOpen = false; render(); };
  app.querySelectorAll("[data-meal-time]").forEach(b => b.onclick = () => {
    mealAddTime = b.dataset.mealTime;
    app.querySelectorAll("[data-meal-time]").forEach(x => x.classList.toggle("sel", x === b));
  });
  const mlSave = document.getElementById("ml-save");
  if (mlSave) mlSave.onclick = async () => {
    const el = document.getElementById("ml-name");
    const name = el.value.trim();
    if (!name) { el.focus(); return; }
    const T = MEAL_TIMES.find(x => x.key === mealAddTime) || MEAL_TIMES[1];
    const p = mealPrefs();
    const id = "m" + Date.now().toString(36);
    p.meals.push({ id, name, w:T.w, h:T.h, cat:T.cat });
    mealAddOpen = false;
    await saveState(state); render();
  };
  app.querySelectorAll("[data-meal-del]").forEach(b => b.onclick = async () => {
    const p = mealPrefs();
    if (p.meals.length <= 1) return;
    p.meals = p.meals.filter(m => m.id !== b.dataset.mealDel);
    delete p.fixed[b.dataset.mealDel];
    await saveState(state); render();
  });

  const cy = document.getElementById("copy-y");
  if (cy) cy.onclick = async () => {
    const y = shiftDays(vKey(), -1);
    const yLog = (state.days[y] && state.days[y].log) || [];
    if (!yLog.length) return;
    if (!(await guardKcal(entry))) return;
    const day = vKey(), snap = logSnap(entry);
    const ids = copyItems(entry, yLog);
    syncKcal(entry);
    await saveState(state); render();
    toastUndo(tx("{0} kalem kopyalandı.", [(yLog.length)]), day, ids, snap);
  };

  app.querySelectorAll("[data-log-edit]").forEach(b => b.onclick = () => {
    editLog = editLog === b.dataset.logEdit ? null : b.dataset.logEdit;
    render();
    const el = document.getElementById("le-amt");
    if (el) el.closest(".log-edit").scrollIntoView({ behavior:"smooth", block:"center" });
  });
  const leAmt = document.getElementById("le-amt");
  if (leAmt){
    const it = (entry.log || []).find(x => String(x.id) === editLog);
    const u = +leAmt.dataset.unit;
    const grams = () => { const n = num(leAmt.value); return n && n > 0 ? n * u : null; };
    const showK = () => { const g = grams(); document.getElementById("le-kcal").textContent =
g ? `${Math.round(foodEnergyPer100(it)*g/100)} kcal` : "—"; };
    leAmt.oninput = showK;
    app.querySelectorAll("[data-le-g]").forEach(c => c.onclick = () => {
      leAmt.value = +(Number(c.dataset.leG) / u).toFixed(2); showK();
      app.querySelectorAll("[data-le-g]").forEach(x => x.classList.toggle("sel", x === c));
    });
    app.querySelectorAll("[data-le-step]").forEach(b => b.onclick = () => {
      const step = u > 1 ? 1 : (num(leAmt.value) || 0) >= 100 ? 10 : 5;
      leAmt.value = Math.max(0, +((num(leAmt.value) || 0) + step * Number(b.dataset.leStep)).toFixed(2)); showK();
    });
    document.getElementById("le-cancel").onclick = () => { editLog = null; render(); };
    document.getElementById("le-save").onclick = async () => {
      const g = grams();
      if (!g){ toast(tx("Geçerli bir miktar gir.")); return; }
      it.g = Math.round(g);
      it.slot = document.getElementById("le-slot").value;
      editLog = null;
      syncKcal(entry);
      await saveState(state); render();
      toast(tx("Porsiyon güncellendi."));
    };
  }

  app.querySelectorAll("[data-log-del]").forEach(b => b.onclick = async () => {
    entry.log = (entry.log || []).filter(x => String(x.id) !== b.dataset.logDel);
    if (!entry.log.length) entry.logCleared = true;
    syncKcal(entry);
    await saveState(state); render();
  });

  const q = document.getElementById("food-q");
  if (!q) return;

  /* Arama kutusunda odak kaybolmasın diye tüm ekranı değil, sadece sonuç listesini tazeliyoruz. */
  q.oninput = () => {
    logQuery = q.value;
    document.getElementById("food-results").innerHTML = resultsHTML();
    bindResults(entry);
  };
  bindResults(entry);

  const amt = document.getElementById("pick-amt");
  if (amt) {
    const f = foodOf(logPick), u = +amt.dataset.unit;
    const showK = () => {
      const n = num(amt.value);
      document.getElementById("pick-kcal").textContent = n && n > 0 ? tx("{0} kcal", [foodKcal(f, n * u)]) : "—";
      app.querySelectorAll("[data-amt]").forEach(x => x.classList.toggle("sel", n !== null && Math.abs(Number(x.dataset.amt) - n) < 0.01));
    };
    amt.oninput = showK;
    app.querySelectorAll("[data-amt]").forEach(b => b.onclick = () => { amt.value = b.dataset.amt; showK(); });
    app.querySelectorAll("[data-pick-step]").forEach(b => b.onclick = () => {
      const v = num(amt.value) || 0;
      const step = u > 1 ? 1 : v >= 200 ? 50 : v >= 50 ? 10 : 5;
      amt.value = Math.max(u > 1 ? 1 : 5, +(v + step * Number(b.dataset.pickStep)).toFixed(2));
      showK();
    });
    document.getElementById("pick-cancel").onclick = () => { logPick = null; render(); };
    document.getElementById("pick-add").onclick = () => {
      const n = num(amt.value);
      if (!f || !n || n <= 0) return;
      return quickAdd(entry, logPick, n * u);
    };
  }


  const ct = document.getElementById("custom-toggle");
  if (ct) ct.onclick = () => {
    const box = document.getElementById("custom-form");
    if (box.innerHTML) { box.innerHTML = ""; return; }
    const bb = document.getElementById("bc-box");
    if (bb) bb.innerHTML = "";          /* iki formda aynı kimlikler olmasın */
    closeMyFoodEdit();
    box.innerHTML = customFoodForm();
    wireCustomForm(box);
  };

  const bs = document.getElementById("bc-scan");
  if (bs) bs.onclick = () => startBarcodeFlow();
}

function bindResults(entry){
  app.querySelectorAll("[data-food]").forEach(b => b.onclick = () => {
    logPick = b.dataset.food; render();
    const el = document.getElementById("pick-amt");
    if (el) el.scrollIntoView({ behavior:"smooth", block:"center" });
  });
  /* "+" ve sık yediklerin: miktar sormadan ekler, toast'tan geri alınır. */
  app.querySelectorAll("[data-qadd]").forEach(b => b.onclick = () =>
    quickAdd(entry, b.dataset.qadd, Number(b.dataset.qg), { refocus: !!b.closest("#food-results") && logQuery.trim().length >= 2 }));
}

/* ---- sık kullanılan besinler ---- */
function favoriteFoods(){
  const counts = {};
  for (const k of Object.keys(state.days).sort())
    for (const it of (state.days[k].log || []))
      if (it.k && automaticFoodAllowed(it.k) && !FOODS[it.k]?.cigYenmez){
        const c = counts[it.k] || (counts[it.k] = { n:0, g:it.g, slot:it.slot, name:it.n });
        c.n++; c.g = it.g; c.slot = it.slot;   /* en son kullanılan gramaj */
      }
  return Object.entries(counts).sort((a,b) => b[1].n - a[1].n).slice(0, 8);
}

function addFoodDirect(entry, key, grams, slot){
  const f = FOODS[key] || (state.customFoods||{})[key];
  if (!f) return null;
  entry.log = entry.log || [];
  const it = { id: Date.now()+Math.random(), k:key, n:f.n, g:grams,
p:f.p, c:f.c, f:f.f, alk:f.alk || 0, lif:f.lif || 0, v:f.v || [], i:f.i, slot: slot || defaultSlot() };
  if (Number.isFinite(f.kcal100)) it.kcal100 = f.kcal100;
  entry.log.push(it);
  syncKcal(entry);
  return it;
}

/* ---- kolay ekleme ----
   Her besin için geçmişten bir kez okunur: kaç kez, hangi öğünde, en son kaç gram yendi. */
function foodHabits(){
  const h = {};
  let seq = 0;
  for (const day of Object.keys(state.days).sort())
    for (const it of (state.days[day].log || [])){
      if (!it.k || !foodOf(it.k)) continue;
      const x = h[it.k] || (h[it.k] = { n:0, slots:{}, g:0, last:0 });
      x.n++; x.g = it.g; x.last = seq++;
      x.slots[it.slot || ""] = (x.slots[it.slot || ""] || 0) + 1;
    }
  return h;
}

/* O öğünde en çok yediklerin, yoksa genel olarak en çok yediklerin: [anahtar, son gram]. */
function quickFoods(slot, limit){
  const h = foodHabits();
  return Object.entries(h)
    .filter(([k]) => automaticFoodAllowed(k) && !FOODS[k]?.cigYenmez)
    .sort((a, b) => (b[1].slots[slot] || 0) - (a[1].slots[slot] || 0) || b[1].n - a[1].n || b[1].last - a[1].last)
    .slice(0, limit || 6)
    .map(([k, x]) => [k, x.g]);
}

/* Tek dokunuşla eklenecek miktar: daha önce yediysen son yediğin; yoksa 1 porsiyon
   (1 adet, 1 dilim…); onların hiçbiri tanımlı değilse 100 g. */
function defaultGrams(key, habits){
  const x = (habits || foodHabits())[key];
  if (x && x.g > 0) return x.g;
  const f = foodOf(key);
  if (f && f.unit) return f.unit;
  const P = porsOf(f);
  return P.length ? P[0].g : 100;
}
const foodKcal = (f, g) => Math.round(foodEnergyPer100(f) * g / 100);
/* "2 dilim (60 g)" yerine "2 dilim". */
const shortAmount = (k, g) => amountText({ k, g }).replace(/ \(\d+(?:\.\d+)? g\)$/, "");

function quickChips(){
  const list = quickFoods(addOpen, 5);
  if (!list.length) return "";
  return `<div class="metric-note" style="margin:0 0 8px">${tx("Sık yediklerin")}</div>
    <div class="fav" style="margin:0 0 12px">${list.map(([k, g]) =>
      `<button data-qadd="${esc(k)}" data-qg="${g}"><b>${esc(foodOf(k).n)}</b> · ${esc(shortAmount(k, g))}</button>`).join("")}</div>`;
}

/* Geri almak için günün kalori durumunu eklemeden önce kaydeder. */
const logSnap = entry => ({ kcal: entry.kcal, manual: entry.kcalManual, cleared: entry.logCleared, had: !!entry.log });
function undoLogAdd(day, ids, snap){
  const e = state.days[day];
  if (!e || !e.log) return false;
  const gone = new Set(ids.map(String));
  const left = e.log.filter(x => !gone.has(String(x.id)));
  if (left.length === e.log.length) return false;
  e.log = left;
  if (left.length) syncKcal(e);
  else {
    const put = (k, v) => { if (v === undefined) delete e[k]; else e[k] = v; };
    put("kcal", snap.kcal); put("kcalManual", snap.manual); put("logCleared", snap.cleared);
    if (!snap.had) delete e.log;
  }
  return true;
}
function toastUndo(msg, day, ids, snap){
  toast(msg, { label: tx("Geri al"), fn: async () => {
    if (!undoLogAdd(day, ids, snap)) return;
    await saveState(state); render();
    toast(tx("Geri alındı."));
  } });
}

/* Bir besini miktar sormadan ekler; panel açık kalır, toast'tan geri alınır.
   Çift dokunuşta iki kalem eklenmesin diye ekleme bitene kadar yenisi sayılmaz. */
let quickBusy = false;
async function quickAdd(entry, key, grams, opts){
  opts = opts || {};
  if (quickBusy || !foodOf(key) || !(grams > 0)) return null;
  quickBusy = true;
  try {
    if (!(await guardKcal(entry))) return null;
    const day = vKey(), snap = logSnap(entry);
    const it = addFoodDirect(entry, key, Math.round(grams), opts.slot || addOpen || defaultSlot());
    if (!it) return null;
    logPick = null; logQuery = "";
    await saveState(state); render();
    if (opts.refocus){ const q = document.getElementById("food-q"); if (q) q.focus({ preventScroll: true }); }
    toastUndo(tx("{0} eklendi · {1} kcal", [it.n, foodKcal(it, it.g)]), day, [it.id], snap);
    return it;
  } finally { quickBusy = false; }
}
