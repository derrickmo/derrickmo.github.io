// demos/moe.jsx — Mixture of Experts: sparse routing / conditional computation.
//
// A router scores each incoming token over N experts and sends it to only the
// top-k, so the network can hold a huge number of parameters while activating
// just k/N of them per token. Tokens come in a few "types"; a fixed type→expert
// affinity (the learned router stand-in) makes each type prefer certain experts,
// so specialization emerges — visible in the type×expert routing heatmap. The
// catch is LOAD IMBALANCE: a few experts hog most tokens while others starve,
// wasting capacity. A load-balancing penalty nudges the router toward even use.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, COL = ["#60a5fa", "#fbbf24", "#34d399", "#f472b6", "#c084fc", "#fb923c", "#22d3ee", "#a3e635"], RED = "#f87171", GREEN = "#34d399", LAST = 2000;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, shape = (x) => (x < -0.5 ? 1.6 * x + 1.2 : x < 0 ? -1.4 * x - 0.3 : x < 0.5 ? 0.9 * x - 0.6 : -2 * x + 1.7);
// Every expert can draw only one straight line. The router decides which expert is responsible for an input.
function start(K, seed) { const r = window.repeatableRandom(seed), D = Array.from({ length: 300 }, () => { const x = 2 * r() - 1; return { x, y: shape(x) + 0.05 * gauss(r) }; }), router = window.tinyNet([1, 16, K], r), P = Float64Array.from({ length: 2 * K }, () => 0.3 * gauss(r)); return { K, r, D, router, P, m: new Float64Array(2 * K), v: new Float64Array(2 * K), n: 0 }; }
function gate(q, x) { const z = q.router.run([2 * x]), a = Math.max(...z), e = z.map((v) => Math.exp(v - a)), s = e.reduce((p, v) => p + v, 0); return e.map((v) => v / s); }
function step(q, fair) {
  const { K, r, D, P } = q, g = new Float64Array(2 * K), load = new Array(K).fill(0), B = Array.from({ length: 32 }, () => D[(r() * D.length) | 0]); q.n++; for (const d of B) gate(q, d.x).forEach((v, k) => { load[k] += v / 32; }); const push = load.map((v) => 6 * fair * K * (v - 1 / K));
  for (const d of B) { const p = gate(q, d.x), e = p.map((_, k) => P[2 * k] * d.x + P[2 * k + 1] - d.y), l = e.map((v) => Math.exp(-v * v / 0.04)), s = l.reduce((a, v, k) => a + v * p[k], 1e-9), own = l.map((v, k) => v * p[k] / s), mean = push.reduce((a, v, k) => a + v * p[k], 0); own.forEach((v, k) => { g[2 * k] += v * e[k] * d.x; g[2 * k + 1] += v * e[k]; }); q.router.back(p.map((v, k) => v - own[k] + v * (push[k] - mean))); }
  q.router.step(0.01, 32); for (let i = 0; i < 2 * K; i++) { const d = g[i] / 32; q.m[i] = 0.9 * q.m[i] + 0.1 * d; q.v[i] = 0.999 * q.v[i] + 0.001 * d * d; P[i] -= 0.02 * q.m[i] / (1 - 0.9 ** q.n) / (Math.sqrt(q.v[i] / (1 - 0.999 ** q.n)) + 1e-8); }
}

function MoEDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [K, setK] = _useState(6);
  const [fair, setFair] = _useState(0);
  const [seed, setSeed] = _useState(1);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  const key = K + "/" + seed; if (!run.current || run.current.key !== key) { run.current = start(K, seed); run.current.key = key; }
  const q = run.current, grid = Array.from({ length: 200 }, (_, i) => { const x = -1 + (i + 0.5) / 100, p = gate(q, x), k = p.indexOf(Math.max(...p)); return { x, p, k, y: q.P[2 * k] * x + q.P[2 * k + 1] }; }), use = q.P.slice(0, K).map((_, k) => grid.filter((c) => c.k === k).length / 200), used = [...use].filter((v) => v > 0.02).length, err = Math.sqrt(grid.reduce((s, c) => s + (c.y - shape(c.x)) ** 2, 0) / 200), go = (n) => { for (let i = 0; i < n && run.current.n < 20000; i++) step(run.current, fair); setTick((v) => v + 1); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("GRAY: THE DATA. COLORED: THE LINE OF THE EXPERT THAT IS ASKED AT THIS PLACE", 0, 11); const a = window.drawAxes(ctx, [34, 26, 470, 262], { x: [-1, 1], y: [-1, 1], xTicks: [-1, -0.5, 0, 0.5, 1], yTicks: [-1, 0, 1], xLabel: "input" }); q.D.forEach((d) => { ctx.fillStyle = "rgba(203,213,225,0.4)"; ctx.fillRect(a.sx(d.x) - 1.2, a.sy(Math.max(-1, Math.min(1, d.y))) - 1.2, 2.4, 2.4); }); ctx.save(); ctx.beginPath(); ctx.rect(34, 20, 436, 246); ctx.clip(); for (let k = 0; k < K; k++) { ctx.strokeStyle = COL[k]; ctx.globalAlpha = 0.22; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.sx(-1), a.sy(-q.P[2 * k] + q.P[2 * k + 1])); ctx.lineTo(a.sx(1), a.sy(q.P[2 * k] + q.P[2 * k + 1])); ctx.stroke(); } ctx.globalAlpha = 1; for (let i = 1; i < 200; i++) if (grid[i].k === grid[i - 1].k) { ctx.strokeStyle = COL[grid[i].k]; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(a.sx(grid[i - 1].x), a.sy(grid[i - 1].y)); ctx.lineTo(a.sx(grid[i].x), a.sy(grid[i].y)); ctx.stroke(); } ctx.restore();
    write("THE ROUTER: HOW MUCH IT TRUSTS EACH EXPERT, FOR EVERY INPUT", 0, 304); const rh = 112 / K; for (let k = 0; k < K; k++) { ctx.globalAlpha = 1; write(k + 1, 24, 314 + k * rh + rh / 2 + 3, COL[k], "600 10px JetBrains Mono, monospace", "right"); grid.forEach((c, i) => { ctx.fillStyle = COL[k]; ctx.globalAlpha = 0.05 + 0.95 * c.p[k]; ctx.fillRect(34 + i * 436 / 200, 314 + k * rh, 436 / 200 + 0.4, rh - 1.5); }); } ctx.globalAlpha = 1;
    write("SHARE OF THE INPUTS PER EXPERT", 500, 11); const bh = Math.min(30, 230 / K); for (let k = 0; k < K; k++) { const y = 24 + k * bh, v = use[k]; write("expert " + (k + 1), 500, y + bh / 2 + 3, COL[k], "600 11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.08)"; ctx.fillRect(566, y, 110, bh - 5); ctx.fillStyle = COL[k]; ctx.fillRect(566, y, 110 * Math.min(1, v * 2), bh - 5); write(v > 0.02 ? Math.round(v * 100) + "%" : "idle", W, y + bh / 2 + 3, v > 0.02 ? "#e2e8f0" : RED, "600 10px JetBrains Mono, monospace", "right"); }
    const fx = 566 + 110 * Math.min(1, 2 / K); ctx.strokeStyle = "#fff"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(fx, 20); ctx.lineTo(fx, 22 + K * bh); ctx.stroke(); ctx.setLineDash([]); write("dashed: equal shares", 500, 38 + K * bh);
    write("FOR ONE INPUT", 500, 304); write(`${K} experts are stored`, 500, 328, "#e2e8f0", "11px JetBrains Mono, monospace"); write("1 expert is computed", 500, 348, GREEN, "600 11px JetBrains Mono, monospace"); for (let k = 0; k < K; k++) { ctx.fillStyle = COL[k]; ctx.globalAlpha = k ? 0.2 : 1; ctx.fillRect(500 + k * 26, 362, 22, 22); } ctx.globalAlpha = 1; if (!q.n) write("not trained yet", 252, 150, "#fbbf24", "600 13px JetBrains Mono, monospace", "center");
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer(), loop = (t) => { const k = Math.min(20, due(t, 300)); if (k) go(k); if (run.current.n >= LAST) setRunning(false); else raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key, fair]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(1500); }}>1500 STEPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// EXPERTS" min={2} max={8} step={1} value={K} onChange={(v) => { setRunning(false); setK(v); }} help="The data has four straight pieces." />
      <Slider label="// PUSH FOR EQUAL WORK" min={0} max={0.5} step={0.05} value={fair} onChange={setFair} tone="violet" help="An extra penalty in training if some experts get many inputs and others none." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="EXPERTS IN USE" value={q.n ? used + " of " + K : "—"} accent={used === K ? GREEN : RED} />
        <StatReadout label="BUSIEST EXPERT" value={q.n ? Math.round(Math.max(...use) * 100) + "%" : "—"} accent="#fbbf24" />
        <StatReadout label="AVERAGE ERROR" value={q.n ? err.toFixed(2) : "—"} accent="#60a5fa" />
        <StatReadout label="STEPS" value={q.n} />
      </div>
      <Legend items={[{ color: COL[0], label: "each color is one expert" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A larger model knows more, but every weight costs time for every word. A{" "}
        <b>mixture of experts</b> stores many expert networks and uses only a few of them for
        each input. So the model grows, but the work per word does not.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>router</b> looks at the input and decides who is responsible.
        </DemoLI>
        <DemoLI>
          The experts <b>specialize</b> without being told to. Here each one can draw only a
          straight line, and together they follow the bent curve.
        </DemoLI>
        <DemoLI>
          Some experts get nothing to do. Whoever is chosen learns and is chosen again. A{" "}
          <b>penalty</b> for unequal work helps against this.
        </DemoLI>
      </DemoUL>
      <DemoP>
        In language models the experts do not divide the world into subjects such as history or
        chemistry, as the name suggests. They rather react to kinds of tokens. And all experts
        must be in memory, even if only a few are computed.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Mixture of Experts is how the largest models scale parameters without
        scaling cost per token, the architecture behind Switch Transformer, GLaM,
        Mixtral and the sparse frontier LLMs. It belongs to the same efficiency
        toolkit as{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/quantization/`} style={{ color: "#a855f7" }}>quantization</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pruning/`} style={{ color: "#a855f7" }}>pruning</a>,
        but works by <i>conditional computation</i> rather than shrinking the model:
        spend parameters generously, activate them sparsely.
      </DemoP>
      <DemoP>The engineering is all in the routing:</DemoP>
      <DemoUL>
        <DemoLI>
          Top-k gating (Shazeer et al.) is non-differentiable in the selection, so it
          is trained with the gate probabilities plus a load-balancing loss.
        </DemoLI>
        <DemoLI>
          Capacity factors cap tokens per expert, and the overflow is dropped.
        </DemoLI>
        <DemoLI>
          At scale the experts are sharded across devices, which makes routing a
          communication problem as much as a modeling one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The tradeoff this demo makes tangible: huge capacity and specialization, paid
        for with the constant fight against imbalance and routing overhead.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Mixture of Experts (MoE)"
      subtitle="Many experts, a router, and only one of them works for each input."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each expert can draw only one straight line. The router decides which expert answers for which input. Color shows who is responsible. Right: how many inputs each expert gets.",
  tries: [
    { ask: "Do all experts find work?",
      set: { "// EXPERTS": 6, "// PUSH FOR EQUAL WORK": 0 }, do: ["RESET", "1500 STEPS"], after: 700, check: ["EXPERTS IN USE < 6"],
      see: "Some stay idle. The others share the whole curve.",
      why: "An expert that is chosen early learns, gets better, and is chosen again. The others get no gradient and never improve." },
    { ask: "What does the push for equal work do?",
      set: { "// EXPERTS": 6, "// PUSH FOR EQUAL WORK": 0.3 }, do: ["RESET", "1500 STEPS"], after: 700, check: ["EXPERTS IN USE has 6 of 6", "AVERAGE ERROR < 0.09"],
      see: "All six work, and the lines follow the curve closely.",
      why: "The penalty grows when the shares differ. So the router also sends inputs to weak experts, and these can learn." },
    { ask: "How many experts are needed?",
      set: { "// EXPERTS": 2 }, do: ["RESET", "1500 STEPS"], after: 700, check: ["AVERAGE ERROR > 0.15"],
      see: "Two lines cannot follow four pieces. The error is several times larger.",
      why: "The work per input is the same with two or eight experts. Only the memory grows. That is why models use many." },
  ],
  math: [String.raw`y = \sum_{k \in \text{top-}K(g(x))} g_k(x)\, E_k(x), \qquad g(x) = \operatorname{softmax}(W x)`, "g(x) is the router and E_k are the experts. Only the K experts with the highest value are computed. Here K is 1 when the model answers, while the training uses all of them."],
  trap: "Comparing models by their total number of parameters. In a mixture of experts, only a part of them is active for each token. For speed look at the active ones, for memory at all.",
  say: "A sparse mixture of experts replaces the feed-forward layer with many experts and a router that picks one or a few per token. It adds capacity without adding computation per token. The hard parts are load balancing, communication between devices, and keeping all experts in memory.",
};

window.mountDemo(<MoEDemo />);
