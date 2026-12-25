// demos/contrastive-learning.jsx — SimCLR / NT-Xent (InfoNCE) on a circle.
//
// Self-supervised contrastive learning makes two augmented "views" of the same
// item land close in embedding space (a positive pair) while pushing every other
// item away (negatives). We optimize the NT-Xent loss directly on embeddings
// living on the unit circle (so cosine similarity = cos of the angle gap):
//   ℓ_i = −log( exp(sim(i,i⁺)/τ) / Σ_{k≠i} exp(sim(i,k)/τ) )
// Minimizing it produces exactly the two properties Wang & Isola identified:
//   alignment  — positive pairs collapse onto each other,
//   uniformity — items spread out to fill the space evenly.
// Temperature τ controls how hard negatives are pushed.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 720, H = 430;

function ContrastiveLearningDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const rafRef = _useRef(0);
  const [nItems, setNItems] = _useState(8);
  const [tau, setTau] = _useState(0.2);
  const [lr, setLr] = _useState(0.3);
  const [speed, setSpeed] = _useState(6);
  const [running, setRunning] = _useState(true);
  const [push, setPush] = _useState(true);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const sim = _useRef(null);

  function rng(s0) { let s = s0 >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function reset() {
    const r = rng(seed * 99991 + nItems);
    const M = 2 * nItems;
    // An untrained encoder gives almost the same vector for everything, so all views start in one clump.
    const th = Array.from({ length: M }, () => 0.6 + 1.1 * r());
    sim.current = { th, M, step: 0, loss: 0, align: 0, unif: 0, hist: [] };
    measure(sim.current);
    setTick(t => t + 1);
  }
  _useEffect(() => { reset(); /* eslint-disable-next-line */ }, [nItems, seed]);

  function measure(st) {
    const { th, M } = st; let align = 0; for (let it = 0; it < M / 2; it++) align += Math.cos(th[2 * it] - th[2 * it + 1]);
    let pot = 0, cnt = 0; for (let a = 0; a < M; a += 2) for (let b = a + 2; b < M; b += 2) { pot += Math.exp(2 * (Math.cos(th[a] - th[b]) - 1)); cnt++; }
    // how often the closest other view is the partner
    let hit = 0; for (let i = 0; i < M; i++) { let k = -1, bv = -2; for (let j = 0; j < M; j++) if (j !== i) { const v = Math.cos(th[i] - th[j]); if (v > bv) { bv = v; k = j; } } if (k === (i ^ 1)) hit++; }
    st.align = align / (M / 2); st.unif = cnt ? -Math.log(pot / cnt) : 0; st.found = hit / M;
  }
  const pos = (i) => i ^ 1; // sibling view of the same item
  const cossim = (th, i, k) => Math.cos(th[i] - th[k]);

  function totalLoss(th) {
    const M = th.length; let L = 0;
    for (let i = 0; i < M; i++) {
      // log-sum-exp over all k != i
      let mx = -Infinity;
      for (let k = 0; k < M; k++) if (k !== i) { const v = cossim(th, i, k) / tau; if (v > mx) mx = v; }
      let s = 0; for (let k = 0; k < M; k++) if (k !== i) s += Math.exp(cossim(th, i, k) / tau - mx);
      const logden = push ? mx + Math.log(s) : 1 / tau;   // without negatives only the pull is left
      L += -(cossim(th, i, pos(i)) / tau - logden);
    }
    return L / M;
  }

  function stepOnce() {
    const st = sim.current; if (!st) return;
    const th = st.th, M = st.M, eps = 1e-3;
    const base = totalLoss(th);
    const grad = new Array(M).fill(0);
    for (let m = 0; m < M; m++) {
      const o = th[m];
      th[m] = o + eps; const lp = totalLoss(th);
      th[m] = o; grad[m] = (lp - base) / eps;
    }
    for (let m = 0; m < M; m++) th[m] -= lr * grad[m];
    measure(st); st.loss = base; st.hist.push(base); st.step++;
  }

  _useEffect(() => {
    const due = window.makePacer();
    const tick = (now) => {
      const k = running ? Math.min(6, due(now, speed * 5)) : 0; for (let i = 0; i < k; i++) stepOnce(); if (k) setTick(t => t + 1);
      draw();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    /* eslint-disable-next-line */
  }, [running, speed, tau, lr, push]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    const st = sim.current; if (!st) return;
    const cx = 210, cy = 222, R = 176;

    // circle
    ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("EVERY VIEW IS A POINT ON THE CIRCLE", 14, 20);

    const P = (th) => [cx + R * Math.cos(th), cy - R * Math.sin(th)];
    const hue = (it) => `hsl(${Math.round((it / (st.M / 2)) * 330)}, 70%, 62%)`;

    // positive-pair links
    for (let it = 0; it < st.M / 2; it++) {
      const a = P(st.th[2 * it]), b = P(st.th[2 * it + 1]);
      ctx.strokeStyle = "rgba(226,232,240,0.5)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    // view dots
    for (let i = 0; i < st.M; i++) {
      const it = i >> 1, p = P(st.th[i]);
      ctx.fillStyle = hue(it);
      ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(15,23,42,0.6)"; ctx.lineWidth = 1.2; ctx.stroke();
    }

    // similarity of every view with every other: partners sit next to the diagonal
    const X = 452, Y = 34, S = 214 / st.M; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#94a3b8"; ctx.fillText("SIMILARITY OF ALL PAIRS", X, 22);
    for (let i = 0; i < st.M; i++) for (let j = 0; j < st.M; j++) { const v = i === j ? 0 : (cossim(st.th, i, j) + 1) / 2; ctx.fillStyle = i === j ? "#0b1230" : `rgba(168,85,247,${0.05 + 0.95 * v * v * v})`; ctx.fillRect(X + j * S, Y + i * S, S - 0.6, S - 0.6); }
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 1.2; for (let it = 0; it < st.M / 2; it++) ctx.strokeRect(X + 2 * it * S - 0.5, Y + 2 * it * S - 0.5, 2 * S, 2 * S);
    ctx.fillStyle = "#64748b"; ctx.fillText("green boxes: the two views of one item", X, Y + 228);
    const h = st.hist, n = Math.max(100, h.length), top = Math.max(1, ...h.slice(0, 5)) * 1.1, a = window.drawAxes(ctx, [452, 300, 700, 392], { x: [0, n], y: [0, top], xTicks: [0, n], xLabel: "steps", yLabel: "LOSS" });
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8; ctx.beginPath(); h.forEach((v, i) => (i ? ctx.lineTo(a.sx(i), a.sy(Math.min(top, v))) : ctx.moveTo(a.sx(i), a.sy(Math.min(top, v))))); ctx.stroke();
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
      <Slider label="// TEMPERATURE τ" min={0.05} max={1} step={0.05} value={tau} onChange={setTau} tone="violet"
        help="Scales similarities before the softmax. Low τ punishes the hardest negatives hardest (sharper, more uniform spread but touchier); high τ treats all negatives more equally. A key SimCLR hyperparameter." />
      <Toggle label="// PUSH OTHERS AWAY" checked={push} onChange={setPush}
        help="The denominator of the loss. Switch it off and only the pull between partners remains." />
      <Slider label="// ITEMS" min={4} max={14} step={1} value={nItems} onChange={setNItems}
        help="Number of distinct items; each contributes two augmented views (a positive pair). More items = more negatives per anchor, which is exactly why large batches help contrastive learning." />
      <Slider label="// LEARNING RATE" min={0.05} max={0.8} step={0.05} value={lr} onChange={setLr}
        help="Step size for the gradient descent on embeddings. Purely controls convergence speed of the demo." />
      <Slider label="// SPEED" min={1} max={20} step={1} value={speed} onChange={setSpeed}
        help="Animation speed. Visual only." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RESUME"}</DemoButton>
        <DemoButton onClick={() => setSeed(s => s + 1)}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="NT-XENT LOSS" value={st ? st.loss.toFixed(3) : "—"} accent="#a855f7" />
        <StatReadout label="ALIGNMENT" value={st ? st.align.toFixed(3) : "—"} accent={st && st.align > 0.9 ? "#34d399" : "#fbbf24"} />
      </div>
      <StatReadout label="PARTNER IS NEAREST" value={st ? (st.found * 100).toFixed(0) + "%" : "-"} accent="#34d399" />
      <StatReadout label="UNIFORMITY" value={st ? st.unif.toFixed(3) : "—"} accent="#60a5fa" />
      <Legend items={[
        { color: "#a855f7", label: "each color = one item (2 views)" },
        { color: "#e2e8f0", label: "positive-pair link" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Each color is one item with two augmented views, and a faint line links the
        positive pair. The NT-Xent loss does two things at once for every view.
      </DemoP>
      <DemoUL>
        <DemoLI>Pull its partner close, the numerator.</DemoLI>
        <DemoLI>Push all the other views away, the denominator.</DemoLI>
        <DemoLI>
          Run it and watch both emerge. Partners slide together until each link
          shrinks to a dot (ALIGNMENT → 1), while different items fan out to share
          the circle as evenly as possible (UNIFORMITY climbs). No labels were used;
          the only supervision is "these two are the same thing".
        </DemoLI>
      </DemoUL>
      <DemoP>
        Drop <b>ITEMS</b> to the minimum and the spread is easy. Crank it up and
        every anchor faces many more negatives, which is why real contrastive methods
        crave large batches, or memory banks and queues. Lower the temperature τ and
        the loss focuses on the nearest negatives, producing a more uniform
        layout but a touchier optimization; raise it and the pressure softens. These
        are the same knobs that matter in SimCLR and MoCo.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Contrastive learning (SimCLR, MoCo, CLIP) is how much of modern
        self-supervised and multimodal representation learning works: learn an
        embedding where augmentations of the same thing agree and everything else is
        separated, then fine-tune a tiny head for downstream tasks. The
        alignment-plus-uniformity view (Wang and Isola, 2020) shown here explains{" "}
        <i>why</i> the InfoNCE loss produces useful{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/embeddings/`} style={{ color: "#a855f7" }}>embeddings</a>.
        CLIP applies the exact same loss across image-text pairs, powering{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/vector-search/`} style={{ color: "#a855f7" }}>vector search</a>{" "}
        and retrieval.
      </DemoP>
      <DemoP>Three caveats:</DemoP>
      <DemoUL>
        <DemoLI>
          The quality of the learned space lives or dies by the augmentations, the
          definition of "positive". Bad augmentations teach shortcuts.
        </DemoLI>
        <DemoLI>
          Without enough negatives the embedding can collapse, with everything
          mapping to one point. That motivated non-contrastive methods like BYOL and
          SimSiam, and decorrelation methods like Barlow Twins and VICReg.
        </DemoLI>
        <DemoLI>
          The circle here is a 1-D toy. Real embeddings live on high-dimensional
          spheres where uniformity is far easier to satisfy.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Contrastive Learning"
      subtitle="Learn useful features without a single label: pull two views of the same thing together and push everything else away."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each color is one item, seen in two versions. All points start in one clump, as with an untrained network. In the grid on the right, the green boxes hold the pairs that should be similar.",
  tries: [
    { ask: "Let it train. Where do the points go?",
      set: {  }, do: ["RESUME"], after: 6500, check: ["ALIGNMENT > 0.98", "UNIFORMITY > 1.4"],
      see: "Partners meet, and the items spread evenly around the circle. No label was used.",
      why: "The loss rewards a view for being close to its partner and far from all others. An even spread is the best way to do both." },
    { ask: "Switch off the push. Is pulling partners together enough?",
      set: { "// PUSH OTHERS AWAY": false }, do: ["RESUME"], after: 5500, check: ["ALIGNMENT > 0.98", "UNIFORMITY < 1"],
      see: "Partners still meet, but everything stays in the clump where it started.",
      why: "Nothing asks different items to differ. A real network goes further and maps every input to the same point, which is called collapse." },
    { ask: "Lower the temperature to 0.05. The loss drops to almost nothing. Is the result better?",
      set: { "// TEMPERATURE τ": 0.05 }, do: ["RESUME"], after: 6500, check: ["NT-XENT LOSS < 0.1", "UNIFORMITY > 1.4"],
      see: "No. The points end up in the same even spread as before.",
      why: "The temperature rescales the loss itself, and so does the batch size. Loss values from runs with different settings cannot be compared. Test the features on a real task." },
  ],
  math: [String.raw`\mathcal L_i=-\log\frac{e^{\text{sim}(z_i,z_i^+)/\tau}}{\sum_{k\ne i}e^{\text{sim}(z_i,z_k)/\tau}}`, "A classification problem: among all other views in the batch, pick the partner. τ sets how much the closest wrong ones count."],
  trap: "Choosing the image changes carelessly. The network learns to ignore whatever they change. If color is always altered, the features cannot tell a red car from a blue one.",
  say: "Contrastive learning trains an encoder without labels: two augmented views of an item are pulled together and other items pushed apart. It needs many negatives, so SimCLR uses large batches and MoCo a queue. CLIP does the same with images and their captions. I evaluate with a linear probe.",
};

window.mountDemo(<ContrastiveLearningDemo />);
