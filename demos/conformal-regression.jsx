// demos/conformal-regression.jsx — split conformal prediction for regression.
//
// A point prediction f̂(x) says nothing about how uncertain it is. Split
// conformal turns any regressor into a PREDICTION INTERVAL with a coverage
// promise: P(y ∈ [lo(x), hi(x)]) >= 1 - alpha, distribution-free.
//   1. Fit f̂ on a training split.
//   2. On a separate calibration split, score each point. Two scores shown:
//        constant : s_i = |y_i - f̂(x_i)|              → fixed-width band
//        adaptive : s_i = |y_i - f̂(x_i)| / σ̂(x_i)     → band scales with local spread
//   3. q̂ = ceil((n+1)(1-alpha))/n empirical quantile of the scores.
//   4. Interval at x: f̂(x) ± q̂           (constant)
//                     f̂(x) ± q̂·σ̂(x)      (adaptive, locally varying width)
// Marginal coverage holds for ANY f̂. A worse model just gives wider bands;
// a heteroscedastic-aware score gives bands that breathe with the noise.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, FIT = 300, CAL = 500, TEST = 1500, GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa", FIFTHS = 5;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const truth = (x) => 0.45 + 0.35 * Math.sin(6.2 * x) - 0.15 * x;
// Least squares fit of a polynomial, by solving the normal equations.
function polyfit(xs, ys, deg) { const n = deg + 1, u = (x) => 2 * x - 1, A = Array.from({ length: n }, () => new Array(n + 1).fill(0)); xs.forEach((x, k) => { const v = Array.from({ length: n }, (_, i) => u(x) ** i); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += v[i] * v[j]; A[i][n] += v[i] * ys[k]; } }); for (let i = 0; i < n; i++) { A[i][i] += 1e-6; let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } } const c = A.map((r, i) => r[n] / r[i]); return (x) => c.reduce((s, v, i) => s + v * u(x) ** i, 0); }

function ConformalRegressionDemo() {
  const canvasRef = _useRef(null);
  const [alpha, setAlpha] = _useState(0.1);
  const [grow, setGrow] = _useState(0.2);
  const [deg, setDeg] = _useState(5);
  const [how, setHow] = _useState("same");
  const [seed, setSeed] = _useState(1);
  const m = _useMemo(() => {
    const r = window.repeatableRandom(seed), draw = (n) => Array.from({ length: n }, () => { const x = r(); return [x, truth(x) + (0.04 + grow * x) * gauss(r)]; }), a = draw(FIT), cal = draw(CAL), test = draw(TEST), f = polyfit(a.map((p) => p[0]), a.map((p) => p[1]), deg);
    const g = polyfit(a.map((p) => p[0]), a.map((p) => Math.abs(p[1] - f(p[0]))), 1), wide = (x) => (how === "same" ? 1 : Math.max(0.02, g(x))), s = cal.map(([x, y]) => Math.abs(y - f(x)) / wide(x)).sort((p, q) => p - q), q = s[Math.min(CAL - 1, Math.ceil((CAL + 1) * (1 - alpha)) - 1)]; return { f, half: (x) => q * wide(x), test };
  }, [seed, grow, deg, how, alpha]);
  const inside = ([x, y]) => Math.abs(y - m.f(x)) <= m.half(x), cover = (l) => l.filter(inside).length / Math.max(1, l.length), all = cover(m.test), parts = Array.from({ length: FIFTHS }, (_, k) => cover(m.test.filter(([x]) => ((x * FIFTHS) | 0) === k))), width = m.test.reduce((s, [x]) => s + 2 * m.half(x), 0) / TEST;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("NEW POINTS, THE PREDICTION, AND THE RANGE AROUND IT", 0, 11); const a = window.drawAxes(ctx, [30, 24, W - 8, 288], { x: [0, 1], y: [-0.5, 1.4], xTicks: [0, 0.2, 0.4, 0.6, 0.8, 1], yTicks: [-0.5, 0, 0.5, 1] }), line = (f, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); for (let i = 0; i <= 140; i++) ctx.lineTo(a.sx(i / 140), a.sy(f(i / 140))); ctx.stroke(); ctx.setLineDash([]); }; ctx.save(); ctx.beginPath(); ctx.rect(30, 24, W - 38, 264); ctx.clip();
    ctx.fillStyle = "rgba(96,165,250,0.18)"; ctx.beginPath(); for (let i = 0; i <= 140; i++) ctx.lineTo(a.sx(i / 140), a.sy(m.f(i / 140) + m.half(i / 140))); for (let i = 140; i >= 0; i--) ctx.lineTo(a.sx(i / 140), a.sy(m.f(i / 140) - m.half(i / 140))); ctx.fill(); m.test.slice(0, 500).forEach((p) => { const ok = inside(p); ctx.fillStyle = ok ? "rgba(203,213,225,0.55)" : RED; ctx.beginPath(); ctx.arc(a.sx(p[0]), a.sy(p[1]), ok ? 1.8 : 2.8, 0, 7); ctx.fill(); }); line(truth, GREEN, 1.6, [5, 4]); line(m.f, BLUE, 2.4); ctx.restore();
    write("HOW MANY POINTS LIE IN THE RANGE, IN EACH PART OF THE PICTURE", 0, 318); const bw = (W - 38) / FIFTHS, Y = (v) => 412 - (v - 0.5) / 0.5 * 76; ctx.strokeStyle = "#fff"; parts.forEach((v, i) => { const x = 30 + i * bw, low = v < 1 - alpha - 0.03, c = low ? RED : GREEN; ctx.fillStyle = "rgba(148,163,184,0.08)"; ctx.fillRect(x + 5, 336, bw - 10, 76); ctx.fillStyle = c; ctx.globalAlpha = 0.7; ctx.fillRect(x + 5, Y(Math.max(0.5, v)), bw - 10, 412 - Y(Math.max(0.5, v))); ctx.globalAlpha = 1; write(Math.round(v * 100) + "%", x + bw / 2, 406, "#fff", "600 12px JetBrains Mono, monospace", "center"); }); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(30, Y(1 - alpha)); ctx.lineTo(W - 8, Y(1 - alpha)); ctx.stroke(); ctx.setLineDash([]); write("promised", W - 8, 330, "#fff", undefined, "right"); write("50%", 26, 412, undefined, undefined, "right"); write("100%", 26, 342, undefined, undefined, "right");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// WIDTH OF THE RANGE" value={how} onChange={setHow} options={[{ value: "same", label: "Same everywhere" }, { value: "local", label: "Follows the noise" }]} help="The second one also learns how far off the model usually is at each place." />
      <Slider label="// MISSES ALLOWED α" min={0.02} max={0.4} step={0.02} value={alpha} onChange={setAlpha} help="0.1 promises that at least 90% of new points lie in the range." />
      <Slider label="// NOISE GROWS TO THE RIGHT" min={0} max={0.3} step={0.02} value={grow} onChange={setGrow} tone="violet" help="0: equally noisy everywhere." />
      <Slider label="// FLEXIBILITY OF THE MODEL" min={1} max={8} step={1} value={deg} onChange={setDeg} tone="violet" help="Degree of the fitted curve. 1 is a straight line, which is wrong here." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="PROMISED" value={Math.round((1 - alpha) * 100) + "%"} accent="#fff" />
        <StatReadout label="POINTS IN THE RANGE" value={(all * 100).toFixed(1) + "%"} accent={GREEN} />
        <StatReadout label="WORST PART" value={Math.round(Math.min(...parts) * 100) + "%"} accent={Math.min(...parts) < 1 - alpha - 0.04 ? RED : GREEN} />
        <StatReadout label="AVERAGE WIDTH" value={width.toFixed(2)} accent="#c084fc" />
      </div>
      <Legend items={[{ color: BLUE, label: "prediction and range" }, { color: GREEN, label: "true curve" }, { color: RED, label: "outside the range" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        “The flat costs 300,000” is less useful than “between 280,000 and 320,000, in 9 of 10
        cases”. Conformal prediction turns any model that gives a number into one that gives an
        honest <b>range</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Keep some data aside that the model has not seen, and measure how far off it is on
          each point.
        </DemoLI>
        <DemoLI>
          Take the distance that covers <b>90%</b> of these errors. This is the range for new
          points.
        </DemoLI>
        <DemoLI>
          No bell curve is assumed, and the model may even be bad. Then the range is simply
          wide.
        </DemoLI>
      </DemoUL>
      <DemoP>
        But the promise is an <b>average</b>. With one width for all, the range is too wide
        where the data is calm and too narrow where it is noisy. If the width follows the
        noise, each part gets about what was promised.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the regression face of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/conformal/`} style={{ color: "#a855f7" }}>conformal prediction</a>.
        Same recipe, calibrate a score and take a quantile, but the output is an
        interval instead of a label set. The adaptive variant generalizes to
        Conformalized Quantile Regression (Romano et al.), which calibrates two
        learned quantile regressors and tends to give the tightest valid bands. It is
        the go-to for distribution-free uncertainty in forecasting, scientific
        regression, and any setting where a wrong point estimate is costly.
      </DemoP>
      <DemoP>Caveats mirror the classification case:</DemoP>
      <DemoUL>
        <DemoLI>
          Coverage is <i>marginal</i>, averaged over x, so it can still be uneven
          across regions even when the adaptive band helps.
        </DemoLI>
        <DemoLI>
          It assumes exchangeability of calibration and test data, so distribution
          shift voids the guarantee. Online and adaptive conformal patch this.
        </DemoLI>
        <DemoLI>
          It pairs naturally with{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>{" "}
          and{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/forecasting/`} style={{ color: "#a855f7" }}>forecasting</a>,
          where honest intervals matter as much as the point prediction.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Conformal Regression"
      subtitle="From a single number to an honest range"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each point is a new measurement. Red points lie outside the range.","The blue line is the prediction, the green one the truth.","The bars show how many points lie in the range, in five parts of the picture."],
  tries: [
    { ask: "Is one width good enough?",
      set: { "// WIDTH OF THE RANGE": "Same everywhere", "// MISSES ALLOWED α": 0.1, "// NOISE GROWS TO THE RIGHT": 0.2, "// FLEXIBILITY OF THE MODEL": 5 }, do: [], after: 400, check: ["POINTS IN THE RANGE > 86", "WORST PART < 78"],
      see: "Overall 90%, as promised. But on the left it is 100%, and on the right only about two thirds.",
      why: "The width fits the average noise. It is too much for the calm part and too little for the noisy one." },
    { ask: "What if the width follows the noise?",
      set: { "// WIDTH OF THE RANGE": "Follows the noise", "// MISSES ALLOWED α": 0.1, "// NOISE GROWS TO THE RIGHT": 0.2, "// FLEXIBILITY OF THE MODEL": 5 }, do: [], after: 400, check: ["WORST PART > 78", "AVERAGE WIDTH < 0.52"],
      see: "Every part is now close to 90%, and the range is even narrower on average.",
      why: "A second model learns how large the errors usually are at each place. The range is scaled with it." },
    { ask: "Does it survive a bad model?",
      set: { "// WIDTH OF THE RANGE": "Same everywhere", "// MISSES ALLOWED α": 0.1, "// NOISE GROWS TO THE RIGHT": 0, "// FLEXIBILITY OF THE MODEL": 1 }, do: [], after: 400, check: ["POINTS IN THE RANGE > 86", "AVERAGE WIDTH > 0.3"],
      see: "The straight line is clearly wrong, but 9 of 10 points still lie in the range.",
      why: "The mistakes of the model are part of the measured errors. They make the range wide, not wrong." },
  ],
  math: [String.raw`\hat{y}(x) \pm \hat{q}\,\hat{\sigma}(x), \qquad \hat{q} = \text{quantile}_{1-\alpha}\left(\frac{|y_i - \hat{y}(x_i)|}{\hat{\sigma}(x_i)}\right)`, "σ̂ is the usual size of the error at x. With σ̂ = 1 everywhere, the range has the same width for all."],
  trap: "Using the training errors to find the width. The model has seen these points, so the errors are too small and the range is too narrow.",
  say: "Conformalized quantile regression is the popular version: train two quantile models and correct them. For time series the exchangeability is violated, so use adaptive methods.",
};

window.mountDemo(<ConformalRegressionDemo />);
