// demos/tsne.jsx — t-SNE, the real gradient descent on KL divergence.
//
// t-SNE embeds high-dimensional points in 2D so that NEIGHBORHOODS are
// preserved. It turns pairwise distances into probabilities:
//   high-D: p_ij from Gaussians whose width is set per-point by PERPLEXITY,
//   low-D : q_ij from a heavy-tailed Student-t (1+||y_i−y_j||²)⁻¹,
// then moves the 2D points to minimize KL(P‖Q) by gradient descent:
//   ∂C/∂y_i = 4 Σ_j (p_ij − q_ij)(y_i − y_j)(1+||y_i−y_j||²)⁻¹.
// The Student-t's fat tail is what lets clusters push apart and spread to fill
// the plane. We run it live on a few genuine high-D Gaussian blobs.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 500, H = 480;
const DIM = 12;

function TSNEDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const rafRef = _useRef(0);
  const [K, setK] = _useState(4);
  const [perp, setPerp] = _useState(20);
  const [lr, setLr] = _useState(140);
  const [sep, setSep] = _useState(2.2);
  const [running, setRunning] = _useState(true);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const sim = _useRef(null);

  function rng(s0) { let s = s0 >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function reset() {
    const r = rng(seed * 7919 + K * 31 + Math.round(sep * 10));
    const perCluster = K === 1 ? 104 : 26, N = K * perCluster;
    const centers = Array.from({ length: K }, () => Array.from({ length: DIM }, () => sep * randn(r)));
    const X = [], lab = [];
    for (let c = 0; c < K; c++) for (let n = 0; n < perCluster; n++) {
      X.push(centers[c].map(m => m + randn(r))); lab.push(c);
    }
    // high-D pairwise squared distances
    const D2 = X.map((xi) => X.map((xj) => { let s = 0; for (let d = 0; d < DIM; d++) { const t = xi[d] - xj[d]; s += t * t; } return s; }));
    // P with per-point beta tuned to target perplexity
    const P = Array.from({ length: N }, () => new Array(N).fill(0));
    const logU = Math.log(perp);
    for (let i = 0; i < N; i++) {
      let betaMin = -Infinity, betaMax = Infinity, beta = 1;
      let row = null;
      for (let it = 0; it < 50; it++) {
        row = new Array(N); let sum = 0;
        for (let j = 0; j < N; j++) { if (j === i) { row[j] = 0; continue; } const v = Math.exp(-D2[i][j] * beta); row[j] = v; sum += v; }
        sum = sum || 1e-12;
        let H = 0; for (let j = 0; j < N; j++) { const p = row[j] / sum; if (p > 1e-12) H += -p * Math.log(p); }
        const diff = H - logU;
        if (Math.abs(diff) < 1e-3) break;
        if (diff > 0) { betaMin = beta; beta = betaMax === Infinity ? beta * 2 : (beta + betaMax) / 2; }
        else { betaMax = beta; beta = betaMin === -Infinity ? beta / 2 : (beta + betaMin) / 2; }
      }
      let sum = 0; for (let j = 0; j < N; j++) sum += row[j]; sum = sum || 1e-12;
      for (let j = 0; j < N; j++) P[i][j] = row[j] / sum;
    }
    // symmetrize + normalize
    let psum = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { P[i][j] = (P[i][j] + P[j][i]) / (2 * N); psum += P[i][j]; }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) P[i][j] = Math.max(P[i][j] / (psum || 1), 1e-12);
    // init Y
    const Y = Array.from({ length: N }, () => [1e-2 * randn(r), 1e-2 * randn(r)]);
    const vel = Array.from({ length: N }, () => [0, 0]);
    sim.current = { N, X, lab, P, Y, vel, iter: 0, kl: 0 };
    setTick(t => t + 1);
  }
  _useEffect(() => { reset(); /* eslint-disable-next-line */ }, [K, perp, sep, seed]);

  function step() {
    const st = sim.current; if (!st) return;
    const { N, P, Y, vel } = st;
    const exa = st.iter < 100 ? 4 : 1;        // early exaggeration
    const mom = st.iter < 100 ? 0.5 : 0.8;
    // low-D affinities
    const num = Array.from({ length: N }, () => new Array(N).fill(0));
    let qsum = 0;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = Y[i][0] - Y[j][0], dy = Y[i][1] - Y[j][1];
      const v = 1 / (1 + dx * dx + dy * dy); num[i][j] = v; num[j][i] = v; qsum += 2 * v;
    }
    qsum = qsum || 1e-12;
    let kl = 0;
    for (let i = 0; i < N; i++) {
      let gx = 0, gy = 0;
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        const q = num[i][j] / qsum;
        const mult = (exa * P[i][j] - q) * num[i][j];
        gx += mult * (Y[i][0] - Y[j][0]); gy += mult * (Y[i][1] - Y[j][1]);
        if (q > 1e-12 && P[i][j] > 1e-12) kl += P[i][j] * Math.log(P[i][j] / q);
      }
      vel[i][0] = mom * vel[i][0] - (lr / N) * 4 * gx;
      vel[i][1] = mom * vel[i][1] - (lr / N) * 4 * gy;
    }
    for (let i = 0; i < N; i++) { Y[i][0] += vel[i][0]; Y[i][1] += vel[i][1]; }
    // recenter
    let mx = 0, my = 0; for (let i = 0; i < N; i++) { mx += Y[i][0]; my += Y[i][1]; } mx /= N; my /= N;
    for (let i = 0; i < N; i++) { Y[i][0] -= mx; Y[i][1] -= my; }
    st.iter++; st.kl = kl;
  }

  _useEffect(() => {
    let last = performance.now();
    const tick = (now) => {
      if (running && now - last > 16) { last = now; step(); setTick(t => t + 1); }
      draw();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    /* eslint-disable-next-line */
  }, [running, lr, K]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    const st = sim.current; if (!st) return;
    const { N, Y, lab } = st;
    // auto-fit
    let xmn = Infinity, xmx = -Infinity, ymn = Infinity, ymx = -Infinity;
    for (let i = 0; i < N; i++) { xmn = Math.min(xmn, Y[i][0]); xmx = Math.max(xmx, Y[i][0]); ymn = Math.min(ymn, Y[i][1]); ymx = Math.max(ymx, Y[i][1]); }
    const pad = 40, span = Math.max(xmx - xmn, ymx - ymn, 1e-3) * 1.1;
    const cx = (xmn + xmx) / 2, cy = (ymn + ymx) / 2;
    const PX = (x) => W / 2 + (x - cx) / span * (W - 2 * pad);
    const PY = (y) => H / 2 - 10 + (y - cy) / span * (H - 60 - 2 * pad);
    const hue = (c) => `hsl(${Math.round((c / K) * 320)}, 70%, 62%)`;

    ctx.fillStyle = "#94a3b8"; ctx.fillText((K === 1 ? "one single blob in " : K + " blobs in ") + DIM + " dimensions, shown in 2. Color = true cluster", pad, 20);
    for (let i = 0; i < N; i++) { ctx.fillStyle = hue(lab[i]); ctx.beginPath(); ctx.arc(PX(Y[i][0]), PY(Y[i][1]), 3.4, 0, 7); ctx.fill(); }

    ctx.fillStyle = "#a855f7"; ctx.font = "600 15px Space Grotesk, sans-serif";
    ctx.fillText("iter " + st.iter, pad, H - 16);
    ctx.fillStyle = "#34d399"; ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText("KL(P‖Q) " + st.kl.toFixed(3), pad + 110, H - 16);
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
      <Slider label="// PERPLEXITY" min={3} max={40} step={1} value={perp} onChange={setPerp} tone="violet"
        help="Roughly the number of neighbors each point tries to keep close. Low = many tiny local clusters (can shatter real groups); high = broader structure but blurs fine detail. The single most important t-SNE knob. Resets the run." />
      <Slider label="// CLUSTERS" min={1} max={6} step={1} value={K} onChange={setK}
        help="Number of true high-dimensional Gaussian blobs. Each is well separated in 12-D; t-SNE has to discover that separation from neighborhoods alone." />
      <Slider label="// HIGH-D SEPARATION" min={1} max={4} step={0.2} value={sep} onChange={setSep}
        help="How far apart the blobs sit in the original 12-D space. Lower = overlapping clusters that t-SNE struggles to pull apart cleanly." />
      <Slider label="// LEARNING RATE" min={40} max={400} step={10} value={lr} onChange={setLr}
        help="Step size for the KL gradient descent. Too low crawls; too high makes points fly apart into a ball. The classic t-SNE failure mode is a bad learning rate." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RESUME"}</DemoButton>
        <DemoButton onClick={() => setSeed(s => s + 1)}>RESTART</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ITERATION" value={st ? st.iter : 0} accent="#a855f7" />
        <StatReadout label="KL DIVERGENCE" value={st ? st.kl.toFixed(3) : "—"} accent="#34d399" />
      </div>
      <Legend items={[{ color: "#a855f7", label: "each color = a true cluster" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The points live in 12 dimensions as a few well-separated Gaussian blobs. You
        cannot see that directly, so t-SNE has to recover it. It converts high-D
        distances into neighbor probabilities, with the Gaussian width of each point
        set by <b>PERPLEXITY</b>, does the same in 2D with a heavy-tailed Student-t,
        and slides the 2D points to make the two probability tables agree,
        minimizing KL(P‖Q). Watch the first hundred or so iterations: an early
        exaggeration phase inflates P so the true clusters punch apart, then they
        settle and spread to fill the plane.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>PERPLEXITY</b> is the knob that matters most. Too low and a single blob
          can shatter into several phantom islands; too high and nearby blobs blur
          together.
        </DemoLI>
        <DemoLI>
          Drop <b>HIGH-D SEPARATION</b> so the blobs overlap and t-SNE visibly
          struggles.
        </DemoLI>
        <DemoLI>
          <b>LEARNING RATE</b> is the size of each step. Anywhere on this slider the map
          settles. Far beyond it, the points fly apart into a featureless ball.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The fat tail of the Student-t is the quiet hero: it lets far-apart clusters
        repel without the crowding that plain Gaussian-in-2D suffers.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        t-SNE (van der Maaten & Hinton 2008) is the default for visualizing
        high-dimensional structure: word and image{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/embeddings/`} style={{ color: "#a855f7" }}>embeddings</a>,
        single-cell genomics, hidden-layer activations. It's a nonlinear cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pca/`} style={{ color: "#a855f7" }}>PCA</a>:
        PCA preserves global variance directions, t-SNE preserves local neighborhoods,
        so it separates clusters PCA smears together. UMAP is the faster modern
        alternative with similar output and better global structure.
      </DemoP>
      <DemoP>
        Read t-SNE plots with care. It is a visualization tool, not a clustering or
        distance-preserving one. Cluster <i>sizes</i> and the <i>gaps between</i>{" "}
        clusters are largely meaningless (the algorithm equalizes density), so don't
        infer "these two groups are far apart" from the picture. Results depend on
        perplexity, learning rate, and the random seed; apparent clusters can be
        artifacts, and it doesn't give a reusable mapping for new points the way PCA or
        a parametric encoder does. UMAP and PCA are worth cross-checking against.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="t-SNE"
      subtitle="Squeeze 12 dimensions into 2 and watch groups form, including groups that are not really there."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each point lives in 12 dimensions, and its color is the true group. The map on screen tries to keep neighbors together. Only who is next to whom means something here, not the distances between groups.",
  tries: [
    { ask: "Show it one single blob, with perplexity 3. How many clusters do you see?",
      set: { "// CLUSTERS": 1, "// PERPLEXITY": 3 }, do: ["RESTART", "RESUME"], after: 6000, check: ["ITERATION > 150", "KL DIVERGENCE > 1"],
      see: "Several clumps, although the data has no groups at all.",
      why: "Perplexity is roughly the number of neighbors each point cares about. With 3, random small groups get pulled together. Never report clusters from one t-SNE plot." },
    { ask: "Same blob, perplexity 40.",
      set: { "// CLUSTERS": 1, "// PERPLEXITY": 40 }, do: ["RESTART", "RESUME"], after: 6000, check: ["ITERATION > 150", "KL DIVERGENCE < 1"],
      see: "One round cloud, as it should be.",
      why: "Each point now looks at a large share of the data, so accidents average out. Always try several values." },
    { ask: "Four groups that overlap a lot: separation 1.",
      set: { "// CLUSTERS": 4, "// HIGH-D SEPARATION": 1 }, do: ["RESTART", "RESUME"], after: 6000, check: ["ITERATION > 150", "KL DIVERGENCE > 0.5"],
      see: "The colors mix in one cloud. Compare with a separation of 3, where the groups fall apart cleanly.",
      why: "The map cannot show structure that is not in the neighborhoods. It is a picture of the data, not a classifier." },
  ],
  math: [String.raw`\min_Y\ \text{KL}(P\,\|\,Q)=\sum_{i\neq j}p_{ij}\log\frac{p_{ij}}{q_{ij}}`, "P says who is a neighbor in the original space, Q says it on the map. The points move until the two agree."],
  trap: "Reading meaning into cluster sizes or the gaps between clusters. Both are side effects of the method. Use the map to get ideas, then check them in the original space.",
  say: "t-SNE matches neighbor probabilities between the original space and a 2-D map. The heavy-tailed distribution on the map keeps clusters from crowding. It preserves local structure, not global distances. UMAP is faster and similar in spirit. I use both only for exploring.",
};

window.mountDemo(<TSNEDemo />);
