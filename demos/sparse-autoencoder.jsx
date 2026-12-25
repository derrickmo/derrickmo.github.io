// demos/sparse-autoencoder.jsx — recover monosemantic features from superposition.
// Synthetic activations are sparse combinations of G hidden "true" feature
// directions packed into a low-dim space (superposition: more features than
// dimensions, so the raw neurons are polysemantic). A real sparse autoencoder
// (ReLU encoder + L1 sparsity + unit-norm decoder dictionary, manual backprop
// SGD) learns a dictionary whose atoms snap onto the true feature directions.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", RED = "#f87171", NAMES = ["dog", "red", "loud", "fast", "cold", "old", "far"], hue = (i, G) => `hsl(${(i * 360 / G + 210) % 360},75%,68%)`;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// G hidden features share two neurons. Usually one feature is present, sometimes two.
function newRun(G, K, seed) {
  const r = window.repeatableRandom(seed), T = Array.from({ length: G }, (_, i) => 2 * Math.PI * i / G + 0.35 + 0.3 * (r() - 0.5)).map((a) => [Math.cos(a), Math.sin(a)]), P = 5 * K, p = new Float64Array(P); for (let k = 0; k < K; k++) { const a = 2 * Math.PI * r(); p[5 * k] = p[5 * k + 2] = Math.cos(a); p[5 * k + 1] = p[5 * k + 3] = Math.sin(a); }
  const make = () => { const c = new Array(G).fill(0); c[(r() * G) | 0] = 0.6 + 0.8 * r(); if (r() < 0.15) c[(r() * G) | 0] = 0.6 + 0.8 * r(); return { c, a: [0, 1].map((d) => c.reduce((s, v, i) => s + v * T[i][d], 0) + 0.02 * gauss(r)) }; }; return { G, K, T, p, m: new Float64Array(P), v: new Float64Array(P), n: 0, make, look: Array.from({ length: 500 }, make) };
}
const codes = (q, a) => Array.from({ length: q.K }, (_, k) => Math.max(0, q.p[5 * k + 2] * a[0] + q.p[5 * k + 3] * a[1] + q.p[5 * k + 4]));   // p per unit: direction (2), reading weights (2), offset
function step(q, price) {
  const g = new Float64Array(q.p.length), { p, K } = q; q.n++;
  for (let b = 0; b < 64; b++) { const { a } = q.make(), f = codes(q, a), e = [0, 1].map((d) => f.reduce((s, z, k) => s + z * p[5 * k + d], 0) - a[d]); for (let k = 0; k < K; k++) if (f[k] > 0) { const i = 5 * k, z = 2 * (e[0] * p[i] + e[1] * p[i + 1]) + price; g[i] += 2 * e[0] * f[k]; g[i + 1] += 2 * e[1] * f[k]; g[i + 2] += z * a[0]; g[i + 3] += z * a[1]; g[i + 4] += z; } }
  const c1 = 1 - 0.9 ** q.n, c2 = 1 - 0.999 ** q.n; for (let i = 0; i < p.length; i++) { const d = g[i] / 64; q.m[i] = 0.9 * q.m[i] + 0.1 * d; q.v[i] = 0.999 * q.v[i] + 0.001 * d * d; p[i] -= 0.01 * q.m[i] / c1 / (Math.sqrt(q.v[i] / c2) + 1e-8); } for (let k = 0; k < K; k++) { const l = Math.hypot(p[5 * k], p[5 * k + 1]) || 1; p[5 * k] /= l; p[5 * k + 1] /= l; }
}
// How strongly does each unit react to each single feature? And how much of that goes to its favorite?
const reacts = (q, unit) => q.T.map((t) => unit([t[0], t[1]])), purity = (M) => { const live = M.filter((r) => Math.max(...r) > 0.05); return live.length ? live.reduce((s, r) => s + Math.max(...r) / r.reduce((a, b) => a + b, 0), 0) / live.length : 0; };

function SparseAutoencoderDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [G, setG] = _useState(5);
  const [K, setK] = _useState(8);
  const [price, setPrice] = _useState(0.3);
  const [seed, setSeed] = _useState(2);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  const key = [G, K, seed].join("/"); if (!run.current || run.current.key !== key) { run.current = newRun(G, K, seed); run.current.key = key; }
  const q = run.current, raw = [0, 1].map((d) => reacts(q, (a) => Math.abs(a[d]))), units = Array.from({ length: K }, (_, k) => reacts(q, (a) => codes(q, a)[k])), order = units.map((_, k) => k).sort((a, b) => { const f = (k) => (Math.max(...units[k]) < 0.05 ? 99 : units[k].indexOf(Math.max(...units[k]))); return f(a) - f(b) || a - b; }), go = (n) => { for (let i = 0; i < n; i++) step(run.current, price); setTick((v) => v + 1); };
  let active = 0, miss = 0; for (const { a } of q.look) { const f = codes(q, a), o = [0, 1].map((d) => f.reduce((s, z, k) => s + z * q.p[5 * k + d], 0)); active += f.filter((z) => z > 0.02).length / 500; miss += Math.hypot(o[0] - a[0], o[1] - a[1]) / 500; }

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const cx = 188, cy = 214, R = 118; write("EACH DOT: THE TWO NEURONS FOR ONE EXAMPLE. ARROWS: THE LEARNED UNITS", 0, 11); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, cy); ctx.lineTo(372, cy); ctx.moveTo(cx, 26); ctx.lineTo(cx, 402); ctx.stroke(); write("neuron 1", 372, cy - 6, undefined, undefined, "right"); write("neuron 2", cx + 6, 402); q.look.slice(0, 260).forEach(({ a, c }) => { const on = c.map((v, i) => i).filter((i) => c[i]); ctx.fillStyle = on.length === 1 ? hue(on[0], G) : "#64748b"; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(cx + a[0] * R, cy - a[1] * R, 2.4, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
    q.T.forEach((t, i) => write(NAMES[i], cx + t[0] * R * 1.5, cy - t[1] * R * 1.5 + 4, hue(i, G), "600 12px JetBrains Mono, monospace", "center")); for (let k = 0; k < K; k++) { const live = Math.max(...units[k]) > 0.05, x = cx + q.p[5 * k] * R * 0.92, y = cy - q.p[5 * k + 1] * R * 0.92, an = Math.atan2(y - cy, x - cx); ctx.strokeStyle = ctx.fillStyle = live ? "#fff" : "rgba(148,163,184,0.35)"; ctx.lineWidth = live ? 2.2 : 1.2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 5 * Math.cos(an), y + 5 * Math.sin(an)); ctx.lineTo(x + 6 * Math.cos(an + 2.4), y + 6 * Math.sin(an + 2.4)); ctx.lineTo(x + 6 * Math.cos(an - 2.4), y + 6 * Math.sin(an - 2.4)); ctx.fill(); }
    const x0 = 482, cw = (W - x0) / G, ch = 24, table = (M, y, name) => M.forEach((row, k) => { const m = Math.max(...row), sum = row.reduce((a, b) => a + b, 0), dead = m < 0.05; write(name(k), x0 - 8, y + k * ch + 15, dead ? "#475569" : "#cbd5e1", "10px JetBrains Mono, monospace", "right"); row.forEach((v, i) => { ctx.fillStyle = "rgba(148,163,184,0.07)"; ctx.fillRect(x0 + i * cw + 1, y + k * ch, cw - 2, ch - 2); if (!dead) { ctx.fillStyle = hue(i, G); ctx.globalAlpha = Math.min(1, v / sum * 1.1); ctx.fillRect(x0 + i * cw + 1, y + k * ch, cw - 2, ch - 2); ctx.globalAlpha = 1; if (v / sum > 0.12) write(Math.round(100 * v / sum) + "%", x0 + (i + 0.5) * cw, y + k * ch + 14, "#fff", "600 10px JetBrains Mono, monospace", "center"); } }); });
    write("WHAT MAKES A NEURON REACT?", 400, 11); NAMES.slice(0, G).forEach((n, i) => write(n, x0 + (i + 0.5) * cw, 30, hue(i, G), "600 10px JetBrains Mono, monospace", "center")); table(raw, 36, (k) => "neuron " + (k + 1)); write("WHAT MAKES A LEARNED UNIT REACT?", 400, 110); table(order.map((k) => units[k]), 118, (k) => "unit " + (k + 1)); if (!q.n) write("not trained yet", 400, 122 + K * ch + 10, "#fbbf24", "600 12px JetBrains Mono, monospace");
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer(), loop = (t) => { const k = Math.min(20, due(t, 250)); if (k) go(k); if (run.current.n >= 6000) setRunning(false); else raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key, price]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(1500); }}>1500 STEPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// PRICE OF BEING ACTIVE λ" min={0} max={0.8} step={0.05} value={price} onChange={setPrice} tone="violet" help="Every active unit costs this much. It pushes the network to explain each example with few units." />
      <Slider label="// UNITS TO LEARN" min={3} max={12} step={1} value={K} onChange={(v) => { setRunning(false); setK(v); }} help="Usually many more than there are neurons." />
      <Slider label="// HIDDEN FEATURES" min={3} max={7} step={1} value={G} onChange={(v) => { setRunning(false); setG(v); }} help="How many things are really mixed into the two neurons." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FAVORITE SHARE, NEURONS" value={Math.round(purity(raw) * 100) + "%"} accent={RED} />
        <StatReadout label="FAVORITE SHARE, UNITS" value={q.n ? Math.round(purity(units) * 100) + "%" : "—"} accent={GREEN} />
        <StatReadout label="ACTIVE AT ONCE" value={q.n ? active.toFixed(1) : "—"} accent="#c084fc" />
        <StatReadout label="REBUILT WITH AN ERROR OF" value={q.n ? miss.toFixed(2) : "—"} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#fff", label: "learned unit" }, { color: "#475569", label: "unit that never reacts" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A neuron in a large network often reacts to several things that have nothing to do with
        each other. That makes it impossible to say what it <b>means</b>. The features are
        there, but mixed: each one is a direction, not a neuron.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A sparse autoencoder reads the neurons and describes them with <b>more</b> units than
          there are neurons.
        </DemoLI>
        <DemoLI>
          It must rebuild the neurons from these units, and every active unit has a{" "}
          <b>price</b>.
        </DemoLI>
        <DemoLI>
          The cheapest way is to use one unit per feature. So each unit ends up with{" "}
          <b>one</b> meaning.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The price must be right. If it is too low, several units share the work and stay mixed.
        If it is too high, the units are clean, but the copy gets worse and rare features are
        dropped.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Sparse autoencoders are the workhorse of modern <b>mechanistic interpretability</b>:
        Anthropic, DeepMind, and OpenAI train them on the residual streams of real LLMs to extract
        millions of human-interpretable features from otherwise-opaque activations, then use those
        features to steer and audit behavior. The toy you're watching is exactly that pipeline at D = 2: superposition, an overcomplete dictionary, an L1 code, and recovery of the true
        directions. It's <a href={`${window.__DM_BASE || "../../"}visualize/ista/`}>sparse coding</a> /
        dictionary learning applied to a network's own internals.
      </DemoP>
      <DemoP>
        The same tension you tune here is the open research problem at scale: the L1 sparsity that
        buys monosemanticity also distorts reconstruction (driving newer variants such as gated, TopK, and JumpReLU
        SAEs), and "feature recovery" is only measurable here because we planted the ground truth. In a real model there is none, so evaluating an SAE is itself hard. It sits alongside
        the other <a href={`${window.__DM_BASE || "../../"}visualize/saliency/`}>explainability</a>{" "}
        tools as the one that targets <i>features</i> rather than inputs or outputs.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Sparse Autoencoders (Superposition)"
      subtitle="Take mixed neurons apart into clear features"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/neural-nets/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each dot is an example: the values of the two neurons. Its color is the hidden feature.","White arrows are the learned units.","The tables show what makes a neuron, or a learned unit, react. One full cell means one clear meaning."],
  tries: [
    { ask: "Can it find the hidden features?",
      set: { "// PRICE OF BEING ACTIVE λ": 0.8, "// UNITS TO LEARN": 8, "// HIDDEN FEATURES": 5 }, do: ["RESET", "1500 STEPS"], after: 700, check: ["FAVORITE SHARE, UNITS > 90", "FAVORITE SHARE, NEURONS < 45"],
      see: "Both neurons react to nearly everything. Each learned unit reacts to exactly one feature.",
      why: "One unit per feature is the cheapest way to describe the examples. Units that are not needed stay silent." },
    { ask: "What happens without the price?",
      set: { "// PRICE OF BEING ACTIVE λ": 0, "// UNITS TO LEARN": 8, "// HIDDEN FEATURES": 5 }, do: ["RESET", "1500 STEPS"], after: 700, check: ["FAVORITE SHARE, UNITS < 80", "REBUILT WITH AN ERROR OF < 0.1"],
      see: "The copy is almost perfect, but the units are as mixed as the neurons.",
      why: "Without a price there are countless ways to copy two numbers. Nothing favors the one that people can read." },
    { ask: "What does the price cost?",
      set: { "// PRICE OF BEING ACTIVE λ": 0.3, "// UNITS TO LEARN": 8, "// HIDDEN FEATURES": 5 }, do: ["RESET", "1500 STEPS"], after: 700, check: ["REBUILT WITH AN ERROR OF > 0.1", "FAVORITE SHARE, UNITS > 75"],
      see: "The error is half as large as at 0.8, but several units still react to two features.",
      why: "The price pulls all values toward zero, so the copy is always a little too small. Newer designs avoid this." },
  ],
  math: [String.raw`f = \text{ReLU}(W_e a + b), \qquad \hat{a} = W_d f, \qquad L = \lVert a - \hat{a} \rVert^2 + \lambda \lVert f \rVert_1`, "a are the neurons, f the learned units and â the copy. λ is the price for the sum of all active units."],
  trap: "Believing that every unit found is a real concept of the network. Check it: change the unit and see whether the behavior changes.",
  say: "Common variants are TopK, gated and JumpReLU autoencoders. Known problems are dead units, features that split into finer ones in larger dictionaries, and the part that cannot be rebuilt.",
};

window.mountDemo(<SparseAutoencoderDemo />);
