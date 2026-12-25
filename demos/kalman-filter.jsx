// demos/kalman-filter.jsx — 1D Kalman filter (constant-velocity model), live.
//
// A real 2-state Kalman filter tracks a maneuvering target from noisy position
// measurements. State x = [position, velocity], constant-velocity transition
//   F = [[1, dt],[0, 1]],  measure position only  H = [1, 0].
// Each step:  predict  x⁻=Fx, P⁻=FPFᵀ+Q   then  update with gain
//   K = P⁻Hᵀ(HP⁻Hᵀ+R)⁻¹,  x = x⁻ + K(z − Hx⁻),  P = (I−KH)P⁻.
// The true track is a sum of sines (so the constant-velocity model is wrong and
// must adapt). Process-noise Q says "trust the model less"; measurement-noise R
// says "trust the sensor less" — the gain K balances them. We plot true position,
// raw measurements, the filtered estimate, and its ±2σ uncertainty band, and we
// score estimate-RMSE vs raw-measurement-RMSE so you can see the filter actually
// beats its own sensor.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 560, H = 460;
const WIN = 96;           // visible time window (steps)
const DT = 1;

function KalmanDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const rafRef = _useRef(0);
  const [qNoise, setQNoise] = _useState(-1);     // process noise intensity, as a power of ten
  const [rNoise, setRNoise] = _useState(18);    // measurement noise std (world units)
  const [showBand, setShowBand] = _useState(true);
  const [cut, setCut] = _useState(false);       // sensor offline: predict only
  const [running, setRunning] = _useState(true);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const sim = _useRef(null);

  function rng(s0) { let s = s0 >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // true target position at time t (world units): a smooth maneuvering track
  function truePos(t) {
    return 80 * Math.sin(t * 0.035) + 24 * Math.sin(t * 0.08 + 1.1);
  }

  function reset() {
    const r = rng(seed * 2246822519 + 13);
    sim.current = {
      r, t: 0,
      x: [truePos(0), 0],                 // initial state estimate
      P: [[400, 0], [0, 400]],            // initial covariance (uncertain)
      hist: [],                            // {t, tru, meas, est, std}
      K0: 0,
    };
    // Start with a full window, so a changed setting shows its effect at once.
    for (let i = 0; i < WIN; i++) step(false);
    setTick(t => t + 1);
  }
  _useEffect(() => { reset(); /* eslint-disable-next-line */ }, [seed, qNoise, rNoise]);

  function step(offline = cut) {
    const st = sim.current; if (!st) return;
    const { r } = st;
    const q = Math.pow(10, qNoise), Rvar = rNoise * rNoise;
    st.t += 1;
    const tru = truePos(st.t);
    const meas = tru + randn(r) * rNoise;

    // --- predict ---
    let [p, v] = st.x;
    const P = st.P;
    const xp0 = p + v * DT, xp1 = v;
    // Pp = F P Fᵀ + Q   (F = [[1,dt],[0,1]])
    const dt = DT;
    const FP00 = P[0][0] + dt * P[1][0], FP01 = P[0][1] + dt * P[1][1];
    const FP10 = P[1][0],                FP11 = P[1][1];
    let Pp00 = FP00 + dt * FP01, Pp01 = FP01;
    let Pp10 = FP10 + dt * FP11, Pp11 = FP11;
    // process noise Q = q * [[dt³/3, dt²/2],[dt²/2, dt]]
    Pp00 += q * (dt * dt * dt / 3); Pp01 += q * (dt * dt / 2);
    Pp10 += q * (dt * dt / 2);      Pp11 += q * dt;

    // --- update (H = [1,0]) ---
    const S = Pp00 + Rvar;
    // With no measurement there is no correction, and the uncertainty only grows.
    const K0 = offline ? 0 : Pp00 / S, K1 = offline ? 0 : Pp10 / S;
    const y = meas - xp0;
    const ex = xp0 + K0 * y, ev = xp1 + K1 * y;
    const nP00 = (1 - K0) * Pp00, nP01 = (1 - K0) * Pp01;
    const nP10 = Pp10 - K1 * Pp00, nP11 = Pp11 - K1 * Pp01;
    st.x = [ex, ev];
    st.P = [[nP00, nP01], [nP10, nP11]];
    st.K0 = K0;

    const std = Math.sqrt(Math.max(0, nP00));
    st.hist.push({ t: st.t, tru, meas: offline ? null : meas, est: ex, std });
    if (st.hist.length > WIN) st.hist.shift();
  }

  _useEffect(() => {
    let last = performance.now();
    const tick = (now) => {
      if (running && now - last > 70) { last = now; step(); setTick(t => t + 1); }
      draw();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    /* eslint-disable-next-line */
  }, [running, qNoise, rNoise, showBand, cut]);

  // RMSE computed from the current visible window (honest, matches what you see)
  function windowRMSE() {
    const st = sim.current; if (!st || !st.hist.length) return { est: 0, meas: 0 };
    let se = 0, me = 0, m = 0, inside = 0;
    for (const h of st.hist) { se += (h.est - h.tru) ** 2; if (h.meas !== null) { me += (h.meas - h.tru) ** 2; m++; } inside += Math.abs(h.est - h.tru) <= 2 * h.std; }
    return { est: Math.sqrt(se / st.hist.length), meas: Math.sqrt(me / Math.max(1, m)), inside: inside / st.hist.length };
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const st = sim.current; if (!st) return;
    const hist = st.hist;

    const padL = 16, padR = 16, padT = 34, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const SCALE = plotH / 2 / 125;     // world ±125 -> half height
    const midY = padT + plotH / 2;
    const PX = (i) => padL + (i / (WIN - 1)) * plotW;
    const PY = (p) => midY - p * SCALE;

    // axes / midline
    ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, midY); ctx.lineTo(W - padR, midY); ctx.stroke();
    ctx.fillStyle = "#94a3b8"; ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText("POSITION OVER TIME", padL, 20); ctx.textAlign = "right"; ctx.fillText("now →", W - padR, H - 8); ctx.textAlign = "left";
    if (cut) { ctx.fillStyle = "#f87171"; ctx.fillText("SENSOR OFF: PREDICTION ONLY", padL + 160, 20); }

    if (hist.length > 1) {
      ctx.save(); ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      // ±2σ uncertainty band
      if (showBand) {
        ctx.beginPath();
        for (let i = 0; i < hist.length; i++) { const x = PX(i), y = PY(hist[i].est + 2 * hist[i].std); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        for (let i = hist.length - 1; i >= 0; i--) { const x = PX(i), y = PY(hist[i].est - 2 * hist[i].std); ctx.lineTo(x, y); }
        ctx.closePath(); ctx.fillStyle = "rgba(168,85,247,0.16)"; ctx.fill();
      }
      // true track
      ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < hist.length; i++) { const x = PX(i), y = PY(hist[i].tru); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
      // estimate
      ctx.strokeStyle = "#a855f7"; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < hist.length; i++) { const x = PX(i), y = PY(hist[i].est); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
      // measurements
      ctx.fillStyle = "rgba(96,165,250,0.85)";
      for (let i = 0; i < hist.length; i++) if (hist[i].meas !== null) { ctx.beginPath(); ctx.arc(PX(i), PY(hist[i].meas), 2.4, 0, 7); ctx.fill(); }
      // current estimate head
      const li = hist.length - 1;
      ctx.fillStyle = "#a855f7"; ctx.beginPath(); ctx.arc(PX(li), PY(hist[li].est), 4.5, 0, 7); ctx.fill(); ctx.restore();
    }
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const st = sim.current;
  const rm = windowRMSE();
  const lift = rm.meas > 1e-6 ? rm.meas / Math.max(1e-6, rm.est) : 1;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// SENSOR NOISE" min={2} max={40} step={1} value={rNoise} onChange={setRNoise} tone="violet"
        help="Std-dev of the sensor noise (blue dots). Bigger R = noisier sensor, so the filter leans on its motion model and the estimate smooths more (gain K shrinks)." />
      <Slider label="// PROCESS NOISE Q (10^n)" min={-4} max={3} step={0.5} value={qNoise} onChange={setQNoise}
        help="How much the filter distrusts its constant-velocity model. Raise Q to track sharp maneuvers (gain K grows, estimate hugs measurements); lower Q for a smoother but laggier track that overshoots on turns." />
      <Toggle label="SHOW 2-SIGMA BAND" checked={showBand} onChange={setShowBand}
        help="Shade the estimate's ±2 standard-deviation interval from the covariance P. It widens during prediction and snaps tighter after each measurement update." />
      <Toggle label="// CUT THE SENSOR" checked={cut} onChange={setCut}
        help="Stop the measurements, as when a car loses GPS in a tunnel. The filter keeps predicting from its last speed, and the band widens at every step." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RESUME"}</DemoButton>
        <DemoButton onClick={() => setSeed(s => s + 1)}>RESTART</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ESTIMATE RMSE" value={st ? rm.est.toFixed(1) : "—"} accent="#a855f7" />
        <StatReadout label="SENSOR RMSE" value={st ? rm.meas.toFixed(1) : "—"} accent="#60a5fa" />
        <StatReadout label="KALMAN GAIN K" value={st ? st.K0.toFixed(2) : "—"} accent="#34d399" />
        <StatReadout label="NOISE REDUCED" value={st ? lift.toFixed(2) + "x" : "—"} accent="#fbbf24" />
        <StatReadout label="TRUTH INSIDE BAND" value={st ? Math.round(rm.inside * 100) + "%" : "—"} accent={rm.inside > 0.85 ? "#34d399" : "#f87171"} />
      </div>
      <Legend items={[
        { color: "#34d399", label: "true position" },
        { color: "#60a5fa", label: "measurement" },
        { color: "#a855f7", label: "KF estimate ±2σ" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The green curve is where the target really is. The blue dots are all the
        filter ever sees, the same position buried in sensor noise. The purple line
        is the Kalman estimate and the shaded band is its own sense of how unsure it
        is, &plusmn;2σ. Each tick it does two things:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Predict</b> the next position from a constant-velocity model, and the
          band widens.
        </DemoLI>
        <DemoLI>
          <b>Update</b> toward the new measurement by an amount set by the Kalman
          gain K, and the band snaps tight.
        </DemoLI>
        <DemoLI>
          K is the optimal blend of "how much do I trust my model" against "how much
          do I trust this sensor".
        </DemoLI>
      </DemoUL>
      <DemoP>
        Watch <b>NOISE REDUCED</b>: at the opening settings the estimate has about half
        the error of the raw sensor. Two more things to look at:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>TRUTH INSIDE BAND</b> should sit near 95%. If it is much lower, the
          filter is too sure of itself.
        </DemoLI>
        <DemoLI>
          <b>CUT THE SENSOR</b> and the estimate coasts on its last known speed while
          the band widens. Turn it back on and one good measurement pulls it in.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The Kalman filter is the optimal recursive estimator for a linear system with Gaussian noise, exact Bayesian belief updating where the belief stays
        Gaussian, so you only carry a mean and covariance. It runs everywhere state
        must be inferred from noisy streams: GPS/IMU sensor fusion, robotics and
        SLAM, flight control, object tracking, even smoothing financial series. It's
        the continuous-state cousin of the discrete-state filtering you'd do with an{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/markov/`} style={{ color: "#a855f7" }}>HMM</a>,
        and the recursive-Bayes idea ties back to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bayes/`} style={{ color: "#a855f7" }}>Bayesian updating</a>.
      </DemoP>
      <DemoP>
        Caveats: optimality assumes the model (F), noise covariances (Q, R), and
        linearity are all correct and Gaussian. Get them wrong and the filter is
        confidently off, or diverges. Real targets maneuver and sensors are
        nonlinear, which is why practitioners reach for the Extended or Unscented
        Kalman filter, or particle filters for multimodal beliefs. Tuning Q and R
        is the whole game, and it's the same denoise-by-prediction logic behind
        classical time-series{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/forecasting/`} style={{ color: "#a855f7" }}>forecasting</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Kalman Filter"
      subtitle="Track a moving target from noisy readings. Decide how far to trust the model and how far to trust the sensor."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Green is where the target really is. Blue dots are the noisy sensor readings, the only thing the filter sees. Violet is its estimate, and the shaded band is where it believes the truth lies 95% of the time. Time runs to the right.",
  tries: [
    { ask: "Tell the filter its motion model is almost perfect: Q at 10^-4. What goes wrong?",
      set: { "// PROCESS NOISE Q (10^n)": -4 }, do: [], after: 600, check: ["TRUTH INSIDE BAND < 85%"],
      see: "The estimate is smooth, late and wrong at every turn, while its band is very thin. The truth falls outside far more often than the 5% it promises.",
      why: "With a tiny Q the filter trusts its constant-speed model over the sensor. It is confident and wrong, which is the worst way for a filter to fail." },
    { ask: "Now the opposite, Q at 10^3.",
      set: { "// PROCESS NOISE Q (10^n)": 3 }, do: [], after: 600, check: ["KALMAN GAIN K > 0.7"],
      see: "The estimate jumps from dot to dot. Noise reduction falls to nearly 1x, so the filter does almost nothing.",
      why: "A large Q says the motion is unpredictable, so the gain goes toward 1 and the filter simply repeats the last reading." },
    { ask: "Cut the sensor for a few seconds. What happens to the band?",
      set: { "// CUT THE SENSOR": true }, do: ["RESUME", 3500], after: 300, check: ["KALMAN GAIN K < 0.01"],
      see: "It opens like a trumpet. The estimate continues in a straight line at the last known speed.",
      why: "Only the predict step runs, and every prediction adds uncertainty. When the sensor returns, the gain is large, so the first reading pulls the estimate in quickly." },
  ],
  math: [String.raw`\hat x=\hat x^{-}+K\,(z-\hat x^{-}),\qquad K=\frac{P^{-}}{P^{-}+R}`, "New estimate = prediction plus a share K of the surprise. K is large when the prediction is uncertain and small when the sensor is noisy."],
  trap: "Looking only at the error. Also check whether the truth falls inside the predicted band as often as it should. An overconfident filter ends up ignoring good measurements.",
  say: "It alternates two steps: predict with the motion model, which adds uncertainty, then correct with the measurement, which removes some. The gain weighs the two by their variances. It is optimal for linear systems with Gaussian noise. Otherwise I would use an extended or unscented filter, or a particle filter.",
};

window.mountDemo(<KalmanDemo />);
