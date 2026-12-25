// demos/gradient-descent.jsx - optimizer playground on 2D loss surfaces.
// Real SGD / Momentum / RMSProp / Adam descending real analytic gradients.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 380;

const SURFACES = {
  bowl: {
    label: "Ravine", domain: { xmin: -2.6, xmax: 2.6, ymin: -2.6, ymax: 2.6 },
    start: { x: -2.2, y: 2.2 },
    f: (x, y) => x * x + 6 * y * y,
    grad: (x, y) => [2 * x, 12 * y],
  },
  saddle: {
    label: "Saddle", domain: { xmin: -2.2, xmax: 2.2, ymin: -2.2, ymax: 2.2 },
    start: { x: -1.8, y: 0.06 },
    // x^2 - y^2 is the textbook saddle and it was WRONG here, because it is
    // unbounded below: every optimizer slid down the y axis for ever, hit the
    // clamp at the domain edge and parked there at loss -4.840 with gradient
    // norm 4.4, reporting DESCENDING while nothing descended. The quartic term
    // closes the surface, putting real minima at (0, +/-1.291) to reach, and
    // the constant keeps the loss at or above 0 so "loss" stays a loss.
    // The saddle itself is untouched: the gradient at the origin is still 0.
    f: (x, y) => x * x - y * y + 0.3 * y ** 4 + 0.8333,
    grad: (x, y) => [2 * x, -2 * y + 1.2 * y ** 3],
  },
  rosenbrock: {
    label: "Rosenbrock", domain: { xmin: -2, xmax: 2, ymin: -1, ymax: 3 },
    start: { x: -1.5, y: 2.6 },
    f: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
    grad: (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
  },
  ripples: {
    label: "Many minima", domain: { xmin: -2.4, xmax: 2.4, ymin: -2.4, ymax: 2.4 },
    start: { x: 1.95, y: 1.95 },
    f: (x, y) => Math.sin(3 * x) * Math.cos(3 * y) + 0.25 * (x * x + y * y),
    grad: (x, y) => [3 * Math.cos(3 * x) * Math.cos(3 * y) + 0.5 * x, -3 * Math.sin(3 * x) * Math.sin(3 * y) + 0.5 * y],
  },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function GradientDescentDemo() {
  const canvasRef = _useRef(null);
  const bgRef = _useRef(null);
  const pRef = _useRef({ x: 0, y: 0 });
  const pathRef = _useRef([]);
  const optRef = _useRef({});
  const rafRef = _useRef(null);
  const dprRef = _useRef(1);

  const [surf, setSurf] = _useState("bowl");
  const [opt, setOpt] = _useState("sgd");
  const [lr, setLr] = _useState(0.03);
  const [speed, setSpeed] = _useState(60);
  const [running, setRunning] = _useState(false);
  const [steps, setSteps] = _useState(0);
  const [loss, setLoss] = _useState(0);
  const [status, setStatus] = _useState("IDLE");

  const surfRef = _useRef(surf), optNameRef = _useRef(opt), lrRef = _useRef(lr), speedRef = _useRef(speed);
  _useEffect(() => { optNameRef.current = opt; resetOpt(); }, [opt]);
  _useEffect(() => { lrRef.current = lr; }, [lr]);
  _useEffect(() => { speedRef.current = speed; }, [speed]);

  function toPx(x, y) {
    const d = SURFACES[surfRef.current].domain;
    return [(x - d.xmin) / (d.xmax - d.xmin) * W, (1 - (y - d.ymin) / (d.ymax - d.ymin)) * H];
  }
  function toParam(px, py) {
    const d = SURFACES[surfRef.current].domain;
    return [d.xmin + px / W * (d.xmax - d.xmin), d.ymin + (1 - py / H) * (d.ymax - d.ymin)];
  }
  function resetOpt() { optRef.current = { vx: 0, vy: 0, sx: 0, sy: 0, mx: 0, my: 0, t: 0 }; }

  function buildBg() {
    const S = SURFACES[surf], d = S.domain;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 80; i++) for (let j = 0; j <= 56; j++) {
      const x = d.xmin + (i / 80) * (d.xmax - d.xmin), y = d.ymin + (j / 56) * (d.ymax - d.ymin);
      const v = S.f(x, y); lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
    const dpr = dprRef.current;
    const bg = document.createElement("canvas");
    bg.width = W * dpr; bg.height = H * dpr;
    const ctx = bg.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const norm = v => Math.log(1 + v - lo) / Math.log(1 + hi - lo);
    window.paintSurface(ctx, 0, 0, W, H, (px, py) => { const [x, y] = toParam(px, py); return norm(SURFACES[surf].f(x, y)); });
    bgRef.current = bg;
  }

  function resetRun() {
    pRef.current = { ...SURFACES[surfRef.current].start };
    pathRef.current = [{ ...pRef.current }];
    resetOpt();
    setSteps(0);
    setLoss(+SURFACES[surfRef.current].f(pRef.current.x, pRef.current.y).toFixed(3));
    setStatus("IDLE");
    draw();
  }

  function stepOnce() {
    const S = SURFACES[surfRef.current], p = pRef.current, o = optRef.current, a = lrRef.current;
    let [gx, gy] = S.grad(p.x, p.y);
    const gnorm = Math.hypot(gx, gy);
    let dx = 0, dy = 0;
    const name = optNameRef.current;
    if (name === "sgd") { dx = -a * gx; dy = -a * gy; }
    else if (name === "momentum") { o.vx = 0.9 * o.vx - a * gx; o.vy = 0.9 * o.vy - a * gy; dx = o.vx; dy = o.vy; }
    else if (name === "rmsprop") {
      o.sx = 0.9 * o.sx + 0.1 * gx * gx; o.sy = 0.9 * o.sy + 0.1 * gy * gy;
      dx = -a * gx / (Math.sqrt(o.sx) + 1e-8); dy = -a * gy / (Math.sqrt(o.sy) + 1e-8);
    } else { // adam
      o.t += 1;
      o.mx = 0.9 * o.mx + 0.1 * gx; o.my = 0.9 * o.my + 0.1 * gy;
      o.vx = 0.999 * o.vx + 0.001 * gx * gx; o.vy = 0.999 * o.vy + 0.001 * gy * gy;
      const mhx = o.mx / (1 - 0.9 ** o.t), mhy = o.my / (1 - 0.9 ** o.t);
      const vhx = o.vx / (1 - 0.999 ** o.t), vhy = o.vy / (1 - 0.999 ** o.t);
      dx = -a * mhx / (Math.sqrt(vhx) + 1e-8); dy = -a * mhy / (Math.sqrt(vhy) + 1e-8);
    }
    const d = S.domain;
    const ux = p.x + dx, uy = p.y + dy;   // where the step actually wanted to go
    p.x = clamp(ux, d.xmin, d.xmax);
    p.y = clamp(uy, d.ymin, d.ymax);
    pathRef.current.push({ x: p.x, y: p.y });
    setSteps(v => v + 1);
    const L = S.f(p.x, p.y);
    setLoss(+L.toFixed(3));
    if (!isFinite(L) || L > 1e7) { setStatus("DIVERGED"); return true; }
    if (gnorm < 1e-3) { setStatus("CONVERGED"); return true; }
    // The clamp keeps the dot on screen, which is what hid the old saddle bug:
    // a run that wanted to leave the domain looked like a run still working.
    // A step the clamp had to catch has left the picture, so say so and stop.
    if (ux !== p.x || uy !== p.y) { setStatus("OFF THE SURFACE"); return true; }
    setStatus("DESCENDING");
    return false;
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (bgRef.current) ctx.drawImage(bgRef.current, 0, 0, W, H);
    // path
    const path = pathRef.current;
    if (path.length > 1) {
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2;
      ctx.beginPath();
      path.forEach((q, i) => { const [px, py] = toPx(q.x, q.y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.stroke();
    }
    if (path.length) {
      const [sx, sy] = toPx(path[0].x, path[0].y);
      ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
      const [cx, cy] = toPx(pRef.current.x, pRef.current.y);
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  function onDown(e) {
    setRunning(false);
    const rect = canvasRef.current.getBoundingClientRect();
    const [x, y] = toParam((e.clientX - rect.left) / (rect.width / W), (e.clientY - rect.top) / (rect.height / H));
    pRef.current = { x, y }; pathRef.current = [{ x, y }]; resetOpt();
    setSteps(0); setLoss(+SURFACES[surfRef.current].f(x, y).toFixed(3)); setStatus("IDLE"); draw();
  }

  function handleRun() { if (running) { setRunning(false); return; } if (status === "CONVERGED" || status === "DIVERGED") resetRun(); setRunning(true); }
  function handleStep() { if (running) return; stepOnce(); draw(); }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    buildBg(); resetRun();
  }, []);

  // rebuild on surface change
  _useEffect(() => { surfRef.current = surf; buildBg(); resetRun(); }, [surf]);

  _useEffect(() => {
    if (!running) return;
    let alive = true;
    const due = window.makePacer();
    const loop = (t) => {
      if (!alive) return;
      let done = false;
      for (let i = due(t, speedRef.current); i > 0 && !done; i--) done = stepOnce();
      draw();
      if (done) { setRunning(false); return; }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(rafRef.current); };
  }, [running]);

  const stage = (
    <canvas ref={canvasRef} onPointerDown={onDown}
      style={{ touchAction: "none", cursor: "crosshair", maxWidth: "100%", borderRadius: 4 }} />
  );

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// LOSS SURFACE" value={surf} onChange={v => { setRunning(false); setSurf(v); }}
        options={Object.entries(SURFACES).map(([k, v]) => ({ value: k, label: v.label }))}
        help="The error landscape to descend. Each one is a classic stress test: a stretched ravine, a saddle, Rosenbrock's banana valley, and a bumpy surface with many local minima." />
      <SegmentedControl label="// OPTIMIZER" tone="violet" value={opt} onChange={v => { setRunning(false); setOpt(v); }}
        options={[{ value: "sgd", label: "SGD" }, { value: "momentum", label: "Momentum" }, { value: "rmsprop", label: "RMSProp" }, { value: "adam", label: "Adam" }]}
        help="The update rule. SGD steps along the raw gradient. Momentum builds velocity. RMSProp rescales each direction by its recent gradient. Adam does both." />
      <Slider label="// LEARNING RATE" min={0.001} max={0.3} step={0.001} value={lr} onChange={setLr}
        help="How big each step is. Too small crawls. Too large overshoots and can diverge, so watch the loss blow up." />
      <Slider label="// SPEED" min={5} max={300} step={5} value={speed} onChange={setSpeed} suffix=" steps/s"
        help="How many optimizer steps run per animation frame. This is visual pacing only and does not change the math." />
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={handleRun} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={handleStep} disabled={running}>STEP</DemoButton>
        <DemoButton onClick={resetRun}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="STEP" value={steps} />
        <StatReadout label="LOSS" value={loss} accent="var(--violet-lt)" />
      </div>
      <StatReadout label="STATUS" value={status}
        accent={status === "CONVERGED" ? "#34d399" : status === "DIVERGED" ? "#f87171" : "var(--blue-lt)"} />
      <Legend items={[{ color: "#fbbf24", label: "START" }, { color: "#fff", label: "CURRENT", border: "1px solid #c084fc" }, { color: window.SURFACE.high, label: "HIGH LOSS" }, { color: window.SURFACE.low, label: "LOW LOSS", border: window.SURFACE.border }]} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>Tip: click the surface to drop a new start point.</div>
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        All four optimizers walk downhill on the same gradient. What separates
        them is what they remember from the steps before.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>SGD</b> remembers nothing. It steps a fixed fraction of the current
          slope, so on the Ravine it bounces across the steep walls and crawls
          along the flat floor.
        </DemoLI>
        <DemoLI>
          <b>Momentum</b> remembers direction. Velocity builds up along the floor
          and cancels out across the walls, so it drives straight through the
          ravine that stalls SGD.
        </DemoLI>
        <DemoLI>
          <b>RMSProp</b> and <b>Adam</b> remember gradient size and divide it out.
          <DemoUL nested>
            <DemoLI nested>
              RMSProp scales each direction by its own recent gradient, which
              evens out steep and flat.
            </DemoLI>
            <DemoLI nested>
              Adam adds momentum on top of that, which is why it is the usual
              default when you do not want to tune anything.
            </DemoLI>
          </DemoUL>
        </DemoLI>
      </DemoUL>
      <DemoP>Three things worth trying:</DemoP>
      <DemoUL>
        <DemoLI>
          Raise the learning rate on SGD until the run reports{" "}
          <span style={{ color: "#f87171" }}>DIVERGED</span>, then step it back
          one notch. That edge is where real training sits.
        </DemoLI>
        <DemoLI>
          On Many minima, click different spots to start. Where you click decides
          which basin you fall into, and none of them knows the others exist.
        </DemoLI>
        <DemoLI>
          On Saddle, start right on the flat ridge. Only SGD slows down: starting
          300x closer to the ridge takes it from 134 steps to 214, while Momentum
          holds near 135 and RMSProp stays flat at 92. Dividing by gradient size
          is exactly what makes the adaptive methods indifferent to a flat spot.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Every neural network you have heard of is trained by a variant of what is
        on this screen, following the loss gradient over millions or billions of
        parameters. Adam is the default for transformers. SGD with momentum still
        wins on plenty of vision models.
      </DemoP>
      <DemoP>The three shapes here are the three you actually fight:</DemoP>
      <DemoUL>
        <DemoLI>
          <b>Ravines</b> are ill-conditioned curvature, and they are the everyday
          case. Momentum and per-direction scaling exist because of them.
        </DemoLI>
        <DemoLI>
          <b>Saddles</b> dominate high-dimensional landscapes. With a thousand
          directions, a flat point is far more likely to go up in some of them
          than to be a true minimum.
        </DemoLI>
        <DemoLI>
          <b>Local minima</b> matter less than people expect once you have many
          dimensions, but they are real whenever the loss is genuinely multi-modal.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The learning rate decides whether training works at all. Too high and the
        loss goes to NaN. Too low and it never finishes. That is why schedules
        exist, warming up and then decaying, and why optimizers that pick their
        own per-direction step size took over. Most of "why is my model not
        training" is visible on this screen.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Gradient Descent"
      subtitle="Drop a point on a loss surface and race four optimizers to the bottom."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "You are looking straight down on a loss surface. Dark is low loss, violet is high, and each thin line joins points of equal loss, so lines packed together mean a steep slope. The gold dot is where the run started, the white dot is where it is now.",
  tries: [
    { ask: "SGD has just crossed this ravine without trouble at a learning rate of 0.03. What happens at 0.17?",
      set: { "// OPTIMIZER": "SGD", "// LEARNING RATE": 0.17 }, do: ["RUN"], after: 1500, check: ["STATUS has OFF"],
      see: "It bounces from wall to wall, each bounce bigger than the last, until a step leaves the map.",
      why: "The steep direction has curvature 12, and plain gradient descent is only stable while the learning rate stays below 2 / 12 = 0.167. One notch past that limit and every step overshoots by more than it corrects. The steepest direction sets the speed limit for all of them." },
    { ask: "Same ravine, same learning rate of 0.005. Which gets to the bottom in fewer steps, SGD or Momentum?",
      set: { "// OPTIMIZER": "Momentum", "// LEARNING RATE": 0.005 }, do: ["RUN"], after: 4000, check: ["STATUS has CONVERGED"],
      see: "Momentum, by several times. Switch back to SGD at the same rate and it needs hundreds of steps more.",
      why: "Along the flat floor every gradient points the same way, so the velocity builds up to about ten times a single step. Across the walls the gradients alternate and cancel." },
    { ask: "On the surface with many minima, does Adam find the lowest one from the top right corner?",
      set: { "// LOSS SURFACE": "Many minima", "// OPTIMIZER": "Adam", "// LEARNING RATE": 0.03 }, do: ["RUN"], after: 3500, check: ["LOSS > 0", "STATUS has CONVERGED"],
      see: "No. It settles in a nearby dip and reports CONVERGED. Click other starting points and you reach other dips.",
      why: "Every optimizer here only feels the slope under it. CONVERGED means the gradient is zero, not that this is the best point on the map." },
  ],
  math: [String.raw`\theta_{t+1}=\theta_t-\eta\,\nabla L(\theta_t)`, "The learning rate η scales the gradient. On a quadratic it must stay below 2 divided by the largest curvature, or the steps grow instead of shrink."],
  trap: "Reading a flat loss curve as \"at the minimum\". Near a saddle, on a plateau or with a tiny learning rate the loss is just as flat. Check the gradient norm and try a different rate before you stop.",
  say: "SGD takes a step against the gradient. Momentum averages past gradients, which speeds up the directions that agree and damps the ones that alternate. Adam also divides by a running gradient size, so each parameter gets its own step size. I start with Adam for transformers, and with SGD plus momentum when I can afford to tune.",
};

window.mountDemo(<GradientDescentDemo />);
