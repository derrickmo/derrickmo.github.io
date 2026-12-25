// demos/gradient-clipping.jsx — why exploding gradients need clipping.
//
// A steady slope that runs into a wall, the shape Pascanu et al. drew for recurrent networks.
// On the slope the gradient is ordinary. A walker that lands a little way inside the wall gets
// an enormous gradient back, and one unclipped step throws it across the map. Clipping rescales
// any gradient longer than a threshold τ:
//      g ← g · min(1, τ / ||g||)
// Same direction, bounded length. Both walkers run from the same start on the same surface.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 470;
const X0 = -1.6, X1 = 1.6, Y0 = -1.25, Y1 = 1.25;
const START = { x: 1.15, y: 0.95 };
const WALL = -0.5, SLOPE = 2.5;
const RED = "#f87171", GREEN = "#34d399";

// A steady slope that runs into a wall. The wall is where the gradient explodes: a walker that
// lands even slightly inside it is pushed back by a force that grows with the depth.
const stiff = (k) => 25 * k;
const lossAt = (k, x, y) => SLOPE * (x - WALL) + (x < WALL ? 0.5 * stiff(k) * (WALL - x) ** 2 : 0) + 0.25 * y * y + 0.05;
const gradAt = (k, x, y) => [SLOPE - (x < WALL ? stiff(k) * (WALL - x) : 0), 0.5 * y];
const newWalker = (k) => ({ x: START.x, y: START.y, path: [[START.x, START.y]], losses: [lossAt(k, START.x, START.y)], maxStep: 0, gone: 0 });

function GradientClippingDemo() {
  const canvasRef = _useRef(null);
  const bgRef = _useRef({});
  const dprRef = _useRef(1);
  const [lr, setLr] = _useState(0.06);
  const [tau, setTau] = _useState(3);
  const [k, setK] = _useState(12);
  const [speed, setSpeed] = _useState(8);
  const [running, setRunning] = _useState(true);
  const [, setTick] = _useState(0);
  const sim = _useRef(null);
  if (!sim.current) sim.current = { raw: newWalker(k), clip: newWalker(k), gMax: 0, step: 0 };

  function reset() { sim.current = { raw: newWalker(k), clip: newWalker(k), gMax: 0, step: 0 }; setTick(t => t + 1); }
  _useEffect(() => { reset(); /* eslint-disable-next-line */ }, [k, lr, tau]);

  function move(w, limit) {
    if (w.gone) return;
    const [gx, gy] = gradAt(k, w.x, w.y), n = Math.hypot(gx, gy), c = Math.min(1, limit / n);
    if (limit === Infinity) sim.current.gMax = Math.max(sim.current.gMax, n);
    w.x -= lr * c * gx; w.y -= lr * c * gy;
    w.maxStep = Math.max(w.maxStep, lr * c * n);
    w.path.push([w.x, w.y]); w.losses.push(lossAt(k, w.x, w.y));
    if (w.x < X0 || w.x > X1 || w.y < Y0 || w.y > Y1) w.gone = sim.current.step;
  }
  function stepOnce() {
    const st = sim.current; if (st.step >= 120) return true;
    st.step++; move(st.raw, Infinity); move(st.clip, tau); return false;
  }

  _useEffect(() => {
    if (!running) return;
    let raf, alive = true; const due = window.makePacer();
    const loop = (t) => {
      if (!alive) return;
      let n = due(t, speed), done = false; const any = n > 0;
      while (n-- > 0 && !done) done = stepOnce();
      if (any) setTick(v => v + 1);
      if (done) { setRunning(false); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
    /* eslint-disable-next-line */
  }, [running, speed, lr, tau, k]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const st = sim.current, mx = 34, my = 10, mw = W - 2 * mx + 14, mh = 300;
    const PX = (x) => mx + (x - X0) / (X1 - X0) * mw, PY = (y) => my + (1 - (y - Y0) / (Y1 - Y0)) * mh;

    // Painted once per wall; this function runs on every step.
    const s = dprRef.current, id = k + ":" + s;
    if (bgRef.current.id !== id) {
      const bg = document.createElement("canvas"); bg.width = Math.round(mw * s); bg.height = Math.round(mh * s);
      const b = bg.getContext("2d"); b.setTransform(s, 0, 0, s, 0, 0);
      window.paintSurface(b, 0, 0, mw, mh, (px, py) => Math.pow(Math.min(1, lossAt(k, X0 + px / mw * (X1 - X0), Y1 - py / mh * (Y1 - Y0)) / 9), 0.6), { step: 3 });
      bgRef.current = { id, bg };
    }
    ctx.drawImage(bgRef.current.bg, mx, my, mw, mh);
    ctx.font = "10px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; ctx.fillStyle = "#e2e8f0";
    ctx.fillText("WALL", PX(-1.25), my + mh - 10); ctx.fillText("STEADY SLOPE, DOWNHILL TO THE LEFT", PX(0.55), my + mh - 10);

    ctx.save(); ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip();
    for (const [w, color] of [[st.raw, RED], [st.clip, GREEN]]) {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      w.path.forEach((p, i) => { i ? ctx.lineTo(PX(p[0]), PY(p[1])) : ctx.moveTo(PX(p[0]), PY(p[1])); }); ctx.stroke();
      ctx.fillStyle = color; w.path.forEach((p) => { ctx.beginPath(); ctx.arc(PX(p[0]), PY(p[1]), 2.2, 0, 7); ctx.fill(); });
      if (!w.gone) { ctx.beginPath(); ctx.arc(PX(w.x), PY(w.y), 5, 0, 7); ctx.fill(); }
    }
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(PX(START.x), PY(START.y), 4, 0, 7); ctx.fill();
    ctx.restore();
    if (st.raw.gone) { ctx.textAlign = "right"; ctx.fillStyle = "#fecaca"; ctx.font = "700 11px JetBrains Mono, monospace"; ctx.fillText("THROWN OFF THE MAP AT STEP " + st.raw.gone, mx + mw - 10, my + 18); }

    // loss per step: what this looks like on a training dashboard
    const n = Math.max(30, st.step), lg = (v) => Math.log10(Math.max(0.05, Math.min(1000, v)));
    const { sx, sy } = window.drawAxes(ctx, [mx, 346, mx + mw, 436], { x: [0, n], y: [-1.3, 3], yTicks: [-1, 0, 1, 2, 3], yFmt: (p) => String(Math.pow(10, p)), xLabel: "step", yLabel: "loss (log scale)" });
    for (const [w, color] of [[st.raw, RED], [st.clip, GREEN]]) {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      w.losses.forEach((v, i) => { i ? ctx.lineTo(sx(i), sy(lg(v))) : ctx.moveTo(sx(0), sy(lg(v))); }); ctx.stroke();
      if (w.gone) { const X = sx(w.losses.length - 1), Y = sy(lg(w.losses[w.losses.length - 1])); ctx.beginPath(); ctx.moveTo(X - 4, Y - 4); ctx.lineTo(X + 4, Y + 4); ctx.moveTo(X + 4, Y - 4); ctx.lineTo(X - 4, Y + 4); ctx.stroke(); }
    }
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const st = sim.current;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// LEARNING RATE" min={0.01} max={0.12} step={0.005} value={lr} onChange={setLr}
        help="Step size for both walkers. It multiplies the gradient, so a large rate and a large gradient make a dangerous pair. Restarts the run." />
      <Slider label="// CLIP THRESHOLD τ" min={0.2} max={10} step={0.1} value={tau} onChange={setTau}
        help="The longest gradient the green walker accepts. Anything longer is shrunk to length τ with its direction kept. The slope here has a gradient of 2.5, so a τ below that slows down every step, not just the dangerous ones. Restarts the run." />
      <Slider label="// CLIFF STEEPNESS" min={4} max={20} step={1} value={k} onChange={setK}
        help="How fast the gradient grows inside the wall. Steeper means a bigger kick for the same mistake. Restarts the run." />
      <Slider label="// SPEED" min={1} max={40} step={1} value={speed} onChange={setSpeed} suffix=" steps/s"
        help="Steps per second. It changes the pace, not the result." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (!running && sim.current.step >= 120) reset(); setRunning(r => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { reset(); setRunning(true); }}>RESTART</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="STEP" value={st.step} />
        <StatReadout label="LARGEST GRADIENT" value={st.gMax.toFixed(1)} accent={RED} />
        <StatReadout label="LONGEST STEP, UNCLIPPED" value={st.raw.maxStep.toFixed(2)} accent={RED} />
        <StatReadout label="LONGEST STEP, CLIPPED" value={st.clip.maxStep.toFixed(2)} accent={GREEN} />
      </div>
      <StatReadout label="UNCLIPPED WALKER" value={st.raw.gone ? "OFF THE MAP" : "ON THE MAP"} accent={st.raw.gone ? RED : GREEN} />
      <Legend items={[
        { color: RED, label: "NOT CLIPPED" },
        { color: GREEN, label: "CLIPPED TO τ" },
        { color: "#fff", label: "START" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The loss falls steadily toward the left until it meets a wall. Both walkers
        run plain gradient descent from the same white dot, one with clipping and
        one without.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>On the slope</b> the gradient is 2.5 everywhere, below the threshold, so
          clipping does nothing and the two walkers move as one.
        </DemoLI>
        <DemoLI>
          <b>At the wall</b> a step lands slightly inside, and the gradient there is
          ten to twenty times larger and points back. The red walker multiplies all
          of it by the learning rate and is thrown off the map.
        </DemoLI>
        <DemoLI>
          <b>With clipping</b> the green walker gets the same gradient, keeps its
          direction and cuts its length to τ. It bounces off gently and stays at the
          foot of the wall, which is where the loss is lowest.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The lower chart is what this looks like on a training dashboard: a normal
        curve, then a spike that wipes out all the progress. If you have ever seen a
        loss jump by a factor of a hundred and turn into NaN, this is the picture
        behind it.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Gradient clipping (Pascanu et al., 2013) is standard equipment for training
        RNNs and large transformers, where rare sharp regions of the loss produce
        exploding gradients that would otherwise NaN out a run. Clip-by-norm, shown
        here, rescales the whole gradient vector; clip-by-value caps each coordinate.
        It is the explosion-side complement to the vanishing-gradient fixes you see
        in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/rnn-gates/`} style={{ color: "#a855f7" }}>RNN gates</a>,
        and it interacts with the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/optimizers/`} style={{ color: "#a855f7" }}>optimizer</a>{" "}
        and the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/lr-schedule/`} style={{ color: "#a855f7" }}>learning-rate schedule</a>,
        because warmup plus clipping is a common stability recipe.
      </DemoP>
      <DemoP>Three caveats:</DemoP>
      <DemoUL>
        <DemoLI>
          Clipping introduces bias. When it is active the step no longer follows the
          true gradient magnitude, which can slow convergence if τ is too low, so it
          is usually tuned as a safety rail such as global-norm 1.0 rather than an
          always-on regularizer.
        </DemoLI>
        <DemoLI>
          It treats a symptom, sharp loss geometry. Normalization, better
          initialization and architecture choices attack the cause.
        </DemoLI>
        <DemoLI>
          It only bounds the step it sees. It will not rescue a run that has already
          diverged.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Gradient Clipping"
      subtitle="One huge gradient can undo a whole training run. Race a clipped and an unclipped walker toward the same wall."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the loss surface from above. It slopes down to the left and then hits a wall, where the level lines crowd together. Both walkers start at the white dot and each small dot is one step. Bottom: the loss after every step, on a log scale.",
  tries: [
    { ask: "Both walkers reach the wall together. What happens to each of them there?",
      set: {  }, do: ["RESTART"], after: 3500, check: ["UNCLIPPED WALKER has OFF", "LONGEST STEP, UNCLIPPED > 1.5", "LONGEST STEP, CLIPPED < 0.2"],
      see: "Red is thrown off the map by a single step more than ten times longer than any before it. Green bounces back a little and stays at the foot of the wall.",
      why: "Just inside the wall the gradient is more than ten times larger than on the slope. Red multiplies all of it by the learning rate. Green keeps the direction but caps the length at τ." },
    { ask: "Clip much harder, at 0.5. Safer still, but what does it cost?",
      set: { "// CLIP THRESHOLD τ": 0.5, "// SPEED": 20 }, do: ["RESTART"], after: 3000, check: ["LONGEST STEP, CLIPPED < 0.04"],
      see: "Green crawls. It needs more than 50 steps to cover what it covered in 11 before.",
      why: "The gradient on the ordinary slope is 2.5, so now every step is clipped, not only the dangerous ones. You have quietly cut the learning rate by five." },
    { ask: "Turn clipping into a non-issue: drop the learning rate to 0.02. Does red survive?",
      set: { "// LEARNING RATE": 0.02, "// SPEED": 20 }, do: ["RESTART"], after: 4500, check: ["UNCLIPPED WALKER has ON THE", "LONGEST STEP, UNCLIPPED < 0.5"],
      see: "Yes. It bounces off the wall and comes back, and never leaves the map. It also takes three times as many steps to get there.",
      why: "The damage is learning rate times gradient. A small rate protects you everywhere and slows you everywhere. Clipping only acts where the gradient is large, so it lets you keep the faster rate." },
  ],
  math: [String.raw`g\leftarrow g\cdot\min\!\Big(1,\ \frac{\tau}{\lVert g\rVert}\Big)`, "If the gradient is longer than τ, shrink it to length τ. Its direction does not change. In practice the norm is taken over all parameters together."],
  trap: "Clipping each value separately and calling it the same thing. That changes the direction of the step. Clipping the global norm does not.",
  say: "Gradient clipping rescales the whole gradient when its norm goes above a threshold, often 1.0 for transformers. It keeps one bad batch or one sharp region from destroying the weights. I log the gradient norm, and if clipping is active on most steps I look for the real problem, usually the learning rate.",
};

window.mountDemo(<GradientClippingDemo />);
