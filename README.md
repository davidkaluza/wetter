# 🌦 Wetter

Eine schlanke Wetter-**PWA** für dein iPhone — ohne Backend, ohne API-Keys,
gehostet auf GitHub Pages. Orte als Favoriten speichern, Tages- und
Wochenansicht, Sonnenstunden, Regen-Countdown und eine **Radar-Karte mit
Wolken-Animation**, die zeigt, wann die Regenwolken ziehen.

## ▶ App öffnen

| QR-Code scannen oder direkt antippen |
|:---:|
| [![QR-Code — Wetter-App öffnen](qr.png)](https://davidkaluza.github.io/wetter/) |

**👉 https://davidkaluza.github.io/wetter/**

## 📲 Auf dem iPhone installieren

1. Link in **Safari** öffnen (QR-Code scannen mit der Kamera)
2. Teilen-Icon ▸ **„Zum Home-Bildschirm"**
3. Fertig — die App startet im Vollbild mit eigenem Icon

## ✨ Funktionen

- **Favoriten** — Orte suchen ( deutsch), als Chip ablegen und jederzeit wechseln oder löschen; gespeichert im Gerät (localStorage)
- **Tagesansicht** — aktuelle Temperatur, 24-Stunden-Verlauf
- **⏱ Zeit bis Regen** — Countdown aus 15-Minuten-Niederschlagsdaten („Regen in ~130 Min")
- **Wochenansicht** — 7 Tage mit Min/Max, Regenmenge und Regenwahrscheinlichkeit
- **☀️ Sonne** — Sonnenauf-/-untergang, Tageslichtdauer und **Sonnenstunden** pro Tag
- **🌧 Radar-Karte** — Regenwolken der letzten 2 Stunden + Prognose als **Mini-Video**:
  Play/Pause, Zeit-Slider, Timeline mit „jetzt"-Marker und
  „Regenwolken gerade am Ort"-Aussage

## 🔧 Technik

Reines Frontend (HTML/CSS/JS + Leaflet), keine Keys, kein Build-Schritt:

| Baustein | Quelle |
|---|---|
| Wetter & Geocoding | [Open-Meteo](https://open-meteo.com) (keyless, CORS) |
| Radar-Tiles | [RainViewer](https://www.rainviewer.com) |
| Karte | CARTO Dark / OSM |
| PWA | manifest.webmanifest +apple-touch-icon |

## 📁 Repo

```
index.html   app.js   style.css
manifest.webmanifest   icons   qr.png
```

Daten & Radar-Daten © Open-Meteo bzw. RainViewer, Karte © OpenStreetMap/CARTO.