// demos/optimizers.jsx — four optimizers (SGD, Momentum, RMSProp, Adam)
// racing down the same non-convex 2-D loss surface from the same start.
// Real gradients, real updates, step-by-step — no smoke and mirrors.
//
// f(x, y) = 0.15*(x^2 + y^2) + 0.55*sin(2.2*x)*cos(2.2*y)
// A wiggly bowl: convex pull toward the origin + a sinusoid that creates
// shallow local minima around (0, 0). The point of the demo is to feel how
// each optimizer's mechanics shape its path through that landscape.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, SegmentedControl, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 460, H = 460, SC = 110;
const cx = W / 2, cy = H / 2;
const px = (x) => cx + x * SC, py = (y) => cy - y * SC;
const ix = (sx) => (sx - cx) / SC, iy = (sy) => (cy - sy) / SC;

function fval(x, y) {
  return 0.15 * (x * x + y * y) + 0.55 * Math.sin(2.2 * x) * Math.cos(2.2 * y);
}
function grad(x, y) {
  return [
    0.30 * x + 0.55 * 2.2 * Math.cos(2.2 * x) * Math.cos(2.2 * y),
    0.30 * y - 0.55 * 2.2 * Math.sin(2.2 * x) * Math.sin(2.2 * y),
  ];
}

const OPTS = [
  { id: "sgd",      label: "SGD",      color: "#60a5fa" },
  { id: "momentum", label: "Momentum", color: "#c084fc" },
  { id: "rmsprop",  label: "RMSProp",  color: "#fbbf24" },
  { id: "adam",     label: "Adam",     color: "#34d399" },
];

function newState(start) {
  return OPTS.map(o => ({
    id: o.id, color: o.color,
    x: start[0], y: start[1],
    v: [0, 0],         // momentum
    s: [0, 0],         // 2nd-moment for RMSProp / Adam
    m: [0, 0],         // 1st-moment for Adam
    t: 0,              // step count
    trail: [[start[0], start[1]]],
    loss: fval(start[0], start[1]),
  }));
}

function step(s, lr) {
  const [gx, gy] = grad(s.x, s.y);
  s.t += 1;
  if (s.id === "sgd") {
    s.x -= lr * gx;
    s.y -= lr * gy;
  } else if (s.id === "momentum") {
    const beta = 0.9;
    s.v[0] = beta * s.v[0] - lr * gx;
    s.v[1] = beta * s.v[1] - lr * gy;
    s.x += s.v[0]; s.y += s.v[1];
  } else if (s.id === "rmsprop") {
    const rho = 0.9, eps = 1e-6;
    s.s[0] = rho * s.s[0] + (1 - rho) * gx * gx;
    s.s[1] = rho * s.s[1] + (1 - rho) * gy * gy;
    s.x -= lr * gx / Math.sqrt(s.s[0] + eps);
    s.y -= lr * gy / Math.sqrt(s.s[1] + eps);
  } else if (s.id === "adam") {
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    s.m[0] = b1 * s.m[0] + (1 - b1) * gx;
    s.m[1] = b1 * s.m[1] + (1 - b1) * gy;
    s.s[0] = b2 * s.s[0] + (1 - b2) * gx * gx;
    s.s[1] = b2 * s.s[1] + (1 - b2) * gy * gy;
    const mhx = s.m[0] / (1 - Math.pow(b1, s.t));
    const mhy = s.m[1] / (1 - Math.pow(b1, s.t));
    const shx = s.s[0] / (1 - Math.pow(b2, s.t));
    const shy = s.s[1] / (1 - Math.pow(b2, s.t));
    s.x -= lr * mhx / (Math.sqrt(shx) + eps);
    s.y -= lr * mhy / (Math.sqrt(shy) + eps);
  }
  // clamp to viewable region
  s.x = Math.max(-1.95, Math.min(1.95, s.x));
  s.y = Math.max(-1.95, Math.min(1.95, s.y));
  s.trail.push([s.x, s.y]);
  if (s.trail.length > 240) s.trail.shift();
  s.loss = fval(s.x, s.y);
}

function OptimizersDemo() {
  const canvasRef = _useRef(null);
  const bgRef = _useRef(null);
  const dprRef = _useRef(1);
  const rafRef = _useRef(0);
  const stateRef = _useRef(newState([1.7, -1.6]));
  const [lr, setLr] = _useState(0.05);
  const [start, setStart] = _useState("corner");  // corner | saddle | dip
  const [running, setRunning] = _useState(false);
  const [tick, setTick] = _useState(0);

  const startPoints = {
    "corner": [1.7, -1.6],    // a local dip lies between here and the lowest point
    "saddle": [0.10, -0.70],  // 0.03 from a true saddle, where the gradient is almost zero
    "dip":    [-1.6, 1.5],    // inside a high side valley: all four settle there
  };

  function reset(s = start) {
    stateRef.current = newState(startPoints[s]);
    setTick(t => t + 1);
  }

  function doStep(n = 1) {
    for (let k = 0; k < n; k++) {
      for (const s of stateRef.current) step(s, lr);
    }
    setTick(t => t + 1);
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // The surface never changes, so it is painted once and reused every frame.
    const k = dprRef.current;
    if (!bgRef.current || bgRef.current.width !== Math.round(W * k)) {
      let lo = Infinity, hi = -Infinity;
      for (let sx = 0; sx <= W; sx += 6) for (let sy = 0; sy <= H; sy += 6) { const v = fval(ix(sx), iy(sy)); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const bg = document.createElement("canvas"); bg.width = Math.round(W * k); bg.height = Math.round(H * k);
      const b = bg.getContext("2d"); b.setTransform(k, 0, 0, k, 0, 0);
      window.paintSurface(b, 0, 0, W, H, (sx, sy) => (fval(ix(sx), iy(sy)) - lo) / (hi - lo));
      bgRef.current = bg;
    }
    ctx.drawImage(bgRef.current, 0, 0, W, H);

    // grid frame
    ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H);
    ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();

    // optimizer trails
    for (const s of stateRef.current) {
      ctx.beginPath();
      s.trail.forEach(([x, y], i) => {
        const X = px(x), Y = py(y);
        if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
      });
      ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.stroke();
      const last = s.trail[s.trail.length - 1];
      ctx.beginPath(); ctx.arc(px(last[0]), py(last[1]), 5, 0, Math.PI * 2);
      ctx.fillStyle = s.color; ctx.fill();
    }
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [tick]);
  _useEffect(() => { reset(start); /* eslint-disable-next-line */ }, [start]);
  _useEffect(() => {
    if (!running) { cancelAnimationFrame(rafRef.current); return; }
    const loop = () => { doStep(1); rafRef.current = requestAnimationFrame(loop); };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line
  }, [running, lr]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// START" value={start} onChange={setStart}
        options={[
          { value: "corner", label: "Corner" },
          { value: "saddle", label: "Saddle" },
          { value: "dip",    label: "Side dip" },
        ]}
        help="Where all four optimizers begin. Corner has a local dip in the way. Saddle is almost flat, so the raw gradient gives SGD nothing to go on. Side dip traps all four." />
      <Slider label="// LEARNING RATE" min={0.005} max={0.30} step={0.005} value={lr} onChange={setLr}
        help="The step size η. Too small and every path crawls. Too large and RMSProp never settles, because dividing by the gradient size keeps its steps near this length even at the bottom." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <DemoButton onClick={() => doStep(1)}>STEP 1</DemoButton>
        <DemoButton onClick={() => doStep(20)}>STEP 20</DemoButton>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); reset(); }}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {stateRef.current.map(s => (
          <StatReadout key={s.id} label={s.id.toUpperCase()} value={s.loss.toFixed(3)} accent={s.color} />
        ))}
      </div>
      <Legend items={OPTS.map(o => ({ color: o.color, label: o.label.toUpperCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        All four optimizers see the same gradients on the same wiggly bowl, so the
        differences in their paths come entirely from how they use those gradients.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b style={{ color: "#60a5fa" }}>SGD</b> takes the raw gradient as its step,
          period. Where the slope is almost flat it barely moves, and it stops in the
          first dip it reaches.
        </DemoLI>
        <DemoLI>
          <b style={{ color: "#c084fc" }}>Momentum</b> rolls a velocity, so
          consistent gradients accelerate it and noise cancels out. It can overshoot,
          which sometimes helps: it can roll through a dip.
        </DemoLI>
        <DemoLI>
          <b style={{ color: "#fbbf24" }}>RMSProp</b> and{" "}
          <b style={{ color: "#34d399" }}>Adam</b> divide by gradient size.
          <DemoUL nested>
            <DemoLI nested>
              RMSProp divides each step by a running RMS of past gradients, so steep
              directions get small steps and flat ones get big steps.
            </DemoLI>
            <DemoLI nested>
              Adam adds the velocity of Momentum on top, with bias correction.
            </DemoLI>
          </DemoUL>
        </DemoLI>
      </DemoUL>
      <DemoP>
        From the <b>Corner</b>, three of them stop in the first dip at a loss of -0.21.
        Momentum arrives with speed, rolls through it and reaches the lowest point at
        -0.48. Drop the learning rate to 0.02 and it no longer has the speed, so all four
        stop at -0.21.
      </DemoP>
      <DemoP>
        The <b>Saddle</b> start is nearly flat, and there the order changes. All four
        reach the bottom, but at a learning rate of 0.02 SGD needs about 140 steps to do
        it. Momentum needs about 60, Adam 35 and RMSProp 26, because dividing by a tiny
        gradient turns it back into a full-sized step.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Every modern neural network is trained by one of these four ideas, or a small
        variant of one:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Adam and AdamW</b> are the default for transformers and most large
          models. Per-parameter step sizes handle the wildly different gradient
          scales across attention, embedding and layernorm.
        </DemoLI>
        <DemoLI>
          <b>SGD with momentum</b> still beats Adam on ConvNets and dense vision
          models with strong regularization, the classic ResNet recipe.
        </DemoLI>
        <DemoLI>
          <b>RMSProp</b> shows up in RL, where rewards make gradients noisy, and in
          many hand-tuned RNN setups.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The lesson that outlasts the algorithms: training is a search through a
        hostile landscape full of cliffs, ravines, plateaus and shallow local minima.
        Pick an optimizer whose mechanics match what your loss surface throws at you,
        and tune the learning rate, by far the highest-leverage hyperparameter, using
        exactly the kind of intuition this demo builds.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Optimizer Shootout"
      subtitle="SGD, Momentum, RMSProp, and Adam racing on the same non-convex loss surface."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/neural-nets/`}
      tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "One surface, four walkers, the same gradients. Each colored line is the path of one optimizer from a shared start. Dark is low loss. The readouts show the loss each one is at right now.",
  tries: [
    { ask: "From the corner, a shallow dip lies on the way to the lowest point. Who gets past it?",
      set: { "// START": "Corner", "// LEARNING RATE": 0.05 }, do: ["RUN"], after: 4000, check: ["MOMENTUM < -0.4", "SGD > -0.3", "ADAM > -0.3"],
      see: "Only Momentum. It reaches -0.48 while the other three stop in the dip at about -0.21.",
      why: "Momentum arrives with speed built up on the slope above and rolls through. The others lose their push as soon as the gradient flattens." },
    { ask: "Lower the learning rate to 0.02. Does Momentum still make it?",
      set: { "// START": "Corner", "// LEARNING RATE": 0.02 }, do: ["RUN"], after: 6000, check: ["MOMENTUM > -0.3"],
      see: "No. All four end in the same dip.",
      why: "Less learning rate means less velocity, and now it is too slow to climb out. Escaping a dip was a matter of speed, not of a smarter algorithm." },
    { ask: "Start near the saddle, where the gradient is almost zero. Who leaves first?",
      set: { "// START": "Saddle", "// LEARNING RATE": 0.02 }, do: ["STEP 20", "STEP 20"], after: 800, check: ["SGD > 0", "RMSPROP < -0.4", "ADAM < -0.4"],
      see: "RMSProp and Adam are already at the bottom after 40 steps. SGD has barely moved.",
      why: "RMSProp and Adam divide the gradient by its own recent size, so a tiny gradient still produces a full-sized step. SGD's step is as small as the gradient." },
  ],
  math: [String.raw`\theta\leftarrow\theta-\eta\,\frac{\hat m}{\sqrt{\hat v}+\epsilon}`, "Adam in one line: m is a running average of gradients (Momentum) and v is a running average of squared gradients (RMSProp). The hats mark the correction for starting both at zero."],
  trap: "Concluding from one surface that one optimizer is best. Change the start or the learning rate here and the order changes. Published comparisons are only fair when every optimizer had its learning rate tuned.",
  say: "Momentum smooths the direction, RMSProp rescales by gradient size, and Adam does both with a bias correction. Adaptive methods are forgiving about the learning rate, which is why Adam is the default for transformers. Well-tuned SGD with momentum still generalizes at least as well on many vision models.",
};

window.mountDemo(<OptimizersDemo />);
