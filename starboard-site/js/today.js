"use strict";

/* ---- bugün ---- */
/* ---- hafta şeridi ----
   Devam eden takımyıldız ve son yedi gün şeridin kendisidir (skyStrip, sky.js); şekle dokununca tam
   şema açılır. Günlerin harflerine dokununca o günün hedefleri, eski günlere takvimden de gidilir. */
function weekStrip(key){
  return `${skyStrip()}
  ${key !== today() ? `<div class="wk-back"><button class="link" id="back-today">${tx("Bugüne dön")}</button></div>` : ""}`;
}

/* ---- akşam kapanış satırı ----
   21:00'den sonra günün durumu tek cümlede: kaç hedef tamam, ne eksik.
   Eksik olana dokununca girişi açılır. */
const EVE_WORD = [tx("Hiçbir"),tx("Bir"),tx("İki"),tx("Üç"),tx("Dört"),tx("Beş"),tx("Altı"),tx("Yedi"),tx("Sekiz"),tx("Dokuz"),tx("On")];
function eveMiss(kind, entry, program, a){
  switch (kind){
    case "water": { const need = Math.round(program.water * 0.9); return tx("su {0} eksik", [(fmtV(Math.max(need - (entry.water || 0), 0)))]); }
    case "protein": { const need = Math.round(program.protein * 0.9);
      const v = entry.log && entry.log.length ? logTotals(entry).p : 0; return tx("protein {0} g eksik", [(Math.max(need - v, 0))]); }
    case "kcal": { const B = kcalBand(program);
      if (typeof entry.kcal !== "number") return tx("kalori girilmedi");
      return entry.kcal > B.hi ? tx("kalori {0} kcal fazla", [(entry.kcal - B.hi)]) : tx("kalori {0} kcal eksik", [(B.lo - entry.kcal)]); }
    case "sleep": return typeof entry.sleep === "number" ? tx("uyku hedefin altında") : tx("uyku girilmedi");
    case "weigh": return tx("kilo girilmedi");
    case "steps": return tx("{0} adım eksik", [(Math.max(stepGoal() - (entry.steps || 0), 0))]);
    case "train": { const m = /^(\d+)\/(\d+)/.exec(a.txt || ""); return m ? tx("antrenmanda {0} hareket eksik", [(m[2] - m[1])]) : tx("antrenman eksik"); }
  }
  return "";
}
/* Ödül öğünü özeti: cheat.js hesapları; uygun değilse görünmez. */
function cheatBandsMap(program, profile, days){
  const R = kcalRange(program, profile), band = { lo: R.lo, hi: R.hi };
  const out = {};
  for (const k of Object.keys(days || {})) out[k] = band;
  return out;
}

const CHEAT_KIND_TX = {
  ok: () => tx("Düzenli gün"),
  empty: () => tx("Henüz tamamlanmadı"),
  late: () => tx("Geç tamamlandı"),
  fail: () => tx("Kalori bandının dışında")
};

function cheatStatusKey(entry, program, key){
  const now = new Date();
  const nowDay = today4();
  const mealIds = userMeals().map(m => m.id);
  const band = kcalRange(program, state.profile);
  const viewKey = key === today() && now.getHours() < 4 ? nowDay : key;
  const viewEntry = (state.days && state.days[viewKey]) || entry;
  return cheatDayScore(viewEntry, mealIds, band, program.kcal, viewKey, nowDay).kind;
}

function cheatTodayBlock(entry, program, key){
  if (!program || !cheatEligible(state.profile)) return "";
  const now = new Date();
  const nowDay = today4();
  const mealIds = userMeals().map(m => m.id);
  const bands = cheatBandsMap(program, state.profile, state.days);
  const period = cheatPeriod(state.days, mealIds, program.kcal, bands, nowDay);
  const account = typeof cheatLiveAccount === "function" ? cheatLiveAccount(program, period) : { P: period.P, K: period.K, immune: { meal: 0, day: 0 } };
  const imm = account.immune || { meal: 0, day: 0 };
  const canMeal = period.meal > 0 && cheatSpend({ ...account, immune: imm }, "meal", program.kcal);
  const canDay = period.day > 0 && cheatSpend({ ...account, immune: imm }, "day", program.kcal);
  const kind = cheatStatusKey(entry, program, key);
  const status = (CHEAT_KIND_TX[kind] || CHEAT_KIND_TX.empty)();
  const onNow = key === today();
  const boundary = onNow
    ? (now.getHours() < 4 ? tx("Dün (04:00'e kadar)") : tx("Gün 04:00'te başlar"))
    : "";
  const mealRight = canMeal ? `${fmtN(period.meal)} kcal` : "—";
  const dayRight = canDay ? `${fmtN(period.day)} kcal` : "—";
  return `<section class="cht" role="region" aria-label="${tx("Ödül öğünü durumu")}">
    ${boundary ? `<p class="metric-note" style="margin:0 4px 8px">${esc(boundary)}</p>` : ""}
    <p class="metric-note" style="margin:0 4px 10px"><b>${esc(status)}</b></p>
    <div class="stats cal-stats" style="margin:0 4px 12px">
      <div class="stat"><b class="num">${fmtN(Math.max(0, account.P))}</b><span>${tx("Düzen puanı")}</span></div>
      <div class="stat"><b class="num">${fmtN(Math.max(0, account.K))}</b><span>${tx("Esneme payı")}</span></div>
      <div class="stat"><b class="num">${esc(mealRight)}</b><span>${tx("Kaçamak öğünü")}</span></div>
      <div class="stat"><b class="num">${esc(dayRight)}</b><span>${tx("Kaçamak günü")}</span></div>
    </div>
  </section>`;
}

function eveningLine(entry, program, key){
  if (key !== today() || nowHour() < 21 || !program) return "";
  let done = 0, total = 0;
  const miss = [];
  for (const t of entry.tasks){
    if (!t.suggested){
      total++;
      if (t.done) done++; else miss.push(["own", tx("“{0}” duruyor", [(t.title)])]);
      continue;
    }
    const kind = taskKind(t);
    if (skipTask(kind, key, entry)) continue;
    const a = autoInfo(t, entry, program, key);
    if (!a) continue;
    total++;
    if (a.ok) done++; else miss.push([kind, eveMiss(kind, entry, program, a)]);
  }
  if (!total) return "";
  const head = done >= total ? tx("Bütün hedefler tamam")
             : done === 0 ? tx("Henüz tamamlanan hedef yok") : tx("{0} hedef tamam", [(EVE_WORD[done] || done)]);
  return `<div class="eve" role="status">${icon("star4")}
    <div><b>${head}</b>${miss.length ? ", " + miss.slice(0, 2).map(([k, txt]) =>
      `<button data-goto="${k}">${esc(txt)}</button>`).join(", ")
      + (miss.length > 2 ? tx(" ve {0} hedef daha", [(miss.length - 2)]) : "") + "." : tx("; bugünün yıldızı yandı.")}</div></div>`;
}

/* ---- bugün ---- */
function goalHero(key, sc){
  const now = key === today();
  const full = !!sc.total && sc.done >= sc.total;
  const entering = render.lastTab !== "today" || !!navDir;
  const bump = !entering && _ringPrev[key] && _ringPrev[key].done !== sc.done;
  const rollFrom = String(bump && !reduceMotion() ? _ringPrev[key].done : sc.done);
  const up = bump && sc.done > _ringPrev[key].done;
  _ringPrev[key] = { done: sc.done };
  const R = skyNow(), streak = streakNow();
  const title = !sc.total ? tx("Hedef yok") : full ? (now ? tx("Bugün tamam") : tx("Gün tamam")) : tx("{0} hedef kaldı", [(sc.total - sc.done)]);
  const sub = !now ? `${prettyDate(key)} · ${weekdayName(key)}` : full ? tx("Bugünün yıldızı yandı.") : "";
  /* Yıldız dizisi: biten hedef kadar yıldız yanar, çizgi onları birleştirir. */
  const n = Math.max(sc.total, 1), W = 104, st = n > 1 ? W / (n - 1) : 0;
  const dots = Array.from({ length: n }, (_, i) => {
    const x = (i * st).toFixed(1);
    const seg = i < n - 1 ? `<line x1="${x}" y1="0" x2="${((i + 1) * st).toFixed(1)}" y2="0" class="${i < sc.done - 1 ? "on" : ""}"/>` : "";
    const dot = i < sc.done ? `<path class="lit" transform="translate(${x} 0)" d="M0-7 1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8Z"/>` : `<circle cx="${x}" cy="0" r="3.4"/>`;
    return seg + dot;
  }).join("");
  return `<div class="gh${full ? " full" : ""}${now ? "" : " past"}">
    <div class="gh-t"><b>${title}</b>${sub ? `<i>${sub}</i>` : ""}
      <button class="gh-s" id="gh-cal">${icon("star4")}<span>${tx("{0} günlük seri · {1}/{2} yıldız", [(streak), (R.n), (R.c.p.length)])}</span></button></div>
    <div class="gh-r${up ? " flash" : ""}">
      <span class="gh-n num${bump ? " bump" : ""}" aria-label="${tx("{0} hedeften {1} tamam", [(sc.total), (sc.done)])}"><b class="roll" data-v="${rollFrom}" data-to="${sc.done}">${rollHTML(rollFrom)}</b>/${sc.total}</span>
      <svg class="gh-dots" viewBox="-9 -9 ${W + 18} 18" aria-hidden="true">${dots}</svg>
    </div>
  </div>`;
}

const GOAL_ICON = { kcal:"grain", protein:"poultry", water:"dairy", sleep:"rest", weigh:"legs", steps:"walk" };

/* Hedefin girişi satırın altında açılır; başka sayfaya gidilmez. */
function goalEditor(kind, entry, program, key){
  const val = v => (typeof v === "number" ? v : "");
  const now = key === today();
  const logged = !!(entry.log && entry.log.length);
  switch (kind){
    case "weigh": return `<div class="g-f"><label for="i-weight">${tx("Kilo ({0})", [(wUnit())])}</label>
      <input id="i-weight" type="text" inputmode="decimal" aria-describedby="i-weight-err" value="${Number.isFinite(entry.weight) ? fmtN(+wOut(entry.weight).toFixed(1)) : ""}" placeholder="—">
      <div id="i-weight-err" class="metric-note cf-warn" role="alert"></div></div>`;
    case "sleep": return sleepHTML(entry);
    case "water": return `
      <div class="lbl-row"><span class="lbl">${tx("Bardak bardak işaretle")}</span><span class="lbl-v num">${vOut(entry.water || 0)}${program ? ` / ${vOut(program.water)}` : ""} ${vUnit()}</span></div>
      ${cupsHTML(entry.water, program && program.water)}
      <div class="water-exact"><label for="i-water">${tx("Tam miktar ({0})", [(vUnit())])}</label>
        <input id="i-water" type="number" inputmode="numeric" value="${typeof entry.water === "number" ? vOut(entry.water) : ""}" placeholder="—"></div>`;
    case "kcal": return `<div class="g-f"><label for="i-kcal">${tx("Kalori (kcal)")}</label>
        <input id="i-kcal" type="number" inputmode="numeric" value="${val(entry.kcal)}" placeholder="—"${logged ? " disabled" : ""}></div>
      ${logged
        ? `<div class="metric-note" style="margin-top:7px">${tx("Beslenme günlüğündeki {0} kalemden hesaplandı.", [(entry.log.length)])}</div>`
        : `<div class="chips"><button class="chip" data-add-kcal="200">+200</button><button class="chip" data-add-kcal="400">+400</button><button class="chip" data-add-kcal="600">+600</button></div>`}
      <button class="ghost" data-goto="kcal" style="margin-top:12px">${logged ? tx("Beslenme günlüğünü aç") : tx("Yediklerini tek tek gir")}</button>`;
    case "steps": return `<div class="g-f"><label for="i-steps">${tx("Adım sayısı")}</label>
        <input id="i-steps" type="number" inputmode="numeric" value="${val(entry.steps)}" placeholder="—"></div>`;
    case "train": {
      const ses = program.training.days.find(d => d.wd === isoWeekday(key));
      if (!ses) return "";
      return `<div class="metric-note">${esc(exText(ses.b))}</div>
        <button class="ghost" id="go-train" style="margin-top:12px">${now ? tx("Antrenmana başla") : tx("Antrenmanı kaydet")}</button>`;
    }
  }
  return "";
}

const goalIconOf = (kind, program, key) => {
  if (kind !== "train") return GOAL_ICON[kind];
  const ses = program.training.days.find(d => d.wd === isoWeekday(key));
  return (ses && ses.icon) || "fullbody";
};
let doneOpen = false;

/* Sıradaki hedef: bugünün en öncelikli açık hedefi büyük kartta, tek düğmeyle. */
function focusCard(t, info, entry, program, key){
  const kind = taskKind(t), open = goalOpen === kind;
  const editKind = kind === "weigh" || kind === "sleep" || kind === "steps";
  let go;
  if (kind === "train") go = `<button class="fc-go" id="fc-train">${tx("Antrenmana başla")}</button>`;
  else if (kind === "water") go = `<button class="fc-go" data-add-water="${cupMl()}">${tx("+ Bardak")}</button>`;
  else if (kind === "kcal" || kind === "protein") go = `<button class="fc-go" data-goto="${kind}">${tx("Öğün ekle")}</button>`;
  else go = `<button class="fc-go" data-goal="${kind}" aria-expanded="${open}">${open ? tx("Kapat") : tx("Gir")}</button>`;
  return `<div class="fc g${open ? " open" : ""}" data-kind="${kind}">
    <div class="fc-h"><span class="fc-ic">${icon(goalIconOf(kind, program, key))}</span>
      <div><div class="fc-eb">${tx("SIRADAKİ")}</div><div class="fc-t">${esc(info.label || info.title)}</div></div></div>
    <div class="fc-s">${esc(info.txt)}</div>
    <div class="fc-bar"><i style="width:${clamp(info.pct * 100, 0, 100).toFixed(0)}%"></i></div>
    ${open && editKind ? `<div class="fc-ed"><div class="g-bi">${goalEditor(kind, entry, program, key)}</div></div>` : ""}
    ${go}
  </div>`;
}

function goalRow(t, entry, program, key){
  const info = t.suggested ? autoInfo(t, entry, program, key) : null;
  if (!info){
    /* Elle işaretlenen hedef: kendi görevlerin ve dinlenme günü esnemesi. */
    return `<div class="g" data-done="${t.done ? 1 : 0}"${t.suggested ? "" : " data-own"}>
      <div class="g-h">
        <button class="check" data-done="${t.done ? 1 : 0}" data-id="${t.id}" aria-label="${esc(t.title)}: ${tx("tamamlandı olarak işaretle")}"></button>
        <span class="g-m"><b>${esc(t.suggested ? tx(t.title) : t.title)}</b>${t.rt ? `<i>${tx("her gün tekrar eder")}</i>` : ""}</span>
        ${t.suggested ? "" : `<button class="del" data-del="${t.id}" aria-label="${esc(t.title)}: ${tx("sil")}">×</button>`}
      </div></div>`;
  }
  const kind = taskKind(t), open = goalOpen === kind;
  const ses = kind === "train" ? program.training.days.find(d => d.wd === isoWeekday(key)) : null;
  const ic = kind === "train" ? ((ses && ses.icon) || "fullbody") : GOAL_ICON[kind];
  const seen = _doneSeen[key];
  if (info.ok && seen && !seen.has(kind)){ _justAt[key + kind] = Date.now(); goalRow.buzz = true; }
  const just = info.ok && Date.now() - (_justAt[key + kind] || 0) < 1000;
  return `<div class="g${open ? " open" : ""}${just ? " just" : ""}" data-done="${info.ok ? 1 : 0}" data-kind="${kind}">
    <button class="g-h" data-goal="${kind}" aria-expanded="${open}">
      ${iconBox(ic)}
      <span class="g-m"><b>${esc(info.label || info.title)}</b><i${info.warn ? ` class="warn"` : ""}>${esc(info.txt)}</i>
        ${info.ok ? "" : `<span class="task-bar"><i style="width:${clamp(info.pct * 100, 0, 100).toFixed(0)}%"></i></span>`}</span>
      ${info.ok ? `<span class="g-ok" aria-label="${tx("tamam")}">${icon("star4")}</span>`
                : `<svg class="ico task-chev" aria-hidden="true"><use href="#i-next"/></svg>`}
    </button>
    ${open ? `<div class="g-b${goalJust === kind ? " anim" : ""}"><div class="g-bi">${goalEditor(kind, entry, program, key)}</div></div>` : ""}
  </div>`;
}

/* ---- kısa yol ----
   Bugün ekranında saate, güne ve duruma göre tek düğme. Karar saf bir işlevdir
   (shortcutPick): saat 05:00-22:00 arasında kullanıcının öğün listesinin sırasına göre
   eşit dilimlere bölünür, o saatin öğünü günlükte boşsa "<öğün> ekle" çıkar. Öğün ya da
   günün antrenmanı yapıldıysa sıradaki olası işe geçer; iş kalmadıysa düğme çıkmaz. */
const SC_MEAL = [5, 22], SC_TRAIN = [6, 22];
const scIn = (h, r) => h >= r[0] && h < r[1];

/* c: { today, hour, meals:[öğün kimlikleri sırayla], logged:[günlüğü dolu öğünler], train:"none"|"todo"|"done" }
   Döner: { kind:"meal", slot } | { kind:"train" } | null */
function shortcutPick(c){
  if (!c || !c.today) return null;
  const meals = c.meals || [], logged = c.logged || [];
  if (meals.length && scIn(c.hour, SC_MEAL)){
    const i = Math.min(meals.length - 1, Math.floor((c.hour - SC_MEAL[0]) / (SC_MEAL[1] - SC_MEAL[0]) * meals.length));
    if (!logged.includes(meals[i])) return { kind:"meal", slot:meals[i] };
  }
  if (c.train === "todo" && scIn(c.hour, SC_TRAIN)) return { kind:"train" };
  return null;
}

function shortcutCtx(entry, program, key){
  const ses = program && !program.training.none ? program.training.days.find(d => d.wd === isoWeekday(key)) : null;
  const st = ses && ses.b ? taskStatus("train", entry, program, key) : null;
  const ids = userMeals().map(m => m.id);
  const d = new Date();
  return { today: !!program && key === today(), hour: d.getHours() + d.getMinutes() / 60, meals: ids,
    logged: ids.filter(id => itemsOfSlot(entry.log, id).length),
    train: !st ? "none" : (st.ok || hasFree(entry)) ? "done" : "todo" };
}

function shortcutButton(entry, program, key){
  const p = shortcutPick(shortcutCtx(entry, program, key));
  if (!p) return "";
  const label = p.kind === "meal" ? tx("{0} ekle", [esc(slotLabel(p.slot))]) : tx("Antrenmanı başlat");
  return `<button id="today-sc" data-sc="${p.kind}" data-slot="${esc(p.slot || "")}" style="margin-bottom:12px">${label}</button>`;
}

function runShortcut(kind, slot){
  if (kind === "train"){ openWorkout(); return; }
  navTo(() => {
    tab = "meals"; mealTab = "log"; resetMealUI(); addOpen = slot;
    render();
    const el = document.getElementById("food-q");
    if (el) el.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block:"center" }); else window.scrollTo(0,0);
  }, 1);
}

function todayView(entry, program, key){
  key = key || today();
  const now = key === today();
  const vis = entry.tasks.filter(t => !t.suggested || !skipTask(taskKind(t), key, entry));
  /* Veriyle işaretlenenler üstte, elle işaretlenenler altta. */
  const auto = t => !!(t.suggested && autoInfo(t, entry, program, key));
  const shown = vis.filter(auto).concat(vis.filter(t => !auto(t)));
  const sc = dayScore(key);
  /* açık / tamamlanan ayrımı; odak yalnızca bugünde */
  const isDone = t => { const i = t.suggested ? autoInfo(t, entry, program, key) : null; return i ? i.ok : !!t.done; };
  const openT = shown.filter(t => !isDone(t)), doneT = shown.filter(isDone);
  const focusT = now && program ? (openT.find(t => t.suggested && taskKind(t) === "train" && autoInfo(t, entry, program, key))
    || openT.find(t => t.suggested && autoInfo(t, entry, program, key))) : null;
  const focusInfo = focusT ? autoInfo(focusT, entry, program, key) : null;
  const restT = openT.filter(t => t !== focusT);
  const rows = restT.map(t => goalRow(t, entry, program, key)).join("");
  const doneRows = doneT.map(t => goalRow(t, entry, program, key)).join("");
  const doneNames = doneT.map(t => { const i = t.suggested ? autoInfo(t, entry, program, key) : null; return esc((i && (i.label || i.title)) || (t.suggested ? tx(t.title) : t.title)); });
  const doneOn = doneOpen || doneT.some(t => t.suggested && goalOpen === taskKind(t));
  const doneBlock = doneT.length ? `<details class="gd"${doneOn ? " open" : ""}><summary><span>${tx("Tamamlanan")}</span>${doneNames.map(n => `<em>${icon("star4")}${n}</em>`).join("")}</summary>${doneRows}</details>` : "";
  _doneSeen[key] = new Set(shown.filter(t => t.suggested).map(t => [taskKind(t), autoInfo(t, entry, program, key)])
    .filter(([, a]) => a && a.ok).map(([k2]) => k2));

  return `
  ${program ? moonsBlock(entry, program, "today") : ""}
  ${weekStrip(key)}
  ${cheatTodayBlock(entry, program, key)}
  ${eveningLine(entry, program, key)}
  ${program ? goalHero(key, sc) : `<section class="welcome">
    <span class="brand-i">${BRAND_IMG}</span>
    <b>${tx("Starboard hazır")}</b>
    <i>${tx("Kilonu girdiğinde günün hedefleri burada belirir.")}</i>
    <button id="np-go">${tx("Kilonu gir")}</button>
  </section>`}

  ${(() => { const b = shortcutButton(entry, program, key); return focusT && taskKind(focusT) === "train" && /data-sc="train"/.test(b) ? "" : b; })()}

  <section class="gl" id="goal-list">
    ${focusT ? focusCard(focusT, focusInfo, entry, program, key) : ""}
    ${focusT && rows ? `<div class="gl-lbl">${tx("SONRA")}</div>` : ""}
    ${rows}
    ${doneBlock}
    <button class="ghost" id="goal-add">${tx("＋ Hedef ekle")}</button>
  </section>

  ${notice && now ? `<div class="notice">${iconBox("day")}<div>${esc(notice)}</div></div>` : ""}`;
}

/* Kapalıyken de bir şey söylesin: son kilo ve kaç günlük veri var. */
function reviewCount(){
  const w = lastWeight();
  const n = Object.keys(state.days || {}).filter(k => typeof state.days[k].weight === "number").length;
  return w !== null ? tx("{0} · {1} ölçüm", [(fmtW(w)), (n)]) : tx("henüz ölçüm yok");
}

/* ---- otomatik güncellenen program önerileri ----
   Her öneri girilen verilerden hesaplanır: başlık güncel hedefi taşır,
   koşul sağlanınca kendiliğinden işaretlenir. Elle işaretleme de çalışır;
   veri koşulu sağladığında elle verilen karar yerini otomatiğe bırakır. */
/* Kalori bandı (hesabı goals.js'te kcalRange) ve bandın ekran cümleleri. */
function kcalBand(program){
  const R = kcalRange(program, state.profile), { G, T, lo } = R;
  if (R.goal === "lose") return { ...R,
    okMsg: v => v < G ? tx("açığın {0} kcal, güvenli aralıkta", [(T - v)]) : tx("hedefte"),
    overMsg: v => v > T ? tx("bakım kalorinin üstündesin, bugün açık oluşmadı") : tx("hedefin {0} kcal üstündesin, açık küçüldü", [(v - G)]),
    underMsg: v => tx("açık {0} kcal; bu kadar düşük kalori kas kaybı ve yorgunluk riskini artırır, {1} kcal altına inme", [(T - v), (lo)]) };
  if (isGainGoal(R.goal)) return { ...R,
    okMsg: v => tx("fazlalığın {0} kcal", [(v - T)]),
    overMsg: v => tx("fazlalık {0} kcal; bu kadarı kas yerine çoğunlukla yağ olarak depolanır", [(v - T)]),
    underMsg: v => v < T ? tx("bakım kalorinin altındasın, kas kazanımı için fazlalık gerekli") : tx("fazlalık kas kazanımı için yetersiz kaldı") };
  /* Recomp: hedef hafif açıkta; üst ve alt sapmada ton farklıdır. */
  if (R.goal === "recomp") return { ...R,
    okMsg: v => Math.abs(v - G) < 20 ? tx("tam hedefte") : v > G ? tx("hedefin {0} kcal üstü, tolerans içinde", [(v - G)]) : tx("hedefin {0} kcal altı, tolerans içinde", [(G - v)]),
    overMsg: v => tx("hedefin {0} kcal üstündesin; açık kapandı, yağ yakımı yavaşlar", [(v - G)]),
    underMsg: v => tx("hedefin {0} kcal altındasın; açık büyüdü, kas kazanımı için proteini ve antrenmanı koru", [(G - v)]) };
  return { ...R,
    okMsg: v => Math.abs(v - G) < 20 ? tx("tam hedefte") : v > G ? tx("hedefin {0} kcal üstü, tolerans içinde", [(v - G)]) : tx("hedefin {0} kcal altı, tolerans içinde", [(G - v)]),
    overMsg: v => tx("hedefin {0} kcal üstündesin, uzun sürerse kilo artışı olur", [(v - G)]),
    underMsg: v => tx("hedefin {0} kcal altındasın, uzun sürerse kilo kaybı olur", [(G - v)]) };
}

function taskKind(t){
  if (t.kind) return t.kind;
  const x = t.title || "";
  /* Yeni görevler Türkçe başlıkla kaydedilir. 1.5.0'dan önce İngilizce modda
     oluşturulanlar İngilizce başlık taşır; onlar da tanınır. */
  if (/^Workout:/.test(x)) return "train";
  if (/^(Walk )?[\d.,]+ steps$/.test(x)) return "steps";
  if (/^Keep calories between|kcal target$/.test(x)) return "kcal";
  if (/g of protein$/.test(x)) return "protein";
  if (/ml of water$|^Drink .* of water$/.test(x)) return "water";
  if (/^Sleep [\d-]+ hours$/.test(x)) return "sleep";
  if (/^(Morning|Weekly) weigh-in$/.test(x)) return "weigh";
  return /^Antrenman:/.test(x) ? "train" : /kcal hedefini tut/.test(x) ? "kcal"
       : /g protein al/.test(x) ? "protein" : /ml su iç/.test(x) ? "water"
       : /saat uyu/.test(x) ? "sleep" : /kilo ölçümü/.test(x) ? "weigh"
       : /^\d+ adım at$/.test(x) ? "steps" : null;
}

/* Görevin ekrandaki hali: taskStatus()'un (goals.js) sayılarını metne çevirir.
   Dönen: { title, label?, ok, pct, warn?, txt, why? } ya da hedef o gün yoksa null. */
function autoInfo(t, entry, program, key){
  key = key || today();
  const s = taskStatus(taskKind(t), entry, program, key);
  if (!s) return null;
  const { ok, pct, warn } = s;
  switch (s.kind){
    case "kcal": {
      const B = kcalBand(program), v = s.value;
      const title = tx("Kaloriyi {0}–{1} kcal arasında tut", [(s.lo), (s.hi)]);
      switch (s.state){
        case "empty": return { title, ok, pct, txt:tx("Hedef {0} kcal · kalori girilmedi", [(s.G)]),
          why:tx("Kalori ya da beslenme günlüğü girilince kendiliğinden işaretlenir.") };
        case "over": return { title, ok, pct, warn, txt:`${v} kcal · ${B.overMsg(v)}`,
          why:tx("Üst sınır {0} kcal. {1}.", [(s.hi), (B.overMsg(v))]) };
        case "under": return { title, ok, pct, warn, txt:`${v} kcal · ${B.underMsg(v)}`, why:B.underMsg(v) + "." };
        case "short": return { title, ok, pct, txt:tx("{0} kcal · aralığa {1} kcal kaldı", [(v), (s.left)]),
          why:tx("Alt sınır {0} kcal; {1} kcal daha alınca işaretlenir.", [(s.lo), (s.left)]) };
      }
      return { title, ok, pct, txt:`${v} kcal · ${B.okMsg(v)}` };
    }
    case "protein": {
      const v = s.value || 0;
      return { title:tx("{0} g protein al", [s.target]), ok, pct,
        txt: s.value !== null ? `${v} / ${s.target} g` : tx("Beslenme günlüğüne ekledikçe dolar"),
        why:tx("Hedefin %90'ı olan {0} g'a ulaşınca işaretlenir. Şu an {1} g.", [(s.need), (v)]) };
    }
    case "water":
      return { title:tx("{0} su iç", [(fmtV(s.target))]), ok, pct, txt:`${vOut(s.value || 0)} / ${fmtV(s.target)}`,
        why:tx("{0} olunca işaretlenir. {1} kaldı.", [(fmtV(s.need)), (fmtV(s.left))]) };
    case "sleep": {
      const v = s.value;
      return { title:tx("{0}-{1} saat uyu", [s.lo, s.hi]), ok, pct, warn,
        txt: v === null ? tx("Uyku girilmedi") : durTxt(Math.round(v*60)) + hkTag(entry, "sleep") + (s.state === "long" ? tx(" · düzenli olarak {0} saati aşmak yorgunluk işareti olabilir", [(s.hi)]) : s.state === "short" ? tx(" · {0} saatin altında", [(s.lo)]) : ""),
        why: v === null ? tx("Uyku saatlerini girince işaretlenir.") : tx("Kendi hedefin en az {0} saat.", [(s.lo)]) };
    }
    case "weigh": {
      const gun = s.today ? tx("Bugün") : tx("O gün");
      return { title:tx("Haftalık kilo ölçümü"), ok, pct,
        txt: s.value === null ? tx("{0} tartılmadın", [(gun)]) : tx("{0} girildi", [(fmtW(s.value))]) + hkTag(entry, "weight"),
        why:tx("Haftada bir, aynı gün ve saatte, kahvaltıdan önce tartılman yeterli. Kilo girilince işaretlenir.") };
    }
    case "steps":
      return { title:tx("{0} adım at", [(s.target)]), ok, pct, txt:tx("{0} / {1} adım", [(s.value || 0), (s.target)]) + hkTag(entry, "steps"),
        why:tx("{0} adıma ulaşınca işaretlenir. {1} adım kaldı.", [(s.target), (s.left)]) };
    case "train": {
      const t2 = s.session.t;
      /* Gün adı zaten "Antrenman A" gibiyse önek tekrarlanmaz. */
      const word = tx("Antrenman").toLocaleLowerCase();
      const label = t2.toLocaleLowerCase().includes(word) ? t2 : tx("Antrenman: {0}", [(t2)]);
      return { title:tx("Antrenman: {0}", [(t2)]), label, ok, pct,
        txt:tx("{0}/{1} hareket kaydedildi", [(s.done), (s.total)]),
        why:tx("Antrenman kaydındaki bütün hareketler girilince işaretlenir.") };
    }
  }
  return null;
}

/* Dinlenme günü esnemesi: otomatik ölçütü yok, elle işaretlenir. */
const isRestTask = t => /^(Dinlenme günü|Rest day)/.test(t.title || "");

/* Bugünün önerilerini verilerle eşitler; bir şey değiştiyse true döner. */
function syncSuggested(entry, program, key){
  let changed = false;
  for (const t of entry.tasks){
    if (!t.suggested) continue;
    const kind = taskKind(t);
    const s = taskStatus(kind, entry, program, key);
    if (!s) continue;
    if (t.kind !== kind){ t.kind = kind; changed = true; }
    /* Kayıttaki başlık dilden ve birimden bağımsızdır; ekranda autoInfo() çevirir. */
    const title = taskTitle(s);
    if (t.title !== title){ t.title = title; changed = true; }
    if (t.man !== undefined){ delete t.man; changed = true; }
    if (t.done !== s.ok){ t.done = s.ok; changed = true; }
  }
  return changed;
}

/* Öneriye dokununca verinin girildiği yere gidilir. */
const GOTO_LABEL = { kcal:tx("beslenme günlüğüne git"), protein:tx("beslenme günlüğüne git"), water:tx("su girişine git"),
  sleep:tx("uyku girişine git"), weigh:tx("kilo girişine git"), train:tx("antrenman kaydına git"), steps:tx("adım girişine git") };
function openFold(key){
  state.ui = state.ui || {}; state.ui.fold = state.ui.fold || {};
  state.ui.fold[key] = true;
}
function goToTask(kind, key){
  if (kind === "kcal" || kind === "protein"){
    tab = "meals"; mealTab = "log"; render(); window.scrollTo(0,0); return;
  }
  if (kind === "train"){
    tab = "plan"; planTab = "today"; render(); window.scrollTo(0,0); return;
  }
  tab = "today";
  if (kind !== "own"){ if (goalOpen !== kind) goalJust = kind; goalOpen = kind; }
  render();
  const el = kind === "own" ? app.querySelector(".g[data-own]")
           : app.querySelector(`[data-goal="${kind}"]`)?.closest(".g");
  if (!el) return;
  el.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block:"center" });
  el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1400);
  if (kind === "weigh") setTimeout(() => document.getElementById("i-weight")?.focus({ preventScroll:true }), 350);
  if (kind === "steps") setTimeout(() => document.getElementById("i-steps")?.focus({ preventScroll:true }), 350);
}

function taskRow(t, info){
  return `<div class="task" data-done="${t.done?1:0}">
    <button class="check" data-done="${t.done?1:0}" data-id="${t.id}" aria-label="${tx("Tamamlandı olarak işaretle")}"></button>
    ${info ? `<button class="task-title task-go" data-goto="${taskKind(t)}" aria-label="${esc(t.title)}: ${GOTO_LABEL[taskKind(t)]}">` : `<span class="task-title">`}<span class="tt">${esc((info && info.label) || (t.suggested ? tx(t.title) : t.title))}</span>${info ? `<span class="task-sub${info.warn ? " warn" : ""}">${info.warn ? "⚠️ " : ""}${esc(info.txt)}</span>
      ${info.ok ? "" : `<span class="task-bar"><i style="width:${clamp(info.pct*100,0,100).toFixed(0)}%"></i></span>`}` : ""}${info ? `</button><svg class="ico task-chev" aria-hidden="true"><use href="#i-next"/></svg>` : `</span>`}
    ${t.suggested ? "" : `<button class="del" data-del="${t.id}" aria-label="${tx("Sil")}">×</button>`}
  </div>`;
}

function wirePastBar(key){
  const bt = document.getElementById("back-today");
  if (bt) bt.onclick = () => {
    viewDate = null; calSel = today();
    saveState(state); render(); window.scrollTo(0,0);
  };
  const go = d => {
    const k = shiftDays(key, d);
    if (k >= today()) { viewDate = null; calSel = today(); }
    else { ensureDay(k); viewDate = k; calSel = k; }
    resetMealUI();          /* açık besin paneli başka güne taşınmasın */
    saveState(state); render(); window.scrollTo(0,0);
  };
  const pp = document.getElementById("pd-prev"); if (pp) pp.onclick = () => go(-1);
  const pn = document.getElementById("pd-next"); if (pn) pn.onclick = () => go(1);
}

/* İlk kurulumun kg/lb cetvelleri ve bu cetvellerin kayıttaki kg karşılıkları. */
const DAILY_WEIGHT_KG = [30, 200];
const DAILY_WEIGHT_LB = [60, 440];
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const validStoredWeight = kg => inRange(kg, Math.round(DAILY_WEIGHT_LB[0] * KG_PER_LB * 1000) / 1000, DAILY_WEIGHT_KG[1]);

function readDecimal(value){
  const normalized = value.trim().replace(",", ".");
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) ? Number(normalized) : NaN;
}

/* Program hesabı tüm ekranlarda kullanılır. Eski kayıttaki hatalı kilo hedeflere taşınmasın. */
const calculateProgram = buildProgram;
buildProgram = function(profile, weightKg, adjustment){
  const fallback = validStoredWeight(profile.startWeight) ? profile.startWeight : 70; // İlk kurulumun varsayılan kilosu.
  const kg = validStoredWeight(weightKg) ? weightKg : fallback;
  return calculateProgram(profile, kg, Number.isFinite(adjustment) ? adjustment : 0);
};

function wireDailyWeight(entry){
  const el = document.getElementById("i-weight");
  if (!el) return;
  const error = document.getElementById("i-weight-err");
  el.onchange = async () => {
    const raw = el.value.trim();
    const n = readDecimal(raw);
    const bounds = isImp() ? DAILY_WEIGHT_LB : DAILY_WEIGHT_KG;
    if (raw && !inRange(n, ...bounds)){
      el.setAttribute("aria-invalid", "true");
      error.textContent = tx("Kiloyu {0} ile {1} {2} arasında gir.", [...bounds, wUnit()]);
      return;
    }
    el.removeAttribute("aria-invalid");
    error.textContent = "";
    if (raw) entry.weight = wSave(n);
    else delete entry.weight;
    await saveState(state); render();
  };
}

function wireToday(entry, program, key){
  key = key || today();
  /* mark: elle girildiğini kaydeden bayrak; günlük devralmadan önce sorulur. */
  /* conv: ekrandaki birimden kayıttaki metrik değere çevirir (units.js). */
  const bind = (id, field, int, mark, conv) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.onchange = async () => {
      const n = num(el.value);
      if (n === null){ delete entry[field]; if (mark) delete entry[mark]; }
      else { entry[field] = conv ? conv(n) : int ? Math.round(n) : n; if (mark) entry[mark] = true; }
      await saveState(state); render();
    };
  };
  wireDailyWeight(entry);
  wireSleep(entry);
  app.querySelectorAll("[data-cup]").forEach(b => b.onclick = async () => {
    haptic("light");
    const i = +b.dataset.cup, cur = cupsOf(entry.water);
    const n = (i + 1 === cur) ? i : i + 1;          /* son dolu bardağa dokunmak onu boşaltır */
    if (n) entry.water = Math.round(n * cupMl()); else delete entry.water;
    await saveState(state); render();
  });
  bind("i-kcal","kcal",true,"kcalManual"); bind("i-water","water",true,null,vIn);
  const st = document.getElementById("i-steps");
  if (st) st.onchange = async () => {
    const n = num(st.value);
    if (n === null || n < 0) delete entry.steps; else entry.steps = Math.round(n);
    await saveState(state); render();
  };

  app.querySelectorAll("[data-goal]").forEach(b => b.onclick = () => {
    const k = b.dataset.goal;
    if (k === "protein"){ navTo(() => goToTask("protein", key), 1); return; }
    if (goalOpen === k){
      const row = b.closest(".g");
      goalOpen = null;
      if (reduceMotion()){ render(); return; }
      row.classList.add("closing");
      setTimeout(render, 190);
      return;
    }
    goalOpen = k; goalJust = k;
    render();
  });
  goalJust = null;
  /* halka eski değerinden yenisine dolar; yeni biten hedef parıldar */
  const gd = app.querySelector("details.gd");
  if (gd) gd.ontoggle = () => { doneOpen = gd.open; };
  const fct = document.getElementById("fc-train");
  if (fct) fct.onclick = () => runShortcut("train");
  app.querySelectorAll(".g.just .g-ok").forEach(el => setTimeout(() => sparkle(el), 200));
  /* yeni tamamlanan hedef: kısa parlama (CSS .g.just) ve dokunsal onay */
  /* gün tamamlandıysa tek titreşim: yıldızın yansıması hedefin kendi titreşiminin yerini alır */
  if (skyStrip.buzz){ skyStrip.buzz = false; skyStrip.buzzed = Date.now(); goalRow.buzz = false; haptic("success"); }
  if (goalRow.buzz){ goalRow.buzz = false; haptic("success"); }
  const rn = app.querySelector(".gh-n b.roll");
  if (rn && rn.dataset.to !== rn.dataset.v) requestAnimationFrame(() => requestAnimationFrame(() => rollSet(rn, rn.dataset.to)));
  const ga = document.getElementById("goal-add");
  if (ga) ga.onclick = () => openGoalSheet(key);
  const gc = document.getElementById("gh-cal");
  if (gc) gc.onclick = () => { tab = "calendar"; render(); window.scrollTo(0,0); };

  const quick = (attr, field) => app.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = async () => {
    entry[field] = (entry[field] || 0) + parseInt(b.dataset[attr === "add-water" ? "addWater" : "addKcal"], 10);
    if (field === "kcal") entry.kcalManual = true;
    await saveState(state); render();
  });
  quick("add-water","water"); quick("add-kcal","kcal");

  app.querySelectorAll(".check[data-id]").forEach(b => b.onclick = async () => {
    haptic("light");
    const t = entry.tasks.find(x => String(x.id) === b.dataset.id);
    if (!t) return;
    const info = t.suggested ? autoInfo(t, entry, currentProgram(), key) : null;
    if (info){
      toast(info.ok ? tx("Bu görev girdiğin verilerden işaretlendi.") : tx("Henüz tamamlanmadı. {0}", [(info.why || "")]));
      return;
    }
    t.done = !t.done;
    await saveState(state); render();
    if (t.done){
      const nb = app.querySelector(`.check[data-id="${b.dataset.id}"]`);
      sparkle(nb);
    }
  });

  app.querySelectorAll("[data-goto]").forEach(b => b.onclick = () => goToTask(b.dataset.goto, key));

  app.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    entry.tasks = entry.tasks.filter(x => String(x.id) !== b.dataset.del);
    await saveState(state); render();
  });

  const gtr = document.getElementById("go-train");
  if (gtr) gtr.onclick = () => { tab = "plan"; planTab = "today"; render(); window.scrollTo(0,0); };
  const sc = document.getElementById("today-sc");
  if (sc) sc.onclick = () => runShortcut(sc.dataset.sc, sc.dataset.slot);
  wireFolds();

}

/* Vücut ölçüleri Ben sayfasında girilir. */
function wireBody(entry){
  if (!entry) return;
  const yagEl = document.getElementById("bd-yag");
  if (yagEl) yagEl.onchange = async () => {
    const n = num(yagEl.value);
    entry.body = entry.body || {};
    if (n === null || n <= 2 || n >= 70) delete entry.body.yag; else entry.body.yag = Math.round(n*10)/10;
    if (!Object.keys(entry.body).length) delete entry.body;
    /* Program hesabı en son girilen yağ oranını kullansın. */
    const last = bodySeries("yag", 3650).pop();
    if (last) state.profile.bodyFat = last.v;
    await saveState(state); render();
  };

  BODY.forEach(([k]) => {
    const el = document.getElementById("bd-" + k);
    if (!el) return;
    el.onchange = async () => {
      entry.body = entry.body || {};
      const n = num(el.value);
      if (n === null) delete entry.body[k]; else entry.body[k] = lIn(n);
      if (!Object.keys(entry.body).length) delete entry.body;
      await saveState(state); render();
    };
  });
}
