// demos/gnn.jsx — graph neural network message passing. We render a small
// random graph (~24 nodes), give each node a scalar feature, and run real
// mean-aggregation GCN-style updates: h_v ← σ(W · mean(h_u for u in N(v) ∪ {v})).
// Watch features smooth across the graph as the layer count increases — and
// over-smooth into one cluster value when you keep going.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 440, GX = 400, MAXL = 12, K = 3, PER = 8, COLS = ["#60a5fa", "#fbbf24", "#34d399"];

// Three groups of nodes, dense inside and joined by a few bridges. Each node starts with one noisy number.
function makeGraph(seed, bridges, noise) {
  let s = seed * 9301 + 49297; const rng = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; for (let i = 0; i < 5; i++) rng();
  const N = K * PER, nodes = [];
  for (let c = 0; c < K; c++) { const a = (c / K) * Math.PI * 2 - Math.PI / 2, cx = GX / 2 + 118 * Math.cos(a), cy = 236 + 122 * Math.sin(a); for (let i = 0; i < PER; i++) { const b = (i / PER) * Math.PI * 2 + c, r = 34 + rng() * 26; nodes.push({ c, x: cx + r * Math.cos(b), y: cy + r * Math.sin(b) }); } }
  const set = new Set(), add = (a, b) => { if (a !== b) set.add(Math.min(a, b) + "-" + Math.max(a, b)); };
  for (let v = 0; v < N; v++) { const c = Math.floor(v / PER); add(v, c * PER + (v + 1) % PER); add(v, c * PER + Math.floor(rng() * PER)); }
  const gauss = Array.from({ length: N }, () => { let g = 0; for (let i = 0; i < 6; i++) g += rng(); return (g - 3) * Math.SQRT2; });
  for (let i = 0; i < bridges; i++) { const c = i % K; add(c * PER + Math.floor(rng() * PER), ((c + 1) % K) * PER + Math.floor(rng() * PER)); }
  const edges = [...set].map((e) => e.split("-").map(Number)), adj = nodes.map(() => []); for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  return { nodes, edges, adj, N, feat: nodes.map((n, i) => (n.c - 1) + gauss[i] * noise) };
}
// One message-passing layer: average yourself and your neighbors, multiply by W, squash.
const layer = (f, adj, w, skip, f0) => f.map((v, i) => { const m = Math.tanh(w * (v + adj[i].reduce((a, u) => a + f[u], 0)) / (1 + adj[i].length)); return skip ? 0.7 * m + 0.3 * f0[i] : m; });
const Phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) / 2.50662827 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
// Share of nodes that a classifier puts into the right group, if it can resolve differences of about 0.08.
function score(f) {
  const mu = [0, 1, 2].map((c) => f.slice(c * PER, c * PER + PER).reduce((a, b) => a + b, 0) / PER), ord = [0, 1, 2].sort((a, b) => mu[a] - mu[b]), cut = [(mu[ord[0]] + mu[ord[1]]) / 2, (mu[ord[1]] + mu[ord[2]]) / 2];
  let s = 0; f.forEach((v, i) => { const r = ord.indexOf(Math.floor(i / PER)), lo = r ? cut[r - 1] : -99, hi = r < 2 ? cut[r] : 99; s += Phi((hi - v) / 0.08) - Phi((lo - v) / 0.08); }); return s / f.length;
}
const sd = (f) => { const m = f.reduce((a, b) => a + b, 0) / f.length; return Math.sqrt(f.reduce((a, b) => a + (b - m) ** 2, 0) / f.length); };

function GNNDemo() {
  const canvasRef = _useRef(null);
  const [layers, setLayers] = _useState(0);
  const [noise, setNoise] = _useState(0.8);
  const [bridges, setBridges] = _useState(6);
  const [w, setW] = _useState(1);
  const [skip, setSkip] = _useState(false);
  const [seed, setSeed] = _useState(2);
  const [view, setView] = _useState("feat");
  const [pick, setPick] = _useState(3);
  const graph = _useMemo(() => makeGraph(seed, bridges, noise), [seed, bridges, noise]);
  const runs = _useMemo(() => { const r = [graph.feat]; for (let l = 0; l < MAXL; l++) r.push(layer(r[l], graph.adj, w, skip, graph.feat)); return r; }, [graph, w, skip]);
  const acc = runs.map(score), spread = runs.map(sd), f = runs[layers];
  // everything the picked node can have heard from after this many layers
  const reach = _useMemo(() => { let s = new Set([pick]); for (let l = 0; l < layers; l++) s = new Set([...s, ...[...s].flatMap((v) => graph.adj[v])]); return s; }, [graph, pick, layers]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const title = (s, x, y) => { ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText(s, x, y); };
    title("THE GRAPH. CLICK A NODE TO SEE WHO IT HAS HEARD FROM", 0, 11);
    for (const [a, b] of graph.edges) { const p = graph.nodes[a], q = graph.nodes[b], on = reach.has(a) && reach.has(b); ctx.strokeStyle = on ? "rgba(251,191,36,0.5)" : "rgba(148,163,184,0.25)"; ctx.lineWidth = on ? 1.5 : 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
    graph.nodes.forEach((n, i) => {
      const v = Math.max(-1, Math.min(1, f[i])), m = Math.abs(v); ctx.fillStyle = "#0a1022"; ctx.beginPath(); ctx.arc(n.x, n.y, 12, 0, 7); ctx.fill();
      ctx.fillStyle = view === "cluster" ? COLS[n.c] : v >= 0 ? `rgba(96,165,250,${0.08 + 0.92 * m})` : `rgba(232,121,249,${0.08 + 0.92 * m})`; ctx.beginPath(); ctx.arc(n.x, n.y, 11, 0, 7); ctx.fill();
      ctx.strokeStyle = i === pick ? "#fff" : reach.has(i) ? "#fbbf24" : "rgba(148,163,184,0.5)"; ctx.lineWidth = i === pick ? 3 : reach.has(i) ? 2 : 1; ctx.stroke();
    });
    const x0 = GX + 58, x1 = W - 10, chart = (y0, y1, d, col, name, y, fmt) => { title(name, x0 - 30, y0 - 12); const a = window.drawAxes(ctx, [x0, y0, x1, y1], { x: [0, MAXL], y, xTicks: [0, 3, 6, 9, 12], yFmt: fmt }); ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); d.forEach((v, i) => ctx.lineTo(a.sx(i), a.sy(v))); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(layers), a.sy(d[layers]), 4.5, 0, 7); ctx.fill(); };
    chart(32, 118, acc, "#34d399", "NODES PUT INTO THE RIGHT GROUP", [0.3, 1], (v) => Math.round(v * 100) + "%");
    chart(170, 256, spread, "#c084fc", "HOW DIFFERENT THE NODES STILL ARE", [0, Math.max(...spread) * 1.05], (v) => v.toFixed(1));
    // the numbers themselves, one row per group
    title("THE 24 NUMBERS, ONE ROW PER GROUP", x0 - 30, 302); const lim = Math.max(1.2, ...f.map(Math.abs)), a = window.drawAxes(ctx, [x0, 312, x1, H - 26], { x: [-lim, lim], xTicks: [-1, 0, 1], grid: false });
    f.forEach((v, i) => { const c = Math.floor(i / PER); ctx.fillStyle = COLS[c]; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(a.sx(v), 328 + c * 32, 4.5, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
  }, [graph, runs, layers, view, reach]);

  const click = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; let b = -1, bd = 22; graph.nodes.forEach((n, i) => { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; b = i; } }); if (b >= 0) setPick(b); };
  const stage = <canvas ref={canvasRef} onPointerDown={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const best = acc.indexOf(Math.max(...acc));
  const controls = (
    <ControlGroup>
      <Slider label="// LAYERS" min={0} max={MAXL} step={1} value={layers} onChange={setLayers}
        help="In every layer each node averages itself with its direct neighbors. After three layers, news has traveled three steps." />
      <Slider label="// NOISE IN THE START VALUES" min={0} max={1.5} step={0.1} value={noise} onChange={setNoise} tone="violet"
        help="How unreliable the number is that each node starts with." />
      <Slider label="// BRIDGES BETWEEN GROUPS" min={0} max={30} step={3} value={bridges} onChange={setBridges}
        help="Edges that join different groups. The more there are, the less a neighbor tells you." />
      <Slider label="// WEIGHT W" min={0.3} max={1.6} step={0.1} value={w} onChange={setW} tone="violet"
        help="Multiplies the average in every layer. In a real network this is learned." />
      <Toggle label="// SKIP CONNECTION" value={skip} onChange={setSkip}
        help="Mix 30% of the node's own start value into every layer, so it cannot be washed out." />
      <SegmentedControl label="// COLOR" value={view} onChange={setView} options={[{ value: "feat", label: "Value" }, { value: "cluster", label: "True group" }]} />
      <DemoButton onClick={() => setSeed((s) => s % 40 + 1)} primary>NEW GRAPH</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT GROUP" value={Math.round(acc[layers] * 100) + "%"} accent="#34d399" />
        <StatReadout label="BEST NUMBER OF LAYERS" value={best} accent="#fbbf24" />
        <StatReadout label="DIFFERENCES LEFT" value={Math.round(100 * spread[layers] / spread[0]) + "%"} accent="#c084fc" />
        <StatReadout label="MARKED NODE HEARD FROM" value={reach.size + " of " + graph.N} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "value above 0" }, { color: "#e879f9", label: "below 0" }, { color: "#fbbf24", label: "ring: heard from" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A <b>graph neural network</b> updates the feature of each node by averaging
        over its neighbors and itself, then applying a nonlinearity, exactly the rule{" "}
        <i>h_v ← tanh(W · mean(h_u for u in N(v) ∪ &#123;v&#125;))</i>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With <b>0 layers</b> each node knows only its own noisy value, and many end up
          in the wrong group.
        </DemoLI>
        <DemoLI>
          One or two layers <b>remove noise</b>, because most neighbors belong to the
          same group.
        </DemoLI>
        <DemoLI>
          With many layers the groups run into each other. Every node ends up with
          nearly the same value.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That is <b>over-smoothing</b>, and it is why most graph models stop at 2 to 4
        layers, use skip connections, or switch to graph transformers. The accuracy here
        assumes a classifier that can tell values about 0.08 apart.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        GNNs power a surprising fraction of high-stakes ML: <b>recommendations</b>
        (Pinterest's PinSAGE, the embedding behind your Pinterest feed),
        <b> fraud detection</b> (transaction graphs at every major fintech),
        <b> drug discovery</b> (DeepMind's GNoME found 2.2M new crystals), and
        <b> Google Maps ETAs</b> (a GNN over the road network). The structure is the signal: when relationships matter more than raw features, GNNs win.
      </DemoP>
      <DemoP>
        Three big variants are worth knowing: <b>GCN</b> (what we are running, a mean over neighbors), <b>GraphSAGE</b> (sample a fixed number of neighbors so it
        scales to billion-node graphs), and <b>GAT</b> (attention-weighted aggregation, and yes, the same softmax-over-keys that's everywhere else). Modern <b>graph
        transformers</b> drop the locality entirely and run full self-attention with
        positional encodings derived from graph structure, but they all start from the message-passing primitive you're watching here.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="GNN Message Passing"
      subtitle="Nodes learn from their neighbors. A little of that removes noise, too much makes everybody the same."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-applications/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "24 nodes in three groups, each starting with one unreliable number. In every layer each node averages itself with its neighbors. The charts show how well the groups can be told apart after each layer.",
  tries: [
    { ask: "Go from 0 to 2 layers. Does talking to neighbors help?",
      set: { "// LAYERS": 2, "// BRIDGES BETWEEN GROUPS": 6, "// SKIP CONNECTION": false }, do: [], after: 300, check: ["RIGHT GROUP > 88%"],
      see: "Yes. About 79% become more than 90%.",
      why: "Most neighbors belong to the same group. Averaging cancels their individual errors, just as repeated measurements do." },
    { ask: "If two layers are good, are twelve better?",
      set: { "// LAYERS": 12, "// BRIDGES BETWEEN GROUPS": 6, "// SKIP CONNECTION": false }, do: [], after: 300, check: ["RIGHT GROUP < 85%", "DIFFERENCES LEFT < 20%"],
      see: "No. Accuracy falls below the start, and only about a tenth of the differences is left.",
      why: "By now every node has heard from the whole graph, so all of them hold nearly the same average. This is called over-smoothing." },
    { ask: "Keep the twelve layers, but add skip connections.",
      set: { "// LAYERS": 12, "// BRIDGES BETWEEN GROUPS": 6, "// SKIP CONNECTION": true }, do: [], after: 300, check: ["RIGHT GROUP > 85%"],
      see: "It works again, and adding layers no longer hurts.",
      why: "Every node mixes its own start value into each layer. Now try 30 bridges: if neighbors are mostly strangers, even one layer does harm." },
  ],
  math: [String.raw`h_v^{(l+1)}=\sigma\Big(W\cdot\operatorname{mean}\{h_u^{(l)}: u\in N(v)\cup\{v\}\}\Big)`, "Collect the neighbors' values, average them, multiply by a learned W and apply a nonlinearity. The number of layers is the number of steps that news can travel."],
  trap: "Splitting nodes into training and test at random and forgetting the edges. Test nodes pass messages during training, so decide whether that is allowed in your problem.",
  say: "A graph network updates each node from its neighbors by message passing. It works when neighbors are similar. Two or three layers are usual, because deeper ones over-smooth. Skip connections and normalization help. For large graphs I sample neighbors as in GraphSAGE, and I always compare with a model that ignores the graph.",
};

window.mountDemo(<GNNDemo />);
