// demos/clt.jsx — Central Limit Theorem: distribution of sample means → Gaussian.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 400, BINS = 64;
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

const normalPdf = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
const DISTS = {
  uniform: { mu: 0.5, sd: Math.sqrt(1 / 12), sample: () => Math.random(), pdf: (x) => (x >= 0 && x <= 1 ? 1 : 0) },
  exponential: { mu: 1, sd: 1, sample: () => -Math.log(1 - Math.random()), pdf: (x) => (x >= 0 ? Math.exp(-x) : 0) },
  bimodal: { mu: 0.5, sd: Math.sqrt(0.09 + 0.0025), sample: () => (Math.random() < 0.5 ? 0.2 : 0.8) + gauss() * 0.05, pdf: (x) => normalPdf(x, 0.2, 0.05) + normalPdf(x, 0.8, 0.05) },
};

function CLTDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const stateRef = _useRef({ bins: new Array(BINS).fill(0), count: 0, sum: 0, sumsq: 0 });
  const rafRef = _useRef(null);

  const [dist, setDist] = _useState("uniform");
  const [nn, setNn] = _useState(5);
  const [speed, setSpeed] = _useState(500);
  const [running, setRunning] = _useState(false);
  const [stats, setStats] = _useState({ count: 0, obs: 0, theo: 0 });
  const distRef = _useRef(dist), nRef = _useRef(nn), spRef = _useRef(speed);
  _useEffect(() => { distRef.current = dist; }, [dist]);
  _useEffect(() => { nRef.current = nn; }, [nn]);
  _useEffect(() => { spRef.current = speed; }, [speed]);

  const range = () => { const d = DISTS[distRef.current]; return [d.mu - 4 * d.sd, d.mu + 4 * d.sd]; };

  function reset() {
    setRunning(false);
    stateRef.current = { bins: new Array(BINS).fill(0), count: 0, sum: 0, sumsq: 0 };
    setStats({ count: 0, obs: 0, theo: +(DISTS[distRef.current].sd / Math.sqrt(nRef.current)).toFixed(3) });
    draw();
  }

  function addMeans(k) {
    const d = DISTS[distRef.current], n = nRef.current, s = stateRef.current;
    const [lo, hi] = range();
    for (let i = 0; i < k; i++) {
      let acc = 0; for (let j = 0; j < n; j++) acc += d.sample();
      const m = acc / n;
      const bi = Math.floor((m - lo) / (hi - lo) * BINS);
      if (bi >= 0 && bi < BINS) s.bins[bi]++;
      s.count++; s.sum += m; s.sumsq += m * m;
    }
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const s = stateRef.current, [lo, hi] = range(), bw = (hi - lo) / BINS, total = s.count || 1;
    const max = Math.max(1, ...s.bins);
    const baseY = H - 34, top = 30;
    // bars
    const cw = W / BINS;
    for (let i = 0; i < BINS; i++) {
      const h = (s.bins[i] / max) * (baseY - top);
      ctx.fillStyle = "rgba(192,132,252,0.55)";
      ctx.fillRect(i * cw + 1, baseY - h, cw - 1, h);
    }
    // theoretical normal (scaled to same peak as a fitted normal in density)
    const d = DISTS[distRef.current], sd = d.sd / Math.sqrt(nRef.current);
    // density -> bar-height units: barHeight(density) = density*bw*total, mapped by max
    ctx.strokeStyle = "#e0e7ff"; ctx.lineWidth = 2; ctx.beginPath();
    let started = false;
    for (let xp = 0; xp <= W; xp += 2) {
      const x = lo + (xp / W) * (hi - lo);
      const dens = normalPdf(x, d.mu, sd);
      const expectedCount = dens * bw * total;
      const h = (expectedCount / max) * (baseY - top);
      const y = baseY - h;
      if (!started) { ctx.moveTo(xp, y); started = true; } else ctx.lineTo(xp, y);
    }
    ctx.stroke();
    // axis
    ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.beginPath(); ctx.moveTo(0, baseY); ctx.lineTo(W, baseY); ctx.stroke();
    ctx.fillStyle = "#94a3b8"; ctx.font = "10px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
    window.niceTicks(lo, hi, 7).forEach((v) => { const X = (v - lo) / (hi - lo) * W; if (X > 14 && X < W - 14) ctx.fillText(String(+v.toFixed(2)), X, baseY + 14); });
    ctx.fillText("average of " + nRef.current + (nRef.current > 1 ? " draws" : " draw"), W / 2, H - 6);
    // where every draw comes from, on the same horizontal scale
    const ix = 12, iy = 26, iw = 150, ih = 60, pdf = d.pdf, xs = Array.from({ length: iw + 1 }, (_, i) => lo + i / iw * (hi - lo)), pm = Math.max(...xs.map(pdf));
    ctx.fillStyle = "rgba(6,12,28,0.9)"; ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.fillRect(ix, iy, iw, ih); ctx.strokeRect(ix, iy, iw, ih);
    ctx.fillStyle = "rgba(96,165,250,0.45)"; ctx.beginPath(); ctx.moveTo(ix, iy + ih); xs.forEach((x, i) => ctx.lineTo(ix + i, iy + ih - pdf(x) / pm * (ih - 8))); ctx.lineTo(ix + iw, iy + ih); ctx.fill();
    ctx.fillStyle = "#94a3b8"; ctx.textAlign = "left"; ctx.fillText("ONE DRAW", ix, iy - 7);

    const obs = s.count > 1 ? Math.sqrt(Math.max(0, s.sumsq / s.count - (s.sum / s.count) ** 2)) : 0;
    setStats({ count: s.count, obs: +obs.toFixed(3), theo: +sd.toFixed(3) });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    reset();
  }, []);
  _useEffect(() => { reset(); }, [dist, nn]);

  _useEffect(() => {
    if (!running) return;
    let alive = true; const due = window.makePacer();
    const loop = (t) => {
      if (!alive) return;
      const k = due(t, spRef.current); if (k) { addMeans(k); draw(); }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(rafRef.current); };
  }, [running]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// BASE DISTRIBUTION" value={dist} onChange={setDist}
        options={[{ value: "uniform", label: "Uniform" }, { value: "exponential", label: "Exponential" }, { value: "bimodal", label: "Bimodal" }]}
        help="The raw population each sample is drawn from. Uniform, a skewed exponential, or a two-humped bimodal. The CLT works no matter how non-Gaussian this is." />
      <Slider label="// SAMPLE SIZE (n)" min={1} max={50} value={nn} onChange={setNn} tone="violet"
        help="How many draws are averaged into each sample mean. Larger n makes the histogram more bell-shaped and narrower, with its spread shrinking as 1/√n." />
      <Slider label="// SPEED" min={20} max={3000} step={20} value={speed} onChange={setSpeed} suffix=" /s"
        help="How many averages are drawn per second. It changes the pace, not the statistics." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={reset}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="OBSERVED σ" value={stats.obs} accent="var(--violet-lt)" />
        <StatReadout label="σ/√n" value={stats.theo} accent="#e0e7ff" />
      </div>
      <StatReadout label="SAMPLE MEANS DRAWN" value={stats.count} />
      <Legend items={[{ color: "rgba(192,132,252,0.7)", label: "MEANS HISTOGRAM" }, { color: "#e0e7ff", label: "NORMAL σ/√n" }, { color: "rgba(96,165,250,0.6)", label: "THE SOURCE" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Pick any base distribution, even a lopsided <b>exponential</b> or a
        two-humped <b>bimodal</b>, then draw <i>n</i> samples, average them, and
        record that mean. Repeat thousands of times and the histogram of those means
        always converges to a <b>bell curve</b>. That is the Central Limit Theorem,
        and it is why the Gaussian shows up everywhere in statistics and ML.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The shape becomes normal regardless of how weird the source is. Set n = 1
          to see the raw distribution, then raise it.
        </DemoLI>
        <DemoLI>
          The spread shrinks. The standard deviation of the means is <i>σ/√n</i>, so
          quadrupling the sample size only halves the error.
        </DemoLI>
        <DemoLI>
          The readouts show the observed σ tracking that theory. This √n law
          underlies error bars, mini-batch gradient noise and confidence intervals
          alike.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The Central Limit Theorem is why the Gaussian is the default assumption
        across statistics and machine learning. The noise model in linear regression,
        the math behind least squares, Kalman filters, Gaussian processes and the
        i.i.d. error assumptions in A/B testing all lean on it, because sums and
        averages of many small random effects tend to a bell curve, so "assume
        normal" is usually a safe first move.
      </DemoP>
      <DemoP>
        The <i>σ/√n</i> shrinkage law is the quiet reason behind a lot of practice:
      </DemoP>
      <DemoUL>
        <DemoLI>Error bars and confidence intervals on a metric.</DemoLI>
        <DemoLI>
          Why a bigger validation set gives a more trustworthy accuracy number.
        </DemoLI>
        <DemoLI>
          Why estimates only improve with the <i>square root</i> of effort:
          quadrupling your data halves your uncertainty, it does not quarter it. The
          same √n shows up in mini-batch gradient noise, which is why larger batches
          give smoother but diminishing-returns updates.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Central Limit Theorem"
      subtitle="Average draws from any source, however odd its shape, and watch the averages settle into the same bell curve."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The small box is the source that every draw comes from. Each violet bar counts how often an average of n draws landed there. The white curve is the normal curve the theorem predicts, drawn before any data arrives.",
  tries: [
    { ask: "Average one draw at a time from the two-humped source. What does the histogram look like?",
      set: { "// BASE DISTRIBUTION": "Bimodal", "// SAMPLE SIZE (n)": 1, "// SPEED": 1500 }, do: ["RUN"], after: 2200, check: ["SAMPLE MEANS DRAWN > 1500"],
      see: "Exactly like the source: two humps, nothing like the white curve.",
      why: "An average of one number is that number. The theorem is about averages of many draws, not about raw data." },
    { ask: "Same source, n = 5. Is that already enough?",
      set: { "// BASE DISTRIBUTION": "Bimodal", "// SAMPLE SIZE (n)": 5, "// SPEED": 1500 }, do: ["RUN"], after: 2500, check: ["OBSERVED σ < 0.15"],
      see: "Not quite. There are still separate spikes, but their outline already follows the white curve.",
      why: "Each average depends mostly on how many of the five draws came from the right hump: 0 to 5, so six cases. That count is binomial, and a binomial approaches the normal." },
    { ask: "Use the lopsided exponential source, first at n = 30.",
      set: { "// BASE DISTRIBUTION": "Exponential", "// SAMPLE SIZE (n)": 30, "// SPEED": 1500 }, do: ["RUN"], after: 2500, check: ["OBSERVED σ < 0.2"],
      see: "The bars follow the normal curve closely, with only a slight lean to the right. The width is about 0.18, just as σ/√n says.",
      why: "Averaging washes out the shape of the source and keeps only its mean and its spread. The more skewed the source, the larger n has to be." },
  ],
  math: [String.raw`\bar X_n\ \approx\ \mathcal N\!\Big(\mu,\ \frac{\sigma^2}{n}\Big)`, "The average of n independent draws is close to normal, and its spread shrinks with the square root of n."],
  trap: "Claiming that with enough data, the data become normal. They do not. Only the distribution of the average does. It also needs a finite variance, so very heavy tails break it.",
  say: "Averages of many independent draws are approximately normal whatever the source looks like, as long as its variance is finite. That is why A/B tests can put an interval of about two standard errors on a mean. Halving that interval takes four times the data.",
};

window.mountDemo(<CLTDemo />);
