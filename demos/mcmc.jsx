// demos/mcmc.jsx — Metropolis-Hastings MCMC sampling, live, in 2D.
//
// MCMC draws samples from a target density p(x) you can only evaluate up to a
// constant. Random-walk Metropolis: from the current point x, propose
//   x' = x + N(0, σ²I), accept with probability min(1, p(x')/p(x)),
// otherwise stay put. The chain's stationary distribution IS p, so the visited
// points (after burn-in) are samples from it — no normalization needed. The
// proposal step σ is the whole tradeoff: too small and the chain crawls (high
// acceptance, but glacial mixing and huge autocorrelation); too large and almost
// every move is rejected (the chain freezes). We draw the target as a heatmap,
// the live chain trail, the accumulating sample cloud, and the acceptance rate.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, Toggle, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 520;
const XMIN = -3.2, XMAX = 3.2, YMIN = -2.6, YMAX = 2.6;
const BURN_IN = 200;
const MAPH = 330, SHOWN = 800;     // map height, and how many steps the trace plot shows

// unnormalized log-target densities
function logTarget(target, x, y) {
  if (target === "banana") {
    const v = y + 0.7 * (x * x - 1.3);
    return -0.5 * ((x * x) / 1.0 + (v * v) / 0.22);
  }
  // bimodal mixture of two Gaussians
  const m = [[-1.3, -0.75], [1.3, 0.75]], s2 = 0.30;
  let pp = 0;
  for (const c of m) { const dx = x - c[0], dy = y - c[1]; pp += Math.exp(-(dx * dx + dy * dy) / (2 * s2)); }
  return Math.log(pp + 1e-300);
}

// How many independent draws the kept samples are worth: divide by the autocorrelation time, the
// sum of the correlations at every lag until they fade into noise (Geyer's initial sequence).
const essMemo = { key: null, value: "—" };
function essOf(st) {
  if (!st || st.total < BURN_IN + 200) return "—";
  const key = st.seedKey + ":" + Math.floor(st.total / 160); if (essMemo.key === key) return essMemo.value;
  const s = st.samples.filter((p) => p[2] > BURN_IN), n = s.length; let worst = n;
  for (const d of [0, 1]) {
    const m = s.reduce((a, p) => a + p[d], 0) / n, z = s.map((p) => p[d] - m), cov = (k) => { let t = 0; for (let i = k; i < n; i++) t += z[i] * z[i - k]; return t / n; };
    const c0 = cov(0) || 1; let tau = -1;
    for (let k = 0; k < n / 2; k += 2) { const pair = (cov(k) + cov(k + 1)) / c0; if (pair < 0.02) break; tau += 2 * pair; }
    worst = Math.min(worst, n / Math.max(1, tau));
  }
  essMemo.key = key; return (essMemo.value = Math.max(1, Math.round(worst)));
}

function MCMCDemo() {
  const canvasRef = _useRef(null);
  const heatRef = _useRef(null);
  const dprRef = _useRef(1);
  const rafRef = _useRef(0);
  const [sigma, setSigma] = _useState(0.45);
  const [target, setTarget] = _useState("bimodal");
  const [showBurn, setShowBurn] = _useState(false);
  const [running, setRunning] = _useState(true);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const sim = _useRef(null);
  const BURN = BURN_IN;

  function rng(s0) { let s = s0 >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function buildHeat() {
    const s = dprRef.current, off = document.createElement("canvas"), w = W - 28, h = MAPH;
    off.width = Math.round(w * s); off.height = Math.round(h * s);
    const hc = off.getContext("2d"); hc.setTransform(s, 0, 0, s, 0, 0);
    const lp = (px, py) => logTarget(target, XMIN + px / w * (XMAX - XMIN), YMAX - py / h * (YMAX - YMIN));
    let mx = -Infinity; for (let y = 0; y <= h; y += 6) for (let x = 0; x <= w; x += 6) mx = Math.max(mx, lp(x, y));
    window.paintSurface(hc, 0, 0, w, h, (px, py) => Math.sqrt(Math.min(1, Math.exp(lp(px, py) - mx))), { lines: 7 });
    heatRef.current = off;
  }

  function reset() {
    const r = rng(seed * 1900937 + 17);
    // start at a random-ish point
    const x = (r() * 2 - 1) * 1.5, y = (r() * 2 - 1) * 1.2;
    sim.current = { r, x, y, lp: logTarget(target, x, y), samples: [], trail: [], accepts: 0, total: 0, seedKey: target + seed + ":" + Math.random() };
    buildHeat();
    setTick(t => t + 1);
  }
  // A new step size starts a new chain, so the readouts always describe one setting.
  _useEffect(() => { reset(); /* eslint-disable-next-line */ }, [target, seed, sigma]);

  function steps(n) {
    const st = sim.current; if (!st) return;
    const { r } = st;
    for (let k = 0; k < n; k++) {
      const xp = st.x + randn(r) * sigma, yp = st.y + randn(r) * sigma;
      const lp = logTarget(target, xp, yp);
      st.total++;
      if (lp - st.lp >= Math.log(r() + 1e-300)) { st.x = xp; st.y = yp; st.lp = lp; st.accepts++; }
      st.samples.push([st.x, st.y, st.total]);
      if (st.samples.length > 4000) st.samples.shift();
      st.trail.push([st.x, st.y]);
      if (st.trail.length > 36) st.trail.shift();
    }
  }

  _useEffect(() => {
    let last = performance.now();
    const tick = (now) => {
      if (running && now - last > 32) { last = now; steps(8); setTick(t => t + 1); }
      draw();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    /* eslint-disable-next-line */
  }, [running, sigma, target, showBurn, seed]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const st = sim.current; if (!st) return;

    const padL = 14, padR = 14, padT = 30, padB = 16;
    const plotW = W - padL - padR, plotH = MAPH;
    const PX = (x) => padL + ((x - XMIN) / (XMAX - XMIN)) * plotW;
    const PY = (y) => padT + ((YMAX - y) / (YMAX - YMIN)) * plotH;

    // target heatmap
    if (heatRef.current) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(heatRef.current, padL, padT, plotW, plotH);
    }
    ctx.fillStyle = "#cbd5e1"; ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText("TARGET DENSITY, BRIGHT = MORE LIKELY", padL, 20);

    // accumulated samples (cloud)
    for (let i = 0; i < st.samples.length; i++) {
      const s = st.samples[i];
      const burned = s[2] <= BURN;
      if (burned && !showBurn) continue;
      ctx.fillStyle = burned ? "rgba(148,163,184,0.5)" : "rgba(226,232,240,0.5)";
      ctx.beginPath(); ctx.arc(PX(s[0]), PY(s[1]), 1.3, 0, 7); ctx.fill();
    }
    // recent trail
    ctx.strokeStyle = "rgba(52,211,153,0.8)"; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < st.trail.length; i++) { const x = PX(st.trail[i][0]), y = PY(st.trail[i][1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    // current point
    ctx.fillStyle = "#34d399"; ctx.beginPath(); ctx.arc(PX(st.x), PY(st.y), 4.5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#0b0f1a"; ctx.lineWidth = 1.2; ctx.stroke();

    // trace plot: the first thing to look at when judging a chain
    const tail = st.samples.slice(-SHOWN), from = Math.max(0, st.total - SHOWN);
    const { sx, sy } = window.drawAxes(ctx, [padL + 24, padT + plotH + 34, W - padR, H - 32], { x: [from, from + SHOWN], y: [XMIN, XMAX], yTicks: [-2, 0, 2], xTicks: [from, from + SHOWN / 2, from + SHOWN], xLabel: "step", yLabel: "horizontal position at each step (trace plot)" });
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 1.2; ctx.beginPath();
    tail.forEach((p, i) => { i ? ctx.lineTo(sx(p[2]), sy(p[0])) : ctx.moveTo(sx(p[2]), sy(p[0])); }); ctx.stroke();
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const st = sim.current;
  const accRate = st && st.total ? st.accepts / st.total : 0;
  const kept = st ? Math.max(0, st.total - BURN) : 0;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// PROPOSAL STEP  sigma" min={0.05} max={1.6} step={0.05} value={sigma} onChange={setSigma} tone="violet"
        help="Std-dev of the Gaussian proposal. Small sigma = tiny tip-toe steps: most are accepted but the chain mixes painfully slowly. Large sigma = big jumps that usually land in low-density regions and get rejected, so the chain stalls. The sweet spot (often ~23% acceptance) is in between." />
      <SegmentedControl label="// TARGET" value={target} onChange={setTarget}
        options={[{ value: "bimodal", label: "Bimodal" }, { value: "banana", label: "Banana" }]}
        help="The distribution to sample. Bimodal has two separated modes (watch the chain struggle to hop between them with small steps); Banana is a curved ridge where a single step size is too big in one direction and too small in another." />
      <Toggle label="SHOW BURN-IN SAMPLES" checked={showBurn} onChange={setShowBurn}
        help={`Show (gray) or hide the first ${BURN} samples. Early samples are biased by the arbitrary starting point and are discarded as 'burn-in' before estimating anything.`} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RESUME"}</DemoButton>
        <DemoButton onClick={() => setSeed(s => s + 1)}>RESTART</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ACCEPTANCE RATE" value={st ? Math.round(accRate * 100) + "%" : "—"} accent="#a855f7" />
        <StatReadout label="KEPT SAMPLES" value={kept} accent="#34d399" />
        <StatReadout label="WORTH INDEPENDENT" value={essOf(st)} accent="#fbbf24" />
      </div>
      <Legend items={[
        { color: "#a855f7", label: "target density" },
        { color: "#34d399", label: "current state + trail" },
        { color: "#e2e8f0", label: "kept samples" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The violet heatmap is the distribution we want to sample, but we can only
        evaluate it up to a constant, so we cannot sample it directly. Metropolis
        builds a random walk whose long-run visiting frequency equals that density.
      </DemoP>
      <DemoUL>
        <DemoLI>
          From the green point it proposes a Gaussian step, then accepts if the
          target is higher there.
        </DemoLI>
        <DemoLI>
          It also accepts downhill moves, with probability p(new)/p(old). Reject and
          it stays put and re-records the same point.
        </DemoLI>
        <DemoLI>
          The white dots are the kept samples piling up, and they fill in exactly the
          bright regions of the heatmap, with no normalization ever computed.
        </DemoLI>
      </DemoUL>
      <DemoP>
        <b>PROPOSAL STEP</b> is everything. Shrink σ and acceptance climbs toward
        100%, but the green trail barely moves and the samples are so correlated you
        would need millions for a few independent ones. Grow σ and the chain leaps
        into the dark, gets rejected over and over, and freezes in place. On the
        Bimodal target, small steps can trap the chain in one mode for ages. On the
        Banana, no single σ fits the curved ridge, which is exactly why practitioners
        reach for adaptive, Hamiltonian or NUTS samplers.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Markov chain Monte Carlo is how Bayesian inference is actually done when the
        posterior has no closed form: you sample it instead of solving it. It turns{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bayes/`} style={{ color: "#a855f7" }}>Bayes' rule</a>{" "}
        from "needs a conjugate prior" into "works for any model you can write down,"
        and powers Stan, PyMC, and the inference behind hierarchical models, topic
        models, and Bayesian neural nets. The accept-worse-with-probability rule is
        the same Metropolis criterion behind{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/simulated-annealing/`} style={{ color: "#a855f7" }}>simulated annealing</a>,
        and the resulting sample cloud is a Monte-Carlo stand-in for the density a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kernel-density/`} style={{ color: "#a855f7" }}>kernel density estimate</a>{" "}
        would smooth.
      </DemoP>
      <DemoP>
        Caveats: MCMC samples are correlated, not independent, so effective sample size is far below the raw count, and you must discard burn-in and check
        convergence (trace plots, R-hat across multiple chains). Random-walk
        Metropolis mixes badly in high dimensions and across separated modes, so
        modern practice uses gradient-informed samplers (Hamiltonian Monte Carlo,
        NUTS) or, for speed over exactness, variational inference. Diagnosing "has it
        converged?" is genuinely hard. A chain can look healthy while having never
        visited a whole mode.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="MCMC (Metropolis-Hastings)"
      subtitle="Sample a distribution you cannot normalize by walking around in it. Tune the step size and watch the chain mix, crawl or get stuck."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the distribution to sample, seen from above, brighter where it is more likely. The green dot is the chain and white dots are the samples it keeps. Bottom: the trace plot, the horizontal position at every step. A healthy trace looks like dense noise across the full height.",
  tries: [
    { ask: "Use tiny steps of 0.05. Acceptance goes up. Is that good?",
      set: { "// PROPOSAL STEP  sigma": 0.05 }, do: ["RESTART", "RESUME"], after: 4500, check: ["ACCEPTANCE RATE > 85%"],
      see: "No. Over 90% of steps are accepted, yet the chain wanders slowly inside one blob and never sees the other. The trace drifts like a snake.",
      why: "Nearly every tiny step is accepted because it changes almost nothing. Neighboring samples are near copies, so thousands of them are worth only a handful." },
    { ask: "Now 1.2. More rejections. Is that bad?",
      set: { "// PROPOSAL STEP  sigma": 1.2 }, do: ["RESTART", "RESUME"], after: 4500, check: ["ACCEPTANCE RATE < 50%"],
      see: "It is much better. Most proposals are refused, but the chain keeps jumping between the two blobs, and the same number of steps is worth many more independent samples.",
      why: "A rejected proposal costs one step. An accepted long jump buys a nearly independent sample. In a few dimensions, accepting a quarter to a half of the proposals usually works best." },
    { ask: "Try the curved ridge with the same large step.",
      set: { "// TARGET": "Banana", "// PROPOSAL STEP  sigma": 1.2 }, do: ["RESTART", "RESUME"], after: 4500, check: ["ACCEPTANCE RATE < 45%"],
      see: "It works, but slowly. The trace shows flat stretches, where the chain sits still because every proposal falls off the ridge.",
      why: "The ridge is long in one direction and thin in the other, so no single step size fits both. Hamiltonian Monte Carlo uses the gradient to follow the curve." },
  ],
  math: [String.raw`\text{accept with probability }\min\!\Big(1,\ \frac{p(x')}{p(x)}\Big)`, "Only a ratio appears, so the normalizing constant cancels. That is why MCMC works on posteriors you cannot normalize."],
  trap: "Judging a chain by its acceptance rate, or trusting a single chain that looks settled. A chain stuck in one blob looks perfectly healthy. Run several from different starts and compare them.",
  say: "MCMC draws dependent samples whose long-run frequencies match the target. I run several chains, discard the warm-up, then check the trace plots, R-hat close to 1 and the effective sample size before I trust any estimate.",
};

window.mountDemo(<MCMCDemo />);
