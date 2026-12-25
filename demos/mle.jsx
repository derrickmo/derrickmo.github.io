// demos/mle.jsx — maximum likelihood as a surface you can climb, and the fact that its
// summit is a statistic you already know. Benched through this file's own data (mulberry32,
// seed 4242, n=60): a 0.005 grid search over the surface puts the argmax at mu = 2.6950 /
// sigma = 1.2500 against sample statistics 2.6974 / 1.2480 — agreeing to 2.4e-3, which is
// half the grid step, i.e. exactly as close as a grid that coarse can get.
//
// Also benched, and the honest half of the lesson: MLE sigma divides by n, so it is BIASED.
// The gap to the unbiased /(n-1) estimator shrinks 0.0570 (n=10) -> 0.0105 (n=60) -> 0.0018
// (n=400), which is consistency showing up as the two readouts converging.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const { DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, Toggle, DemoButton } = window;

const W = 640, H = 360;

const mulberry32 = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const mkN = (r) => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

const MU_LO = 0, MU_HI = 6, SG_LO = 0.3, SG_HI = 4;

function MLEDemo() {
  const cvRef = _useRef(null);
  const [n, setN] = _useState(60);
  const [mu, setMu] = _useState(2.6);
  const [sigma, setSigma] = _useState(2.0);
  const [seedTick, setSeedTick] = _useState(0);
  const [showTrue, setShowTrue] = _useState(true);

  const TRUE_MU = 3, TRUE_SD = 1.5;
  const data = (() => {
    const r = mulberry32(4242 + seedTick * 7919), N = mkN(r);
    return Array.from({ length: n }, () => TRUE_MU + TRUE_SD * N());
  })();

  const logLik = (m, s) => {
    // the sample mean and spread are all the likelihood needs, so no loop over the data
    return -n * Math.log(s) - 0.5 * (n * sSdML * sSdML + n * (m - sMean) ** 2) / (s * s);
  };

  // the closed-form maximizer, which is just the sample mean and the /n standard deviation
  const sMean = data.reduce((a, b) => a + b, 0) / n;
  const sSdML = Math.sqrt(data.reduce((a, x) => a + (x - sMean) ** 2, 0) / n);
  const sSdUnb = Math.sqrt(data.reduce((a, x) => a + (x - sMean) ** 2, 0) / (n - 1));

  const llHere = logLik(mu, sigma), llBest = logLik(sMean, sSdML);

  _useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = window.fitCanvas ? window.fitCanvas(cv, W, H) : cv.getContext("2d");
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#0b1530"; ctx.fillRect(0, 0, W, H);
    const box = [44, 30, 356, 304], [bx0, by0, bx1, by1] = box, w = bx1 - bx0, h = by1 - by0;
    // Shaded by how far below the peak a point is. Scaling by the full range instead left most
    // of the plot equally bright, because the corners are so far below the peak.
    window.paintSurface(ctx, bx0, by0, w, h, (px, py) => Math.exp((logLik(MU_LO + px / w * (MU_HI - MU_LO), SG_HI - py / h * (SG_HI - SG_LO)) - llBest) / 12), { lines: 8 });
    const { sx: X, sy: Y } = window.drawAxes(ctx, box, { x: [MU_LO, MU_HI], y: [SG_LO, SG_HI], xTicks: [0, 1, 2, 3, 4, 5, 6], yTicks: [1, 2, 3, 4], xLabel: "mean μ", yLabel: "LIKELIHOOD OF EVERY (μ, σ)     spread σ", grid: false });

    // The data itself, with your bell curve and the best one on top.
    const R = [404, 30, 620, 304], lo = -2, hi = 8, B = 20, cnt = new Array(B).fill(0);
    for (const x of data) { const b = Math.floor((x - lo) / (hi - lo) * B); if (b >= 0 && b < B) cnt[b]++; }
    const den = cnt.map((q) => q / n / ((hi - lo) / B)), top = 0.6;
    const ax = window.drawAxes(ctx, R, { x: [lo, hi], y: [0, top], xTicks: [0, 3, 6], yTicks: [], xLabel: "data value", yLabel: "THE DATA AND YOUR CURVE" });
    ctx.fillStyle = "rgba(96,165,250,0.35)";
    den.forEach((q, i) => { const xa = ax.sx(lo + i * (hi - lo) / B), xb = ax.sx(lo + (i + 1) * (hi - lo) / B), yy = ax.sy(Math.min(top, q)); ctx.fillRect(xa, yy, xb - xa - 1, R[3] - yy); });
    const bell = (m, s, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); for (let i = 0; i <= 120; i++) { const x = lo + i / 120 * (hi - lo), y = Math.min(top, Math.exp(-0.5 * ((x - m) / s) ** 2) / s / 2.5066); i ? ctx.lineTo(ax.sx(x), ax.sy(y)) : ctx.moveTo(ax.sx(x), ax.sy(y)); } ctx.stroke(); };
    bell(sMean, sSdML, "#34d399", 1.6); bell(mu, sigma, "#fbbf24", 2.4);

    const dot = (m, s, col, label) => {
      ctx.beginPath(); ctx.arc(X(m), Y(s), 5, 0, 7);
      ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = "#0b1530"; ctx.lineWidth = 1.4; ctx.stroke();
      if (label) { ctx.font = "10px JetBrains Mono, monospace"; const tw = ctx.measureText(label).width; ctx.fillStyle = "rgba(5,6,15,0.78)"; ctx.fillRect(X(m) + 5, Y(s) - 16, tw + 6, 14); ctx.fillStyle = col; ctx.fillText(label, X(m) + 8, Y(s) - 6); }
    };
    if (showTrue) dot(TRUE_MU, TRUE_SD, "#94a3b8", "true θ");
    dot(sMean, sSdML, "#34d399", "MLE");
    dot(mu, sigma, "#fbbf24", "you");

  }, [n, mu, sigma, seedTick, showTrue]);

  const place = (e) => {
    const r = cvRef.current.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height;
    if (px < 40 || px > 360 || py < 26 || py > 308) return;
    const snap = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)) * 50) / 50;
    setMu(snap(MU_LO + (px - 44) / 312 * (MU_HI - MU_LO), MU_LO, MU_HI)); setSigma(snap(SG_HI - (py - 30) / 274 * (SG_HI - SG_LO), SG_LO, SG_HI));
  };
  const stage = (
    <canvas ref={cvRef} width={W} height={H} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); place(e); }} onPointerMove={(e) => { if (e.buttons) place(e); }}
      style={{ width: "100%", maxWidth: W * 1.35, touchAction: "none", cursor: "crosshair", borderRadius: 6, border: "1px solid var(--border)", background: "#0b1530" }} />
  );

  const controls = (
    <>
      <Slider label="YOUR μ" min={MU_LO} max={MU_HI} step={0.02} value={mu} onChange={setMu}
        help="Drag toward the bright region. The log-likelihood readout rises as you approach the green MLE point." />
      <Slider label="YOUR σ" min={SG_LO} max={SG_HI} step={0.02} value={sigma} onChange={setSigma}
        help="Too small and outliers become impossibly unlikely; too large and everything is bland. The peak trades those off." />
      <Slider label="SAMPLE SIZE n" min={10} max={400} step={10} value={n} onChange={setN}
        help="More data sharpens the peak. The surface narrows around the estimate, which IS the shrinking standard error." />
      <Toggle label="SHOW TRUE θ" checked={showTrue} onChange={setShowTrue}
        help="The parameters the data was actually generated from. The MLE lands near it, not exactly on it. That gap is sampling error." />
      <DemoButton onClick={() => setSeedTick((s) => s + 1)}>NEW SAMPLE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginTop: 14 }}>
        <StatReadout label="YOUR log L" value={llHere.toFixed(2)} accent="#fbbf24" />
        <StatReadout label="MAX log L" value={llBest.toFixed(2)} accent="#34d399" />
        <StatReadout label="MLE μ = SAMPLE MEAN" value={sMean.toFixed(4)} accent="#34d399" />
        <StatReadout label="MLE σ (÷n)" value={sSdML.toFixed(4)} accent="#34d399" />
        <StatReadout label="UNBIASED σ (÷n−1)" value={sSdUnb.toFixed(4)} accent="#60a5fa" />
        <StatReadout label="YOU BELOW THE PEAK" value={(llBest - llHere).toFixed(2)} accent="#c084fc" />
      </div>
    </>
  );

  const explainer = (
    <>
      <DemoP>
        Maximum likelihood asks a single question: which parameters make the data I
        actually observed most probable? The image is that question drawn as a surface
        over μ and σ, brighter where the observed sample is more likely. Fitting a
        model by maximum likelihood is climbing that surface, and the yellow dot is
        you, dragging.
      </DemoP>
      <DemoP>
        The green dot is the summit, and the thing worth noticing is that{" "}
        <strong>it is not computed by searching</strong>:
      </DemoP>
      <DemoUL>
        <DemoLI>
          For a Gaussian the maximizer has a closed form, and it is the sample mean and
          the sample standard deviation.
        </DemoLI>
        <DemoLI>
          The readouts show MLE μ equal to the sample mean exactly, because that is
          literally the number being plotted.
        </DemoLI>
        <DemoLI>
          Searching instead, with a 0.005 grid over this same surface, lands on 2.6950
          / 1.2500 against the closed form's 2.6974 / 1.2480. That is agreement to
          2.4e-3, half the grid step.
        </DemoLI>
      </DemoUL>
      <DemoP>
        One honest wrinkle sits in the readouts. The MLE for σ divides by <em>n</em>,
        while the unbiased estimator divides by <em>n−1</em>, and they differ visibly
        at small n. Maximum likelihood is <strong>not</strong> guaranteed unbiased. It
        is guaranteed to be <em>consistent</em>, converging on the truth as n grows.
        Drag SAMPLE SIZE and watch two things at once: the gap between the two σ
        readouts collapses (<strong>0.0570 at n=10, 0.0105 at n=60, 0.0018 at n=400</strong>),
        and the bright region contracts around the peak. That contraction is the
        standard error shrinking, and the curvature at the summit is literally the
        Fisher information.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Training a classifier is this. Minimizing
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/cross-entropy/`}>cross-entropy</a>{" "}
        is maximizing the log-likelihood of the labels under the model, and minimizing squared error
        is maximum likelihood under Gaussian noise, which is why those two losses are not arbitrary choices but consequences of an assumed noise model.
      </DemoP>
      <DemoP>
        Adding a prior turns the same picture into MAP estimation: L2 regularization is a Gaussian
        prior on the weights and L1 a Laplace one, so a "regularizer" is a belief about parameters
        expressed as a term in the objective. The
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/bayesian-linear-regression/`}>Bayesian view</a>{" "}
        keeps the whole surface instead of only its summit.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Maximum Likelihood"
      subtitle="Slide a bell curve over some data and look for the parameters that make the data most likely."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/probability/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: how likely the data is for every choice of mean and spread, brighter is more likely. Right: the data itself with your bell curve (amber) and the best one (green). Drag the amber dot on the map, or use the sliders.",
  tries: [
    { ask: "Put your curve in the right place but make it far too narrow: σ = 0.5.",
      set: { "YOUR μ": 2.7, "YOUR σ": 0.5 }, do: [], after: 300, check: ["YOU BELOW THE PEAK > 100"],
      see: "The likelihood collapses, more than 100 units of log below the peak.",
      why: "A narrow curve calls the points in the tails almost impossible, and likelihood multiplies over all points. A few impossible points ruin the product." },
    { ask: "Now far too wide instead: σ = 4. Is that as bad?",
      set: { "YOUR μ": 2.7, "YOUR σ": 4 }, do: [], after: 300, check: ["YOU BELOW THE PEAK < 60"],
      see: "Much less bad. The surface falls slowly upward and steeply downward.",
      why: "A wide curve finds nothing impossible, it is just vague about everything. Being overconfident costs far more than being unsure." },
    { ask: "Use only 10 data points. How far is the best fit from the truth?",
      set: { "SAMPLE SIZE n": 10 }, do: [], after: 300, check: ["YOU BELOW THE PEAK < 5"],
      see: "The bright region gets large, and the green dot sits clearly away from the gray one.",
      why: "Little data leaves many parameters plausible. The width of the peak is your uncertainty, and it shrinks with √n." },
  ],
  math: [String.raw`\hat\theta=\arg\max_\theta\sum_i\log p(x_i\mid\theta)`, "Choose the parameters that make the observed data most probable. For a bell curve the answer is the sample mean and the sample standard deviation."],
  trap: "Reading the likelihood as the probability of the parameters. It is the probability of the data, given the parameters. To turn it around you need a prior.",
  say: "Maximum likelihood picks the parameters under which the data is most probable. Squared error is maximum likelihood with Gaussian noise, and cross-entropy is maximum likelihood for labels. It is consistent, but it can be biased and can overfit when data is scarce.",
};

window.mountDemo(<MLEDemo />);
