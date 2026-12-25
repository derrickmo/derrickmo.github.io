#!/usr/bin/env node
// sweep.mjs - load the built site in a real browser and ask whether it works.
//
//   npm run sweep                     every sitemap route: did it mount, did anything throw?
//   npm run sweep -- --drive          also move every control on /visualize/, /play/ and the
//                                     stateful hubs, then check the page survived
//   npm run sweep -- --watch 15       run every demo that has a RUN or TRAIN button for 15 seconds at
//                                     top speed and print its readouts. A person reads the result:
//                                     a demo that never learns throws nothing and looks fine
//   npm run sweep -- --guides         run every experiment of every demo and game and test what its
//                                     answer claims. Do this after changing a demo or a label
//   npm run sweep -- --width 390      the same pass at a phone width, plus sideways scroll
//   npm run sweep -- --only play/     routes whose path contains a string (no leading slash: Git Bash
//                                     rewrites an argument like /play/ into a Windows path)
//   npm run sweep -- --shard 1/4     one part of the routes, so parts can run side by side
//   npm run sweep -- --json out.json  write every flagged row
//   npm run sweep -- --plant          CONTROL: break two pages on purpose; both must be flagged
//
// On every page it also measures the canvases: a figure drawn at the wrong proportions, and a
// label cut off by the edge of its own canvas. Both had shipped: 144 squashed figures on phones
// and 15 cut-off labels. Mark a canvas that is stretched on purpose with data-dm-stretch.
//
// WHY THIS EXISTS. `npm run build` and all of `npm run audit` execute zero components, so a
// page that renders a blank screen passes every one of them. That has happened: three blank
// pages and three demos that threw on the first slider move, all with a green suite. The sweep
// that caught them was a hand-driven HTML file; this is the same check as one command.
//
// It needs Chrome (or Edge) installed and a current dist/. It is NOT part of `npm run audit`
// or CI: it takes a minute and wants a browser. Keep parallel runs to about 20 windows in total:
// at 35, a dozen good pages came up blank and passed when loaded alone. A script that fails to
// download is now reported by name. No npm dependency: Node's own WebSocket speaks
// the DevTools protocol.

import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, statSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname, extname, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const DRIVE = flag("drive");
const GUIDES = flag("guides");
const PLANT = flag("plant");
const WATCH = Number(opt("watch", 0));
const WIDTH = Number(opt("width", 1280));
const ONLY = opt("only", "");
const JSON_OUT = opt("json", "");
const WORKERS = Number(opt("workers", DRIVE ? 3 : 6));
const MIN_CHARS = 400;

if (typeof WebSocket === "undefined") { console.error("!! needs Node 22 or newer (built-in WebSocket)"); process.exit(1); }
if (!existsSync(join(DIST, "sitemap.xml"))) {
  console.error("!! dist/ is missing or incomplete - run `npm run build` first");
  process.exit(1);
}

// ── routes ────────────────────────────────────────────────────────────────────────────────
const sitemap = readFileSync(join(DIST, "sitemap.xml"), "utf8");
let routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
if (ONLY) routes = routes.filter((r) => r.includes(ONLY));
const [SHARD, SHARDS] = opt("shard", "1/1").split("/").map(Number);
routes = routes.filter((_, i) => i % SHARDS === SHARD - 1);
if (WATCH || GUIDES) routes = routes.filter((r) => /^\/(visualize|play)\/[^/]+\/$/.test(r));
if (!routes.length) { console.error(`!! no route matches "${ONLY}"`); process.exit(1); }
const planted = PLANT ? routes[Math.floor(routes.length / 2)] : null;
// The second fault: squash one demo's figure and draw a label off its edge. Repeated after every
// frame, as a real one would be: planted once, an animated demo simply drew over it.
const plantedCanvas = PLANT ? routes.find((r) => /^\/visualize\/[^/]+\/$/.test(r) && r !== planted) : null;

// Pages whose whole point is their controls. Everything else is only loaded.
const STATEFUL = ["/interview/", "/pitfalls/", "/paths/", "/concept-map/", "/playground/", "/concepts/"];
const drivable = (r) => /^\/(visualize|play)\/[^/]+\/$/.test(r) || STATEFUL.includes(r);

// ── static server ─────────────────────────────────────────────────────────────────────────
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain", ".xml": "application/xml",
};
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(DIST, path));
  if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403); return res.end(); }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404); return res.end("not found"); }
  let body = readFileSync(file);
  if (path === planted) {
    body = Buffer.from(String(body).replace(/<div id="root">/, '<script>addEventListener("load",()=>{document.body.innerHTML="";throw new Error("planted")})</script><div id="root">'));
  }
  if (path === plantedCanvas) {
    body = Buffer.from(String(body).replace("</body>", '<script>addEventListener("load",()=>{const plant=()=>{const m=document.querySelector("main");if(!m)return;const c=m.querySelector("canvas")||m.appendChild(document.createElement("canvas"));c.style.width="300px";c.style.height="40px";const x=c.getContext("2d");x.setTransform(1,0,0,1,0,0);x.font="20px monospace";x.fillText("planted label",c.width-20,20)};const go=()=>{setTimeout(plant,0);requestAnimationFrame(go)};setTimeout(go,150)})</script></body>'));
  }
  res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
  res.end(body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

// ── browser ───────────────────────────────────────────────────────────────────────────────
const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!CHROME) { console.error("!! no Chrome or Edge found - set CHROME_PATH"); process.exit(1); }

const profile = mkdtempSync(join(tmpdir(), "dm-sweep-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--mute-audio",
  // rAF and timers must keep running in every tab, or animated pages look dead.
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
  "--disable-backgrounding-occluded-windows", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
  await sleep(150);
  try {
    const [port, path] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").trim().split("\n");
    if (port && path) wsUrl = `ws://127.0.0.1:${port}${path}`;
  } catch { /* not written yet */ }
}
if (!wsUrl) { console.error("!! Chrome did not open a debugging port"); chrome.kill(); process.exit(1); }

const ws = new WebSocket(wsUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let seq = 0;
const waiting = new Map();
const listeners = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) {
    const { ok, no } = waiting.get(m.id); waiting.delete(m.id);
    return m.error ? no(new Error(m.error.message)) : ok(m.result);
  }
  if (m.sessionId && listeners.has(m.sessionId)) listeners.get(m.sessionId)(m);
};
const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
  const id = ++seq;
  waiting.set(id, { ok, no });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

// ── what runs inside the page ─────────────────────────────────────────────────────────────
const PROBE = `(() => {
  const d = document, txt = (d.body.innerText || "").trim();
  const sc = d.scrollingElement, was = sc.scrollLeft;
  d.documentElement.style.scrollBehavior = "auto";
  sc.scrollLeft = 200; const slid = sc.scrollLeft; sc.scrollLeft = was;
  // A readout that ENDS in NaN, not prose about NaN: several lessons teach it.
  const bad = [...d.querySelectorAll("main *")].filter((e) => { if (e.children.length || e.closest("pre,code")) return false; const t = e.textContent.trim(); return /\\[object Object\\]/.test(t) || (t.length < 40 && /(^|[^A-Za-z])(NaN|undefined|Infinity)%?$/.test(t)); }).slice(0, 3).map((e) => e.textContent.trim().slice(0, 40));
  // A control poking out of the bordered panel it sits in: visible at a glance, invisible to a build.
  const out = [...d.querySelectorAll("main button, main input, main select")].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width) return false; for (let a = e.parentElement; a && a.tagName !== "MAIN"; a = a.parentElement) { const c = getComputedStyle(a); if (/auto|scroll|hidden/.test(c.overflowX)) return false; if (parseFloat(c.borderRightWidth) > 0) return r.right > a.getBoundingClientRect().right + 1; } return false; }).slice(0, 3).map((e) => (e.textContent || e.getAttribute("aria-label") || e.type).trim().slice(0, 20));
  // Sentences run together ("they agree.Red strokes"), as 64 demos showed them until 2026-12-25.
  bad.push(...[...d.querySelectorAll("[data-dm-read] p, [data-dm-read] li, [data-dm-try] div")].flatMap((e) => (e.children.length ? [] : e.textContent.match(/.{0,12}[a-z)][.!?][A-Z][a-z].{0,8}/g) || [])).slice(0, 2).map((t) => "glued: " + t));
  const imgs = [...d.images].filter((i) => i.complete && !i.naturalWidth && i.getAttribute("src")).map((i) => i.getAttribute("src")).slice(0, 3);
  return { iw: innerWidth, len: txt.length, h1: d.querySelectorAll("h1").length, main: !!d.querySelector("main"), slid, bad, imgs, out };
})()`;

// Remembers the text on each canvas since it was last cleared. Runs before the page's own code.
const TEXT_HOOK = `(() => {
  const T = window.__dmText = new Map(), P = CanvasRenderingContext2D.prototype;
  for (const k of ["clearRect", "fillRect"]) { const o = P[k]; P[k] = function (x, y, w, h) {
    const t = this.getTransform();
    if (Math.abs(w * t.a) >= this.canvas.width * 0.95 && Math.abs(h * t.d) >= this.canvas.height * 0.95) T.set(this.canvas, []);
    return o.call(this, x, y, w, h); }; }
  const o = P.fillText;
  P.fillText = function (s, x, y, ...rest) {
    const t = this.getTransform();
    if (Math.abs(t.b) < 1e-6) {
      const list = T.get(this.canvas) || []; if (!T.has(this.canvas)) T.set(this.canvas, list);
      if (list.length < 600) { const m = this.measureText(s); list.push([String(s), (x - m.actualBoundingBoxLeft) * t.a + t.e, (x + m.actualBoundingBoxRight) * t.a + t.e, this.canvas.width]); }
    }
    return o.call(this, s, x, y, ...rest);
  };
})()`;

const CANVASES = `(() => {
  const out = [];
  for (const c of document.querySelectorAll("main canvas")) {
    const r = c.getBoundingClientRect(); if (r.width < 20 || !c.height) continue;
    const off = (r.width / r.height) / (c.width / c.height);
    if ((off > 1.04 || off < 0.96) && !c.hasAttribute("data-dm-stretch")) out.push("figure drawn at " + (off > 1 ? off : 1 / off).toFixed(2) + "x the wrong proportions");
    const cut = (window.__dmText.get(c) || []).filter((t) => t[0].trim() && t[3] === c.width && ((t[2] > c.width + 3 && t[1] < c.width) || (t[1] < -3 && t[2] > 0)));
    if (cut.length) out.push("label cut off at the canvas edge: " + cut[0][0].slice(0, 40));
  }
  return [...new Set(out)].slice(0, 3);
})()`;

const FRAMES = `new Promise((r) => { let n = 0; const f = () => { if (++n >= 3) r(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => r(n), 1500); })`;

const DRIVER = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = document.querySelector("main") || document.body;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
  let n = 0;
  const blank = () => (document.body.innerText || "").trim().length < ${MIN_CHARS};
  const step = async (label) => { n++; await wait(25); if (blank()) throw new Error("blank after " + label); };
  try {
    const sliders = async (when) => {
      for (const i of [...root.querySelectorAll("input[type=range]")]) {
        const label = when + "slider " + (i.getAttribute("aria-label") || i.id || "?");
        const keep = i.value;
        for (const v of [i.min, i.max, keep]) { set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); await step(label + "=" + v); }
      }
    };
    await sliders("");
    for (const s of [...root.querySelectorAll("select")]) for (const o of [...s.options].slice(0, 6)) {
      setSel.call(s, o.value); s.dispatchEvent(new Event("change", { bubbles: true })); await step("select " + o.value);
    }
    // The "?" help buttons only open a line of text; left in, they used up the limit of 40.
    for (const b of [...root.querySelectorAll("button:not([data-dm-help])")].slice(0, 40)) {
      if (!b.isConnected || b.disabled) continue;
      const label = "button " + (b.textContent || b.getAttribute("aria-label") || "?").trim().slice(0, 24);
      b.click(); await step(label); if (b.isConnected && !b.disabled) { b.click(); await step(label + " x2"); }
    }
    // Again with the demo running: a shrinking slider mid-run is its own class of crash.
    const run = [...root.querySelectorAll("button")].find((b) => !b.disabled && /^\\W*(run|play|start|train|auto)/i.test(b.textContent.trim()));
    if (run) { run.click(); await wait(80); await sliders("running, "); }
    await wait(400);
    return { n, blank: blank() };
  } catch (e) { return { n, blank: true, why: String(e.message || e) }; }
})()`;

const WATCHER = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), main = document.querySelector("main");
  const read = () => [...main.querySelectorAll("[data-dm-stat]")].map((e) => e.getAttribute("data-dm-stat")).join("; ");
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set, start = read();
  for (const i of main.querySelectorAll("input[type=range]")) {
    const name = i.getAttribute("aria-label") || (i.labels && i.labels[0] && i.labels[0].textContent) || "";
    if (/speed/i.test(name)) { set.call(i, i.max); i.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  await wait(100);
  const run = [...main.querySelectorAll("button")].find((b) => !b.disabled && /^\\W*(run|play|start|train|auto|evolve|solve|optimize|grow|replay|stream|generate|fill|diffuse|step 100)\\b/i.test(b.textContent.trim()));
  if (run) run.click();
  await wait(3000); const early = read(); await wait(${Math.max(1, WATCH - 3)} * 1000);
  const late = read();
  return start === early && early === late ? null : [start, early, late];
})()`;

// Sets the controls as the page's own RUN button does, waits, then applies the experiment's check.
const GUIDE_RUN = (i) => `(async () => {
  const t = window.__dmGuide.tries[${i}];
  const missing = await window.__dmApplySetup({ set: t.set, steps: t.do });
  await new Promise((r) => setTimeout(r, t.after || 2500));
  const c = window.__dmCheck(t.check, [...document.querySelectorAll("main [data-dm-stat]")].map((e) => e.getAttribute("data-dm-stat")));
  return { ask: t.ask.slice(0, 60), ok: c.ok && !missing.length, why: missing.length ? "not on the page: " + missing.join(", ") : c.why };
})()`;

// ── one worker = one tab ──────────────────────────────────────────────────────────────────
const rows = [];
let alone = false;   // true on the second pass, when one window reloads what was flagged
let next = 0, done = 0, ok = 0, driven = 0, experiments = 0, minChars = Infinity, minRoute = "";
async function worker() {
  // Its own WINDOW, not a tab. A background tab never runs requestAnimationFrame, so an animated
  // demo whose paint loop throws on frame one passed here: /visualize/watershed/ did.
  const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true });
  const { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
  let errs = [], loaded = null;
  const urls = new Map();
  listeners.set(s, (m) => {
    if (m.method === "Runtime.exceptionThrown") {
      const x = m.params.exceptionDetails;
      errs.push("threw: " + String(x.exception?.description || x.text).split("\n")[0].slice(0, 160));
    } else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      errs.push("console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160));
    } else if (m.method === "Network.responseReceived") {
      const r = m.params.response;
      if (r.status >= 400 && r.url.startsWith(ORIGIN)) errs.push(`HTTP ${r.status} ${r.url.slice(ORIGIN.length)}`);
    } else if (m.method === "Network.requestWillBeSent") { urls.set(m.params.requestId, m.params.request.url);
    } else if (m.method === "Network.loadingFailed" && m.params.type === "Script" && !m.params.canceled) {
      errs.push(`script did not download (${m.params.errorText}): ${urls.get(m.params.requestId) || "?"}`);
    } else if (m.method === "Page.loadEventFired" && loaded) { loaded(); }
    else if (m.method === "Page.javascriptDialogOpening") { send("Page.handleJavaScriptDialog", { accept: true }, s).catch(() => {}); }
  });
  await Promise.all([send("Page.enable", {}, s), send("Runtime.enable", {}, s), send("Network.enable", {}, s)]);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: TEXT_HOOK }, s);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, s);
  await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: 900, deviceScaleFactor: 1, mobile: WIDTH < 600 }, s);
  const evaluate = async (expression, ms) => {
    const r = await Promise.race([
      send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, s),
      sleep(ms).then(() => { throw new Error(`no answer in ${ms} ms`); }),
    ]);
    if (r.exceptionDetails) throw new Error("probe: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 160));
    return r.result.value;
  };

  while (next < routes.length) {
    const url = routes[next++];
    errs = []; urls.clear();
    const why = [];
    try {
      const load = new Promise((r) => { loaded = r; });
      await send("Page.navigate", { url: ORIGIN + url }, s);
      await Promise.race([load, sleep(20000).then(() => { throw new Error("load timeout"); })]);
      // Poll for a mounted page rather than guessing one delay for 871 routes.
      let p = null;
      for (let t = 0; t < 12; t++) { await sleep(200); p = await evaluate(PROBE, 15000); if (p.len >= MIN_CHARS && p.main) break; }
      // The first paint uses the desktop layout and phones switch a frame later: measure the settled page.
      await sleep(250); p = await evaluate(PROBE, 15000);
      // Proves the sweep itself can see animation errors on this page. Not optional.
      // Now and then every browser on the machine stops drawing for a minute or more. That says
      // nothing about the page, so the second pass waits it out instead of reporting it.
      let frames = await evaluate(FRAMES, 5000);
      for (let t = 0; alone && frames < 3 && t < 6; t++) { await send("Page.bringToFront", {}, s); await sleep(4000); frames = await evaluate(FRAMES, 5000); }
      if (frames < 3) why.push("SWEEP BLIND: requestAnimationFrame is not running here (the page was not judged)");
      if (p.len < MIN_CHARS) why.push(`BLANK len=${p.len}`);
      else if (p.len < minChars) { minChars = p.len; minRoute = url; }
      if (p.h1 !== 1) why.push(`h1=${p.h1}`);
      if (!p.main) why.push("no <main>");
      if (p.bad.length) why.push("bad text: " + p.bad.join(" ~ "));
      if (p.imgs.length) why.push("broken img: " + p.imgs.join(" "));
      if (p.out.length) why.push("outside its panel: " + p.out.join(" ~ "));
      if (WIDTH < 760 && p.slid > 1) why.push(`scrolls sideways by ${p.slid}px or more`);
      // Something too wide makes a phone zoom the whole page out, which no scroll test can see.
      if (WIDTH < 600 && p.iw > WIDTH + 1) why.push(`a phone zooms out: the page is ${p.iw}px wide`);
      why.push(...await evaluate(CANVASES, 15000));
      if (GUIDES) {
        const n = await evaluate("window.__dmGuide ? window.__dmGuide.tries.length : 0", 5000);
        if (!n) why.push("no guide on this page");
        for (let i = 0; i < n; i++) {
          // A fresh page each time, so one experiment cannot lean on what the last one left behind.
          if (i) { const again = new Promise((r) => { loaded = r; }); await send("Page.reload", {}, s); await Promise.race([again, sleep(20000)]); await sleep(900); }
          let r = await evaluate(GUIDE_RUN(i), 60000);
          experiments++;
          if (!r.ok) why.push(`experiment ${i + 1} (${r.ask}): ${r.why}`);
        }
      }
      if (WATCH) {
        const seen = await evaluate(WATCHER, (WATCH + 15) * 1000);
        if (seen) console.log(`${url}\n    start  ${seen[0]}\n    3s     ${seen[1]}\n    ${(WATCH + "s").padEnd(7)}${seen[2]}`);
      }
      if (DRIVE && drivable(url)) {
        const r = await evaluate(DRIVER, 60000);
        driven += r.n;
        if (r.why) why.push(r.why); else if (r.blank) why.push("BLANK after driving");
        else {
          const q = await evaluate(PROBE, 15000);
          if (q.bad.length && !p.bad.length) why.push("bad text after driving: " + q.bad.join(" ~ "));
        }
      }
    } catch (e) { why.push(String(e.message || e)); }
    if (errs.length) why.push(...[...new Set(errs)].slice(0, 4));
    if (why.length) rows.push({ url, why }); else ok++;
    if (++done % 100 === 0) console.log(`  ${done}/${routes.length} · ok ${ok} · flagged ${rows.length}`);
  }
}

const t0 = Date.now();
console.log(`sweep: ${routes.length} routes at ${WIDTH}px${DRIVE ? ", driving controls" : ""}${GUIDES ? ", running every experiment" : ""}${planted ? `, planted fault on ${planted}` : ""}`);
const total = routes.length;
await Promise.all(Array.from({ length: Math.min(WORKERS, routes.length) }, worker));

// A busy machine starves a page (a script that will not download, frames that stop), which looks
// just like a broken one. So every flagged route is loaded again alone. What fails twice is
// reported as broken; what passes is still listed, because a real fault can be intermittent.
const first = rows.splice(0);
if (first.length) {
  routes = first.map((r) => r.url); next = 0; done = 0; alone = true;
  await worker();
}
const recovered = first.filter((r) => !rows.some((x) => x.url === r.url));

await send("Browser.close").catch(() => {});
ws.close(); server.close();
// Windows will not delete the profile while Chrome still holds it, so wait for it to exit.
if (chrome.exitCode === null) await Promise.race([new Promise((r) => chrome.once("exit", r)), sleep(8000)]);
await sleep(300);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome still letting go */ }

rows.sort((a, b) => a.url.localeCompare(b.url));
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(rows, null, 1));
for (const r of rows.slice(0, 60)) console.log(`  ! ${r.url}\n      ${r.why.join("\n      ")}`);
for (const r of recovered.slice(0, 20)) console.log(`  ~ ${r.url} passed when loaded alone; first time: ${r.why.join(" | ").slice(0, 160)}`);
if (rows.length > 60) console.log(`  … ${rows.length - 60} more (use --json)`);
console.log(`\n${ok}/${total} routes ok${DRIVE ? ` · ${driven} control moves` : ""}${GUIDES ? ` · ${experiments} experiments` : ""} · shortest page ${minChars} chars (${minRoute}) · ${((Date.now() - t0) / 1000).toFixed(0)}s`);

if (PLANT) {
  const drawn = rows.find((r) => r.url === plantedCanvas)?.why.join(" ") || "";
  const hit = rows.some((r) => r.url === planted) && (!plantedCanvas || (/proportions/.test(drawn) && /label cut off/.test(drawn)));
  console.log(hit ? "CONTROL OK - the planted faults were flagged." : "CONTROL FAILED - a planted fault was NOT flagged; a clean run proves nothing.");
  process.exit(hit ? 0 : 1);
}
process.exit(rows.length ? 1 : 0);
