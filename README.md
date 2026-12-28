# Pokémon Offese 2 — sito per i giocatori

Sito statico (GitHub Pages, ramo `gh-pages` = cartella `site/`) con tutto quello che serve a chi gioca:

| Pagina | Cosa fa |
|---|---|
| `site/index.html` | Home: si sceglie iPhone (Delta) o Android (GoGBA) e si vedono solo i passi giusti: aggiornare, mandare il salvataggio se si è bloccati, rimettere un salvataggio sistemato |
| `site/aggiorna/` | Aggiorna il gioco nel browser: riconosce la ROM dall'impronta SHA-1, applica la patch BPS e restituisce la versione nuova. La ROM non viene mai pubblicata: solo `patches/*.bps` e `manifest.json` |
| `site/lemuroid/` | Wizard per Android: estrae il salvataggio da Lemuroid via adb nel browser (WebUSB) e lo prepara come backup GoGBA |
| `site/converti/` | Converte un salvataggio tra `.sav` e lo zip di backup di GoGBA |

Differenze tra le piattaforme:

- **Delta (iPhone)** usa file `.sav` (tieni premuto sul gioco → Export / Import Save File) e riconosce i giochi dal
  contenuto della ROM: una versione nuova compare come gioco a parte e il salvataggio va spostato a mano.
- **GoGBA (Android)** esporta/importa uno zip (`manifest.json` + `saves/<nome ROM>.sav`): il salvataggio segue il nome
  del file della ROM, quindi l'aggiornamento viene restituito con lo stesso nome.

## Sviluppo

- `src/main.js` è il sorgente del wizard Lemuroid; dopo una modifica: `npm install && npm run build`
  (genera `site/app.js` e aggiorna il parametro di versione in `site/lemuroid/index.html`).
- Le altre pagine sono HTML con script inline e moduli in `site/shared/`; lo stile comune è `site/style.css`.
- Prova in locale: `python3 -m http.server 8080 -d site` e apri http://localhost:8080 (WebUSB funziona solo su
  `https://` o `localhost`; se sul PC gira il server adb, fermalo con `adb kill-server`).
- Pubblicazione: commit, `git push origin main`, poi `git subtree push --prefix site origin gh-pages`.

Patch e manifest dell'aggiornamento li genera e li pubblica il repo del gioco con `make publish`
(`dev_scripts/publish_release.py`), da lanciare dopo `make release`.
