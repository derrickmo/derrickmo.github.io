// demos/active-learning.jsx — active learning vs random labeling.
//
// Labels are expensive; which points should you pay to label? Two learners draw
// from the same unlabeled pool: ACTIVE uses uncertainty sampling (label the point
// closest to its current decision boundary), RANDOM labels a random point. Both
// fit a real logistic-regression boundary (gradient descent) on their growing
// labeled set each round, and we race their accuracy as labels accumulate. Active
// reaches high accuracy with far fewer labels — the core promise of active
// learning — because boundary-straddling points are the most informative.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, MOST = 42, RUNS = 12, POOL = 240, BLUE = "#60a5fa", VIOLET = "#c084fc", GREEN = "#34d399";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, sigmoid = (v) => 1 / (1 + Math.exp(-v));
const RULES = { unsure: { label: "Most unsure", color: "#fbbf24" }, random: { label: "Random", color: "#94a3b8" }, sure: { label: "Most sure", color: "#f87171" } };
// Two classes with a curved border. Points close to it can belong to either.
const point = (r, mix) => { const x = [2.4 * (2 * r() - 1), 2 * (2 * r() - 1)]; return { x, y: x[1] < 0.6 * x[0] * x[0] - 0.9 + mix * gauss(r) ? 1 : 0 }; };
const feat = (x) => [1, x[0], x[1], x[0] * x[0], x[1] * x[1], x[0] * x[1]], score = (w, x) => feat(x).reduce((s, v, i) => s + v * w[i], 0);
function fitModel(L) { let w = new Array(6).fill(0); for (let it = 0; it < 150; it++) { const g = w.map((v) => 0.01 * v); for (const p of L) { const f = feat(p.x), e = sigmoid(score(w, p.x)) - p.y; f.forEach((v, i) => { g[i] += e * v; }); } w = w.map((v, i) => v - 1.2 / Math.max(2, L.length) * g[i]); } return w; }
function race(rule, seed, mix) {
  const r = window.repeatableRandom(seed), pool = Array.from({ length: POOL }, () => point(r, mix)), test = Array.from({ length: 400 }, () => point(r, mix)), L = [pool.find((p) => p.y === 1), pool.find((p) => p.y === 0)], steps = [];
  while (L.length <= MOST) { const w = fitModel(L), left = pool.filter((p) => !L.includes(p)), s = (p) => Math.abs(score(w, p.x)), next = rule === "random" ? left[(r() * left.length) | 0] : left.reduce((a, b) => ((rule === "unsure" ? s(b) < s(a) : s(b) > s(a)) ? b : a)); steps.push({ w, n: L.length, acc: test.filter((p) => (score(w, p.x) > 0) === !!p.y).length / test.length, next }); L.push(next); } return { pool, L, steps };
}

function ActiveLearningDemo() {
  const canvasRef = _useRef(null);
  const [rule, setRule] = _useState("unsure");
  const [n, setN] = _useState(12);
  const [mix, setMix] = _useState(0.15);
  const [seed, setSeed] = _useState(1);
  const [running, setRunning] = _useState(false);
  const one = _useMemo(() => race(rule, seed, mix), [rule, seed, mix]), now = one.steps[n - 2], mean = _useMemo(() => Object.fromEntries(Object.keys(RULES).map((k) => { const all = Array.from({ length: RUNS }, (_, i) => race(k, i + 1, mix).steps); return [k, all[0].map((_, i) => all.reduce((s, a) => s + a[i].acc, 0) / RUNS)]; })), [mix]), goal = Math.min(0.92, Math.max(...mean.random) - 0.01), need = (k) => { const i = mean[k].findIndex((v) => v >= goal); return i < 0 ? "over " + MOST : i + 2; };
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (n < MOST) setN(n + 1); else setRunning(false); }, 220); return () => clearTimeout(t); }, [running, n]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 396, HH = 330, X = (v) => (v + 2.4) / 4.8 * S, Y = (v) => 20 + (2 - v) / 4 * HH; write("PALE: NO LABEL YET. BRIGHT: LABELED. SHADING: WHAT THE MODEL BELIEVES", 0, 11); for (let i = 0; i < 44; i++) for (let j = 0; j < 36; j++) { const p = sigmoid(score(now.w, [-2.4 + 4.8 * (i + 0.5) / 44, 2 - 4 * (j + 0.5) / 36])); ctx.fillStyle = p > 0.5 ? `rgba(192,132,252,${0.05 + 0.3 * (p - 0.5)})` : `rgba(96,165,250,${0.05 + 0.3 * (0.5 - p)})`; ctx.fillRect(i * S / 44, 20 + j * HH / 36, S / 44 + 0.5, HH / 36 + 0.5); }
    const L = new Set(one.L.slice(0, n)); for (const p of one.pool) { const on = L.has(p); ctx.fillStyle = on ? (p.y ? VIOLET : BLUE) : "rgba(203,213,225,0.32)"; ctx.beginPath(); ctx.arc(X(p.x[0]), Y(p.x[1]), on ? 5 : 2.4, 0, 7); ctx.fill(); if (on) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2; ctx.stroke(); } } ctx.strokeStyle = RULES[rule].color; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(X(now.next.x[0]), Y(now.next.x[1]), 10, 0, 7); ctx.stroke();
    write("ring: the next question", 0, 366, RULES[rule].color); write(`This run: ${pct(now.acc)} right with ${n} labels`, 0, 392, "#e2e8f0", "600 12px JetBrains Mono, monospace");
    write("RIGHT ON NEW POINTS, AVERAGE OF 12 RUNS", 430, 11); const a = window.drawAxes(ctx, [466, 26, W - 8, 260], { x: [2, MOST], y: [0.4, 1], xTicks: [2, 10, 20, 30, 42], yTicks: [0.4, 0.6, 0.8, 1], yFmt: pct, xLabel: "labels" }); for (const k of Object.keys(RULES)) { ctx.strokeStyle = RULES[k].color; ctx.globalAlpha = k === rule ? 1 : 0.5; ctx.lineWidth = k === rule ? 2.6 : 1.5; ctx.beginPath(); mean[k].forEach((v, i) => ctx.lineTo(a.sx(i + 2), a.sy(v))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = RULES[rule].color; ctx.beginPath(); ctx.arc(a.sx(n), a.sy(mean[rule][n - 2]), 5.5, 0, 7); ctx.fill();
    write(`LABELS NEEDED FOR ${pct(goal)}`, 430, 306); Object.keys(RULES).forEach((k, i) => { const y = 318 + i * 28, v = need(k), q = typeof v === "number" ? v : MOST; write(RULES[k].label, 430, y + 14, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(510, y, 150, 19); ctx.fillStyle = RULES[k].color; ctx.fillRect(510, y, 150 * q / MOST, 19); write(v, 666, y + 14, "#e2e8f0", "600 11px JetBrains Mono, monospace"); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <DemoButton onClick={() => { if (!running && n >= MOST) setN(2); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "ASK FOR MORE LABELS"}</DemoButton>
      <SegmentedControl label="// WHICH POINT TO ASK ABOUT" value={rule} onChange={setRule} options={Object.entries(RULES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// LABELS SO FAR" min={2} max={MOST} step={1} value={n} onChange={(v) => { setRunning(false); setN(v); }} />
      <Slider label="// HOW MUCH THE CLASSES MIX" min={0} max={1.2} step={0.05} value={mix} onChange={setMix} tone="violet" help="Near the border, points can belong to either class. A large value makes the border itself unclear." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="THIS RULE, ON AVERAGE" value={Math.round(mean[rule][n - 2] * 100) + "%"} accent={RULES[rule].color} />
        <StatReadout label="RANDOM, ON AVERAGE" value={Math.round(mean.random[n - 2] * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="LABELS NEEDED, MOST UNSURE" value={need("unsure")} accent={RULES.unsure.color} />
        <StatReadout label="LABELS NEEDED, RANDOM" value={need("random")} accent="#94a3b8" />
      </div>
      <Legend items={Object.values(RULES).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Data is often cheap, but labels are not. A doctor has to look at every X-ray. In{" "}
        <b>active learning</b>, the model chooses which example it wants to have labeled next.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The simplest rule: ask about the point at which the model is <b>most unsure</b>. It
          lies close to the border between the classes.
        </DemoLI>
        <DemoLI>
          Labels deep inside a class only confirm what the model already <b>believes</b>.
        </DemoLI>
        <DemoLI>
          After every label the model is trained again, and the border moves a little.
        </DemoLI>
      </DemoUL>
      <DemoP>
        If the classes mix strongly, the points at the border are partly luck. Then the rule
        spends its questions on answers that teach little. And the labeled set is no longer a
        fair sample, so keep a random test set aside.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Active learning is the heart of data-centric ML: improve the model by
        improving <i>which</i> data gets labeled, not the architecture. Uncertainty
        sampling shown here is the simplest acquisition function; others score by
        margin, entropy, expected model change, or query-by-committee disagreement.
        It is the engine behind efficient annotation pipelines and human-in-the-loop
        labeling, and it connects to the same boundary-confidence signal you tune in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/svm/`} style={{ color: "#a855f7" }}>SVM</a>{" "}
        margins and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>.
      </DemoP>
      <DemoP>The caveats the demo hints at:</DemoP>
      <DemoUL>
        <DemoLI>
          Greedy uncertainty sampling in a batch can pick many near-identical points,
          so real systems add diversity and coverage terms.
        </DemoLI>
        <DemoLI>It can chase outliers or mislabeled points.</DemoLI>
        <DemoLI>
          The chosen labels are no longer i.i.d., which biases naive evaluation. Done
          well it slashes labeling cost; done naively it can underperform plain
          random, which is why acquisition-function design is its own small field.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Active Learning"
      subtitle="Let the model choose what it wants to learn next"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Pale points have no label yet. Bright ones have been labeled.","The ring marks the next question. The shading shows what the model believes.","Right: how good each rule is on average, and how many labels it needs."],
  tries: [
    { ask: "Does asking about doubtful points help?",
      set: { "// WHICH POINT TO ASK ABOUT": "Most unsure", "// LABELS SO FAR": 42, "// HOW MUCH THE CLASSES MIX": 0.15 }, do: [], after: 900, check: ["LABELS NEEDED, MOST UNSURE < 21", "LABELS NEEDED, RANDOM > 21"],
      see: "The labeled points line up along the border. The rule needs about a quarter fewer labels than chance.",
      why: "Points near the border decide where it runs. Points far away only confirm what is known." },
    { ask: "What if it asks where it is sure?",
      set: { "// WHICH POINT TO ASK ABOUT": "Most sure", "// LABELS SO FAR": 42, "// HOW MUCH THE CLASSES MIX": 0.15 }, do: [], after: 900, check: ["THIS RULE, ON AVERAGE < 85", "RANDOM, ON AVERAGE > 90"],
      see: "All questions go to the outer corners. After 42 labels it is far behind chance.",
      why: "The answers bring no news. This is why the choice of the points matters more than their number." },
    { ask: "When does the trick fail?",
      set: { "// WHICH POINT TO ASK ABOUT": "Most unsure", "// LABELS SO FAR": 20, "// HOW MUCH THE CLASSES MIX": 1 }, do: [], after: 900, check: ["LABELS NEEDED, MOST UNSURE > 30"],
      see: "Chance is now just as good, or better.",
      why: "Near the border the labels themselves are partly luck. The model keeps asking questions that have no clear answer." },
  ],
  math: [String.raw`x^* = \arg\max_{x \in U} H\big(p(y \mid x)\big), \qquad H(p) = -\sum_y p_y \log p_y`, "From the unlabeled points U, take the one with the largest entropy H, which is the largest doubt. With two classes, this is the point closest to 50%."],
  trap: "Measuring the model on the points it chose itself. They are all hard ones. Keep a separate random test set.",
  say: "Uncertainty sampling is the baseline. In batches, choose points that are also different from each other. At the very start, random points are often better, because the model does not yet know what it does not know.",
};

window.mountDemo(<ActiveLearningDemo />);
