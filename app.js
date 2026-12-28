/* Wetter-App — Open-Meteo + RainViewer, Favoriten in localStorage */
'use strict';

const $  = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const LS_FAVS = 'wetter.favs', LS_ACT = 'wetter.active';

/* ---------- WMO Codes ---------- */
const WMO = [
  [0,'Klar','☀️'],[1,'Überwiegend klar','🌤️'],[2,'Teilweise bewölkt','⛅'],[3,'Bedeckt','☁️'],
  [45,'Nebel','🌫️'],[48,'Reifnebel','🌫️'],
  [51,'Leichter Nieselregen','🌦️'],[53,'Nieselregen','🌦️'],[55,'Starker Nieselregen','🌧️'],
  [56,'Gefrier. Nieselregen','🌧️'],[57,'Gefrier. Nieselregen','🌧️'],
  [61,'Leichter Regen','🌦️'],[63,'Regen','🌧️'],[65,'Starker Regen','🌧️'],
  [66,'Gefrier. Regen','🌧️'],[67,'Gefrier. Regen','🌧️'],
  [71,'Leichter Schnee','🌨️'],[73,'Schnee','🌨️'],[75,'Starker Schnee','❄️'],[77,'Schneegries','❄️'],
  [80,'Leichte Schauer','🌦️'],[81,'Schauer','🌧️'],[82,'Starke Schauer','🌧️'],
  [85,'Schneeschauer','🌨️'],[86,'Starke Schneeschauer','🌨️'],
  [95,'Gewitter','🌩️'],[96,'Gewitter + Hagel','⛈️'],[99,'Gewitter + Hagel','⛈️'],
];
const wmo = c => { const m = WMO.find(w => w[0] === c); return m ? {t:m[1], e:m[2]} : {t:'–', e:'🌡️'}; };
const DIRS = ['N','NNO','NO','ONO','O','OSO','SO','SSO','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const dir16 = d => DIRS[Math.round(d / 22.5) % 16];
const WD = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const pd = s => new Date(s.length === 10 ? s + 'T00:00' : s);          // lokales ISO parsen
const hhmm = d => String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');

/* ---------- State ---------- */
let favs = [];            // [{id, name, sub, lat, lon}]
let activeId = null;
let loc = null;           // aktiver Ort
let W = null;             // open-meteo Daten
let map = null, radarLayer = null, marker = null;
let RV = null, frames = [], fr = 0, playing = true, playTimer = null, sampleCache = null;

const loadFavs = () => { try { favs = JSON.parse(localStorage.getItem(LS_FAVS)) || []; } catch { favs = []; }
                         activeId = localStorage.getItem(LS_ACT); };
const saveFavs = () => { localStorage.setItem(LS_FAVS, JSON.stringify(favs));
                         if (activeId) localStorage.setItem(LS_ACT, activeId); };
const activeLoc = () => favs.find(f => f.id === activeId) || null;

/* ---------- Open-Meteo ---------- */
async function fetchWeather(l) {
  const base = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${l.lat}&longitude=${l.lon}&timezone=auto`
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m'
    + '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,sunshine_duration,daylight_duration,precipitation_sum,precipitation_probability_max'
    + '&forecast_days=7';
  let r = await fetch(base + '&minutely_15=precipitation&forecast_minutely_15=12').then(r => r.json());
  if (r.error) r = await fetch(base).then(r => r.json());   // minutely_15 nicht überall verfügbar
  return r;
}

/* ---------- Render: Heute ---------- */
function renderDay() {
  const c = W.current, d = W.daily;
  const w = wmo(c.weather_code);
  $('#loc-title').textContent = loc.name;
  $('#updated').textContent = `Stand ${hhmm(new Date())} · ${loc.sub || ''}`;
  $('#now-icon').textContent = w.e;
  $('#now-temp').textContent = Math.round(c.temperature_2m);
  $('#now-text').textContent = w.t;
  $('#now-feels').textContent = Math.round(c.apparent_temperature) + '°';
  $('#now-wind').textContent = `${Math.round(c.wind_speed_10m)} km/h ${dir16(c.wind_direction_10m)}`;
  $('#now-hum').textContent = Math.round(c.relative_humidity_2m) + ' %';
  $('#now-prec').textContent = (c.precipitation ?? 0).toFixed(1).replace('.', ',') + ' mm';

  /* Sonne */
  const rise = pd(d.sunrise[0]), set = pd(d.sunset[0]);
  const sunH = d.sunshine_duration[0] != null ? d.sunshine_duration[0] / 3600 : null;
  $('#sun-rise').textContent = hhmm(rise);
  $('#sun-set').textContent  = hhmm(set);
  $('#sun-hours').textContent = sunH != null ? sunH.toFixed(1).replace('.', ',') + ' h' : '–';
  $('#sun-day').textContent = (d.daylight_duration[0] / 3600).toFixed(1).replace('.', ',') + ' h';

  /* Regen-Countdown */
  renderRain();

  /* Stündlich (nächste 24 h) */
  const now = new Date(); now.setMinutes(0, 0, 0);
  let start = W.hourly.time.findIndex(t => pd(t) >= now);
  if (start < 0) start = 0;
  const box = $('#hourly'); box.innerHTML = '';
  for (let i = start; i < Math.min(start + 24, W.hourly.time.length); i++) {
    const t = pd(W.hourly.time[i]), hw = wmo(W.hourly.weather_code[i]);
    const pp = W.hourly.precipitation_probability[i] ?? 0;
    const el = document.createElement('div');
    el.className = 'hcell' + (i === start ? ' now' : '');
    el.innerHTML = `<div class="ht">${i === start ? 'JETZT' : hhmm(t)}</div>`
      + `<div class="he">${hw.e}</div>`
      + `<div>${Math.round(W.hourly.temperature_2m[i])}°</div>`
      + `<div class="hp">${pp > 0 ? pp + '%' : ''}</div>`
      + `<div class="hbar"><i style="height:${pp}%"></i></div>`;
    box.appendChild(el);
  }

  /* Details */
  $('#details').innerHTML = `
    <div><span>Max / Min</span><b>${Math.round(d.temperature_2m_max[0])}° / ${Math.round(d.temperature_2m_min[0])}°</b></div>
    <div><span>Regen heute</span><b>${(d.precipitation_sum[0] ?? 0).toFixed(1).replace('.', ',')} mm</b></div>
    <div><span>Regenwarsch. max</span><b>${d.precipitation_probability_max[0] ?? 0} %</b></div>
    <div><span>Tageslicht</span><b>${(d.daylight_duration[0] / 3600).toFixed(1).replace('.', ',')} h</b></div>`;
}

function renderRain() {
  const d = W.daily, title = $('#rain-title'), sub = $('#rain-sub'), ic = $('#rain-icon');
  let txt = null, icon = '✅', sub2 = null;

  /* 1) Minuten-Detail (Open-Meteo minutely_15) */
  const m = W.minutely_15;
  if (m && m.time && m.precipitation) {
    const now = Date.now();
    let start = m.time.findIndex(t => pd(t).getTime() >= now - 60e3);
    if (start < 0) start = 0;
    const limit = Math.min(start + 12, m.time.length);   // 3 h
    let hit = -1;
    for (let i = start; i < limit; i++) if ((m.precipitation[i] || 0) >= 0.05) { hit = i; break; }
    if (hit >= 0) {
      const mins = Math.max(0, Math.round((pd(m.time[hit]).getTime() - now) / 60e3));
      txt = mins <= 2 ? 'Regen setzt gerade ein' : `Regen in ~${mins} Min`;
      icon = '🌧️';
      const mm = m.precipitation.slice(hit, hit + 12).reduce((a, b) => a + (b || 0), 0);
      sub2 = `in den nächsten 3 h: ${mm.toFixed(1).replace('.', ',')} mm`;
    } else {
      txt = 'Kein Regen in den nächsten 3 h';
    }
  }
  /* 2) Fallback: stündliche Wahrscheinlichkeit */
  if (txt === null) {
    const now = new Date(); now.setMinutes(0, 0, 0);
    let start = W.hourly.time.findIndex(t => pd(t) >= now);
    if (start < 0) start = 0;
    let hit = -1;
    for (let i = start; i < Math.min(start + 12, W.hourly.time.length); i++)
      if ((W.hourly.precipitation_probability[i] ?? 0) >= 40) { hit = i; break; }
    if (hit >= 0) {
      txt = `Hohe Regenwahrscheinlichkeit in ~${hit - start + 1} h`;
      icon = '🌦️';
      sub2 = `${W.hourly.precipitation_probability[hit]} % um ${hhmm(pd(W.hourly.time[hit]))} Uhr`;
    } else txt = 'Kaum Regenwahrscheinlichkeit (3 h)';
  }
  title.textContent = txt;
  sub.textContent = sub2 || `Regen heute gesamt: ${(d.precipitation_sum[0] ?? 0).toFixed(1).replace('.', ',')} mm · Tagesmax ${d.precipitation_probability_max[0] ?? 0} %`;
  ic.textContent = icon;
}

/* ---------- Render: Woche ---------- */
function renderWeek() {
  const d = W.daily;
  $('#loc-title-week').textContent = loc.name;
  const box = $('#week'); box.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const t = pd(d.time[i]), w = wmo(d.weather_code[i]);
    const sunD = d.sunshine_duration[i];
    const sun = sunD != null ? sunD / 3600 : null;
    const row = document.createElement('div');
    row.className = 'wrow';
    row.innerHTML = `
      <div class="wd">${i === 0 ? 'Heute' : WD[t.getDay()]}</div>
      <div class="we">${w.e}</div>
      <div class="wp">💧 ${(d.precipitation_sum[i] ?? 0).toFixed(1).replace('.', ',')} mm<br>${d.precipitation_probability_max[i] ?? 0} %</div>
      <div class="ws">☀️ ${sun != null ? sun.toFixed(1).replace('.', ',') + ' h' : '–'}</div>
      <div class="wt"><span>${Math.round(d.temperature_2m_min[i])}°</span> <b>${Math.round(d.temperature_2m_max[i])}°</b></div>`;
    box.appendChild(row);
  }
}

/* ---------- Radar (RainViewer) ---------- */
const TILE = '/{z}';   // wird zu /256/2/{x}/{y}/{z}/1_1.png
function frameUrl(f) { return `${RV.host}${f.path}/256/2/{x}/{y}/{z}/1_1.png`; }

function initMap() {
  map = L.map('map', { zoomControl: false, attributionControl: false, zoomSnap: .5 })
         .setView([loc.lat, loc.lon], 9);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    { subdomains: 'abcd', maxZoom: 19 }).addTo(map);
  marker = L.circleMarker([loc.lat, loc.lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#7f9cf5', fillOpacity: 1 }).addTo(map);
}

async function loadRadar() {
  if (!RV) {
    try { RV = await fetch('https://api.rainviewer.com/public/weather-maps.json?_=' + Date.now()).then(r => r.json()); }
    catch { $('#radar-cloud').textContent = 'Radar nicht verfügbar'; return; }
  }
  frames = [...RV.radar.past, ...RV.radar.nowcast];
  if (!frames.length) return;
  fr = RV.radar.past.length - 1;                 // beim "Jetzt" starten
  if (!radarLayer) {
    radarLayer = L.tileLayer(frameUrl(frames[fr]), { opacity: .85, zIndex: 450 }).addTo(map);
    // Leaflet-Fix: aus dem Cache geladene Tiles feuern 'load' vor dem Listener
    // → bleiben auf opacity 0. Nach dem Src-Setzen komplett-Tiles manuell abschließen.
    const origCreate = radarLayer.createTile.bind(radarLayer);
    radarLayer.createTile = function (coords, done) {
      const tile = origCreate(coords, done);
      tile.onload = null; tile.onerror = null;
      const finish = () => {
        tile.className += ' rv-tiles';
        tile.style.opacity = radarLayer.options.opacity;
        done(null, tile);
      };
      if (tile.complete && tile.naturalWidth) finish();
      else { tile.onload = finish; tile.onerror = () => done(null, tile); }
      return tile;
    };
  }
  radarLayer.setUrl(frameUrl(frames[fr]));
  showFrame(fr);
  $('#frameslider').max = frames.length - 1;
  buildStrip();
  startPlay();
}

function showFrame(i) {
  fr = (i + frames.length) % frames.length;
  const f = frames[fr];
  if (radarLayer) radarLayer.setUrl(frameUrl(f));
  const t = new Date(f.time * 1000);
  $('#frametime').textContent = (fr < RV.radar.past.length ? 'Vergangenheit · ' : 'Prognose · ') + hhmm(t);
  $('#frameslider').value = fr;
  $$('.sbar').forEach((b, j) => b.style.outline = j === fr ? '1px solid #fff' : '');
}

function startPlay() {
  clearInterval(playTimer);
  playing = true; $('#btn-play').textContent = '⏸';
  playTimer = setInterval(() => showFrame(fr + 1), 380);
}
function stopPlay() { playing = false; $('#btn-play').textContent = '▶'; clearInterval(playTimer); }

/* Wolken-Sampling: Intensität pro Frame am Ort */
function tileXY(lat, lon, z) {
  const n = 2 ** z, r = lat * Math.PI / 180;
  return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n];
}
function loadTile(img, url) {
  return new Promise(res => {
    img.onload = () => res(img); img.onerror = () => res(null);
    img.src = url;
  });
}
async function sampleFrames() {
  const z = 8, [fx, fy] = tileXY(loc.lat, loc.lon, z);
  const out = [];
  for (const f of frames) {
    const img = new Image(); img.crossOrigin = 'anonymous';
    const url = `${RV.host}${f.path}${TILE}/${z}/${Math.floor(fx)}/${Math.floor(fy)}`;
    const im = await loadTile(img, url);
    let v = 0;
    if (im) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0);
      try {
        const px = cx.getImageData(0, 0, 256, 256).data;
        for (let i = 0; i < px.length; i += 4) {
          const a = px[i + 3] / 255;
          if (a > .05) v = Math.max(v, a * (px[i] * .3 + px[i + 1] * .5 + px[i + 2] * .2) / 255);
        }
      } catch { v = .3; }   // Canvas gesperrt → neutral
    }
    out.push(v);
  }
  return out;
}

function buildStrip() {
  const box = $('#strip'); box.innerHTML = '';
  frames.forEach((f, i) => {
    const b = document.createElement('div');
    b.className = 'sbar' + (i === RV.radar.past.length - 1 ? ' nowline' : '');
    b.innerHTML = '<div class="fill"></div>';
    b.onclick = () => { stopPlay(); showFrame(i); };
    box.appendChild(b);
  });
  const nowPct = RV.radar.past.length / frames.length * 100;
  $('#strip-now').style.left = nowPct + '%';
  sampleFrames().then(vals => {
    sampleCache = vals;
    vals.forEach((v, i) => {
      const fill = $$('.sbar .fill')[i];
      const h = Math.max(4, Math.min(100, v * 260));
      fill.style.height = h + '%';
      fill.style.background = v > .02 ? `rgb(${60 + v * 120},${140 + v * 60},${220})` : 'var(--line)';
    });
    radarCloudText(vals);
  }).catch(() => { $$('.sbar .fill').forEach(f => f.style.height = '8%'); });
}

function radarCloudText(vals) {
  const from = RV.radar.past.length;              // Prognose-Frames ab jetzt
  const nowI = from - 1;
  let first = -1;
  for (let i = Math.max(0, nowI); i < frames.length; i++)
    if (vals[i] > .12) { first = i; break; }
  const el = $('#radar-cloud');
  if (first < 0) el.textContent = '🛰 Keine Wolken/R Regen in 2 h';
  else {
    const mins = Math.round((frames[first].time - frames[nowI].time) * 1);
    el.textContent = mins <= 5 ? '🌧 Regenwolken gerade am Ort'
      : `☁️ Wolken/Regen in ~${mins} Min`;
  }
}

/* ---------- Favoriten / Suche ---------- */
function renderChips() {
  const box = $('#chips'); box.innerHTML = '';
  favs.forEach(f => {
    const c = document.createElement('button');
    c.className = 'chip' + (f.id === activeId ? ' active' : '');
    c.innerHTML = `<span>${f.name}</span>` + (document.body.classList.contains('editing') ? '<span class="del">✕</span>' : '');
    c.onclick = e => {
      if (document.body.classList.contains('editing') && e.target.classList.contains('del')) {
        favs = favs.filter(x => x.id !== f.id);
        if (activeId === f.id) activeId = favs[0]?.id || null;
        saveFavs(); renderChips();
        if (activeId) setLoc(activeLoc()); else openSearch();
      } else { activeId = f.id; saveFavs(); renderChips(); setLoc(f); }
    };
    box.appendChild(c);
  });
  const add = document.createElement('button');
  add.className = 'chip chipadd'; add.textContent = '＋ Ort';
  add.onclick = openSearch;
  box.appendChild(add);
}

const geo = q => fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=de&format=json`)
  .then(r => r.json());

function openSearch() { $('#overlay').classList.add('open'); setTimeout(() => $('#search').focus(), 120); }
function closeSearch() { $('#overlay').classList.remove('open'); }

function addFav(r) {
  const id = `${(+r.latitude).toFixed(3)},${(+r.longitude).toFixed(3)}`;
  if (!favs.find(f => f.id === id))
    favs.push({ id, name: r.name, sub: [r.admin1, r.country].filter(Boolean).join(' · '), lat: r.latitude, lon: r.longitude });
  activeId = id; saveFavs(); renderChips(); closeSearch(); setLoc(activeLoc());
}

let geoTimer = null;
$('#search').addEventListener('input', e => {
  clearTimeout(geoTimer);
  const q = e.target.value.trim();
  if (q.length < 2) { $('#results').innerHTML = ''; return; }
  geoTimer = setTimeout(async () => {
    const r = await geo(q).catch(() => null);
    const box = $('#results'); box.innerHTML = '';
    (r?.results || []).forEach(x => {
      const row = document.createElement('div');
      row.className = 'rrow';
      row.innerHTML = `<b>${x.name}</b><span>${[x.admin1, x.country].filter(Boolean).join(' · ')}</span>`;
      row.onclick = () => addFav(x);
      box.appendChild(row);
    });
    if (!r?.results?.length) box.innerHTML = '<div class="rrow"><span>Keine Treffer</span></div>';
  }, 320);
});

/* GPS */
$('#btn-gps').onclick = () => {
  $('#btn-gps').textContent = '📍 Standort wird ermittelt…';
  navigator.geolocation.getCurrentPosition(async pos => {
    const { latitude: lat, longitude: lon } = pos.coords;
    const r = await geo('').catch(() => null);
    const id = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const name = 'Mein Standort';
    if (!favs.find(f => f.id === id)) favs.push({ id, name, sub: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon });
    activeId = id; saveFavs(); renderChips(); closeSearch(); setLoc(activeLoc());
    $('#btn-gps').textContent = '📍 Meinen Standort verwenden';
  }, () => { $('#btn-gps').textContent = '⚠️ GPS fehlgeschlagen — Suche verwenden'; },
  { enableHighAccuracy: true, timeout: 10000 });
};

/* ---------- Ort wechseln / Refresh ---------- */
async function setLoc(l) {
  if (!l) return;
  loc = l;
  $('#loc-title').textContent = l.name;
  $('#radar-loc').textContent = '🛰 ' + l.name;
  if (!map) initMap();
  map.setView([l.lat, l.lon], 9); marker.setLatLng([l.lat, l.lon]);
  $('#hourly').innerHTML = $('#week').innerHTML = '<div class="card">lädt…</div>';
  W = await fetchWeather(l);
  renderDay(); renderWeek();
  sampleCache = null;
  loadRadar();
}

/* ---------- UI-Bindings ---------- */
$$('.tabbtn').forEach(b => b.onclick = () => {
  $$('.tabbtn').forEach(x => x.classList.toggle('active', x === b));
  $$('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + b.dataset.tab));
  if (b.dataset.tab === 'radar' && map) setTimeout(() => map.invalidateSize(), 60);
});
$('#btn-edit').onclick = () => {
  document.body.classList.toggle('editing');
  renderChips();
};
$('#btn-close-ov').onclick = closeSearch;
$('#overlay').onclick = e => { if (e.target.id === 'overlay') closeSearch(); };
$('#btn-play').onclick = () => playing ? stopPlay() : startPlay();
$('#frameslider').oninput = e => { stopPlay(); showFrame(+e.target.value); };

/* Auto-Refresh alle 10 min */
setInterval(() => { if (loc) fetchWeather(loc).then(w => { W = w; renderDay(); renderWeek(); }).catch(() => {}); }, 10 * 60e3);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && loc) fetchWeather(loc).then(w => { W = w; renderDay(); renderWeek(); }).catch(() => {});
});

/* ---------- Init ---------- */
loadFavs();
renderChips();
if (activeLoc()) {
  setLoc(activeLoc());
  initMap(); loadRadar();
} else {
  openSearch();
  /* erster Start: direkt GPS anbieten */
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude: lat, longitude: lon } = pos.coords;
      const id = `${lat.toFixed(3)},${lon.toFixed(3)}`;
      favs.push({ id, name: 'Mein Standort', sub: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon });
      activeId = id; saveFavs(); renderChips(); closeSearch(); setLoc(activeLoc());
      initMap(); loadRadar();
    }, () => {}, { enableHighAccuracy: true, timeout: 8000 });
  }
}