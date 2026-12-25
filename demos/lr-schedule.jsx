// demos/lr-schedule.jsx — learning-rate schedules and why they matter.
// Top panel: the schedule curve (selected bold, others ghosted). Bottom panel:
// the loss from actually running noisy SGD on a quadratic with that exact schedule.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  SegmentedControl, Slider, StatReadout, ControlGroup,
} = window;

const W = 520, H = 440, T = 600;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const SCHEDULES = {
  "constant": (t, wu, pk, mn) => pk,
  "step": (t, wu, pk, mn) => Math.max(mn, pk * Math.pow(0.3, Math.floor(t / (T / 4)))),
  "exponential": (t, wu, pk, mn) => Math.max(mn, pk * Math.exp(-4 * t / T)),
  "cosine": (t, wu, pk, mn) => t < wu ? pk * t / Math.max(1, wu) : mn + 0.5 * (pk - mn) * (1 + Math.cos(Math.PI * (t - wu) / Math.max(1, T - wu))),
  "warmup-linear": (t, wu, pk, mn) => t < wu ? pk * t / Math.max(1, wu) : Math.max(mn, pk * (1 - (t - wu) / Math.max(1, T - wu))),
};
const LABELS = { "constant": "Constant", "step": "Step", "exponential": "Exp", "cosine": "Cosine+warmup", "warmup-linear": "Warmup+linear" };

function simulate(fn, wu, pk, mn) {
  const rng = mulberry32(12345); let x = 5; const loss = [];
  for (let t = 0; t < T; t++) {
    const lr = fn(t, wu, pk, mn);
    const g = x + 0.6 * (rng() * 2 - 1); // noisy gradient of 0.5 x^2
    x = x - lr * g;
    loss.push(Math.min(1e3, Math.max(1e-4, 0.5 * x * x)));
  }
  return loss;
}

function LRScheduleDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [sched, setSched] = _useState("cosine");
  const [warmup, setWarmup] = _useState(60);
  const [peak, setPeak] = _useState(0.6);
  const [stats, setStats] = _useState({ peak: 0, final: 0, loss: 0 });

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const mn = 0.0;
    const fn = SCHEDULES[sched];

    // ── top panel: LR vs step ──────────────────────────────────
    const px0 = 44, px1 = 500, ty0 = 24, ty1 = 196;
    const sx = (t) => px0 + t / T * (px1 - px0);
    const lyMax = Math.max(1, peak * 1.12);
    const ly = (v) => ty1 - Math.min(v, lyMax) / lyMax * (ty1 - ty0);
    window.drawAxes(ctx, [px0, ty0, px1, ty1], { x: [0, T], y: [0, lyMax], yLabel: "learning rate" });
    if (lyMax > 2) { const Y = ly(2); ctx.strokeStyle = "rgba(248,113,113,0.6)"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(px0, Y); ctx.lineTo(px1, Y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#f87171"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "right"; ctx.fillText("unstable above 2", px1, Y - 4); }
    ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "left";
    // ghosts
    for (const key of Object.keys(SCHEDULES)) {
      if (key === sched) continue;
      ctx.beginPath();
      for (let t = 0; t <= T; t += 4) { const X = sx(t), Y = ly(SCHEDULES[key](t, warmup, peak, mn)); t === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
      ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1; ctx.stroke();
    }
    // warmup marker
    if (sched === "cosine" || sched === "warmup-linear") {
      ctx.strokeStyle = "rgba(251,191,36,0.4)"; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(sx(warmup), ty0); ctx.lineTo(sx(warmup), ty1); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#fbbf24"; ctx.fillText("warmup", sx(warmup) + 4, ty0 + 4);
    }
    // selected
    ctx.beginPath();
    for (let t = 0; t <= T; t += 2) { const X = sx(t), Y = ly(fn(t, warmup, peak, mn)); t === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
    ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2.4; ctx.stroke();

    // ── bottom panel: loss vs step (log) ───────────────────────
    const by0 = 248, by1 = 404;
    const loss = simulate(fn, warmup, peak, mn);
    const lgy = (v) => { const lg = Math.log10(v); return by1 - (lg + 4) / 7 * (by1 - by0); }; // 1e-4..1e3
    window.drawAxes(ctx, [px0, by0, px1, by1], { x: [0, T], y: [-4, 3], yTicks: [-4, -2, 0, 2], yFmt: (p) => "1e" + p, yLabel: "loss (log scale)", xLabel: "training step" });
    ctx.beginPath();
    for (let t = 0; t < T; t++) { const X = sx(t), Y = lgy(loss[t]); t === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
    ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2; ctx.stroke();

    setStats({ peak: peak, final: fn(T - 1, warmup, peak, mn), loss: loss[T - 1] });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [sched, warmup, peak]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SCHEDULE" value={sched} onChange={setSched}
        options={Object.keys(SCHEDULES).map(k => ({ value: k, label: LABELS[k] }))}
        help="The shape of the learning-rate curve over training: constant, step decay, exponential, cosine-with-warmup, or warmup-then-linear. The loss panel shows how each fares." />
      <Slider label="// WARMUP STEPS" min={0} max={200} value={warmup} onChange={setWarmup} tone="violet"
        help="How long the rate ramps up from zero at the start. Warmup keeps the first noisy gradients from blowing up a fresh model and lets you use a higher peak safely." />
      <Slider label="// PEAK LR" min={0.05} max={2.2} step={0.05} value={peak} onChange={setPeak}
        help="The maximum learning rate the schedule reaches. Push it too high and the loss diverges (this quadratic is stable only below 2), the classic 'loss went to NaN'." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        <StatReadout label="PEAK LR" value={stats.peak.toFixed(2)} />
        <StatReadout label="FINAL LR" value={stats.final.toFixed(3)} accent="var(--violet-lt)" />
        <StatReadout label="FINAL LOSS" value={stats.loss < 0.01 ? stats.loss.toExponential(1) : stats.loss.toFixed(2)} accent="#fbbf24" />
      </div>
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>Ghost lines show the other schedules; the loss curve is real noisy SGD on a quadratic.</div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The learning rate is the single most important hyperparameter, and it almost
        never stays constant.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Warmup</b> ramps it up gently, so the first noisy gradients do not blow
          up a freshly initialized model.
        </DemoLI>
        <DemoLI>
          A <b>decay</b>, cosine or step or exponential or linear, shrinks it so
          training settles into a minimum instead of bouncing around it.
        </DemoLI>
        <DemoLI>
          The top panel is the schedule. The bottom panel is the loss from actually
          running SGD with it.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Push the <b>peak LR</b> too high and the loss diverges, since this quadratic
        is stable only for LR &lt; 2. That is exactly the "loss went to NaN" failure
        everyone hits once. <b>Warmup</b> does not
        raise that limit here. It helps real networks, where the first gradients are noisy and
        the loss surface is roughest at the start.
        The cosine-with-warmup schedule shown here is the default behind most modern
        transformer training runs, and getting this curve right is often the
        difference between a model that trains and one that does not.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Learning-rate scheduling is standard practice in every serious training run,
        not optional polish. The <b>cosine-with-warmup</b> curve shown here is the
        de-facto default for training transformers and LLMs; step decay long ruled
        computer vision.
      </DemoP>
      <DemoP>
        The two failure modes you can trigger, divergence from too high a peak and
        the unstable start that warmup fixes, explain a lot of real training lore:
      </DemoP>
      <DemoUL>
        <DemoLI>Why warmup pairs with large-batch training.</DemoLI>
        <DemoLI>Why even adaptive optimizers like Adam still want a schedule.</DemoLI>
        <DemoLI>
          Why practitioners sweep the learning rate before any other hyperparameter.
        </DemoLI>
      </DemoUL>
      <DemoP>
        It is the same "the learning rate is everything" lesson as the
        gradient-descent demo, now stretched over a whole training run.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Learning-Rate Schedules"
      subtitle="Warmup, decay, and why the same optimizer converges or diverges depending on the curve you feed it."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the learning rate at each training step, with the other schedules as faint lines. Bottom: the loss from running noisy SGD with that exact schedule, on a log scale where each gridline is 100 times lower than the one above.",
  tries: [
    { ask: "Keep the learning rate constant at 0.6. Does the loss keep falling?",
      set: { "// SCHEDULE": "Constant", "// PEAK LR": 0.6 }, after: 500, check: ["FINAL LOSS > 0.005"],
      see: "It drops fast and then rattles around the same level until the end, never settling.",
      why: "Each step follows a noisy gradient. With a constant rate the noise is injected at full strength forever, so the loss has a floor that depends on the rate." },
    { ask: "Now decay to zero with the same peak. How much lower does it end?",
      set: { "// SCHEDULE": "Cosine+warmup", "// PEAK LR": 0.6 }, after: 500, check: ["FINAL LR = 0", "FINAL LOSS < 0.01"],
      see: "The same start, then a clear drop over the last third as the rate falls.",
      why: "Smaller steps average over more gradients, so the noise cancels and the weights settle into the minimum. Most of the final improvement in a training run comes from this last stretch." },
    { ask: "Set a constant rate of 2.2. What does the loss do?",
      set: { "// SCHEDULE": "Constant", "// PEAK LR": 2.2 }, after: 500, check: ["FINAL LOSS > 100"],
      see: "It climbs to the top of the chart and stays there. The run has diverged.",
      why: "The curvature here is 1, so anything above 2 / 1 makes each step overshoot by more than it corrects. The red line in the top panel marks that limit." },
  ],
  math: [String.raw`\eta_t=\eta_{\max}\,\tfrac12\Big(1+\cos\frac{\pi\,(t-t_w)}{T-t_w}\Big),\quad t\ge t_w`, "Cosine decay after a linear warmup of t_w steps. T is the total number of steps, so you must know the training length in advance."],
  trap: "Tuning the peak rate with one schedule and then changing the number of steps. The schedule is a function of total steps, so a longer run is a different schedule, not the same one with more training.",
  say: "Warm up so the first noisy gradients and unsettled Adam statistics do not wreck a fresh model, run hot in the middle to cover distance, then decay so the noise dies out and the weights settle. Linear warmup with cosine decay is the usual default for transformers.",
};

window.mountDemo(<LRScheduleDemo />);
