// demos/sudoku.jsx — Sudoku as a CSP: backtracking + constraint propagation.
//
// 81 cells, each constrained by its row, column, and 3x3 box. The solver runs
// recursive backtracking with MRV (branch on the cell with the fewest candidates)
// and optional constraint propagation via "naked singles": any cell with exactly
// one candidate is filled for free, cascading. With propagation on, a typical
// puzzle is solved in a handful of guesses; turn it off and the backtrack counter
// explodes — the same algorithm, vastly more search. The whole run is recorded as
// a replayable trace of fill / unfill events.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Toggle, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 430, CAP = 300000, KEEP = 40000, GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa", AMBER = "#fbbf24";
const PUZZLES = {
  easy: { label: "Easy", s: "530070000600195000098000060800060003400803001700020006060000280000419005000080079" },
  few: { label: "17 clues", s: "000000010400000000020000000000050407008000300001090000300400200050100000000806000" },
  hard: { label: "Very hard", s: "800000000003600000070090200050007000000045700000100030001000068008500010090000400" },
};
const MODES = { order: { label: "Cell by cell", color: "#94a3b8" }, few: { label: "Fewest options first", color: BLUE }, prop: { label: "Think, then guess", color: GREEN } };
const PEERS = Array.from({ length: 81 }, (_, i) => { const s = new Set(), r = (i / 9) | 0, c = i % 9; for (let k = 0; k < 9; k++) { s.add(r * 9 + k); s.add(k * 9 + c); s.add((((r / 3) | 0) * 3 + ((k / 3) | 0)) * 9 + ((c / 3) | 0) * 3 + (k % 3)); } s.delete(i); return [...s]; }), UNITS = [];
for (let k = 0; k < 9; k++) { const n = [0, 1, 2, 3, 4, 5, 6, 7, 8]; UNITS.push(n.map((j) => k * 9 + j), n.map((j) => j * 9 + k), n.map((j) => (((k / 3) | 0) * 3 + ((j / 3) | 0)) * 9 + (k % 3) * 3 + (j % 3))); }
// The digits that are still possible in a cell, as bits 1 to 9.
const options = (b, i) => { let m = 1022; for (const p of PEERS[i]) m &= ~(1 << b[p]); return m & 1022; }, count = (m) => { let k = 0; while (m) { m &= m - 1; k++; } return k; };
function solve(text, mode, log) {
  let guesses = 0, back = 0; const note = (i, v, kind) => { if (log && log.length < KEEP) log.push([i, v, kind]); };
  const think = (b) => { for (let again = true; again;) { again = false; for (let i = 0; i < 81; i++) if (!b[i]) { const m = options(b, i); if (!m) return false; if (count(m) === 1) { b[i] = Math.log2(m); note(i, b[i], 1); again = true; } } if (!again) for (const u of UNITS) for (let v = 1; v < 10; v++) { if (u.some((i) => b[i] === v)) continue; const w = u.filter((i) => !b[i] && options(b, i) >> v & 1); if (!w.length) return false; if (w.length === 1) { b[w[0]] = v; note(w[0], v, 1); again = true; } } } return true; };
  const go = (b) => { if (guesses > CAP) return true; if (mode === "prop" && !think(b)) return false; let t = -1, low = 10; for (let i = 0; i < 81; i++) if (!b[i]) { if (mode === "order") { t = i; break; } const k = count(options(b, i)); if (k < low) { low = k; t = i; } } if (t < 0) return true; const m = options(b, t); for (let v = 1; v < 10; v++) if (m >> v & 1) { guesses++; const q = [...b]; q[t] = v; note(t, v, 2); if (go(q)) return true; back++; if (log && log.length < KEEP) for (let i = 0; i < 81; i++) if (q[i] !== b[i]) note(i, 0, 3); } return false; };
  go([...text].map(Number)); return { guesses, back, cut: guesses > CAP };
}

function SudokuDemo() {
  const canvasRef = _useRef(null);
  const [puzzle, setPuzzle] = _useState("few");
  const [mode, setMode] = _useState("prop");
  const [step, setStep] = _useState(20);
  const [running, setRunning] = _useState(false);
  const text = PUZZLES[puzzle].s, run = _useMemo(() => { const log = [], r = solve(text, mode, log); return { log, ...r }; }, [text, mode]), all = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((k) => [k, solve(text, k)])), [text]);
  const last = run.log.length, at = Math.min(step, last), hop = Math.max(1, Math.round(last / 500)), b = [...text].map(Number), kinds = new Array(81).fill(0); for (let k = 0; k < at; k++) { const [i, v, q] = run.log[k]; b[i] = v; kinds[i] = v ? q : 0; } const cur = at ? run.log[at - 1] : null, full = b.every((v) => v), filled = b.filter((v) => v).length;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(Math.min(last, at + hop)); else setRunning(false); }, last < 90 ? 130 : 40); return () => clearTimeout(t); }, [running, at, last, hop]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const c = 43; write("SMALL DIGITS: WHAT IS STILL POSSIBLE IN A CELL", 0, 11); for (let i = 0; i < 81; i++) { const x = (i % 9) * c, y = 20 + ((i / 9) | 0) * c, given = text[i] !== "0", m = b[i] ? 0 : options(b, i); ctx.fillStyle = cur && cur[0] === i ? "rgba(251,191,36,0.30)" : !b[i] && !m ? "rgba(248,113,113,0.35)" : given ? "rgba(148,163,184,0.16)" : "rgba(148,163,184,0.04)"; ctx.fillRect(x, y, c, c); if (b[i]) write(b[i], x + c / 2, y + c / 2 + 8, given ? "#fff" : kinds[i] === 2 ? AMBER : GREEN, "600 22px JetBrains Mono, monospace", "center"); else for (let v = 1; v < 10; v++) if (m >> v & 1) write(v, x + 8 + ((v - 1) % 3) * 13, y + 13 + (((v - 1) / 3) | 0) * 13, "#64748b", "9px JetBrains Mono, monospace", "center"); } for (let k = 0; k <= 9; k++) { ctx.strokeStyle = k % 3 ? "rgba(148,163,184,0.25)" : "#94a3b8"; ctx.lineWidth = k % 3 ? 1 : 2; ctx.beginPath(); ctx.moveTo(k * c, 20); ctx.lineTo(k * c, 20 + 9 * c); ctx.moveTo(0, 20 + k * c); ctx.lineTo(9 * c, 20 + k * c); ctx.stroke(); }
    write("GUESSES NEEDED FOR THIS PUZZLE", 420, 11); const lg = (v) => Math.log10(v + 1), top = Math.max(2, ...Object.values(all).map((v) => lg(v.guesses))); Object.entries(MODES).forEach(([k, o], i) => { const y = 24 + i * 46, v = all[k]; write(o.label, 420, y + 10, k === mode ? "#fff" : "#94a3b8", "10px JetBrains Mono, monospace"); ctx.globalAlpha = k === mode ? 1 : 0.5; ctx.fillStyle = o.color; ctx.fillRect(420, y + 16, Math.max(2, 196 * lg(v.guesses) / top), 15); ctx.globalAlpha = 1; write((v.cut ? "over " : "") + (v.cut ? CAP : v.guesses).toLocaleString("en-US"), 426 + Math.max(2, 196 * lg(v.guesses) / top), y + 28, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }); write("each step to the right on these bars is a multiple", 420, 172);
    write("CELLS FILLED, MOVE BY MOVE", 420, 206); const from = 81 - [...text].filter((v) => v === "0").length, a = window.drawAxes(ctx, [450, 220, W - 8, 340], { x: [0, Math.max(1, last)], y: [from, 81], xTicks: window.niceTicks(0, last, 3), yTicks: [from, 81], xLabel: "moves" }); ctx.strokeStyle = MODES[mode].color; ctx.lineWidth = last > 900 ? 1 : 2; ctx.beginPath(); let f = from; const sk = Math.max(1, Math.floor(last / 1500)); ctx.moveTo(a.sx(0), a.sy(f)); for (let k = 0; k < at; k++) { f += run.log[k][1] ? 1 : -1; if (k % sk === 0) ctx.lineTo(a.sx(k + 1), a.sy(Math.min(81, f))); } ctx.lineTo(a.sx(at), a.sy(filled)); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(at), a.sy(filled), 4, 0, 7); ctx.fill();
    const say = full ? "Solved" : !cur ? "Start" : cur[2] === 1 ? "Only one possibility: no guess" : cur[2] === 2 ? `Guess: ${cur[1]}` : "Dead end: go back"; write(say, 420, 388, full ? GREEN : cur && cur[2] === 3 ? RED : cur && cur[2] === 2 ? AMBER : "#e2e8f0", "600 13px JetBrains Mono, monospace"); if (last >= KEEP) write("only the first 40,000 moves are recorded", 420, 408);
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (!running && at >= last) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "SOLVE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
      </div>
      <SegmentedControl label="// STRATEGY" value={mode} onChange={(v) => { setRunning(false); setMode(v); setStep(0); }} options={Object.entries(MODES).map(([value, o]) => ({ value, label: o.label }))} help="Think, then guess: first fill every cell that has only one possibility." />
      <SegmentedControl label="// PUZZLE" value={puzzle} onChange={(v) => { setRunning(false); setPuzzle(v); setStep(0); }} options={Object.entries(PUZZLES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// MOVE" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="GUESSES, THIS STRATEGY" value={(run.cut ? "over " : "") + (run.cut ? CAP : run.guesses).toLocaleString("en-US")} accent={MODES[mode].color} />
        <StatReadout label="WRONG GUESSES" value={(run.cut ? "over " : "") + (run.cut ? CAP - 100 : run.back).toLocaleString("en-US")} accent={RED} />
        <StatReadout label="CELL BY CELL NEEDS" value={(all.order.cut ? "over " : "") + (all.order.cut ? CAP : all.order.guesses).toLocaleString("en-US")} accent="#94a3b8" />
        <StatReadout label="CELLS FILLED" value={filled + " of 81"} accent={full ? GREEN : "#e2e8f0"} />
      </div>
      <Legend items={[{ color: "#fff", label: "given" }, { color: GREEN, label: "found by thinking" }, { color: AMBER, label: "guessed" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A Sudoku has 81 cells, nine digits, and a rule: no digit twice in a row, a column or a
        box. A computer can solve it by guessing and going back. How <b>clever</b> it guesses
        decides whether it needs no guess at all or hundreds of thousands.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Cell by cell</b> fills the grid from the top. An early mistake is often noticed
          very late.
        </DemoLI>
        <DemoLI>
          <b>Fewest options first</b> chooses the cell with the fewest possible digits. With two
          options, half of the guesses are right.
        </DemoLI>
        <DemoLI>
          <b>Think, then guess</b> first uses the rules: a cell with one option, or a digit with
          one place. Every cell it fills makes the next one easier.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Solvers for planning and scheduling work the same way. They switch between{" "}
        <b>propagation</b>, which only draws safe conclusions, and <b>search</b>, which takes a
        risk.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Sudoku is the friendly face of CSP solving, and the techniques scale far
        beyond the puzzle: backtracking, constraint propagation, and variable
        ordering are exactly the machinery behind scheduling, planning, and
        verification. "Naked singles" here is the simplest propagation rule;
        production solvers add hidden singles, locked candidates, and full arc-consistency, the same{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/graph-coloring/`} style={{ color: "#a855f7" }}>AC-3</a>{" "}
        idea generalized.
      </DemoP>
      <DemoP>
        It rounds out the search trio with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/n-queens/`} style={{ color: "#a855f7" }}>N-Queens</a>{" "}
        and graph coloring: all three are complete backtracking searches whose
        practicality lives or dies on pruning. The propagation toggle is the whole
        lesson of the field in one switch. Choosing <i>what to deduce before you search</i> matters far more than how fast you search. Modern SAT/SMT solvers
        push this to its limit with conflict-driven clause learning.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Sudoku Solver"
      subtitle="First think, then guess"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["White digits are given. Green ones were found without a guess, yellow ones were guessed.","Small digits show what is still possible in a cell.","The bars compare the guesses of three strategies."],
  tries: [
    { ask: "Can it do without guessing?",
      set: { "// PUZZLE": "17 clues", "// STRATEGY": "Think, then guess" }, do: ["TO THE END"], after: 700, check: ["GUESSES, THIS STRATEGY = 0", "CELLS FILLED has 81 of"],
      see: "All cells are green: solved without a single guess, although only 17 digits are given.",
      why: "Each new digit removes options in 20 other cells. One safe step leads to the next." },
    { ask: "What if it does not think?",
      set: { "// PUZZLE": "17 clues", "// STRATEGY": "Fewest options first" }, do: ["TO THE END"], after: 900, check: ["GUESSES, THIS STRATEGY > 1000"],
      see: "The same puzzle now takes 4,835 guesses. Cell by cell it is more than 300,000.",
      why: "It sees only how many digits fit into a cell. It misses that a digit may have only one place left in its box." },
    { ask: "Is thinking always enough?",
      set: { "// PUZZLE": "Very hard", "// STRATEGY": "Think, then guess" }, do: ["TO THE END"], after: 900, check: ["GUESSES, THIS STRATEGY > 20", "GUESSES, THIS STRATEGY < 1000", "CELLS FILLED has 81 of"],
      see: "No. It needs 172 guesses, and the curve jumps back again and again.",
      why: "The simple rules find nothing at the start. But after every guess, thinking fills many cells and soon shows whether the guess was wrong." },
  ],
  math: [String.raw`D_i \leftarrow D_i \setminus \{\, v_j : j \in \text{peers}(i) \,\}, \qquad |D_i| = 1 \Rightarrow \text{fill}, \quad D_i = \varnothing \Rightarrow \text{go back}`, "D is the set of digits that are still possible in cell i. The peers are the 20 other cells in the same row, column and box."],
  trap: "Copying the whole board for every guess in an interview without saying so. Undoing the last changes is cheaper. Both are fine if you explain the cost.",
  say: "This is constraint propagation plus search, as in every CP or SAT solver. More propagation means fewer nodes, but each node costs more. The best mix depends on the problem.",
};

window.mountDemo(<SudokuDemo />);
