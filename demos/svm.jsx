// demos/svm.jsx — support vector machines: the max-margin boundary and the
// kernel trick. Solved in the browser by dual coordinate descent.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 440, H = 440, SC = 130;
const cx = W / 2, cy = H / 2;
const px = (x) => cx + x * SC, py = (y) => cy - y * SC;
const ix = (sx) => (sx - cx) / SC, iy = (sy) => (cy - sy) / SC;
let rand;   // made on first use, because the helper lives in another file: the same points for every C and gamma
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

function genData(kind, n = 70) {
  rand ||= window.repeatableRandom();
  rand.restart();
  const pts = [];
  if (kind === "linear") {
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; pts.push({ x: s * 0.55 + gauss() * 0.28, y: s * 0.35 + gauss() * 0.32, label: s }); }
  } else if (kind === "circular") {
    for (let i = 0; i < n; i++) {
      if (i % 2) { const a = rand() * 2 * Math.PI, r = 0.35 * Math.abs(gauss()) * 0.6 + 0.15; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, label: 1 }); }
      else { const a = rand() * 2 * Math.PI, r = 1.0 + gauss() * 0.09; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, label: -1 }); }
    }
  } else { // xor
    for (let i = 0; i < n; i++) { const qx = i % 2 ? 0.6 : -0.6, qy = (i >> 1) % 2 ? 0.6 : -0.6; pts.push({ x: qx + gauss() * 0.22, y: qy + gauss() * 0.22, label: qx * qy > 0 ? 1 : -1 }); }
  }
  return pts;
}

function kernel(a, b, type, gamma) {
  if (type === "linear") return a.x * b.x + a.y * b.y + 1;
  const dx = a.x - b.x, dy = a.y - b.y; return Math.exp(-gamma * (dx * dx + dy * dy));
}

// Solves min ½‖w‖² + C·Σ hinge exactly, one dual weight at a time (dual coordinate descent).
// beta_i = alpha_i * y_i, with 0 <= alpha_i <= C. The linear kernel carries the bias in its + 1.
function train(pts, type, gamma, C) {
  const n = pts.length, K = pts.map((a) => pts.map((b) => kernel(a, b, type, gamma))), alpha = new Array(n).fill(0), g = new Array(n).fill(0);
  for (let sweep = 0; sweep < 3000; sweep++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const next = Math.max(0, Math.min(C, alpha[i] - (pts[i].label * g[i] - 1) / K[i][i])), d = next - alpha[i];
      if (Math.abs(d) < 1e-9) continue;
      alpha[i] = next; moved = Math.max(moved, Math.abs(d)); for (let j = 0; j < n; j++) g[j] += d * pts[i].label * K[i][j];
    }
    if (moved < 1e-5) break;
  }
  const beta = pts.map((p, j) => alpha[j] * p.label);
  // Support vectors sit on the margin or inside it. Counting every point the solver ever touched
  // gave far too many, because early steps update nearly everything.
  const f = pts.map((p) => pts.reduce((s, q, j) => (beta[j] ? s + beta[j] * kernel(q, p, type, gamma) : s), 0));
  // width of the corridor in data units; for the linear kernel w = sum of beta * x
  let wx = 0, wy = 0; pts.forEach((p, j) => { wx += beta[j] * p.x; wy += beta[j] * p.y; });
  return { beta, sv: pts.map((p, i) => p.label * f[i] < 1.005), inside: pts.filter((p, i) => p.label * f[i] < 0.995).length, width: type === "linear" ? 2 / Math.hypot(wx, wy) : null };
}

function SVMDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const dataRef = _useRef(genData("linear"));
  const modelRef = _useRef(null);
  const [dataset, setDataset] = _useState("linear");
  const [type, setType] = _useState("linear");
  const [gamma, setGamma] = _useState(2.5);
  const [C, setC] = _useState(5);
  const [stats, setStats] = _useState({ sv: 0, acc: 0 });

  function decide(p) {
    const m = modelRef.current; if (!m) return 0;
    const pts = dataRef.current; let s = 0;
    for (let j = 0; j < pts.length; j++) if (m.beta[j]) s += m.beta[j] * kernel(pts[j], p, type, gamma);
    return s;
  }

  function fit() {
    modelRef.current = train(dataRef.current, type, gamma, C);
    const pts = dataRef.current; let correct = 0;
    for (const p of pts) if (Math.sign(decide(p)) === p.label) correct++;
    setStats({ width: modelRef.current.width, inside: modelRef.current.inside, sv: modelRef.current.sv.filter(Boolean).length, acc: Math.round(100 * correct / pts.length) });
    draw();
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pts = dataRef.current, m = modelRef.current;

    // decision field
    if (m) {
      const f = (sx, sy) => decide({ x: ix(sx), y: iy(sy) });
      window.paintField(ctx, 0, 0, W, H, (sx, sy) => -Math.max(-1, Math.min(1, f(sx, sy))), { step: 8 });
      ctx.strokeStyle = "rgba(226,232,240,0.55)"; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
      window.strokeLevel(ctx, 0, 0, W, H, f, 1, 8); window.strokeLevel(ctx, 0, 0, W, H, f, -1, 8);
      ctx.setLineDash([]); ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 2.2; window.strokeLevel(ctx, 0, 0, W, H, f, 0, 8);
    }

    // points
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j], isSV = m && m.sv[j];
      ctx.beginPath(); ctx.arc(px(p.x), py(p.y), isSV ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = p.label > 0 ? "#60a5fa" : "#c084fc"; ctx.fill();
      if (isSV) { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.stroke(); }
    }
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    fit();
  }, []);
  _useEffect(() => { modelRef.current = null; dataRef.current = genData(dataset); fit(); /* eslint-disable-next-line */ }, [dataset]);
  _useEffect(() => { fit(); /* eslint-disable-next-line */ }, [type, gamma, C]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DATASET" value={dataset} onChange={setDataset}
        options={[{ value: "linear", label: "Linear" }, { value: "circular", label: "Circular" }, { value: "xor", label: "XOR" }]}
        help="The shape of the two classes. 'Linear' is separable by a straight line; 'Circular' and 'XOR' are not, so they need a kernel." />
      <SegmentedControl label="// KERNEL" value={type} onChange={setType}
        options={[{ value: "linear", label: "Linear" }, { value: "rbf", label: "RBF" }]}
        help="How similarity is measured. Linear = straight boundary; RBF measures closeness in a higher-dimensional space, letting the boundary curve around each class." />
      {type === "rbf" && <Slider label="// GAMMA (RBF width)" min={0.3} max={8} step={0.1} value={gamma} onChange={setGamma} tone="violet"
        help="How local the RBF similarity is. Low = smooth, broad influence per point; high = tight, wiggly boundary that can memorize (overfit)." />}
      <Slider label="// C (soft-margin)" min={0.2} max={20} step={0.2} value={C} onChange={setC}
        help="Regularization strength. Small C = wide, forgiving margin that tolerates misclassifications; large C = narrow margin that fits the training points hard." />
      <DemoButton onClick={() => { rand.next(); dataRef.current = genData(dataset); fit(); }} primary>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="MARGIN WIDTH" value={stats.width ? stats.width.toFixed(2) : "curved"} accent="#34d399" />
        <StatReadout label="INSIDE THE MARGIN" value={stats.inside || 0} accent="#f87171" />
        <StatReadout label="SUPPORT VECTORS" value={stats.sv} accent="#fbbf24" />
        <StatReadout label="TRAINING ACCURACY" value={stats.acc + "%"} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "CLASS +1" }, { color: "#c084fc", label: "CLASS -1" }, { color: "#fbbf24", label: "SUPPORT VECTOR" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An SVM does not just find <i>a</i> separating line. It finds the one with the
        widest <b>margin</b>, the empty corridor between the classes, shown by the
        faint inner lines.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Only the points touching that corridor, the{" "}
          <span style={{ color: "#fbbf24" }}>support vectors</span> (ringed), define
          the boundary. Everything else could move freely without changing it.
        </DemoLI>
        <DemoLI>
          The <b>C</b> slider trades margin width against misclassification. Small C
          gives a wide, forgiving margin; large C gives a narrow, strict fit.
        </DemoLI>
        <DemoLI>
          Switch the dataset to <b>Circular</b> or <b>XOR</b> and a straight line
          cannot win.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Flip the <b>kernel</b> to <b>RBF</b> and the boundary curves to wrap each
        class. That is the <b>kernel trick</b>: measuring similarity in a
        higher-dimensional space without ever computing the coordinates. <b>Gamma</b>{" "}
        sets how local that similarity is, so crank it up and watch the model start
        to memorize. It is solved exactly each time you move a slider.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        SVMs were the dominant classifier before deep learning and remain a go-to for
        small and medium tabular datasets, text categorization and bioinformatics,
        where they are fast, robust and need little tuning. Two ideas you are
        touching here outlast the algorithm itself:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Max-margin</b> thinking, preferring the solution with the most breathing
          room, underpins modern generalization theory.
        </DemoLI>
        <DemoLI>
          The <b>kernel trick</b>, computing similarity in a high-dimensional space
          without ever visiting it, reappears all over ML.
        </DemoLI>
        <DemoLI>
          That similarity function is a direct ancestor of dot-product{" "}
          <i>attention</i>. Both score how related two points are and weight by it.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The <b>C</b> knob is your first hands-on encounter with the bias-variance
        tradeoff via regularization, the same dial as weight decay or dropout
        strength on every neural network. Learn to read a margin and a kernel
        boundary and a lot of "modern" AI stops looking unfamiliar.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="SVM: Margins and Kernels"
      subtitle="Find the widest corridor between two classes, then bend it with a kernel."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/supervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The white line is the boundary and the dashed lines mark the corridor around it. Points with an amber ring are support vectors: they sit on the edge of the corridor or inside it, and they alone fix the boundary.",
  tries: [
    { ask: "Allow more mistakes: C = 0.2. What happens to the corridor?",
      set: { "// C (soft-margin)": 0.2 }, do: [], after: 500, check: ["MARGIN WIDTH > 0.6"],
      see: "It gets much wider, and more points lie inside it.",
      why: "A small C makes violations cheap. The model prefers a wide, stable corridor to getting each point right." },
    { ask: "Now C = 20.",
      set: { "// C (soft-margin)": 20 }, do: [], after: 500, check: ["SUPPORT VECTORS < 15"],
      see: "The corridor shrinks and rests on fewer points.",
      why: "Violations are now expensive. The boundary depends on a handful of points, so one mislabeled point can move it a lot." },
    { ask: "Take a ring around a center. Can a straight line do it?",
      set: { "// DATASET": "Circular" }, do: [], after: 600, check: ["TRAINING ACCURACY < 80%"],
      see: "No. Change the kernel to RBF and the boundary becomes a circle.",
      why: "RBF compares points by closeness, which acts like adding extra dimensions. In that space a flat boundary separates the ring, and here it looks curved." },
  ],
  math: [String.raw`\min_w\ \tfrac12\|w\|^2+C\sum_i\max(0,\,1-y_i f(x_i))`, "A small w means a wide corridor, since its width is 2/‖w‖. C sets the price of points that are inside it or on the wrong side."],
  trap: "Mixing up the direction of C. Large C means less regularization. The same is true in scikit-learn's logistic regression.",
  say: "An SVM looks for the boundary with the largest margin, and only the support vectors matter. The kernel trick replaces dot products with a similarity, which gives curved boundaries without computing the extra features. Training scales poorly beyond some tens of thousands of points.",
};

window.mountDemo(<SVMDemo />);
