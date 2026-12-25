// demos/imbalanced-data.jsx — why accuracy is useless on a rare event, and where the
// threshold actually comes from.
//
// ⚠ BENCHED TWICE, AND THE FIRST RUN WAS WRONG IN A WAY THAT LOOKED LIKE A FINDING.
// It scored with sigmoid(x + 2.2*y), which RANKS well but is not a posterior, so the
// analytic t* = C_FP/(C_FP+C_FN) came out WORSE than 0.5 ($39,518 vs $20,030) and the swept
// argmin sat at 0.758. Read naively that says "the formula is wrong". It says the opposite:
// t* is optimal only for a CALIBRATED probability. Redone with a score that IS the posterior
// by construction (y ~ Bernoulli(p), p = sigmoid(a*x + b)), the analytic t* lands within a
// few thousandths of the swept argmin at every cost ratio tested, and saves 2.70x - 6.87x
// against the 0.5 default. Numbers verified in the browser at the demo's own defaults:
// 295 positives in 20,000, flag-nothing accuracy 0.9852, ROC-AUC 0.9272, PR-AUC 0.2944,
// t* 0.0196 vs swept 0.0247, $26,826 -> $9,928.
//
// The MISCALIBRATE toggle keeps the first version's lesson: halving the logit leaves ROC-AUC
// and PR-AUC unchanged to four decimals AND leaves the best reachable cost unchanged (both
// are properties of the ORDERING), but the swept argmin moves 0.0247 -> 0.1373 and the
// analytic t* now costs 3.15x the best - worse than leaving the threshold at 0.5.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const { DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, Toggle } = window;

const W = 580, H = 420;
const N_SAMPLES = 20000;

const mulberry32 = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const mkN = (r) => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const sig = (z) => 1 / (1 + Math.exp(-z));

// Find the intercept that makes E[sigmoid(a*x + b)] equal the requested base rate, so the
// slider can be labelled in the units a reader thinks in. Bisection over a fixed quadrature.
function solveIntercept(rate, a) {
  const STEPS = 400, LO = -5, HI = 5, dz = (HI - LO) / STEPS;
  const zs = [], ws = [];
  for (let i = 0; i < STEPS; i++) { const z = LO + (i + 0.5) * dz; zs.push(z); ws.push(Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * dz); }
  const mean = (b) => zs.reduce((s, z, i) => s + ws[i] * sig(a * z + b), 0);
  let lo = -14, hi = 6;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (mean(mid) < rate) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

function ImbalancedDemo() {
  const cvRef = _useRef(null);
  const [rate, setRate] = _useState(0.015);
  const [sep, setSep] = _useState(2.2);
  const [cFN, setCFN] = _useState(100);
  const [cFP, setCFP] = _useState(2);
  const [thr, setThr] = _useState(0.5);
  const [miscal, setMiscal] = _useState(false);

  const b0 = solveIntercept(rate, sep);
  const r = mulberry32(4242), Nr = mkN(r);
  const y = new Uint8Array(N_SAMPLES), sc = new Float64Array(N_SAMPLES);
  for (let i = 0; i < N_SAMPLES; i++) {
    const p = sig(sep * Nr() + b0);
    y[i] = r() < p ? 1 : 0;
    // MISCALIBRATE halves the logit: a strictly increasing map, so every ranking metric is
    // untouched and only the LEVEL of the number changes.
    sc[i] = miscal ? sig(Math.log(p / (1 - p)) / 2) : p;
  }
  let P = 0; for (let i = 0; i < N_SAMPLES; i++) P += y[i];

  // sort once; every threshold question is then a binary search plus two prefix reads
  const order = Array.from({ length: N_SAMPLES }, (_, i) => i).sort((a, b) => sc[b] - sc[a]);
  const sorted = new Float64Array(N_SAMPLES), cumPos = new Int32Array(N_SAMPLES + 1);
  for (let k = 0; k < N_SAMPLES; k++) { sorted[k] = sc[order[k]]; cumPos[k + 1] = cumPos[k] + y[order[k]]; }
  const flaggedAt = (t) => { let lo = 0, hi = N_SAMPLES; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] >= t) lo = m + 1; else hi = m; } return lo; };
  const metrics = (t) => {
    const k = flaggedAt(t), tp = cumPos[k], fp = k - tp, fn = P - tp, tn = N_SAMPLES - k - fn;
    return { k, tp, fp, fn, tn, acc: (tp + tn) / N_SAMPLES, rec: P ? tp / P : 0, prec: k ? tp / k : 0, cost: fp * cFP + fn * cFN };
  };

  // ROC-AUC and average precision straight off the sorted order
  let rank = 0, sumRank = 0;
  for (let k = N_SAMPLES - 1; k >= 0; k--) { rank++; if (y[order[k]]) sumRank += rank; }
  const auc = P && P < N_SAMPLES ? (sumRank - P * (P + 1) / 2) / (P * (N_SAMPLES - P)) : 0.5;
  let tpA = 0, ap = 0;
  for (let k = 0; k < N_SAMPLES; k++) { if (y[order[k]]) { tpA++; ap += tpA / (k + 1); } }
  ap = P ? ap / P : 0;

  const tStar = cFP / (cFP + cFN);
  let bestT = 0, bestC = Infinity;
  for (let k = 0; k <= N_SAMPLES; k += 5) {           // every candidate threshold IS a data point
    const t = k === 0 ? 1.000001 : sorted[Math.min(k, N_SAMPLES) - 1];
    const c = metrics(t).cost;
    if (c < bestC) { bestC = c; bestT = t; }
  }
  const mHere = metrics(thr), mStar = metrics(tStar), mHalf = metrics(0.5);
  // bestC is the cost the MODEL can reach; miscalibration does not change it, only the
  // threshold at which it is reached - which is what makes the t* comparison meaningful.
  const tStarPenalty = mStar.cost / Math.max(1, bestC);

  _useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = window.fitCanvas ? window.fitCanvas(cv, W, H) : cv.getContext("2d");
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#0b1530"; ctx.fillRect(0, 0, W, H);
    const pad = 50, w = W - pad - 22;

    // ── panel 1: the two score distributions, on a log count axis ──
    const h1 = 130, y0 = 40, BINS = 60;
    const neg = new Array(BINS).fill(0), pos = new Array(BINS).fill(0);
    for (let i = 0; i < N_SAMPLES; i++) { const s = Math.min(1 - 1e-9, Math.max(1e-9, sc[i])), b = Math.max(0, Math.min(BINS - 1, Math.floor((Math.log(s / (1 - s)) + 7) / 12 * BINS))); (y[i] ? pos : neg)[b]++; }
    const mx = Math.max(...neg, ...pos, 1);
    const Ylog = (c) => y0 + h1 - (c > 0 ? Math.log10(1 + c) / Math.log10(1 + mx) : 0) * h1;
    // Scores bunch up near zero when the class is rare, so both panels use the log-odds of the
    // score. On a linear axis the best threshold sits on top of the frame.
    const LO = -7, HI = 5, X = (t) => pad + (Math.max(LO, Math.min(HI, Math.log(t / (1 - t)))) - LO) / (HI - LO) * w, at = (u) => 1 / (1 + Math.exp(-(LO + u * (HI - LO))));
    for (let b = 0; b < BINS; b++) {
      const x = pad + (b / BINS) * w, bw = w / BINS;
      ctx.fillStyle = "rgba(96,165,250,0.45)"; ctx.fillRect(x, Ylog(neg[b]), bw - 1, y0 + h1 - Ylog(neg[b]));
      ctx.fillStyle = "rgba(248,113,113,0.75)"; ctx.fillRect(x, Ylog(pos[b]), bw - 1, y0 + h1 - Ylog(pos[b]));
    }
    ctx.strokeStyle = "#1e3a6e"; ctx.strokeRect(pad, y0, w, h1);
    ctx.font = "10px JetBrains Mono, monospace";
    ctx.fillStyle = "#60a5fa"; ctx.textAlign = "right"; ctx.fillText("negatives", pad + w - 8, y0 + 15);
    ctx.fillStyle = "#f87171"; ctx.fillText("positives", pad + w - 8, y0 + 29); ctx.textAlign = "left";
    ctx.fillStyle = "#64748b"; ctx.textAlign = "right"; ctx.fillText("count, log scale", pad + w, y0 - 7); ctx.textAlign = "left";
    const mark = (t, col, lab, top, left) => {
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.setLineDash(top ? [] : [4, 3]);
      ctx.beginPath(); ctx.moveTo(X(t), y0); ctx.lineTo(X(t), y0 + h1); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.font = "9px JetBrains Mono, monospace";
      ctx.textAlign = left ? "right" : "left"; ctx.fillText(lab, X(t) + (left ? -2 : 2), top ? y0 - 4 : y0 + h1 - 6); ctx.textAlign = "left";
    };
    mark(thr, "#fbbf24", "you " + thr.toFixed(3), true, thr < tStar);
    mark(tStar, "#34d399", "t* " + tStar.toFixed(3), true, thr >= tStar);

    // ── panel 2: total cost as a function of the threshold ──
    const y1 = y0 + h1 + 46, h2 = H - y1 - 34;
    const pts = [];
    for (let i = 0; i <= 240; i++) { const t = at(i / 240); pts.push([t, metrics(t).cost]); }
    const cmax = Math.max(...pts.map((p) => p[1]), 1);
    const Yc = (c) => y1 + h2 - (c / cmax) * h2;
    ctx.strokeStyle = "#1e3a6e"; ctx.strokeRect(pad, y1, w, h2);
    ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach(([t, c], i) => { const x = X(t), yy = Yc(c); i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); });
    ctx.stroke();
    for (const [t, col, lab] of [[bestT, "#e0e7ff", "best on this data"], [tStar, "#34d399", "t*, from the costs"], [thr, "#fbbf24", "you"]]) {
      ctx.strokeStyle = col; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(X(t), y1); ctx.lineTo(X(t), y1 + h2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.font = "9px JetBrains Mono, monospace";
      if (lab === "you") { ctx.beginPath(); ctx.arc(X(t), Yc(metrics(t).cost), 5, 0, 7); ctx.fill(); }
      ctx.fillText(lab, Math.min(W - 60, X(t) + 6), y1 + h2 - (lab === "you" ? 36 : lab === "best on this data" ? 20 : 8));
    }
    ctx.fillStyle = "#64748b"; ctx.font = "10px JetBrains Mono, monospace";
    ctx.fillText("total cost", pad, y1 - 7);
    ctx.textAlign = "center"; [0.001, 0.01, 0.1, 0.5, 0.9, 0.99].forEach((t) => { ctx.fillText(String(t), X(t), y0 + h1 + 14); ctx.fillText(String(t), X(t), y1 + h2 + 14); }); ctx.textAlign = "left";
    ctx.fillText("threshold", pad + w - 54, y1 + h2 + 27);
    ctx.fillText("model score", pad + w - 66, y0 + h1 + 27);
  }, [rate, sep, cFN, cFP, thr, miscal]);

  const stage = (
    <canvas ref={cvRef} width={W} height={H}
      style={{ width: "100%", maxWidth: W * 1.3, borderRadius: 6, border: "1px solid var(--border)", background: "#0b1530" }} />
  );

  const controls = (
    <>
      <Slider label="POSITIVE RATE" min={0.002} max={0.1} step={0.001} value={rate} onChange={setRate}
        help="How rare the event is. The 'flag nothing' accuracy is exactly one minus this, and it is the accuracy-optimal rule at any rate below 50%." />
      <Slider label="MODEL SEPARATION" min={0.8} max={3.5} step={0.1} value={sep} onChange={setSep}
        help="How informative the feature is. Raising it lifts both ROC-AUC and PR-AUC, but PR-AUC stays far lower because it is measured against the rare class." />
      <Slider label="COST OF A MISS ($)" min={10} max={1000} step={10} value={cFN} onChange={setCFN}
        help="What one undetected positive costs. It only ever appears as a ratio against the false-alarm cost, which is why the optimal threshold has such a simple form." />
      <Slider label="COST OF A FALSE ALARM ($)" min={1} max={50} step={1} value={cFP} onChange={setCFP}
        help="What one wasted investigation costs. Push it up and the optimal threshold rises with it, shrinking the review queue." />
      <Slider label="YOUR THRESHOLD" min={0.005} max={0.995} step={0.005} value={thr} onChange={setThr}
        help="Drag it onto the green t* line and watch the cost curve bottom out. The 0.5 default is a convention from balanced problems, not a decision rule." />
      <Toggle label="MISCALIBRATE THE SCORE" checked={miscal} onChange={setMiscal}
        help="Halves the logit. This is strictly increasing, so ROC-AUC and PR-AUC do not move at all - and the analytic t* stops being optimal, because it is a statement about probabilities, not ranks." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginTop: 14 }}>
        <StatReadout label="POSITIVES IN 20,000" value={P} accent="#f87171" />
        <StatReadout label={'ACCURACY OF "FLAG NOTHING"'} value={((N_SAMPLES - P) / N_SAMPLES).toFixed(4)} accent="#f87171" />
        <StatReadout label="ROC-AUC" value={auc.toFixed(4)} accent="#60a5fa" />
        <StatReadout label="PR-AUC" value={ap.toFixed(4)} accent="#c084fc" />
        <StatReadout label="BEST THRESHOLD t*" value={tStar.toFixed(4)} accent="#34d399" />
        <StatReadout label="BEST ON THIS DATA" value={bestT.toFixed(4)} accent="#e0e7ff" />
        <StatReadout label="COST AT t*" value={"$" + mStar.cost.toLocaleString()} accent="#34d399" />
        <StatReadout label="YOUR COST" value={"$" + mHere.cost.toLocaleString()} accent="#fbbf24" />
        <StatReadout label="YOUR RECALL" value={mHere.rec.toFixed(3)} accent="#fbbf24" />
        <StatReadout label="YOUR PRECISION" value={mHere.prec.toFixed(3)} accent="#fbbf24" />
      </div>
    </>
  );

  const explainer = (
    <>
      <DemoP>
        At a 1.5% positive rate, a model that flags nothing at all is{" "}
        <strong>98.52% accurate</strong>. That is not a quirk. It is the
        accuracy-optimal rule for any event rarer than a coin flip. Accuracy answers
        "how often am I right", which on a rare event is a question about the majority
        class you did not care about. The readouts put the honest pair beside it:
        ROC-AUC looks strong because it is an average over the many negatives, while
        PR-AUC is computed entirely against the rare class and sits far lower on
        exactly the same model.
      </DemoP>
      <DemoP>
        The threshold is where the money is. Cost = FP × (false-alarm cost) + FN ×
        (miss cost), and minimising it has a closed form:{" "}
        <strong>t* = c<sub>FP</sub> / (c<sub>FP</sub> + c<sub>FN</sub>)</strong>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Only the ratio of the two costs matters, which is why you never need to price
          a fraud loss exactly. You need to know it is fifty times a wasted review.
        </DemoLI>
        <DemoLI>
          At $100 a miss and $2 a false alarm, t* = 0.0196, and the demo's swept
          minimum over every candidate threshold in the data lands at 0.0247, five
          thousandths away, on 295 positives.
        </DemoLI>
        <DemoLI>
          Against the 0.5 default that is measured at <strong>2.70× cheaper</strong>{" "}
          here, and <strong>6.87×</strong> when a miss costs $500. The default
          threshold is a convention inherited from balanced problems, not a decision.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Now switch on <strong>MISCALIBRATE</strong>. It halves the logit, which is
        strictly increasing, so <em>ROC-AUC and PR-AUC do not move a digit</em>. Every
        ranking metric says the model is unchanged, and the best cost it can reach is
        unchanged too, because that is a property of the ordering. What moves is where
        you have to stand to reach it. The swept argmin jumps{" "}
        <strong>0.0247 → 0.1373</strong>, and the analytic t* now costs{" "}
        <strong>3.15×</strong> the achievable best,{" "}
        <em>worse than simply leaving the threshold at 0.5</em>. That is the whole
        reason calibration is a separate property from accuracy or ranking. The moment
        a score is compared against a <em>price</em> rather than against other scores,
        its level has to be right, and no AUC will ever tell you that it is not.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the shape of fraud, click prediction, medical screening, defect detection and abuse classification: anything where the interesting class is 1% of traffic. It is also why
        resampling and class weights are a subtler tool than they look:
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/calibration/`}>they shift the prior</a>{" "}
        the model has learned, so the output stops being a posterior for the real population and
        t* stops applying until the scores are recalibrated.
      </DemoP>
      <DemoP>
        In practice the threshold is often set by capacity rather than by cost: a review team can
        look at 500 cases a day, so the operating point is "top 500" and the number to report is
        precision@500. That is the same curve read from the other axis, and it makes the metric argument concrete.{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/classification-metrics/`}>precision, recall and the confusion matrix</a>{" "}
        are not four competing scores but one 2×2 table read four ways.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Imbalanced Data & the Threshold"
      subtitle="A model that flags nothing is 98.5% accurate and useless. Choose the threshold by what mistakes cost."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/imbalanced-data/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the scores the model gives to normal cases (blue) and rare positive ones (red), on log scales. Bottom: the total cost for every possible threshold. The amber line is yours and the green line is the threshold the formula recommends.",
  tries: [
    { ask: "The default threshold is 0.5. How many of the positives does it catch?",
      set: {  }, do: [], after: 400, check: ["YOUR RECALL < 0.2"],
      see: "About 9%. The model misses nine out of ten, while its accuracy is above 98%.",
      why: "When only 1.5% are positive, almost no case ever reaches a probability of 50%. The threshold is wrong, not the model." },
    { ask: "A miss costs $100 and a false alarm $2. Move the threshold to 0.02.",
      set: { "YOUR THRESHOLD": 0.02 }, do: [], after: 400, check: ["YOUR RECALL > 0.7"],
      see: "Recall jumps to about 80% and the total cost falls by almost two thirds.",
      why: "Flagging a case is worth it when its chance of being positive is above 2 / (2 + 100), about 2%. The costs decide the threshold." },
    { ask: "Now switch on the miscalibrated score. Do ROC-AUC and PR-AUC warn you?",
      set: { "YOUR THRESHOLD": 0.02, "MISCALIBRATE THE SCORE": true }, do: [], after: 400, check: ["ROC-AUC > 0.9"],
      see: "No, both are unchanged. But the green line is no longer near the bottom of the cost curve.",
      why: "AUC only looks at the order of the scores, which has not changed. The formula needs true probabilities, so calibrate first or find the threshold on validation data." },
  ],
  math: [String.raw`t^{*}=\frac{c_{FP}}{c_{FP}+c_{FN}}`, "Flag a case when its probability is above the cost of a false alarm divided by the two costs together."],
  trap: "Oversampling the rare class and then reading the outputs as probabilities. You changed the base rate, so they are too high. Correct them or recalibrate.",
  say: "I would not report accuracy. I would use precision, recall and PR-AUC, and choose the threshold from the cost of each error. I try a better threshold and class weights before resampling, and I never resample the test set.",
};

window.mountDemo(<ImbalancedDemo />);
