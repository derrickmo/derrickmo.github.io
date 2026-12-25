// demos/batching.jsx — Dynamic batching on an inference server. A real-time
// discrete-event simulation: requests arrive at rate lambda, a single "GPU"
// collects them into a batch (up to MAX BATCH, or until BATCH WINDOW elapses),
// then runs the batch in time base + slope*b. Larger batches amortize the fixed
// overhead -> higher throughput, but every request waits longer -> higher tail
// latency. Push lambda past capacity and the queue grows without bound.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, SPAN = 6000, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", hue = (i) => `hsl(${(i * 67) % 360},62%,60%)`, RATES = [1, 2, 3, 4, 6, 8, 10, 12, 14, 16];
const MODES = { one: { label: "One by one", color: "#94a3b8" }, static: { label: "Fixed groups", color: AMBER }, cont: { label: "Continuous", color: GREEN } };
// One step of the graphics card writes one token for everyone in the group. It takes 18 ms plus 1 ms for each member.
function simulate(mode, slots, rate, seed, span) {
  const r = window.repeatableRandom(seed), Q = []; for (let t = 0, id = 0; ; id++) { t += -Math.log(1 - r()) * 1000 / rate; if (t > span) break; Q.push({ id, at: t, len: 6 + Math.min(70, (-22 * Math.log(1 - r())) | 0) }); }
  const n = mode === "one" ? 1 : slots, seat = new Array(n).fill(null), bars = []; let t = 0, k = 0, busy = 0, total = 0, tokens = 0; const wait = [];
  while (t < span) { const empty = seat.every((s) => !s); if (mode === "cont" || empty) for (let s = 0; s < n; s++) if (!seat[s] && k < Q.length && Q[k].at <= t) { seat[s] = { q: Q[k], left: Q[k].len, from: t }; wait.push(t - Q[k].at); k++; } if (seat.every((s) => !s)) { const d = k < Q.length ? Math.max(1, Q[k].at - t) : span - t; total += Math.min(d, span - t) * n; t += d; continue; }
    const live = seat.filter((s) => s && s.left > 0).length, size = mode === "static" ? seat.filter((s) => s).length : live, d = 18 + size; busy += live * d; total += n * d; tokens += live; t += d; for (let s = 0; s < n; s++) if (seat[s] && seat[s].left > 0 && --seat[s].left === 0) { bars.push({ s, id: seat[s].q.id, from: seat[s].from, to: t }); if (mode !== "static") seat[s] = null; } if (mode === "static" && seat.every((s) => !s || s.left <= 0)) seat.fill(null); }
  seat.forEach((s, i) => { if (s && s.left > 0) bars.push({ s: i, id: s.q.id, from: s.from, to: span }); }); for (; k < Q.length; k++) wait.push(span - Q[k].at); const w = [...wait].sort((a, b) => a - b); return { bars, n, Q, mean: w.reduce((a, b) => a + b, 0) / (w.length || 1), late: w[Math.floor(0.95 * (w.length - 1))] || 0, tokens: tokens / span * 1000, busy: busy / total };
}

function BatchingDemo() {
  const canvasRef = _useRef(null);
  const [mode, setMode] = _useState("static");
  const [slots, setSlots] = _useState(8);
  const [rate, setRate] = _useState(8);
  const [seed, setSeed] = _useState(1);
  const s = _useMemo(() => simulate(mode, slots, rate, seed, SPAN), [mode, slots, rate, seed]), long = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((k) => [k, simulate(k, slots, rate, seed + 5, 40000)])), [slots, rate, seed]), curve = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((k) => [k, RATES.map((v) => (simulate(k, slots, v, 11, 40000).mean) / 1000)])), [slots]), now = long[mode];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const sec = (v) => (v < 10 ? v.toFixed(1) : Math.round(v)) + " s";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("THE FIRST 6 SECONDS. EACH ROW IS A PLACE ON THE GRAPHICS CARD, EACH COLOR A REQUEST", 0, 11); const x0 = 44, X = (t) => x0 + t / SPAN * (W - x0 - 4), rh = Math.min(24, 178 / s.n), y0 = 20; for (let i = 0; i < s.n; i++) { ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(x0, y0 + i * rh, W - x0 - 4, rh - 2); } write("places", 0, y0 + 12); s.bars.forEach((b) => { ctx.fillStyle = hue(b.id); ctx.fillRect(X(b.from), y0 + b.s * rh, Math.max(1.5, X(b.to) - X(b.from) - 1), rh - 2); });
    const ya = y0 + s.n * rh + 14; write("arrive", 0, ya + 4); s.Q.forEach((q) => { ctx.fillStyle = hue(q.id); ctx.beginPath(); ctx.moveTo(X(q.at), ya - 6); ctx.lineTo(X(q.at) - 4, ya + 5); ctx.lineTo(X(q.at) + 4, ya + 5); ctx.fill(); }); for (let t = 0; t <= 6; t++) write(t + " s", X(t * 1000), ya + 20, undefined, undefined, t === 6 ? "right" : "center"); if (mode === "static") write("gray inside a group: finished, but waiting for the longest answer", x0, ya + 36, AMBER, "10px JetBrains Mono, monospace");
    write("AVERAGE WAIT UNTIL THE ANSWER BEGINS", 0, 276); const a = window.drawAxes(ctx, [36, 290, 400, H - 26], { x: [0, 16], y: [0, 4], xTicks: [0, 4, 8, 12, 16], yTicks: [0, 1, 2, 3, 4], yFmt: (v) => v + " s", xLabel: "requests per second" }); ctx.save(); ctx.beginPath(); ctx.rect(36, 284, 368, 136); ctx.clip(); for (const [k, o] of Object.entries(MODES)) { ctx.strokeStyle = o.color; ctx.globalAlpha = k === mode ? 1 : 0.5; ctx.lineWidth = k === mode ? 2.8 : 1.8; ctx.beginPath(); curve[k].forEach((v, i) => ctx.lineTo(a.sx(RATES[i]), a.sy(Math.min(6, v)))); ctx.stroke(); } ctx.restore(); ctx.globalAlpha = 1; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(rate), 290); ctx.lineTo(a.sx(rate), H - 26); ctx.stroke(); ctx.setLineDash([]);
    write("TOKENS PER SECOND FOR ALL TOGETHER", 432, 276); const m = Math.max(...Object.values(long).map((q) => q.tokens)); Object.entries(MODES).forEach(([k, o], i) => { const y = 288 + i * 44; write(o.label, 432, y + 8, k === mode ? "#fff" : "#94a3b8", "10px JetBrains Mono, monospace"); ctx.globalAlpha = k === mode ? 1 : 0.5; ctx.fillStyle = o.color; ctx.fillRect(432, y + 14, 220 * long[k].tokens / m, 15); ctx.globalAlpha = 1; write(Math.round(long[k].tokens), 438 + 220 * long[k].tokens / m, y + 26, "#e2e8f0", "600 11px JetBrains Mono, monospace"); });
  });

  const time = (v) => (v < 1000 ? Math.round(v) + " ms" : (v / 1000).toFixed(1) + " s"), stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// HOW REQUESTS ARE GROUPED" value={mode} onChange={setMode} options={Object.entries(MODES).map(([value, o]) => ({ value, label: o.label }))} help="Fixed groups start and end together. Continuous fills a place as soon as it is free." />
      <Slider label="// REQUESTS PER SECOND" min={1} max={16} step={1} value={rate} onChange={setRate} />
      <Slider label="// PLACES ON THE CARD" min={2} max={16} step={2} value={slots} onChange={setSlots} tone="violet" help="How many requests fit into memory at the same time." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>OTHER REQUESTS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TOKENS PER SECOND" value={Math.round(now.tokens)} accent={MODES[mode].color} />
        <StatReadout label="AVERAGE WAIT" value={time(now.mean)} accent={now.mean > 1000 ? RED : GREEN} />
        <StatReadout label="1 IN 20 WAITS LONGER THAN" value={time(now.late)} accent={now.late > 2000 ? RED : GREEN} />
        <StatReadout label="PLACES IN USE" value={Math.round(now.busy * 100) + "%"} accent={BLUE} />
      </div>
      <Legend items={Object.values(MODES).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A graphics card needs almost the same time for one request as for eight, because it
        mostly waits for memory. So requests are answered in <b>groups</b>. The question is what
        happens when one of them is finished.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>One by one</b> is simple and wastes most of the card.
        </DemoLI>
        <DemoLI>
          <b>Fixed groups</b> wait for their longest answer. The places of the others stay
          empty, and new requests stand in line.
        </DemoLI>
        <DemoLI>
          <b>Continuous batching</b> decides after every token. When a place gets free, the next
          request takes it at once.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Look at the lower left chart. As long as the card keeps up, nobody waits long. Beyond a
        certain load, the line grows without end. This point is the <b>capacity</b>, and
        better grouping moves it to the right.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Throughput against latency under batching is the central tradeoff of model
        serving. It is what Triton, vLLM, TensorFlow Serving and every managed
        inference API tune for you. Continuous batching for LLMs refines the same
        idea by swapping finished sequences out of the batch mid-flight instead of
        waiting for the slowest one. It pairs naturally with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/paged-attention/`}>PagedAttention</a>,
        which is what lets a server hold enough concurrent sequences in memory for
        a big batch to form in the first place.
      </DemoP>
      <DemoP>
        The runaway queue past 100% utilization is plain queueing theory, and it
        has three practical consequences:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Little&apos;s law says average queue = arrival rate &times; wait time, so
          the queue is not a mystery once you know the two inputs.
        </DemoLI>
        <DemoLI>
          Autoscaling and admission control exist to keep utilization off the knee,
          by adding replicas or shedding load.
        </DemoLI>
        <DemoLI>
          The same capacity-against-load reasoning governs request routing and{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/drift-detection/`}>monitoring</a>.
          A deployed model is a queueing system first and a math function second.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Dynamic Batching"
      subtitle="How a graphics card answers many people at once, and why the order matters."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the first six seconds. Each row is one place on the card, each color one request. The triangles show when requests arrive. Lower left: how long people wait, for every load.",
  tries: [
    { ask: "Where do fixed groups lose time?",
      set: { "// HOW REQUESTS ARE GROUPED": "Fixed groups", "// REQUESTS PER SECOND": 8, "// PLACES ON THE CARD": 8 }, do: [], after: 900, check: ["PLACES IN USE < 60", "AVERAGE WAIT has s"],
      see: "Less than half of the places work. The line gets longer all the time.",
      why: "The group ends with its longest answer. All the others are finished earlier, but their places stay empty until then." },
    { ask: "What if a free place is filled at once?",
      set: { "// HOW REQUESTS ARE GROUPED": "Continuous", "// REQUESTS PER SECOND": 8, "// PLACES ON THE CARD": 8 }, do: [], after: 900, check: ["TOKENS PER SECOND > 180", "AVERAGE WAIT has ms"],
      see: "The wait falls from seconds to a few hundredths of a second, on the same card.",
      why: "After every token, the program looks who is finished and lets the next one in. Nobody waits for a stranger's long answer." },
    { ask: "Is there still a limit?",
      set: { "// HOW REQUESTS ARE GROUPED": "Continuous", "// REQUESTS PER SECOND": 14, "// PLACES ON THE CARD": 8 }, do: [], after: 900, check: ["PLACES IN USE > 90"],
      see: "Yes. All places are in use, and people wait for seconds again.",
      why: "More requests come in than the card can finish. Now only more places, shorter answers or a second card will help." },
  ],
  math: [String.raw`\text{tokens per second} = \frac{n}{t_0 + n\, t_1}`, "n is the number of requests in the group, t₀ the time per step that is always needed (here 18 ms), and t₁ the extra time per request (1 ms). As long as t₀ dominates, more requests are almost free."],
  trap: "Reporting only tokens per second. A system can have a great throughput while single users wait very long. Look at the slowest 5% too.",
  say: "Static batching waits for the longest sequence in the batch. Continuous batching schedules at every decoding step, so a finished sequence is replaced at once. Together with a paged KV cache, this is the main reason why modern inference servers reach a much higher throughput at the same latency.",
};

window.mountDemo(<BatchingDemo />);
