
/* Time Tracker PWA
   - localStorage only (privacy-friendly)
   - multiple slots/day
   - categories + homeoffice
   - today list + monthly summary
   - CSV export
*/

const $ = (id) => document.getElementById(id);

const key = "tt_slots_v1";
const keyTimer = "tt_running_v1";

function loadSlots(){
  try { return JSON.parse(localStorage.getItem(key) || "[]"); }
  catch { return []; }
}
function saveSlots(slots){
  localStorage.setItem(key, JSON.stringify(slots));
}

function pad(n){ return String(n).padStart(2,"0"); }

function toMinutes(hhmm){
  if(!hhmm) return null;
  const [h,m] = hhmm.split(":").map(Number);
  return h*60 + m;
}

function minutesToHM(min){
  const h = Math.floor(min/60);
  const m = Math.round(min%60);
  return `${h}:${pad(m)}`;
}

function isoDate(d){
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = pad(dt.getMonth()+1);
  const day = pad(dt.getDate());
  return `${y}-${m}-${day}`;
}

function nowHHMM(){
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function calcDurationMin(start, end){
  const s = toMinutes(start);
  const e = toMinutes(end);
  if(s==null || e==null) return null;
  // If end before start, assume it crosses midnight (rare, but safe)
  let dur = e - s;
  if(dur < 0) dur += 24*60;
  return dur;
}

function uid(){
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function setDefaults(){
  const today = isoDate(new Date());
  $("date").value = today;
  $("start").value = "";
  $("end").value = "";
  $("category").value = "Einsatz/Klientenarbeit";
  $("homeoffice").checked = false;
  $("note").value = "";
}

function render(){
  const slots = loadSlots();
  const today = $("date").value || isoDate(new Date());
  renderToday(slots, today);
  renderMonthSummary(slots);
}

function renderToday(slots, day){
  const list = $("todayList");
  list.innerHTML = "";
  const tpl = $("slotTpl");

  const daySlots = slots
    .filter(s => s.date === day)
    .sort((a,b) => (a.start||"").localeCompare(b.start||""));

  let total = 0;
  for(const s of daySlots){
    total += s.durationMin || 0;

    const node = tpl.content.cloneNode(true);
    node.querySelector(".slot-time").textContent = `${s.start || "??:??"}–${s.end || "??:??"} · ${minutesToHM(s.durationMin || 0)}`;
    node.querySelector(".badge").textContent = s.category || "—";
    const ho = node.querySelector(".badge.ho");
    if(s.homeoffice){ ho.hidden = false; }
    node.querySelector(".slot-note").textContent = s.note ? s.note : "";
    node.querySelector(".x").addEventListener("click", () => {
      const after = loadSlots().filter(x => x.id !== s.id);
      saveSlots(after);
      render();
    });
    list.appendChild(node);
  }

  $("todayTotal").textContent = minutesToHM(total);
}

function monthKeyFromDate(iso){
  return iso.slice(0,7); // YYYY-MM
}

function fillMonthPicker(){
  const sel = $("monthPick");
  sel.innerHTML = "";
  const slots = loadSlots();

  const keys = new Set(slots.map(s => monthKeyFromDate(s.date)));
  // Always include current month
  keys.add(monthKeyFromDate(isoDate(new Date())));

  const sorted = Array.from(keys).sort().reverse();
  for(const k of sorted){
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = k;
    sel.appendChild(opt);
  }
}

function renderMonthSummary(slots){
  fillMonthPicker();
  const month = $("monthPick").value;

  const inMonth = slots.filter(s => monthKeyFromDate(s.date) === month);
  const sum = (pred) => inMonth.filter(pred).reduce((acc,s)=>acc+(s.durationMin||0),0);

  const breakMin = sum(s => (s.category||"") === "Pause");
  const workMin  = sum(s => (s.category||"") !== "Pause");
  const hoMin    = sum(s => (s.homeoffice) && (s.category||"") !== "Pause");

  $("mWork").textContent = minutesToHM(workMin);
  $("mBreak").textContent = minutesToHM(breakMin);
  $("mHO").textContent = minutesToHM(hoMin);
}

function addSlot(){
  const date = $("date").value;
  const start = $("start").value;
  const end = $("end").value;
  const category = $("category").value;
  const homeoffice = $("homeoffice").checked;
  const note = $("note").value.trim();

  if(!date) return alert("Bitte Datum wählen.");
  if(!start || !end) return alert("Bitte Start und Ende eintragen (oder Timer benutzen).");

  const dur = calcDurationMin(start, end);
  if(dur == null || dur <= 0) return alert("Dauer ungültig. Prüfe Start/Ende.");
  if(dur > 18*60) return alert("Dauer wirkt zu groß. Prüfe Start/Ende (über Mitternacht?).");

  const slot = { id: uid(), date, start, end, durationMin: dur, category, homeoffice, note, createdAt: Date.now() };
  const slots = loadSlots();
  slots.push(slot);
  saveSlots(slots);

  // Reset time fields for faster next entry
  $("start").value = "";
  $("end").value = "";
  $("note").value = "";

  render();
}

function csvExport(){
  const slots = loadSlots().slice().sort((a,b)=> (a.date+a.start).localeCompare(b.date+b.start));
  const rows = [
    ["date","start","end","duration_h","duration_min","category","homeoffice","note"].join(",")
  ];
  for(const s of slots){
    const h = ((s.durationMin||0)/60).toFixed(2);
    const row = [
      s.date, s.start, s.end, h, String(s.durationMin||0),
      (s.category||"").replaceAll('"','""'),
      s.homeoffice ? "Yes" : "No",
      (s.note||"").replaceAll('"','""')
    ].map(v => `"${String(v)}"`).join(",");
    rows.push(row);
  }
  const blob = new Blob([rows.join("\n")], {type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `time-tracker-export-${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function clearAll(){
  if(!confirm("Wirklich alles löschen? Das kann nicht rückgängig gemacht werden.")) return;
  localStorage.removeItem(key);
  localStorage.removeItem(keyTimer);
  render();
}

function loadRunning(){
  try { return JSON.parse(localStorage.getItem(keyTimer) || "null"); }
  catch { return null; }
}
function saveRunning(obj){
  if(obj) localStorage.setItem(keyTimer, JSON.stringify(obj));
  else localStorage.removeItem(keyTimer);
}

function updateTimerUI(){
  const run = loadRunning();
  const btnStart = $("btnStart");
  const btnStop = $("btnStop");
  const hint = $("timerHint");

  if(!run){
    btnStart.disabled = false;
    btnStop.disabled = true;
    hint.textContent = "";
    return;
  }
  btnStart.disabled = true;
  btnStop.disabled = false;

  const now = new Date();
  const startedAt = new Date(run.startedAt);
  const min = Math.max(0, Math.round((now - startedAt)/60000));
  hint.textContent = `Läuft seit ${run.startHHMM} (${minutesToHM(min)} bisher). Kategorie: ${run.category}${run.homeoffice ? " · HO" : ""}`;
}

function startTimer(){
  const date = $("date").value || isoDate(new Date());
  const startHHMM = nowHHMM();
  const category = $("category").value;
  const homeoffice = $("homeoffice").checked;
  const note = $("note").value.trim();

  const run = { date, startHHMM, category, homeoffice, note, startedAt: Date.now() };
  saveRunning(run);
  $("start").value = startHHMM;
  $("end").value = "";
  updateTimerUI();
}

function stopTimer(){
  const run = loadRunning();
  if(!run) return;

  const endHHMM = nowHHMM();
  $("date").value = run.date;
  $("start").value = run.startHHMM;
  $("end").value = endHHMM;
  $("category").value = run.category;
  $("homeoffice").checked = !!run.homeoffice;
  $("note").value = run.note || "";

  saveRunning(null);
  updateTimerUI();
  // don't auto-save; user can adjust end time then "Slot speichern"
}

function initPWA(){
  // iOS Safari doesn't support beforeinstallprompt; button stays hidden.
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = $("btnInstall");
    btn.hidden = false;
    btn.onclick = async () => {
      btn.hidden = true;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
    };
  });

  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("service-worker.js");
  }
}

function init(){
  initPWA();

  setDefaults();
  $("date").addEventListener("change", render);
  $("monthPick").addEventListener("change", () => renderMonthSummary(loadSlots()));

  $("btnAdd").addEventListener("click", addSlot);
  $("btnExport").addEventListener("click", csvExport);
  $("btnClear").addEventListener("click", clearAll);

  $("btnStart").addEventListener("click", startTimer);
  $("btnStop").addEventListener("click", stopTimer);

  // Restore running timer UI
  updateTimerUI();
  setInterval(updateTimerUI, 15000);

  render();
}

init();
