// demos/roc.jsx — classifier evaluation: slide a threshold across two score
// distributions and watch the confusion matrix, ROC curve, and PR curve move.
// Analytic two-Gaussian model (equal variance) so the curves are exact + smooth.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, StatReadout, Legend, ControlGroup,
} = window;

const W = 520, H = 480;

function erf(x) {
  const s = x < 0 ? -1 : 1; x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
const npdf = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
const tpr = (t, d) => Phi(d / 2 - t);
const fpr = (t, d) => Phi(-d / 2 - t);

function ROCDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [sep, setSep] = _useState(2);
  const [thr, setThr] = _useState(0);
  const [prior, setPrior] = _useState(0.5);
  const [stats, setStats] = _useState({ tpr: 0, fpr: 0, prec: 0, auc: 0 });

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const d = sep;

    // ── top: score distributions ───────────────────────────────
    const x0 = 36, x1 = 496, yb = 196, ph = 150;
    const sx = (s) => x0 + (s + 4) / 8 * (x1 - x0);
    const pys = (pd) => yb - pd / 0.42 * ph;
    ctx.strokeStyle = "rgba(96,165,250,0.18)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, yb); ctx.lineTo(x1, yb); ctx.stroke();
    const drawCurve = (mean, col, fillTo) => {
      // fillTo: "right" (score > thr) or "left"
      ctx.beginPath();
      let started = false;
      for (let s = -4; s <= 4.001; s += 0.05) {
        const within = fillTo === "right" ? s >= thr : s <= thr;
        if (!within) continue;
        const X = sx(s), Y = pys(npdf(s - mean));
        if (!started) { ctx.moveTo(X, yb); ctx.lineTo(X, Y); started = true; } else ctx.lineTo(X, Y);
      }
      const endS = fillTo === "right" ? 4 : thr;
      ctx.lineTo(sx(endS), yb); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    };
    // shaded decision regions (TP under positive-right, FP under negative-right)
    drawCurve(-d / 2, "rgba(192,132,252,0.30)", "right");  // FP
    drawCurve(d / 2, "rgba(96,165,250,0.32)", "right");    // TP
    // full outlines
    const outline = (mean, col) => {
      ctx.beginPath();
      for (let s = -4, first = true; s <= 4.001; s += 0.04, first = false) { const X = sx(s), Y = pys(npdf(s - mean)); first ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    };
    outline(-d / 2, "#c084fc"); outline(d / 2, "#60a5fa");
    // threshold line
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(sx(thr), 26); ctx.lineTo(sx(thr), yb); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#fbbf24"; ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "center";
    ctx.fillText("threshold", sx(thr), 20);
    ctx.fillStyle = "#c084fc"; ctx.textAlign = "left"; ctx.fillText("negatives", x0 + 4, 40);
    ctx.fillStyle = "#60a5fa"; ctx.textAlign = "right"; ctx.fillText("positives", x1 - 4, 40);

    // ── helper for the two square plots ────────────────────────
    function plot(ox, oy, sz, title, xlab, ylab, curveFn, pt) {
      ctx.strokeStyle = "rgba(96,165,250,0.25)"; ctx.lineWidth = 1;
      ctx.strokeRect(ox, oy, sz, sz);
      ctx.fillStyle = "#94a3b8"; ctx.font = "10px JetBrains Mono, monospace";
      ctx.textAlign = "left"; ctx.fillText(title, ox, oy - 8);
      ctx.textAlign = "center"; ctx.fillText(xlab, ox + sz / 2, oy + sz + 18);
      ctx.save(); ctx.translate(ox - 16, oy + sz / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(ylab, 0, 0); ctx.restore();
      // diagonal ref for ROC
      if (title.indexOf("ROC") === 0) { ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(ox, oy + sz); ctx.lineTo(ox + sz, oy); ctx.stroke(); ctx.setLineDash([]); }
      // curve
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const [u, v] = curveFn(i / 100); // u=x in [0,1], v=y in [0,1]
        const X = ox + u * sz, Y = oy + sz - v * sz;
        i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y);
      }
      ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2; ctx.stroke();
      // current point
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath(); ctx.arc(ox + pt[0] * sz, oy + sz - pt[1] * sz, 4.5, 0, Math.PI * 2); ctx.fill();
    }

    const sz = 190, oy = 250;
    // ROC: x=FPR, y=TPR, swept by threshold from +5..-5
    plot(40, oy, sz, "ROC curve", "FPR", "TPR",
      (u) => { const t = 5 - u * 10; return [fpr(t, d), tpr(t, d)]; },
      [fpr(thr, d), tpr(thr, d)]);
    // PR: x=recall(=TPR), y=precision
    const precAt = (t) => { const TP = tpr(t, d) * prior, FP = fpr(t, d) * (1 - prior); return (TP + FP) > 1e-9 ? TP / (TP + FP) : 1; };
    plot(290, oy, sz, "PR curve", "Recall", "Precision",
      (u) => { const t = 5 - u * 10; return [tpr(t, d), precAt(t)]; },
      [tpr(thr, d), precAt(thr)]);

    // AUC via trapezoid over ROC
    let auc = 0, prevF = fpr(5, d), prevT = tpr(5, d);
    for (let i = 1; i <= 400; i++) { const t = 5 - i / 400 * 10; const f = fpr(t, d), tp = tpr(t, d); auc += (f - prevF) * (tp + prevT) / 2; prevF = f; prevT = tp; }
    setStats({ tpr: tpr(thr, d), fpr: fpr(thr, d), prec: precAt(thr), auc });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [sep, thr, prior]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// CLASS SEPARATION" min={0.3} max={4} step={0.1} value={sep} onChange={setSep}
        help="How far apart the two score distributions sit, meaning how good the classifier is. More separation bows the ROC toward the perfect top-left corner and raises AUC." />
      <Slider label="// THRESHOLD" min={-4} max={4} step={0.1} value={thr} onChange={setThr} tone="violet"
        help="The score cutoff that turns a probability into a yes/no call. Lower catches more positives (higher recall) but raises false alarms. This is your operating point." />
      <Slider label="// POSITIVE PRIOR" min={0.05} max={0.95} step={0.05} value={prior} onChange={setPrior}
        help="How common the positive class is. ROC ignores this, but precision and the PR curve collapse as positives get rare, the key gotcha for imbalanced problems." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TPR / RECALL" value={(stats.tpr * 100).toFixed(0) + "%"} accent="#60a5fa" />
        <StatReadout label="FPR" value={(stats.fpr * 100).toFixed(0) + "%"} accent="#c084fc" />
        <StatReadout label="PRECISION" value={(stats.prec * 100).toFixed(0) + "%"} accent="#fbbf24" />
        <StatReadout label="ROC AUC" value={stats.auc.toFixed(3)} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "POSITIVES / TP" }, { color: "#c084fc", label: "NEGATIVES / FP" }, { color: "#fbbf24", label: "OPERATING POINT" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A classifier outputs a <i>score</i>, not a decision. You turn it into one by
        picking a <b>threshold</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Slide it left and you catch more true positives, so higher recall, but
          also more false positives.
        </DemoLI>
        <DemoLI>Slide it right and you are precise but miss cases.</DemoLI>
        <DemoLI>
          Every threshold is one point on the <b>ROC curve</b>, true-positive rate
          against false-positive rate.
        </DemoLI>
      </DemoUL>
      <DemoP>
        <b>AUC</b> summarizes the whole curve in a single number, and it is exactly
        the probability the model ranks a random positive above a random negative.
        Push <b>class separation</b> up and the curve bows toward the perfect corner.
      </DemoP>
      <DemoP>
        ROC has a famous blind spot: it ignores how rare the positive class is. Drag
        the <b>positive prior</b> down to simulate an imbalanced problem. The ROC
        curve does not move, but the <b>precision-recall curve</b> collapses, because
        now most things above the threshold are false alarms. That is why fraud,
        disease and anomaly detection are judged on PR rather than ROC.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Choosing a threshold is a daily production decision. Fraud detection, medical
        screening, spam filters and content moderation all ship a probability model{" "}
        <i>plus</i> a chosen cutoff, tuned to the relative cost of a false positive
        against a missed case.
      </DemoP>
      <DemoP>
        Three things follow, and the middle one is among the most common evaluation
        mistakes in applied ML:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>AUC</b> is the standard way to compare models precisely because it is
          threshold-independent.
        </DemoLI>
        <DemoLI>
          On the heavily imbalanced data that is normal in fraud, disease and anomaly
          detection, a great-looking ROC AUC can hide terrible precision, where most
          things above the cutoff are false alarms. Report PR, F1 or a cost-weighted
          metric there.
        </DemoLI>
        <DemoLI>
          <i>Calibrate</i> the probabilities before thresholding, or the cutoff you
          picked does not mean what you think it means.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="ROC, PR & Thresholds"
      subtitle="A model gives scores. You choose the cutoff. Move it and see every metric trade off at once."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/supervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the scores a model gives to negatives and positives, with your threshold between them. Bottom left: every threshold drawn as one point of the ROC curve. Bottom right: the same thresholds as precision against recall. The amber dot is where you are now.",
  tries: [
    { ask: "Make positives rare, at 5 percent. Which curve notices?",
      set: { "// POSITIVE PRIOR": 0.05 }, do: [], after: 400, check: ["ROC AUC > 0.9", "PRECISION < 30%"],
      see: "Only the precision-recall curve. ROC AUC stays at 0.92 while precision drops from 84% to about 22%.",
      why: "ROC uses rates inside each class, so class sizes cancel out. Precision mixes both classes, and 16% of a huge negative class swamps the few positives." },
    { ask: "With rare positives, move the threshold until most alarms are real. What does it cost?",
      set: { "// POSITIVE PRIOR": 0.05, "// THRESHOLD": 2 }, do: [], after: 400, check: ["PRECISION > 50%", "TPR / RECALL < 20%"],
      see: "Precision climbs to 86%, but recall falls to 16%. Most positives are missed.",
      why: "The threshold only moves you along the curve. It trades one error for the other. To get both, you need better separation." },
    { ask: "Improve the model instead: raise the separation to 3.5.",
      set: { "// CLASS SEPARATION": 3.5 }, do: [], after: 400, check: ["ROC AUC > 0.98"],
      see: "Both curves push toward their ideal corner, and the same threshold gives better precision and better recall.",
      why: "AUC measures how well the model ranks positives above negatives. That is a property of the model, not of the threshold." },
  ],
  math: [String.raw`\text{AUC}=P(\text{score}_{+}>\text{score}_{-})`, "Pick one positive and one negative at random. AUC is the chance that the model scores the positive higher."],
  trap: "Reporting only ROC AUC on imbalanced data. A model with 0.92 can still raise four false alarms for every real one. Show precision and recall too.",
  say: "I choose the threshold from the cost of each kind of mistake, on validation data. ROC AUC tells me about ranking quality. When positives are rare I look at the precision-recall curve, because ROC does not react to class balance.",
};

window.mountDemo(<ROCDemo />);
