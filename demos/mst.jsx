// demos/mst.jsx — minimum spanning tree via Prim's algorithm.
//
// Connect every node with the least total edge weight. Prim's grows one tree from
// a start node, and at each step adds the single cheapest edge that crosses from
// the tree to a node not yet in it (the "cut property" guarantees that edge is
// safe). Each node carries key[v] = the cheapest known edge connecting it to the
// current tree; settle the minimum, then relax. Real Prim's, stepped node by node.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, N = 18, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", GROUPS = ["#34d399", "#60a5fa", "#fbbf24", "#f472b6", "#c084fc"];
function makeGraph(seed) {
  const r = window.repeatableRandom(seed * 17 + 2), centers = [[110, 120], [350, 110], [240, 330]], P = []; let tries = 0; while (P.length < N) { const c = centers[P.length % 3], p = [Math.max(20, Math.min(440, c[0] + 190 * (r() - 0.5))), Math.max(40, Math.min(418, c[1] + 170 * (r() - 0.5)))]; if (tries++ > 4000 || P.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 40)) P.push(p); }
  const E = [], dist = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]), add = (a, b) => { if (!E.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) E.push({ a, b, w: Math.round(dist(a, b) / 4) }); }; for (let i = 0; i < N; i++) for (const j of P.map((_, k) => k).filter((k) => k !== i).sort((a, b) => dist(i, a) - dist(i, b)).slice(0, 4)) add(i, j); for (;;) { const id = parts(E), a = P.map((_, k) => k).filter((k) => id[k] === id[0]), b = P.map((_, k) => k).filter((k) => id[k] !== id[0]); if (!b.length) break; const c = a.flatMap((x) => b.map((y) => [x, y])).sort((p, q) => dist(...p) - dist(...q)); c.slice(0, 3).forEach((p) => add(...p)); } return { P, E: E.sort((x, y) => x.w - y.w) };
}
// Which points belong together? A small union-find.
function parts(E) { const up = Array.from({ length: N }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i]; return i; }; for (const e of E) up[top(e.a)] = top(e.b); return up.map((_, i) => top(i)); }
function kruskal(g) { const taken = [], log = []; for (const e of g.E) { if (taken.length === N - 1) break; const id = parts(taken), ok = id[e.a] !== id[e.b]; if (ok) taken.push(e); log.push({ e, ok }); } return log; }
function prim(g, start) { const inside = new Set([start]), log = []; while (inside.size < N) { const e = g.E.find((q) => inside.has(q.a) !== inside.has(q.b)); inside.add(e.a); inside.add(e.b); log.push({ e, ok: true }); } return log; }

function MSTDemo() {
  const canvasRef = _useRef(null);
  const [mode, setMode] = _useState("prim");
  const [seed, setSeed] = _useState(1);
  const [start, setStart] = _useState(0);
  const [cuts, setCuts] = _useState(0);
  const [step, setStep] = _useState(6);
  const [running, setRunning] = _useState(false);
  const g = _useMemo(() => makeGraph(seed), [seed]), log = _useMemo(() => (mode === "prim" ? prim(g, start) : kruskal(g)), [g, mode, start]), last = log.length, at = Math.min(step, last), done = at === last, now = log.slice(0, at), tree = now.filter((l) => l.ok).map((l) => l.e), total = tree.reduce((s, e) => s + e.w, 0), luck = _useMemo(() => { const r = window.repeatableRandom(seed + 9); let s = 0; for (let k = 0; k < 60; k++) { const E = [...g.E].map((e) => [r(), e]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), T = []; for (const e of E) { const id = parts(T); if (id[e.a] !== id[e.b]) T.push(e); } s += T.reduce((a, e) => a + e.w, 0) / 60; } return Math.round(s); }, [g]);
  const long = done ? [...tree].sort((a, b) => b.w - a.w).slice(0, cuts) : [], rest = tree.filter((e) => !long.includes(e)), id = parts(rest), names = [...new Set(id)], inside = new Set(mode === "prim" ? [start, ...tree.flatMap((e) => [e.a, e.b])] : []), cross = mode === "prim" && !done ? g.E.filter((e) => inside.has(e.a) !== inside.has(e.b)) : [], cur = at ? log[at - 1] : null, next = cross[0];
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, 380); return () => clearTimeout(t); }, [running, at, last]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); }, line = (e, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(...g.P[e.a]); ctx.lineTo(...g.P[e.b]); ctx.stroke(); ctx.setLineDash([]); };
    write(mode === "prim" ? "DASHED: CABLES THAT LEAD OUT OF THE GREEN NET. CLICK A HOUSE TO START THERE" : "ALL CABLES ARE CHECKED FROM SHORT TO LONG", 0, 11); g.E.forEach((e) => line(e, "rgba(148,163,184,0.16)", 1)); cross.forEach((e) => line(e, e === next ? "#fff" : AMBER, e === next ? 2.6 : 1.4, [5, 4])); rest.forEach((e) => line(e, names.length > 1 && done ? GROUPS[names.indexOf(id[e.a]) % 5] : GREEN, 4)); long.forEach((e) => line(e, RED, 2, [3, 5])); if (cur && !cur.ok) line(cur.e, RED, 3);
    for (const e of [...rest, ...cross, ...long, ...(cur && !cur.ok ? [cur.e] : [])]) { const x = (g.P[e.a][0] + g.P[e.b][0]) / 2, y = (g.P[e.a][1] + g.P[e.b][1]) / 2; ctx.fillStyle = "#0b1020"; ctx.fillRect(x - 8, y - 7, 16, 12); write(e.w, x, y + 3, "#e2e8f0", "10px JetBrains Mono, monospace", "center"); }
    const deg = parts(tree); g.P.forEach(([x, y], i) => { const linked = mode === "prim" ? inside.has(i) : tree.some((e) => e.a === i || e.b === i), many = mode !== "prim" && !done && linked, kinds = [...new Set(deg)]; ctx.fillStyle = done ? GROUPS[names.indexOf(id[i]) % 5] : many ? `hsl(${kinds.indexOf(deg[i]) * 47 % 360},70%,65%)` : linked ? GREEN : "#475569"; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.strokeStyle = "#0b1020"; ctx.lineWidth = 2; ctx.stroke(); });
    const X = 478, L = g.E.slice(0, 32); write("ALL CABLES, SHORT TO LONG", X, 11); L.forEach((e, k) => { const x = X + (k % 4) * 60, y = 22 + ((k / 4) | 0) * 27, l = now.find((q) => q.e === e), isNext = mode === "prim" ? e === next : !done && log[at] && log[at].e === e; ctx.fillStyle = l ? (l.ok ? "rgba(52,211,153,0.40)" : "rgba(248,113,113,0.25)") : "rgba(148,163,184,0.08)"; ctx.fillRect(x, y, 55, 22); if (isNext) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(x, y, 55, 22); } write(e.w, x + 27, y + 15, l ? "#fff" : "#94a3b8", "600 11px JetBrains Mono, monospace", "center"); });
    write("green: built. red: would close a loop", X, 252); write("CABLE NEEDED", X, 284); [["this net", total, GREEN], ["a random net", luck, "#94a3b8"]].forEach(([t, v, c], k) => { const y = 294 + k * 34; write(t, X, y + 9, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = c; ctx.fillRect(X, y + 14, 190 * v / luck, 12); write(v, X + 196, y + 24, "#e2e8f0", "600 11px JetBrains Mono, monospace"); });
    write(done ? (cuts ? `${cuts} longest cut: ${names.length} groups` : "All houses connected") : cur && !cur.ok ? "Refused: these two are already connected" : `${tree.length} of ${N - 1} cables built`, X, 392, done ? GREEN : cur && !cur.ok ? RED : "#e2e8f0", "600 11px JetBrains Mono, monospace");
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), i = g.P.findIndex((p) => Math.hypot(p[0] - x, p[1] - y) < 16); if (i >= 0) { setStart(i); if (mode === "prim" && done) setStep(0); } };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && done) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "BUILD"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); setStart(0); }} tone="violet">NEW HOUSES</DemoButton>
      </div>
      <SegmentedControl label="// METHOD" value={mode} onChange={(v) => { setRunning(false); setMode(v); }} options={[{ value: "prim", label: "Prim: grow one net" }, { value: "kruskal", label: "Kruskal: shortest first" }]} />
      <Slider label="// CABLES CHECKED" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <Slider label="// CUT THE LONGEST CABLES" min={0} max={4} step={1} value={cuts} onChange={setCuts} tone="violet" help="Works on the finished net. What remains are groups of near points." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CABLES BUILT" value={tree.length + " of " + (N - 1)} accent={GREEN} />
        <StatReadout label="TOTAL LENGTH" value={total} accent={GREEN} />
        <StatReadout label="A RANDOM NET NEEDS" value={luck} accent="#94a3b8" />
        <StatReadout label={mode === "prim" ? "GROUPS IN THE END" : "REFUSED"} value={mode === "prim" ? (done ? names.length : "—") : now.filter((l) => !l.ok).length} accent={mode === "prim" ? "#60a5fa" : RED} />
      </div>
      <Legend items={[{ color: GREEN, label: "built" }, { color: AMBER, label: "could be next" }, { color: RED, label: "refused or cut" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Connect all houses with as little cable as possible. The result is a <b>tree</b>: there
        is exactly one way between any two houses, and no loop. A loop would mean one cable too
        many.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Prim</b> lets one net grow. It always builds the shortest cable that leads out of
          the net.
        </DemoLI>
        <DemoLI>
          <b>Kruskal</b> goes through all cables from short to long and refuses those that would
          close a loop.
        </DemoLI>
        <DemoLI>
          Both are greedy, and both are <b>always right</b>. Split the houses into two parts in
          any way: the shortest cable between the parts belongs to a best net.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The tree is also useful for finding groups. Cut its longest cables, and the points fall
        apart into clusters. This is the same as single-link clustering.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        MSTs are everywhere you want a cheap connecting backbone: network and circuit
        layout, clustering (cut the heaviest MST edges to split groups, as single-link{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/hierarchical-clustering/`} style={{ color: "#a855f7" }}>hierarchical
        clustering</a> is exactly this), and approximation algorithms for the
        traveling-salesman problem. Prim's shares its settle-the-minimum, relax-the-
        rest structure with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dijkstra/`} style={{ color: "#a855f7" }}>Dijkstra</a>{" "}, except that it compares edge weights instead of path distances.
      </DemoP>
      <DemoP>
        It's a textbook <b>greedy</b> algorithm whose correctness rests on a matroid /
        exchange argument (the cut property), the same flavor of proof behind other
        greedy methods. Kruskal's variant leans on a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/graph-coloring/`} style={{ color: "#a855f7" }}>union-find</a>-style
        disjoint-set structure to detect cycles, a nice contrast in how the same
        optimum can be reached two different ways.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Minimum Spanning Tree (Prim's)"
      subtitle="Connect everything with the least cable"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Green cables are built. With Prim, dashed cables could be next, and the white one is the shortest.","The table lists all cables from short to long.","The bars compare the result with nets that were built at random."],
  tries: [
    { ask: "How does one net grow?",
      set: { "// METHOD": "Prim: grow one net", "// CABLES CHECKED": 6, "// CUT THE LONGEST CABLES": 0 }, do: [], after: 400, check: ["CABLES BUILT has 6 of"],
      see: "The net grows from one house. The white dashed cable comes next, because it is the shortest that leads out.",
      why: "Sooner or later, some cable must cross from the net to the rest. The shortest one can never be a mistake." },
    { ask: "Does another method give the same?",
      set: { "// METHOD": "Kruskal: shortest first", "// CUT THE LONGEST CABLES": 0 }, do: ["TO THE END"], after: 400, check: ["CABLES BUILT has 17 of", "REFUSED > 5"],
      see: "Small pieces appear everywhere and grow together. The total length is the same as with Prim.",
      why: "Refused cables would connect two houses that are already connected. If all lengths differ, there is only one best net." },
    { ask: "Can it find groups?",
      set: { "// METHOD": "Prim: grow one net", "// CUT THE LONGEST CABLES": 2 }, do: ["TO THE END"], after: 400, check: ["GROUPS IN THE END = 3"],
      see: "Without the two longest cables, the net falls into three groups.",
      why: "Long cables bridge gaps between groups. But a single point far away also becomes a group of its own." },
  ],
  math: [String.raw`\min_{T \subseteq E} \sum_{e \in T} w(e), \quad T \text{ connects all points}, \qquad |T| = |V| - 1`, "T is the set of cables that are built, and w their length. A tree with |V| houses always has |V| − 1 cables."],
  trap: "Mixing it up with shortest paths. The way between two houses inside the best net can be much longer than the direct cable.",
  say: "Kruskal: sort and use union-find, O(E log E). Prim: use a heap, O(E log V). For dense graphs, Prim with an array takes O(V²). A classic use in ML is single-link clustering.",
};

window.mountDemo(<MSTDemo />);
