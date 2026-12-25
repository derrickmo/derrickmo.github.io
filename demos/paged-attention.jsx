// demos/paged-attention.jsx — PagedAttention KV-cache memory management (vLLM).
//
// The KV cache dominates LLM serving memory. Naive serving reserves a contiguous
// chunk for each sequence's MAX possible length, so most of it sits empty
// (internal fragmentation) and few sequences fit at once. PagedAttention borrows
// OS paging: store the KV cache in fixed-size blocks allocated on demand and
// packed anywhere, so memory tracks the tokens actually generated and many more
// sequences fit. Same memory budget, far higher throughput — shown as a memory
// grid plus how many concurrent sequences each scheme serves.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 440, MEM = 1024, FULL = 256, PREFIX = 32, LAST = 500, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", hue = (i) => `hsl(${(i * 67) % 360},65%,62%)`;
const SCHEMES = { full: { label: "Reserve the maximum", color: RED }, paged: { label: "Pages on demand", color: BLUE }, shared: { label: "Pages, shared start", color: GREEN } };
// Every request starts with the same 32 tokens of instructions. Nobody knows in advance how long an answer gets.
function simulate(scheme, page, seed) {
  const r = window.repeatableRandom(seed), Q = Array.from({ length: 400 }, (_, id) => ({ id, start: PREFIX + 8 + ((r() * 40) | 0), out: Math.min(FULL - 80, 12 + ((-60 * Math.log(1 - r())) | 0)), have: 0 })), blocks = scheme === "full" ? MEM / FULL : MEM / page, size = scheme === "full" ? FULL : page, owner = new Array(blocks).fill(null), common = scheme === "shared" ? Math.floor(PREFIX / page) : 0; for (let b = 0; b < common; b++) owner[b] = { id: -1 };
  let active = [], next = 0, done = 0, thrown = 0; const waiting = [], frames = [], free = () => owner.reduce((n, o) => n + (o ? 0 : 1), 0), need = (q, t) => Math.max(0, Math.ceil(t / size) - common), give = (q, n) => { for (let b = 0; b < blocks && n > 0; b++) if (!owner[b]) { owner[b] = q; q.pages.push(b); n--; } }, drop = (q) => { for (const b of q.pages) owner[b] = null; q.pages = []; };
  for (let t = 0; t <= LAST; t++) {
    for (;;) { const q = waiting[0] || Q[next]; if (!q || free() < need(q, q.start + q.have + 1) + (scheme === "full" ? 0 : Math.ceil(active.length / 2))) break; if (waiting.length) waiting.shift(); else next++; q.pages = []; give(q, need(q, q.start + q.have + 1)); active.push(q); }
    for (const q of [...active]) { if (!active.includes(q)) continue; q.have++; const n = need(q, q.start + q.have) - q.pages.length; while (n > 0 && free() < n && active.length > 1) { const v = active[active.length - 1]; drop(v); active.pop(); waiting.unshift(v); thrown++; if (v === q) break; } if (!active.includes(q)) continue; if (n > 0) give(q, n); if (q.have >= q.out) { drop(q); active = active.filter((v) => v !== q); done++; } }
    const used = active.reduce((s, q) => s + q.start + q.have - (common ? common * size : 0), common * size); frames.push({ n: active.length, used: Math.min(1, used / MEM), done, thrown, cells: owner.map((o, b) => (!o ? null : o.id < 0 ? { id: -1, f: 1 } : { id: o.id, f: Math.max(0, Math.min(1, (o.start + o.have - (o.pages.indexOf(b) + common) * size) / size)) })) });
  } return { frames, blocks, size };
}

function PagedAttentionDemo() {
  const canvasRef = _useRef(null);
  const [scheme, setScheme] = _useState("full");
  const [page, setPage] = _useState(16);
  const [seed, setSeed] = _useState(1);
  const [time, setTime] = _useState(120);
  const [running, setRunning] = _useState(false);
  const all = _useMemo(() => Object.fromEntries(Object.keys(SCHEMES).map((k) => [k, simulate(k, page, seed)])), [page, seed]), s = all[scheme], now = s.frames[time], mean = (k, f) => all[k].frames.slice(50).reduce((a, q) => a + f(q), 0) / (LAST - 49);
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (time < LAST) setTime(time + 1); else setRunning(false); }, 45); return () => clearTimeout(t); }, [running, time]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write(`MEMORY FOR 1,024 TOKENS. ${scheme === "full" ? "4 PLACES OF 256" : `${s.blocks} PAGES OF ${s.size}`}. EACH COLOR IS ONE REQUEST`, 0, 11); const cols = scheme === "full" ? 1 : page <= 16 ? 16 : page === 32 ? 8 : 4, rows = s.blocks / cols, cw = 408 / cols, ch = 264 / rows; now.cells.forEach((c, b) => { const x = (b % cols) * cw, y = 20 + ((b / cols) | 0) * ch; ctx.fillStyle = "rgba(148,163,184,0.07)"; ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2); if (!c) return; if (c.id < 0) { ctx.fillStyle = "#e2e8f0"; ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2); return; } ctx.strokeStyle = hue(c.id); ctx.lineWidth = 1; ctx.globalAlpha = 0.6; ctx.strokeRect(x + 1.5, y + 1.5, cw - 3, ch - 3); ctx.globalAlpha = 1; ctx.fillStyle = hue(c.id); ctx.fillRect(x + 1, y + 1, (cw - 2) * c.f, ch - 2); });
    write(scheme === "shared" ? "white: the common start, stored only once" : "empty frames: reserved, but not used", 0, 300);
    write("REQUESTS AT THE SAME TIME", 0, 328); const top = Math.max(...Object.values(all).flatMap((a) => a.frames.map((f) => f.n))), a = window.drawAxes(ctx, [28, 340, 408, H - 26], { x: [0, LAST], y: [0, top + 1], xTicks: [0, 100, 200, 300, 400, 500], yTicks: window.niceTicks(0, top, 3), xLabel: "time" }); for (const [k, o] of Object.entries(SCHEMES)) { ctx.strokeStyle = o.color; ctx.globalAlpha = k === scheme ? 1 : 0.35; ctx.lineWidth = k === scheme ? 2.2 : 1.3; ctx.beginPath(); all[k].frames.slice(0, k === scheme ? time + 1 : LAST + 1).forEach((f, i) => ctx.lineTo(a.sx(i), a.sy(f.n))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(time), a.sy(now.n), 4, 0, 7); ctx.fill();
    [["REQUESTS FINISHED IN THE WHOLE TIME", (k) => all[k].frames[LAST].done, (v) => v], ["MEMORY THAT HOLDS REAL TOKENS", (k) => mean(k, (f) => f.used), (v) => Math.round(v * 100) + "%"], ["REQUESTS AT THE SAME TIME, ON AVERAGE", (k) => mean(k, (f) => f.n), (v) => v.toFixed(1)]].forEach(([t, f, fmt], q) => { const y0 = 11 + q * 134, v = Object.keys(SCHEMES).map(f), m = q === 1 ? 1 : Math.max(...v); write(t, 440, y0); Object.entries(SCHEMES).forEach(([k, o], i) => { const y = y0 + 10 + i * 34; write(o.label, 440, y + 8, k === scheme ? "#fff" : "#94a3b8", "10px JetBrains Mono, monospace"); ctx.globalAlpha = k === scheme ? 1 : 0.5; ctx.fillStyle = o.color; ctx.fillRect(440, y + 12, 220 * v[i] / m, 13); ctx.globalAlpha = 1; write(fmt(v[i]), 446 + 220 * v[i] / m, y + 23, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (!running && time >= LAST) setTime(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setTime(LAST); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">OTHER REQUESTS</DemoButton>
      </div>
      <SegmentedControl label="// HOW MEMORY IS GIVEN OUT" value={scheme} onChange={setScheme} options={Object.entries(SCHEMES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// TIME" min={0} max={LAST} step={1} value={time} onChange={(v) => { setRunning(false); setTime(v); }} />
      <SegmentedControl label="// TOKENS PER PAGE" value={String(page)} onChange={(v) => setPage(+v)} options={[4, 8, 16, 32, 64].map((v) => ({ value: String(v), label: String(v) }))} help="Small pages waste less, but need more bookkeeping." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="REQUESTS NOW" value={now.n} accent={SCHEMES[scheme].color} />
        <StatReadout label="MEMORY WITH REAL TOKENS" value={Math.round(mean(scheme, (f) => f.used) * 100) + "%"} accent={AMBER} />
        <StatReadout label="FINISHED IN THE WHOLE TIME" value={s.frames[LAST].done} accent={GREEN} />
        <StatReadout label="THROWN OUT, START OVER" value={s.frames[LAST].thrown} accent={RED} />
      </div>
      <Legend items={Object.values(SCHEMES).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        While a language model answers, it keeps notes on every token: the <b>KV cache</b>. This
        memory limits how many people can be served at once. The problem: nobody knows in
        advance how long an answer will get.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The simple way <b>reserves the maximum</b> for everyone. Most answers are short, so
          most of the memory stays empty.
        </DemoLI>
        <DemoLI>
          With <b>pages</b>, a request gets a small piece at a time, and the pieces may lie
          anywhere. Operating systems have done this for decades.
        </DemoLI>
        <DemoLI>
          If many requests start with the <b>same text</b>, its pages are stored only once.
        </DemoLI>
      </DemoUL>
      <DemoP>
        If all pages are taken, someone must wait. Here the newest request is thrown out and
        continues later. Its notes have to be computed again, so a little free space is kept in
        reserve.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        PagedAttention (Kwon et al., 2023) is the core idea behind vLLM and modern
        high-throughput inference servers. By eliminating KV-cache fragmentation it
        raises serving throughput several-fold at the same memory, and the block
        table enables copy-on-write sharing, so multiple sequences with a common
        prefix, a shared system prompt or beam-search branches, point at the same
        blocks instead of duplicating them. It is the memory-systems sibling of the
        compute tricks in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kv-cache/`} style={{ color: "#a855f7" }}>KV caching</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/quantization/`} style={{ color: "#a855f7" }}>quantization</a>.
      </DemoP>
      <DemoP>
        It is a direct lift of operating-system paging, with fixed blocks, on-demand
        allocation and an indirection table, applied to the KV cache instead of RAM,
        trading a little gather and scatter overhead for near-perfect utilization. It
        composes with three other serving tricks:
      </DemoP>
      <DemoUL>
        <DemoLI>Continuous batching, swapping sequences in and out as they finish.</DemoLI>
        <DemoLI>Prefix caching, reusing the blocks of a shared prompt.</DemoLI>
        <DemoLI>
          KV quantization. Together these are why an LLM endpoint can serve hundreds
          of concurrent streams on one GPU.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="PagedAttention (KV-cache paging)"
      subtitle="Give out the memory in small pages, and two to three times as many requests fit."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/llm-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The colored field is the memory of the graphics card. Each color is one request, and empty frames are reserved but unused. The bars on the right compare three ways to give out the same memory to the same requests.",
  tries: [
    { ask: "What is wasted if everyone gets the maximum?",
      set: { "// HOW MEMORY IS GIVEN OUT": "Reserve the maximum" }, do: [], after: 700, check: ["MEMORY WITH REAL TOKENS < 60"],
      see: "Only about 40% of the memory holds real tokens. Four requests fit, not more.",
      why: "Nobody knows how long an answer gets, so the worst case is reserved. Most answers end much earlier." },
    { ask: "What do pages change?",
      set: { "// HOW MEMORY IS GIVEN OUT": "Pages on demand" }, do: [], after: 700, check: ["MEMORY WITH REAL TOKENS > 80", "FINISHED IN THE WHOLE TIME > 60"],
      see: "More than twice as many requests are finished in the same time.",
      why: "A request gets a new page only when the last one is full. At most one page per request is partly empty." },
    { ask: "What does a common start save?",
      set: { "// HOW MEMORY IS GIVEN OUT": "Pages, shared start" }, do: [], after: 700, check: ["FINISHED IN THE WHOLE TIME > 85"],
      see: "About 95 finished requests instead of 72. The white pages are used by all.",
      why: "All requests begin with the same 32 tokens. Their keys and values are identical, so one copy is enough." },
  ],
  math: [String.raw`\text{pages}(r) = \left\lceil \frac{\text{tokens}(r)}{B} \right\rceil, \qquad \text{waste}(r) < B`, "B is the number of tokens per page. A request r wastes less than one page. If the maximum M is reserved instead, it wastes M minus its real length."],
  trap: "Filling the memory to the last page. All running requests keep growing. Without a small reserve, some are thrown out again and again, and their work is repeated.",
  say: "Paged attention stores the KV cache in fixed-size blocks with a block table per sequence, like virtual memory. This removes almost all fragmentation, so the batch gets larger and the throughput grows. It also makes prefix sharing easy, with copy-on-write for the block where two sequences part.",
};

window.mountDemo(<PagedAttentionDemo />);
