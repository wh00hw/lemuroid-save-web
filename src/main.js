import { Adb, AdbDaemonTransport, LinuxFileType } from "@yume-chan/adb";
import AdbWebCredentialStore from "@yume-chan/adb-credential-web";
import { AdbDaemonWebUsbDevice, AdbDaemonWebUsbDeviceManager } from "@yume-chan/adb-daemon-webusb";
import { ReadableStream } from "@yume-chan/stream-extra";
import { makeGogbaBackup } from "./gogba.js";

// Pacchetti in cui cercare i salvataggi (versione Play/GitHub e build di debug).
const PACKAGES = ["com.swordfish.lemuroid", "com.swordfish.lemuroid.debug"];
const TMP_FILE = "/data/local/tmp/lemuroid-save-upload.bin";

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const connectBtn = $("connect");
const disconnectBtn = $("disconnect");
const resultsEl = $("results");
const savesEl = $("saves");
const statesEl = $("states");
const statesBox = $("states-box");
const filePicker = $("file-picker");

let adb = null;
let pkg = null;
let busy = false;
let step = 0;
let statusTimer = 0;

const NEXT_LABELS = ["Iniziamo", "Fatto, avanti", "Fatto, avanti"];

function goTo(n) {
  const back = n < step;
  step = n;
  for (const el of document.querySelectorAll(".step")) {
    const active = Number(el.dataset.step) === n;
    el.hidden = !active;
    el.classList.toggle("back", active && back);
  }
  $("stepper").hidden = n === 0;
  [...$("stepper").children].forEach((li, i) => {
    li.classList.toggle("done", i < n - 1);
    li.classList.toggle("current", i === n - 1);
  });
  $("back").hidden = n === 0 || n === 4;
  $("next").hidden = n >= 3;
  if (n < 3) $("next").textContent = NEXT_LABELS[n];
  connectBtn.hidden = n !== 3;
  $("nav").hidden = n === 4;
  if (n !== 4) setStatus("");
  window.scrollTo({ top: 0 });
}

function setStatus(text, kind = "info") {
  statusEl.textContent = text;
  statusEl.dataset.kind = kind;
  statusEl.hidden = !text;
  clearTimeout(statusTimer);
  if (text && kind === "ok") statusTimer = setTimeout(() => setStatus(""), 7000);
}

function baseDir(p = pkg) {
  return `/sdcard/Android/data/${p}/files`;
}

function shQuote(s) {
  return `'${s.replaceAll("'", `'\\''`)}'`;
}

function formatSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(seconds) {
  if (!seconds) return "";
  return new Date(seconds * 1000).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function describeError(e) {
  const msg = e?.message ?? String(e);
  if (e instanceof AdbDaemonWebUsbDevice.DeviceBusyError || /busy|claim|in use/i.test(msg)) {
    return "Il telefono è occupato da un altro programma. Chiudi Android Studio o altri strumenti adb (da terminale: adb kill-server), stacca e riattacca il cavo e riprova.";
  }
  if (/disconnected|transferIn|transferOut|device was/i.test(msg)) {
    return "Collegamento perso. Controlla il cavo e premi di nuovo «Collega il telefono».";
  }
  return `Errore: ${msg}`;
}

async function withSync(fn) {
  const sync = await adb.sync();
  try {
    return await fn(sync);
  } finally {
    await sync.dispose();
  }
}

async function listDir(sync, path) {
  const out = [];
  try {
    for await (const entry of sync.opendir(path)) {
      if (entry.name === "." || entry.name === "..") continue;
      out.push({
        name: entry.name,
        isDir: entry.type === LinuxFileType.Directory,
        isFile: entry.type === LinuxFileType.File,
        size: Number(entry.size),
        mtime: Number(entry.mtime),
      });
    }
  } catch {
    // cartella inesistente o non leggibile: la trattiamo come vuota
  }
  return out;
}

async function readFile(path) {
  return withSync(async (sync) => {
    const reader = sync.read(path).getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.length;
    }
    return bytes;
  });
}

async function shell(command) {
  return adb.subprocess.noneProtocol.spawnWaitText(command);
}

function saveToDisk(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function canShareFiles() {
  try {
    const probe = new File([new Uint8Array(1)], "probe.sav", { type: "application/octet-stream" });
    return !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

async function run(label, fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  setStatus(label, "work");
  try {
    const done = await fn();
    setStatus(done ?? "", "ok");
  } catch (e) {
    console.error(e);
    setStatus(describeError(e), "error");
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
}

function button(text, cls, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  if (cls) b.className = cls;
  b.addEventListener("click", onClick);
  return b;
}

function fileRow(file, dir, { restorable }) {
  const path = `${dir}/${file.name}`;
  const row = document.createElement("li");
  row.className = "file";

  const info = document.createElement("div");
  info.className = "file-info";
  const name = document.createElement("div");
  name.className = "file-name";
  name.textContent = file.name;
  const meta = document.createElement("div");
  meta.className = "file-meta";
  meta.textContent = [formatSize(file.size), formatDate(file.mtime)].filter(Boolean).join(" · ");
  info.append(name, meta);

  const actions = document.createElement("div");
  actions.className = "file-actions";

  const isSrm = /\.srm$/i.test(file.name);
  const savName = isSrm ? file.name.replace(/\.srm$/i, ".sav") : file.name;

  actions.append(
    button(isSrm ? "Scarica (.srm)" : "Scarica", "primary", () =>
      run(`Scarico ${file.name}…`, async () => {
        saveToDisk(await readFile(path), file.name);
        return `Scaricato: ${file.name}`;
      }),
    ),
  );

  if (isSrm) {
    actions.append(
      button("Scarica come .sav", "", () =>
        run(`Scarico ${file.name}…`, async () => {
          saveToDisk(await readFile(path), savName);
          return `Scaricato: ${savName}`;
        }),
      ),
    );
  }

  if (isSrm) {
    actions.append(
      button("Per GoGBA (.zip)", "", () =>
        run(`Preparo ${file.name} per GoGBA…`, async () => {
          const backup = makeGogbaBackup(savName, await readFile(path));
          saveToDisk(backup.bytes, backup.filename);
          return `Scaricato: ${backup.filename}. In GoGBA importalo dal menu di backup.`;
        }),
      ),
    );
  }

  if (canShareFiles()) {
    actions.append(
      button("Invia…", "", () =>
        run(`Preparo ${file.name}…`, async () => {
          const bytes = await readFile(path);
          const f = new File([bytes], file.name, { type: "application/octet-stream" });
          try {
            await navigator.share({ files: [f], title: file.name });
          } catch (e) {
            if (e?.name === "AbortError") return "";
            // la condivisione può fallire se è passato troppo tempo dal tocco: ripieghiamo sul download
            saveToDisk(bytes, file.name);
            return `Condivisione non riuscita, file scaricato: ${file.name}`;
          }
          return "";
        }),
      ),
    );
  }

  if (restorable) {
    actions.append(button("Sostituisci…", "danger", () => pickReplacement(file, path)));
  }

  row.append(info, actions);
  return row;
}

function pickReplacement(file, path) {
  if (busy) return;
  filePicker.value = "";
  filePicker.onchange = () => {
    const chosen = filePicker.files?.[0];
    if (!chosen) return;
    const ok = confirm(
      `Stai per sostituire il salvataggio sul telefono:\n\n${file.name}\n\ncon il file:\n\n${chosen.name} (${formatSize(chosen.size)})\n\n` +
        `Prima viene scaricata una copia di sicurezza del salvataggio attuale e Lemuroid viene chiuso. Continuare?`,
    );
    if (!ok) return;
    run(`Sostituisco ${file.name}…`, () => replaceSave(file, path, chosen));
  };
  filePicker.click();
}

async function replaceSave(file, path, chosen) {
  const newBytes = new Uint8Array(await chosen.arrayBuffer());
  if (newBytes.length === 0) throw new Error("il file scelto è vuoto");

  // 1. copia di sicurezza del salvataggio attuale
  const oldBytes = await readFile(path);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  saveToDisk(oldBytes, file.name.replace(/(\.[^.]+)?$/, `.backup-${stamp}$1`));

  // 2. chiudi Lemuroid, altrimenti riscriverebbe il vecchio salvataggio dalla memoria
  await shell(`am force-stop ${pkg}`);

  // 3. carica in una cartella temporanea e copia sopra il file esistente
  //    (così il file mantiene proprietario e permessi che Lemuroid si aspetta)
  await withSync((sync) =>
    sync.write({
      filename: TMP_FILE,
      file: new ReadableStream({
        start(controller) {
          controller.enqueue(newBytes);
          controller.close();
        },
      }),
    }),
  );
  const out = await shell(
    `cat ${shQuote(TMP_FILE)} > ${shQuote(path)} && echo COPY_OK; rm -f ${shQuote(TMP_FILE)}`,
  );
  if (!out.includes("COPY_OK")) {
    throw new Error(`il telefono ha rifiutato la scrittura (${out.trim() || "nessun dettaglio"})`);
  }

  // 4. verifica rileggendo il file
  const check = await readFile(path);
  const same = check.length === newBytes.length && check.every((b, i) => b === newBytes[i]);
  if (!same) throw new Error("il file sul telefono non corrisponde a quello caricato");

  await refresh();
  return `Salvataggio sostituito e verificato: ${file.name}. Ora puoi riaprire Lemuroid.`;
}

function renderList(el, files, dir, opts) {
  el.replaceChildren();
  files
    .sort((a, b) => b.mtime - a.mtime)
    .forEach((f) => el.append(fileRow(f, dir, opts)));
}

async function refresh() {
  const { saves, states } = await withSync(async (sync) => {
    // trova il pacchetto installato che contiene salvataggi
    let found = null;
    let savesList = [];
    for (const p of PACKAGES) {
      const list = (await listDir(sync, `${baseDir(p)}/saves`)).filter((f) => f.isFile);
      if (list.length > 0 || (found === null && (await listDir(sync, baseDir(p))).length > 0)) {
        if (found === null || list.length > 0) {
          found = p;
          savesList = list;
        }
        if (list.length > 0) break;
      }
    }
    pkg = found;
    const statesList = [];
    if (pkg) {
      for (const core of (await listDir(sync, `${baseDir()}/states`)).filter((d) => d.isDir)) {
        for (const f of (await listDir(sync, `${baseDir()}/states/${core.name}`)).filter((x) => x.isFile)) {
          statesList.push({ ...f, core: core.name });
        }
      }
    }
    return { saves: savesList, states: statesList };
  });

  resultsEl.hidden = false;
  $("no-lemuroid").hidden = pkg !== null;
  $("no-saves").hidden = pkg === null || saves.length > 0;
  $("saves-box").hidden = saves.length === 0;

  renderList(savesEl, saves, `${baseDir()}/saves`, { restorable: true });

  statesBox.hidden = states.length === 0;
  statesEl.replaceChildren();
  const byCore = Map.groupBy(states, (s) => s.core);
  for (const [core, files] of byCore) {
    const title = document.createElement("li");
    title.className = "core-title";
    title.textContent = `Core: ${core}`;
    statesEl.append(title);
    files
      .sort((a, b) => b.mtime - a.mtime)
      .forEach((f) => statesEl.append(fileRow(f, `${baseDir()}/states/${core}`, { restorable: false })));
  }
}

async function connect() {
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
  const device = await manager.requestDevice();
  if (!device) return ""; // l'utente ha chiuso la finestra di scelta

  setStatus("Apro il collegamento…", "work");
  const connection = await device.connect();

  setStatus(
    "Guarda il telefono: se compare «Consentire debug USB?», tocca «Consenti» (meglio spuntare «Consenti sempre da questo computer»).",
    "work",
  );
  const transport = await AdbDaemonTransport.authenticate({
    serial: device.serial,
    connection,
    credentialStore: new AdbWebCredentialStore("Salvataggi Lemuroid"),
  });
  adb = new Adb(transport);
  adb.disconnected.then(onDisconnected, onDisconnected);

  $("device-name").textContent = device.name || device.serial;

  setStatus("Cerco i salvataggi…", "work");
  await refresh();
  goTo(4);
  return "";
}

function onDisconnected() {
  if (!adb) return;
  adb = null;
  pkg = null;
  goTo(3);
  setStatus("Telefono scollegato. Per ricominciare premi «Collega il telefono».", "info");
}

function init() {
  $("next").addEventListener("click", () => goTo(step + 1));
  $("back").addEventListener("click", () => goTo(step - 1));
  for (const tab of $("brand-tabs").children) {
    tab.addEventListener("click", () => {
      for (const t of $("brand-tabs").children) t.setAttribute("aria-selected", String(t === tab));
      for (const panel of document.querySelectorAll("[data-brand-panel]")) {
        panel.hidden = panel.dataset.brandPanel !== tab.dataset.brand;
      }
    });
  }
  $("copy-link").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(location.href);
      e.target.textContent = "Link copiato ✓";
    } catch {
      prompt("Copia questo link e aprilo in Chrome:", location.href);
    }
  });
  goTo(0);

  if (!AdbDaemonWebUsbDeviceManager.BROWSER) {
    $("unsupported").hidden = false;
    $("next").disabled = true;
    $("next").textContent = "Serve Chrome per continuare";
    connectBtn.disabled = true;
    return;
  }
  connectBtn.addEventListener("click", () => run("Scegli il telefono nella finestra del browser…", connect));
  disconnectBtn.addEventListener("click", async () => {
    const current = adb;
    onDisconnected();
    try {
      await current?.close();
    } catch {
      // già chiuso
    }
  });
  $("refresh").addEventListener("click", () =>
    run("Aggiorno l'elenco…", async () => {
      await refresh();
      return "";
    }),
  );
}

init();
