// demos/dijkstra.jsx — Dijkstra's shortest-path algorithm on a weighted graph.
//
// Grow a "settled" set outward from the source, always finalizing the unsettled
// node with the smallest tentative distance, then RELAXING its neighbors:
//   if dist[u] + w(u,v) < dist[v]:  dist[v] = dist[u] + w(u,v);  prev[v] = u
// Because edge weights are non-negative, the first time a node is settled its
// distance is final — the greedy choice is provably optimal. Unlike the grid
// BFS/DFS/A* demo, this is a general weighted node-link graph. Real Dijkstra,
// stepped one settle at a time.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, N = 14, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", LETTERS = "ABCDEFGHIJKLMN";
function makeGraph(seed) {
  for (let s = seed * 31; ; s++) { const r = window.repeatableRandom(s), P = []; while (P.length < N) { const p = [28 + 410 * r(), 44 + 350 * r()]; if (P.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 72)) P.push(p); } P.sort((a, b) => a[0] - b[0]); const E = [], has = (a, b) => E.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a)); P.forEach((p, i) => { P.map((q, j) => [j, Math.hypot(p[0] - q[0], p[1] - q[1])]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 3).forEach(([j, d]) => { if (!has(i, j)) E.push({ a: i, b: j, w: Math.max(2, Math.round(d / 14 + 7 * r() - 1)) }); }); }); const t = dijkstra({ P, E, neg: null }, 0, -1); if (t.d.every((v) => v < 1e9)) { const g = { P, E, neg: null }; g.neg = findRebate(g, t.d); if (g.neg) return g; } }
}
const roads = (g, i, neg) => { const o = []; for (const e of g.E) { if (e.a === i) o.push([e.b, e.w]); if (e.b === i) o.push([e.a, e.w]); } if (neg && g.neg && g.neg.a === i) o.push([g.neg.b, g.neg.w]); return o; };
// Dijkstra: finish the nearest waiting town, then try all roads that leave it. A finished town is never changed again.
function dijkstra(g, from, goal, neg = false, limit = 1e9) { const d = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = [], hist = []; d[from] = 0; let steps = 0; while (steps < limit) { let i = -1; for (let k = 0; k < N; k++) if (!done.includes(k) && d[k] < Infinity && (i < 0 || d[k] < d[i])) i = k; if (i < 0) break; done.push(i); steps++; hist.length = 0; if (i === goal) break; for (const [j, w] of roads(g, i, neg)) if (!done.includes(j)) { const old = d[j], v = d[i] + w; hist.push([j, old, v]); if (v < old) { d[j] = v; prev[j] = i; } } } return { d, prev, done, hist }; }
// Bellman-Ford: try every road again and again. Slower, but negative roads are fine.
function honest(g, from) { const d = new Array(N).fill(Infinity); d[from] = 0; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) if (d[i] < Infinity) for (const [j, w] of roads(g, i, true)) d[j] = Math.min(d[j], d[i] + w); return d; }
// A one-way road that pays money, placed so that no round trip earns anything.
function findRebate(g, d) { let best = null; for (let a = 1; a < N; a++) for (let b = 1; b < N; b++) { if (a === b || d[b] >= d[a] || roads(g, a).some(([j]) => j === b)) continue; const w = -(d[a] - d[b] + 5), len = Math.hypot(g.P[a][0] - g.P[b][0], g.P[a][1] - g.P[b][1]); if (dijkstra(g, b, -1).d[a] + w < 1 || len > 230) continue; if (!best || d[b] - len / 60 < best.q) best = { a, b, w, q: d[b] - len / 60 }; } return best; }

function DijkstraDemo() {
  const canvasRef = _useRef(null);
  const [seed, setSeed] = _useState(1);
  const [goal, setGoal] = _useState(N - 1);
  const [neg, setNeg] = _useState(false);
  const [early, setEarly] = _useState(false);
  const [step, setStep] = _useState(5);
  const [running, setRunning] = _useState(false);
  const g = _useMemo(() => makeGraph(seed), [seed]), end = _useMemo(() => dijkstra(g, 0, early ? goal : -1, neg), [g, neg, early, goal]), last = end.done.length, at = Math.min(step, last), now = dijkstra(g, 0, early ? goal : -1, neg, at), real = _useMemo(() => (neg ? honest(g, 0) : dijkstra(g, 0, -1).d), [g, neg]), over = at === last;
  const cur = now.done[now.done.length - 1], path = [], shown = now.done.includes(goal); if (shown) for (let i = goal; i >= 0; i = now.prev[i]) path.unshift(i); const wrong = now.done.filter((i) => now.d[i] !== real[i]).length;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, 700); return () => clearTimeout(t); }, [running, at, last]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const line = (a, b, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...g.P[a]); ctx.lineTo(...g.P[b]); ctx.stroke(); }, tag = (a, b, t, c) => { const x = (g.P[a][0] + g.P[b][0]) / 2, y = (g.P[a][1] + g.P[b][1]) / 2; ctx.fillStyle = "#0b1020"; ctx.fillRect(x - 9, y - 8, 18, 14); write(t, x, y + 3.5, c, "11px JetBrains Mono, monospace", "center"); }, on = (a, b) => path.some((v, k) => k && ((path[k - 1] === a && v === b) || (path[k - 1] === b && v === a)));
    write("NUMBERS IN A TOWN: SHORTEST WAY FROM A SO FAR. CLICK A TOWN TO MAKE IT THE GOAL", 0, 11); g.E.forEach((e) => { const tree = now.prev[e.a] === e.b || now.prev[e.b] === e.a; line(e.a, e.b, on(e.a, e.b) ? AMBER : tree ? "rgba(96,165,250,0.75)" : "rgba(148,163,184,0.28)", on(e.a, e.b) ? 5 : tree ? 2.4 : 1.2); }); if (neg) { const { a, b, w } = g.neg, [x1, y1] = g.P[a], [x2, y2] = g.P[b], q = Math.atan2(y2 - y1, x2 - x1), x = x2 - 19 * Math.cos(q), y = y2 - 19 * Math.sin(q); ctx.setLineDash([6, 4]); line(a, b, on(a, b) ? AMBER : RED, 2.4); ctx.setLineDash([]); ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 11 * Math.cos(q - 0.45), y - 11 * Math.sin(q - 0.45)); ctx.lineTo(x - 11 * Math.cos(q + 0.45), y - 11 * Math.sin(q + 0.45)); ctx.fill(); } g.E.forEach((e) => tag(e.a, e.b, e.w, "#cbd5e1")); if (neg) tag(g.neg.a, g.neg.b, "−" + -g.neg.w, RED);
    g.P.forEach(([x, y], i) => { const fin = now.done.includes(i), bad = fin && now.d[i] !== real[i], wait = !fin && now.d[i] < Infinity; ctx.fillStyle = bad ? RED : fin ? BLUE : wait ? AMBER : "#334155"; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); if (i === cur || i === goal) { ctx.strokeStyle = i === goal ? GREEN : "#fff"; ctx.lineWidth = 3; ctx.stroke(); } write(now.d[i] < Infinity ? String(now.d[i]).replace("-", "−") : "∞", x, y + 4, fin || wait ? "#0b1020" : "#cbd5e1", "700 12px JetBrains Mono, monospace", "center"); write(LETTERS[i] + (i === goal ? " goal" : ""), x, y - 21, i === goal ? GREEN : "#94a3b8", "600 10px JetBrains Mono, monospace", "center"); });
    const X = 490; write("THE WAITING LIST, NEAREST FIRST", X, 11); const wait = now.d.map((d, i) => [i, d]).filter(([i, d]) => d < Infinity && !now.done.includes(i)).sort((a, b) => a[1] - b[1]); wait.slice(0, 6).forEach(([i, d], k) => { ctx.fillStyle = k ? "rgba(251,191,36,0.10)" : "rgba(251,191,36,0.32)"; ctx.fillRect(X, 20 + k * 23, 140, 20); write(LETTERS[i], X + 10, 34 + k * 23, "#fff", "600 11px JetBrains Mono, monospace"); write(String(d).replace("-", "−"), X + 130, 34 + k * 23, "#e2e8f0", "11px JetBrains Mono, monospace", "right"); if (!k) write("next", X + 148, 34, AMBER); }); if (!wait.length) write("empty", X, 34);
    write(cur === undefined ? "START" : `WHAT ${LETTERS[cur]} CHANGED`, X, 188); if (cur !== undefined) { now.hist.slice(0, 6).forEach(([j, old, v], k) => { const y = 206 + k * 18, win = v < old; write(`${LETTERS[j]}: ${now.d[cur]} + ${v - now.d[cur]} = ${v}`.replace(/-/g, "−"), X, y, win ? GREEN : "#64748b", "11px JetBrains Mono, monospace"); write(win ? (old < Infinity ? `was ${old}` : "new") : `keeps ${old}`, W, y, win ? GREEN : "#64748b", "10px JetBrains Mono, monospace", "right"); }); if (!now.hist.length) write("nothing: all neighbors are finished", X, 206); }
    if (shown) { write(`FROM A TO ${LETTERS[goal]}`, X, 336); write(path.map((i) => LETTERS[i]).join(" "), X, 354, AMBER, "700 13px JetBrains Mono, monospace"); write(`length ${now.d[goal]}`.replace("-", "−"), X, 372, "#e2e8f0", "11px JetBrains Mono, monospace"); } if (wrong) { write(`${wrong} finished ${wrong > 1 ? "towns are" : "town is"} wrong`, X, 402, RED, "600 12px JetBrains Mono, monospace"); write(`right for ${LETTERS[goal]}: ${real[goal]}`, X, 420, "#94a3b8", "11px JetBrains Mono, monospace"); }
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), i = g.P.findIndex((p) => Math.hypot(p[0] - x, p[1] - y) < 20); if (i > 0) setGoal(i); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && over) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(N); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); setGoal(N - 1); }} tone="violet">NEW MAP</DemoButton>
      </div>
      <Slider label="// TOWNS FINISHED" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <Toggle label="// STOP AT THE GOAL" value={early} onChange={setEarly} />
      <Toggle label="// ONE ROAD PAYS YOU MONEY" value={neg} onChange={setNeg} tone="violet" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="WAY TO THE GOAL" value={shown ? now.d[goal] : "—"} accent={AMBER} />
        <StatReadout label="TOWNS FINISHED" value={at + " of " + N} accent={BLUE} />
        <StatReadout label="WAITING" value={now.d.filter((d, i) => d < Infinity && !now.done.includes(i)).length} accent={AMBER} />
        <StatReadout label="FINISHED BUT WRONG" value={wrong} accent={wrong ? RED : GREEN} />
      </div>
      <Legend items={[{ color: BLUE, label: "finished" }, { color: AMBER, label: "waiting, or the way" }, { color: "#334155", label: "not seen yet" }, { color: GREEN, label: "goal" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        What is the shortest way to every town? Dijkstra&apos;s idea: the <b>nearest</b> waiting
        town can be finished at once. Every other way to it would lead through a town that is
        already farther away.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Take the nearest town from the <b>waiting list</b>. Its number is now final.
        </DemoLI>
        <DemoLI>
          Try all its roads. If a neighbor can be reached on a shorter way than before, write
          down the new number.
        </DemoLI>
        <DemoLI>
          Remember for each town where you came from. Follow this back to get the way.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This only works if <b>no road is negative</b>. A road that pays you money can make a town
        cheaper after it was finished. Then you need Bellman-Ford, which tries all roads again
        and again. If you also have a guess of the remaining distance, Dijkstra becomes A*.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Dijkstra is the canonical weighted shortest-path algorithm: routing and maps, network packets, and any least-cost planning. With a binary heap it
        runs in O(E log V). It's the weighted generalization of breadth-first search
        and the parent of <a href={`${window.__DM_BASE || "../../"}visualize/bfs-dfs-astar/`} style={{ color: "#a855f7" }}>A*</a>,
        which is just Dijkstra plus an admissible heuristic that aims the search at
        the goal.
      </DemoP>
      <DemoP>
        The relaxation step, asking "is a cheaper path available through this node?", is the
        same{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/knapsack/`} style={{ color: "#a855f7" }}>dynamic-programming</a>{" "}
        optimal-substructure idea behind shortest paths everywhere, and shortest-path
        distances on a graph are exactly what nonlinear dimensionality reduction like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/isomap/`} style={{ color: "#a855f7" }}>Isomap</a>{" "}
        uses to approximate geodesics. It also underpins the next graph step here:{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/mst/`} style={{ color: "#a855f7" }}>minimum
        spanning trees</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Dijkstra's Shortest Path"
      subtitle="The nearest town is always finished first"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The number in a town is the shortest way from A found so far.","Blue towns are finished. Yellow ones are waiting, and the nearest comes next.","Thick yellow roads are the way to the goal. Click a town to choose another goal."],
  tries: [
    { ask: "What happens in one step?",
      set: { "// TOWNS FINISHED": 5, "// ONE ROAD PAYS YOU MONEY": false, "// STOP AT THE GOAL": false }, do: [], after: 400, check: ["TOWNS FINISHED has 5 of", "FINISHED BUT WRONG = 0"],
      see: "Town H is finished. It offers a way to G and I, but both already have a shorter one.",
      why: "A new way is written down only if it is better. In the end, each town keeps its best offer." },
    { ask: "Can it stop earlier?",
      set: { "// ONE ROAD PAYS YOU MONEY": false, "// STOP AT THE GOAL": true }, do: ["TO THE END"], after: 400, check: ["WAY TO THE GOAL = 39", "FINISHED BUT WRONG = 0"],
      see: "As soon as the goal is finished, its number is final.",
      why: "All other waiting towns are at least as far away. A way through them cannot be shorter. Here the goal is the farthest town, so little is saved. Click a nearer one." },
    { ask: "What if a road pays you money?",
      set: { "// ONE ROAD PAYS YOU MONEY": true, "// STOP AT THE GOAL": false }, do: ["TO THE END"], after: 400, check: ["FINISHED BUT WRONG > 2"],
      see: "Seven towns are finished with a wrong number. Nobody corrects them.",
      why: "The red road makes a town cheaper that was already finished. The rule that the nearest town is final no longer holds." },
  ],
  math: [String.raw`d[v] \leftarrow \min\big(d[v],\; d[u] + w(u, v)\big), \qquad w \ge 0`, "u is the town that was just finished, and w the length of the road to v. With negative w the proof breaks down."],
  trap: "Adding a constant to all roads to get rid of negative ones. Ways with many roads then get longer than ways with few, so the best way can change.",
  say: "With a binary heap: O((V + E) log V). Negative edges: Bellman-Ford, O(V · E), which also finds negative cycles. All pairs: Floyd-Warshall. With a guess of the rest: A*.",
};

window.mountDemo(<DijkstraDemo />);
