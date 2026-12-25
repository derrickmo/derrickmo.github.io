// demos/gan.jsx — a real generative adversarial network in the browser.
// Tiny generator (z ∈ R^2 -> 2-layer MLP -> point in R^2) duels a tiny
// discriminator (2 -> 16 -> 1 sigmoid). Non-saturating GAN loss, manual
// backprop with SGD+momentum. Real, watchable, ~6k flops per step.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, SegmentedControl, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, SIZE = 392, B = 32, SCALE = 105, GRID = 28;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, sigmoid = (v) => 1 / (1 + Math.exp(-v));
const SPOTS = Array.from({ length: 8 }, (_, k) => [1.2 * Math.cos(k * Math.PI / 4), 1.2 * Math.sin(k * Math.PI / 4)]);
const SHAPES = {
  ring: { label: "Ring", f: (r) => { const a = 2 * Math.PI * r(); return [1.2 * Math.cos(a) + 0.05 * gauss(r), 1.2 * Math.sin(a) + 0.05 * gauss(r)]; } },
  eight: { label: "Eight groups", f: (r) => { const c = SPOTS[(r() * 8) | 0]; return [c[0] + 0.06 * gauss(r), c[1] + 0.06 * gauss(r)]; } },
};
function newRun(shape, seed) { const r = window.repeatableRandom(seed), o = { leaky: true }; return { r, G: window.tinyNet([2, 24, 24, 2], r, o), D: window.tinyNet([2, 24, 24, 1], r, o), n: 0, hist: [], real: Array.from({ length: 220 }, () => SHAPES[shape].f(r)), z: Array.from({ length: 220 }, () => [gauss(r), gauss(r)]) }; }
function step(m, f, turns) {
  const { r, G, D } = m; let ok = 0;
  for (let i = 0; i < B; i++) { const a = sigmoid(D.run(f(r))[0]); D.back([a - 0.9]); const b = sigmoid(D.run(G.run([gauss(r), gauss(r)]))[0]); D.back([b]); ok += (a > 0.5) + (b < 0.5); } D.step(0.004, 2 * B, 0.5);
  for (let q = 0; q < turns; q++) { for (let i = 0; i < B; i++) { const x = G.run([gauss(r), gauss(r)]), d = D.run(x); G.back(D.back([sigmoid(d[0]) - 1])); } D.clear(); G.step(0.002, B, 0.5); }
  m.acc = m.acc === undefined ? ok / B / 2 : 0.98 * m.acc + 0.02 * ok / B / 2; m.n++;
}
// How many of the eight directions are covered, and how many fakes lie on the shape?
function measure(m, shape) { const cnt = new Array(8).fill(0); let good = 0; for (const z of m.z) { const x = m.G.run(z), k = Math.round(Math.atan2(x[1], x[0]) / (Math.PI / 4) + 8) % 8, near = shape === "ring" ? Math.abs(Math.hypot(...x) - 1.2) < 0.2 : Math.hypot(x[0] - SPOTS[k][0], x[1] - SPOTS[k][1]) < 0.25; if (near) { good++; cnt[k]++; } } return { found: cnt.filter((c) => c >= 5).length, good: good / m.z.length }; }

function GANDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [shape, setShape] = _useState("ring");
  const [turns, setTurns] = _useState(1);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(2);
  const [, setTick] = _useState(0);
  const key = shape + seed + "/" + turns; if (!run.current || run.current.key !== key) { run.current = newRun(shape, seed); run.current.key = key; }
  const m = run.current, now = measure(m, shape), go = (n) => { const m = run.current; for (let i = 0; i < n; i++) { step(m, SHAPES[shape].f, turns); if (m.n % 20 === 0) { const q = measure(m, shape); m.hist.push([q.good, m.acc]); } } };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); }, P = (p) => [SIZE / 2 + p[0] * SCALE, 20 + SIZE / 2 - p[1] * SCALE];
    write("REAL POINTS (BLUE), FAKES (YELLOW), AND THE DETECTIVE'S OPINION (SHADING)", 0, 11); ctx.save(); ctx.beginPath(); ctx.rect(0, 20, SIZE, SIZE); ctx.clip();
    const c = SIZE / GRID, o = document.createElement("canvas"); o.width = o.height = GRID; window.paintPixels(o.getContext("2d"), GRID, GRID, 1, (k) => { const v = sigmoid(m.D.run([((k % GRID + 0.5) * c - SIZE / 2) / SCALE, (SIZE / 2 - (((k / GRID) | 0) + 0.5) * c) / SCALE])[0]); return [Math.round(90 - 65 * v), Math.round(22 + 50 * v), Math.round(50 + 62 * v)]; }); ctx.imageSmoothingEnabled = true; ctx.drawImage(o, 0, 20, SIZE, SIZE);
    const dots = (ps, col, r) => { ctx.fillStyle = col; for (const p of ps) { const [x, y] = P(p); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } }; dots(m.real, "rgba(96,165,250,0.85)", 2.8); dots(m.z.map((z) => m.G.run(z)), "#fbbf24", 2.8); ctx.restore();
    ctx.fillStyle = "rgb(25,72,112)"; ctx.fillRect(414, 22, 14, 12); write("the detective says: real", 434, 32, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgb(90,22,50)"; ctx.fillRect(414, 42, 14, 12); write("the detective says: fake", 434, 52, "#cbd5e1", "10px JetBrains Mono, monospace");
    const n = Math.max(500, m.n), axes = (y0, y1, t) => { write(t, 414, y0 - 12); return window.drawAxes(ctx, [450, y0, W - 8, y1], { x: [0, n], y: [0, 1], xTicks: window.niceTicks(0, n, 4), xFmt: (v) => v.toLocaleString(), yTicks: [0, 0.5, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "rounds" }); }, line = (a, k, col) => { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); m.hist.forEach((h, i) => ctx.lineTo(a.sx((i + 1) * 20), a.sy(h[k]))); ctx.stroke(); };
    const a = axes(92, 204, "FAKES THAT LIE ON THE REAL SHAPE"); line(a, 0, "#fbbf24"); const b = axes(270, 382, "HOW OFTEN THE DETECTIVE IS RIGHT"); ctx.strokeStyle = "#34d399"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(450, b.sy(0.5)); ctx.lineTo(W - 8, b.sy(0.5)); ctx.stroke(); ctx.setLineDash([]); write("pure guessing", W - 10, b.sy(0.5) + 11, "#34d399", undefined, "right"); line(b, 1, "#f472b6");
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = Math.min(turns > 4 ? 3 : 12, due(t, 300)); go(k); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(500); setTick((v) => v + 1); }}>500 ROUNDS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW START</DemoButton>
      </div>
      <SegmentedControl label="// REAL SHAPE" value={shape} onChange={(v) => { setRunning(false); setShape(v); }} options={Object.entries(SHAPES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// FORGER TURNS PER ROUND" min={1} max={12} step={1} value={turns} onChange={setTurns} tone="violet" help="How often the generator learns before the discriminator gets its next turn. Changing it starts over." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FAKES ON THE SHAPE" value={Math.round(now.good * 100) + "%"} accent="#fbbf24" />
        <StatReadout label="PARTS OF THE SHAPE COVERED" value={now.found + " of 8"} accent={now.found > 6 ? "#34d399" : "#f87171"} />
        <StatReadout label="DETECTIVE IS RIGHT" value={m.acc === undefined ? "—" : Math.round(m.acc * 100) + "%"} accent="#f472b6" />
        <StatReadout label="ROUNDS" value={m.n.toLocaleString()} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "real" }, { color: "#fbbf24", label: "fake" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two networks learn by playing against each other. The <b>generator</b> is a forger: it
        turns random numbers into points and never sees the real ones. The{" "}
        <b>discriminator</b> is a detective: it tries to tell real points from fakes.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The forger learns only from the detective. It moves its points to where the
          detective says <b>real</b>.
        </DemoLI>
        <DemoLI>
          The detective then finds the next difference, and so both get better.
        </DemoLI>
        <DemoLI>
          If the fakes are perfect, the detective can only <b>guess</b>, and is right half of
          the time.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The balance is delicate. If the forger learns much more often than the detective, it
        finds one point that the detective accepts right now and puts <b>everything</b> there.
        This is mode collapse. The detective then marks this point as fake, the forger jumps
        to the next one, and the variety never comes back.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Every modern image and video generator descends from this two-player game.
        StyleGAN, BigGAN, CycleGAN, pix2pix, super-resolution and image-to-image
        translation are all built on the GAN objective you are looking at here, with
        bigger nets and stabilizing tricks such as spectral norm, gradient penalty
        and progressive growth. Even text-to-image diffusion borrowed the adversarial
        idea via classifier-guided sampling.
      </DemoP>
      <DemoP>
        The deep insight is the framing. Do not define a loss on individual samples.
        Define one model that learns to recognize the whole distribution, and use its
        gradient as the loss. That move lets you learn implicit densities you could
        never write down in closed form, which is exactly what discriminator-as-critic
        does in three other places:
      </DemoP>
      <DemoUL>
        <DemoLI>Score-based diffusion.</DemoLI>
        <DemoLI>RLHF reward models.</DemoLI>
        <DemoLI>Self-play training.</DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="GAN 2-D"
      subtitle="A forger and a detective learn from each other"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/generative/`}
      tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Blue points are real, yellow points are made by the forger.","The shading shows the detective's opinion: blue means real, red means fake.","The charts show how good the fakes are and how often the detective is right."],
  tries: [
    { ask: "Can the forger learn the ring?",
      set: {  }, do: ["500 ROUNDS", "500 ROUNDS"], after: 500, check: ["FAKES ON THE SHAPE > 75", "PARTS OF THE SHAPE COVERED = 8 of 8"],
      see: "The yellow points cover the whole ring. The detective is right only a little more than half of the time.",
      why: "The forger never sees a real point. It only follows the direction in which the detective becomes less suspicious." },
    { ask: "What if the forger gets too many turns?",
      set: { "// REAL SHAPE": "Eight groups", "// FORGER TURNS PER ROUND": 10 }, do: ["500 ROUNDS"], after: 800, check: ["PARTS OF THE SHAPE COVERED has of 8", "PARTS OF THE SHAPE COVERED < 4"],
      see: "All 220 fakes crowd around one of the eight groups. Press Train and watch them jump around.",
      why: "In ten turns the forger finds the one place the detective likes best and moves everything there." },
    { ask: "Does it work with equal turns?",
      set: { "// REAL SHAPE": "Eight groups", "// FORGER TURNS PER ROUND": 1 }, do: ["500 ROUNDS", "500 ROUNDS", "500 ROUNDS"], after: 500, check: ["PARTS OF THE SHAPE COVERED > 5"],
      see: "Most of the eight groups get their share of fakes. A few points still lie in between.",
      why: "The detective reacts to every small move of the forger, so no single place stays attractive. Separate groups are still harder than a ring." },
  ],
  math: [String.raw`\min_G \max_D \; \mathbb{E}_{x}\big[\log D(x)\big] + \mathbb{E}_{z}\big[\log\big(1 - D(G(z))\big)\big]`, "The detective D wants a high value for real points and a low one for fakes. The forger G wants the opposite for its fakes. In practice G maximizes log D(G(z)), which gives stronger gradients at the start."],
  trap: "Reading the losses like those of an ordinary network. They need not go down, because each side makes the task of the other one harder. Look at the samples.",
  say: "With a perfect discriminator the generator minimizes the Jensen-Shannon divergence. Typical problems are mode collapse, vanishing gradients and unstable training. Wasserstein loss, gradient penalties and spectral normalization help.",
};

window.mountDemo(<GANDemo />);
