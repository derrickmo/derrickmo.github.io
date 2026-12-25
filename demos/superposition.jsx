// demos/superposition.jsx — Anthropic's toy model of superposition. A linear
// model with more features (F) than dimensions (D=2) is trained to reconstruct
// sparse inputs weighted by feature importance. As sparsity rises the model
// packs MORE features than it has dimensions by tolerating interference -
// important features get near-orthogonal directions, others share or are
// dropped. Real tied-weight gradient descent on the toy objective; the emergent
// W geometry (antipodal pairs, polygons) and the W^T W interference matrix are
// exactly the Anthropic result. The phenomenon that sparse autoencoders undo.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, SPARSE = [0, 0.3, 0.5, 0.7, 0.8, 0.9, 0.95, 0.98], VIOLET = "#c084fc", NAMES = ["dog", "red", "loud", "fast", "cold", "old", "far", "sad", "new"];
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// F features have to pass through 2 numbers: h = W x, then x' = max(0, W^T h + b). One Adam step on 64 examples.
function newRun(F, seed) { const r = window.repeatableRandom(seed), P = 3 * F, p = new Float64Array(P); for (let i = 0; i < 2 * F; i++) p[i] = 0.5 * gauss(r); return { F, r, p, m: new Float64Array(P), v: new Float64Array(P), n: 0, loss: [] }; }
function step(q, sparse, decay) {
  const { F, r, p } = q, P = 3 * F, g = new Float64Array(P); let loss = 0; q.n++;
  for (let k = 0; k < 64; k++) { const x = new Float64Array(F).map(() => (r() < sparse ? 0 : r())); let h0 = 0, h1 = 0, b0 = 0, b1 = 0; for (let i = 0; i < F; i++) { h0 += p[i] * x[i]; h1 += p[F + i] * x[i]; } const e = new Float64Array(F); for (let i = 0; i < F; i++) { const o = h0 * p[i] + h1 * p[F + i] + p[2 * F + i], y = Math.max(0, o), w = decay ** i; loss += w * (y - x[i]) ** 2; if (o > 0) { e[i] = 2 * w * (y - x[i]); b0 += e[i] * p[i]; b1 += e[i] * p[F + i]; } } for (let i = 0; i < F; i++) { g[i] += e[i] * h0 + b0 * x[i]; g[F + i] += e[i] * h1 + b1 * x[i]; g[2 * F + i] += e[i]; } }
  const c1 = 1 - 0.9 ** q.n, c2 = 1 - 0.999 ** q.n; for (let i = 0; i < P; i++) { const d = g[i] / 64; q.m[i] = 0.9 * q.m[i] + 0.1 * d; q.v[i] = 0.999 * q.v[i] + 0.001 * d * d; p[i] -= 0.03 * q.m[i] / c1 / (Math.sqrt(q.v[i] / c2) + 1e-8); } q.loss.push(loss / 64);
}
const sizes = (q) => Array.from({ length: q.F }, (_, i) => Math.hypot(q.p[i], q.p[q.F + i])), stored = (q) => sizes(q).filter((v) => v > 0.5).length;

function SuperpositionDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [F, setF] = _useState(5);
  const [sparse, setSparse] = _useState(0.9);
  const [decay, setDecay] = _useState(0.9);
  const [seed, setSeed] = _useState(1);
  const [running, setRunning] = _useState(false);
  const [scan, setScan] = _useState(null);
  const [, setTick] = _useState(0);
  const key = [F, sparse, decay, seed].join("/"); if (!run.current || run.current.key !== key) { run.current = newRun(F, seed); run.current.key = key; }
  const q = run.current, L = sizes(q), dot = (i, j) => q.p[i] * q.p[j] + q.p[F + i] * q.p[F + j], mix = Math.max(0, ...L.map((l, i) => (l > 0.5 ? L.reduce((s, m, j) => (j !== i && m > 0.5 ? s + dot(i, j) ** 2 : s), 0) : 0))), go = (n) => { for (let i = 0; i < n; i++) step(run.current, sparse, decay); setTick((v) => v + 1); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); }, hue = (i) => `hsl(${(i * 360 / F + 210) % 360},75%,68%)`;
    const cx = 186, cy = 206, R = 112; write("WHERE EACH FEATURE POINTS IN THE TWO NEURONS", 0, 11); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 170, cy); ctx.lineTo(cx + 170, cy); ctx.moveTo(cx, cy - 170); ctx.lineTo(cx, cy + 170); ctx.stroke(); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.setLineDash([]); write("neuron 1", cx + 172, cy - 6, undefined, undefined, "right"); write("neuron 2", cx + 6, cy - 162);
    L.forEach((l, i) => { const x = cx + q.p[i] * R, y = cy - q.p[F + i] * R, on = l > 0.5; ctx.strokeStyle = hue(i); ctx.globalAlpha = on ? 1 : 0.35; ctx.lineWidth = on ? 3 : 1.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = hue(i); ctx.beginPath(); ctx.arc(x, y, on ? 5 : 3, 0, 7); ctx.fill(); if (on) write(NAMES[i], cx + q.p[i] * (R + 24) / l * Math.max(1, l), cy - q.p[F + i] * (R + 24) / l * Math.max(1, l) + 4, hue(i), "600 12px JetBrains Mono, monospace", "center"); ctx.globalAlpha = 1; });
    const cell = Math.min(30, 200 / F), x0 = 452, y0 = 34; write("WHAT COMES OUT (COLUMN) WHEN ONE GOES IN (ROW)", 400, 11); for (let i = 0; i < F; i++) { write(NAMES[i], x0 - 6, y0 + i * cell + cell / 2 + 3, hue(i), undefined, "right"); for (let j = 0; j < F; j++) { const v = dot(i, j), a = Math.min(1, Math.abs(v)); ctx.fillStyle = v >= 0 ? `rgba(52,211,153,${a})` : `rgba(248,113,113,${a})`; ctx.fillRect(x0 + j * cell, y0 + i * cell, cell - 2, cell - 2); } } write("green on the diagonal: stored", x0, y0 + F * cell + 12); write("other colors: mixed up with another one", x0, y0 + F * cell + 25);
    write("FEATURES STORED, FOR EVERY SPARSITY", 400, 294); const a = window.drawAxes(ctx, [432, 308, W - 8, H - 26], { x: [0, 1], y: [0, F], xTicks: [0, 0.25, 0.5, 0.75, 1], xFmt: (v) => v * 100 + "%", yTicks: [0, 2, F], xLabel: "how rare the features are" }); ctx.strokeStyle = "#94a3b8"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(432, a.sy(2)); ctx.lineTo(W - 8, a.sy(2)); ctx.stroke(); ctx.setLineDash([]); if (scan && scan.key === F + "/" + decay) { ctx.strokeStyle = VIOLET; ctx.lineWidth = 2.2; ctx.beginPath(); scan.v.forEach((v, i) => ctx.lineTo(a.sx(SPARSE[i]), a.sy(v))); ctx.stroke(); scan.v.forEach((v, i) => { ctx.fillStyle = VIOLET; ctx.beginPath(); ctx.arc(a.sx(SPARSE[i]), a.sy(v), 3.6, 0, 7); ctx.fill(); }); } else write("press Compare", 576, 350, "#94a3b8", "11px JetBrains Mono, monospace", "center"); if (q.n > 50) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(sparse), a.sy(stored(q)), 5, 0, 7); ctx.fill(); }
    if (!q.n) write("not trained yet", cx, 404, "#fbbf24", "600 12px JetBrains Mono, monospace", "center");
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer(), loop = (t) => { const k = Math.min(20, due(t, 250)); if (k) go(k); if (run.current.n >= 3000) setRunning(false); else raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);
  const compare = () => setScan({ key: F + "/" + decay, v: SPARSE.map((s) => [1, 2, 3].reduce((a, k) => { const t = newRun(F, k); for (let i = 0; i < 700; i++) step(t, s, decay); return a + stored(t) / 3; }, 0)) });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(800); }}>800 STEPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// FEATURES TO STORE" min={3} max={9} step={1} value={F} onChange={(v) => { setRunning(false); setF(v); }} help="Things the network should remember, with only two neurons." />
      <Slider label="// HOW RARE THEY ARE" min={0} max={0.98} step={0.02} value={sparse} onChange={(v) => { setRunning(false); setSparse(v); }} tone="violet" help="Chance that a feature is absent in an example. At 0 all of them are always present." />
      <Slider label="// IMPORTANCE OF THE NEXT ONE" min={0.5} max={1} step={0.05} value={decay} onChange={(v) => { setRunning(false); setDecay(v); }} tone="violet" help="1: all are equally important. 0.5: each counts half as much as the one before." />
      <DemoButton onClick={compare}>COMPARE ALL SPARSITIES</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FEATURES STORED" value={q.n ? stored(q) + " of " + F : "—"} accent={VIOLET} />
        <StatReadout label="NEURONS" value="2" />
        <StatReadout label="STRONGEST MIX-UP" value={q.n ? mix.toFixed(2) : "—"} accent={mix > 0.1 ? "#fbbf24" : "#34d399"} />
        <StatReadout label="STEPS" value={q.n} />
      </div>
      <Legend items={[{ color: "#34d399", label: "comes out too" }, { color: "#f87171", label: "is pushed down" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A network knows many more things than it has neurons. How can that work? This tiny model
        has to pass up to nine features through only <b>two</b> neurons and get them back.
      </DemoP>
      <DemoUL>
        <DemoLI>
          If all features are always present, it stores only <b>two</b>, one for each direction,
          and gives up the rest.
        </DemoLI>
        <DemoLI>
          If they are <b>rare</b>, it stores more than two. Their directions then overlap, but
          they seldom appear together, so the mix-up rarely matters.
        </DemoLI>
        <DemoLI>
          They spread out as evenly as possible: as pairs, a triangle or a pentagon.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This is <b>superposition</b>. It explains why single neurons in real networks often react
        to several unrelated things: a neuron is not a feature, features are directions. That
        makes networks hard to read, and it is the reason why sparse autoencoders were
        developed.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Superposition reframed interpretability: if features don't align with neurons, you can't read a
        model off its neurons one at a time. Anthropic's toy model (reproduced here) showed the effect is real and predictable, driven by sparsity and importance, and it is why the field
        pivoted to
        <a href={`${window.__DM_BASE || "../../"}visualize/sparse-autoencoder/`}> dictionary learning</a> to
        recover the underlying features, and why <a href={`${window.__DM_BASE || "../../"}visualize/probing-classifier/`}>probes</a>{" "}
        and <a href={`${window.__DM_BASE || "../../"}visualize/activation-patching/`}>patching</a> have to reckon
        with distributed representations.
      </DemoP>
      <DemoP>
        The practical upshot reaches past interpretability: superposition is closely tied to why models can
        be compressed (quantized, pruned) without falling apart, and to the geometry of embedding spaces in
        general. The honest scope note is that this is a <i>toy</i>. Real models add nonlinearity, attention and far higher
        dimension, but the core mechanism it isolates (sparse features sharing a cramped space,
        traded off by importance) is one of the most load-bearing ideas in modern mechanistic interpretability.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Toy Model of Superposition"
      subtitle="How two neurons can store five things"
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
  read: ["Each arrow is a feature. Its direction shows which neurons it uses.","The table: a feature goes in (row), and the colors show what comes out.","The chart below shows how many features are stored for every sparsity."],
  tries: [
    { ask: "How many fit if all are always there?",
      set: { "// FEATURES TO STORE": 5, "// HOW RARE THEY ARE": 0, "// IMPORTANCE OF THE NEXT ONE": 0.9 }, do: ["RESET", "800 STEPS"], after: 600, check: ["FEATURES STORED has 2 of", "STRONGEST MIX-UP < 0.1"],
      see: "Two arrows at a right angle, for the two most important features. The others are given up.",
      why: "Two neurons have two independent directions. A third feature would constantly disturb the first two." },
    { ask: "And if they are rare?",
      set: { "// FEATURES TO STORE": 5, "// HOW RARE THEY ARE": 0.9, "// IMPORTANCE OF THE NEXT ONE": 0.9 }, do: ["RESET", "800 STEPS", "COMPARE ALL SPARSITIES"], after: 1500, check: ["FEATURES STORED > 3"],
      see: "More arrows than neurons, spread out evenly. The table shows the price: many features get mixed up.",
      why: "Usually only one feature is present, so the mix-up seldom hurts. Negative values are cut off at zero, which removes most of it." },
    { ask: "Which shape do four features take?",
      set: { "// FEATURES TO STORE": 4, "// HOW RARE THEY ARE": 0.9, "// IMPORTANCE OF THE NEXT ONE": 0.9 }, do: ["RESET", "800 STEPS"], after: 700, check: ["FEATURES STORED has 4 of"],
      see: "Two pairs of opposite arrows, like a cross.",
      why: "Opposite features push each other below zero, and that is cut off. So a pair shares one direction almost without harm." },
  ],
  math: [String.raw`h = W x, \qquad x' = \text{ReLU}\big(W^{\top} h + b\big), \qquad L = \sum_i I_i\,(x_i - x'_i)^2`, "W has one column per feature, and h are the two neurons. The table shows WᵀW. I is the importance of each feature."],
  trap: "Looking at the strongest examples of a neuron and giving it a name. Weaker examples often show quite different things.",
  say: "This is the toy model of superposition (Elhage and others, 2022). In high dimensions, there are exponentially many nearly orthogonal directions. Sparse autoencoders try to undo the packing.",
};

window.mountDemo(<SuperpositionDemo />);
