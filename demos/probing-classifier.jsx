// demos/probing-classifier.jsx — linear probes by layer. Train a small MLP on a
// non-linearly-separable task, then fit a linear (softmax) probe to each layer's
// activations. The raw input isn't linearly separable; the last hidden layer becomes so.
// The first hidden layer often is NOT better than the input on the spiral (about 57%
// against 63% over seeds), so nothing here may claim accuracy rises at every layer.
// Everything is real — full MLP forward/backprop, real probe training by GD.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, HID = 12, DEEP = 3, N = 300, sigmoid = (v) => 1 / (1 + Math.exp(-v)), VIOLET = "#c084fc", AMBER = "#fbbf24";
const ASK = { task: { label: "Inside or outside?", key: "y", names: ["outside", "inside"], color: VIOLET }, side: { label: "Left or right?", key: "side", names: ["left", "right"], color: AMBER } }, LAYERS = ["input", "layer 1", "layer 2", "layer 3"];
const point = (r) => { const y = r() < 0.5 ? 1 : 0, a = 2 * Math.PI * r(), q = y ? 0.55 * Math.sqrt(r()) : 0.8 + 0.5 * r(); return { x: [q * Math.cos(a), q * Math.sin(a)], y, side: Math.cos(a) > 0 ? 1 : 0 }; };
function newRun(seed) { const r = window.repeatableRandom(seed); return { r, D: Array.from({ length: N }, () => point(r)), T: Array.from({ length: 400 }, () => point(r)), net: window.tinyNet([2, HID, HID, HID, 1], r), n: 0 }; }
function train(m, passes) { for (let e = 0; e < passes; e++) { for (let b = 0; b < N; b += 20) { for (let i = 0; i < 20; i++) { const d = m.D[(m.r() * N) | 0]; m.net.back([sigmoid(m.net.run(d.x)[0]) - d.y]); } m.net.step(0.005, 20); } m.n++; } }
function stateAt(m, x, k) { let h = x; for (let i = 0; i < k; i++) { const l = m.net.layers[i], o = new Array(l.n); for (let a = 0; a < l.n; a++) { let s = l.b[a]; for (let b = 0; b < l.m; b++) s += l.w[a * l.m + b] * h[b]; o[a] = Math.tanh(s); } h = o; } return h; }
// The probe: a straight cut through the state of one layer. The network itself is not changed.
function probe(m, k, key) { const X = m.D.map((d) => stateAt(m, d.x, k)), n = X[0].length, w = new Array(n + 1).fill(0), z = (h) => h.reduce((s, v, j) => s + v * w[j], w[n]); for (let e = 0; e < 200; e++) { const g = new Array(n + 1).fill(0); X.forEach((h, i) => { const p = sigmoid(z(h)) - m.D[i][key]; h.forEach((v, j) => { g[j] += p * v; }); g[n] += p; }); g.forEach((v, j) => { w[j] -= 3 * v / N; }); } return { w, z, acc: m.T.filter((d) => (z(stateAt(m, d.x, k)) > 0) === !!d[key]).length / m.T.length }; }

function ProbingClassifierDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [ask, setAsk] = _useState("task");
  const [seed, setSeed] = _useState(1);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  if (!run.current || run.current.key !== seed) { run.current = newRun(seed); run.current.key = seed; }
  const m = run.current, P = Object.fromEntries(Object.entries(ASK).map(([id, q]) => [id, LAYERS.map((_, k) => probe(m, k, q.key))])), host = m.T.filter((d) => (m.net.run(d.x)[0] > 0) === !!d.y).length / m.T.length;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%", q = ASK[ask];
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("THE SAME 300 POINTS IN EVERY LAYER, SEEN FROM THE BEST SIDE. THE LINE IS THE CUT OF THE PROBE", 0, 11); const S = 168, gap = (W - 4 * S) / 3; LAYERS.forEach((name, k) => {
      const X = m.D.map((d) => stateAt(m, d.x, k)), { w } = P[ask][k], n = X[0].length, l = Math.hypot(...w.slice(0, n)) || 1, u = w.slice(0, n).map((v) => v / l), mean = u.map((_, j) => X.reduce((s, h) => s + h[j], 0) / N), across = X.map((h) => h.reduce((s, v, j) => s + v * u[j], 0) + w[n] / l), rest = X.map((h) => { const c = h.map((v, j) => v - mean[j]), t = c.reduce((s, v, j) => s + v * u[j], 0); return c.map((v, j) => v - t * u[j]); });
      let v = u.map((_, j) => (j % 2 ? 1 : -0.7)); for (let it = 0; it < 25; it++) { const o = new Array(n).fill(0); for (const c of rest) { const t = c.reduce((s, a, j) => s + a * v[j], 0); c.forEach((a, j) => { o[j] += t * a; }); } const ln = Math.hypot(...o) || 1; v = o.map((a) => a / ln); } const up = rest.map((c) => c.reduce((s, a, j) => s + a * v[j], 0)), R = Math.max(0.4, ...across.map(Math.abs), ...up.map(Math.abs)) * 1.05, x0 = k * (S + gap), cx = x0 + S / 2, cy = 22 + S / 2;
      ctx.fillStyle = "rgba(148,163,184,0.05)"; ctx.fillRect(x0, 22, S, S); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cx, 22); ctx.lineTo(cx, 22 + S); ctx.stroke(); m.D.forEach((d, i) => { ctx.fillStyle = d[q.key] ? q.color : "#60a5fa"; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(cx + across[i] / R * S / 2, cy - up[i] / R * S / 2, 2.2, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; write(name, x0 + 5, 34, "#e2e8f0", "600 10px JetBrains Mono, monospace"); write(pct(P[ask][k].acc), x0 + S - 5, 22 + S - 6, P[ask][k].acc > 0.9 ? "#34d399" : "#fbbf24", "600 13px JetBrains Mono, monospace", "right"); });
    write("HOW WELL A STRAIGHT CUT ANSWERS EACH QUESTION", 0, 222); const a = window.drawAxes(ctx, [40, 236, W - 8, H - 26], { x: [-0.2, 3.2], y: [0.35, 1], xTicks: [0, 1, 2, 3], xFmt: (v) => LAYERS[v], yTicks: [0.5, 0.75, 1], yFmt: pct }); ctx.strokeStyle = "rgba(148,163,184,0.6)"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(40, a.sy(0.5)); ctx.lineTo(W - 8, a.sy(0.5)); ctx.stroke(); ctx.setLineDash([]); write("guessing", W - 12, a.sy(0.5) + 12, undefined, undefined, "right"); for (const [id, o] of Object.entries(ASK)) { ctx.strokeStyle = o.color; ctx.globalAlpha = id === ask ? 1 : 0.55; ctx.lineWidth = id === ask ? 3 : 2; ctx.beginPath(); P[id].forEach((p, k) => ctx.lineTo(a.sx(k), a.sy(p.acc))); ctx.stroke(); P[id].forEach((p, k) => { ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(a.sx(k), a.sy(p.acc), 4.5, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; }
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer(), loop = (t) => { const k = Math.min(2, due(t, 12)); if (k) { train(run.current, k); setTick((v) => v + 1); } if (run.current.n >= 600) setRunning(false); else raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, seed]);

  const pc = (v) => Math.round(v * 100) + "%", stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); train(m, 100); setTick((v) => v + 1); }}>100 PASSES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// QUESTION OF THE PROBE" value={ask} onChange={setAsk} options={Object.entries(ASK).map(([value, o]) => ({ value, label: o.label }))} help="The network is trained only on inside or outside. The second question it never had to answer." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="INSIDE, FROM THE INPUT" value={pc(P.task[0].acc)} accent={VIOLET} />
        <StatReadout label="INSIDE, FROM LAYER 3" value={pc(P.task[3].acc)} accent={VIOLET} />
        <StatReadout label="LEFT, FROM THE INPUT" value={pc(P.side[0].acc)} accent={AMBER} />
        <StatReadout label="LEFT, FROM LAYER 3" value={pc(P.side[3].acc)} accent={AMBER} />
        <StatReadout label="THE NETWORK ITSELF" value={pc(host)} accent="#34d399" />
        <StatReadout label="PASSES" value={m.n} />
      </div>
      <Legend items={[{ color: ASK[ask].color, label: ASK[ask].names[1] }, { color: "#60a5fa", label: ASK[ask].names[0] }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        What does a network know in its third layer? To find out, freeze it and train a very
        simple model on the numbers of this layer. If a <b>straight cut</b> answers the question,
        the information is there, ready to use.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Points inside a ring cannot be separated from those outside by a straight cut. The
          network <b>bends the space</b> until they can.
        </DemoLI>
        <DemoLI>
          Whatever the task does not need may <b>fade away</b>. Left or right is clear in the
          input and hard to read in the last layer.
        </DemoLI>
        <DemoLI>
          The probe must stay simple. A strong one would solve the task <b>itself</b> and tell
          you nothing about the network.
        </DemoLI>
      </DemoUL>
      <DemoP>
        One warning: a probe shows that information is <b>present</b>, not that the network uses
        it. Even an untrained network keeps what is in the input. To test the use, change the
        numbers and see whether the answer changes.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Probing is how researchers audit what big models know. Linear probes on
        transformer layers reveal where part-of-speech, syntax, sentiment,
        truthfulness or world-models become readable, and the same trick underlies{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/sparse-autoencoder/`}>feature extraction</a>{" "}
        and activation steering. The key methodological point is on screen: you keep
        the probe <b>linear</b> on purpose, because a powerful probe could learn the
        task itself and tell you nothing about the representation.
      </DemoP>
      <DemoP>The honest caveats matter:</DemoP>
      <DemoUL>
        <DemoLI>
          A probe shows information is <i>decodable</i>, not that the model{" "}
          <i>uses</i> it. For causal claims you need interventions, activation
          patching or ablations.
        </DemoLI>
        <DemoLI>
          Probe accuracy depends on probe capacity and data, so "layer N encodes X"
          is always relative to the probe.
        </DemoLI>
        <DemoLI>
          Still, this is the cheapest first question in interpretability, and it
          cleanly demonstrates why{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/neural-playground/`}>depth</a>{" "}
          helps: separability you could not get at the input appears by the last layer.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Linear Probing by Layer"
      subtitle="Ask every layer what it knows"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/neural-nets/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Four pictures of the same points: as input, and as the three layers see them.","The white line is the best straight cut. The number tells how often it is right.","The chart compares two questions across the layers."],
  tries: [
    { ask: "Can a straight cut find the inside?",
      set: { "// QUESTION OF THE PROBE": "Inside or outside?" }, do: ["RESET"], after: 500, check: ["INSIDE, FROM THE INPUT < 75", "INSIDE, FROM LAYER 3 < 75"],
      see: "In no layer of the untrained network is the cut right much more often than in two of three cases.",
      why: "The inside lies in the middle of a ring. The best line cuts off a part of the ring and gets the rest wrong." },
    { ask: "What does training change?",
      set: { "// QUESTION OF THE PROBE": "Inside or outside?" }, do: ["RESET", "100 PASSES"], after: 800, check: ["INSIDE, FROM THE INPUT < 75", "INSIDE, FROM LAYER 3 > 95"],
      see: "The input stays the same, but in the layers the two colors move apart.",
      why: "The layers bend the space until one straight cut is enough. The last step of the network can only do a straight cut." },
    { ask: "What does the network forget?",
      set: { "// QUESTION OF THE PROBE": "Left or right?" }, do: ["RESET", "100 PASSES", "100 PASSES"], after: 900, check: ["LEFT, FROM THE INPUT > 95", "LEFT, FROM LAYER 3 < 90"],
      see: "Left and right are clear in the first layers and mixed in the last one.",
      why: "The task does not need this. Nobody told the network to delete it, but nothing keeps it either." },
  ],
  math: [String.raw`\hat{y} = \sigma\big(w^{\top} h_k(x) + b\big), \qquad \min_{w,\,b} \; \sum_i \ell(\hat{y}_i, y_i), \quad h_k \text{ frozen}`, "h is the state of layer k. Only w and b of the probe are trained. The network itself is not touched."],
  trap: "Concluding that the network uses what a probe finds. An untrained network also answers left or right well, only because the input still shines through.",
  say: "Always compare with controls: an untrained network, or a probe on random labels. For causal claims, use interventions such as activation patching.",
};

window.mountDemo(<ProbingClassifierDemo />);
