// demos/knn.jsx — k-Nearest Neighbors decision-boundary explorer.
// Real kNN vote over a grid; click to add points; watch k trade jagged vs smooth.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 440, MAP = 400, MX = 14, MY = 26;
let rand;   // made on first use, because the helper lives in another file: the same points for every k, so only k changes
const COLORS = ["#60a5fa", "#c084fc", "#34d399"];
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

function genData(kind, n = 90) {
  rand ||= window.repeatableRandom();
  rand.restart(); const pts = []; const R = () => rand() * 2 - 1;
  for (let i = 0; i < n; i++) {
    let x, y, label;
    if (kind === "blobs") { const c = i % 3, a = c * 2 * Math.PI / 3; x = Math.cos(a) * 0.45 + gauss() * 0.27; y = Math.sin(a) * 0.45 + gauss() * 0.27; label = c; }
    else if (kind === "moons") { const arm = i % 2, t = rand() * Math.PI; x = ((arm ? 1 - Math.cos(t) : Math.cos(t)) - 0.5) * 0.6; y = (arm ? -Math.sin(t) + 0.25 : Math.sin(t) - 0.25) * 0.75; x += gauss() * 0.13; y += gauss() * 0.13; label = arm; }
    else { x = R(); y = R(); label = (x > 0) === (y > 0) ? 0 : 1; } // xor
    pts.push({ x, y, label });
  }
  return pts;
}

function classify(pts, x, y, k, metric) {
  const m = votes(pts, x, y, k, metric); return m.indexOf(Math.max(...m));
}
function ranked(pts, x, y, metric) {
  return pts.map(p => ({ p, l: p.label, dist: metric === "manhattan" ? Math.abs(p.x - x) + Math.abs(p.y - y) : (p.x - x) ** 2 + (p.y - y) ** 2 })).sort((a, b) => a.dist - b.dist);
}
function votes(pts, x, y, k, metric) { const m = [0, 0, 0]; for (const q of ranked(pts, x, y, metric).slice(0, k)) m[q.l]++; return m; }
// Leave-one-out accuracy for every k at once: sort each point's neighbors, then count votes as k grows.
const KMAX = 40;
function looCurve(pts, metric) {
  const ok = new Array(KMAX + 1).fill(0), fit = new Array(KMAX + 1).fill(0);
  for (const p of pts) {
    const near = ranked(pts, p.x, p.y, metric), rest = near.filter((q) => q.p !== p), m = [0, 0, 0], t = [0, 0, 0];
    for (let k = 1; k <= KMAX && k <= rest.length; k++) { m[rest[k - 1].l]++; t[near[k - 1].l]++; if (m.indexOf(Math.max(...m)) === p.label) ok[k]++; if (t.indexOf(Math.max(...t)) === p.label) fit[k]++; }
  }
  return { loo: ok.map((v) => v / pts.length), fit: fit.map((v) => v / pts.length) };
}

function KnnDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const dataRef = _useRef(genData("blobs"));
  const [dataset, setDataset] = _useState("blobs");
  const [k, setK] = _useState(5);
  const [metric, setMetric] = _useState("euclidean");
  const [cls, setCls] = _useState(0);
  const [acc, setAcc] = _useState({ loo: 0, fit: 0, best: 1 });
  const hoverRef = _useRef([0.05, 0.1]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pts = dataRef.current, X = (v) => MX + (v + 1) / 2 * MAP, Y = (v) => MY + (1 - v) / 2 * MAP;
    // each class in proportion to its votes, so a split vote looks mixed
    const RGB = [[34, 66, 128], [92, 52, 132], [20, 96, 72]];
    window.paintRGB(ctx, MX, MY, MAP, MAP, (px, py) => {
      const v = votes(pts, px / MAP * 2 - 1, 1 - py / MAP * 2, k, metric), w = v.indexOf(Math.max(...v)), t = 0.25 + 0.75 * v[w] / k;
      return RGB[w].map((q) => 8 + (q - 8) * t);
    }, 6);
    const [hx, hy] = hoverRef.current, near = ranked(pts, hx, hy, metric).slice(0, k), won = classify(pts, hx, hy, k, metric);
    ctx.lineWidth = 1.2; for (const q of near) { ctx.strokeStyle = COLORS[q.l]; ctx.beginPath(); ctx.moveTo(X(hx), Y(hy)); ctx.lineTo(X(q.p.x), Y(q.p.y)); ctx.stroke(); }
    ctx.save(); ctx.beginPath(); ctx.rect(MX, MY, MAP, MAP); ctx.clip();
    for (const p of pts) { ctx.fillStyle = COLORS[p.label]; ctx.strokeStyle = "#050817"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 4, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = "#fff"; ctx.strokeStyle = COLORS[won]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(hx), Y(hy), 6, 0, 7); ctx.fill(); ctx.stroke();
    ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1"; ctx.fillText("MOVE THE MOUSE TO SEE WHO VOTES, CLICK TO ADD A POINT", MX, MY - 9);

    // the vote at the white dot
    const v = votes(pts, hx, hy, k, metric), VX = 460;
    ctx.fillText("VOTES AT THE WHITE DOT", VX, MY - 9);
    v.slice(0, dataset === "blobs" ? 3 : 2).forEach((n, i) => { const yy = MY + 8 + i * 22; ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.fillRect(VX, yy, 190, 14); ctx.fillStyle = COLORS[i]; ctx.fillRect(VX, yy, 190 * n / k, 14); ctx.fillStyle = "#e2e8f0"; ctx.fillText(String(n), VX + 198, yy + 10); });

    const cur = looCurve(pts, metric), best = cur.loo.indexOf(Math.max(...cur.loo.slice(1))), box = [474, 150, 684, 408], lo = 0.5;
    const a = window.drawAxes(ctx, box, { x: [1, KMAX], y: [lo, 1], xTicks: [1, 10, 20, 30, 40], yTicks: [0.5, 0.6, 0.7, 0.8, 0.9, 1], yFmt: (q) => Math.round(q * 100) + "%", xLabel: "k", yLabel: "ACCURACY FOR EVERY k" });
    for (const [key, col] of [["fit", "#94a3b8"], ["loo", "#34d399"]]) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 1; i <= KMAX; i++) { const yy = a.sy(Math.max(lo, cur[key][i])); i > 1 ? ctx.lineTo(a.sx(i), yy) : ctx.moveTo(a.sx(i), yy); } ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.sx(k), a.sy(Math.max(lo, cur[key][k])), 4, 0, 7); ctx.fill(); }
    ctx.fillStyle = "#94a3b8"; ctx.fillText("points it has stored", box[0] + 8, box[3] - 24); ctx.fillStyle = "#34d399"; ctx.fillText("points held back", box[0] + 8, box[3] - 10);
    setAcc((q) => (q.loo === cur.loo[k] && q.fit === cur.fit[k] && q.best === best ? q : { loo: cur.loo[k], fit: cur.fit[k], best }));
  }

  const where = (e) => {
    const r = canvasRef.current.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height;
    const x = (px - MX) / MAP * 2 - 1, y = 1 - (py - MY) / MAP * 2; return Math.abs(x) <= 1 && Math.abs(y) <= 1 ? [x, y] : null;
  };
  function onMove(e) { const p = where(e); if (p) { hoverRef.current = p; draw(); } }
  function onDown(e) { const p = where(e); if (p) { dataRef.current.push({ x: p[0], y: p[1], label: cls }); draw(); } }
  function reseed() { rand.next(); dataRef.current = genData(dataset); draw(); }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { draw(); }, [k, metric]);
  _useEffect(() => { dataRef.current = genData(dataset); draw(); }, [dataset]);

  const classCount = dataset === "blobs" ? 3 : 2;
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} style={{ touchAction: "none", cursor: "crosshair", maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DATASET" value={dataset} onChange={setDataset}
        options={[{ value: "blobs", label: "Blobs" }, { value: "moons", label: "Moons" }, { value: "xor", label: "XOR" }]}
        help="The shape of the classes. Blobs are easy; moons and XOR are non-linear, so a straight-line classifier fails but local neighbor-voting still works." />
      <Slider label="// NEIGHBORS (k)" min={1} max={40} value={k} onChange={setK} tone="violet"
        help="How many nearest points vote on each label. k=1 hugs every point (jagged, overfits noise); larger k smooths the boundary (more bias). The core bias-variance dial." />
      <SegmentedControl label="// DISTANCE" value={metric} onChange={setMetric}
        options={[{ value: "euclidean", label: "Euclidean" }, { value: "manhattan", label: "Manhattan" }]}
        help="How 'nearest' is measured. Euclidean is straight-line distance; Manhattan sums per-axis distances and tends toward axis-aligned boundaries." />
      <SegmentedControl label="// ADD-POINT CLASS" value={cls} onChange={setCls}
        options={COLORS.slice(0, classCount).map((c, i) => ({ value: i, label: "Class " + i }))}
        help="Which class label the points you click on the canvas get. Drop a few and watch the decision regions redraw instantly." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={reseed} primary>NEW DATA</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ACCURACY, HELD BACK" value={(acc.loo * 100).toFixed(0) + "%"} accent="#34d399" />
        <StatReadout label="ACCURACY, STORED" value={(acc.fit * 100).toFixed(0) + "%"} accent="#94a3b8" />
        <StatReadout label="BEST k" value={acc.best} accent="#fbbf24" />
      </div>
      <Legend items={COLORS.slice(0, classCount).map((c, i) => ({ color: c, label: "CLASS " + i }))} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>Click the canvas to drop a point of the selected class.</div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        k-Nearest Neighbors is the simplest classifier there is. To label a point,
        find its <i>k</i> closest training examples and take a majority vote. There
        is no training: the data <i>is</i> the model. The shaded regions show how
        every point in the plane would be classified for the current <b>k</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          At <b>k = 1</b> the boundary is jagged and wraps tightly around every
          point. Low bias, high variance, so it overfits and noisy points create
          little islands.
        </DemoLI>
        <DemoLI>
          Crank <b>k</b> up and the boundary smooths out and the islands dissolve.
          Higher bias, lower variance, until very large k washes the classes together.
        </DemoLI>
        <DemoLI>
          The leave-one-out accuracy readout is a quick honest score. Click to add
          points and watch the regions redraw instantly.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        kNN is the textbook lazy, instance-based learner, and its core idea drives a
        surprising amount of modern AI. Semantic <b>vector search</b> and RAG are kNN
        at scale: embed everything, then retrieve the k closest vectors. Recommenders
        ("users like you"), de-duplication and few-shot example selection all do the
        same nearest-neighbor lookup over learned embeddings.
      </DemoP>
      <DemoP>It also crystallizes two ideas you reuse everywhere:</DemoP>
      <DemoUL>
        <DemoLI>
          The bias-variance tradeoff as a single knob, k.
        </DemoLI>
        <DemoLI>
          The <b>curse of dimensionality</b>, where distances grow meaningless as
          dimensions pile up.
        </DemoLI>
        <DemoLI>
          That second one is why production kNN runs over compact learned embeddings
          with approximate nearest-neighbor indexes such as HNSW and IVF, trading a
          little accuracy for huge speed.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="k-Nearest Neighbors"
      subtitle="No training at all: ask the nearest neighbors. Choose how many of them get a vote."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/supervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The color shows which class would win the vote at each spot, darker where the vote is close. Move the mouse to see which neighbors vote. The chart shows the accuracy for every k.",
  tries: [
    { ask: "Set k to 1. How good is it on the points it has stored?",
      set: { "// NEIGHBORS (k)": 1 }, do: [], after: 400, check: ["ACCURACY, STORED > 99%", "ACCURACY, HELD BACK < 90%"],
      see: "Perfect, 100%. On points held back it is clearly worse, and small islands appear on the map.",
      why: "Each stored point is its own nearest neighbor, so it always votes for itself. That number tells you nothing." },
    { ask: "Raise k to 15. What happens to the islands?",
      set: { "// NEIGHBORS (k)": 15 }, do: [], after: 400, check: ["ACCURACY, HELD BACK > 80%"],
      see: "They disappear, the border gets smooth, and accuracy on held-back points goes up.",
      why: "One odd point can no longer decide alone. You trade variance for bias." },
    { ask: "Try the moons with k = 40.",
      set: { "// DATASET": "Moons", "// NEIGHBORS (k)": 40 }, do: [], after: 500, check: ["ACCURACY, HELD BACK < 95", "BEST k < 20"],
      see: "The curved border flattens and accuracy drops from its best value.",
      why: "With 90 points, 40 neighbors reach far into the other class. When k gets close to n, everything is assigned to the larger class." },
  ],
  math: [String.raw`\hat y(x)=\text{majority}\{y_i: x_i\in N_k(x)\}`, "Take the k stored points closest to x and let them vote. There is no training step."],
  trap: "Forgetting to scale the features. If one is in thousands and another between 0 and 1, distance only sees the first.",
  say: "k-NN stores the data and lets the nearest points vote. Small k has high variance, large k high bias, and I choose it by cross-validation. Prediction is slow and it suffers in high dimensions, where all distances become similar. The same idea with an approximate index is vector search.",
};

window.mountDemo(<KnnDemo />);
