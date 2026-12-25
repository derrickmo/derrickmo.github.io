#!/usr/bin/env node
// capture-thumbs.mjs - photograph every demo and game for the app's catalog (public/thumbs/<slug>.webp).
//
//   npm run build && node scripts/capture-thumbs.mjs          all of them, about a minute
//   node scripts/capture-thumbs.mjs kmeans vae                only these
//
// The app does not run the React demos. It shows a still picture and a link to the page here. The
// pictures ARE the demos rendering, so they need a browser, and CI has none: that is why they are
// committed. Run this again after a demo changes its look, then `npm run build` so the bundle
// (scripts/build-app-bundle.mjs) lists any new file.
//
// Each page is photographed after its own first experiment, so the figure shows something. It uses
// a screenshot, not the canvas, because the board games and some demos have no canvas.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { join, dirname, extname, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), DIST = join(ROOT, "dist"), OUT = join(ROOT, "public/thumbs");
const WIDTH = 360, HEIGHT = 270, WORKERS = 8;
if (!existsSync(DIST)) { console.error("!! dist/ is missing - run `npm run build` first"); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const load = (file, key) => { const w = {}; new Function("window", readFileSync(join(ROOT, file), "utf8"))(w); return w[key]; };
const only = process.argv.slice(2);
const jobs = [...load("play-demos.js", "PLAY_DEMOS").demos.map((d) => [d.slug, `/visualize/${d.slug}/`]), ...load("play-games.js", "PLAY_GAMES").games.map((g) => [g.slug, `/play/${g.slug}/`])]
  .filter(([slug]) => !only.length || only.includes(slug));

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  let file = normalize(join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403); return res.end(); }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
if (!CHROME) { console.error("!! no Chrome or Edge found - set CHROME_PATH"); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "dm-thumbs-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--mute-audio",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "about:blank"], { stdio: "ignore" });
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) { await sleep(150); try { const [port, path] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").trim().split("\n"); if (port && path) wsUrl = `ws://127.0.0.1:${port}${path}`; } catch { /* not written yet */ } }
if (!wsUrl) { console.error("!! Chrome did not open a debugging port"); chrome.kill(); process.exit(1); }
const ws = new WebSocket(wsUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let seq = 0; const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); };
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

const READY = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 60 && !document.querySelector("[data-dm-figure]"); i++) await wait(150);
  await document.fonts.ready; await wait(500);
  const t = window.__dmGuide && window.__dmGuide.tries[0];
  if (t) { await window.__dmApplySetup({ set: t.set, steps: t.do }); await wait(Math.min(5000, t.after || 1500)); }
  // The figure without its empty margins: the largest canvas, or the whole figure if there is none.
  const fig = document.querySelector("[data-dm-figure]"), area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
  const cv = [...fig.querySelectorAll("canvas")].sort((a, b) => area(b) - area(a))[0], r = (cv && area(cv) > 0.25 * area(fig) ? cv : fig).getBoundingClientRect();
  const w = r.width, h = Math.min(r.height, w * ${HEIGHT / WIDTH});
  return { x: r.left + scrollX, y: r.top + scrollY + (r.height - h) * 0.2, width: w, height: h };
})()`;

let next = 0, saved = 0, bytes = 0; const failed = [], t0 = Date.now();
async function worker() {
  const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true });
  const { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, s);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, s);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false }, s);
  while (next < jobs.length) {
    const [slug, path] = jobs[next++];
    try {
      await send("Page.navigate", { url: ORIGIN + path }, s); await sleep(400);
      const r = await Promise.race([send("Runtime.evaluate", { expression: READY, returnByValue: true, awaitPromise: true }, s), sleep(45000).then(() => { throw new Error("timeout"); })]);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] || "probe failed");
      const c = r.result.value, shot = await send("Page.captureScreenshot", { format: "webp", quality: 72, captureBeyondViewport: true, clip: { ...c, scale: WIDTH / c.width } }, s);
      const buf = Buffer.from(shot.data, "base64");
      if (buf.length < 900) throw new Error(`only ${buf.length} bytes, probably an empty figure`);
      writeFileSync(join(OUT, slug + ".webp"), buf); saved++; bytes += buf.length;
    } catch (e) { failed.push(`${slug}: ${e.message}`); }
  }
}
await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, worker));
await send("Browser.close").catch(() => {}); ws.close(); server.close();
if (chrome.exitCode === null) await Promise.race([new Promise((r) => chrome.once("exit", r)), sleep(8000)]);
await sleep(300); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome still letting go */ }
for (const f of failed) console.log("  ! " + f);
console.log(`${saved}/${jobs.length} thumbnails · ${(bytes / 1048576).toFixed(2)} MB · avg ${(bytes / Math.max(1, saved) / 1024).toFixed(1)} KB · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(failed.length ? 1 : 0);
