// demos/decision-tree.jsx — CART decision-tree boundary builder.
// Real greedy Gini splits in JS; axis-aligned decision regions + depth control.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 440, MAP = 400, MX = 16, MY = 24;
const rand = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const COLORS = ["#60a5fa", "#c084fc", "#34d399"];
function genData(kind, seed, noise, n = 180) {
  const r = rand(seed), R = () => r() * 2 - 1, gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const k = kind === "blobs" ? 3 : 2;
  return Array.from({ length: n }, (_, i) => {
    let x, y, label;
    if (kind === "blobs") { const a = (i % 3) * 2 * Math.PI / 3; x = Math.cos(a) * 0.5 + gauss() * 0.22; y = Math.sin(a) * 0.5 + gauss() * 0.22; label = i % 3; }
    else { x = R(); y = R(); label = kind === "xor" ? ((x > 0.08) === (y > -0.05) ? 0 : 1) : (Math.hypot(x, y) < 0.7 ? 1 : 0); }
    if (r() < noise) label = (label + 1 + Math.floor(r() * (k - 1))) % k;
    return { x, y, label };
  });
}

const LIMIT = 10;
const counts = (pts) => { const m = [0, 0, 0]; for (const p of pts) m[p.label]++; return m; };
const giniOf = (m, n) => 1 - m.reduce((s, q) => s + (q / n) ** 2, 0);
// CART. The tree is grown once to the full depth; a shallower tree is the same tree cut off early,
// because each split depends only on the splits above it.
function build(pts, depth = 0) {
  const m = counts(pts), n = pts.length, node = { label: m.indexOf(Math.max(...m)), n, gini: giniOf(m, n) };
  if (depth >= LIMIT || node.gini === 0 || n < 2) return node;
  let best = null;
  for (const key of ["x", "y"]) {
    const s = [...pts].sort((a, b) => a[key] - b[key]), L = [0, 0, 0], R = [...m];
    for (let i = 1; i < n; i++) {
      L[s[i - 1].label]++; R[s[i - 1].label]--;
      if (s[i][key] === s[i - 1][key]) continue;
      const g = (i * giniOf(L, i) + (n - i) * giniOf(R, n - i)) / n;
      if (!best || g < best.g - 1e-12) best = { g, key, thr: (s[i - 1][key] + s[i][key]) / 2 };
    }
  }
  if (!best) return node;
  node.key = best.key; node.thr = best.thr;
  node.left = build(pts.filter((p) => p[best.key] <= best.thr), depth + 1);
  node.right = build(pts.filter((p) => p[best.key] > best.thr), depth + 1);
  return node;
}
const predict = (t, p, d) => { while (t.key && d-- > 0) t = p[t.key] <= t.thr ? t.left : t.right; return t.label; };
const leaves = (t, d) => (t.key && d > 0 ? leaves(t.left, d - 1) + leaves(t.right, d - 1) : 1);
const accuracy = (t, pts, d) => pts.filter((p) => predict(t, p, d) === p.label).length / pts.length;

function DecisionTreeDemo() {
  const canvasRef = _useRef(null);
  const [dataset, setDataset] = _useState("blobs");
  const [maxDepth, setMaxDepth] = _useState(3);
  const [noise, setNoise] = _useState(0.1);
  const [seed, setSeed] = _useState(1);
  const { data, tree, curve } = _useMemo(() => {
    const data = genData(dataset, seed, noise), test = genData(dataset, 5000 + seed, noise, 1200), tree = build(data);
    return { data, tree, curve: Array.from({ length: LIMIT + 1 }, (_, d) => ({ train: accuracy(tree, data, d), test: accuracy(tree, test, d) })) };
  }, [dataset, noise, seed]);
  const bestDepth = curve.reduce((b, q, d) => (d && q.test > curve[b].test + 1e-9 ? d : b), 1);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); if (!ctx) return;
    ctx.clearRect(0, 0, W, H); ctx.font = "9px JetBrains Mono, monospace";
    const X = (v) => MX + (v + 1) / 2 * MAP, Y = (v) => MY + (1 - v) / 2 * MAP;
    // the regions, one rectangle per leaf, with the cut lines
    const area = (t, d, x0, y0, x1, y1) => {
      if (!t.key || d === 0) { ctx.fillStyle = COLORS[t.label] + "30"; ctx.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); return; }
      const v = t.thr;
      if (t.key === "x") { area(t.left, d - 1, x0, y0, v, y1); area(t.right, d - 1, v, y0, x1, y1); } else { area(t.left, d - 1, x0, y0, x1, v); area(t.right, d - 1, x0, v, x1, y1); }
      ctx.strokeStyle = d === maxDepth ? "#fbbf24" : "rgba(226,232,240,0.55)"; ctx.lineWidth = d === maxDepth ? 2 : 1;
      ctx.beginPath(); if (t.key === "x") { ctx.moveTo(X(v), Y(y0)); ctx.lineTo(X(v), Y(y1)); } else { ctx.moveTo(X(x0), Y(v)); ctx.lineTo(X(x1), Y(v)); } ctx.stroke();
    };
    ctx.save(); ctx.beginPath(); ctx.rect(MX, MY, MAP, MAP); ctx.clip(); area(tree, maxDepth, -1, -1, 1, 1);
    for (const p of data) { const ok = predict(tree, p, maxDepth) === p.label; ctx.fillStyle = COLORS[p.label]; ctx.strokeStyle = ok ? "#050817" : "#fff"; ctx.lineWidth = ok ? 1 : 1.8; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 4, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.restore(); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1; ctx.strokeRect(MX, MY, MAP, MAP);
    ctx.fillStyle = "#cbd5e1"; ctx.fillText("THE PLANE, CUT INTO BOXES (white ring = wrong)", MX, MY - 8);

    // the same tree as questions
    const tx0 = 446, tx1 = W - 12, show = Math.min(maxDepth, 4), dy = 40;
    ctx.fillText("THE SAME TREE AS QUESTIONS" + (maxDepth > show ? " (top 4 levels)" : ""), tx0, MY - 8);
    const place = (t, d, a, b, y, px, py) => {
      const x = (a + b) / 2, leaf = !t.key || d === 0;
      if (px !== undefined) { ctx.strokeStyle = "rgba(148,163,184,0.45)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py + 7); ctx.lineTo(x, y - 7); ctx.stroke(); }
      if (!leaf) { place(t.left, d - 1, a, x, y + dy, x, y); place(t.right, d - 1, x, b, y + dy, x, y); }
      const small = b - a < 44, stop = !t.key || d === 0 && show === maxDepth;
      ctx.textAlign = "center";
      if (stop) { ctx.fillStyle = COLORS[t.label]; ctx.beginPath(); ctx.arc(x, y, small ? 4 : 6, 0, 7); ctx.fill(); }
      else if (leaf) { ctx.fillStyle = "#94a3b8"; ctx.fillText("...", x, y); }
      else { const s = t.key + " > " + t.thr.toFixed(2); if (small) { ctx.fillStyle = "#94a3b8"; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } else { ctx.fillStyle = "#0b1530"; ctx.fillRect(x - 27, y - 8, 54, 15); ctx.strokeStyle = d === show ? "#fbbf24" : "rgba(148,163,184,0.5)"; ctx.strokeRect(x - 27, y - 8, 54, 15); ctx.fillStyle = "#e2e8f0"; ctx.fillText(s, x, y + 3); } }
      ctx.textAlign = "left";
    };
    place(tree, show, tx0, tx1, MY + 16);

    // train against test accuracy, by depth
    const box = [478, 268, W - 14, 400], lo = 0.4, a = window.drawAxes(ctx, box, { x: [0, LIMIT], y: [lo, 1], xTicks: [0, 2, 4, 6, 8, 10], yTicks: [0.4, 0.6, 0.8, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "max depth", yLabel: "ACCURACY AT EVERY DEPTH" });
    for (const [k, col] of [["train", "#94a3b8"], ["test", "#34d399"]]) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); curve.forEach((q, d) => (d ? ctx.lineTo(a.sx(d), a.sy(Math.max(lo, q[k]))) : ctx.moveTo(a.sx(d), a.sy(Math.max(lo, q[k]))))); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.sx(maxDepth), a.sy(Math.max(lo, curve[maxDepth][k])), 4, 0, 7); ctx.fill(); }
    ctx.strokeStyle = "rgba(251,191,36,0.6)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(maxDepth), box[1]); ctx.lineTo(a.sx(maxDepth), box[3]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#94a3b8"; ctx.fillText("training", box[0] + 116, box[3] - 24); ctx.fillStyle = "#34d399"; ctx.fillText("new data", box[0] + 116, box[3] - 11);
  }, [tree, data, curve, maxDepth]);

  const stage = <canvas ref={canvasRef} style={{ width: "100%", maxWidth: W, borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DATASET" value={dataset} onChange={setDataset}
        options={[{ value: "blobs", label: "Blobs" }, { value: "xor", label: "XOR" }, { value: "circles", label: "Circles" }]}
        help="The class shape. Trees split one axis at a time, so they nail XOR but only staircase-approximate the smooth circular boundary." />
      <Slider label="// MAX DEPTH" min={1} max={10} value={maxDepth} onChange={setMaxDepth} tone="violet"
        help="How many times the tree may keep splitting. Deeper trees fit finer detail and push training accuracy toward 100%, straight into overfitting." />
      <Slider label="// WRONG LABELS" min={0} max={0.3} step={0.05} value={noise} onChange={setNoise}
        help="The share of points whose label is simply wrong. A deep tree builds a box around each of them." />
      <DemoButton onClick={() => setSeed((s) => s + 1)} primary>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LEAVES" value={leaves(tree, maxDepth)} />
        <StatReadout label="BEST DEPTH" value={bestDepth} accent="#fbbf24" />
        <StatReadout label="TRAINING ACCURACY" value={(curve[maxDepth].train * 100).toFixed(0) + "%"} accent="#94a3b8" />
        <StatReadout label="ACCURACY ON NEW DATA" value={(curve[maxDepth].test * 100).toFixed(0) + "%"} accent="#34d399" />
      </div>
      <Legend items={COLORS.slice(0, dataset === "blobs" ? 3 : 2).map((c, i) => ({ color: c, label: "CLASS " + i }))} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>Regions are axis-aligned. That is the whole story of a tree.</div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A decision tree splits the feature space one axis-aligned cut at a time,
        always choosing the split that most reduces <b>Gini impurity</b>, meaning the
        one that best separates the classes. This is real CART, built greedily in the
        browser. The shaded rectangles are the regions it carves, each labeled by the
        majority class of the training points that land in it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Raise <b>max depth</b> and the boundary turns into a staircase of ever
          smaller boxes. Train accuracy climbs toward 100% as the tree memorizes
          individual points.
        </DemoLI>
        <DemoLI>
          Trees handle <b>XOR</b> well once they are a few levels deep, because the true
          boundary is axis-aligned.
        </DemoLI>
        <DemoLI>
          They approximate <b>circles</b> with a jagged staircase, because every
          boundary must be horizontal or vertical.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That last limitation is exactly why we ensemble many trees into random forests
        and gradient boosting.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Decision trees are the building block of the most dependable workhorses in
        tabular ML. <b>Random forests</b> and gradient-boosted trees (XGBoost,
        LightGBM) routinely win on structured, business-style data where deep nets
        struggle. The greedy "pick the split that most reduces impurity" rule you are
        watching is the same idea whether the impurity is Gini or entropy.
      </DemoP>
      <DemoP>
        Trees are also prized for <b>interpretability</b>, since every prediction is a
        readable chain of if/else rules, which matters in regulated domains like
        credit and healthcare. The overfitting-with-depth on screen is exactly why we
        do three things:
      </DemoP>
      <DemoUL>
        <DemoLI>Prune the tree after growing it.</DemoLI>
        <DemoLI>Cap depth and minimum samples per leaf.</DemoLI>
        <DemoLI>
          Above all <i>ensemble</i>. Averaging many decorrelated trees, or
          sequentially correcting their residuals, keeps the accuracy while taming the
          variance.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Decision Tree"
      subtitle="A tree asks one yes or no question at a time. Watch it carve up the plane, and see when it starts to learn mistakes."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/supervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: the plane cut into boxes, one color per predicted class. The amber cut is the first one. Points with a white ring are wrong. Right: the same tree as questions, and the accuracy at every depth.",
  tries: [
    { ask: "One label in ten is wrong. Let the tree grow to depth 10.",
      set: { "// MAX DEPTH": 10 }, do: [], after: 400, check: ["TRAINING ACCURACY > 97%", "ACCURACY ON NEW DATA < 85%"],
      see: "Training accuracy is near 100% and accuracy on new data falls. Thin boxes appear around single points.",
      why: "The tree has learned the wrong labels by heart. The green line in the chart peaks much earlier." },
    { ask: "Take the checkerboard pattern (XOR) at depth 1.",
      set: { "// DATASET": "XOR", "// MAX DEPTH": 1 }, do: [], after: 400, check: ["ACCURACY ON NEW DATA < 65%"],
      see: "Barely better than guessing. The first cut achieves almost nothing.",
      why: "No single cut separates the classes, only two together do. CART looks one step ahead, so it chooses the first cut nearly blindly." },
    { ask: "Now circles without wrong labels. How deep must it go?",
      set: { "// DATASET": "Circles", "// WRONG LABELS": 0, "// MAX DEPTH": 4 }, do: [], after: 400, check: ["ACCURACY ON NEW DATA > 85%"],
      see: "Depth 4 or more, and the round border turns into stairs.",
      why: "Each cut uses one feature, so every border is horizontal or vertical. A curve takes many cuts, and that is where averaging many trees helps." },
  ],
  math: [String.raw`G=1-\sum_k p_k^2,\qquad \text{pick the split that minimizes}\ \tfrac{n_L}{n}G_L+\tfrac{n_R}{n}G_R`, "Gini impurity is the chance that two points drawn from the box have different classes. 0 means the box is pure."],
  trap: "Scaling the features for a tree. It changes nothing, since a split only uses the order of the values. Another trap: importance scores based on impurity favor features with many distinct values.",
  say: "A decision tree splits greedily on the feature and threshold that reduce impurity most. It needs no scaling, handles interactions and is easy to explain. A single tree has high variance, so I limit depth or prune, and in practice I use random forests or boosting.",
};

window.mountDemo(<DecisionTreeDemo />);
