// demos/bfs-dfs-astar.jsx — uninformed vs informed graph search on one maze.
//
// Run BFS, DFS, and A* on the same grid (4-connected, unit edges) and compare how
// they explore. BFS expands in uniform rings and finds a shortest path; DFS dives
// deep and finds *a* path that's usually far from optimal; A* uses g + Manhattan-h
// to head straight at the goal, expanding far fewer nodes while staying optimal.
// The selected algorithm's expansion replays cell by cell; a results panel
// compares nodes expanded, path length, and optimality across all three.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 440, COLS = 26, ROWS = 21, CELL = 19, TOTAL = COLS * ROWS, START = 10 * COLS + 2, GOAL = 10 * COLS + 23, GREEN = "#34d399", AMBER = "#fbbf24", BLUE = "#60a5fa";
const KINDS = { bfs: { label: "BFS", text: "the cell nearest to the start comes first" }, dfs: { label: "DFS", text: "the newest cell comes first" }, greedy: { label: "Greedy", text: "the cell nearest to the goal comes first" }, astar: { label: "A*", text: "the shortest whole trip comes first" } };
const guess = (i) => Math.abs((i % COLS) - (GOAL % COLS)) + Math.abs(((i / COLS) | 0) - ((GOAL / COLS) | 0));
const nextTo = (i) => { const c = i % COLS, r = (i / COLS) | 0, o = []; if (c < COLS - 1) o.push(i + 1); if (r > 0) o.push(i - COLS); if (r < ROWS - 1) o.push(i + COLS); if (c > 0) o.push(i - 1); return o; };
const MAPS = {
  random: { label: "Random walls", f: (r) => Array.from({ length: TOTAL }, () => r() < 0.3) },
  trap: { label: "Dead end", f: () => Array.from({ length: TOTAL }, (_, i) => { const c = i % COLS, y = (i / COLS) | 0; return (c === 18 && y >= 5 && y <= 19) || (y === 5 && c >= 7 && c <= 18); }) },
  open: { label: "Open field", f: () => new Array(TOTAL).fill(false) },
};
function makeMap(kind, seed) { for (let s = seed; ; s++) { const w = MAPS[kind].f(window.repeatableRandom(s)); w[START] = w[GOAL] = false; if (search(w, "bfs", 1, 1e9).found) return w; } }
// One loop for all four methods. They differ only in which waiting cell is taken next.
function search(walls, kind, trust, limit) {
  const g = new Array(TOTAL).fill(Infinity), from = new Array(TOTAL).fill(-1), done = new Array(TOTAL).fill(false), order = []; let open = [START], found = false; g[START] = 0; const f = (i) => (kind === "greedy" ? guess(i) : g[i] + (kind === "astar" ? trust * guess(i) : 0));
  while (open.length && order.length < limit && !found) {
    let k = open.length - 1; if (kind !== "dfs") { k = 0; for (let j = 1; j < open.length; j++) if (f(open[j]) < f(open[k]) || (f(open[j]) === f(open[k]) && kind === "astar" && guess(open[j]) < guess(open[k]))) k = j; } const i = open.splice(k, 1)[0]; if (done[i]) continue; done[i] = true; order.push(i); if (i === GOAL) { found = true; break; }
    for (const n of nextTo(i)) if (!walls[n] && !done[n]) { if (kind === "dfs") { from[n] = i; g[n] = g[i] + 1; open.push(n); } else if (g[i] + 1 < g[n]) { if (g[n] === Infinity) open.push(n); g[n] = g[i] + 1; from[n] = i; } }
  }
  const path = []; if (found) for (let i = GOAL; i >= 0; i = from[i]) path.push(i); return { order, open: open.filter((i) => !done[i]), found, path };
}

function BFSDFSAStarDemo() {
  const canvasRef = _useRef(null), drag = _useRef(null);
  const [kind, setKind] = _useState("bfs");
  const [map, setMap] = _useState("random");
  const [seed, setSeed] = _useState(18);
  const [trust, setTrust] = _useState(1);
  const [step, setStep] = _useState(60);
  const [running, setRunning] = _useState(false);
  const [flips, setFlips] = _useState([]);
  const base = _useMemo(() => makeMap(map, seed), [map, seed]), walls = _useMemo(() => { const w = [...base]; for (const i of flips) w[i] = !w[i]; return w; }, [base, flips]), all = _useMemo(() => Object.fromEntries(Object.keys(KINDS).map((k) => [k, search(walls, k, trust, 1e9)])), [walls, trust]), last = all[kind].order.length, at = Math.min(step, last), now = search(walls, kind, trust, at), best = all.bfs.path.length - 1;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, 28); return () => clearTimeout(t); }, [running, at, last]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const box = (i, c) => { ctx.fillStyle = c; ctx.fillRect((i % COLS) * CELL + 0.5, 20 + ((i / COLS) | 0) * CELL + 0.5, CELL - 1, CELL - 1); }; write(`${KINDS[kind].label.toUpperCase()}: ${KINDS[kind].text.toUpperCase()}. CLICK TO DRAW WALLS`, 0, 11); walls.forEach((w, i) => box(i, w ? "#64748b" : "rgba(148,163,184,0.07)")); now.order.forEach((i, k) => box(i, `rgba(96,165,250,${0.2 + 0.5 * k / Math.max(1, now.order.length)})`)); now.open.forEach((i) => box(i, "rgba(251,191,36,0.6)"));
    if (now.found) { ctx.strokeStyle = GREEN; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.beginPath(); now.path.forEach((i) => ctx.lineTo((i % COLS + 0.5) * CELL, 20 + (((i / COLS) | 0) + 0.5) * CELL)); ctx.stroke(); } for (const [i, t, c] of [[START, "S", "#fff"], [GOAL, "G", GREEN]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc((i % COLS + 0.5) * CELL, 20 + (((i / COLS) | 0) + 0.5) * CELL, 8, 0, 7); ctx.fill(); write(t, (i % COLS + 0.5) * CELL, 24 + (((i / COLS) | 0) + 0.5) * CELL, "#0b1020", "700 11px JetBrains Mono, monospace", "center"); }
    const x0 = 516, m = Math.max(...Object.values(all).map((a) => a.order.length)), p = Math.max(...Object.values(all).map((a) => a.path.length)); write("AT THE GOAL", x0, 11); Object.entries(KINDS).forEach(([k, o], i) => { const y = 34 + i * 92, a = all[k], on = k === kind, opt = a.path.length - 1 === best; write(o.label, x0, y, on ? "#fff" : "#94a3b8", "600 13px JetBrains Mono, monospace"); [["looked at", a.order.length, m, BLUE], ["path", a.path.length - 1, p, opt ? GREEN : "#f87171"]].forEach(([t, v, top, c], j) => { const q = y + 10 + j * 26; write(t, x0, q + 8); ctx.globalAlpha = on ? 1 : 0.5; ctx.fillStyle = c; ctx.fillRect(x0, q + 12, Math.max(0, 150 * v / top), 9); ctx.globalAlpha = 1; write(v, x0 + 156, q + 20, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }); });
    write(all[kind].found ? (now.found ? `Path found after looking at ${last} cells` : `${at} cells so far`) : "No way to the goal", x0, 410, now.found ? GREEN : "#e2e8f0", "600 9px JetBrains Mono, monospace");
  });
  const paint = (e) => { const [x, y] = window.pixelAt(e, W, H), c = Math.floor(x / CELL), r = Math.floor((y - 20) / CELL), i = r * COLS + c; if (c < 0 || r < 0 || c >= COLS || r >= ROWS || i === START || i === GOAL) return; if (!drag.current) drag.current = { to: !walls[i] }; if (walls[i] !== drag.current.to) { setRunning(false); setFlips((f) => (f.includes(i) ? f.filter((v) => v !== i) : [...f, i])); } };

  const stage = <canvas ref={canvasRef} onPointerDown={(e) => { drag.current = null; paint(e); }} onPointerMove={(e) => { if (drag.current && e.buttons) paint(e); }} onPointerUp={() => { drag.current = null; }} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const clear = () => { setRunning(false); setFlips([]); };
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && at >= last) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "SEARCH"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(TOTAL); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { clear(); setMap("random"); setSeed((v) => v + 7); }} tone="violet">NEW MAZE</DemoButton>
      </div>
      <SegmentedControl label="// METHOD" value={kind} onChange={(v) => { setKind(v); }} options={Object.entries(KINDS).map(([value, o]) => ({ value, label: o.label }))} />
      <SegmentedControl label="// MAP" value={map} onChange={(v) => { clear(); setMap(v); }} options={Object.entries(MAPS).map(([value, o]) => ({ value, label: o.label }))} help="You can add and remove walls in the picture." />
      <Slider label="// CELLS LOOKED AT" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <Slider label="// TRUST IN THE GUESS (A*)" min={0} max={4} step={0.5} value={trust} onChange={setTrust} tone="violet" help="A* adds the steps so far and the guessed rest. At 0 it is like BFS. Above 1 it hurries, and the path may get longer." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LOOKED AT, THIS METHOD" value={last} accent={BLUE} />
        <StatReadout label="LOOKED AT, BFS" value={all.bfs.order.length} accent="#94a3b8" />
        <StatReadout label="LENGTH OF ITS PATH" value={all[kind].found ? all[kind].path.length - 1 : "none"} accent={all[kind].path.length - 1 === best ? GREEN : "#f87171"} />
        <StatReadout label="SHORTEST POSSIBLE" value={all.bfs.found ? best : "none"} accent={GREEN} />
      </div>
      <Legend items={[{ color: BLUE, label: "looked at" }, { color: AMBER, label: "waiting" }, { color: GREEN, label: "path" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        All four methods do the same: take a waiting cell, look at it, and put its neighbors on
        the waiting list. They differ only in <b>which cell comes next</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>BFS</b> takes the cell nearest to the start. It spreads like water and always finds
          a shortest path.
        </DemoLI>
        <DemoLI>
          <b>DFS</b> takes the newest cell. It runs ahead until it gets stuck. It needs little
          memory, but its path can be very long.
        </DemoLI>
        <DemoLI>
          <b>Greedy</b> takes the cell that seems nearest to the goal. Fast, but easy to fool.{" "}
          <b>A*</b> adds the steps already made to this guess.
        </DemoLI>
      </DemoUL>
      <DemoP>
        A* is sure to find a shortest path as long as its guess is <b>never too high</b>. Here
        the guess is the distance without walls, and walls can only make it longer. Move the
        trust above 1 and this promise is gone.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the uninformed-against-informed search dichotomy at the heart of
        classic AI. BFS and Dijkstra guarantee shortest paths by exploring uniformly,
        DFS trades optimality for tiny memory, and A* (Hart, Nilsson and Raphael,
        1968) adds a heuristic to focus the search and is optimal whenever that
        heuristic is admissible, meaning it never overestimates. The{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pathfinding/`} style={{ color: "#a855f7" }}>pathfinding</a>{" "}
        demo zooms in on A* alone; this one is the comparison.
      </DemoP>
      <DemoP>
        These are the same primitives under route planning in GPS and games, and they
        connect to the rest of this section:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Backtracking in{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/n-queens/`} style={{ color: "#a855f7" }}>N-Queens</a>{" "}
          is DFS over assignments.
        </DemoLI>
        <DemoLI>
          The optimal-substructure logic of{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/knapsack/`} style={{ color: "#a855f7" }}>dynamic programming</a>{" "}
          generalizes Dijkstra and BFS.
        </DemoLI>
        <DemoLI>
          The art is the heuristic. A better-informed h means a narrower search, all
          the way down to the learned heuristics that guide modern planners.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="BFS vs DFS vs A*"
      subtitle="Four ways to look for a path through a maze"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Blue cells were looked at, darker ones earlier. Yellow cells are waiting.","S is the start, G the goal, and the green line is the path.","The bars on the right compare all four methods on this map."],
  tries: [
    { ask: "How does BFS search?",
      set: { "// METHOD": "BFS", "// MAP": "Random walls" }, do: ["TO THE END"], after: 500, check: ["LOOKED AT, THIS METHOD > 150"],
      see: "It spreads in all directions and looks into every corner before it reaches the goal.",
      why: "It takes the cells in the order of their distance. So the first path it finds is a shortest one." },
    { ask: "What does a guess change?",
      set: { "// METHOD": "A*", "// MAP": "Random walls", "// TRUST IN THE GUESS (A*)": 1 }, do: ["TO THE END"], after: 500, check: ["LOOKED AT, THIS METHOD < 160", "LENGTH OF ITS PATH = 33"],
      see: "Less than half of the cells, and a path of the same length.",
      why: "Cells that lead away from the goal have a longer whole trip. They stay on the waiting list." },
    { ask: "Why not run straight for the goal?",
      set: { "// METHOD": "Greedy", "// MAP": "Dead end" }, do: ["TO THE END"], after: 500, check: ["LENGTH OF ITS PATH > 35", "SHORTEST POSSIBLE = 33"],
      see: "It runs into the dead end and leaves it on the wrong side. The path has 41 steps instead of 33.",
      why: "Greedy forgets how far it has already come. A* counts those steps and finds the shorter way out." },
  ],
  math: [String.raw`f(n) = g(n) + w \cdot h(n), \qquad h(n) \le h^*(n) \;\Rightarrow\; \text{shortest path for } w = 1`, "g is the number of steps so far, h the guess of the rest and h* the true rest. w = 0 is BFS here, and a very large w is greedy."],
  trap: "Calling DFS a way to find short paths. It finds some path. Use it to visit everything, to find loops, or to sort tasks by their dependencies.",
  say: "BFS uses a queue, DFS a stack, A* a priority queue. All take O(V + E) time on a grid, plus a logarithm for the priority queue. The memory for the waiting list is usually the limit.",
};

window.mountDemo(<BFSDFSAStarDemo />);
