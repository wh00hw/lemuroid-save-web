# Salvataggi Lemuroid (web)

Pagina statica che usa adb via WebUSB (libreria Tango / ya-webadb) per scaricare
e sostituire i salvataggi di Lemuroid (`Android/data/com.swordfish.lemuroid/files/saves`)
direttamente dal browser.

- `site/` — il sito pronto da pubblicare (`index.html` + `app.js`)
- `src/main.js` — sorgente; dopo una modifica: `npm install && npm run build`

## Prova in locale

    python3 -m http.server 8080 -d site

poi apri http://localhost:8080 con Chrome. WebUSB funziona solo su `https://` o `localhost`.
Se sul PC gira il server adb, fermalo prima (`adb kill-server`), altrimenti il telefono risulta occupato.

## Pubblicazione su GitHub Pages

Carica il contenuto di `site/` in un repository e attiva Pages (Settings → Pages),
oppure pubblica la cartella su qualunque hosting statico con HTTPS.

## Requisiti per chi la usa

- Chrome o Edge (computer o Android). Niente Safari/Firefox.
- Debug USB attivo sul telefono e cavo dati.
