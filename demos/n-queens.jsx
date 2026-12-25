// demos/n-queens.jsx — N-Queens by backtracking search, with forward checking.
//
// Place one queen per column so none attack. Classic depth-first backtracking:
// try rows in the current column; if a row is safe (no same row / diagonal as an
// earlier queen) descend to the next column; if a column has no safe row, back up
// and try the previous column's next row. FORWARD CHECKING adds constraint
// propagation: before descending, verify every remaining column still has at
// least one safe row — pruning placements that are already doomed and slashing
// the nodes explored. The node/backtrack counters make the speedup concrete.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 430, VIOLET = "#c084fc", GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa", SIZES = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const MODES = { plain: { label: "Just try", color: "#94a3b8" }, look: { label: "Look ahead", color: BLUE }, few: { label: "Hardest column first", color: GREEN } };
// Backtracking. frames keeps the board after every move, so that it can be replayed.
function solve(N, mode, frames) {
  const cols = new Array(N).fill(-1); let tries = 0, back = 0; const ok = (c, r) => cols.every((q, k) => q < 0 || (q !== r && Math.abs(q - r) !== Math.abs(k - c))), free = (c) => { let n = 0; for (let r = 0; r < N; r++) if (ok(c, r)) n++; return n; };
  const note = (c, kind) => { if (frames) frames.push({ b: [...cols], c, kind }); };
  const go = (d) => { if (d === N) return true; let c = d; if (mode === "few") { let low = 99; for (let k = 0; k < N; k++) if (cols[k] < 0) { const f = free(k); if (f < low) { low = f; c = k; } } } for (let r = 0; r < N; r++) { if (!ok(c, r)) continue; tries++; cols[c] = r; note(c, "place"); if (mode === "plain" || cols.every((q, k) => q >= 0 || free(k) > 0)) { if (go(d + 1)) return true; } cols[c] = -1; back++; note(c, "back"); } return false; };
  go(0); return { tries, back };
}
const table = {}, effort = (N, mode) => (table[N + mode] = table[N + mode] || solve(N, mode).tries);

function NQueensDemo() {
  const canvasRef = _useRef(null);
  const [N, setN] = _useState(8);
  const [mode, setMode] = _useState("plain");
  const [step, setStep] = _useState(30);
  const [running, setRunning] = _useState(false);
  const run = _useMemo(() => { const frames = [{ b: new Array(N).fill(-1), c: -1, kind: "start" }], r = solve(N, mode, frames); return { frames, ...r }; }, [N, mode]), last = run.frames.length - 1, at = Math.min(step, last), now = run.frames[at], done = at === last, hop = Math.max(1, Math.round(last / 500));
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(Math.min(last, at + hop)); else setRunning(false); }, last < 60 ? 160 : 40); return () => clearTimeout(t); }, [running, at, last, hop]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 380, c = S / N, b = now.b, hit = (x, y) => b.some((q, k) => q >= 0 && (k === x || q === y || Math.abs(k - x) === Math.abs(q - y))); write("RED: ATTACKED BY A QUEEN. ONE QUEEN FOR EACH COLUMN", 0, 11); for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { ctx.fillStyle = (x + y) % 2 ? "#1e293b" : "#334155"; ctx.fillRect(x * c, 20 + y * c, c, c); if (b[x] < 0 && hit(x, y)) { ctx.fillStyle = "rgba(248,113,113,0.38)"; ctx.fillRect(x * c, 20 + y * c, c, c); } }
    b.forEach((q, x) => { if (q < 0) { let n = 0; for (let y = 0; y < N; y++) if (!hit(x, y)) n++; write(n, (x + 0.5) * c, 414, n ? "#cbd5e1" : RED, "600 11px JetBrains Mono, monospace", "center"); return; } ctx.fillStyle = done ? GREEN : x === now.c ? "#fbbf24" : VIOLET; ctx.font = `${c * 0.82}px "Segoe UI Symbol", "Noto Sans Symbols2", "Apple Symbols", serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("♛", (x + 0.5) * c, 20 + (q + 0.54) * c); }); write("numbers below: free squares left in an empty column", 0, 428);
    write("QUEENS ON THE BOARD, MOVE BY MOVE", 410, 11); const a = window.drawAxes(ctx, [440, 26, W - 8, 170], { x: [0, last], y: [0, N], xTicks: window.niceTicks(0, last, 4), yTicks: [0, Math.round(N / 2), N], xLabel: "moves" }); ctx.strokeStyle = VIOLET; ctx.lineWidth = last > 900 ? 1 : 1.8; ctx.beginPath(); const sk = Math.max(1, Math.floor(last / 1200)); for (let i = 0; i <= at; i += sk) ctx.lineTo(a.sx(i), a.sy(run.frames[i].b.filter((q) => q >= 0).length)); ctx.lineTo(a.sx(at), a.sy(b.filter((q) => q >= 0).length)); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(at), a.sy(b.filter((q) => q >= 0).length), 4, 0, 7); ctx.fill();
    write("QUEENS PLACED UNTIL THE FIRST SOLUTION, FOR EVERY BOARD", 410, 222); const lg = Math.log10, q = window.drawAxes(ctx, [440, 236, W - 8, 384], { x: [4, 16], y: [0, 4.2], xTicks: [4, 6, 8, 10, 12, 14, 16], yTicks: [0, 1, 2, 3, 4], yFmt: (v) => ["1", "10", "100", "1k", "10k"][v], xLabel: "size of the board" }); for (const [k, o] of Object.entries(MODES)) { ctx.strokeStyle = o.color; ctx.globalAlpha = k === mode ? 1 : 0.45; ctx.lineWidth = k === mode ? 2.6 : 1.6; ctx.beginPath(); SIZES.forEach((n) => ctx.lineTo(q.sx(n), q.sy(lg(effort(n, k))))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = MODES[mode].color; ctx.beginPath(); ctx.arc(q.sx(N), q.sy(lg(run.tries)), 5, 0, 7); ctx.fill();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (!running && done) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "SOLVE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
      </div>
      <SegmentedControl label="// STRATEGY" value={mode} onChange={(v) => { setRunning(false); setMode(v); }} options={Object.entries(MODES).map(([value, o]) => ({ value, label: o.label }))} help="Look ahead: take a queen back at once if any column has no free square left." />
      <Slider label="// SIZE OF THE BOARD" min={4} max={16} step={1} value={N} onChange={(v) => { setRunning(false); setN(v); }} />
      <Slider label="// MOVE" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="QUEENS PLACED IN ALL" value={run.tries.toLocaleString("en-US")} accent={MODES[mode].color} />
        <StatReadout label="TAKEN BACK" value={run.back.toLocaleString("en-US")} accent={RED} />
        <StatReadout label="JUST TRYING NEEDS" value={effort(N, "plain").toLocaleString("en-US")} accent="#94a3b8" />
        <StatReadout label="STATE" value={done ? "solved" : now.kind === "back" ? "going back" : "searching"} accent={done ? GREEN : "#fbbf24"} />
      </div>
      <Legend items={Object.values(MODES).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Put N queens on the board so that none attacks another. Trying all boards is hopeless:
        with 8 queens and one per column there are already 16 million. <b>Backtracking</b> is
        smarter. It places one queen after the other and goes back as soon as it is stuck.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Just try</b> notices a dead end only when it reaches the column without a free
          square.
        </DemoLI>
        <DemoLI>
          <b>Look ahead</b> checks all empty columns after every queen, and goes back earlier.
        </DemoLI>
        <DemoLI>
          <b>Hardest column first</b> also chooses the column with the fewest free squares. If
          something must fail, it fails soon.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The curve of the simple methods jumps up and down, because it depends on luck where the
        first solution lies. But it climbs very fast. The order of the questions matters more
        than the speed of the computer.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Backtracking is the backbone of constraint satisfaction: Sudoku, graph coloring, scheduling, SAT, and theorem proving all reduce to "assign
        variables subject to constraints, undo when stuck". Forward checking is the
        lightest form of constraint propagation; arc consistency (AC-3) and
        conflict-directed backjumping prune even harder, and variable/value ordering
        heuristics (most-constrained-variable, least-constraining-value) decide
        where to search first. They turn exponential blow-ups into something
        practical.
      </DemoP>
      <DemoP>
        It sits beside the site's other search demos as the systematic, complete
        alternative:{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pathfinding/`} style={{ color: "#a855f7" }}>A* search</a>{" "}
        is informed best-first search for shortest paths, and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/simulated-annealing/`} style={{ color: "#a855f7" }}>simulated
        annealing</a> is the stochastic, incomplete metaheuristic you reach for when
        the space is too big to enumerate. Backtracking guarantees it will find a
        solution if one exists. The tradeoff is that, without good pruning, "if one
        exists" can take a very long time.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="N-Queens (Backtracking)"
      subtitle="Place, get stuck, go back: the art of failing early"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Red squares are attacked. A new queen may only stand on a free square.","The numbers below the board show how many free squares each empty column has.","The upper chart shows how the number of queens rises and falls."],
  tries: [
    { ask: "How much work is simple trying?",
      set: { "// STRATEGY": "Just try", "// SIZE OF THE BOARD": 8 }, do: ["TO THE END"], after: 500, check: ["QUEENS PLACED IN ALL > 100", "STATE = solved"],
      see: "Eight queens stand on the board, but 113 were placed on the way.",
      why: "Most of them turned out to be mistakes. Still, this is tiny compared with 16 million possible boards." },
    { ask: "Does looking ahead help?",
      set: { "// STRATEGY": "Look ahead", "// SIZE OF THE BOARD": 8 }, do: ["TO THE END"], after: 500, check: ["QUEENS PLACED IN ALL < 100"],
      see: "A quarter less, no miracle.",
      why: "It notices an empty column sooner, but it still fills the columns from left to right, even if the trouble is far to the right." },
    { ask: "What about a big board?",
      set: { "// STRATEGY": "Hardest column first", "// SIZE OF THE BOARD": 16 }, do: ["TO THE END"], after: 700, check: ["QUEENS PLACED IN ALL < 200", "JUST TRYING NEEDS > 5000"],
      see: "44 queens instead of 10,052.",
      why: "The column with the fewest free squares comes first. If a mistake was made, it shows up at once and not after ten more queens." },
  ],
  math: [String.raw`\text{boards: } N^N, \qquad \text{conflict: } r_i = r_j \;\text{ or }\; |r_i - r_j| = |i - j|`, "r is the row of the queen in column i. Two queens attack each other in the same row or on a diagonal. The columns are different from the start."],
  trap: "Checking the board only when it is full. Check after every queen, so that a whole branch falls away at once.",
  say: "Backtracking is depth-first search over partial solutions. In code, keep three sets: used columns and both kinds of diagonals, r + c and r − c. Then each check takes constant time.",
};

window.mountDemo(<NQueensDemo />);
