/* Throttle Tribe by Amar Autos — app logic */
(() => {
"use strict";
const CFG = window.RIDE_CONFIG || {};
const APP_NAME = CFG.appName || "Throttle Tribe";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k,v){ try { localStorage.setItem(k, v); } catch(e){} },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const BIKES = ["Classic 350","Bullet 350","Hunter 350","Meteor 350","Goan Classic 350","Himalayan 450","Guerrilla 450","Scram 440","Interceptor 650","Continental GT 650","Super Meteor 650","Shotgun 650","Bear 650","Classic 650","Other"];
const COLORS = ["#F78154","#7BD389","#F2C14E","#B8A1FF","#5FD3D9","#FF9EC4","#C3E86B","#FFB870","#E6A0FF","#8FD1FF"];
// Radio genres. Each one merges a few radio-browser.info searches (by tag and by station name),
// because many Indian genres have only a handful of stations tagged with India as the country.
const STATION_CATS = {
  fav: [],
  top: ["countrycode=IN"],
  bollywood: ["tag=bollywood", "tag=hindi"],
  oldies: ["name=purane", "name=evergreen&countrycode=IN", "name=kishore", "name=rafi", "name=lata", "name=mukesh", "tag=retro&countrycode=IN"],
  punjabi: ["tag=punjabi", "name=punjabi"],
  party: ["tag=edm", "name=remix", "tag=dance&countrycode=IN"],
  lofi: ["tag=lofi", "tag=chillout"],
  english: ["tag=top%2040", "tag=pop&countrycode=US", "tag=hits&countrycode=GB"],
  devotional: ["name=bhakti", "tag=devotional&countrycode=IN"],
  ghazal: ["name=ghazal", "tag=ghazal", "name=sufi%20soul"]
};
const STATION_TAGS = Object.keys(STATION_CATS);
const RB_HOSTS = ["https://de1.api.radio-browser.info", "https://nl1.api.radio-browser.info", "https://at1.api.radio-browser.info"];
const RB_SKIP = /quran|reading of|jesus|catholic|church|sermon|bible/i;

// ---------- language ----------
let LANG = store.get("aa_lang") || ((navigator.language || "").toLowerCase().startsWith("hi") ? "hi" : "en");
function t(k, v){
  const d = (window.I18N[LANG] || {})[k] ?? window.I18N.en[k] ?? k;
  return String(d).replace(/\{(\w+)\}/g, (_, n) => (v && v[n] != null) ? v[n] : "");
}
function applyLang(){
  document.documentElement.lang = LANG;
  $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$(".langsw button").forEach(b => b.classList.toggle("on", b.dataset.lang === LANG));
  $("#inName").placeholder = t("namePh");
  $("#inCode").placeholder = t("codePh");
  $("#inPhone").placeholder = t("phonePh");
  $("#searchIn").placeholder = t("searchPh");
  $("#inRideName").placeholder = t("rideNamePh");
  $("#ytIn").placeholder = CFG.youtubeApiKey ? t("ytSearchPh") : t("ytLinkPh");
  $("#tabRadio").textContent = t("radioStations");
  $("#btnUpdate").textContent = t("checkUpdate");
  $("#brandEyebrow").textContent = t("byBrand", { brand: CFG.brand || "Amar Autos", dealer: t("dealerLine") });
  $$("[data-ia]").forEach(el => el.setAttribute("aria-label", t(el.dataset.ia)));
  renderBikes();
  if (!$("#scrJoin").hidden && !$("#home").hidden && ME) $("#helloOut").textContent = t("hello", { name: ME.name.split(" ")[0] });
  if (!$("#shRadio").hidden) { renderStations(); setYtStatus(); }
  // Android pop-ups and messages follow the app language too.
  if (NATIVE && NATIVE.setLang) try { NATIVE.setLang(LANG); } catch(e){}
  $("#appNameOut").textContent = APP_NAME;
  document.title = APP_NAME + " · " + (CFG.brand || "Amar Autos");
  if (setup.active) renderPoints();
  if (R.code) { renderAll(); renderQuick(); renderMusic(); updateVoiceUI(); renderMsgLog(); renderPinned(); }
}
$$(".langsw button").forEach(b => b.addEventListener("click", () => { LANG = b.dataset.lang; store.set("aa_lang", LANG); applyLang(); }));

// ---------- helpers ----------
function distM(a, b){
  const R0 = 6371000, r = Math.PI/180;
  const dLat = (b.lat-a.lat)*r, dLng = (b.lng-a.lng)*r;
  const h = Math.sin(dLat/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLng/2)**2;
  return 2*R0*Math.asin(Math.sqrt(h));
}
const fmtDist = m => m == null || !isFinite(m) ? "–" : m < 1000 ? Math.round(m/10)*10 + " m" : (m/1000).toFixed(m < 10000 ? 1 : 0) + " km";
const fmtClock = d => d.toLocaleTimeString(LANG === "hi" ? "hi-IN" : "en-IN", { hour: "numeric", minute: "2-digit" });
function fmtDur(sec){ const h = Math.floor(sec/3600), m = Math.round((sec%3600)/60); return h ? `${h}:${String(m).padStart(2,"0")}` : `0:${String(m).padStart(2,"0")}`; }
function ago(ts){
  const s = Math.max(0, Math.round((now()-ts)/1000));
  if (s < 25) return t("justNow");
  if (s < 60) return t("secAgo", { n: s });
  const m = Math.round(s/60);
  return m < 60 ? t("minAgo", { n: m }) : t("hrAgo", { n: Math.round(m/60) });
}
const initials = n => (String(n||"").trim().split(/\s+/).slice(0,2).map(w => w[0]||"").join("") || "?").toUpperCase();
function colorFor(id){ let h = 0; for (const ch of String(id)) h = (h*31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; }
const navUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
const cleanCode = s => String(s||"").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
function genCode(){ const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let c = ""; for (const x of crypto.getRandomValues(new Uint32Array(6))) c += a[x % a.length]; return c; }
const cleanPhone = s => String(s||"").replace(/[^\d+]/g, "").slice(0, 14);
let toastT = null;
function toast(msg, ms){
  const el = $("#toast"); if (!el) return;
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms || 3500);
}
// Native helpers provided by the Android app (absent in a normal browser)
const NATIVE = window.AndroidBridge || null;
window.__onTtsDone = () => { ttsTalking = false; applyVolumes(); };
function vibrate(p){
  try {
    if (NATIVE && NATIVE.vibrate) { NATIVE.vibrate(JSON.stringify([].concat(p))); return; }
    navigator.vibrate && navigator.vibrate(p);
  } catch(e){}
}
function speak(text){
  try {
    if (NATIVE && NATIVE.speak) { ttsTalking = true; applyVolumes(); NATIVE.speak(String(text), LANG === "hi" ? "hi-IN" : "en-IN"); return; }
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG === "hi" ? "hi-IN" : "en-IN";
    u.onstart = () => { ttsTalking = true; applyVolumes(); };
    u.onend = u.onerror = () => { ttsTalking = false; applyVolumes(); };
    speechSynthesis.speak(u);
  } catch(e){}
}
function beep(){
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0,.35,.7].forEach(s => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(.001, ctx.currentTime+s);
      g.gain.exponentialRampToValueAtTime(.5, ctx.currentTime+s+.02);
      g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime+s+.25);
      o.start(ctx.currentTime+s); o.stop(ctx.currentTime+s+.3);
    });
  } catch(e){}
}
function show(id){ ["#scrJoin","#scrSetup","#scrRide","#scrSummary"].forEach(s => { $(s).hidden = s !== id; }); }
async function getJSON(url){ const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); }

// ---------- Firebase ----------
let db = null, uid = null, srvOffset = 0, authP = null;
const now = () => Date.now() + srvOffset;
function fbReady(){
  if (authP) return authP;
  const c = CFG.firebase || {};
  if (!c.apiKey || /PASTE/.test(c.apiKey)) return Promise.reject(new Error("config"));
  if (typeof firebase === "undefined" || !firebase.database || !firebase.auth) return Promise.reject(new Error("sdk"));
  firebase.initializeApp(c);
  db = firebase.database();
  db.ref(".info/serverTimeOffset").on("value", s => { srvOffset = s.val() || 0; });
  authP = firebase.auth().signInAnonymously().then(cred => { uid = cred.user.uid; return uid; });
  authP.catch(() => { authP = null; });
  return authP;
}
function fbErr(e){
  console.warn(e);
  const m = e && (e.code || e.message) || "";
  if (m === "config") return t("errConfig");
  if (m === "sdk") return t("errSdk");
  if (/admin-restricted|operation-not-allowed/.test(m)) return t("errAnon");
  if (/unauthorized-domain|requests-from-referer|API_KEY_HTTP_REFERRER/i.test(m)) return t("errDomain", { d: location.hostname });
  if (/permission|PERMISSION_DENIED/i.test(m)) return t("errRules");
  return t("errNetwork") + (m ? " (" + m + ")" : "");
}

// ---------- JOIN ----------
// The rider profile is saved on the phone once; after that the rider only types a ride code.
function renderBikes(){
  const cur = $("#inBike").value || store.get("aa_bike") || BIKES[0];
  $("#inBike").innerHTML = BIKES.map(b => `<option value="${esc(b)}">${esc(b === "Other" ? t("otherBike") : b)}</option>`).join("");
  $("#inBike").value = BIKES.includes(cur) ? cur : "Other";
}
renderBikes();
// Accept a bare code, or a whole invite message / link pasted from WhatsApp.
function codeFrom(s){
  s = String(s || "");
  const m = s.match(/[?&]ride=([A-Za-z0-9]{4,8})/) || s.match(/\b([A-HJ-NP-Z2-9]{6})\b/);
  return cleanCode(m ? m[1] : s);
}
const urlCode = cleanCode(new URLSearchParams(location.search).get("ride"));
if (urlCode) $("#inCode").value = urlCode;
$("#inCode").addEventListener("input", e => { const v = e.target.value; e.target.value = v.length > 8 ? codeFrom(v) : cleanCode(v); });
$("#inCode").addEventListener("keydown", e => { if (e.key === "Enter") $("#btnJoin").click(); });

let ME = null;
function savedProfile(){
  const name = store.get("aa_name"), phone = store.get("aa_phone");
  return name && phone ? { name, bike: store.get("aa_bike") || "", phone } : null;
}
function showJoinHome(){
  ME = savedProfile();
  $("#profForm").hidden = !!ME; $("#home").hidden = !ME;
  if (!ME) return;
  $("#meAv").textContent = initials(ME.name);
  $("#meAv").style.background = colorFor(ME.phone);
  $("#helloOut").textContent = t("hello", { name: ME.name.split(" ")[0] });
  $("#meLine").textContent = [ME.bike === "Other" ? "" : ME.bike, ME.phone].filter(Boolean).join(" · ");
  checkRejoin();
}
function editProfile(){
  $("#inName").value = store.get("aa_name") || "";
  $("#inPhone").value = store.get("aa_phone") || "";
  renderBikes();
  $("#btnCancelProf").hidden = !savedProfile();
  $("#profErr").textContent = "";
  $("#home").hidden = true; $("#profForm").hidden = false;
  $("#inName").focus();
}
$("#btnEditProf").addEventListener("click", editProfile);
$("#btnCancelProf").addEventListener("click", showJoinHome);
$("#btnSaveProf").addEventListener("click", () => {
  const name = $("#inName").value.trim().replace(/\s+/g, " ").slice(0, 24);
  const phone = cleanPhone($("#inPhone").value);
  if (!name) { $("#profErr").textContent = t("errName"); $("#inName").focus(); return; }
  if (phone.replace(/\D/g, "").length < 10) { $("#profErr").textContent = t("errPhone"); $("#inPhone").focus(); return; }
  store.set("aa_name", name); store.set("aa_phone", phone); store.set("aa_bike", $("#inBike").value);
  showJoinHome();
  if (!urlCode) setTimeout(() => $("#inCode").focus(), 250);
});
// If this phone was in a ride that is still going, offer a one-tap way back.
async function checkRejoin(){
  const code = store.get("aa_joined");
  $("#btnRejoin").hidden = true;
  if (!code) return;
  try {
    await fbReady();
    const snap = await db.ref(`rides/${code}/meta`).get();
    const m = snap.val();
    if (!m || (m.createdAt && now() - m.createdAt > 2*24*3600*1000)) { store.del("aa_joined"); return; }
    $("#rejoinTitle").textContent = t("rejoin");
    $("#rejoinSub").textContent = `${m.name || ""} · ${code}`;
    $("#btnRejoin").hidden = false;
    $("#btnRejoin").onclick = () => { if (savedProfile()) { ME = savedProfile(); enterRide(code, m); } };
  } catch(e){}
}
$("#btnJoin").addEventListener("click", async () => {
  $("#joinErr").textContent = "";
  ME = savedProfile(); if (!ME) return editProfile();
  const code = codeFrom($("#inCode").value);
  if (code.length < 4) { $("#joinErr").textContent = t("errCode"); $("#inCode").focus(); return; }
  const b = $("#btnJoin"); b.disabled = true; b.classList.add("busy");
  try {
    await fbReady();
    const snap = await db.ref(`rides/${code}/meta`).get();
    if (!snap.exists()) { $("#joinErr").textContent = t("errNoRide"); return; }
    $("#inCode").value = "";
    enterRide(code, snap.val());
  } catch(e) { $("#joinErr").textContent = fbErr(e); }
  finally { b.disabled = false; b.classList.remove("busy"); }
});
$("#btnNew").addEventListener("click", async () => {
  $("#joinErr").textContent = "";
  ME = savedProfile(); if (!ME) return editProfile();
  try { await fbReady(); openSetup(); }
  catch(e) { $("#joinErr").textContent = fbErr(e); }
});

// ---------- CAPTAIN SETUP ----------
const setup = { active: false, map: null, pts: [], idx: 0, markers: [], line: null, route: null };
function openSetup(){
  show("#scrSetup"); setup.active = true;
  setup.pts = [{ role: "start" }, { role: "dest" }]; setup.idx = 0; setup.route = null;
  $("#inRideName").value = "";
  const d = new Date(Date.now() + 36e5); d.setMinutes(0, 0, 0);
  $("#inTime").value = new Date(d.getTime() - d.getTimezoneOffset()*6e4).toISOString().slice(0, 16);
  $("#routeInfo").textContent = "–";
  renderPoints();
}
$("#setupBack").addEventListener("click", () => { setup.active = false; show("#scrJoin"); });
function ptColor(p){ return p.role === "start" ? "#3FB37F" : p.role === "dest" ? "#C8323A" : "#D4A24C"; }
function ptLabel(p, i){ return p.role === "start" ? t("startPoint") : p.role === "dest" ? t("destination") : t("stopN", { n: i }); }
function renderPoints(){
  let stopN = 0;
  $("#pointsList").innerHTML = setup.pts.map((p, i) => {
    if (p.role === "stop") stopN++;
    return `<button class="pt${i === setup.idx ? " active" : ""}" data-i="${i}">
      <span class="dot" style="background:${ptColor(p)}"></span>
      <span class="grow"><span class="nm">${p.name ? esc(p.name) : `<span class="muted">${esc(t("tapToSet"))}</span>`}</span><br><span class="sub">${esc(ptLabel(p, stopN))}</span></span>
      ${p.role === "stop" ? `<span class="rm" data-rm="${i}" aria-label="${esc(t("a_remove"))}">×</span>` : ""}
    </button>`;
  }).join("");
  $("#pickHint").textContent = t("pickHint", { what: ptLabel(setup.pts[setup.idx], 0) });
  $("#btnAddStop").disabled = setup.pts.length >= 5;
}
$("#pointsList").addEventListener("click", e => {
  const rm = e.target.closest("[data-rm]");
  if (rm) { setup.pts.splice(+rm.dataset.rm, 1); setup.idx = Math.min(setup.idx, setup.pts.length - 1); renderPoints(); refreshRoute(); return; }
  const b = e.target.closest(".pt"); if (!b) return;
  setup.idx = +b.dataset.i; renderPoints();
});
$("#btnAddStop").addEventListener("click", () => {
  if (setup.pts.length >= 5) return;
  setup.pts.splice(setup.pts.length - 1, 0, { role: "stop" });
  setup.idx = setup.pts.length - 2; renderPoints();
});
async function setPoint(lat, lng, name){
  const p = setup.pts[setup.idx]; if (!p) return;
  p.lat = lat; p.lng = lng; p.name = name || t("pinnedPlace");
  const i = setup.idx;
  const next = setup.pts.findIndex(x => x.lat == null);
  if (next >= 0) setup.idx = next;
  renderPoints(); refreshRoute();
  if (!name) {
    try {
      const r = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&accept-language=${LANG}`);
      const a = r.address || {};
      const nm = a.suburb || a.neighbourhood || a.village || a.town || a.city_district || a.city || (r.display_name || "").split(",")[0];
      if (nm && setup.pts[i] === p) { p.name = nm; renderPoints(); }
    } catch(e){}
  }
}
$("#searchForm").addEventListener("submit", async e => {
  e.preventDefault();
  const q = $("#searchIn").value.trim(); if (q.length < 2) return;
  const box = $("#searchResults");
  box.hidden = false; box.innerHTML = `<button disabled>${esc(t("searching"))}</button>`;
  try {
    const res = await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=in&accept-language=${LANG}&q=${encodeURIComponent(q)}`);
    box.innerHTML = res.length ? res.map((r, i) => `<button data-i="${i}">${esc(r.display_name)}</button>`).join("") : `<button disabled>${esc(t("noResults"))}</button>`;
    box.onclick = ev => {
      const b = ev.target.closest("button[data-i]"); if (!b) return;
      const r = res[+b.dataset.i];
      box.hidden = true; $("#searchIn").value = "";
      setPoint(+r.lat, +r.lon, (r.name || r.display_name.split(",")[0]).slice(0, 40));
    };
  } catch(err){ box.innerHTML = `<button disabled>${esc(t("errNetwork"))}</button>`; }
});
$("#btnMyLoc").addEventListener("click", () => {
  if (!navigator.geolocation) return;
  $("#setupErr").textContent = "";
  navigator.geolocation.getCurrentPosition(
    p => setPoint(p.coords.latitude, p.coords.longitude, t("myLocation")),
    () => { $("#setupErr").textContent = t("locDenied"); },
    { enableHighAccuracy: true, timeout: 15000 });
});
let routeReq = 0;
async function refreshRoute(){
  const pts = setup.pts.filter(p => p.lat != null);
  setup.route = null; $("#routeInfo").textContent = "–";
  if (pts.length < 2 || setup.pts[0].lat == null || setup.pts[setup.pts.length-1].lat == null) return;
  const my = ++routeReq;
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pts.map(p => p.lng.toFixed(5)+","+p.lat.toFixed(5)).join(";")}?overview=full&geometries=geojson`;
    const r = await getJSON(url);
    if (my !== routeReq || !r.routes || !r.routes[0]) return;
    const rt = r.routes[0];
    let coords = rt.geometry.coordinates.map(c => [+c[1].toFixed(5), +c[0].toFixed(5)]);
    const step = Math.ceil(coords.length / 900);
    if (step > 1) coords = coords.filter((_, i) => i % step === 0 || i === coords.length - 1);
    setup.route = { coords, dist: Math.round(rt.distance), dur: Math.round(rt.duration) };
    $("#routeInfo").textContent = `~${fmtDist(rt.distance)} · ${fmtDur(rt.duration)} h`;
  } catch(e){ $("#routeInfo").textContent = t("routeFail"); }
}
$("#btnCreate").addEventListener("click", async () => {
  const err = $("#setupErr"); err.textContent = "";
  const s = setup.pts[0], d = setup.pts[setup.pts.length - 1];
  if (s.lat == null || d.lat == null) { err.textContent = t("errPoints"); return; }
  const b = $("#btnCreate"); b.disabled = true;
  try {
    let code = genCode();
    for (let i = 0; i < 3 && (await db.ref(`rides/${code}/meta`).get()).exists(); i++) code = genCode();
    const meta = {
      name: ($("#inRideName").value.trim() || t("defaultRideName")).slice(0, 40),
      captain: uid, captainName: ME.name,
      createdAt: firebase.database.ServerValue.TIMESTAMP,
      startTime: $("#inTime").value || "",
      points: setup.pts.filter(p => p.lat != null).map(p => ({ role: p.role, name: String(p.name).slice(0, 40), lat: +p.lat.toFixed(5), lng: +p.lng.toFixed(5) })),
      route: setup.route || null
    };
    await db.ref(`rides/${code}/meta`).set(meta);
    await db.ref(`rides/${code}/music`).set({ dj: uid });
    setup.active = false;
    enterRide(code, Object.assign({}, meta, { createdAt: Date.now() }));
    setTimeout(() => toast(t("rideCreated"), 5000), 600);
  } catch(e){ err.textContent = t("errNetwork"); }
  finally { b.disabled = false; }
});

// ---------- RIDE STATE ----------
const R = {
  code: "", meta: null, isCap: false, riders: {},
  myPos: null, lastPub: { t: 0, lat: null, lng: null }, watch: null, wake: null,
  cum: null, total: 0, regroup: null, msgs: [],
  alerted: {}, refs: [], connected: false
};
let riderRef = null;

function enterRide(code, meta){
  R.code = code; R.meta = meta; R.isCap = meta.captain === uid;
  R.boardHtml = null; R.boardRank = {}; for (const k in lastProg) delete lastProg[k];
  try { history.replaceState(null, "", location.pathname + "?ride=" + code); } catch(e){}
  store.set("aa_joined", code);
  show("#scrRide");
  $("#codeOut").textContent = code;
  $("#rideNameOut").textContent = meta.name || "";
  setupRoute();
  riderRef = db.ref(`rides/${code}/riders/${uid}`);
  const base = { name: ME.name, bike: ME.bike, phone: ME.phone || "", online: true, t: now() };
  riderRef.update(base);
  riderRef.onDisconnect().update({ online: false });
  listen(db.ref(".info/connected"), "value", s => {
    R.connected = !!s.val();
    const p = $("#connPill"); p.classList.toggle("on", R.connected);
    p.querySelector("span").textContent = R.connected ? t("live") : t("connecting");
    if (R.connected) { riderRef.update({ online: true, t: now() }); riderRef.onDisconnect().update({ online: false }); }
  });
  listen(db.ref(`rides/${code}/riders`), "value", s => { R.riders = s.val() || {}; scheduleRender(); });
  const since = now() - 10*60*1000;
  listen(db.ref(`rides/${code}/msgs`).limitToLast(40), "child_added", s => onMsg(s.val(), since));
  listen(db.ref(`rides/${code}/sos`).limitToLast(5), "child_added", s => onSos(s.val(), since));
  listen(db.ref(`rides/${code}/regroup`), "value", s => { R.regroup = s.val(); scheduleRender(); renderPinned(); });
  listen(db.ref(`rides/${code}/music`), "value", s => { M.state = s.val() || {}; if (!M.state.dj && R.isCap) db.ref(`rides/${code}/music/dj`).set(uid); renderMusic(); applyMusic(); });
  listen(db.ref(`rides/${code}/requests`), "value", s => { M.requests = s.val() || {}; renderMusic(); });
  trackLoad();
  startGps(); keepAwake();
  $("#btnRegroup").hidden = !R.isCap;
  if (M.pendingShare) { const x = M.pendingShare; M.pendingShare = null; setTimeout(() => onShared(x), 1200); }
  $("#btnVoiceJoin").hidden = !CFG.agoraAppId;
  applyLang();
}
function listen(ref, ev, fn){ ref.on(ev, fn); R.refs.push(() => ref.off(ev, fn)); }

function setupRoute(){
  const rt = R.meta.route;
  R.cum = null; R.total = 0;
  if (rt && rt.coords && rt.coords.length > 1) {
    const c = rt.coords; R.cum = [0];
    for (let i = 1; i < c.length; i++) R.cum.push(R.cum[i-1] + distM({ lat: c[i-1][0], lng: c[i-1][1] }, { lat: c[i][0], lng: c[i][1] }));
    R.total = R.cum[R.cum.length - 1];
  }
}
const destPt = () => (R.meta.points || []).find(p => p.role === "dest");
const lastProg = {};
function progress(pos, id){
  if (!pos) return null;
  if (R.cum) {
    // Project the position onto the route. Where the route passes close to itself (U-turns, flyovers,
    // out-and-back roads), keep the rider on the stretch nearest to where they were last time, so they do not jump.
    const c = R.meta.route.coords, k = Math.cos(pos.lat * Math.PI / 180), DEG = 111320;
    const cand = [];
    let best = Infinity;
    for (let i = 0; i < c.length - 1; i++) {
      const ax = c[i][1] * k, ay = c[i][0], bx = c[i+1][1] * k, by = c[i+1][0], px = pos.lng * k, py = pos.lat;
      const dx = bx - ax, dy = by - ay, len2 = dx*dx + dy*dy;
      const tt = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const qx = ax + tt * dx - px, qy = ay + tt * dy - py, dm = Math.sqrt(qx*qx + qy*qy) * DEG;
      cand.push([dm, R.cum[i] + tt * (R.cum[i + 1] - R.cum[i])]);
      if (dm < best) best = dm;
    }
    const near = cand.filter(x => x[0] <= best + 60);
    const prev = id != null ? lastProg[id] : null;
    let pick = near[0];
    for (const x of near) {
      if (prev == null) { if (x[0] < pick[0]) pick = x; }
      else if (Math.abs(x[1] - prev) < Math.abs(pick[1] - prev)) pick = x;
    }
    if (id != null) lastProg[id] = pick[1];
    return pick[1];
  }
  const d = destPt(); return d ? -distM(pos, d) : 0;
}

// ---------- GPS ----------
function startGps(){
  $("#gpsBanner").hidden = true;
  if (!window.isSecureContext) return gpsFail(t("needHttps"));
  if (!navigator.geolocation) return gpsFail(t("noGeo"));
  if (R.watch != null) navigator.geolocation.clearWatch(R.watch);
  R.watch = navigator.geolocation.watchPosition(p => {
    $("#gpsBanner").hidden = true;
    const c = p.coords;
    // Skip a poor fix (tunnels, flyovers, tall buildings) if a good one arrived recently; it would make riders jump.
    if (c.accuracy > 50 && R.myPos && R.myPos.acc <= 50 && Date.now() - R.myPos.t < 20000) return;
    R.myPos = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, spd: (c.speed != null && c.speed >= 0) ? c.speed : null, t: Date.now() };
    trackAdd(R.myPos);
    publishMe(false); scheduleRender();
  }, err => {
    if (err.code === 1) gpsFail(t("locDenied"));
    else if (!R.myPos) gpsFail(t("noSignal"));
  }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 25000 });
}
function gpsFail(m){ $("#gpsMsg").textContent = m; $("#gpsBanner").hidden = false; }
$("#gpsRetry").addEventListener("click", startGps);
function publishMe(force){
  if (!riderRef || !R.myPos) return;
  const n = Date.now(), moved = R.lastPub.lat == null ? Infinity : distM(R.lastPub, R.myPos);
  if (!force && moved < 15 && n - R.lastPub.t < 8000) return;
  riderRef.update({ lat: +R.myPos.lat.toFixed(6), lng: +R.myPos.lng.toFixed(6),
    spd: R.myPos.spd == null ? null : Math.round(R.myPos.spd * 3.6), t: now(), online: true });
  R.lastPub = { t: n, lat: R.myPos.lat, lng: R.myPos.lng };
}
setInterval(() => { if (R.code && riderRef) { publishMe(true); if (!R.myPos) riderRef.update({ t: now(), online: true }); scheduleRender(); } }, 15000);
async function keepAwake(){ try { if ("wakeLock" in navigator) R.wake = await navigator.wakeLock.request("screen"); } catch(e){} }
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") takeNativeShare();
  if (document.visibilityState === "visible" && R.code) { keepAwake(); publishMe(true); applyMusic(); }
});

// ---------- render ----------
let rafPending = false;
let lastRender = 0;
// Redraw at most about once a second: redrawing on every GPS fix replaced the buttons mid-tap.
function scheduleRender(){
  if (rafPending) return; rafPending = true;
  const wait = Math.max(0, 900 - (Date.now() - lastRender));
  setTimeout(() => requestAnimationFrame(() => { rafPending = false; lastRender = Date.now(); renderAll(); }), wait);
}
function people(){
  const n = now(), out = [];
  for (const [id, r] of Object.entries(R.riders)) {
    if (id === uid) continue;
    if (r.ended) continue;
    const age = n - (r.t || 0);
    if (age > 30*60*1000) continue;
    out.push({ id, r, pos: r.lat != null ? { lat: r.lat, lng: r.lng } : null, stale: !r.online || age > 2*60*1000, me: false });
  }
  out.push({ id: uid, r: Object.assign({}, R.riders[uid] || {}, ME, { spd: R.myPos && R.myPos.spd != null ? Math.round(R.myPos.spd*3.6) : null }), pos: R.myPos, stale: false, me: true });
  out.forEach(p => { p.p = progress(p.pos, p.id); p.cap = p.id === R.meta.captain; p.talk = V.speaking.has(p.id); });
  return out;
}
// ---------- ride board (no map) ----------
function relText(g){
  if (g == null) return "";
  if (Math.abs(g) < 60) return t("withYou");
  return `${fmtDist(Math.abs(g))} ${g > 0 ? t("ahead") : t("behind")}`;
}
function gapHeight(g){ return Math.round(Math.min(44, Math.max(6, 6 + 11 * Math.log10(1 + Math.abs(g) / 100)))); }
function renderAll(){
  if (!R.code) return;
  const ps = people();
  const me = ps.find(p => p.me);
  const myP = me.pos ? me.p : null;

  // stats
  $("#stSpeed").innerHTML = me.r.spd != null ? `${me.r.spd}<small> km/h</small>` : "–";
  const dest = destPt();
  const startPt = (R.meta.points || []).find(p => p.role === "start");
  $("#stRemainLbl").textContent = t("toDest", { name: dest ? dest.name : "" });
  let remain = null;
  if (me.pos && dest) remain = R.cum ? Math.max(0, R.total - me.p) : distM(me.pos, dest);
  $("#stRemain").textContent = fmtDist(remain);
  if (remain != null && R.meta.route && R.meta.route.dist) {
    const sec = remain / R.meta.route.dist * R.meta.route.dur;
    if (remain < 150) $("#stEta").textContent = t("arrived");
    else { const d = new Date(Date.now() + sec*1000); const h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
      $("#stEta").innerHTML = `${h % 12 || 12}:${m}<small> ${h < 12 ? "am" : "pm"}</small>`; }
  } else $("#stEta").textContent = "–";

  // active riders, front first
  const act = ps.filter(p => p.pos && !p.stale && p.p != null).sort((a, b) => b.p - a.p);
  const lead = act.length ? act[0].p : null;

  // route progress bar
  const rp = $("#rprog");
  if (R.cum && R.total > 0) {
    rp.hidden = false;
    $("#rpStart").textContent = startPt ? startPt.name : "";
    $("#rpEnd").textContent = dest ? dest.name : "";
    const pct = v => Math.max(0, Math.min(100, v / R.total * 100)).toFixed(1) + "%";
    $("#rpDone").textContent = myP != null ? `${(Math.max(0, myP) / 1000).toFixed(0)} / ${(R.total / 1000).toFixed(0)} km` : `${(R.total / 1000).toFixed(0)} km`;
    $("#rpFill").style.width = myP != null ? pct(myP) : "0%";
    $("#rpMe").hidden = myP == null; if (myP != null) $("#rpMe").style.left = pct(myP);
    if (act.length > 1) {
      const lo = act[act.length - 1].p;
      $("#rpGroup").hidden = false;
      $("#rpGroup").style.left = pct(lo);
      $("#rpGroup").style.width = `max(8px, ${Math.max(0, (lead - lo) / R.total * 100).toFixed(1)}%)`;
      $("#rpNote").textContent = t("groupSpan", { d: fmtDist(lead - lo) });
    } else { $("#rpGroup").hidden = true; $("#rpNote").textContent = act.length ? t("onlyYou") : t("waitingGps"); }
  } else rp.hidden = true;

  // board rows
  const rows = [];
  if (dest) rows.push({ kind: "dest", p: R.cum ? R.total : 0, name: dest.name });
  if (R.regroup && now() - R.regroup.t < 2*60*60*1000) rows.push({ kind: "regroup", p: progress(R.regroup), name: t("regroupHere") });
  ps.filter(p => p.pos && p.p != null).forEach(p => rows.push({ kind: "rider", p: p.p, who: p }));
  if (startPt) rows.push({ kind: "start", p: R.cum ? 0 : -distM(startPt, dest || startPt), name: startPt.name });
  const rank = R.boardRank || {};
  const key = r => r.kind === "rider" ? r.who.id : r.kind;
  rows.sort((a, b) => (a.kind === "rider" && b.kind === "rider" && Math.abs(a.p - b.p) < 40 && rank[key(a)] != null && rank[key(b)] != null)
    ? rank[key(a)] - rank[key(b)] : b.p - a.p);
  R.boardRank = {}; rows.forEach((r, i) => { R.boardRank[key(r)] = i; });
  const noPos = ps.filter(p => !p.pos || p.p == null);

  const alertM = CFG.behindAlertMeters || 2000;
  const canDj = M.state.dj === uid || R.isCap;
  let html = "";
  rows.forEach((row, i) => {
    if (i > 0) {
      const gap = rows[i-1].p - row.p;
      const lost = row.kind === "rider" && lead != null && lead - row.p > alertM && !row.who.stale;
      const cls = (row.kind === "rider" && rows[i-1].kind === "rider") ? (lost ? "gap lost" : "gap") : "gap far";
      html += `<div class="${cls}" style="height:${gapHeight(gap)}px"></div>`;
    }
    const g = myP != null ? row.p - myP : null;
    if (row.kind !== "rider") {
      const icon = row.kind === "dest" ? `<span class="bmk dest"><svg width="15" height="15" viewBox="0 0 24 24"><path d="M5 22V3" stroke="#fff" stroke-width="2.5"/><path d="M5 3h14l-3 5 3 5H5z" fill="#fff"/></svg></span>`
        : row.kind === "regroup" ? `<span class="bmk regroup">R</span>` : `<span class="bmk start"></span>`;
      const sub = row.kind === "dest" ? t("destination") : row.kind === "start" ? t("startPoint") : t("regroupSub");
      html += `<div class="brow mark ${row.kind}">${icon}<div class="bmid"><div class="bname">${esc(row.name)}</div><div class="bsub">${esc(sub)}</div></div><div class="bright"><b>${esc(relText(g))}</b></div></div>`;
      return;
    }
    const p = row.who;
    const lost = lead != null && lead - p.p > alertM;
    const cls = ["brow", p.me ? "me" : "", p.stale ? "stale" : "", lost && !p.me ? "lost" : ""].join(" ");
    const tags = (p.cap ? `<span class="tag cap">${esc(t("captain"))}</span>` : "") + (M.state.dj === p.id ? `<span class="tag cap">DJ</span>` : "") + (p.talk ? `<span class="tag talk">${esc(t("talking"))}</span>` : "");
    const sub = p.me ? [p.r.bike, p.r.spd != null ? p.r.spd + " km/h" : ""].filter(Boolean).join(" · ")
      : p.stale ? t("lastSeen", { ago: ago(p.r.t) })
      : [p.r.spd != null ? p.r.spd + " km/h" : "", ago(p.r.t)].filter(Boolean).join(" · ");
    const acts = [];
    if (!p.me && p.r.phone) acts.push(`<a href="tel:${esc(p.r.phone)}">${esc(t("call"))}</a>`);
    if (!p.me) acts.push(`<a href="${navUrl(p.pos.lat, p.pos.lng)}" target="_blank" rel="noopener">${esc(t("route"))}</a>`);
    if (!p.me && canDj && M.state.dj !== p.id && !p.stale) acts.push(`<a href="#" data-dj="${esc(p.id)}">DJ</a>`);
    const av = p.me ? `<span class="bav me"><svg width="15" height="15" viewBox="0 0 24 24"><path d="M12 2l7 19-7-4-7 4z" fill="#fff"/></svg></span>`
      : `<span class="bav${p.cap ? " cap" : ""}" style="background:${colorFor(p.id)}">${esc(initials(p.r.name))}</span>`;
    const right = p.me ? `<b class="here">${esc(t("youHere"))}</b>`
      : `<b class="${g == null ? "" : g > 0 ? "ahead" : lost ? "lostc" : "behind"}">${esc(relText(g))}</b><div class="acts">${acts.join(" · ")}</div>`;
    html += `<div class="${cls}">${av}<div class="bmid"><div class="bname">${esc(p.me ? t("you") : p.r.name)}${tags}</div><div class="bsub">${esc(sub)}</div></div><div class="bright">${right}</div></div>`;
  });
  if (noPos.length) {
    html += `<div class="bnote">${esc(t("noLocationYet"))}: ${noPos.map(p => esc(p.me ? t("you") : p.r.name)).join(", ")}</div>`;
  }
  if (!html) html = `<div class="bnote">${esc(t("waitingGps"))}</div>`;
  if (html !== R.boardHtml) { R.boardHtml = html; $("#board").innerHTML = html; }

  // falling-behind voice alerts
  const behind = [];
  if (act.length > 1) act.forEach(p => { const gap = lead - p.p; if (gap > alertM) behind.push({ p, gap }); });
  const n = Date.now();
  behind.forEach(({ p, gap }) => {
    if (n - (R.alerted[p.id] || 0) < 5*60*1000) return;
    R.alerted[p.id] = n;
    const msg = p.me ? t("youBehind", { d: fmtDist(gap) }) : t("behindSpeak", { name: p.r.name, d: fmtDist(gap) });
    toast(msg, 5000); speak(msg);
  });
  const ba = $("#behindAlert");
  ba.hidden = !behind.length;
  ba.textContent = behind.map(({ p, gap }) => t("behindLine", { name: p.me ? t("you") : p.r.name, d: fmtDist(gap) })).join(" · ");

  $("#connPill").querySelector("span").textContent = (R.connected ? t("live") : t("connecting")) + " · " + ps.filter(p => !p.stale).length;
  if (!$("#shRiders").hidden) renderRiders(ps, me);
}
$("#board").addEventListener("click", e => {
  const a = e.target.closest("[data-dj]"); if (!a) return;
  e.preventDefault(); db.ref(`rides/${R.code}/music/dj`).set(a.dataset.dj); toast(t("djChanged"));
});

function renderRiders(ps, me){
  ps = ps || people(); me = me || ps.find(p => p.me);
  const list = ps.slice().sort((a, b) => (b.p ?? -1e12) - (a.p ?? -1e12));
  const online = ps.filter(p => !p.stale).length;
  $("#ridersCount").textContent = t("onlineCount", { n: online, total: ps.length });
  const canDj = M.state.dj === uid || R.isCap;
  $("#ridersList").innerHTML = list.map(p => {
    let rel = "";
    if (!p.me && p.p != null && me.p != null) {
      const g = p.p - me.p;
      rel = Math.abs(g) < 60 ? t("withYou") : `${fmtDist(Math.abs(g))} ${g > 0 ? t("ahead") : t("behind")}`;
    }
    const meta = [p.r.bike, p.r.spd != null ? p.r.spd + " km/h" : "", p.me ? "" : (p.pos ? ago(p.r.t) : t("noLocation"))].filter(Boolean).join(" · ");
    const acts = [];
    if (!p.me && p.r.phone) acts.push(`<a href="tel:${esc(p.r.phone)}">${esc(t("call"))}</a>`);
    if (!p.me && p.pos) acts.push(`<a href="${navUrl(p.pos.lat, p.pos.lng)}" target="_blank" rel="noopener">${esc(t("route"))} ›</a>`);
    if (!p.me && canDj && M.state.dj !== p.id && !p.stale) acts.push(`<a href="#" data-dj="${esc(p.id)}">${esc(t("makeDj"))}</a>`);
    return `<div class="rider${p.stale ? " stale" : ""}">
      <div class="av" style="background:${p.me ? "#1A73E8;color:#fff" : colorFor(p.id)}">${esc(initials(p.r.name))}</div>
      <div><div class="rname">${esc(p.r.name)}${p.me ? `<span class="tag you">${esc(t("you"))}</span>` : ""}${p.cap ? `<span class="tag cap">${esc(t("captain"))}</span>` : ""}${M.state.dj === p.id ? `<span class="tag cap">DJ</span>` : ""}${p.talk ? `<span class="tag talk">${esc(t("talking"))}</span>` : ""}</div>
      <div class="rmeta">${esc(meta)}</div></div>
      <div class="rright"><b>${esc(rel)}</b><div class="acts">${acts.join("")}</div></div>
    </div>`;
  }).join("");
}
$("#ridersList").addEventListener("click", e => {
  const a = e.target.closest("[data-dj]"); if (!a) return;
  e.preventDefault(); db.ref(`rides/${R.code}/music/dj`).set(a.dataset.dj);
  toast(t("djChanged"));
});

// ---------- sheets ----------
function openSheet(id){ closeSheets(); $("#scrim").hidden = false; $(id).hidden = false; if (id === "#shRiders") renderRiders(); if (id === "#shRadio") updateVoiceUI(); if (id === "#shMusic") renderMusic(); }
function closeSheets(){ ["#shRiders","#shMsgs","#shRadio","#shMusic"].forEach(s => { $(s).hidden = true; }); $("#scrim").hidden = true; }
$("#scrim").addEventListener("click", closeSheets);
$$("[data-close]").forEach(b => b.addEventListener("click", closeSheets));
$("#btnMsgs").addEventListener("click", () => openSheet("#shMsgs"));
$("#btnRadio").addEventListener("click", () => openSheet("#shRadio"));
$("#connPill").addEventListener("click", () => openSheet("#shRiders"));
$("#btnRoute").addEventListener("click", () => {
  const pts = R.meta && R.meta.points || [];
  const dest = pts.find(p => p.role === "dest"); if (!dest) return;
  const stops = pts.filter(p => p.role === "stop").map(p => p.lat + "," + p.lng).join("|");
  const url = navUrl(dest.lat, dest.lng) + (stops ? "&waypoints=" + encodeURIComponent(stops) : "");
  window.open(url, "_blank", "noopener");
});
function inviteLink(){
  // Inside the Android app the page has no public address, so use the hosted link from config.js
  if (CFG.publicUrl) return CFG.publicUrl.replace(/\/+$/, "") + "/?ride=" + R.code;
  if (NATIVE || !/^https?:$/.test(location.protocol)) return "";
  return `${location.origin}${location.pathname}?ride=${R.code}`;
}
function inviteText(){ return t("inviteText", { app: APP_NAME, brand: CFG.brand || "Amar Autos", name: R.meta.name, code: R.code, url: inviteLink() }).trim(); }
$("#btnInvite").addEventListener("click", async () => {
  const text = inviteText();
  if (NATIVE && NATIVE.shareText) { NATIVE.shareText(text); return; }
  if (navigator.share) { try { await navigator.share({ text }); return; } catch(e){ if (e && e.name === "AbortError") return; } }
  window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
});
$("#codeChip").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(inviteText()); toast(t("copied")); } catch(e){ toast(t("rideCode") + ": " + R.code); }
});

// ---------- quick messages ----------
const ICONS = {
  petrol: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16zM4 11h10M14 8l3 2v8a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  chai: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
  puncture: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5M12 15v5M4 12h5M15 12h5"/>',
  police: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  slow: '<path d="M5 15a7 7 0 1 1 14 0"/><path d="M12 15l-3-4"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'
};
function renderQuick(){
  $("#quickGrid").innerHTML = Object.keys(ICONS).map(k => `<button class="qbtn" data-q="${k}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${k === "ok" ? "#3FB37F" : "#D4A24C"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>${esc(t("q_" + k))}</button>`).join("");
  $("#btnRegroup").textContent = t("regroupBtn");
}
$("#quickGrid").addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (b) sendMsg(b.dataset.q); });
function sendMsg(k, extra){
  if (!R.code) return;
  const m = Object.assign({ uid, name: ME.name, k, t: now() }, extra || {});
  if (R.myPos) { m.lat = +R.myPos.lat.toFixed(5); m.lng = +R.myPos.lng.toFixed(5); }
  db.ref(`rides/${R.code}/msgs`).push(m).then(() => toast(t("sent")), () => toast(t("errNetwork")));
  closeSheets();
}
$("#btnRegroup").addEventListener("click", () => {
  if (!R.isCap) return;
  if (!R.myPos) return toast(t("waitingGps"));
  db.ref(`rides/${R.code}/regroup`).set({ lat: +R.myPos.lat.toFixed(5), lng: +R.myPos.lng.toFixed(5), t: now(), name: ME.name });
  sendMsg("regroup");
});
function msgText(m){ return t("q_" + m.k); }
function onMsg(m, since){
  if (!m || !m.k || !ICONS[m.k] && m.k !== "regroup") return;
  R.msgs.push(m); if (R.msgs.length > 40) R.msgs.shift();
  renderMsgLog(); renderPinned();
  if (m.uid === uid || m.t < since) return;
  const text = t("msgFrom", { name: m.name, text: msgText(m) });
  toast(text, 5000); vibrate(200); speak(text);
}
function renderMsgLog(){
  $("#msgLog").innerHTML = R.msgs.slice().reverse().map(m => `<div class="msg"><b>${esc(m.uid === uid ? t("you") : m.name)}</b>: ${esc(msgText(m))} <small>· ${esc(ago(m.t))}</small></div>`).join("");
}
function renderPinned(){
  const el = $("#pinnedMsg");
  const capMsgs = R.msgs.filter(m => m.uid === R.meta.captain && now() - m.t < 30*60*1000);
  const last = capMsgs[capMsgs.length - 1];
  if (!last) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<b>${esc(R.meta.captainName || t("captain"))} (${esc(t("captain"))})</b><span>${esc(msgText(last))}${last.k === "regroup" ? " · " + esc(t("regroupHere")) : ""}</span>`;
}
// ---------- SOS ----------
let sosArmed = null, lastSos = null;
$("#btnSos").addEventListener("click", () => {
  const b = $("#btnSos");
  if (!sosArmed) { b.classList.add("arm"); b.textContent = t("sure"); sosArmed = setTimeout(() => { b.classList.remove("arm"); b.textContent = "SOS"; sosArmed = null; }, 4000); return; }
  clearTimeout(sosArmed); sosArmed = null; b.classList.remove("arm"); b.textContent = "SOS";
  if (!R.myPos) return toast(t("sosNoGps"), 6000);
  db.ref(`rides/${R.code}/sos`).push({ uid, name: ME.name, bike: ME.bike, phone: ME.phone || "", lat: +R.myPos.lat.toFixed(6), lng: +R.myPos.lng.toFixed(6), t: now() })
    .then(() => toast(t("sosSent"), 5000), () => toast(t("errNetwork")));
});
function onSos(s, since){
  if (!s || s.uid === uid || s.t < since) return;
  lastSos = s;
  const d = R.myPos ? " · " + t("fromYou", { d: fmtDist(distM(R.myPos, s)) }) : "";
  $("#sosTitle").textContent = t("sosTitle", { name: s.name });
  $("#sosText").textContent = `${s.bike || ""}${d} · ${ago(s.t)}`;
  $("#sosNav").href = navUrl(s.lat, s.lng);
  $("#sosCall").hidden = !s.phone; if (s.phone) $("#sosCall").href = "tel:" + s.phone;
  $("#sosBanner").hidden = false;
  vibrate([500,200,500,200,500]); beep(); speak(t("sosSpeak", { name: s.name }));
}
$("#sosOk").addEventListener("click", () => { $("#sosBanner").hidden = true; });

// ---------- VOICE (Agora) ----------
const V = { client: null, mic: null, joined: false, muted: false, myAgora: null, speaking: new Set(), hold: {}, loop: null, want: false, gate: null };
let ttsTalking = false;
async function voiceJoin(){
  if (!CFG.agoraAppId || typeof AgoraRTC === "undefined") return toast(t("voiceNotSetup"), 5000);
  if (V.joined || V.joining) return;
  V.joining = true; V.want = true;
  $("#btnVoiceJoin").textContent = t("connecting");
  try {
    AgoraRTC.setLogLevel(3);
    V.client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
    V.client.on("user-published", async (user, type) => {
      if (type !== "audio") return;
      try { await V.client.subscribe(user, "audio"); user.audioTrack.play(); } catch(e){}
    });
    V.client.on("user-left", () => updateVoiceUI());
    V.client.on("user-joined", () => updateVoiceUI());
    // Riding through weak signal: Agora retries by itself; if it gives up, join again automatically.
    V.client.on("connection-state-change", (cur, prev, reason) => {
      V.conn = cur; updateVoiceUI();
      if (cur === "DISCONNECTED" && V.want && reason !== "LEAVE") voiceRejoin();
    });
    V.myAgora = await V.client.join(CFG.agoraAppId, "ride_" + R.code, null, null);
    // Take the raw mic ourselves so the voice gate always hears the rider, even while the sent volume is 0.
    V.raw = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })).getAudioTracks()[0];
    V.mic = AgoraRTC.createCustomAudioTrack({ mediaStreamTrack: V.raw, encoderConfig: "speech_standard" });
    await V.client.publish([V.mic]);
    V.joined = true; V.muted = false;
    riderRef.update({ agoraUid: V.myAgora });
    startGate();
    V.loop = setInterval(voiceTick, 250);
    V.retries = 0;
    if (!V.silentJoin) toast(t("voiceJoined"));
  } catch(e) {
    console.warn(e);
    const denied = e && e.name === "NotAllowedError" || /PERMISSION/.test(String(e && e.code));
    const keep = V.want && !denied;
    await voiceLeave(keep);
    if (keep) { V.want = true; voiceRejoin(); }
    else toast(denied ? t("micDenied") : t("voiceFail"), 6000);
  }
  V.joining = false; V.silentJoin = false;
  updateVoiceUI();
}
function voiceRejoin(){
  clearTimeout(V.rejoinT);
  V.retries = (V.retries || 0) + 1;
  if (V.retries > 20) { V.want = false; toast(t("voiceFail"), 6000); return; }
  V.rejoinT = setTimeout(async () => {
    if (!V.want || !R.code) return;
    if (V.joined) await voiceLeave(true);
    V.silentJoin = true; voiceJoin();
  }, Math.min(15000, 2000 * V.retries));
}
// Voice-activated mic: the mic sends sound only while this rider is actually talking,
// so wind and engine noise between sentences do not reach the group.
function startGate(){
  stopGate();
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx(), an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(new MediaStream([V.raw])).connect(an);
    if (ctx.state === "suspended") ctx.resume();
    V.gate = { ctx, an, buf: new Float32Array(an.fftSize), floor: 0.01, open: false, last: 0 };
    V.mic.setVolume(0);
    V.gateLoop = setInterval(gateTick, 50);
  } catch(e) { console.warn("gate", e); V.gate = null; }
}
function stopGate(){
  clearInterval(V.gateLoop); V.gateLoop = null;
  try { if (V.gate) V.gate.ctx.close(); } catch(e){}
  V.gate = null;
}
function gateTick(){
  const g = V.gate; if (!g || !V.mic) return;
  g.an.getFloatTimeDomainData(g.buf);
  let sum = 0; for (let i = 0; i < g.buf.length; i++) sum += g.buf[i] * g.buf[i];
  const rms = Math.sqrt(sum / g.buf.length), n = Date.now();
  // Track the background noise level: falls fast, rises slowly, so steady wind raises the bar but speech does not.
  g.floor = rms < g.floor ? g.floor * 0.9 + rms * 0.1 : g.floor * 0.998 + rms * 0.002;
  const loud = !V.muted && rms > Math.max(0.015, g.floor * 2.8);
  if (loud) g.last = n;
  const open = n - g.last < 1500;
  if (open !== g.open) { g.open = open; try { V.mic.setVolume(open ? 100 : 0); } catch(e){} }
}
async function voiceLeave(keepWanting){
  if (!keepWanting) { V.want = false; clearTimeout(V.rejoinT); V.retries = 0; }
  clearInterval(V.loop); V.loop = null; stopGate();
  try { if (V.mic) { V.mic.stop(); V.mic.close(); } } catch(e){}
  try { if (V.raw) V.raw.stop(); } catch(e){}
  V.raw = null;
  try { if (V.client) await V.client.leave(); } catch(e){}
  V.mic = null; V.client = null; V.joined = false; V.speaking = new Set();
  if (riderRef) riderRef.update({ agoraUid: null });
  updateVoiceUI(); applyVolumes();
}
function voiceTick(){
  if (!V.joined) return;
  const n = Date.now(), TH = 0.08;
  if (V.gate ? V.gate.open : (V.mic && !V.muted && V.mic.getVolumeLevel() > 0.2)) V.hold[uid] = n;
  const byAgora = {};
  for (const [id, r] of Object.entries(R.riders)) if (r.agoraUid != null) byAgora[String(r.agoraUid)] = id;
  (V.client ? V.client.remoteUsers : []).forEach(u => {
    if (u.audioTrack && u.audioTrack.getVolumeLevel() > TH) { const id = byAgora[String(u.uid)]; if (id) V.hold[id] = n; }
  });
  const next = new Set(Object.keys(V.hold).filter(id => n - V.hold[id] < 1200));
  const changed = next.size !== V.speaking.size || [...next].some(x => !V.speaking.has(x));
  if (changed) { V.speaking = next; applyVolumes(); updateSpeaking(); scheduleRender(); }
}
function updateSpeaking(){
  const names = [...V.speaking].map(id => id === uid ? t("you") : (R.riders[id] && R.riders[id].name) || "").filter(Boolean);
  $("#speakingOut").innerHTML = names.length
    ? `<div class="bars"><i></i><i></i><i></i></div><span>${esc(t("isTalking", { names: names.join(", ") }))}</span>`
    : `<span class="muted">${esc(V.joined ? t("quietNow") : t("voiceOff"))}</span>`;
}
function updateVoiceUI(){
  if (!R.code) return;
  const vj = $("#btnVoiceJoin");
  vj.hidden = !CFG.agoraAppId || V.joined;
  vj.textContent = t("joinRadio");
  $("#voicePill").textContent = V.joined && V.conn === "RECONNECTING" || (!V.joined && V.want) ? t("connecting")
    : V.joined ? t("voiceOn", { n: (V.client ? V.client.remoteUsers.length : 0) + 1 }) : t("voiceOffShort");
  $("#btnMic").textContent = !V.joined ? t("joinRadio") : V.muted ? t("micUnmute") : t("micMute");
  $("#btnVoiceLeave").hidden = !V.joined;
  updateSpeaking();
}
$("#btnVoiceJoin").addEventListener("click", voiceJoin);
$("#btnMic").addEventListener("click", async () => {
  if (!V.joined) return voiceJoin();
  V.muted = !V.muted;
  try { await V.mic.setMuted(V.muted); } catch(e){}
  updateVoiceUI();
});
$("#btnVoiceLeave").addEventListener("click", () => voiceLeave());

// ---------- MUSIC ----------
const M = { state: {}, requests: {}, tab: "yt", yt: null, ytReady: null, audio: new Audio(), mutedLocal: store.get("aa_music_mute") === "1", tag: "top", stations: [], stCache: {}, stQuery: "", ytKind: "video", blocked: false };
M.audio.preload = "none";
// Mobile data drops a radio stream when the signal is weak; reconnect it instead of staying silent.
["error","stalled","ended"].forEach(ev => M.audio.addEventListener(ev, () => {
  if (!M.radioUrl || M.state.mode !== "radio") return;
  clearTimeout(M.radioRetry);
  M.radioRetry = setTimeout(() => { if (M.radioUrl && M.state.mode === "radio") { M.audio.src = M.radioUrl; M.audio.play().catch(() => {}); } }, 3000);
}));
const isDJ = () => M.state.dj === uid;
const serverNowSec = () => now() / 1000;
function ytPos(y){ return y.paused ? (y.pos || 0) : Math.max(0, serverNowSec() - y.startAt / 1000); }

function loadYT(){
  if (M.ytReady) return M.ytReady;
  M.ytReady = new Promise(res => {
    window.onYouTubeIframeAPIReady = () => res();
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
  }).then(() => new Promise(res => {
    M.yt = new YT.Player("ytPlayer", { width: 200, height: 200,
      playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, disablekb: 1, enablejsapi: 1,
        origin: location.origin, widget_referrer: location.href },
      events: {
        onReady: () => res(),
        onStateChange: ev => {
          M.ytState = ev.data; M.ytError = null; setYtStatus();
          if (ev.data === 1) { M.blocked = false; M.resumeTries = 0; M.loadingId = null; applyVolumes(); maybeSetTitle(); syncOnStart(); }
          if (ev.data === 2) scheduleResume();
          if (ev.data === 0 && isDJ()) djNext();
        },
        onError: ev => {
          M.ytError = ev && ev.data; setYtStatus();
          toast(t("songBlockedCode", { code: M.ytError }), 6000);
          // Skip to the next song only when one is queued; never stop the whole group's music because of one song.
          if (isDJ() && (Object.keys(M.state.queue || {}).length || (M.state.pl && M.state.pl.items && M.state.pl.items.length > 1))) setTimeout(djNext, 1500);
        }
      } });
  }));
  return M.ytReady;
}
function maybeSetTitle(){
  const y = M.state.yt;
  if (!isDJ() || !y || y.title || !M.yt || !M.yt.getVideoData) return;
  const d = M.yt.getVideoData();
  if (d && d.video_id === y.id && d.title) db.ref(`rides/${R.code}/music/yt/title`).set(String(d.title).slice(0, 90));
}
async function applyMusic(){
  if (!R.code) return;
  const s = M.state || {}, mode = s.mode;
  if (mode === "yt" && s.yt && s.yt.id) {
    if (M.radioUrl) { M.radioUrl = null; M.audio.pause(); M.audio.removeAttribute("src"); M.audio.load(); }
    $("#ytWrap").style.visibility = "visible";
    await loadYT();
    const y = s.yt, pos = ytPos(y);
    const cur = M.yt.getVideoData ? M.yt.getVideoData().video_id : null;
    if (cur !== y.id && M.loadingId !== y.id) {
      M.loadingId = y.id; M.lastSeek = Date.now(); M.resumeTries = 0; M.ytError = null;
      setTimeout(() => { if (M.loadingId === y.id) M.loadingId = null; }, 10000);
      M.yt.loadVideoById({ videoId: y.id, startSeconds: pos + seekLead() });
      if (y.paused) setTimeout(() => M.yt.pauseVideo(), 400);
    }
    else if (y.paused) { if (M.yt.getPlayerState() === 1) { M.ourPause = Date.now(); M.yt.pauseVideo(); } }
    else {
      const st = M.yt.getPlayerState();
      if (st === 1) {
        const drift = M.yt.getCurrentTime() - pos, n = Date.now();
        // After a jump, measure where we actually landed and learn this phone's seek delay.
        if (M.checkSeek && n - M.lastSeek > 2500) { M.checkSeek = false; M.lead = Math.max(0, Math.min(4, seekLead() - drift * 0.8)); }
        // Correct only clear drift (2.5 s). Every extra correction waits longer, so a weak network never causes a stutter loop.
        const wait = Math.min(60000, 8000 * Math.pow(2, M.seeks || 0));
        if (Math.abs(drift) > 2.5 && n - M.lastSeek > wait) { M.seeks = (M.seeks || 0) + 1; seekGroup(pos); }
        if (n - M.lastSeek > 120000) M.seeks = 0;
      }
      if (st !== 1 && st !== 3 && M.ytError == null) { M.yt.playVideo(); setTimeout(checkBlocked, 2500); }
    }
  } else {
    if (M.yt && M.yt.stopVideo) M.yt.stopVideo();
    $("#ytWrap").style.visibility = "hidden";
    if (mode === "radio" && s.radio && s.radio.url) {
      if (M.radioUrl !== s.radio.url) { M.radioUrl = s.radio.url; M.audio.src = s.radio.url; }
      if (M.audio.paused && !M.radioStarting) {
        M.radioStarting = true;
        M.audio.play().then(() => { M.radioStarting = false; }).catch(() => { M.radioStarting = false; M.blocked = true; armUnlock(); });
      }
    } else { M.audio.pause(); if (M.radioUrl) { M.radioUrl = null; M.audio.removeAttribute("src"); M.audio.load(); } }
  }
  applyVolumes();
}
// The phone can pause the player on its own (another sound, the radio mic starting, autoplay rules).
// When the group's song should be playing, start it again a few times before asking for a tap.
function scheduleResume(){
  const y = M.state && M.state.yt;
  if (!y || y.paused || M.state.mode !== "yt" || M.mutedLocal) return;
  if (Date.now() - (M.ourPause || 0) < 2000) return;
  if ((M.resumeTries || 0) >= 3) { M.blocked = true; armUnlock(); return; }
  M.resumeTries = (M.resumeTries || 0) + 1;
  setTimeout(() => {
    const yy = M.state && M.state.yt;
    if (yy && !yy.paused && M.yt && M.yt.getPlayerState() === 2) M.yt.playVideo();
  }, 800);
}
// When a song first starts playing on this phone, jump once to exactly where the group is.
function syncOnStart(){
  const y = M.state && M.state.yt;
  if (!y || y.paused || !M.yt || M.syncedFor === y.id + y.startAt) return;
  M.syncedFor = y.id + y.startAt;
  const pos = ytPos(y);
  if (Math.abs(M.yt.getCurrentTime() - pos) > 1.2) seekGroup(pos);
}
function seekLead(){ return M.lead == null ? 0.8 : M.lead; }
function seekGroup(pos){ M.lastSeek = Date.now(); M.checkSeek = true; M.yt.seekTo(pos + seekLead(), true); }
function setYtStatus(){
  const el = $("#ytStatus"); if (!el) return;
  const names = { "-1": "yt_waiting", 0: "yt_ended", 1: "yt_playing", 2: "yt_paused", 3: "yt_loading", 5: "yt_ready" };
  let drift = "";
  try { const y = M.state.yt; if (M.ytState === 1 && y && !y.paused) drift = " · " + t("yt_sync", { s: (M.yt.getCurrentTime() - ytPos(y)).toFixed(1) }); } catch(e){}
  el.textContent = "YouTube: " + (M.ytError != null ? t("yt_error", { code: M.ytError }) : (names[M.ytState] ? t(names[M.ytState]) : "–")) + drift;
}
function checkBlocked(){
  const s = M.state;
  if (s.mode === "yt" && s.yt && !s.yt.paused && M.yt && M.yt.getPlayerState() !== 1 && M.yt.getPlayerState() !== 3) { M.blocked = true; armUnlock(); }
}
function armUnlock(){
  updateMini();
  toast(t("tapToListen"), 5000);
  document.addEventListener("click", () => { M.blocked = false; applyMusic(); }, { once: true, capture: true });
}
// The DJ picks one group volume (10-100) that every phone follows; while someone talks it drops to a quarter.
function groupVol(){ const v = +((M.state || {}).vol); return v >= 10 && v <= 100 ? v : 80; }
// In the Android app the phone's own media volume carries the DJ's level (phone browsers ignore a page's volume).
const NATIVE_VOL = !!(NATIVE && NATIVE.setMediaVolume);
let lastNativeVol = null, lastDuck = false;
function applyVolumes(){
  const duck = ttsTalking || [...V.speaking].some(id => id !== uid);
  const base = groupVol();
  if (NATIVE_VOL) {
    if (M.state && M.state.vol != null && M.state.vol !== lastNativeVol) { lastNativeVol = M.state.vol; lastDuck = false; NATIVE.setMediaVolume(base); }
    // Only for other riders' voices while music plays (spoken alerts use the media volume themselves).
    const voiceDuck = !!(M.state && M.state.mode) && [...V.speaking].some(id => id !== uid);
    if (voiceDuck !== lastDuck && NATIVE.duckMedia) { lastDuck = voiceDuck; NATIVE.duckMedia(voiceDuck); }
  }
  const vol = M.mutedLocal ? 0 : NATIVE_VOL ? 100 : duck ? Math.max(6, Math.round(base * 0.25)) : base;
  try { if (M.yt && M.yt.setVolume) { M.yt.setVolume(vol); if (M.mutedLocal) M.yt.mute(); else M.yt.unMute(); } } catch(e){}
  M.audio.volume = vol / 100; M.audio.muted = M.mutedLocal;
}
setInterval(() => { if (R.code && M.state.mode) { applyMusic(); setYtStatus(); } }, 3000);
["#miniOpen", "#miniArt"].forEach(sel => $(sel).addEventListener("click", () => {
  if (M.blocked) { M.blocked = false; applyMusic(); }
  openSheet("#shMusic");
}));
$("#btnOpenMusic").addEventListener("click", () => openSheet("#shMusic"));
$("#miniPlay").addEventListener("click", () => djToggle());
$("#miniNext").addEventListener("click", () => djNext());
$("#miniMute").addEventListener("click", () => $("#btnMuteMusic").click());

// ----- group volume (DJ only) -----
let volTimer = null;
function setGroupVol(v, now_){
  if (!isDJ()) return;
  v = Math.max(10, Math.min(100, Math.round(v / 5) * 5));
  M.state.vol = v; applyVolumes(); renderVol();
  clearTimeout(volTimer);
  const send = () => musicRef("vol").set(v);
  if (now_) send(); else volTimer = setTimeout(send, 250);
}
function renderVol(){
  const dj = isDJ(), v = groupVol();
  if (document.activeElement !== $("#groupVol")) $("#groupVol").value = v;
  $("#groupVol").disabled = !dj;
  $("#volVal").textContent = v + "%";
  $("#volLbl").textContent = t("groupVolume");
  $("#volPresets").hidden = !dj;
  const names = { 30: t("volSoft"), 60: t("volMedium"), 100: t("volLoud") };
  $$("#volPresets button").forEach(b => { b.textContent = names[b.dataset.vol]; b.classList.toggle("on", +b.dataset.vol === v); });
  const djName = (M.state.dj && R.riders[M.state.dj] && R.riders[M.state.dj].name) || "DJ";
  $("#volNote").textContent = dj ? t("volNoteDj") : t("volNoteRider", { name: djName });
  $("#volBox").classList.toggle("ro", !dj);
}
$("#groupVol").addEventListener("input", e => setGroupVol(+e.target.value));
$("#groupVol").addEventListener("change", e => setGroupVol(+e.target.value, true));
$("#volPresets").addEventListener("click", e => { const b = e.target.closest("[data-vol]"); if (b) setGroupVol(+b.dataset.vol, true); });

// ----- mini player + now playing -----
const ytThumb = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const mmss = x => { x = Math.max(0, Math.floor(x || 0)); return Math.floor(x / 60) + ":" + String(x % 60).padStart(2, "0"); };
function updateMini(){
  if (!R.code) return;
  const s = M.state || {}, dj = isDJ();
  const yt = s.mode === "yt" && s.yt && s.yt.id, radio = s.mode === "radio" && s.radio;
  $("#mini").hidden = false;
  $("#mini").classList.toggle("idle", !(yt || radio));
  if (!(yt || radio)) {
    const djN = s.dj === uid ? "" : (R.riders[s.dj] && R.riders[s.dj].name) || "";
    $("#miniIco").hidden = false; $("#miniIco").textContent = "♪";
    $("#miniTitle").textContent = t("musicIdleTitle");
    $("#miniSub").textContent = dj ? t("musicIdleDj") : t("musicIdle", { name: djN || "DJ" });
    ["#miniPlay", "#miniNext", "#miniMute"].forEach(x => { $(x).hidden = true; });
    $("#npImg").hidden = true; $("#npIco").hidden = false; $("#npIco").textContent = "♪";
    tickProgress(); return;
  }
  $("#miniMute").hidden = false;
  $("#miniIco").hidden = !!yt; $("#miniIco").textContent = "📻";
  $("#miniTitle").textContent = yt ? (s.yt.title || t("ytLinkSong")) : s.radio.name;
  const djLabel = s.dj === uid ? t("youAreDj") : (R.riders[s.dj] && R.riders[s.dj].name) ? "DJ " + R.riders[s.dj].name : "";
  $("#miniSub").textContent = M.blocked ? t("tapToListen")
    : yt && s.yt.paused ? t("paused")
    : [radio ? t("liveRadio") : (s.pl && s.pl.title && s.yt.fromPl ? s.pl.title : "YouTube"), djLabel].filter(Boolean).join(" · ");
  // Thumbnail under the live player, so the square is never blank while a song loads.
  $("#miniImg").hidden = !yt;
  if (yt && $("#miniImg").dataset.id !== s.yt.id) { $("#miniImg").src = ytThumb(s.yt.id); $("#miniImg").dataset.id = s.yt.id; }
  $("#mini").classList.toggle("blocked", !!M.blocked);
  $("#miniPlay").hidden = !dj;
  $("#miniPlay").textContent = yt && s.yt.paused ? "▶" : radio ? "■" : "❚❚";
  $("#miniNext").hidden = !dj || !yt;
  $("#miniMute").textContent = M.mutedLocal ? "🔇" : "🔊";
  $("#miniMute").setAttribute("aria-label", M.mutedLocal ? t("musicOn") : t("musicOff"));
  // now playing card in the sheet
  $("#npImg").hidden = !yt; if (yt && $("#npImg").dataset.id !== s.yt.id) { $("#npImg").src = ytThumb(s.yt.id); $("#npImg").dataset.id = s.yt.id; }
  $("#npIco").textContent = radio ? "📻" : "♪"; $("#npIco").hidden = !!yt;
  tickProgress();
}
function tickProgress(){
  const s = M.state || {};
  let pct = 0, cur = "", dur = "";
  if (s.mode === "yt" && s.yt && M.yt && M.yt.getDuration) {
    const d = M.yt.getDuration() || 0, c = s.yt.paused ? (s.yt.pos || 0) : ytPos(s.yt);
    if (d > 0) { pct = Math.min(100, c / d * 100); cur = mmss(c); dur = mmss(d); }
  } else if (s.mode === "radio") { pct = 100; cur = "● " + t("liveRadio"); }
  $("#miniBar").style.width = pct + "%"; $("#npBar").style.width = pct + "%";
  $("#npCur").textContent = cur; $("#npDur").textContent = dur;
  $("#mini").classList.toggle("live", s.mode === "radio");
}
setInterval(() => { if (R.code && !$("#mini").hidden) tickProgress(); }, 1000);

// ----- one-tap moods: each starts a ready-made YouTube playlist (found once, then remembered) -----
const MOODS = [
  ["ride", "bollywood road trip songs playlist"], ["90s", "90s bollywood hits playlist"], ["punjabi", "punjabi hit songs playlist"],
  ["arijit", "arijit singh best songs playlist"], ["party", "bollywood party songs playlist"], ["old", "old hindi songs kishore rafi lata playlist"],
  ["sufi", "sufi songs hindi playlist"], ["chill", "hindi lofi songs playlist"]
];
function renderMoods(){
  const show = isDJ() && !!CFG.youtubeApiKey;
  $("#moodRow").hidden = !show;
  if (show) $("#moodRow").innerHTML = `<div class="moodhead">${esc(t("pickVibe"))}</div>` + MOODS.map(([k]) => `<button data-mood="${k}" class="mood m-${k}"><b>${esc(t("mood_" + k))}</b><small>${esc(t("mood_" + k + "_sub"))}</small></button>`).join("");
}
$("#moodRow").addEventListener("click", async e => {
  const b = e.target.closest("[data-mood]"); if (!b || !isDJ()) return;
  const k = b.dataset.mood, q = (MOODS.find(m => m[0] === k) || [])[1];
  b.classList.add("busy");
  try {
    const cacheKey = "aa_mood_" + k;
    let list = store.get(cacheKey);
    if (!list) {
      const r = await getJSON(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=playlist&maxResults=5&regionCode=IN&q=${encodeURIComponent(q)}&key=${encodeURIComponent(CFG.youtubeApiKey)}`);
      const ids = (r.items || []).map(it => it.id.playlistId).filter(Boolean);
      for (const id of ids) {
        const items = await playlistItems(id);
        if (items && items.items.length >= 8) { list = id; break; }
      }
      if (list) store.set(cacheKey, list);
    }
    if (list) await startPlaylist(list, t("mood_" + k));
    else toast(t("playlistFail"), 5000);
  } catch(err) { toast(t("errNetwork"), 5000); }
  b.classList.remove("busy");
});

// ----- songs shared from the YouTube / YouTube Music app (Share → Throttle Tribe) -----
async function onShared(text){
  text = String(text || "");
  const id = parseYtId(text), list = parsePlaylistId(text);
  if (!id && !list) { toast(t("shareNotYt"), 5000); return; }
  if (!R.code) { M.pendingShare = text; toast(t("shareJoinFirst"), 6000); return; }
  M.tab = "yt"; openSheet("#shMusic");
  ytResults = [];
  if (list) ytResults.push({ list, title: t("ytLinkPlaylist"), thumb: id ? `https://i.ytimg.com/vi/${id}/default.jpg` : "" });
  if (id) ytResults.push({ id, title: t("ytLinkSong"), thumb: `https://i.ytimg.com/vi/${id}/default.jpg` });
  renderYtResults();
  toast(isDJ() ? t("sharedReadyDj") : t("sharedReady"), 5000);
  // Fill in real names (cheap lookups) so the rider sees what they shared.
  if (CFG.youtubeApiKey) {
    try {
      if (id) { const v = await getJSON(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${encodeURIComponent(CFG.youtubeApiKey)}`); const sn = v.items && v.items[0] && v.items[0].snippet; if (sn) ytResults.forEach(r => { if (r.id === id) { r.title = decodeHtml(sn.title); r.sub = decodeHtml(sn.channelTitle || ""); } }); }
      if (list) { const pm = await getJSON(`https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${list}&key=${encodeURIComponent(CFG.youtubeApiKey)}`); const sn = pm.items && pm.items[0] && pm.items[0].snippet; if (sn) ytResults.forEach(r => { if (r.list === list) { r.title = decodeHtml(sn.title); r.sub = decodeHtml(sn.channelTitle || ""); } }); }
      renderYtResults();
    } catch(e){}
  }
}
window.__onShared = onShared;
window.__checkShare = () => takeNativeShare();
function takeNativeShare(){ try { const x = NATIVE && NATIVE.takeShared && NATIVE.takeShared(); if (x) onShared(x); } catch(e){} }

// DJ actions
const musicRef = p => db.ref(`rides/${R.code}/music${p ? "/" + p : ""}`);
function djPlay(id, title){ musicRef().update({ mode: "yt", yt: { id, title: title || "", startAt: now(), paused: false }, radio: null }); }
function djQueue(id, title){ musicRef("queue").push({ id, title: title || "", by: ME.name }); toast(t("queued")); }
async function djNext(){
  if (M.advancing && Date.now() - M.advancing < 3000) return;   // ended + error can both fire for one song
  M.advancing = Date.now();
  const q = M.state.queue || {};
  const keys = Object.keys(q).sort();
  if (keys.length) {
    const k = keys[0], it = q[k];
    await musicRef("queue/" + k).remove();
    djPlay(it.id, it.title);
    return;
  }
  // Requested songs come first; after them the playlist carries on, and starts again from the top at the end.
  const pl = M.state.pl;
  if (pl && pl.items && pl.items.length) {
    const idx = ((pl.idx == null ? -1 : pl.idx) + 1) % pl.items.length;
    const it = pl.items[idx];
    musicRef().update({ mode: "yt", yt: { id: it.id, title: it.title || "", startAt: now(), paused: false, fromPl: true }, "pl/idx": idx, radio: null });
    return;
  }
  const y = M.state.yt; if (y && !y.paused) musicRef("yt").update({ paused: true, pos: ytPos(y) });
}
// ----- YouTube playlists -----
function parsePlaylistId(s){
  const m = String(s || "").match(/[?&]list=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}
// Get the songs of a playlist: with the YouTube key (titles included), or else from a hidden player (ids only).
async function playlistItems(listId){
  if (CFG.youtubeApiKey) {
    try {
      let items = [], token = "", title = "";
      try {
        const meta = await getJSON(`https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(listId)}&key=${encodeURIComponent(CFG.youtubeApiKey)}`);
        title = meta.items && meta.items[0] ? decodeHtml(meta.items[0].snippet.title) : "";
      } catch(e){}
      for (let page = 0; page < 4; page++) {
        const r = await getJSON(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(listId)}&key=${encodeURIComponent(CFG.youtubeApiKey)}${token ? "&pageToken=" + token : ""}`);
        (r.items || []).forEach(it => {
          const sn = it.snippet || {}, id = sn.resourceId && sn.resourceId.videoId, tt = decodeHtml(sn.title || "");
          if (id && !/^(Deleted|Private) video$/i.test(tt)) items.push({ id, title: tt.slice(0, 90) });
        });
        token = r.nextPageToken; if (!token) break;
      }
      if (items.length) return { title, items };
    } catch(e){}
  }
  await loadYT();
  return new Promise(resolve => {
    const box = document.createElement("div"); box.style.cssText = "position:absolute;width:1px;height:1px;left:-9999px;overflow:hidden";
    const el = document.createElement("div"); box.appendChild(el); document.body.appendChild(box);
    let done = false;
    const finish = r => { if (done) return; done = true; try { pp.destroy(); } catch(e){} box.remove(); resolve(r); };
    const pp = new YT.Player(el, { width: 1, height: 1, playerVars: { listType: "playlist", list: listId, origin: location.origin },
      events: { onReady: () => { const tryGet = n => { const ids = pp.getPlaylist && pp.getPlaylist(); if (ids && ids.length) finish({ title: "", items: ids.map(id => ({ id, title: "" })) }); else if (n > 0) setTimeout(() => tryGet(n - 1), 700); else finish(null); }; tryGet(10); },
        onError: () => finish(null) } });
    setTimeout(() => finish(null), 12000);
  });
}
async function startPlaylist(listId, title){
  if (!isDJ()) return toast(t("onlyDjPlaylist"));
  toast(t("playlistLoading"));
  const r = await playlistItems(listId);
  if (!r || !r.items.length) return toast(t("playlistFail"), 5000);
  const items = r.items.slice(0, 200), first = items[0];
  await musicRef().update({ mode: "yt", radio: null, pl: { id: listId, title: (title || r.title || t("playlist")).slice(0, 80), items, idx: 0 },
    yt: { id: first.id, title: first.title || "", startAt: now(), paused: false, fromPl: true } });
  toast(t("playlistStarted", { n: items.length }));
}
function stopPlaylist(){ if (isDJ()) musicRef("pl").remove(); }
function djToggle(){
  const s = M.state;
  if (s.mode === "yt" && s.yt) {
    const y = s.yt;
    if (y.paused) musicRef("yt").update({ paused: false, startAt: now() - (y.pos || 0) * 1000 });
    else musicRef("yt").update({ paused: true, pos: ytPos(y) });
  } else if (s.mode === "radio") musicRef().update({ mode: null, radio: null });
}
$("#btnPlayPause").addEventListener("click", djToggle);
$("#btnNext").addEventListener("click", djNext);
$("#btnMuteMusic").addEventListener("click", () => {
  M.mutedLocal = !M.mutedLocal; store.set("aa_music_mute", M.mutedLocal ? "1" : "0");
  applyVolumes(); renderMusic();
  if (!M.mutedLocal) applyMusic();
});
$("#tabYt").addEventListener("click", () => { M.tab = "yt"; renderMusic(); });
$("#ytKinds").addEventListener("click", e => { const b = e.target.closest("[data-kind]"); if (!b) return; M.ytKind = b.dataset.kind; ytResults = []; renderMusic(); if ($("#ytIn").value.trim()) $("#ytForm").requestSubmit(); });
$("#btnPlStop").addEventListener("click", stopPlaylist);
$("#tabRadio").addEventListener("click", () => { M.tab = "radio"; renderMusic(); if (!M.stations.length) loadStations(); });

function parseYtId(s){
  s = String(s || "").trim();
  const m = s.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|music\.youtube\.com\/watch\?v=)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : null;
}
let ytResults = [];
$("#ytForm").addEventListener("submit", async e => {
  e.preventDefault();
  const q = $("#ytIn").value.trim(); if (!q) return;
  const id = parseYtId(q), listId = parsePlaylistId(q);
  if (id || listId) {
    ytResults = [];
    if (listId) ytResults.push({ list: listId, title: t("ytLinkPlaylist"), thumb: id ? `https://i.ytimg.com/vi/${id}/default.jpg` : "" });
    if (id) ytResults.push({ id, title: t("ytLinkSong"), thumb: `https://i.ytimg.com/vi/${id}/default.jpg` });
    renderYtResults(); return;
  }
  if (!CFG.youtubeApiKey) { toast(t("pasteLinkHint"), 5000); return; }
  $("#ytResults").innerHTML = `<div class="muted small">${esc(t("searching"))}</div>`;
  try {
    const pl = M.ytKind === "playlist";
    const r = await getJSON(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=${pl ? "playlist" : "video&videoEmbeddable=true"}&maxResults=10&regionCode=IN&q=${encodeURIComponent(q)}&key=${encodeURIComponent(CFG.youtubeApiKey)}`);
    ytResults = (r.items || []).map(it => {
      const th = it.snippet.thumbnails && it.snippet.thumbnails.default && it.snippet.thumbnails.default.url;
      return pl ? { list: it.id.playlistId, title: decodeHtml(it.snippet.title), sub: decodeHtml(it.snippet.channelTitle || ""), thumb: th }
                : { id: it.id.videoId, title: decodeHtml(it.snippet.title), sub: decodeHtml(it.snippet.channelTitle || ""), thumb: th };
    }).filter(x => x.id || x.list);
    if (!ytResults.length) $("#ytResults").innerHTML = `<div class="muted small">${esc(t("noResults"))}</div>`;
    else renderYtResults();
  } catch(err){ $("#ytResults").innerHTML = `<div class="muted small">${esc(t("errNetwork"))}</div>`; }
});
function decodeHtml(s){ const d = document.createElement("textarea"); d.innerHTML = s; return d.value; }
function renderYtResults(){
  const dj = isDJ();
  $("#ytResults").innerHTML = ytResults.map((r, i) => {
    const btns = r.list
      ? (dj ? `<button class="go" data-plplay="${i}">${esc(t("playPlaylist"))}</button>` : `<small class="muted">${esc(t("onlyDjPlaylist"))}</small>`)
      : (dj ? `<button class="go" data-play="${i}">${esc(t("playNow"))}</button><button data-queue="${i}">+</button>` : `<button class="go" data-req="${i}">${esc(t("request"))}</button>`);
    return `<div class="item${r.list ? " plist" : ""}">${r.thumb ? `<img src="${esc(r.thumb)}" alt="">` : `<span class="plthumb">≡</span>`}<span class="t">${r.list ? `<span class="badge">${esc(t("playlist"))}</span> ` : ""}${esc(r.title)}${r.sub ? `<small class="muted">${esc(r.sub)}</small>` : ""}</span>${btns}</div>`;
  }).join("");
}
$("#ytResults").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.plplay != null) { const r = ytResults[+b.dataset.plplay]; if (r) startPlaylist(r.list, r.title === t("ytLinkPlaylist") ? "" : r.title); ytResults = []; renderYtResults(); $("#ytIn").value = ""; return; }
  const i = +(b.dataset.play ?? b.dataset.queue ?? b.dataset.req), r = ytResults[i]; if (!r) return;
  if (b.dataset.play != null) djPlay(r.id, r.title === t("ytLinkSong") ? "" : r.title);
  else if (b.dataset.queue != null) djQueue(r.id, r.title === t("ytLinkSong") ? "" : r.title);
  else { db.ref(`rides/${R.code}/requests`).push({ id: r.id, title: r.title === t("ytLinkSong") ? "" : r.title, uid, name: ME.name, t: now() }); toast(t("requestSent")); }
  ytResults = []; renderYtResults(); $("#ytIn").value = "";
});
$("#reqList").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const k = b.dataset.ok || b.dataset.no, r = M.requests[k]; if (!r) return;
  if (b.dataset.ok) djQueue(r.id, r.title);
  db.ref(`rides/${R.code}/requests/${k}`).remove();
});

// ----- radio stations -----
function favList(){ try { return JSON.parse(store.get("aa_fav_st") || "[]"); } catch(e){ return []; } }
function isFav(url){ return favList().some(f => f.url === url); }
function toggleFav(st){
  let f = favList();
  if (f.some(x => x.url === st.url)) f = f.filter(x => x.url !== st.url);
  else { f.unshift({ name: st.name, url: st.url, sub: st.sub || "" }); toast(t("favAdded")); }
  store.set("aa_fav_st", JSON.stringify(f.slice(0, 40)));
}
async function rbSearch(q){
  for (const h of RB_HOSTS) {
    try { return await getJSON(`${h}/json/stations/search?${q}&hidebroken=true&order=votes&reverse=true&limit=40`); } catch(e){}
  }
  throw new Error("radio-browser");
}
// Turn raw results into a clean list: https streams only (needed for the app and Chrome), no duplicates.
function cleanStations(lists){
  const seenUrl = new Set(), seenName = new Set(), out = [];
  lists.flat().sort((a, b) => (b.votes || 0) - (a.votes || 0)).forEach(st => {
    const url = st.url_resolved || "", name = String(st.name || "").trim().replace(/\s+/g, " ");
    const key = name.toLowerCase();
    if (!/^https:/.test(url) || !name || RB_SKIP.test(name) || seenUrl.has(url) || seenName.has(key)) return;
    seenUrl.add(url); seenName.add(key);
    const sub = [st.country && st.countrycode !== "IN" ? st.country : "", (st.tags || "").split(",").slice(0, 2).join(", ")].filter(Boolean).join(" · ");
    out.push({ name: name.slice(0, 50), url, sub: sub.slice(0, 60) });
  });
  return out.slice(0, 30);
}
async function loadStations(){
  const key = M.stQuery ? "q:" + M.stQuery : M.tag;
  if (M.tag === "fav" && !M.stQuery) { M.stations = favList(); renderStations(); return; }
  if (M.stCache[key]) { M.stations = M.stCache[key]; renderStations(); return; }
  M.stations = []; M.stLoading = true; renderStations();
  try {
    const qs = M.stQuery ? [`name=${encodeURIComponent(M.stQuery)}`, `tag=${encodeURIComponent(M.stQuery.toLowerCase())}`] : STATION_CATS[M.tag];
    const res = await Promise.all(qs.map(q => rbSearch(q).catch(() => [])));
    M.stations = M.stCache[key] = cleanStations(res);
  } catch(e) { M.stations = []; }
  M.stLoading = false;
  renderStations();
}
function renderStations(){
  $("#stationTags").innerHTML = STATION_TAGS.map(k => `<button class="${k === M.tag && !M.stQuery ? "on" : ""}" data-tag="${k}">${esc(t("tag_" + k))}</button>`).join("");
  $("#stIn").placeholder = t("stSearchPh");
  const dj = isDJ();
  $("#btnSurprise").hidden = !dj || !M.stations.length;
  $("#btnSurprise").textContent = t("surprise");
  let html;
  if (M.stLoading) html = `<div class="muted small">${esc(t("searching"))}</div>`;
  else if (!M.stations.length) html = `<div class="muted small">${esc(M.tag === "fav" && !M.stQuery ? t("favEmpty") : t("noStations"))}</div>`;
  else {
    const playing = M.state.mode === "radio" && M.state.radio ? M.state.radio.url : null;
    html = M.stations.map((st, i) => `<div class="item st${st.url === playing ? " playing" : ""}">
      <button class="star${isFav(st.url) ? " on" : ""}" data-fav="${i}" aria-label="${esc(t("favourite"))}">${isFav(st.url) ? "★" : "☆"}</button>
      <span class="t">${esc(st.name)}${st.sub ? `<small class="muted">${esc(st.sub)}</small>` : ""}</span>
      ${dj ? `<button class="go" data-st="${i}">${esc(st.url === playing ? t("playingNow") : t("playNow"))}</button>` : ""}</div>`).join("")
      + (dj ? "" : `<div class="muted small">${esc(t("onlyDjStation"))}</div>`);
  }
  $("#stationList").innerHTML = html;
}
function playStation(st){
  if (!st || !isDJ()) return;
  musicRef().update({ mode: "radio", radio: { name: st.name, url: st.url }, yt: null });
  toast(t("nowOnAir", { name: st.name }));
}
$("#stationTags").addEventListener("click", e => { const b = e.target.closest("[data-tag]"); if (!b) return; M.tag = b.dataset.tag; M.stQuery = ""; $("#stIn").value = ""; loadStations(); });
$("#stForm").addEventListener("submit", e => { e.preventDefault(); M.stQuery = $("#stIn").value.trim().slice(0, 40); loadStations(); $("#stIn").blur(); });
$("#stIn").addEventListener("input", e => { if (!e.target.value.trim() && M.stQuery) { M.stQuery = ""; loadStations(); } });
$("#btnSurprise").addEventListener("click", () => {
  const list = M.stations.filter(st => !(M.state.radio && M.state.radio.url === st.url));
  playStation(list[Math.floor(Math.random() * list.length)]);
});
$("#stationList").addEventListener("click", e => {
  const f = e.target.closest("[data-fav]");
  if (f) { toggleFav(M.stations[+f.dataset.fav]); if (M.tag === "fav" && !M.stQuery) M.stations = favList(); renderStations(); return; }
  const b = e.target.closest("[data-st]"); if (b) playStation(M.stations[+b.dataset.st]);
});

function renderMusic(){
  if (!R.code) return;
  const s = M.state || {};
  const djName = s.dj === uid ? t("you") : (R.riders[s.dj] && R.riders[s.dj].name) || (s.dj === R.meta.captain ? R.meta.captainName : "–");
  $("#djOut").textContent = t("djIs", { name: djName }) + (s.mode === "yt" ? " · YouTube" : s.mode === "radio" ? " · " + t("radioStations") : "");
  let now_ = t("nothingPlaying");
  if (s.mode === "yt" && s.yt) now_ = (s.yt.title || t("ytLinkSong")) + (s.yt.paused ? " · " + t("paused") : "");
  if (s.mode === "radio" && s.radio) now_ = s.radio.name;
  $("#nowOut").textContent = now_;
  const dj = isDJ();
  $("#btnPlayPause").hidden = !dj || !s.mode;
  $("#btnPlayPause").textContent = (s.mode === "yt" && s.yt && s.yt.paused) ? "▶" : "❚❚";
  $("#btnNext").hidden = !dj || s.mode !== "yt";
  if (s.mode === "yt" && s.pl && s.pl.items && !s.yt) $("#btnPlayPause").hidden = true;
  $("#tabYt").setAttribute("aria-selected", M.tab === "yt");
  $("#tabRadio").setAttribute("aria-selected", M.tab === "radio");
  $("#paneYt").hidden = M.tab !== "yt"; $("#paneRadio").hidden = M.tab !== "radio";
  const q = s.queue || {}, qk = Object.keys(q).sort();
  $("#queueHead").textContent = t("upNext", { n: qk.length });
  $("#queueList").innerHTML = qk.map(k => `<div class="item"><span class="t">${esc(q[k].title || t("ytLinkSong"))} <small class="muted">· ${esc(q[k].by || "")}</small></span></div>`).join("");
  const reqs = Object.entries(M.requests || {}).filter(([, r]) => dj || r.uid === uid);
  $("#reqHead").textContent = reqs.length ? t("requestsN", { n: reqs.length }) : "";
  $("#reqList").innerHTML = reqs.map(([k, r]) => `<div class="item"><span class="t">${esc(r.title || t("ytLinkSong"))} <small class="muted">· ${esc(r.name)}</small></span>${dj ? `<button class="go" data-ok="${esc(k)}">${esc(t("accept"))}</button><button data-no="${esc(k)}">×</button>` : `<small class="muted">${esc(t("pending"))}</small>`}</div>`).join("");
  $("#btnMuteMusic").textContent = M.mutedLocal ? t("musicOn") : t("musicOff");
  renderMoods();
  renderVol();
  const online = Object.values(R.riders || {}).filter(r => r.online && !r.ended).length || 1;
  $("#musicListeners").textContent = t("listening", { n: online });
  $("#shareHint").hidden = !NATIVE; $("#shareHint").textContent = t("shareHint");
  updateMini();
  // playlist bar and search type
  const pl = s.pl;
  $("#plBar").hidden = !(s.mode === "yt" && pl && pl.items && pl.items.length);
  if (pl && pl.items) {
    $("#plTitle").textContent = pl.title || t("playlist");
    $("#plPos").textContent = t("plPos", { i: (pl.idx || 0) + 1, n: pl.items.length });
    $("#btnPlStop").hidden = !dj; $("#btnPlStop").textContent = t("stopPlaylist");
  }
  $("#ytKinds").hidden = !CFG.youtubeApiKey || !dj;
  $("#kindSongs").textContent = t("songs"); $("#kindPl").textContent = t("playlists");
  $$("#ytKinds button").forEach(b => b.classList.toggle("on", b.dataset.kind === M.ytKind));
  $("#ytIn").placeholder = !CFG.youtubeApiKey ? t("ytLinkPh") : M.ytKind === "playlist" && dj ? t("ytPlSearchPh") : t("ytSearchPh");
  if (M.tab === "radio") renderStations();
  renderYtResults();
}

// ---------- ride tracking for summary ----------
const TRK = { d: null };
function trackKey(){ return "aa_trk_" + R.code; }
function trackLoad(){
  try { TRK.d = JSON.parse(store.get(trackKey()) || "null"); } catch(e){ TRK.d = null; }
  if (!TRK.d) TRK.d = { pts: [], dist: 0, max: 0, moving: 0, start: Date.now(), lastT: 0, last: null };
}
let trkSaveT = 0;
function trackAdd(p){
  const d = TRK.d; if (!d || (p.acc && p.acc > 60)) return;
  const n = Date.now();
  if (p.spd != null) d.max = Math.max(d.max, p.spd * 3.6);
  if (d.last) {
    const m = distM({ lat: d.last[0], lng: d.last[1] }, p), dt = Math.min((n - d.lastT) / 1000, 30);
    if (m < 20) { if (p.spd != null && p.spd > 1.5) d.moving += dt; d.lastT = n; return; }
    const v = m / Math.max(dt, 1);
    if (v > 70) return;
    d.dist += m; if (v > 1.5) d.moving += dt;
    if (p.spd == null) d.max = Math.max(d.max, v * 3.6);
  }
  d.last = [+p.lat.toFixed(5), +p.lng.toFixed(5)]; d.lastT = n; d.pts.push(d.last);
  if (d.pts.length > 3000) d.pts = d.pts.filter((_, i) => i % 2 === 0);
  if (n - trkSaveT > 20000) { trkSaveT = n; store.set(trackKey(), JSON.stringify(d)); }
}

// ---------- end ride + summary ----------
let endArmed = null;
$("#btnEnd").addEventListener("click", async () => {
  const b = $("#btnEnd");
  if (!endArmed) { b.textContent = t("sure"); endArmed = setTimeout(() => { b.textContent = t("endRide"); endArmed = null; }, 3500); return; }
  clearTimeout(endArmed); endArmed = null;
  const snapshot = { meta: R.meta, riders: Object.keys(R.riders).length, trk: TRK.d, code: R.code };
  store.set(trackKey(), JSON.stringify(TRK.d || {}));
  await leaveRide();
  showSummary(snapshot);
});
async function leaveRide(){
  closeSheets();
  if (R.watch != null) navigator.geolocation.clearWatch(R.watch);
  try { if (R.wake) R.wake.release(); } catch(e){}
  await voiceLeave();
  M.audio.pause(); if (M.yt && M.yt.stopVideo) M.yt.stopVideo();
  // Privacy: remove this rider's number and location from the ride when they end it.
  try { if (riderRef) { riderRef.onDisconnect().cancel(); await riderRef.update({ online: false, ended: true, phone: null, lat: null, lng: null, spd: null }); } } catch(e){}
  R.refs.forEach(off => off()); R.refs = [];
  store.del("aa_joined");
  R.code = ""; R.riders = {}; R.msgs = []; R.myPos = null; riderRef = null; M.state = {}; M.requests = {};
  try { history.replaceState(null, "", location.pathname); } catch(e){}
}
async function showSummary(s){
  show("#scrSummary");
  try { await document.fonts.ready; } catch(e){}
  drawSummary(s);
}
function drawSummary(s){
  const cv = $("#sumCanvas"), g = cv.getContext("2d"), W = 1080, H = 1350;
  const brass = "#D4A24C", ink = "#14171A", text = "#EEEAE3", muted = "#9AA3AB";
  g.fillStyle = ink; g.fillRect(0, 0, W, H);
  g.strokeStyle = brass; g.lineWidth = 6; g.strokeRect(24, 24, W - 48, H - 48);
  const disp = '"Saira Condensed", "Arial Narrow", sans-serif', body = 'Hind, system-ui, sans-serif';
  g.fillStyle = brass; g.font = `600 34px ${body}`;
  g.fillText((APP_NAME + "  ·  " + t("cardBy", { brand: CFG.brand || "Amar Autos" })).toUpperCase(), 72, 120);
  g.fillStyle = text; g.font = `700 92px ${disp}`;
  wrapText(g, (s.meta.name || "").toUpperCase(), 72, 220, W - 144, 92, 2);
  g.fillStyle = muted; g.font = `500 36px ${body}`;
  g.fillText((s.meta.points || []).map(p => p.name).join("  →  ").slice(0, 70), 72, 400);
  // track
  const box = { x: 72, y: 450, w: W - 144, h: 470 };
  g.fillStyle = "#1D2227"; roundRect(g, box.x, box.y, box.w, box.h, 24); g.fill();
  const route = (s.meta.route && s.meta.route.coords) || [];
  const trk = (s.trk && s.trk.pts) || [];
  const all = trk.length > 5 ? trk.concat(route) : route.length ? route : trk;
  if (all.length > 1) {
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    all.forEach(([la, ln]) => { minLat = Math.min(minLat, la); maxLat = Math.max(maxLat, la); minLng = Math.min(minLng, ln); maxLng = Math.max(maxLng, ln); });
    const kx = Math.cos((minLat + maxLat) / 2 * Math.PI / 180);
    const spanX = Math.max((maxLng - minLng) * kx, 1e-4), spanY = Math.max(maxLat - minLat, 1e-4);
    const sc = Math.min((box.w - 100) / spanX, (box.h - 100) / spanY);
    const ox = box.x + (box.w - spanX * sc) / 2, oy = box.y + (box.h - spanY * sc) / 2;
    const P = ([la, ln]) => [ox + (ln - minLng) * kx * sc, oy + (maxLat - la) * sc];
    const line = (pts, color, w) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = color; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.stroke(); };
    if (route.length > 1) line(route, "#3A434C", 10);
    if (trk.length > 1) line(trk, brass, 12);
    const dotAt = (p, c) => { const [x, y] = P(p); g.beginPath(); g.arc(x, y, 16, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 5; g.strokeStyle = "#fff"; g.stroke(); };
    const first = trk[0] || route[0], lastP = trk[trk.length - 1] || route[route.length - 1];
    dotAt(first, "#3FB37F"); dotAt(lastP, "#C8323A");
  }
  // stats
  const d = s.trk || { dist: 0, moving: 0, max: 0 };
  const stats = [[(d.dist / 1000).toFixed(d.dist < 10000 ? 1 : 0), "km", t("sumDistance")], [fmtDur(d.moving || 0), "", t("sumTime")], [String(Math.round(d.max || 0)), "km/h", t("sumTop")]];
  stats.forEach(([v, u, l], i) => {
    const x = 72 + i * ((W - 144) / 3);
    g.fillStyle = text; g.font = `700 104px ${disp}`; g.fillText(v, x, 1080);
    const vw = g.measureText(v).width;
    g.fillStyle = muted; g.font = `600 38px ${disp}`; if (u) g.fillText(u, x + vw + 10, 1080);
    g.font = `500 32px ${body}`; g.fillText(l, x, 1130);
  });
  g.fillStyle = text; g.font = `600 36px ${body}`;
  g.fillText(t("sumRiders", { n: s.riders, cap: s.meta.captainName || "" }), 72, 1210);
  g.fillStyle = brass; g.font = `600 30px ${body}`;
  g.fillText(`${CFG.brand || "Amar Autos"} · ${CFG.brandLine || ""} · ${new Date().toLocaleDateString(LANG === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}`, 72, 1270);
}
function wrapText(g, str, x, y, maxW, lh, maxLines){
  const words = str.split(" "), lines = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + " " + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) {
      lines.push(line); line = words[i];
      if (lines.length === maxLines - 1) { line = words.slice(i).join(" "); break; }
    } else line = test;
  }
  while (g.measureText(line).width > maxW && line.length > 1) line = line.slice(0, -2) + "…";
  lines.push(line);
  lines.forEach((l, i) => g.fillText(l, x, y + i * lh));
}
function roundRect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function sumBlob(){ return new Promise(res => $("#sumCanvas").toBlob(res, "image/png")); }
function sumBase64(){ return $("#sumCanvas").toDataURL("image/png").split(",")[1]; }
$("#btnShareSum").addEventListener("click", async () => {
  if (NATIVE && NATIVE.shareImage) { NATIVE.shareImage(sumBase64(), t("shareText", { app: APP_NAME, brand: CFG.brand || "Amar Autos" })); return; }
  const blob = await sumBlob(); if (!blob) return;
  const file = new File([blob], "throttle-tribe-ride.png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: t("shareText", { app: APP_NAME, brand: CFG.brand || "Amar Autos" }) }); return; } catch(e){ if (e && e.name === "AbortError") return; }
  }
  saveBlob(blob);
});
$("#btnSaveSum").addEventListener("click", async () => {
  if (NATIVE && NATIVE.saveImage) { NATIVE.saveImage(sumBase64()); return; }
  const b = await sumBlob(); if (b) saveBlob(b);
});
function saveBlob(b){ const a = $("#sumDownload"); a.href = URL.createObjectURL(b); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
$("#btnHome").addEventListener("click", () => { show("#scrJoin"); $("#inCode").value = ""; showJoinHome(); });

// ---------- start ----------
applyLang();
if (NATIVE && NATIVE.checkUpdate) {
  $("#btnUpdate").hidden = false;
  $("#btnUpdate").addEventListener("click", () => NATIVE.checkUpdate());
}
$("#buildInfo").textContent = (NATIVE && NATIVE.appVersion ? "App v" + NATIVE.appVersion() + " · " : "") + "Build 2026-12-22b" + (NATIVE ? " · Android" : "") + " · " + (((CFG.firebase || {}).projectId) || "no-config") + (CFG.agoraAppId ? " · radio ✓" : "");
showJoinHome();
setTimeout(takeNativeShare, 800);
// Opened from an invite link with a saved profile: go straight into the ride.
if (urlCode && savedProfile()) {
  fbReady().then(() => db.ref(`rides/${urlCode}/meta`).get()).then(snap => {
    if (!snap.exists()) { $("#joinErr").textContent = t("errNoRide"); return; }
    ME = savedProfile(); enterRide(urlCode, snap.val());
  }).catch(e => { $("#joinErr").textContent = fbErr(e); });
}
})();
