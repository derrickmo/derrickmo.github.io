// demos/pruning.jsx — magnitude weight pruning and the accuracy-vs-sparsity curve.
//
// Train a tiny 2->8->1 MLP on a 2D two-class problem (real gradient descent),
// then prune: zero the smallest-magnitude weights. Accuracy holds nearly flat as
// you remove a surprising fraction of weights, then falls off a cliff once the
// few that carry the function are gone — the empirical backbone of network
// pruning and the lottery-ticket hypothesis. The sweep curve and a live weight
// grid (kept vs pruned) make the tradeoff concrete.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, HID = 28, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", VIOLET = "#c084fc", STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 75, 80, 85, 90, 95, 98];
const face = (x, y) => { const e = Math.min(Math.hypot(x + 0.36, y - 0.36), Math.hypot(x - 0.36, y - 0.36)), m = Math.hypot(x, y - 0.02); return e < 0.19 || (m > 0.42 && m < 0.72 && y < -0.08) ? 1 : 0; }, sigmoid = (v) => 1 / (1 + Math.exp(-v));
function learn(net, r, steps, lr) { for (let s = 0; s < steps; s++) { for (let b = 0; b < 32; b++) { const x = [2 * r() - 1, 2 * r() - 1]; net.back([sigmoid(net.run([x[0] * 3, x[1] * 3])[0]) - face(...x)]); } net.step(lr, 32); } }
// A network that learned to draw a face. All weights are kept, so that any share of them can be removed again and again.
function start(seed) { const r = window.repeatableRandom(seed), net = window.tinyNet([2, HID, HID, 1], r, { leaky: true }); learn(net, r, 1500, 0.006); learn(net, r, 500, 0.0015); const keep = net.layers.map((l) => ({ w: Array.from(l.w), b: Array.from(l.b) })), all = keep.flatMap((l, k) => l.w.map((v, i) => ({ k, i, size: Math.abs(v), luck: r() }))); return { net, keep, all }; }
const EMPTY = (() => { let n = 0; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) n += face(i / 30 - 0.98, j / 30 - 0.98); return 1 - n / 3600; })();
const SPOTS = Array.from({ length: 900 }, (_, k) => [-1 + ((k % 30) + 0.5) / 15, -1 + (((k / 30) | 0) + 0.5) / 15]), right = (net) => SPOTS.filter(([x, y]) => (net.run([x * 3, y * 3])[0] > 0) === !!face(x, y)).length / SPOTS.length;
function cut(m, share, by) { m.net.layers.forEach((l, k) => { m.keep[k].w.forEach((v, i) => { l.w[i] = v; }); m.keep[k].b.forEach((v, i) => { l.b[i] = v; }); }); const gone = [...m.all].sort((a, b) => a[by] - b[by]).slice(0, Math.round(share * m.all.length)); for (const { k, i } of gone) m.net.layers[k].w[i] = 0; return gone; }
function relearn(m, gone, seed) { const r = window.repeatableRandom(seed + 77); m.net.clear(); for (let e = 0; e < 90; e++) { learn(m.net, r, 8, e < 70 ? 0.005 : 0.0015); for (const { k, i } of gone) m.net.layers[k].w[i] = 0; } }

function PruningDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [share, setShare] = _useState(50);
  const [by, setBy] = _useState("size");
  const [seed, setSeed] = _useState(3);
  const [again, setAgain] = _useState(false);
  const [dots, setDots] = _useState({});
  if (!run.current || run.current.seed !== seed) { run.current = start(seed); run.current.seed = seed; } const m = run.current;
  const curve = _useMemo(() => Object.fromEntries(["size", "luck"].map((k) => [k, STEPS.map((s) => { cut(m, s / 100, k); return right(m.net); })])), [m]);
  const state = _useMemo(() => { const gone = cut(m, share / 100, by); if (again) relearn(m, gone, seed); return { layers: m.net.layers.map((l) => ({ n: l.n, m: l.m, w: Array.from(l.w), b: Array.from(l.b) })), acc: right(m.net) }; }, [m, share, by, again, curve]), left = state.layers.reduce((s, l) => s + l.w.filter((v) => v).length, 0), total = m.all.length;
  _useEffect(() => { if (again) setDots((d) => ({ ...d, [by + share]: { x: share, y: state.acc, by } })); }, [again, state]);
  const reset = () => { setAgain(false); }, draw = (x, y) => { let h = [x * 3, y * 3]; state.layers.forEach((l, k) => { const o = new Array(l.n); for (let i = 0; i < l.n; i++) { let s = l.b[i]; for (let j = 0; j < l.m; j++) s += l.w[i * l.m + j] * h[j]; o[i] = k < 2 ? (s > 0 ? s : 0.1 * s) : s; } h = o; }); return h[0]; };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 226; write("THE FACE THE NETWORK DRAWS", 0, 11); window.paintRGB(ctx, 0, 20, S, S, (px, py) => { const p = sigmoid(draw(px / S * 2 - 1, 1 - py / S * 2)); return [11 + 240 * p, 16 + 175 * p, 32 + 4 * p]; }, 4); write(pct(state.acc) + " of the picture right", 0, 266, state.acc > curve.size[0] - 0.03 ? GREEN : RED, "600 12px JetBrains Mono, monospace");
    write("RIGHT, FOR EVERY SHARE OF REMOVED WEIGHTS", 262, 11); const a = window.drawAxes(ctx, [298, 26, W - 8, 240], { x: [0, 100], y: [0.2, 1], xTicks: [0, 25, 50, 75, 100], xFmt: (v) => v + "%", yTicks: [0.2, 0.4, 0.6, 0.8, 1], yFmt: pct, xLabel: "weights removed" }); ctx.strokeStyle = "rgba(148,163,184,0.7)"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(298, a.sy(EMPTY)); ctx.lineTo(W - 8, a.sy(EMPTY)); ctx.stroke(); ctx.setLineDash([]); write("dashed: an empty picture gets " + pct(EMPTY), 304, 232); for (const [k, c] of [["size", AMBER], ["luck", RED]]) { ctx.strokeStyle = c; ctx.globalAlpha = k === by ? 1 : 0.5; ctx.lineWidth = k === by ? 2.6 : 1.7; ctx.beginPath(); curve[k].forEach((v, i) => ctx.lineTo(a.sx(STEPS[i]), a.sy(Math.max(0.2, v)))); ctx.stroke(); } ctx.globalAlpha = 1; Object.values(dots).forEach((d) => { ctx.fillStyle = GREEN; ctx.globalAlpha = d.by === by ? 1 : 0.35; ctx.beginPath(); ctx.arc(a.sx(d.x), a.sy(d.y), 5, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.sx(share), a.sy(Math.max(0.2, state.acc)), 7, 0, 7); ctx.stroke();
    const l = state.layers[1], c = 5.2, x0 = 262; write("THE SECOND LAYER: 784 WEIGHTS. DARK ONES ARE GONE", x0, 280); const top = Math.max(...m.keep[1].w.map(Math.abs)); for (let i = 0; i < l.n; i++) for (let j = 0; j < l.m; j++) { const v = l.w[i * l.m + j], q = Math.min(1, 0.15 + 1.6 * Math.abs(v) / top); ctx.fillStyle = v === 0 ? "rgba(148,163,184,0.07)" : v > 0 ? `rgba(96,165,250,${q})` : `rgba(251,146,60,${q})`; ctx.fillRect(x0 + j * c, 288 + i * c, c - 0.7, c - 0.7); }
    const bars = [["weights left", left, total, "#60a5fa"], ["removed", total - left, total, "#64748b"]]; bars.forEach(([t, v, mx, col], k) => { const y = 296 + k * 44; write(t, 440, y); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(440, y + 6, 200, 16); ctx.fillStyle = col; ctx.fillRect(440, y + 6, 200 * v / mx, 16); write(v, 650, y + 18, "#e2e8f0", "600 12px JetBrains Mono, monospace"); }); write(again ? "The rest was trained again." : "The other weights are unchanged.", 440, 400, again ? GREEN : "#cbd5e1", "600 11px JetBrains Mono, monospace");
    write("before: " + pct(curve.size[0]), 0, 286);
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// WEIGHTS REMOVED" min={0} max={98} step={2} value={share} onChange={(v) => { reset(); setShare(v); }} suffix="%" />
      <SegmentedControl label="// WHICH ONES GO" value={by} onChange={(v) => { reset(); setBy(v); }} options={[{ value: "size", label: "The smallest" }, { value: "luck", label: "Random ones" }]} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => setAgain(true)} disabled={again} primary>TRAIN THE REST AGAIN</DemoButton>
        <DemoButton onClick={reset} disabled={!again}>UNDO</DemoButton>
        <DemoButton onClick={() => { reset(); setDots({}); setSeed((v) => v + 1); }} tone="violet">NEW NETWORK</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT NOW" value={Math.round(state.acc * 100) + "%"} accent={state.acc > curve.size[0] - 0.03 ? GREEN : RED} />
        <StatReadout label="RIGHT BEFORE" value={Math.round(curve.size[0] * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="WEIGHTS LEFT" value={left + " of " + total} accent="#60a5fa" />
        <StatReadout label="TRAINED AGAIN" value={again ? "yes" : "no"} accent={again ? GREEN : "#94a3b8"} />
      </div>
      <Legend items={[{ color: AMBER, label: "smallest removed" }, { color: RED, label: "random removed" }, { color: GREEN, label: "after training again" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Networks are trained with far more weights than they finally need. <b>Pruning</b>{" "}
        removes some of them. This network has learned to draw a face, so you can see at once
        what gets lost.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>smallest</b> weights change the result least. Many of them can go before the
          face suffers. Random ones hurt much earlier.
        </DemoLI>
        <DemoLI>
          At some point the quality <b>falls</b> quickly. Then important weights are hit too.
        </DemoLI>
        <DemoLI>
          If the remaining weights are <b>trained again</b>, they take over the work of the
          missing ones, and much more can be removed.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Single missing weights save memory, but no time on ordinary hardware, which computes
        with full blocks. To get faster, remove whole neurons, attention heads or layers. This
        usually costs more quality.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Pruning is a core model-compression technique alongside{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/quantization/`} style={{ color: "#a855f7" }}>quantization</a>.
        One removes weights, the other shrinks the bits per weight, and they stack.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Magnitude pruning, shown here, is the simplest criterion.
        </DemoLI>
        <DemoLI>
          Structured pruning removes whole neurons, channels or heads, so you get
          real speedups rather than just sparse matrices.
        </DemoLI>
        <DemoLI>
          The lottery-ticket hypothesis showed these surviving sub-networks can even
          be retrained from scratch to full accuracy.
        </DemoLI>
      </DemoUL>
      <DemoP>
        In practice pruning is iterative, prune a bit then fine-tune to recover and
        repeat, which pushes the cliff much further right than one-shot pruning
        does. The payoff is smaller, faster, cheaper-to-serve models. The catch is
        that unstructured sparsity needs hardware and kernels that exploit it to
        actually run faster, which is why structured pruning and 2:4 sparsity,
        supported on modern GPUs, matter for real deployments.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Pruning & Sparsity"
      subtitle="Remove weights from a trained network and see what it forgets."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The network has learned to draw a face. The chart shows how much stays right when a share of the weights is set to 0. The white ring is your setting. Below: the weights of one layer. Dark cells are gone.",
  tries: [
    { ask: "Does it matter which weights go?",
      set: { "// WEIGHTS REMOVED": 40, "// WHICH ONES GO": "Random ones" }, do: [], after: 900, check: ["RIGHT NOW < 83"],
      see: "Below 80%, which is worse than an empty picture (83%). Without the 40% smallest, it is still above 95%.",
      why: "A weight near 0 adds almost nothing to any sum. A random one may be one of the few that matter." },
    { ask: "Where does it break?",
      set: { "// WEIGHTS REMOVED": 80 }, do: [], after: 900, check: ["RIGHT NOW < 90", "TRAINED AGAIN = no"],
      see: "The eyes are gone and only a part of the mouth is left.",
      why: "Now weights are removed that the network really used. The others were never prepared to do without them." },
    { ask: "Can it recover?",
      set: { "// WEIGHTS REMOVED": 80 }, do: ["TRAIN THE REST AGAIN"], after: 1500, check: ["RIGHT NOW > 95", "TRAINED AGAIN = yes"],
      see: "The face is back, with one fifth of the weights.",
      why: "The remaining weights take over the work of the missing ones. At 90% this no longer works here: too few connections are left." },
  ],
  math: [String.raw`w_i \leftarrow w_i \cdot m_i, \qquad m_i = \begin{cases} 0 & |w_i| < \tau \\ 1 & \text{otherwise} \end{cases}`, "The mask m sets all weights below the limit τ to 0. The limit is chosen so that the wanted share of weights is removed. While training again, the mask stays fixed."],
  trap: "Expecting that 80% fewer weights means five times the speed. An ordinary graphics card multiplies the zeros too. Only removing whole rows, heads or layers makes it faster.",
  say: "Magnitude pruning removes the smallest weights and then fine-tunes the rest, often in several rounds. Unstructured pruning saves storage. For real speed I need structured pruning, which removes complete channels or heads, or hardware that supports sparse weights.",
};

window.mountDemo(<PruningDemo />);
