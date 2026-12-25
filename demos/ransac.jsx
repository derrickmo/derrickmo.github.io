// demos/ransac.jsx — RANSAC line fitting against least squares.
// Real algorithm: sample two points, count inliers, keep the best consensus, refit.
// The whole lesson is the side-by-side: one outlier drags least squares, and does
// not move RANSAC at all.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 740, H = 440, P = 440;   // the points use a P x P square, the search log the rest
const C_IN = "#34d399", C_OUT = "#f87171", C_RANSAC = "#60a5fa", C_LS = "#c084fc";

// Seeded RNG so a run is reproducible — re-seeding is then a real experiment
// rather than a reshuffle you cannot repeat.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; };
}

// TOTAL least squares, via the principal direction of the scatter. Fitting y = mx + c
// would be simpler and cannot represent a vertical line at all — and this demo lets
// you click points anywhere, so vertical is reachable.
function fitTLS(pts) {
  const n = pts.length;
  if (n < 2) return null;
  let mx = 0, my = 0;
  for (const p of pts) { mx += p.x; my += p.y; }
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) { const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { px: mx, py: my, nx: -Math.sin(theta), ny: Math.cos(theta) };
}

const distTo = (l, p) => Math.abs((p.x - l.px) * l.nx + (p.y - l.py) * l.ny);

function ransac(pts, thresh, iters, seed) {
  const rand = rng(seed);
  let best = null, bestInliers = [], log = [];
  for (let i = 0; i < iters; i++) {
    const a = pts[Math.floor(rand() * pts.length)];
    const b = pts[Math.floor(rand() * pts.length)];
    if (!a || !b || a === b) { log.push([0, bestInliers.length]); continue; }
    const cand = fitTLS([a, b]);
    const inl = pts.filter((p) => distTo(cand, p) <= thresh);
    if (inl.length > bestInliers.length) { best = cand; bestInliers = inl; }
    log.push([inl.length, bestInliers.length]);
  }
  // Refit on the whole consensus set. The two-point hypothesis is only a proposal —
  // skipping this step is the most common way a correct-looking RANSAC underperforms.
  return { line: bestInliers.length >= 2 ? fitTLS(bestInliers) : best, inliers: bestInliers, log };
}

const TRUE_M = 0.8, TRUE_C = 0.05;
// Average distance between a fitted line and the true one, measured from points along the true line.
const offBy = (l) => { if (!l) return 1; let s = 0; for (let i = 0; i <= 18; i++) { const x = -0.9 + i * 0.1; s += distTo(l, { x, y: TRUE_M * x + TRUE_C }); } return s / 19; };
function genData(nTotal, outlierPct, noise, seed, kind) {
  const rand = rng(seed), pts = [];
  const nOut = Math.round(nTotal * outlierPct / 100);
  for (let i = 0; i < nTotal - nOut; i++) {
    const x = rand() * 1.8 - 0.9;
    pts.push({ x, y: TRUE_M * x + TRUE_C + (rand() - 0.5) * noise, planted: "in" });
  }
  for (let i = 0; i < nOut; i++) {
    const u = rand(), v = rand();
    if (kind === "side") pts.push({ x: -0.9 + u * 0.75, y: 0.25 + v * 0.7, planted: "out" });              // all in one corner
    else if (kind === "line") { const x = u * 1.8 - 0.9; pts.push({ x, y: -0.7 * x - 0.1 + (v - 0.5) * noise, planted: "out" }); }   // a line of their own
    else pts.push({ x: u * 1.9 - 0.95, y: v * 1.9 - 0.95, planted: "out" });
  }
  return pts;
}

function RansacDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [n, setN] = _useState(120);
  const [outlierPct, setOutlierPct] = _useState(40);
  const [thresh, setThresh] = _useState(0.06);
  const [iters, setIters] = _useState(200);
  const [kind, setKind] = _useState("side");
  const [showLS, setShowLS] = _useState("yes");
  const [seed, setSeed] = _useState(7);
  const dataRef = _useRef(genData(120, 40, 0.05, 7, "side"));
  const [stats, setStats] = _useState({ inliers: 0, mR: 0, mL: 0, need: 0 });

  const toPx = (x, y) => [(x + 1) / 2 * P, (1 - y) / 2 * P];

  function drawLine(ctx, line, color, dash) {
    if (!line) return;
    // Draw as a segment across the viewport using the line's direction (perp to normal).
    const dx = -line.ny, dy = line.nx, L = 4;
    const [x1, y1] = toPx(line.px - dx * L, line.py - dy * L);
    const [x2, y2] = toPx(line.px + dx * L, line.py + dy * L);
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, P, P); ctx.clip();

    const pts = dataRef.current;
    const rs = ransac(pts, thresh, iters, seed);
    const ls = fitTLS(pts);
    const inSet = new Set(rs.inliers);

    // The threshold band, so the parameter is visible rather than abstract.
    if (rs.line) {
      const dx = -rs.line.ny, dy = rs.line.nx, L = 4;
      ctx.save(); ctx.fillStyle = "rgba(96,165,250,0.10)";
      ctx.beginPath();
      const corners = [
        [rs.line.px - dx * L + rs.line.nx * thresh, rs.line.py - dy * L + rs.line.ny * thresh],
        [rs.line.px + dx * L + rs.line.nx * thresh, rs.line.py + dy * L + rs.line.ny * thresh],
        [rs.line.px + dx * L - rs.line.nx * thresh, rs.line.py + dy * L - rs.line.ny * thresh],
        [rs.line.px - dx * L - rs.line.nx * thresh, rs.line.py - dy * L - rs.line.ny * thresh],
      ].map(([x, y]) => toPx(x, y));
      ctx.moveTo(corners[0][0], corners[0][1]);
      corners.slice(1).forEach((c) => ctx.lineTo(c[0], c[1]));
      ctx.closePath(); ctx.fill(); ctx.restore();
    }

    if (showLS === "yes") drawLine(ctx, ls, C_LS, [7, 5]);
    drawLine(ctx, rs.line, C_RANSAC);

    for (const p of pts) {
      const [px, py] = toPx(p.x, p.y);
      const isIn = inSet.has(p);
      ctx.fillStyle = isIn ? C_IN : C_OUT;
      ctx.globalAlpha = isIn ? 0.95 : 0.55;
      ctx.beginPath(); ctx.arc(px, py, isIn ? 3.6 : 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore(); ctx.strokeStyle = "rgba(148,163,184,0.2)"; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, P - 1, P - 1);

    // every guess so far: how many points agreed with it
    const m = rs.log.length, a = window.drawAxes(ctx, [494, 40, W - 14, 330], { x: [1, Math.max(2, m)], y: [0, pts.length], xTicks: [1, m], yTicks: [0, Math.round(pts.length / 2), pts.length], xLabel: "guess number", yLabel: "POINTS THAT AGREE WITH EACH GUESS" });
    ctx.fillStyle = "rgba(148,163,184,0.65)"; rs.log.forEach(([q], i) => { ctx.beginPath(); ctx.arc(a.sx(i + 1), a.sy(q), 1.8, 0, 7); ctx.fill(); });
    ctx.strokeStyle = C_RANSAC; ctx.lineWidth = 2; ctx.beginPath(); rs.log.forEach(([, q], i) => (i ? ctx.lineTo(a.sx(i + 1), a.sy(q)) : ctx.moveTo(a.sx(1), a.sy(q)))); ctx.stroke();
    ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#94a3b8"; ctx.fillText("gray: one guess through 2 random points", 494, 376); ctx.fillStyle = C_RANSAC; ctx.fillText("blue: the best one so far", 494, 392);

    // How many iterations you would NEED for a 99% chance of one clean sample.
    const w = rs.inliers.length / Math.max(1, pts.length);
    const need = w > 0 && w < 1 ? Math.ceil(Math.log(0.01) / Math.log(1 - w * w)) : 1;
    setStats({
      inliers: rs.inliers.length,
      mR: offBy(rs.line),
      mL: offBy(ls),
      need: Math.min(need, 99999),
    });
  }

  function onDown(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * W / P * 2 - 1; if (x > 1) return;
    const y = 1 - (e.clientY - rect.top) / rect.height * H / P * 2;
    dataRef.current.push({ x, y, planted: "manual" });
    draw();
  }

  function reseed(next) {
    const s = next == null ? Math.floor(Math.random() * 1e6) : next;
    setSeed(s);
    dataRef.current = genData(n, outlierPct, 0.05, s);
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
    // eslint-disable-next-line
  }, []);
  _useEffect(() => { dataRef.current = genData(n, outlierPct, 0.05, seed, kind); draw(); /* eslint-disable-next-line */ }, [n, outlierPct, seed, kind]);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [thresh, iters, showLS]);

  const fmt = (m) => (Number.isFinite(m) ? m.toFixed(3) : "vertical");
  const stage = (
    <canvas ref={canvasRef} onPointerDown={onDown}
      style={{ touchAction: "none", cursor: "crosshair", maxWidth: "100%", borderRadius: 4 }} />
  );
  const controls = (
    <ControlGroup>
      <Slider label="// OUTLIERS (%)" min={0} max={70} value={outlierPct} onChange={setOutlierPct} tone="violet"
        help="What fraction of the points are pure noise rather than samples from the line. Least squares degrades from the first one. RANSAC holds all the way to 70% here, because uniform noise never forms a larger consensus than the real line. Structured outliers are what break it, not the count." />
      <SegmentedControl label="// OUTLIERS ARE" value={kind} onChange={setKind}
        options={[{ value: "scattered", label: "Scattered" }, { value: "side", label: "On one side" }, { value: "line", label: "A second line" }]}
        help="Scattered noise pulls least squares from all sides and partly cancels. Noise on one side does not. A second line is the case that can fool RANSAC too." />
      <Slider label="// INLIER THRESHOLD" min={0.01} max={0.3} step={0.01} value={thresh} onChange={setThresh}
        help="How close a point must be to count as agreeing with a hypothesis, the shaded band. Too tight and no hypothesis gathers support; too loose and outliers are counted as inliers, which is the same as not using RANSAC." />
      <Slider label="// ITERATIONS" min={1} max={500} value={iters} onChange={setIters}
        help="How many random two-point hypotheses to try. The readout below shows how many you actually NEED for a 99% chance of drawing one outlier-free pair. Beyond that you are paying for nothing." />
      <Slider label="// POINTS" min={20} max={300} value={n} onChange={setN}
        help="Total sample size. More data does NOT rescue least squares here. The bias from outliers does not average away, it is a property of the estimator." />
      <SegmentedControl label="// SHOW LEAST SQUARES" value={showLS} onChange={setShowLS}
        options={[{ value: "yes", label: "Show" }, { value: "no", label: "Hide" }]}
        help="The dashed violet line fits every point by minimizing squared distance. Squaring is what makes it fragile: one far-away point contributes enormously." />
      <DemoButton onClick={() => reseed()} primary>NEW SAMPLE</DemoButton>
      <StatReadout label="CONSENSUS (INLIERS)" value={`${stats.inliers} / ${dataRef.current.length}`} accent={C_IN} />
      <StatReadout label="RANSAC IS OFF BY" value={fmt(stats.mR)} accent={C_RANSAC} />
      <StatReadout label="LEAST SQUARES IS OFF BY" value={fmt(stats.mL)} accent={C_LS} />
      <StatReadout label="ITERATIONS NEEDED (99%)" value={String(stats.need)} accent="#fbbf24" />
      <Legend items={[
        { color: C_IN, label: "INLIER" },
        { color: C_OUT, label: "OUTLIER" },
        { color: C_RANSAC, label: "RANSAC" },
        { color: C_LS, label: "LEAST SQUARES" },
      ]} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>
        Click in the plot to add a point.
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Least squares minimizes the <i>squared</i> distance to every point, so a point
        far from the line contributes enormously and has no way to decline. One bad
        measurement tilts the whole fit. RANSAC inverts the problem: guess a model from
        the smallest possible sample, two points for a line, count how many points
        agree with it, and keep the guess with the largest agreeing set.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Push <b>outliers</b> up. The dashed least squares line is dragged toward them
          and the blue one stays on the data.
        </DemoLI>
        <DemoLI>
          The chart shows why it works: most guesses win only a handful of votes, and a
          guess through two good points wins almost all good points at once.
        </DemoLI>
        <DemoLI>
          More than half of the data can be wrong, as long as the wrong points do not
          agree with each other.
        </DemoLI>
      </DemoUL>
      <DemoP>
        What actually breaks RANSAC is outliers with structure of their own, a second
        line or a repeated pattern, since then the largest agreeing set may not be the
        one you wanted. Set <b>OUTLIERS ARE</b> to a second line to see it. Then click to
        drop a single point far from the line: least squares lurches toward it and RANSAC
        does not move at all. The number of <b>iterations needed</b> is estimated from the
        largest agreeing set found so far, so it can be too optimistic if that set is wrong.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        RANSAC is the workhorse of geometric vision. Matching two photographs produces
        hundreds of candidate correspondences of which many are wrong, and RANSAC is what
        recovers the homography, the fundamental matrix, or the camera pose from them: structure-from-motion, panorama stitching and visual SLAM all have it in the inner
        loop. The model changes; the sample-count-keep-best skeleton does not.
      </DemoP>
      <DemoP>
        The wider idea is <b>robust estimation</b>: an estimator's breakdown point is the
        fraction of arbitrary corruption it tolerates before returning nonsense. The mean
        has a breakdown point of zero and the median has one of a half, and that is the
        same distinction you are watching here. It is why Huber loss appears in regression,
        why detection pipelines use trimmed statistics, and why the iteration count is{" "}
        <i>calculable</i> rather than guessed. The readout uses N = log(1 − p) / log(1 − w²).
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="RANSAC"
      subtitle="Half of your data is wrong and you do not know which half. Guess, count who agrees, repeat."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Green points agree with the blue RANSAC line, red ones do not. The dashed line is ordinary least squares. On the right, each gray dot is one guess and shows how many points agreed with it.",
  tries: [
    { ask: "40% of the points are wrong and sit in one corner. Which line do you trust?",
      set: { "// OUTLIERS ARE": "On one side", "// OUTLIERS (%)": 40 }, do: [], after: 400, check: ["LEAST SQUARES IS OFF BY > 0.1", "RANSAC IS OFF BY < 0.02"],
      see: "Least squares is pulled away from every single good point. RANSAC ignores the corner.",
      why: "Least squares has to please all points, and squaring gives distant ones the loudest voice. RANSAC only counts who agrees." },
    { ask: "Allow just 5 guesses with 70% outliers.",
      set: { "// OUTLIERS (%)": 70, "// ITERATIONS": 5 }, do: [], after: 400, check: ["RANSAC IS OFF BY > 0.1"],
      see: "It fails. None of the 5 guesses used two good points.",
      why: "A guess is clean with probability 0.3 × 0.3 = 9%. For a 99% chance of at least one clean guess you need about 50." },
    { ask: "Let 60% of the points lie on a second line.",
      set: { "// OUTLIERS (%)": 60, "// OUTLIERS ARE": "A second line" }, do: [], after: 400, check: ["RANSAC IS OFF BY > 0.1"],
      see: "RANSAC picks the wrong line, with full confidence.",
      why: "It finds the largest group that agrees, not the right one. If the wrong points agree with each other and are the majority, they win." },
  ],
  math: [String.raw`N=\frac{\log(1-p)}{\log(1-w^s)}`, "Guesses needed for confidence p, if a share w of the points is good and each guess uses s points. It grows fast with s."],
  trap: "Leaving out the last step: fit again using all agreeing points. The line through only two noisy points is just a rough proposal.",
  say: "RANSAC fits a model to a minimal random sample, counts the inliers, repeats and then refits on the best set. It handles more than half outliers. I would use it to estimate a homography from feature matches. It needs a threshold, and minimal samples matter because the cost grows exponentially with their size.",
};

window.mountDemo(<RansacDemo />);
