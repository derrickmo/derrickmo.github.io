// demos/louvain.jsx — community detection by greedy modularity maximization
// (Louvain), moving single nodes first and then whole communities.
//
// Modularity Q measures how much more densely connected a partition's communities
// are than you'd expect by chance:
//   Q = Σ_c [ (internal edges)_c / 2m  −  ( (degree sum)_c / 2m )² ].
// Every node starts in its own community; we repeatedly move each node into the
// neighboring community that most increases Q until nothing improves. On a graph
// with planted clusters the colors merge into the true communities. Real greedy
// modularity optimization (Q computed exactly each move).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, useIsMobile, SegmentedControl, Toggle, Legend, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", G = 4, SIZE = 9, N = G * SIZE, COL = ["#60a5fa", "#fbbf24", "#34d399", "#f472b6", "#c084fc", "#fb923c", "#22d3ee", "#a3e635", "#f87171", "#94a3b8", "#e2e8f0", "#7dd3fc"];
// Friends: four planted groups. Inside a group, links are common. Between groups, the slider decides.
function graph(seed, between) { const r = window.repeatableRandom(seed), E = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const u = r(), inside = ((i / SIZE) | 0) === ((j / SIZE) | 0); if (u < (inside ? 0.5 : between)) E.push([i, j]); } const near = Array.from({ length: N }, () => []); for (const [a, b] of E) { near[a].push(b); near[b].push(a); }
  const P = Array.from({ length: N }, () => [r() - 0.5, r() - 0.5]); for (let s = 0; s < 260; s++) { const F = P.map(() => [0, 0]); for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], q = Math.max(0.002, dx * dx + dy * dy), f = 0.012 / q; F[i][0] += f * dx; F[i][1] += f * dy; F[j][0] -= f * dx; F[j][1] -= f * dy; } for (const [a, b] of E) { const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1]; F[a][0] += 0.3 * dx; F[a][1] += 0.3 * dy; F[b][0] -= 0.3 * dx; F[b][1] -= 0.3 * dy; } P.forEach((p, i) => { p[0] += 0.12 * (F[i][0] - 0.25 * p[0]); p[1] += 0.12 * (F[i][1] - 0.25 * p[1]); }); }
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { E, near, deg: near.map((q) => q.length), m: E.length, P: P.map((p) => [18 + (p[0] - x0) / (x1 - x0) * 384, 34 + (p[1] - y0) / (y1 - y0) * 384]) }; }
const quality = (g, c, res) => { const k = {}; let inside = 0; g.deg.forEach((d, i) => { k[c[i]] = (k[c[i]] || 0) + d; }); for (const [a, b] of g.E) if (c[a] === c[b]) inside++; return inside / g.m - res * Object.values(k).reduce((s, v) => s + (v / 2 / g.m) ** 2, 0); };
// All moves of the method, one after the other: first single people, then (if allowed) whole groups.
function solve(g, res, blocks) { let c = g.deg.map((_, i) => i); const log = [{ c, q: quality(g, c, res), who: null }], move = (set, to, kind) => { c = c.map((v, i) => (set.includes(i) ? to : v)); log.push({ c, q: quality(g, c, res), who: set, kind }); }; for (let round = 0; round < 40; round++) { let any = false; for (let again = true, t = 0; again && t < 20; t++) { again = false; for (let i = 0; i < N; i++) { const base = quality(g, c, res); let best = 1e-9, to = -1; for (const v of new Set(g.near[i].map((j) => c[j]))) if (v !== c[i]) { const q = quality(g, c.map((x, j) => (j === i ? v : x)), res) - base; if (q > best) { best = q; to = v; } } if (to >= 0) { move([i], to, "one"); again = any = true; } } } if (!blocks) break; const base = quality(g, c, res), ids = [...new Set(c)]; let best = 1e-9, pair = null; for (const a of ids) for (const b of ids) if (a < b) { const q = quality(g, c.map((x) => (x === b ? a : x)), res) - base; if (q > best) { best = q; pair = [a, b]; } } if (!pair) break; const set = c.map((v, i) => (v === pair[1] ? i : -1)).filter((i) => i >= 0); move(set, pair[0], "group"); } return log; }
const TRUE = Array.from({ length: N }, (_, i) => (i / SIZE) | 0), agree = (c) => { let ok = 0, n = 0; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { n++; if ((c[i] === c[j]) === (TRUE[i] === TRUE[j])) ok++; } return ok / n; };

function LouvainDemo() {
  const canvasRef = _useRef(null);
  const [between, setBetween] = _useState(0.05);
  const [res, setRes] = _useState(1);
  const [blocks, setBlocks] = _useState(true);
  const [seed, setSeed] = _useState(7);
  const [step, setStep] = _useState(0);
  const [running, setRunning] = _useState(false);
  const g = _useMemo(() => graph(seed, between), [seed, between]), log = _useMemo(() => solve(g, res, blocks), [g, res, blocks]), at = Math.min(step, log.length - 1), now = log[at], ids = [...new Set(now.c)], goal = quality(g, TRUE, res), size = (v) => now.c.filter((x) => x === v).length, order = [...ids].sort((a, b) => size(b) - size(a)), color = (v) => (size(v) === 1 ? "#64748b" : COL[order.indexOf(v) % COL.length]);
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < log.length - 1) setStep(at + 1); else setRunning(false); }, 130); return () => clearTimeout(t); }, [running, at, log]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); };
    write("36 PEOPLE AND WHO KNOWS WHOM. COLOR: THE GROUP THEY ARE IN NOW", 0, 11); for (const [a, b] of g.E) { const same = now.c[a] === now.c[b]; ctx.strokeStyle = same ? color(now.c[a]) : "rgba(148,163,184,0.25)"; ctx.globalAlpha = same ? 0.6 : 1; ctx.lineWidth = same ? 1.8 : 0.9; ctx.beginPath(); ctx.moveTo(...g.P[a]); ctx.lineTo(...g.P[b]); ctx.stroke(); } ctx.globalAlpha = 1; g.P.forEach(([x, y], i) => { ctx.fillStyle = color(now.c[i]); ctx.beginPath(); ctx.arc(x, y, 8.5, 0, 7); ctx.fill(); if (now.who && now.who.includes(i)) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke(); } write("ABCD"[TRUE[i]], x, y + 3, "#0b1020", "700 9px JetBrains Mono, monospace", "center"); });
    const x0 = 444; write("QUALITY Q AFTER EVERY MOVE", x0, 11); const lo = Math.min(-0.05, log[0].q), hi = Math.max(goal, ...log.map((l) => l.q)) * 1.12, a = window.drawAxes(ctx, [x0 + 30, 24, W - 6, 190], { x: [0, log.length - 1 || 1], y: [lo, hi], xTicks: window.niceTicks(0, log.length - 1, 4), yTicks: window.niceTicks(lo, hi, 4), xLabel: "moves" }); ctx.strokeStyle = "rgba(148,163,184,0.8)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(a.sx(0), a.sy(goal)); ctx.lineTo(W - 6, a.sy(goal)); ctx.stroke(); ctx.setLineDash([]); write("dashed: the groups A to D", W - 8, a.sy(lo) - 6, undefined, undefined, "right"); log.forEach((l, i) => { if (!i) return; ctx.strokeStyle = l.kind === "group" ? AMBER : BLUE; ctx.lineWidth = 2.6; ctx.globalAlpha = i <= at ? 1 : 0.25; ctx.beginPath(); ctx.moveTo(a.sx(i - 1), a.sy(log[i - 1].q)); ctx.lineTo(a.sx(i), a.sy(l.q)); ctx.stroke(); }); ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(at), a.sy(now.q), 5, 0, 7); ctx.fill();
    write("THE GROUPS NOW, AND WHO IS IN THEM", x0, 238); order.slice(0, 9).forEach((v, i) => { const y = 248 + i * 19, who = now.c.map((x, k) => (x === v ? k : -1)).filter((k) => k >= 0); who.forEach((k, j) => { ctx.fillStyle = color(v); ctx.fillRect(x0 + j * 14.5, y, 13, 15); write("ABCD"[TRUE[k]], x0 + j * 14.5 + 6.5, y + 11, "#0b1020", "700 9px JetBrains Mono, monospace", "center"); }); }); if (order.length > 9) write(`and ${order.length - 9} more`, x0, 248 + 9 * 19 + 10);
  });
  const change = (f) => (v) => { setRunning(false); setStep(0); f(v); };

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && at >= log.length - 1) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(Math.min(at + 1, log.length - 1)); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { change(setSeed)(seed + 1); }} tone="violet">NEW PEOPLE</DemoButton>
      </div>
      <Slider label="// LINKS BETWEEN THE GROUPS" min={0} max={0.5} step={0.05} value={between} onChange={change(setBetween)} help="Chance that two people from different groups know each other. Inside a group it is 0.5." />
      <Slider label="// PREFER SMALL GROUPS" min={0.2} max={3} step={0.2} value={res} onChange={change(setRes)} tone="violet" help="The resolution. 1 is the usual value. Below 1 groups get larger, above 1 smaller." />
      <Toggle label="// WHOLE GROUPS MAY MOVE" value={blocks} onChange={change(setBlocks)} help="The second phase of the Louvain method." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="QUALITY Q" value={now.q.toFixed(2).replace("-", "−")} accent={BLUE} />
        <StatReadout label="GROUPS" value={ids.length} accent={ids.length === 4 ? GREEN : AMBER} />
        <StatReadout label="PAIRS JUDGED RIGHT" value={Math.round(agree(now.c) * 100) + "%"} accent={agree(now.c) > 0.95 ? GREEN : RED} />
        <StatReadout label="MOVES" value={`${at} of ${log.length - 1}`} />
      </div>
      <Legend items={[{ color: BLUE, label: "one person moves" }, { color: AMBER, label: "a whole group moves" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Who belongs together in a network? A good group has <b>more links inside</b> than one
        would expect by chance. The quality Q, called modularity, measures exactly this
        surplus. The Louvain method improves it step by step.
      </DemoP>
      <DemoUL>
        <DemoLI>
          At first everyone is alone. Then each person moves to the group of a neighbor, if this
          raises Q.
        </DemoLI>
        <DemoLI>
          At some point <b>no single</b> move helps, although two groups should be one. Then whole
          groups are merged, as if each one were a single person.
        </DemoLI>
        <DemoLI>
          The method never undoes a merger. It is very <b>fast</b>, also for millions of nodes, but
          the result is not always the best one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Beware: it finds groups in <b>every</b> network, even in a random one, and Q is above 0
        there too. So compare Q with that of a random network with the same number of links
        before you believe in the groups.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Modularity-based community detection is the standard tool for unlabeled
        network structure: social circles, protein interaction modules, topic
        clusters, fraud rings. Louvain (and its successor Leiden) scale to millions of
        nodes. It's the graph cousin of unsupervised clustering like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kmeans/`} style={{ color: "#a855f7" }}>k-means</a>{" "}
        and <a href={`${window.__DM_BASE || "../../"}visualize/hierarchical-clustering/`} style={{ color: "#a855f7" }}>hierarchical
        clustering</a>, but on a graph instead of points in space.
      </DemoP>
      <DemoP>
        It connects to the spectral view of graphs, because communities are roughly the pieces you'd get from the eigenvectors of the graph Laplacian, the same math
        as <a href={`${window.__DM_BASE || "../../"}visualize/spectral-clustering/`} style={{ color: "#a855f7" }}>spectral
        clustering</a> and the structure that{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pagerank/`} style={{ color: "#a855f7" }}>PageRank</a>{" "}
        and <a href={`${window.__DM_BASE || "../../"}visualize/gnn/`} style={{ color: "#a855f7" }}>graph neural
        networks</a> implicitly exploit when information flows along dense edges.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Community Detection (Louvain)"
      subtitle="Find the circles of friends in a network, without being told how many there are."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "36 people from four planted groups. The letter shows the true group, the color the group found so far. The chart shows the quality Q after every move, and the list below shows who is in each group.",
  tries: [
    { ask: "Does it find the four groups?",
      set: { "// LINKS BETWEEN THE GROUPS": 0.05, "// WHOLE GROUPS MAY MOVE": true }, do: ["TO THE END"], after: 600, check: ["GROUPS = 4", "PAIRS JUDGED RIGHT > 98"],
      see: "Yes, all 36 people are in the right group.",
      why: "Nobody told it the number four. Merging two of these groups, or splitting one, would lower Q." },
    { ask: "Why must whole groups move?",
      set: { "// LINKS BETWEEN THE GROUPS": 0.05, "// WHOLE GROUPS MAY MOVE": false }, do: ["TO THE END"], after: 600, check: ["GROUPS > 5"],
      see: "It stops with 8 groups. No single person wants to move any more.",
      why: "Whoever changes alone loses the links to the own small group. Only the whole group together gains." },
    { ask: "What if there are no groups at all?",
      set: { "// LINKS BETWEEN THE GROUPS": 0.5 }, do: ["TO THE END"], after: 600, check: ["QUALITY Q > 0.05", "PAIRS JUDGED RIGHT < 75"],
      see: "It still finds some, with Q above 0. The letters are mixed at random.",
      why: "Now links between groups are as common as inside. By chance, some people have more links with each other, and the method makes a group out of that." },
  ],
  math: [String.raw`Q = \sum_{c} \left[ \frac{L_c}{m} - \gamma \left( \frac{d_c}{2m} \right)^2 \right]`, "For each group c: L_c is the number of links inside, d_c the sum of the links of all members, and m the number of all links. The second part is what chance would give. γ is the resolution."],
  trap: "Reading small groups out of a large network. Q has a limit: groups below a certain size are merged even if they are perfectly separate. A higher resolution finds them.",
  say: "Louvain greedily optimizes modularity in two alternating phases: local moves and aggregation into super nodes. It runs in nearly linear time. Its known flaws are the resolution limit and communities that may be badly connected. Leiden fixes the second one, so I would use Leiden in practice.",
};

window.mountDemo(<LouvainDemo />);
