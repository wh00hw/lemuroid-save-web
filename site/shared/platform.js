// Ricorda se l'utente gioca su iPhone (Delta), Android (GoGBA) o PC (mGBA).
// Il PC non viene mai indovinato: chi usa Android apre il sito dal computer per la guida Lemuroid.
const KEY = "offese-platform";

export function getPlatform() {
  const fromUrl = new URLSearchParams(location.search).get("p");
  if (["ios", "android", "pc"].includes(fromUrl)) return fromUrl;
  try {
    const stored = localStorage.getItem(KEY);
    if (["ios", "android", "pc"].includes(stored)) return stored;
  } catch {}
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return null;
}

export function setPlatform(p) {
  try {
    localStorage.setItem(KEY, p);
  } catch {}
}

/** Collega i due pulsanti iPhone/Android e mostra solo gli elementi [data-for] giusti. */
export function initPlatformSwitch(onChange) {
  const buttons = [...document.querySelectorAll("[data-platform]")];
  const apply = (p) => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.platform === p));
    for (const el of document.querySelectorAll("[data-for]")) el.hidden = el.dataset.for !== (p ?? "none");
    onChange?.(p);
  };
  for (const b of buttons) {
    b.addEventListener("click", () => {
      setPlatform(b.dataset.platform);
      apply(b.dataset.platform);
    });
  }
  apply(getPlatform());
}

export function saveFile(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
