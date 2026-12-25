// demos/label-noise.jsx — training under label noise + memorization.
//
// Flip a fraction of the TRAINING labels, then fit a real 2->10->1 MLP (gradient
// descent) and evaluate on a clean held-out test set. Two accuracies tell the
// story: accuracy on the (noisy) training labels vs accuracy on the true test
// labels. Early on the model fits the real cluster structure; with enough epochs
// it starts memorizing the flipped points — the boundary warps around them, train
// accuracy on noisy labels climbs, and TRUE test accuracy falls. The gap between
// them is memorization, and the dip motivates early stopping / robust training.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, N = 160, HID = 32, SCALE = 4, LAST = 600, BLUE = "#60a5fa", VIOLET = "#c084fc", GREEN = "#34d399", RED = "#f87171", AMBER = "#fbbf24";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, sigmoid = (v) => 1 / (1 + Math.exp(-v));
const spot = (r, y) => [(y ? 0.55 : -0.55) + 0.42 * gauss(r), (y ? 0.25 : -0.25) + 0.5 * gauss(r)];
function newRun(noise, seed, drop) { const r = window.repeatableRandom(seed), all = Array.from({ length: N }, (_, i) => { const y = i % 2, flip = r() < noise; return { x: spot(r, y), y, label: flip ? 1 - y : y }; }), T = Array.from({ length: 800 }, (_, i) => ({ x: spot(r, i % 2), y: i % 2 })), D = all.filter((_, i) => !drop.has(i)); return { all, D, T, net: window.tinyNet([2, HID, HID, 1], window.repeatableRandom(seed + 50), { leaky: true }), n: 0, hist: [] }; }
const out = (m, x) => m.net.run([x[0] * SCALE, x[1] * SCALE])[0];
function grade(m) { return { train: m.D.filter((d) => (out(m, d.x) > 0) === !!d.label).length / m.D.length, test: m.T.filter((d) => (out(m, d.x) > 0) === !!d.y).length / m.T.length }; }
function pass(m) { for (let b = 0; b < 2; b++) { let c = 0; for (let i = b; i < m.D.length; i += 2) { const d = m.D[i]; m.net.back([sigmoid(out(m, d.x)) - d.label]); c++; } m.net.step(0.01, c); } m.n++; if (m.n % 5 === 0 || m.n < 5) { const g = grade(m); m.hist.push([m.n, g.train, g.test]); } }

function LabelNoiseDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [noise, setNoise] = _useState(0.2);
  const [seed, setSeed] = _useState(2);
  const [drop, setDrop] = _useState([]);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  const key = noise + "/" + seed + "/" + drop.join(); if (!run.current || run.current.key !== key) { run.current = newRun(noise, seed, new Set(drop)); run.current.key = key; }
  const m = run.current, g = grade(m), flipped = m.all.filter((d) => d.label !== d.y), k = Math.max(1, Math.round(noise * N)), doubt = m.all.map((d, i) => ({ i, d, s: Math.abs(sigmoid(out(m, d.x)) - d.label) })).filter((v) => !drop.includes(v.i)).sort((a, b) => b.s - a.s).slice(0, k), caught = doubt.filter((v) => v.d.label !== v.d.y).length, best = m.hist.reduce((a, b) => (b[2] > a[2] ? b : a), [0, 0, 0]), go = (n) => { for (let i = 0; i < n && run.current.n < LAST; i++) pass(run.current); setTick((v) => v + 1); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 392, G = 56, c = S / G, X = (p) => (p[0] + 1.8) / 3.6 * S, Y = (p) => 20 + (1.8 - p[1]) / 3.6 * S; write("SHADING: WHAT THE NETWORK BELIEVES. RED RINGS: WRONG LABELS", 0, 11); for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const p = sigmoid(out(m, [-1.8 + 3.6 * (i + 0.5) / G, 1.8 - 3.6 * (j + 0.5) / G])); ctx.fillStyle = p > 0.5 ? `rgba(192,132,252,${0.08 + 0.45 * (p - 0.5)})` : `rgba(96,165,250,${0.08 + 0.45 * (0.5 - p)})`; ctx.fillRect(i * c, 20 + j * c, c + 0.5, c + 0.5); }
    ctx.save(); ctx.beginPath(); ctx.rect(0, 20, S, S); ctx.clip(); m.all.forEach((d, i) => { const x = X(d.x), y = Y(d.x), gone = drop.includes(i); ctx.fillStyle = d.label ? VIOLET : BLUE; ctx.globalAlpha = gone ? 0.15 : 1; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1; if (d.label !== d.y && !gone) { ctx.strokeStyle = RED; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke(); } }); if (m.n) for (const { d } of doubt) { ctx.strokeStyle = AMBER; ctx.lineWidth = 1.4; ctx.strokeRect(X(d.x) - 9.5, Y(d.x) - 9.5, 19, 19); } ctx.restore();
    write("RIGHT ANSWERS WHILE IT TRAINS", 424, 11); const n = Math.max(100, m.n), a = window.drawAxes(ctx, [460, 28, W - 8, 270], { x: [0, n], y: [0.5, 1], xTicks: window.niceTicks(0, n, 4), yTicks: [0.5, 0.6, 0.7, 0.8, 0.9, 1], yFmt: pct, xLabel: "passes" }); for (const [q, col] of [[1, AMBER], [2, GREEN]]) { ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); m.hist.forEach((h) => ctx.lineTo(a.sx(h[0]), a.sy(Math.max(0.5, h[q])))); ctx.stroke(); } if (best[0]) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(best[0]), a.sy(best[2]), 4.5, 0, 7); ctx.fill(); write("best", a.sx(best[0]) + 8, a.sy(best[2]) - 6, "#fff"); }
    write(`THE ${k} LABELS THE NETWORK DOUBTS MOST (YELLOW BOXES)`, 424, 318); for (let i = 0; i < k; i++) { const v = doubt[i]; ctx.fillStyle = m.n && v ? (v.d.label !== v.d.y ? RED : "rgba(148,163,184,0.35)") : "rgba(148,163,184,0.12)"; ctx.fillRect(424 + (i % 24) * 12, 328 + ((i / 24) | 0) * 14, 10, 12); } if (m.n) write(`${caught} of them are really wrong (red)`, 424, 392, "#e2e8f0", "600 11px JetBrains Mono, monospace");
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer(), loop = (t) => { const c = Math.min(6, due(t, 60)); if (c) go(c); if (run.current.n >= LAST) setRunning(false); else raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(30); }}>30 PASSES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(300); }}>300 PASSES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setDrop([]); setSeed((v) => v + 1); }} tone="violet">NEW DATA</DemoButton>
      </div>
      <Slider label="// WRONG LABELS" min={0} max={0.4} step={0.05} value={noise} onChange={(v) => { setRunning(false); setDrop([]); setNoise(v); }} help="Share of the training labels that are flipped. The test labels are always right." />
      <DemoButton disabled={!m.n || drop.length > 0} onClick={() => { setRunning(false); setDrop(doubt.map((v) => v.i)); }}>REMOVE THE DOUBTFUL ONES, START OVER</DemoButton>
      {drop.length > 0 && <DemoButton onClick={() => { setRunning(false); setDrop([]); }}>BRING ALL POINTS BACK</DemoButton>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT ON CLEAN TEST DATA" value={m.n ? Math.round(g.test * 100) + "%" : "—"} accent={GREEN} />
        <StatReadout label="AGREES WITH TRAINING LABELS" value={m.n ? Math.round(g.train * 100) + "%" : "—"} accent={AMBER} />
        <StatReadout label="WRONG LABELS LEFT" value={flipped.filter((d) => m.D.includes(d)).length} accent={RED} />
        <StatReadout label="PASSES" value={m.n} />
      </div>
      <Legend items={[{ color: AMBER, label: "training labels" }, { color: GREEN, label: "clean test data" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Labels are made by people, and people make mistakes. In real datasets, several percent
        are often wrong. A flexible network can learn these mistakes <b>by heart</b>. But it
        does so late.
      </DemoP>
      <DemoUL>
        <DemoLI>
          First it learns the simple pattern that <b>most</b> points share. At this time it is
          better than its own labels.
        </DemoLI>
        <DemoLI>
          Later it bends the border around single points, and new data suffers.
        </DemoLI>
        <DemoLI>
          In the early phase, the labels it <b>disagrees</b> with are the suspicious ones. This
          helps to find mistakes in the data.
        </DemoLI>
      </DemoUL>
      <DemoP>
        So there are two cures. Stop early, or clean the data: remove the points with the
        largest loss, or show them to a person, and train again. Points close to the border are
        sometimes removed without reason.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Learning with noisy labels is a core data-centric ML problem: label quality
        often matters more than model architecture. The memorization you can trigger
        here is a real phenomenon. Deep nets can fit randomly labeled data given
        enough capacity and epochs (Zhang et al., 2017), yet they tend to learn the
        clean, generalizable patterns first. That ordering is what early stopping
        exploits, and it connects straight to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/overfitting/`} style={{ color: "#a855f7" }}>overfitting</a>{" "}
        and the bias-variance tradeoff.
      </DemoP>
      <DemoP>
        Mitigations span the pipeline: robust losses (MAE, generalized cross-entropy,
        bootstrapping), label smoothing, co-teaching and small-loss sample selection,
        confident-learning to find and drop likely-bad labels, and simply auditing
        the data. It also pairs with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/active-learning/`} style={{ color: "#a855f7" }}>active
        learning</a> (spend the labeling budget well) and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>{" "}
        (noise inflates overconfidence) are three faces of the trustworthy-ML question
        of whether you can believe your data and your model.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Label Noise"
      subtitle="Networks learn the pattern first and the mistakes later"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Red rings: wrong labels. Yellow boxes: the labels the network doubts most.","Upper right: yellow is the agreement with the training labels, green the result on clean test data.","Lower right: how many of the doubted labels are really wrong."],
  tries: [
    { ask: "Can it be better than its labels?",
      set: { "// WRONG LABELS": 0.2 }, do: ["30 PASSES"], after: 500, check: ["RIGHT ON CLEAN TEST DATA > 85", "AGREES WITH TRAINING LABELS < 82"],
      see: "Every fifth label is wrong, but it is right on 90% of the clean data. Most boxes and rings match.",
      why: "The wrong labels contradict each other. The simple pattern behind the right ones wins at first." },
    { ask: "What happens later?",
      set: { "// WRONG LABELS": 0.2 }, do: ["300 PASSES", "300 PASSES"], after: 900, check: ["RIGHT ON CLEAN TEST DATA < 86", "AGREES WITH TRAINING LABELS > 82"],
      see: "The border grows long arms to single points. The green line falls while the yellow one rises.",
      why: "Once the pattern is learned, only the wrong labels are left to gain from. The network learns them by heart." },
    { ask: "Can we clean the data?",
      set: { "// WRONG LABELS": 0.2 }, do: ["30 PASSES", "REMOVE THE DOUBTFUL ONES, START OVER", "300 PASSES", "300 PASSES"], after: 900, check: ["WRONG LABELS LEFT < 15", "RIGHT ON CLEAN TEST DATA > 82"],
      see: "Most of the wrong labels are gone, and long training does much less harm.",
      why: "In the early phase, a large loss is a good sign of a wrong label. A few right points near the border are removed as well." },
  ],
  math: [String.raw`\tilde{y} = \begin{cases} y & \text{with chance } 1 - \eta \\ 1 - y & \text{with chance } \eta \end{cases}, \qquad \text{suspicious: large } \ell\big(f(x), \tilde{y}\big) \text{ early on}`, "η is the share of flipped labels. The loss ℓ is large where the network disagrees with the label it was given."],
  trap: "Choosing the best epoch with noisy validation labels and then trusting the number. A model that is right can look wrong there. At least the test set must be clean.",
  say: "Methods: early stopping, small-loss selection as in co-teaching, robust losses, confident learning. Noise that depends on the input is harder than random flips.",
};

window.mountDemo(<LabelNoiseDemo />);
