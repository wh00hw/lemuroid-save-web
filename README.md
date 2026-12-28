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

## Pagina «Aggiorna il gioco» (`site/aggiorna/`)

Aggiorna Pokémon Offese 2 nel browser: l'utente sceglie la ROM che ha già, la pagina la riconosce
dall'impronta SHA-1, applica la patch BPS giusta e restituisce la versione nuova. La ROM non viene
mai pubblicata: qui ci sono solo le patch (`patches/*.bps`) e `manifest.json`.

Patch e manifest li genera e li pubblica il repo del gioco con `make publish`
(`dev_scripts/publish_release.py`), da lanciare dopo `make release`.
