"use strict";

/* ---- ayarlar ---- */
function settingsHealthNote(p){
  const on = !!p.healthFlag;
  return `<div class="field">
    <span class="lbl">${tx("Sağlık notu")}</span>
    <label for="s-health-flag" style="display:flex;align-items:flex-start;gap:12px;margin-top:8px;cursor:pointer;font-weight:500;line-height:1.45">
      <input id="s-health-flag" type="checkbox"${on ? " checked" : ""} style="margin-top:3px">
      <span><b style="display:block;font-weight:600">${tx("Hamilelik veya emzirme dönemindeyim, hekimim tıbbi bir diyet önerdi ya da yeme bozukluğu geçmişim var")}</b>
      <i class="metric-note" style="display:block;margin-top:4px;font-style:normal">${tx("İstersen işaretle. Bu bilgi yalnızca cihazında kalır.")}</i></span>
    </label>
    <p class="metric-note" id="s-health-warn"${on ? "" : " hidden"} style="margin-top:10px">${tx("Bunun için hekiminle konuşmanı öneririz")}</p>
  </div>`;
}

function settingsView(){
  const p = state.profile;
  const sel = (v, k) => v === k ? " selected" : "";
  const routines = state.routines || [];
  const cuisine = currentCuisine();

  return `
  <section>
    <h2>${tx("Profil")}</h2>
    <div class="field"><label for="s-nm">${tx("Adın")}</label><input id="s-nm" type="text" value="${esc(p.name || "")}" placeholder="${tx("Seni nasıl selamlayalım?")}" autocomplete="given-name"></div>
    <div class="row">
      ${isImp()
        ? `<div class="field"><label for="s-hft">${tx("Boy ({0})", ["ft"])}</label><input id="s-hft" type="number" inputmode="numeric" value="${heightFtIn(p.height)[0]}"></div>
      <div class="field"><label for="s-hin">in</label><input id="s-hin" type="number" inputmode="numeric" value="${heightFtIn(p.height)[1]}"></div>`
        : `<div class="field"><label for="s-h">${tx("Boy ({0})", ["cm"])}</label><input id="s-h" type="number" inputmode="decimal" value="${p.height}"></div>`}
      <div class="field">${p.birthDate
        ? `<label for="s-birth-0">${tx("Doğum tarihi")}</label>${birthFields("s-birth", p.birthDate.split("-").reverse())}
          <div id="s-birth-error" class="metric-note" aria-live="polite"></div>`
        : `<label for="s-age">${tx("Yaş")}</label><input id="s-age" type="number" inputmode="numeric" value="${esc(String(p.age || ""))}">`}</div>
    </div>
    <div class="field"><label for="s-tw">${tx("Hedef kilo ({0})", [(wUnit())])}</label>
      <input id="s-tw" type="number" inputmode="decimal" value="${typeof p.targetWeight === "number" ? +wOut(p.targetWeight).toFixed(1) : ""}" placeholder="${tx("isteğe bağlı")}"></div>
    <div class="field"><label for="s-bf">${tx("Yağ oranı (%)")}</label>
      <input id="s-bf" type="number" inputmode="decimal" value="${p.bodyFat ?? ""}" placeholder="${tx("bilmiyorsan boş")}"></div>
    <div class="field"><label for="s-sex">${tx("Cinsiyet")}</label>
      <select id="s-sex"><option value="male"${sel(p.sex,"male")}>${tx("Erkek")}</option><option value="female"${sel(p.sex,"female")}>${tx("Kadın")}</option><option value="none"${sel(p.sex,"none")}>${tx("Belirtmek istemiyorum")}</option></select></div>
    <div class="field"><label>${tx("Avatarın")}</label>${avatarPicker(avKey(p),"st")}</div>
    <div class="field"><label for="s-act">${tx("Aktivite seviyesi")}</label>
      <select id="s-act">${Object.entries(ACTIVITY).map(([k,v])=>`<option value="${k}"${sel(p.activity,k)}>${v.label} (${v.d})</option>`).join("")}</select></div>
    <div class="field"><label for="s-goal">${tx("Hedef")}</label>
      <select id="s-goal">${Object.entries(GOAL).map(([k,v])=>`<option value="${k}"${sel(p.goal,k)}>${v.label}</option>`).join("")}</select></div>
    ${settingsHealthNote(p)}
    <button id="s-save">${tx("Kaydet")}</button>
  </section>

  <section>
    <h2>${tx("Kişiselleştirme")}</h2>
    <label>${tx("Dil")}</label>
    <div class="chips">${LANGS.map(([k,l]) =>
      `<button class="chip${LANG === k ? " sel" : ""}" data-slang="${k}">${l}</button>`).join("")}</div>
    <div style="height:16px"></div>
    <label>${tx("Mutfak")}</label>
    <div class="chips">${Object.entries(CUISINES).map(([k,l]) =>
      `<button class="chip${cuisine === k ? " sel" : ""}" data-scuisine="${k}" aria-pressed="${cuisine === k}">${l}</button>`).join("")}</div>
    <div style="height:16px"></div>
    <label>${tx("Birimler")}</label>
    <div class="chips">${UNIT_SYSTEMS.map(([k,l]) =>
      `<button class="chip${unitSys() === k ? " sel" : ""}" data-sunit="${k}">${l}</button>`).join("")}</div>
    <div style="height:16px"></div>
    <label>${tx("Tema")}</label>
    <div class="chips">${THEMES.map(([k,l]) =>
      `<button class="chip${(p.theme || "auto") === k ? " sel" : ""}" data-sth="${k}">${l}</button>`).join("")}</div>
    <div style="height:16px"></div>
    <label>${tx("Spor programı")}</label>
    <div class="chips">
      <button class="chip${p.noPlan ? "" : " sel"}" data-splan="on">${tx("Açık")}</button>
      <button class="chip${p.noPlan ? " sel" : ""}" data-splan="off">${tx("Kapalı")}</button>
    </div>
    <div style="height:16px"></div>
    ${p.noPlan ? "" : `
    <label>${tx("Antrenman günlerin")}</label>
    <div class="chips">${[1,2,3,4,5,6,7].map(n =>
      `<button class="chip${(p.days || OB_DEFAULT_DAYS(p.activity)).includes(n) ? " sel" : ""}" data-sday="${n}">${WD_SHORT[n]}</button>`).join("")}</div>
    <div class="metric-note" style="margin:8px 0 16px">${p.days?.length === 0 ? tx("Gün seçilmemiş.") : ""}</div>`}
    <label>${tx("Kaçındığın yerler")}</label>
    <div class="chips">${AVOID_ZONES.map(([k,l]) =>
      `<button class="chip${(p.avoid || []).includes(k) ? " sel" : ""}" data-savoid="${k}">${l}</button>`).join("")}</div>
    <div style="height:16px"></div>
    <label>${tx("Uyku hedefin")}</label>
    <div class="chips">${[6,7,8,9].map(n =>
      `<button class="chip${sleepMin() === n ? " sel" : ""}" data-ssleep="${n}">${tx("{0}-{1} saat", [(n), (n+2)])}</button>`).join("")}</div>
    <div style="height:16px"></div>
    <div class="row"><button class="ghost" id="s-meal-prefs" aria-haspopup="dialog">${tx("Önerileri kendine göre ayarla")}</button></div>
  </section>

  ${remindersSection()}

  ${healthSection()}

  <section>
    <h2>${tx("Tekrar eden görevler")} <span class="count">${routines.length}</span></h2>
    ${routines.length ? routines.map(r => `<div class="rt">${iconBox("repeat")}
      <div class="m"><h3>${esc(r.title)}</h3><p>${r.days.length === 7 ? tx("Her gün") : r.days.map(d => WD_SHORT[d]).join(", ")}</p></div>
      <button class="del" data-rt-del="${r.id}" aria-label="${tx("Sil")}">×</button></div>`).join("")
      : `<div class="empty">${tx("Her gün tekrarlanmasını istediğin görevleri buraya ekle: ilaç, vitamin, yürüyüş.")}</div>`}
    <div class="field" style="margin-top:14px"><label for="rt-title">${tx("Yeni tekrar eden görev")}</label>
      <input id="rt-title" type="text" placeholder="${tx("Örn. D vitamini al")}"></div>
    <div class="chips" style="margin-bottom:12px">
      ${[1,2,3,4,5,6,7].map(d => `<button class="chip sel" data-rt-day="${d}">${WD_SHORT[d]}</button>`).join("")}
    </div>
    <button class="ghost" id="rt-add">${tx("Ekle")}</button>
  </section>

  <section>
    <h2>${tx("Kalori düzeltmesi")}</h2>
    <div class="macro"><span class="lbl">${tx("Haftalık yenilemenin biriktirdiği fark")}</span>
      <span class="v num">${(state.adjustment||0) > 0 ? "+" : ""}${state.adjustment||0} kcal</span></div>
    <button class="ghost" id="s-reset-adj" style="margin-top:12px">${tx("Düzeltmeyi sıfırla")}</button>
  </section>

  <section>
    <h2>${tx("Yedekleme")}</h2>
    <button class="ghost" id="s-export">${tx("JSON olarak indir")}</button>
    <div class="field" style="margin-top:14px"><label for="s-import">${tx("Yedekten geri yükle")}</label>
      <input id="s-import" type="file" accept="application/json,.json"></div>
    <div class="metric-note" id="imp-status">${tx("Ayda bir yedek al.")}</div>
  </section>

  ${aboutSection()}

  <div class="brand-foot">
    <span class="brand-i">${BRAND_IMG}</span>
    <div><b>${tx("Starboard")}</b><i>${IS_NATIVE
      ? tx("Sürüm {0} · veriler yalnızca bu cihazda saklanır; barkod okuttuğunda yalnızca barkod numarası gönderilir.", [(APP_VERSION)])
      : tx("Sürüm {0} · veriler yalnızca bu cihazda saklanır, hiçbir yere gönderilmez.", [(APP_VERSION)])}</i></div>
  </div>
  <div class="foot"><button class="link" id="reset">${tx("Tüm verileri sil")}</button></div>`;
}

function wireSettings(){
  wireReminders();
  wireHealth();
  document.getElementById("s-health-flag")?.addEventListener("change", () => {
    const w = document.getElementById("s-health-warn");
    if (w) w.hidden = !document.getElementById("s-health-flag").checked;
  });
  document.getElementById("s-meal-prefs").onclick = () => openPrefsSheet();
  let stAvatar = avKey(state.profile);
  wireAvatar("st", k => { stAvatar = k; });
  const dateInputs = state.profile.birthDate ? birthInputs("s-birth") : null;
  const showBirthError = msg => { document.getElementById("s-birth-error").textContent = msg; };
  if (dateInputs) wireBirthFields(dateInputs, showBirthError);
  document.getElementById("s-save").onclick = async () => {
    const p = state.profile;
    const h = isImp()
      ? heightFromFtIn(num(document.getElementById("s-hft").value), num(document.getElementById("s-hin").value))
      : num(document.getElementById("s-h").value);
    if (dateInputs){
      const { date, error } = validateProfileBirthDate(dateInputs.map(input => input.value));
      if (error){
        showBirthError(error);
        dateInputs[0].focus();
        return;
      }
      p.birthDate = date;
    } else {
      const age = num(document.getElementById("s-age").value);
      if (age >= 10 && age <= 100) p.age = age;
    }
    if (h && h > 100 && h < 250) p.height = h;
    const bf = num(document.getElementById("s-bf").value);
    p.bodyFat = bf;
    p.name = document.getElementById("s-nm").value.trim().slice(0, 30) || undefined;
    const tw = num(document.getElementById("s-tw").value);
    if (tw !== (p.targetWeight ? +wOut(p.targetWeight).toFixed(1) : null)) { delete p.targetWeeks; delete p.paceWeeks; }
    if (tw && wIn(tw) >= 30 && wIn(tw) <= 300) p.targetWeight = wSave(tw); else delete p.targetWeight;
    p.sex = document.getElementById("s-sex").value;
    p.avatar = stAvatar;
    p.activity = document.getElementById("s-act").value;
    p.goal = document.getElementById("s-goal").value;
    if (!PACE[p.goal]){ delete p.targetWeeks; delete p.paceWeeks; }
    const healthOn = !!document.getElementById("s-health-flag")?.checked;
    if (healthOn){ p.healthFlag = true; p.cheatEligible = false; }
    else { delete p.healthFlag; delete p.cheatEligible; }
    await saveState(state);
    tab = "today"; render(); window.scrollTo(0,0);
  };

  const save = async () => { await saveState(state); render(); };
  app.querySelectorAll("[data-slang]").forEach(b => b.onclick = () => setLang(b.dataset.slang));
  app.querySelectorAll("[data-scuisine]").forEach(b => b.onclick = async () => {
    const c = b.dataset.scuisine;
    if (!CUISINES[c]) return;
    mealPrefs().cuisine = c;
    await saveState(state);
    render();
  });
  app.querySelectorAll("[data-sunit]").forEach(b => b.onclick = async () => {
    state.profile.units = b.dataset.sunit; await save();
  });
  app.querySelectorAll("[data-sth]").forEach(b => b.onclick = () => {
    openThemeSheet(b.dataset.sth, async t => {
      state.profile.theme = t; applyTheme(t); await save();
    });
  });
  app.querySelectorAll("[data-ssleep]").forEach(b => b.onclick = async () => {
    state.profile.sleepMin = Number(b.dataset.ssleep); await save();
  });
  app.querySelectorAll("[data-splan]").forEach(b => b.onclick = async () => {
    const off = b.dataset.splan === "off";
    if (off) state.profile.noPlan = true;
    else {
      delete state.profile.noPlan;
      if (!Array.isArray(state.profile.days))
        state.profile.days = OB_DEFAULT_DAYS(state.profile.activity);
      state.profile.programId = defaultProgramId(state.profile.venue || "gym",
        state.profile.activity, state.profile.days, state.profile.goal);
    }
    await saveState(state); render();
  });
  app.querySelectorAll("[data-savoid]").forEach(b => b.onclick = async () => {
    const p2 = state.profile, z = b.dataset.savoid;
    p2.avoid = p2.avoid || [];
    const i = p2.avoid.indexOf(z);
    if (i >= 0) p2.avoid.splice(i, 1); else p2.avoid.push(z);
    await save();
  });
  app.querySelectorAll("[data-sday]").forEach(b => b.onclick = async () => {
    const p2 = state.profile, n = Number(b.dataset.sday);
    p2.days = (p2.days || OB_DEFAULT_DAYS(p2.activity)).slice();
    const i = p2.days.indexOf(n);
    if (i >= 0) p2.days.splice(i, 1); else p2.days.push(n);
    p2.days.sort((a, b2) => a - b2);
    /* Gün sayısı değiştiyse aynı ortamda uygun frekanslı programa geç. */
    const cur = PROGRAMS[p2.programId];
    if (p2.programId !== "custom" && (!cur || cur.freq !== p2.days.length)) p2.programId = defaultProgramId(p2.venue, p2.activity, p2.days, p2.goal);
    await save();
  });

  const days = new Set([1,2,3,4,5,6,7]);
  app.querySelectorAll("[data-rt-day]").forEach(b => b.onclick = () => {
    const d = Number(b.dataset.rtDay);
    if (days.has(d)) { days.delete(d); b.classList.remove("sel"); }
    else { days.add(d); b.classList.add("sel"); }
  });

  document.getElementById("rt-add").onclick = async () => {
    const el = document.getElementById("rt-title");
    const title = el.value.trim();
    if (!title || !days.size) return;
    state.routines = state.routines || [];
    state.routines.push({ id: Date.now()+Math.random(), title, days:[...days].sort() });
    /* Bugün de geçerliyse hemen listeye düşsün. */
    const entry = state.days[today()];
    if (entry && [...days].includes(isoWeekday(today())))
      entry.tasks.push({ id: Date.now()+Math.random(), title, done:false, suggested:false, rt:true });
    el.value = "";
    await saveState(state); render();
  };

  app.querySelectorAll("[data-rt-del]").forEach(b => b.onclick = async () => {
    state.routines = (state.routines || []).filter(r => String(r.id) !== b.dataset.rtDel);
    await saveState(state); render();
  });

  document.getElementById("s-reset-adj").onclick = async () => {
    state.adjustment = 0; state.lastRefreshAt = null;
    await saveState(state); render();
  };

  document.getElementById("s-export").onclick = () => exportData(document.getElementById("imp-status"));
  document.getElementById("s-import").onchange = (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (f) importData(f, document.getElementById("imp-status"));
  };

  document.getElementById("reset").onclick = async () => {
    if (!confirm(tx("Tüm veriler silinecek. Emin misin?"))) return;
    state = null; notice = null; tab = "today";
    await clearState();      /* eski adla duran kayıt da silinir, yoksa bir sonraki açılışta geri gelirdi */
    render();
  };
}
