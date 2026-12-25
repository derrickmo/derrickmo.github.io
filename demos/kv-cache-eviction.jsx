// demos/kv-cache-eviction.jsx — bounding the KV cache by evicting past tokens.
//
// During long-context generation the KV cache grows linearly with the sequence,
// so to cap memory you must DROP some past tokens' keys/values. Which ones you
// drop decides whether quality survives. This demo lays a sequence of tokens out
// by their attention mass (how much future queries attend to them) and shows,
// for a fixed cache budget, which tokens each policy keeps vs evicts:
//   - Full          : keep everything (the baseline, unbounded memory)
//   - Sliding window: keep only the most recent B tokens
//   - Sink + window : keep a few initial "attention sink" tokens + a window (StreamingLLM)
//   - H2O           : keep the recent window + the heavy-hitter tokens by attention
//
// The KEEP/EVICT logic per policy is exact. The per-token attention masses are a
// stylized but faithful model of two real findings: the first few tokens act as
// attention sinks that carry disproportionate mass (Xiao et al., StreamingLLM),
// and a small set of "heavy hitter" tokens dominate the rest (Zhang et al., H2O).
// "Retained attention" = mass kept / total mass is the quality proxy.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, ControlGroup, Legend, useIsMobile, Toggle, DemoButton, TextField,
} = window;

const W = 720, H = 440, T = 60, SINKS = 3, NAME = 9, CODE = 16, ASK = 56;
const NOTE = { [NAME]: "name", [CODE]: "code" };
// How strongly does the token at time t look at token s? A drawn pattern with the three habits
// that are measured in real models: the first tokens, the most recent ones, and a few important ones.
function buildLooks() { const r = window.repeatableRandom(5), noise = Array.from({ length: T }, () => 0.5 + r()); return Array.from({ length: T }, (_, t) => { const a = Array.from({ length: t + 1 }, (_, s) => (s < SINKS ? 1.5 - 0.35 * s : 0) + 0.9 * Math.exp(-(t - s) / 4) + 0.03 * noise[s] + (s === NAME && t > NAME && (t - NAME) % 4 === 0 ? 2.6 : 0) + (s === CODE && t >= ASK ? 5 : 0)), sum = a.reduce((x, y) => x + y, 0); return a.map((v) => v / sum); }); }
const LOOKS = buildLooks();
const RULES = { full: { label: "Keep all", color: "#94a3b8" }, window: { label: "Only recent", color: "#f87171" }, sink: { label: "First + recent", color: "#fbbf24" }, heavy: { label: "Most used + recent", color: "#34d399" } };
function simulate(rule, room) {
  let kept = [], steps = []; const used = new Float64Array(T);
  for (let t = 0; t < T; t++) {
    kept = [...kept, t]; const seen = kept.reduce((s, k) => s + LOOKS[t][k], 0); for (const k of kept) used[k] += LOOKS[t][k] / seen; steps.push({ kept: new Set(kept), seen }); if (rule === "full" || kept.length < room) continue;
    const first = rule === "window" ? [] : kept.filter((k) => k < SINKS), rest = kept.filter((k) => !first.includes(k)); if (rule === "heavy") { const recent = rest.slice(-Math.ceil(room / 2)), old = rest.filter((k) => !recent.includes(k)); if (old.length) { const out = old.reduce((a, b) => (used[b] < used[a] ? b : a)); kept = kept.filter((k) => k !== out); continue; } } kept = kept.filter((k) => k !== rest[0]);
  } return steps;
}

function KVCacheEvictionDemo() {
  const canvasRef = _useRef(null);
  const [rule, setRule] = _useState("window");
  const [room, setRoom] = _useState(16);
  const [t, setT] = _useState(T - 1);
  const [running, setRunning] = _useState(false);
  const all = _useMemo(() => Object.fromEntries(Object.keys(RULES).map((k) => [k, simulate(k, room)])), [room]), S = all[rule], now = S[t], avg = S.slice(room, t + 1).reduce((s, v) => s + v.seen, 0) / Math.max(1, t + 1 - room);
  _useEffect(() => { if (!running) return; const h = setTimeout(() => { if (t < T - 1) setT(t + 1); else setRunning(false); }, 130); return () => clearTimeout(h); }, [running, t]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const c = 6.2, x0 = 34, y0 = 36; write("EACH ROW: WHAT THE NEW TOKEN LOOKS AT", 0, 11); write("token in the cache", x0 + T * c, 27, undefined, undefined, "right");
    for (let i = 0; i <= t; i++) for (let s = 0; s <= i; s++) { const v = Math.min(1, LOOKS[i][s] * 4.5) ** 0.6, here = S[i].kept.has(s); ctx.fillStyle = here ? `rgba(192,132,252,${0.1 + 0.9 * v})` : `rgba(248,113,113,${0.04 + 0.9 * v})`; ctx.fillRect(x0 + s * c, y0 + i * c, c - 0.8, c - 0.8); }
    for (const [k, n] of Object.entries(NOTE)) { write(n + " is said", x0 + (+k + 1) * c + 5, y0 + (+k + 1) * c, "#60a5fa"); } write("time", 0, y0 + 8); ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.beginPath(); ctx.moveTo(10, y0 + 14); ctx.lineTo(10, y0 + 60); ctx.lineTo(7, y0 + 54); ctx.moveTo(10, y0 + 60); ctx.lineTo(13, y0 + 54); ctx.stroke(); if (t >= ASK) write("question about the code", x0 + CODE * c + 14, y0 + ASK * c + 16, "#60a5fa");
    const a = window.drawAxes(ctx, [464, 36, W - 8, 186], { x: [0, T - 1], y: [0, 1], xTicks: [0, 20, 40, 59], yTicks: [0, 0.5, 1], yFmt: (v) => v * 100 + "%", xLabel: "token" }); write("ATTENTION THAT STILL FINDS ITS TARGET", 430, 11); for (const k of Object.keys(RULES)) { ctx.strokeStyle = RULES[k].color; ctx.globalAlpha = k === rule ? 1 : 0.3; ctx.lineWidth = k === rule ? 2.4 : 1.3; ctx.beginPath(); all[k].slice(0, t + 1).forEach((v, i) => ctx.lineTo(a.sx(i), a.sy(v.seen))); ctx.stroke(); } ctx.globalAlpha = 1;
    write(`THE CACHE NOW: ${now.kept.size} OF ${rule === "full" ? T : room} PLACES`, 430, 228); const list = [...now.kept], cw = 34; list.forEach((k, i) => { const x = 430 + (i % 8) * (cw + 2), y = 238 + ((i / 8) | 0) * 21; ctx.fillStyle = k < SINKS ? "rgba(251,191,36,0.4)" : NOTE[k] ? "rgba(96,165,250,0.6)" : "rgba(192,132,252,0.22)"; ctx.fillRect(x, y, cw, 18); write(NOTE[k] || k, x + cw / 2, y + 12.5, "#e2e8f0", undefined, "center"); });
  });

  const has = (k) => (t < k ? "not yet said" : now.kept.has(k) ? "yes" : "no");
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <DemoButton onClick={() => { if (!running && t >= T - 1) setT(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "PLAY FROM THE START"}</DemoButton>
      <SegmentedControl label="// WHAT TO KEEP" value={rule} onChange={setRule} options={Object.entries(RULES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// PLACES IN THE CACHE" min={8} max={40} step={1} value={room} onChange={setRoom} help="How many of the 60 tokens fit into memory." />
      <Slider label="// TIME" min={0} max={T - 1} step={1} value={t} onChange={(v) => { setRunning(false); setT(v); }} tone="violet" help="Number of tokens written so far." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="MEMORY USED" value={Math.round(100 * now.kept.size / (t + 1)) + "%"} accent="#c084fc" />
        <StatReadout label="ATTENTION KEPT ON AVERAGE" value={Math.round(avg * 100) + "%"} accent={RULES[rule].color} />
        <StatReadout label="THE NAME IS STILL THERE" value={has(NAME)} accent="#60a5fa" />
        <StatReadout label="THE CODE IS STILL THERE" value={has(CODE)} accent="#60a5fa" />
      </div>
      <Legend items={[{ color: "#c084fc", label: "looked at, in the cache" }, { color: "#f87171", label: "looked for, but deleted" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        For every token a model has read, it stores a key and a value, so that later tokens can
        look back at it. This store, the KV cache, grows with every token and soon needs more
        memory than anything else. If it is full, something has to go. <b>But what?</b>
      </DemoP>
      <DemoUL>
        <DemoLI>
          Keeping only the <b>recent</b> tokens sounds natural, but it deletes the very first
          ones. Models look there all the time, even if the words mean nothing.
        </DemoLI>
        <DemoLI>
          Keeping the <b>first few</b> as well costs almost nothing and saves most of the
          attention.
        </DemoLI>
        <DemoLI>
          Counting which tokens are <b>used most</b> also saves important ones in between.
        </DemoLI>
      </DemoUL>
      <DemoP>
        What is deleted is gone. In this example the name is mentioned again and again, the
        code only once. At the end somebody asks for the code. No rule that looks at the past
        could know that it would matter.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        KV-cache eviction is one of the central levers of long-context LLM serving.
        The StreamingLLM discovery, that a few initial tokens become attention sinks
        and dropping them wrecks a sliding-window cache, and the heavy-hitter
        eviction of H2O are the canonical results modeled here. The same memory
        pressure drives{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/paged-attention/`} style={{ color: "#a855f7" }}>paged attention</a>,
        which stops the cache being lost to fragmentation, and the basic{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kv-cache/`} style={{ color: "#a855f7" }}>KV cache</a>{" "}
        trade of recompute against store.
      </DemoP>
      <DemoP>
        It is the eviction-policy problem from operating systems transplanted into
        attention, where LRU and LFU both have a real analogue:
      </DemoP>
      <DemoUL>
        <DemoLI>"Recently used" is the sliding window.</DemoLI>
        <DemoLI>"Frequently attended" is the heavy hitter.</DemoLI>
        <DemoLI>
          It also connects to{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/lost-in-the-middle/`} style={{ color: "#a855f7" }}>lost in the middle</a>:
          if the model barely attends to the middle of a long context anyway, those
          KV entries are exactly the cheapest to drop.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="KV-Cache Eviction"
      subtitle="What to forget when the memory of a model is full"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The triangle: each row is a new token, each column an older one it may look at.","Violet: found in the cache. Red: wanted, but already deleted.","Right: how much attention still finds its target, and what is in the cache now."],
  tries: [
    { ask: "Is it enough to keep the recent tokens?",
      set: { "// WHAT TO KEEP": "Only recent", "// PLACES IN THE CACHE": 16, "// TIME": 59 }, do: [], after: 400, check: ["ATTENTION KEPT ON AVERAGE < 60"],
      see: "The first columns turn red as soon as the cache is full. About half of the attention looks for tokens that are gone.",
      why: "Models put a lot of attention on the first tokens, whatever they say. They act as a place to put attention that is not needed elsewhere." },
    { ask: "What do three more tokens change?",
      set: { "// WHAT TO KEEP": "First + recent", "// PLACES IN THE CACHE": 16, "// TIME": 59 }, do: [], after: 400, check: ["ATTENTION KEPT ON AVERAGE > 75", "THE NAME IS STILL THERE = no"],
      see: "With the same memory, 85% of the attention finds its target. The regular dips are the lost name.",
      why: "The first tokens are always worth their place. But the name lies between the beginning and the recent part." },
    { ask: "Can counting save the name and the code?",
      set: { "// WHAT TO KEEP": "Most used + recent", "// PLACES IN THE CACHE": 16, "// TIME": 59 }, do: [], after: 400, check: ["THE NAME IS STILL THERE = yes", "THE CODE IS STILL THERE = no"],
      see: "The name stays because it is used again and again. The code is deleted before anyone asks for it.",
      why: "The rule only knows the past. Something that was never used looks useless, until the question comes." },
  ],
  math: [String.raw`\text{memory} = 2 \cdot L \cdot H \cdot d \cdot n \cdot b`, "Keys and values (2) for L layers, H heads of size d, n tokens and b bytes per number. For a model with 32 layers, 32 heads of size 128 and 2 bytes, one token needs 0.5 MB."],
  trap: "Believing that a model with a sliding window can still use what it has read. It keeps writing fluently, but the deleted facts are gone.",
  say: "StreamingLLM keeps the attention sinks plus a window, H2O keeps the heavy hitters. Other ways to save memory lose less: grouped-query attention, quantized caches, and paging with prefix sharing.",
};

window.mountDemo(<KVCacheEvictionDemo />);
