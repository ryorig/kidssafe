// 電波の弱い山あいでも開けるように、一度見た画面と地図を端末に残します。
// プログラムを変えたときは VERSION の数字を上げてください（data/ のCSVだけなら不要です）。
const VERSION = "v4";
const SHELL = `shell-${VERSION}`, TILES = "tiles";
const FILES = ["./", "./index.html", "./config.js", "./src/app.js", "./src/map.js", "./src/sign.js", "./src/icons.js", "./src/when.js", "./src/csv.js", "./src/steps.js", "./src/style.css", "./vendor/fonts/fonts.css", "./vendor/qrcode.mjs", "./vendor/maplibre/maplibre-gl.css", "./vendor/maplibre/maplibre-gl.mjs", "./vendor/maplibre/maplibre-gl-worker.mjs", "./vendor/maplibre/maplibre-gl-shared.mjs", "./data/layers.csv", "./data/hazards.csv", "./data/helps.csv", "./assets/icon.svg", "./manifest.webmanifest"];
const MAX_TILES = 600;

self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

const trim = async (c) => { const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - MAX_TILES))) await c.delete(k); };
const newestFirst = async (req) => {
  const c = await caches.open(SHELL);
  try { const r = await fetch(req.url, { cache: "no-cache" }); if (r.ok) c.put(req, r.clone()); return r; } // 毎回、新しい版があるか確かめる
  catch { return (await c.match(req, { ignoreSearch: true })) || Response.error(); }
};
const savedFirst = async (req, name) => {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) { c.put(req, r.clone()); if (name === TILES) trim(c); }
  return r;
};
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname === "cyberjapandata.gsi.go.jp") e.respondWith(savedFirst(e.request, TILES));
  else if (u.origin === location.origin) e.respondWith(/\/(vendor|assets)\//.test(u.pathname) ? savedFirst(e.request, SHELL) : newestFirst(e.request));
});
