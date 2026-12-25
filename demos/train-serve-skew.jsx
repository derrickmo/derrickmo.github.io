// demos/train-serve-skew.jsx — one line of preprocessing in the wrong place, and why the
// offline check does not catch it.
//
// Benched headlessly first (4 features, 8,000 serving rows, logistic scorer, the bug being a
// scaler REFIT on each incoming batch instead of loaded from training), then RE-MEASURED in
// the browser, which is where these numbers come from:
//   batch 8000  AUC 0.8727 -> 0.8726   accuracy 0.7926 -> 0.7924   flipped 0.25%  (20 reqs)
//   batch 2000  AUC 0.8725             accuracy 0.7923             flipped 0.64%  (51)
//   batch  500  AUC 0.8723             accuracy 0.7914             flipped 1.55%  (124)
//   batch   50  AUC 0.8672             accuracy 0.7876             flipped 4.55%  (364)
//   batch    8  AUC 0.8368             accuracy 0.7624             flipped 13.03% (1,042)
//   scaler loaded from training: every number identical, 0.00% flipped (the control)
// The headline is the top rows: every aggregate a dashboard shows is unchanged to three
// decimals while dozens of decisions land the other way. The damage scales INVERSELY with
// batch size, so a load test at batch 8,000 sees nothing and real single-request traffic is
// the worst case.
//
// ⚠ The bench had accuracy coming out HIGHER at batch 500 (0.7937 vs 0.7935) and I had
// written that up as the sharpest form of the point. On the demo's own data it does not
// happen - accuracy falls monotonically. Prose rewritten to what the page shows.
//
// ★ And the drift slider found something better than the paragraph I had planned. At drift
// 1.5 the served ROC-AUC is 0.8797 against an offline 0.8798 - UNCHANGED to four decimals -
// while accuracy collapses 0.8376 -> 0.6164 and 41.35% of decisions flip. AUC is
// threshold-free, so it is structurally blind to a systematic shift in the score LEVEL.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, SegmentedControl, Toggle, DemoButton, Legend, ControlGroup, TextField,
} = window;

const W = 720, H = 440, NTR = 8000, NTE = 8000, D = 4, BLUE = "#60a5fa", RED = "#f87171", GREEN = "#34d399", VIOLET = "#c084fc";
const WCOEF = [1.4, -0.9, 0.7, 1.1], BIAS = -0.6, BATCHES = [8, 25, 50, 200, 500, 2000, 8000];

const mulberry32 = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const mkN = (r) => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// The training set and its scaler, fitted once. This is the object that should have been
// saved together with the weights.
const TR_RNG = mulberry32(31337), TN = mkN(TR_RNG);
const XTR = Array.from({ length: NTR }, () => Array.from({ length: D }, (_, k) => TN() * (1 + 0.4 * k) + 0.5 * k));
const MU = Array.from({ length: D }, (_, k) => XTR.reduce((s, x) => s + x[k], 0) / NTR);
const SD = Array.from({ length: D }, (_, k) => Math.sqrt(XTR.reduce((s, x) => s + (x[k] - MU[k]) ** 2, 0) / NTR));
const score = (x, mu, sd) => 1 / (1 + Math.exp(-(x.reduce((a, v, k) => a + WCOEF[k] * (v - mu[k]) / sd[k], 0) + BIAS)));

function rocAuc(y, s) {
  const idx = y.map((_, i) => i).sort((a, b) => s[a] - s[b]);
  const rank = new Array(y.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && s[idx[j + 1]] === s[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) rank[idx[k]] = avg;
    i = j + 1;
  }
  const P = y.reduce((a, b) => a + b, 0), N = y.length - P;
  let sr = 0; for (let i = 0; i < y.length; i++) if (y[i]) sr += rank[i];
  return P && N ? (sr - P * (P + 1) / 2) / (P * N) : 0.5;
}
// The mistake: every batch computes its own mean and spread.
function serve(X, bs) { const out = new Array(NTE); for (let i = 0; i < NTE; i += bs) { const b = X.slice(i, i + bs), n = b.length, m = Array.from({ length: D }, (_, k) => b.reduce((s, x) => s + x[k], 0) / n), sd = Array.from({ length: D }, (_, k) => Math.sqrt(b.reduce((s, x) => s + (x[k] - m[k]) ** 2, 0) / n) || 1); for (let j = 0; j < n; j++) out[i + j] = score(b[j], m, sd); } return out; }
const flipsOf = (a, b) => a.reduce((s, v, i) => s + ((v >= 0.5) !== (b[i] >= 0.5) ? 1 : 0), 0), accOf = (y, s) => y.reduce((a, v, i) => a + ((s[i] >= 0.5 ? 1 : 0) === v ? 1 : 0), 0) / NTE;

function SkewDemo() {
  const cvRef = _useRef(null);
  const [bIdx, setBIdx] = _useState(3);
  const [drift, setDrift] = _useState(0);
  const [mode, setMode] = _useState("bug");
  const batch = BATCHES[bIdx], data = _useMemo(() => { const r = mulberry32(20260906), N = mkN(r), X = Array.from({ length: NTE }, () => Array.from({ length: D }, (_, k) => N() * (1 + 0.4 * k) + 0.5 * k + drift)), good = X.map((x) => score(x, MU, SD)), y = good.map((p) => (r() < p ? 1 : 0)), all = BATCHES.map((b) => serve(X, b)); return { good, y, all, auc: rocAuc(y, good), acc: accOf(y, good), sweep: all.map((s) => flipsOf(good, s) / NTE) }; }, [drift]);
  const served = mode === "fixed" ? data.good : data.all[bIdx], flips = flipsOf(data.good, served), aucS = rocAuc(data.y, served), accS = accOf(data.y, served);

  _useEffect(() => {
    const ctx = window.fitCanvas(cvRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("EACH DOT: ONE REQUEST. RED: DECISION CHANGED", 0, 11); const a = window.drawAxes(ctx, [36, 26, 270, 238], { x: [0, 1], y: [0, 1], xTicks: [0, 0.5, 1], yTicks: [0, 0.5, 1], xFmt: pct, yFmt: pct, xLabel: "score in the test" }); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(0.5), 26); ctx.lineTo(a.sx(0.5), 238); ctx.moveTo(36, a.sy(0.5)); ctx.lineTo(270, a.sy(0.5)); ctx.stroke(); ctx.setLineDash([]); for (let i = 0; i < NTE; i += 2) { const f = (data.good[i] >= 0.5) !== (served[i] >= 0.5); ctx.fillStyle = f ? "rgba(248,113,113,0.95)" : "rgba(96,165,250,0.28)"; const s = f ? 2.8 : 1.7; ctx.fillRect(a.sx(data.good[i]) - s / 2, a.sy(served[i]) - s / 2, s, s); } write("up: score in real use", 42, 36);
    const x0 = 310; write("WHAT THE DASHBOARD SHOWS", x0, 11); write("in the test", x0 + 236, 32, undefined, undefined, "right"); write("in real use", x0 + 330, 32, undefined, undefined, "right"); const share = (s) => s.filter((v) => v >= 0.5).length / NTE; [["ROC-AUC", data.auc, aucS], ["right decisions", data.acc, accS], ["share of yes", share(data.good), share(served)]].forEach(([t, p, q], i) => { const y = 54 + i * 25, same = Math.abs(p - q) < 0.005; write(t, x0, y, "#cbd5e1", "12px JetBrains Mono, monospace"); write(p.toFixed(3), x0 + 236, y, "#e2e8f0", "600 13px JetBrains Mono, monospace", "right"); write(q.toFixed(3), x0 + 330, y, same ? GREEN : RED, "600 13px JetBrains Mono, monospace", "right"); write(same ? "looks fine" : "changed", W, y, same ? GREEN : RED, "10px JetBrains Mono, monospace", "right"); });
    write("WHAT REALLY HAPPENED", x0, 152); write(flips.toLocaleString("en-US"), x0, 190, flips ? RED : GREEN, "700 32px Space Grotesk, sans-serif"); write(`of ${NTE.toLocaleString("en-US")} people get the opposite answer`, x0 + (flips > 999 ? 92 : flips > 99 ? 72 : flips > 9 ? 50 : 32), 188, "#e2e8f0", "11px JetBrains Mono, monospace"); write(mode === "fixed" ? "The scaler from training is used: every score is identical." : `Each group of ${batch.toLocaleString("en-US")} computes its own average.`, x0, 216, "#94a3b8", "10px JetBrains Mono, monospace");
    write("DIFFERENT DECISIONS, FOR EVERY SIZE OF THE GROUP", 0, 282); const top = Math.max(...data.sweep, 0.02), bw = (W - 40) / BATCHES.length; data.sweep.forEach((v, i) => { const h = 104 * v / top, x = 36 + i * bw + bw * 0.16, on = i === bIdx; ctx.fillStyle = on ? RED : VIOLET; ctx.globalAlpha = mode === "fixed" ? 0.18 : on ? 1 : 0.45; ctx.fillRect(x, 412 - h, bw * 0.68, h); ctx.globalAlpha = 1; write((v * 100).toFixed(1) + "%", x + bw * 0.34, 407 - h, on ? "#fff" : "#94a3b8", (on ? "600 " : "") + "10px JetBrains Mono, monospace", "center"); write(BATCHES[i].toLocaleString("en-US"), x + bw * 0.34, 427, on ? "#fff" : "#94a3b8", "10px JetBrains Mono, monospace", "center"); });
  }, [data, bIdx, mode]);

  const stage = <canvas ref={cvRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// IN REAL USE, THE SCALER IS" value={mode} onChange={setMode} options={[{ value: "bug", label: "Computed again" }, { value: "fixed", label: "Loaded from training" }]} help="In code: fit_transform instead of transform. No error message appears." />
      <Slider label="// REQUESTS PER GROUP" min={0} max={BATCHES.length - 1} step={1} value={bIdx} onChange={setBIdx} help={`Now ${BATCHES[bIdx].toLocaleString("en-US")}. A load test sends thousands at once. Real requests arrive a few at a time.`} />
      <Slider label="// THE WORLD HAS SHIFTED BY" min={0} max={1.5} step={0.05} value={drift} onChange={setDrift} tone="violet" help="Moves all inputs away from those of the training." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ROC-AUC IN THE TEST" value={data.auc.toFixed(3)} accent={BLUE} />
        <StatReadout label="ROC-AUC IN REAL USE" value={aucS.toFixed(3)} accent={Math.abs(data.auc - aucS) < 0.005 ? GREEN : RED} />
        <StatReadout label="RIGHT IN THE TEST" value={(data.acc * 100).toFixed(1) + "%"} accent={BLUE} />
        <StatReadout label="RIGHT IN REAL USE" value={(accS * 100).toFixed(1) + "%"} accent={Math.abs(data.acc - accS) < 0.005 ? GREEN : RED} />
        <StatReadout label="DECISIONS CHANGED" value={(flips / NTE * 100).toFixed(1) + "%"} accent={flips ? RED : GREEN} />
        <StatReadout label="PEOPLE AFFECTED" value={flips.toLocaleString("en-US")} accent={flips ? RED : GREEN} />
      </div>
      <Legend items={[{ color: BLUE, label: "same decision" }, { color: RED, label: "different decision" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The model is right, and the weights are right. The mistake is one line in the program
        that uses them. The inputs are scaled with the average of the <b>current group</b>{" "}
        instead of the average from <b>training</b>. Nothing crashes, and all values look
        reasonable.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With large groups, both averages are nearly the same. The usual numbers{" "}
          <b>do not change</b>, so the test passes.
        </DemoLI>
        <DemoLI>
          Still, single people get the <b>opposite</b> decision. An average over 8,000 requests
          cannot show that.
        </DemoLI>
        <DemoLI>
          The smaller the group, the worse it gets. Real requests come a few at a time, and that
          is the <b>worst</b> case.
        </DemoLI>
      </DemoUL>
      <DemoP>
        So compare not only averages, but <b>single scores</b>: send the same request through
        both programs, and the numbers must be identical. Better still, save the scaler together
        with the model, so that there is only one program.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The structural fix is not a better monitor, it is removing the seam: one feature
        transformation, defined once, used by both training and serving: a feature store, or a serialized pipeline object that travels with the weights. A check that compares offline and
        online scores <em>for the same request</em> catches this; an aggregate metric does not, and
        neither does a unit test that only asserts the code runs.
      </DemoP>
      <DemoP>
        The measurement to take is the one on screen: agreement, not error. Export a model to a
        different runtime and the same pair of numbers is the right check. A tiny numeric drift with high decision agreement is fine, and the disagreements
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/calibration/`}>concentrate near the threshold</a>,
        which is precisely the population a decision rule cares about. This is also why
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/drift-detection/`}>drift detection</a>{" "}
        must watch raw inputs rather than transformed ones.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Train/Serve Skew"
      subtitle="One wrong line in the live program: the averages look fine, and hundreds of people get the opposite answer."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/mlops/model-serving/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each dot is one request. To the right is its score in the test, upward its score in real use. On the diagonal both are the same. Red dots crossed the 50% line, so the decision is the opposite. Below: how many decisions change for each size of the group.",
  tries: [
    { ask: "Would you notice it on the dashboard?",
      set: { "// IN REAL USE, THE SCALER IS": "Computed again", "// REQUESTS PER GROUP": 3 }, do: [], after: 900, check: ["PEOPLE AFFECTED > 100"],
      see: "All three averages look fine. Still, 205 of 8,000 people get the opposite answer.",
      why: "Mistakes in both directions cancel out in an average. The right share even rises a little, by chance." },
    { ask: "What if requests come a few at a time?",
      set: { "// IN REAL USE, THE SCALER IS": "Computed again", "// REQUESTS PER GROUP": 0 }, do: [], after: 900, check: ["DECISIONS CHANGED > 10"],
      see: "13% of all decisions change. Now the averages move too.",
      why: "The average of 8 requests is very uncertain. Whoever comes in a group with high values looks small, and the other way round." },
    { ask: "And what happens when the world shifts?",
      set: { "// IN REAL USE, THE SCALER IS": "Computed again", "// REQUESTS PER GROUP": 3, "// THE WORLD HAS SHIFTED BY": 1.5 }, do: [], after: 900, check: ["DECISIONS CHANGED > 35", "RIGHT IN REAL USE < 70"],
      see: "About 41% of the decisions are different, but ROC-AUC does not move.",
      why: "Every group is moved back to the center, so the shift becomes invisible to the model. ROC-AUC sees only the order, and the order stays the same." },
  ],
  math: [String.raw`z = \frac{x - \mu_{\text{train}}}{\sigma_{\text{train}}} \quad\text{not}\quad z = \frac{x - \mu_{\text{batch}}}{\sigma_{\text{batch}}}`, "μ and σ belong to the model, just like the weights. They are measured once in training, saved, and used unchanged for every later request."],
  trap: "Testing the live program with one huge batch. With 8,000 requests at once, only 20 decisions change. The mistake shows up later, when single users arrive.",
  say: "Training-serving skew means that the features are computed differently in production than in training. I prevent it by shipping the preprocessing together with the model as one artifact. And I detect it by replaying logged requests through both paths and comparing the scores one by one, not only the metrics.",
};

window.mountDemo(<SkewDemo />);
