"use strict";

/* ---------------- depolama ---------------- */
/* Uygulama sürümü: Ayarlar'da ve yedek dosyasında görünür. Değişiklikler CHANGELOG.md'de. */
const APP_VERSION = "1.28.3";

/* Kayıt, KEY altında tek bir JSON olarak durur. Eski adla (OLD_KEYS) kaydedilmiş veri
   ilk açılışta okunur ve yeni adla yazılır; eski kayıt yedek olarak yerinde bırakılır. */
const KEY = "starboard-state";
const OLD_KEYS = ["saglik-takip-v1"];
let loadedFromOldKey = false;

/* Yeni kayıt kimliği: aynı milisaniyede üretilse bile her çağrıda artan tamsayı.
   Eski kayıtlardaki ondalık kimlikler okunmaya devam eder; yalnızca yeni üretim değişir. */
let sonId = 0;
function newId(){
  let t = Date.now();
  if (t <= sonId) t = sonId + 1;
  sonId = t;
  return t;
}
/* İki sekme aynı milisaniyede aynı kimliği üretebilir. Kayıt eklenecek listede
   bu kimlik varsa bir artırarak boş bir tamsayı seçilir. */
function uniqueId(list){
  const used = new Set();
  if (Array.isArray(list)) for (const x of list) used.add(x && typeof x === "object" ? x.id : x);
  let id = newId();
  while (used.has(id)) id += 1;
  if (id > sonId) sonId = id;
  return id;
}

async function readKey(k){
  if (window.storage) {
    try { const r = await window.storage.get(k); if (r && r.value) return JSON.parse(r.value); }
    catch(e){ /* kayıt yok */ }
  }
  try { const raw = localStorage.getItem(k); if (raw) return JSON.parse(raw); } catch(e){}
  return null;
}

async function loadState(){
  loadedFromOldKey = false;
  const cur = await readKey(KEY);
  if (cur) return cur;
  for (const k of OLD_KEYS){
    const old = await readKey(k);
    if (old){ loadedFromOldKey = true; return old; }
  }
  return null;
}

async function clearState(){
  for (const k of [KEY, ...OLD_KEYS]){
    if (window.storage) { try { await window.storage.delete(k); } catch(e){} }
    try { localStorage.removeItem(k); } catch(e){}
  }
}

/* ---------------- veri sürümü ----------------
   Kaydın biçimi değiştiğinde SCHEMA bir artırılır ve MIGRATIONS'a eski sürümden
   bir sonrakine taşıyan adım eklenir. Adımlar sırayla çalışır, böylece çok eski
   bir kayıt ya da yedek de güncel biçime gelir. Kural: bir adım yayınlandıktan
   sonra değiştirilmez; yeni değişiklik yeni adım olarak eklenir. */
const SCHEMA = 4;
const MIGRATIONS = {
  /* 1 -> 2: antrenman ortamı zorunlu alan oldu; tamamlanan günlere yıldız damgası eklendi. */
  1: s => {
    if (!s.profile.venue) s.profile.venue = "gym";
    if (!s.starred){
      s.starred = 1;
      const keep = state; state = s;      /* damgalama geçerli kayıt üzerinde çalışır */
      try { stampAllStars(); } finally { state = keep; calcReset(); }
    }
  },
  /* 2 -> 3: haftanın takımyıldızı kayda yazılır (s.sky: hafta başı -> kimlik). Geçmiş haftalar
     eski formülün adıyla yazılır, böylece değişmez; bu hafta beşi tamamladıysa onun adı da korunur,
     yoksa ilk açılışta yeni kurala göre seçilir. Hafta kapanışı gelecek haftadan başlar. */
  2: s => {
    if (!s.sky) s.sky = {};
    const cw = weekStart(today());
    const keep = state; state = s;
    calcReset();
    try {
      for (const ws of new Set(Object.keys(s.days || {}).map(weekStart))){
        if (s.sky[ws] || ws > cw || (ws === cw && !weekInfo(ws).done)) continue;
        s.sky[ws] = legacyConst(ws).id;
      }
    } finally { state = keep; calcReset(); }
    if (!s.skyClosed) s.skyClosed = shiftDays(cw, -7);
  },
  /* 3 -> 4: ödül öğünü kullanımları kayıtta (s.cheat.uses); harcama pencereden hesaplanır. */
  3: s => {
    const normUse = u => {
      if (!u || typeof u !== "object") return null;
      const day = typeof u.day === "string" ? u.day : null;
      const kind = u.kind === "meal" || u.kind === "day" ? u.kind : null;
      return day && kind ? { day, kind } : null;
    };
    const normCheat = c => {
      const uses = Array.isArray(c.uses) ? c.uses.map(normUse).filter(Boolean) : [];
      const lastUse = c.lastUse === null || typeof c.lastUse === "string" ? c.lastUse : null;
      return { uses, lastUse };
    };
    if (!s.cheat || typeof s.cheat !== "object") s.cheat = { uses: [], lastUse: null };
    else {
      const c = normCheat(s.cheat);
      s.cheat = { uses: c.uses, lastUse: c.lastUse };
    }
  }
};

/* Kaydı güncel biçime taşır. newer: kayıt bu sürümün tanımadığı daha yeni bir biçimde. */
function migrateState(s){
  if (!s || typeof s !== "object" || !s.profile) return { changed:false, newer:false };
  let v = Number.isInteger(s.v) && s.v >= 1 ? s.v : 1;
  if (v > SCHEMA) return { changed:false, newer:true };
  let changed = false;
  while (v < SCHEMA){ MIGRATIONS[v](s); v++; changed = true; }
  if (s.v !== SCHEMA){ s.v = SCHEMA; changed = true; }
  return { changed, newer:false };
}

async function saveState(s){
  calcReset();                 /* veri değişti: gün puanları yeniden hesaplansın */
  /* 1.17.0 doğum tarihini tanımaz. Yaş alanını geri dönüş için güncel tut. */
  const age = ageFromBirthDate(s.profile?.birthDate);
  if (age !== null) s.profile.age = age;
  const v = JSON.stringify(s);
  if (window.storage) { try { await window.storage.set(KEY, v); } catch(e){} }
  /* iPhone'da hatırlatmalar güncel veriye göre yeniden kurulsun (reminders.js). */
  if (typeof rescheduleSoon === "function") rescheduleSoon();
  try { localStorage.setItem(KEY, v); } catch(e){}
}

/* ---------------- tarih ---------------- */
const dayKey = d => new Date(d.getTime() - d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const today = () => dayKey(new Date());
const shiftDays = (key, n) => { const d = new Date(key + "T12:00:00"); d.setDate(d.getDate() + n); return dayKey(d); };
const isoWeekday = key => { const w = new Date(key + "T12:00:00").getDay(); return w === 0 ? 7 : w; };
const prettyDate = key => new Date(key + "T12:00:00").toLocaleDateString(locale(), { day:"numeric", month:"long" });
const weekdayName = key => new Date(key + "T12:00:00").toLocaleDateString(locale(), { weekday:"long" });
/* 1 Ocak 2024 pazartesi: başka dillerde gün adları tarayıcıdan alınır. */
const wdNames = style => [""].concat([1,2,3,4,5,6,7].map(n => new Date(2024, 0, n).toLocaleDateString(locale(), { weekday:style })));
const WD_NAMES = LANG === "tr" ? ["","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi","Pazar"] : wdNames("long");
/* Kısaltmalar ayrı: "Pazartesi".slice(0,3) ile "Pazar".slice(0,3) aynı çıkıyor. */
const WD_SHORT = LANG === "tr" ? ["","Pzt","Sal","Çar","Per","Cum","Cmt","Paz"] : wdNames("short");
