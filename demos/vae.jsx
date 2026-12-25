// demos/vae.jsx — a tiny variational autoencoder trained live in the browser.
// Real analytic backprop through encoder -> reparameterization -> decoder, with
// reconstruction + KL loss. Shows the data space (reconstructions + generated
// samples) and the 2-D latent space organizing toward the unit Gaussian prior.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, N = 160, B = 32, PW = 226, RATE = 0.005;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const SHAPES = {
  ring: { label: "Ring", f: (r, i) => { const a = 2 * Math.PI * i / N; return [1.2 * Math.cos(a) + 0.05 * gauss(r), 1.2 * Math.sin(a) + 0.05 * gauss(r)]; } },
  groups: { label: "Three groups", f: (r, i) => { const c = [[-1, 0.75], [1, 0.75], [0, -1]][Math.floor(3 * i / N)]; return [c[0] + 0.16 * gauss(r), c[1] + 0.16 * gauss(r)]; } },
  spiral: { label: "Spiral", f: (r, i) => { const t = 3.2 * Math.PI * i / N, q = 0.15 + 1.15 * i / N; return [q * Math.cos(t) + 0.03 * gauss(r), q * Math.sin(t) + 0.03 * gauss(r)]; } },
};
function newRun(shape, seed) {
  const r = window.repeatableRandom(seed); return { r, data: Array.from({ length: N }, (_, i) => SHAPES[shape].f(r, i)), enc: window.tinyNet([2, 24, 4], r), dec: window.tinyNet([2, 24, 2], r), n: 0, hist: [], z: Array.from({ length: 220 }, () => [gauss(r), gauss(r)]) };
}
const encode = (m, x) => { const h = m.enc.run(x); return { mu: [h[0], h[1]], lv: [2, 3].map((k) => Math.max(-9, Math.min(4, h[k]))) }; };
function epoch(m, beta) {
  let rec = 0, kl = 0; const order = m.data.map((_, i) => i); for (let i = N - 1; i > 0; i--) { const j = (m.r() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  for (let b = 0; b < N; b += B) {
    for (let q = b; q < b + B; q++) {
      const x = m.data[order[q]], { mu, lv } = encode(m, x), e = [gauss(m.r), gauss(m.r)], sd = lv.map((v) => Math.exp(v / 2)), y = m.dec.run([mu[0] + sd[0] * e[0], mu[1] + sd[1] * e[1]]), dy = [y[0] - x[0], y[1] - x[1]], dz = m.dec.back(dy);
      rec += (dy[0] ** 2 + dy[1] ** 2) / 2; kl += [0, 1].reduce((s, k) => s - 0.5 * (1 + lv[k] - mu[k] ** 2 - Math.exp(lv[k])), 0);
      m.enc.back([dz[0] + beta * mu[0], dz[1] + beta * mu[1], ...[0, 1].map((k) => dz[k] * e[k] * sd[k] / 2 + beta * (Math.exp(lv[k]) - 1) / 2)]);
    } m.enc.step(RATE, B); m.dec.step(RATE, B);
  } m.n++; m.hist.push([rec / N, kl / N]);
}
const nearest = (p, data) => Math.min(...data.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));

function VAEDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [shape, setShape] = _useState("ring");
  const [beta, setBeta] = _useState(0.05);
  const [running, setRunning] = _useState(false);
  const [pick, setPick] = _useState([0, 0]);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = shape + seed + "/" + beta; if (!run.current || run.current.key !== key) { run.current = newRun(shape, seed); run.current.key = key; }
  const m = run.current, codes = m.data.map((x) => encode(m, x)), back = codes.map((c) => m.dec.run(c.mu)), made = m.z.map((z) => m.dec.run(z)), last = m.hist[m.hist.length - 1], far = made.reduce((s, p) => s + nearest(p, m.data), 0) / made.length, err = back.reduce((s, p, i) => s + Math.hypot(p[0] - m.data[i][0], p[1] - m.data[i][1]), 0) / N;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const OX = [0, (W - PW) / 2, W - PW], hue = (i) => `hsl(${360 * i / N},75%,62%)`, clip = (k, f) => { ctx.save(); ctx.beginPath(); ctx.rect(OX[k], 20, PW, PW); ctx.clip(); ctx.fillStyle = "rgba(148,163,184,0.06)"; ctx.fillRect(OX[k], 20, PW, PW); f(); ctx.restore(); }, P = (k, p, s = 60) => [OX[k] + PW / 2 + p[0] * s, 20 + PW / 2 - p[1] * s], dot = ([x, y], c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    write("DATA AND WHAT COMES BACK", OX[0], 11); write("THE CODES IN BETWEEN", OX[1], 11); write("NEW POINTS FROM RANDOM CODES", OX[2], 11);
    clip(0, () => { m.data.forEach((p) => dot(P(0, p), "rgba(148,163,184,0.45)", 3)); if (m.n) back.forEach((p, i) => { ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...P(0, m.data[i])); ctx.lineTo(...P(0, p)); ctx.stroke(); dot(P(0, p), hue(i), 2.2); }); });
    clip(1, () => { const S = 34; for (const q of [1, 2]) { ctx.strokeStyle = "rgba(226,232,240,0.45)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(...P(1, [0, 0]), q * S, 0, 7); ctx.stroke(); ctx.setLineDash([]); } codes.forEach((c, i) => { const [x, y] = P(1, c.mu, S); ctx.fillStyle = hue(i); ctx.globalAlpha = 0.16; ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, S * Math.exp(c.lv[0] / 2)), Math.max(1, S * Math.exp(c.lv[1] / 2)), 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; dot([x, y], hue(i), 2); }); const [px, py] = P(1, pick, S); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(px - 7, py); ctx.lineTo(px + 7, py); ctx.moveTo(px, py - 7); ctx.lineTo(px, py + 7); ctx.stroke(); });
    clip(2, () => { m.data.forEach((p) => dot(P(2, p), "rgba(148,163,184,0.45)", 3)); if (m.n) made.forEach((p) => dot(P(2, p), "#fbbf24", 2.2)); const y = m.dec.run(pick), [x, q] = P(2, y); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x - 7, q); ctx.lineTo(x + 7, q); ctx.moveTo(x, q - 7); ctx.lineTo(x, q + 7); ctx.stroke(); });
    write("dashed: random codes. Click to pick", OX[1] + PW / 2, 20 + PW + 13, "#94a3b8", undefined, "center"); write("white cross: made from your code", OX[2] + PW / 2, 20 + PW + 13, "#94a3b8", undefined, "center");
    const n = Math.max(100, m.n), kmax = Math.max(4, ...m.hist.map((h) => h[1])), a = window.drawAxes(ctx, [36, 298, 344, H - 26], { x: [0, n], y: [0, 0.75], xTicks: window.niceTicks(0, n, 4), yTicks: [0, 0.25, 0.5, 0.75], xLabel: "passes" }), b = window.drawAxes(ctx, [412, 298, W - 8, H - 26], { x: [0, n], y: [0, kmax], xTicks: window.niceTicks(0, n, 4), yTicks: window.niceTicks(0, kmax, 3), xLabel: "passes" }); write("REBUILD ERROR", 0, 286); write("KL: HOW MUCH THE CODES SAY ABOUT EACH POINT", 384, 286); [[a, 0, "#60a5fa"], [b, 1, "#c084fc"]].forEach(([q, k, c]) => { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); m.hist.forEach((h, i) => ctx.lineTo(q.sx(i + 1), q.sy(Math.min(k ? kmax : 0.75, h[k])))); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 40); for (let i = 0; i < k; i++) epoch(run.current, beta); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), ox = (W - PW) / 2; if (x > ox && x < ox + PW && y > 20 && y < 20 + PW) setPick([(x - ox - PW / 2) / 34, (20 + PW / 2 - y) / 34]); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); for (let i = 0; i < 300; i++) epoch(m, beta); setTick((v) => v + 1); }}>300 PASSES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// SHAPE OF THE DATA" value={shape} onChange={(v) => { setRunning(false); setShape(v); }} options={Object.entries(SHAPES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// ORDER IN THE CODES β" min={0} max={1} step={0.01} value={beta} onChange={setBeta} tone="violet" help="How strongly the codes are pushed into the dashed circles. 0 is an ordinary autoencoder. Changing it starts over." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="REBUILT POINTS ARE OFF BY" value={err.toFixed(2)} accent="#60a5fa" />
        <StatReadout label="NEW POINTS ARE OFF BY" value={far.toFixed(2)} accent={far < 0.2 ? "#34d399" : "#fbbf24"} />
        <StatReadout label="KL" value={last ? last[1].toFixed(2) : "—"} accent="#c084fc" />
        <StatReadout label="PASSES" value={m.n} />
      </div>
      <Legend items={[{ color: "#94a3b8", label: "data" }, { color: "#fbbf24", label: "new points" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        One network turns each point into a short <b>code</b>, a second one turns the code back
        into a point. That alone only copies. To <b>create</b> something new, you want to pick
        a random code and get a sensible point.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A variational autoencoder stores no single code but a small <b>cloud</b> of codes
          for each point. All codes in the cloud have to lead back to that point.
        </DemoLI>
        <DemoLI>
          A second term, the <b>KL</b>, pulls all clouds into the dashed circles, without
          large gaps.
        </DemoLI>
        <DemoLI>
          Then a random code from the circles almost always hits a cloud, and the result
          looks like the data.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The two goals pull in different directions. With β = 0 the copies are perfect, but
        random codes land in gaps. With a large β all clouds become the same, and the code no
        longer says anything about the point.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        VAEs were the first deep generative models to give a smooth, sampleable latent
        space, and that idea is now everywhere. The latent space Stable Diffusion
        denoises in belongs to a VAE, VQ-VAE tokenizes images and audio so
        transformers can generate them, and latent-variable thinking underlies much of
        representation learning. The <b>reparameterization trick</b>, making sampling
        differentiable, is a broadly reusable tool for backprop through stochastic
        nodes.
      </DemoP>
      <DemoP>
        The β knob is a small window onto deep tensions in generative modeling:
      </DemoP>
      <DemoUL>
        <DemoLI>
          The reconstruction-against-regularization tradeoff. β-VAE turns it up to
          encourage disentangled, interpretable factors.
        </DemoLI>
        <DemoLI>
          The <i>posterior collapse</i> failure, where too strong a prior leaves the
          latent code unused.
        </DemoLI>
        <DemoLI>
          The evidence-lower-bound objective you are optimizing here is the same
          variational-inference machinery behind the EM updates in the
          Gaussian-mixtures demo.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Variational Autoencoder"
      subtitle="An autoencoder that can also invent new points"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/generative/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Left: the data in gray and what comes back after encoding and decoding, in color.","Middle: the codes. Each point owns a small cloud, in the same color as on the left.","Right: new points, made from random codes."],
  tries: [
    { ask: "Can it make new points that look real?",
      set: { "// ORDER IN THE CODES β": 0.05 }, do: ["RESET", "300 PASSES"], after: 500, check: ["NEW POINTS ARE OFF BY < 0.25", "REBUILT POINTS ARE OFF BY < 0.2"],
      see: "Most yellow points lie on the ring. Click into the middle picture and watch the white cross on the right.",
      why: "The clouds fill the dashed circles almost without gaps. A random code nearly always hits one of them." },
    { ask: "What if the codes have no order?",
      set: { "// ORDER IN THE CODES β": 0 }, do: ["RESET", "300 PASSES"], after: 500, check: ["REBUILT POINTS ARE OFF BY < 0.12", "NEW POINTS ARE OFF BY > 0.3"],
      see: "The copies are nearly perfect. But the codes lie far outside the circles, and the new points fill the empty middle.",
      why: "Nothing tells the network where to put the codes. Random codes land where it has never been trained." },
    { ask: "And with too much order?",
      set: { "// ORDER IN THE CODES β": 1 }, do: ["RESET", "300 PASSES"], after: 500, check: ["KL < 0.3", "NEW POINTS ARE OFF BY > 0.6"],
      see: "All clouds lie on top of each other. Everything comes back as the same point in the middle.",
      why: "The KL term is now so strong that the cheapest solution is to say nothing at all. This is called posterior collapse." },
  ],
  math: [String.raw`L = \underbrace{\tfrac{1}{2}\lVert x - \hat{x} \rVert^2}_{\text{copy well}} + \beta\, \underbrace{\mathrm{KL}\big(\mathcal{N}(\mu, \sigma^2)\,\Vert\, \mathcal{N}(0, 1)\big)}_{\text{keep the codes in order}}, \qquad z = \mu + \sigma \varepsilon`, "The code z is drawn from the cloud of the point. Written as μ + σε, the random part ε stays outside, and gradients can flow through μ and σ."],
  trap: "Judging a VAE only by how well it copies. The setting with the best copies makes the worst new points here.",
  say: "The loss is the negative evidence lower bound. The reparameterization trick moves the randomness out of the path of the gradient. β-VAE trades sharp copies for a more orderly latent space.",
};

window.mountDemo(<VAEDemo />);
