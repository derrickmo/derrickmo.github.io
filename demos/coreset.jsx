// demos/coreset.jsx — coresets for k-means: a tiny weighted subset that
// reproduces the full-data clustering.
//
// A coreset is a small, weighted set of points S such that the clustering cost
// of ANY candidate centroids on S approximates the cost on the full data. Train
// on S (cheap) and you get nearly the same answer as training on everything.
// Two ways to pick S of size m:
//   uniform     : sample uniformly, weight w_i = N/m.
//   importance  : "lightweight coreset" (Bachem et al.) — sample with prob
//                 q_i = 1/2N + 1/2 · d(x_i,μ)² / Σ d(·,μ)², weight w_i = 1/(m·q_i).
// Importance sampling spends its budget on the informative outskirts (high
// squared distance from the mean), so the weighted k-means it produces tracks
// the full solution far better than uniform at the same tiny size.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, N = 800, K = 4, DRAWS = 40, SIZES = [8, 12, 16, 24, 32, 48, 64, 96], GREEN = "#34d399";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const RULES = { uniform: { label: "Pure chance", color: "#f87171" }, weighted: { label: "By importance", color: "#c084fc" } };
// x, y, spread, share
const SHAPES = { rare: { label: "One rare group", c: [[0.22, 0.32, 0.05, 0.42], [0.42, 0.68, 0.05, 0.4], [0.62, 0.3, 0.05, 0.15], [0.92, 0.88, 0.02, 0.03]] }, even: { label: "Equal groups", c: [[0.25, 0.28, 0.06, 0.25], [0.3, 0.75, 0.06, 0.25], [0.7, 0.28, 0.06, 0.25], [0.75, 0.75, 0.06, 0.25]] } };
const costOf = (X, c) => X.reduce((s, p) => s + Math.min(...c.map((q) => d2(p, q))), 0);
// k-means for points with weights: the best of four careful starts.
function cluster(X, w, r) {
  let best = null, low = Infinity; for (let t = 0; t < 4; t++) { let c = [X[(r() * X.length) | 0]]; while (c.length < K) { const ds = X.map((p, i) => w[i] * Math.min(...c.map((q) => d2(p, q)))); let u = r() * ds.reduce((a, b) => a + b, 0), i = 0; for (; i < X.length - 1 && (u -= ds[i]) > 0; i++); c.push(X[i]); }
    for (let it = 0; it < 15; it++) { const s = c.map(() => [0, 0, 0]); X.forEach((p, i) => { let b = 0; c.forEach((q, j) => { if (d2(p, q) < d2(p, c[b])) b = j; }); s[b][0] += w[i] * p[0]; s[b][1] += w[i] * p[1]; s[b][2] += w[i]; }); c = c.map((q, j) => (s[j][2] ? [s[j][0] / s[j][2], s[j][1] / s[j][2]] : q)); } const v = X.reduce((s, p, i) => s + w[i] * Math.min(...c.map((q) => d2(p, q))), 0); if (v < low) { low = v; best = c; } } return best;
}
function makeSet(shape, seed) { const r = window.repeatableRandom(seed + 3), C = SHAPES[shape].c, P = Array.from({ length: N }, () => { let u = r(); const c = C.find((q) => (u -= q[3]) <= 0) || C[0]; return [c[0] + c[2] * gauss(r), c[1] + c[2] * gauss(r)]; }), full = cluster(P, P.map(() => 1), r), mean = [0, 1].map((i) => P.reduce((s, p) => s + p[i], 0) / N), far = P.map((p) => d2(p, mean)), S = far.reduce((a, b) => a + b, 0), q = far.map((v) => 0.5 / N + 0.5 * v / S); let a = 0; return { P, full, cost: costOf(P, full), q, sum: q.map((v) => (a += v)) }; }
function pickSet(d, rule, m, r) { if (rule === "uniform") { const i = Array.from({ length: m }, () => (r() * N) | 0); return { i, w: i.map(() => N / m) }; } const i = Array.from({ length: m }, () => { const u = r() * d.sum[N - 1]; return Math.max(0, d.sum.findIndex((c) => c >= u)); }); return { i, w: i.map((k) => 1 / (m * d.q[k])) }; }
const solve = (d, s, r) => { const c = cluster(s.i.map((k) => d.P[k]), s.w, r); return { c, ratio: costOf(d.P, c) / d.cost }; };

function CoresetDemo() {
  const canvasRef = _useRef(null);
  const [shape, setShape] = _useState("rare");
  const [rule, setRule] = _useState("uniform");
  const [m, setM] = _useState(3);
  const [draw, setDraw] = _useState(1);
  const [seed] = _useState(1);
  const d = _useMemo(() => makeSet(shape, seed), [shape, seed]), one = _useMemo(() => { const r = window.repeatableRandom(draw * 7 + m), s = pickSet(d, rule, SIZES[m], r); return { s, ...solve(d, s, r) }; }, [d, rule, m, draw]);
  const all = _useMemo(() => Object.fromEntries(Object.keys(RULES).map((k) => [k, SIZES.map((size) => { const r = window.repeatableRandom(size); return Array.from({ length: DRAWS }, () => solve(d, pickSet(d, k, size, r), r).ratio).sort((a, b) => a - b); })])), [d]), bad = all[rule][m].filter((v) => v > 1.5).length / DRAWS;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 392, X = (p) => p[0] * S, Y = (p) => 20 + (1 - p[1]) * S, col = RULES[rule].color; ctx.fillStyle = "rgba(148,163,184,0.05)"; ctx.fillRect(0, 20, S, S); write(`${SIZES[m]} OF 800 POINTS. BIGGER DOTS STAND FOR MORE POINTS`, 0, 11); for (const p of d.P) { ctx.fillStyle = "rgba(148,163,184,0.4)"; ctx.fillRect(X(p) - 1, Y(p) - 1, 2, 2); }
    one.s.i.forEach((k, j) => { const p = d.P[k]; ctx.fillStyle = col; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(X(p), Y(p), 1.5 + 1.1 * Math.sqrt(one.s.w[j] * SIZES[m] / 100), 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; d.full.forEach((p) => { ctx.strokeStyle = GREEN; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(X(p), Y(p), 11, 0, 7); ctx.stroke(); }); one.c.forEach((p) => { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.6; ctx.beginPath(); for (const q of [1, -1]) { ctx.moveTo(X(p) - 6, Y(p) - 6 * q); ctx.lineTo(X(p) + 6, Y(p) + 6 * q); } ctx.stroke(); });
    const lift = (v) => Math.log(Math.min(6, Math.max(1, v))) / Math.log(6); write("40 DRAWS PER SIZE: COST AGAINST ALL POINTS", 424, 11); const a = window.drawAxes(ctx, [458, 28, W - 8, 350], { x: [-0.6, SIZES.length - 0.4], y: [0, 1], xTicks: SIZES.map((_, i) => i), xFmt: (i) => SIZES[i], yTicks: [1, 1.5, 2, 3, 6].map(lift), yFmt: (v) => (v > 0.99 ? "6×+" : Math.round(10 * Math.exp(v * Math.log(6))) / 10 + "×"), xLabel: "points kept" });
    for (const [q, k] of Object.keys(RULES).entries()) SIZES.forEach((_, i) => all[k][i].forEach((v, j) => { ctx.fillStyle = RULES[k].color; ctx.globalAlpha = k === rule ? 0.6 : 0.14; ctx.beginPath(); ctx.arc(a.sx(i + (q ? 0.18 : -0.18)) + (j % 5 - 2) * 1.6, a.sy(lift(v)), 2.4, 0, 7); ctx.fill(); })); ctx.globalAlpha = 1; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1.2; ctx.strokeRect(a.sx(m - 0.46), 26, a.sx(m + 0.46) - a.sx(m - 0.46), 326); write("1× is as good as the full data", 458, 396); write(`${Math.round(bad * 100)}% of the draws are bad (over 1.5×)`, 424, 418, bad > 0.05 ? "#f87171" : GREEN, "600 11px JetBrains Mono, monospace");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// HOW POINTS ARE CHOSEN" value={rule} onChange={setRule} options={Object.entries(RULES).map(([value, o]) => ({ value, label: o.label }))} help="By importance: points far from the center are chosen more often and then count less." />
      <Slider label="// SIZE OF THE SMALL SET" min={0} max={SIZES.length - 1} step={1} value={m} onChange={setM} help={`Now ${SIZES[m]} points. The steps are ${SIZES.join(", ")}.`} />
      <SegmentedControl label="// DATA" value={shape} onChange={setShape} options={Object.entries(SHAPES).map(([value, o]) => ({ value, label: o.label }))} />
      <DemoButton onClick={() => setDraw((v) => v + 1)} primary>DRAW AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="POINTS KEPT" value={SIZES[m]} accent="#60a5fa" />
        <StatReadout label="COST AGAINST ALL POINTS" value={one.ratio.toFixed(2) + "×"} accent={one.ratio < 1.2 ? GREEN : "#f87171"} />
        <StatReadout label="BAD DRAWS, PURE CHANCE" value={Math.round(100 * all.uniform[m].filter((v) => v > 1.5).length / DRAWS) + "%"} accent={RULES.uniform.color} />
        <StatReadout label="BAD DRAWS, BY IMPORTANCE" value={Math.round(100 * all.weighted[m].filter((v) => v > 1.5).length / DRAWS) + "%"} accent={RULES.weighted.color} />
      </div>
      <Legend items={[{ color: GREEN, label: "centers from all points" }, { color: "#fff", label: "centers from the small set" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Clustering a billion points is slow. A <b>coreset</b> is a small set of points with
        weights that gives nearly the same result. The work is then done on a few hundred
        points instead of all of them.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A set chosen by <b>pure chance</b> often misses small groups. Then their center is
          simply not found.
        </DemoLI>
        <DemoLI>
          Choosing <b>by importance</b> prefers points that would cost much if they were
          forgotten, such as those far away from the rest.
        </DemoLI>
        <DemoLI>
          To stay fair, points that are chosen more often get a <b>smaller weight</b>. So the
          small set still stands for the whole.
        </DemoLI>
      </DemoUL>
      <DemoP>
        On average both can look fine. The difference lies in the <b>bad draws</b>, and in
        practice you draw only once. If all groups are equally large, importance brings
        nothing.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Coresets are a pillar of data-centric and scalable ML: provably small
        summaries that let you run clustering, regression, or SVM training on
        millions of points by working on a weighted thousand. The same importance /
        sensitivity-sampling idea underlies modern <i>data selection</i> and dataset
        pruning for training large models, and it's a cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/active-learning/`} style={{ color: "#a855f7" }}>active learning</a>. Both ask "which few examples actually matter?" It also connects to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kmeans/`} style={{ color: "#a855f7" }}>k-means</a>,
        the model being summarized here.
      </DemoP>
      <DemoP>
        Caveats: coreset guarantees are problem-specific. A coreset for k-means is not automatically one for a different objective, and the weights are
        essential (drop them and the estimate is biased). Sampling with replacement
        can pick duplicates; real constructions add structure (D²-sampling, sensitivity
        bounds) for worst-case (1±ε) guarantees. And like all subsampling, a coreset
        can't recover signal carried by the points it never saw. It preserves the objective you targeted, not arbitrary downstream questions.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Coresets"
      subtitle="A few well chosen points can stand for a big dataset"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Gray: all 800 points. Bright dots: the small set. Bigger dots stand for more points.","Green circles: the centers from all points. White crosses: the centers from the small set.","Right: 40 draws for every size. Higher means worse."],
  tries: [
    { ask: "What goes wrong with pure chance?",
      set: { "// HOW POINTS ARE CHOSEN": "Pure chance", "// SIZE OF THE SMALL SET": 3, "// DATA": "One rare group" }, do: [], after: 700, check: ["BAD DRAWS, PURE CHANCE > 35"],
      see: "The small group in the corner has a circle but no cross. About half of the draws are bad.",
      why: "The group holds 3% of the points. Among 24 random points there is often none of them." },
    { ask: "Does importance help?",
      set: { "// HOW POINTS ARE CHOSEN": "By importance", "// SIZE OF THE SMALL SET": 3, "// DATA": "One rare group" }, do: [], after: 700, check: ["BAD DRAWS, BY IMPORTANCE < 20", "COST AGAINST ALL POINTS < 1.5"],
      see: "All four groups are found. Only about one draw in ten is bad.",
      why: "Points far from the center are chosen more often. To be fair, each of them then counts less." },
    { ask: "Is it always worth it?",
      set: { "// HOW POINTS ARE CHOSEN": "Pure chance", "// SIZE OF THE SMALL SET": 3, "// DATA": "Equal groups" }, do: [], after: 700, check: ["BAD DRAWS, PURE CHANCE < 15"],
      see: "Pure chance is almost as good.",
      why: "No group is easy to miss. Clever sampling protects against rare things. Without them, simple is fine." },
  ],
  math: [String.raw`\Big|\sum_{x \in S} w_x\, d(x, C)^2 - \sum_{x \in X} d(x, C)^2\Big| \le \varepsilon \sum_{x \in X} d(x, C)^2, \qquad w_x = \frac{1}{m\, q(x)}`, "S is the small set with m points, X all points, and q the chance of being chosen. The cost must be nearly right for every choice of centers C, not only for the best."],
  trap: "Judging a method by its average draw. The mean can look fine although one draw in ten loses a whole group.",
  say: "The needed size depends on the number of centers and the error, not on the number of points. Coresets can be merged, so they work for streams and on many machines.",
};

window.mountDemo(<CoresetDemo />);
