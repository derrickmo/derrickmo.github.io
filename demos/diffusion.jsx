// demos/diffusion.jsx — 2D diffusion. Forward noising + reverse DDIM sampling.
// The reverse uses the EXACT score of the empirical data distribution
// (kernel-weighted denoiser) — no training, but real diffusion math.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Slider, Toggle,
} = window;

const W = 720, H = 430, SIZE = 392, NP = 260, SCALE = 118;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const SHAPES = {
  moons: { label: "Moons", f: (r, i, n) => { const a = i % 2, t = Math.PI * i / n; return [(a ? 1 - Math.cos(t) : Math.cos(t)) - 0.5, a ? 0.3 - Math.sin(t) : Math.sin(t) - 0.3]; } },
  ring: { label: "Ring", f: (r, i, n) => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n)] },
  spiral: { label: "Spiral", f: (r, i, n) => { const t = i / n * 3.5 * Math.PI, q = 0.12 + 1.15 * i / n; return [Math.cos(t) * q, Math.sin(t) * q]; } },
  two: { label: "Two groups", f: (r, i) => [(i % 2 ? 0.8 : -0.8) + 0.14 * gauss(r), 0.14 * gauss(r)] },
};
// How much of the picture is left at time t (0 = clean, 1 = pure noise). The rest is noise.
const keep = (t, cosine) => (cosine ? Math.max(1e-5, Math.cos(t * Math.PI / 2)) : Math.exp(-0.05 * t - 4.975 * t * t)), noiseOf = (a) => Math.sqrt(Math.max(0, 1 - a * a));
function newRun(shape, seed) { const r = window.repeatableRandom(seed), data = Array.from({ length: NP }, (_, i) => { const p = SHAPES[shape].f(r, i, NP); return [p[0] + 0.03 * gauss(r), p[1] + 0.03 * gauss(r)]; }); return { r, data, eps: data.map(() => [gauss(r), gauss(r)]), x: null, start: null, t: 0, track: [] }; }
// The best possible denoiser: the average of all training points, weighted by how well each explains x.
function guess(x, data, a, s) { let W0 = 0, X = 0, Y = 0, mn = Infinity; const d = data.map((p) => { const v = ((x[0] - a * p[0]) ** 2 + (x[1] - a * p[1]) ** 2) / (2 * s * s); if (v < mn) mn = v; return v; }); data.forEach((p, i) => { const w = Math.exp(mn - d[i]); W0 += w; X += w * p[0]; Y += w * p[1]; }); return [X / W0, Y / W0]; }

function DiffusionDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [shape, setShape] = _useState("moons");
  const [cosine, setCosine] = _useState(true);
  const [level, setLevel] = _useState(0);
  const levelRef = _useRef(0); levelRef.current = level;   // where the animation picks up, without restarting it on every frame
  const [steps, setSteps] = _useState(40);
  const [mode, setMode] = _useState("idle");   // idle, noise, sample
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = shape + seed; if (!run.current || run.current.key !== key) { run.current = newRun(shape, seed); run.current.key = key; }
  const s = run.current, sampling = !!s.x, t = sampling ? s.t : level, a = keep(t, cosine), sg = noiseOf(a);
  const begin = () => { s.x = s.data.map(() => [gauss(s.r), gauss(s.r)]); s.start = s.x.map((p) => p.slice()); s.t = 1; s.k = 0; s.track = [s.x[7].slice()]; };
  const clean = () => { const s = run.current; if (!s.x || s.k >= steps) return false; const a = keep(s.t, cosine), sg = noiseOf(a), t2 = Math.max(0, 1 - (s.k + 1) / steps), b = keep(t2, cosine), sb = noiseOf(b); s.x = s.x.map((x) => { const g = guess(x, s.data, a, sg); return [0, 1].map((k) => b * g[k] + sb * (x[k] - a * g[k]) / sg); }); s.t = t2; s.k++; s.track.push(s.x[7].slice()); return s.k < steps; };
  const pts = sampling ? s.x : s.data.map((p, i) => [0, 1].map((k) => a * p[k] + sg * s.eps[i][k]));
  const far = pts.reduce((q, x) => q + Math.min(...s.data.map((p) => Math.hypot(x[0] - p[0], x[1] - p[1]))), 0) / NP;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const s = run.current;
    const write = (q, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(q, x, y); }, P = (p) => [SIZE / 2 + p[0] * SCALE, 20 + SIZE / 2 - p[1] * SCALE];
    write(sampling ? "NEW POINTS MADE FROM NOISE (GREEN), TRAINING DATA (GRAY)" : "THE DATA WITH NOISE ADDED (BLUE), THE CLEAN DATA (GRAY)", 0, 11); ctx.save(); ctx.beginPath(); ctx.rect(0, 20, SIZE, SIZE); ctx.clip(); ctx.fillStyle = "rgba(148,163,184,0.05)"; ctx.fillRect(0, 20, SIZE, SIZE);
    const dots = (ps, c, r) => { ctx.fillStyle = c; for (const p of ps) { const [x, y] = P(p); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } }; dots(s.data, "rgba(148,163,184,0.35)", 2); dots(pts, sampling ? "#34d399" : "#60a5fa", 2.8);
    // one point in detail: where it is and what the model believes it should be
    const q = pts[7], g = sg > 0.01 ? guess(q, s.data, a, sg) : q; if (sampling) { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6; ctx.beginPath(); s.track.forEach((p) => ctx.lineTo(...P(p))); ctx.stroke(); } const [qx, qy] = P(q), [gx, gy] = P(g); ctx.strokeStyle = "#f472b6"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.lineWidth = 2.6; for (const e of [1, -1]) { ctx.moveTo(gx - 6, gy - 6 * e); ctx.lineTo(gx + 6, gy + 6 * e); } ctx.stroke(); ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(qx, qy, 6, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    const c = window.drawAxes(ctx, [446, 26, W - 8, 170], { x: [0, 1], y: [0, 1], xTicks: [0, 0.5, 1], xFmt: (v) => (v === 0 ? "clean" : v === 1 ? "noise" : ""), yTicks: [0, 0.5, 1], yFmt: (v) => Math.round(v * 100) + "%" }); write("HOW MUCH OF THE DATA IS LEFT", 414, 11); [["#60a5fa", (t) => keep(t, cosine)], ["#94a3b8", (t) => noiseOf(keep(t, cosine))]].forEach(([col, f]) => { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i <= 80; i++) ctx.lineTo(c.sx(i / 80), c.sy(f(i / 80))); ctx.stroke(); }); ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(c.sx(t), 26); ctx.lineTo(c.sx(t), 170); ctx.stroke(); ctx.setLineDash([]); write("data", c.sx(0.06), c.sy(0.9), "#60a5fa"); write("noise", c.sx(0.06), c.sy(0.24), "#94a3b8");
    // the way to noise in small pictures
    write("ON THE WAY FROM CLEAN TO NOISE", 414, 214); for (let k = 0; k < 6; k++) { const tt = k / 5, b = keep(tt, cosine), sb = noiseOf(b), ox = 414 + (k % 3) * 104, oy = 224 + ((k / 3) | 0) * 98, B = 92; ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, B, B); ctx.clip(); ctx.fillStyle = "rgba(148,163,184,0.06)"; ctx.fillRect(ox, oy, B, B); ctx.fillStyle = "rgba(96,165,250,0.85)"; s.data.forEach((p, i) => ctx.fillRect(ox + B / 2 + (b * p[0] + sb * s.eps[i][0]) * 27 - 0.8, oy + B / 2 - (b * p[1] + sb * s.eps[i][1]) * 27 - 0.8, 1.7, 1.7)); ctx.restore(); if (Math.abs(tt - t) < 0.1) { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6; ctx.strokeRect(ox, oy, B, B); } }
  });
  _useEffect(() => {
    if (mode === "idle") return;
    let raf, v = levelRef.current; const due = window.makePacer();
    const loop = (now) => { const n = due(now, mode === "noise" ? 40 : Math.max(2, steps / 3)); if (n) { let go = true; for (let i = 0; i < n && go; i++) { if (mode === "noise") { v = Math.min(1, v + 0.01); go = v < 1; } else go = clean(); } if (mode === "noise") setLevel(v); setTick((q) => q + 1); if (!go) { setMode("idle"); return; } } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [mode, steps, cosine, key]);
  const stop = () => { setMode("idle"); s.x = null; };

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { s.x = null; setLevel(0); setMode("noise"); }}>ADD NOISE</DemoButton>
        <DemoButton onClick={() => { begin(); setMode("sample"); setTick((v) => v + 1); }} primary>MAKE NEW POINTS</DemoButton>
        <DemoButton onClick={() => { stop(); setLevel(0); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// SHAPE OF THE DATA" value={shape} onChange={(v) => { stop(); setShape(v); }} options={Object.entries(SHAPES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// NOISE LEVEL" min={0} max={1} step={0.01} value={level} onChange={(v) => { stop(); setLevel(v); }} help="0: the clean data. 1: pure noise." />
      <Slider label="// STEPS TO REMOVE THE NOISE" min={1} max={60} step={1} value={steps} onChange={(v) => { setMode("idle"); setSteps(v); }} tone="violet" help="How many small steps lead from noise back to a clean point." />
      <SegmentedControl label="// NOISE SCHEDULE" value={cosine ? "cosine" : "linear"} onChange={(v) => { stop(); setCosine(v === "cosine"); }} options={[{ value: "cosine", label: "Cosine" }, { value: "linear", label: "Linear" }]} help="How fast the data disappears. The linear schedule destroys it earlier." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="DATA LEFT" value={Math.round(100 * a) + "%"} accent="#60a5fa" />
        <StatReadout label="DISTANCE TO THE SHAPE" value={far.toFixed(2)} accent={far < 0.1 ? "#34d399" : "#f87171"} />
        <StatReadout label="STEPS DONE" value={sampling ? `${s.k} of ${steps}` : "—"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#fbbf24", label: "one point followed" }, { color: "#f472b6", label: "cross: the guess of its clean place" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Destroying a picture with noise is easy. A diffusion model learns the way back. If it
        can remove a <b>little</b> noise, it can start with nothing but noise and remove some
        of it again and again, until a new picture is left.
      </DemoP>
      <DemoUL>
        <DemoLI>
          For every noisy point the model <b>guesses</b> where it came from, the pink cross.
        </DemoLI>
        <DemoLI>
          With much noise many origins are possible, so the best guess is their{" "}
          <b>average</b>, somewhere in the middle.
        </DemoLI>
        <DemoLI>
          The point moves only a small step in that direction. Then the model guesses again
          with less noise, and the guess gets <b>sharper</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        A real model is a neural network that has learned these guesses from examples. Here
        they are calculated exactly from the gray points. That is why the new points land
        almost on top of the data. A network is less exact, and this is what lets it create
        something new.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Diffusion is the dominant paradigm for high-quality image, audio and video
        generation: Stable Diffusion, DALL&middot;E, Midjourney and Sora are all
        diffusion or its flow-matching cousins. The two-direction recipe on screen, a
        fixed and easy forward noising process plus a <i>learned</i> reverse denoiser,
        is what made training stable where GANs were notoriously brittle.
      </DemoP>
      <DemoP>Several pieces here are load-bearing in practice:</DemoP>
      <DemoUL>
        <DemoLI>
          The <b>noise schedule</b> and the sampler, DDPM against the DDIM used here,
          trade sample quality against the number of steps. That is the main speed
          lever, since naive diffusion is slow.
        </DemoLI>
        <DemoLI>
          The denoiser secretly estimates the <i>score</i>, the gradient of
          log-density, which ties diffusion to score-based and energy models.
        </DemoLI>
        <DemoLI>
          Real systems run it inside the latent space of a VAE, latent diffusion, and
          steer it with text via classifier-free guidance.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Diffusion Sampler"
      subtitle="Making something new by removing noise step by step"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Gray points are the training data. Blue points have noise added, and green points are new.","The yellow point is followed on its way. The pink cross is the model's guess of its clean place.","The small pictures show how the shape disappears."],
  tries: [
    { ask: "When does the shape disappear?",
      set: { "// NOISE LEVEL": 0.6 }, do: [], after: 400, check: ["DATA LEFT > 40", "DATA LEFT < 75"],
      see: "More than half of the data is left, but the two moons can no longer be seen.",
      why: "The noise moves each point further than the shape is wide. Still, the points contain a weak hint, and the model has to use it." },
    { ask: "Can noise turn into the shape?",
      set: { "// STEPS TO REMOVE THE NOISE": 40 }, do: ["RESET", "MAKE NEW POINTS"], after: 4500, check: ["DISTANCE TO THE SHAPE < 0.08", "STEPS DONE has 40 of 40"],
      see: "The points gather slowly and end on the two moons. The yellow line shows how one point changes its direction.",
      why: "The first guesses point to the middle. With each step less noise is left, and the guesses become more precise." },
    { ask: "Why not remove all noise at once?",
      set: { "// STEPS TO REMOVE THE NOISE": 1 }, do: ["RESET", "MAKE NEW POINTS"], after: 2500, check: ["DISTANCE TO THE SHAPE > 0.25"],
      see: "All 260 points land on the same spot between the moons, where there is no data at all.",
      why: "From pure noise every origin is possible, so the best single guess is the average of all data. In pictures this looks blurry." },
  ],
  math: [String.raw`x_t = \sqrt{\bar\alpha_t}\, x_0 + \sqrt{1 - \bar\alpha_t}\,\varepsilon, \qquad x_{t-1} = \sqrt{\bar\alpha_{t-1}}\, \hat{x}_0 + \sqrt{1 - \bar\alpha_{t-1}}\,\hat\varepsilon`, "First the noisy point: part data, part noise. Then a DDIM step: guess the clean point, and mix it again with a little less noise."],
  trap: "Believing the network removes noise by one good guess. A single guess is an average. Many small steps, each with a new guess, are what makes the result sharp.",
  say: "Training is a simple regression: predict the added noise with squared error. The prediction gives the score, the gradient of the log density. DDIM is deterministic and allows few steps, DDPM adds fresh noise.",
};

window.mountDemo(<DiffusionDemo />);
