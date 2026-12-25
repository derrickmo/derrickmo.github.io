// demos/edit-distance.jsx — Levenshtein edit distance by dynamic programming.
//
// dp[i][j] = min edits to turn the first i chars of A into the first j chars of B.
// Base: dp[i][0]=i (delete all), dp[0][j]=j (insert all). Recurrence:
//   match  -> dp[i-1][j-1]
//   else   -> 1 + min( dp[i-1][j] delete, dp[i][j-1] insert, dp[i-1][j-1] substitute ).
// We fill the table cell by cell (highlighting the source cells), then backtrack
// the bottom-right corner to recover the actual edit operations and a character
// alignment. The DP paradigm applied to strings instead of a knapsack.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", PAIRS = [["kitten", "sitting"], ["sunday", "saturday"], ["GATTACA", "GCATGCA"], ["listen", "silent"]];
function fill(a, b, sub) { const T = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j))); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) T[i][j] = Math.min(T[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : sub), T[i - 1][j] + 1, T[i][j - 1] + 1); return T; }
// Walk back from a cell to the start. Every step is one edit.
function walk(T, a, b, sub, i, j) { const path = [[i, j]], ops = []; while (i || j) { const same = i && j && a[i - 1] === b[j - 1]; if (i && j && T[i][j] === T[i - 1][j - 1] + (same ? 0 : sub)) { ops.unshift({ k: same ? "keep" : "swap", a: a[i - 1], b: b[j - 1] }); i--; j--; } else if (i && T[i][j] === T[i - 1][j] + 1) { ops.unshift({ k: "delete", a: a[i - 1], b: "" }); i--; } else { ops.unshift({ k: "insert", a: "", b: b[j - 1] }); j--; } path.push([i, j]); } return { path, ops }; }
const COLOR = { keep: GREEN, swap: AMBER, delete: RED, insert: BLUE };

function EditDistanceDemo() {
  const canvasRef = _useRef(null);
  const [a, setA] = _useState("kitten");
  const [b, setB] = _useState("sitting");
  const [sub, setSub] = _useState(1);
  const [step, setStep] = _useState(20);
  const [running, setRunning] = _useState(false);
  const n = a.length, m = b.length, last = n * m, at = Math.min(step, last), done = at === last, T = _useMemo(() => fill(a, b, sub), [a, b, sub]), i = done ? n : 1 + ((at / m) | 0), j = done ? m : 1 + (at % m), { path, ops } = _useMemo(() => walk(T, a, b, sub, i, j), [T, i, j]);
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, 150); return () => clearTimeout(t); }, [running, at, last]);
  const c = Math.min(46, 372 / (Math.max(n, m) + 1)), x0 = 34, y0 = 48;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, col = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); }, big = "600 15px JetBrains Mono, monospace";
    write("FEWEST EDITS FROM THE BEGINNING OF ONE WORD TO THE BEGINNING OF THE OTHER", 0, 11); [...b].forEach((l, k) => write(l, x0 + (k + 1.5) * c, y0 - 8, BLUE, big, "center")); [...a].forEach((l, k) => write(l, x0 - 14, y0 + (k + 1.5) * c + 5, RED, big, "center")); const top = Math.max(n, m), on = new Set(path.map(([p, q]) => p + "," + q));
    for (let p = 0; p <= n; p++) for (let q = 0; q <= m; q++) { const seen = !p || !q || (p - 1) * m + q - 1 < at || (p === i && q === j), x = x0 + q * c, y = y0 + p * c; ctx.fillStyle = !seen ? "rgba(148,163,184,0.05)" : `rgba(96,165,250,${0.5 - 0.44 * Math.min(1, T[p][q] / top)})`; ctx.fillRect(x + 1, y + 1, c - 2, c - 2); if (seen) write(T[p][q], x + c / 2, y + c / 2 + 4, "#e2e8f0", "12px JetBrains Mono, monospace", "center"); if (on.has(p + "," + q)) { ctx.strokeStyle = AMBER; ctx.lineWidth = p === i && q === j ? 3 : 1.8; ctx.strokeRect(x + 2, y + 2, c - 4, c - 4); } }
    ctx.strokeStyle = "rgba(251,191,36,0.6)"; ctx.lineWidth = 2; ctx.beginPath(); path.forEach(([p, q]) => ctx.lineTo(x0 + (q + 0.5) * c, y0 + (p + 0.5) * c)); ctx.stroke();
    const X = 420, same = a[i - 1] === b[j - 1], opts = [[same ? `keep "${a[i - 1]}"` : `replace "${a[i - 1]}" by "${b[j - 1]}"`, T[i - 1][j - 1], same ? 0 : sub, COLOR[same ? "keep" : "swap"]], [`delete "${a[i - 1]}"`, T[i - 1][j], 1, RED], [`insert "${b[j - 1]}"`, T[i][j - 1], 1, BLUE]]; write("THREE WAYS INTO THE THICK CELL", X, 11); opts.forEach(([t, v, add, col], k) => { const y = 24 + k * 34, win = v + add === T[i][j]; ctx.fillStyle = win ? "rgba(251,191,36,0.14)" : "rgba(148,163,184,0.06)"; ctx.fillRect(X, y, W - X, 28); write(t, X + 10, y + 18, col, "600 12px JetBrains Mono, monospace"); write(`${v} + ${add} = ${v + add}`, W - 10, y + 18, win ? "#fff" : "#94a3b8", (win ? "700 " : "") + "12px JetBrains Mono, monospace", "right"); }); write("the smallest wins", X, 142);
    write(done ? "THE CHEAPEST WAY FROM ONE WORD TO THE OTHER" : "THE CHEAPEST WAY TO THIS CELL", X, 176); const w = Math.min(28, (W - X) / Math.max(1, ops.length)); ops.forEach((o, k) => { const x = X + k * w; ctx.fillStyle = COLOR[o.k]; ctx.globalAlpha = 0.22; ctx.fillRect(x + 1, 188, w - 2, 62); ctx.globalAlpha = 1; write(o.a || "·", x + w / 2, 210, o.a ? "#fff" : "#64748b", big, "center"); write(o.b || "·", x + w / 2, 240, o.b ? "#fff" : "#64748b", big, "center"); });
    const cnt = (k) => ops.filter((o) => o.k === k).length; [["keep", "kept"], ["swap", "replaced"], ["delete", "deleted"], ["insert", "inserted"]].forEach(([k, t], q) => write(`${cnt(k)} ${t}`, X, 276 + q * 18, COLOR[k], "600 12px JetBrains Mono, monospace")); write(`"${a.slice(0, i)}" to "${b.slice(0, j)}": ${T[i][j]}`, X, 372, "#fff", "600 14px JetBrains Mono, monospace"); if (done) write(`similarity: ${Math.round(100 * (1 - T[n][m] / Math.max(1, Math.max(n, m) * (sub > 1 ? 2 : 1))))}%`, X, 394, "#94a3b8", "11px JetBrains Mono, monospace");
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), q = Math.floor((x - x0) / c), p = Math.floor((y - y0) / c); if (p > 0 && q > 0 && p <= n && q <= m) { setRunning(false); setStep((p - 1) * m + q - 1); } }, word = (f) => (v) => { const t = v.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 9); if (t) { setRunning(false); f(t); setStep(1e6); } }, pair = PAIRS.findIndex(([p, q]) => p === a && q === b);

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && done) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "FILL THE TABLE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
      </div>
      <SegmentedControl label="// WORDS" value={pair < 0 ? "" : String(pair)} onChange={(v) => { const p = PAIRS[+v]; if (p) { setRunning(false); setA(p[0]); setB(p[1]); setStep(1e6); } }} options={PAIRS.map((p, k) => ({ value: String(k), label: `${p[0]}, ${p[1]}` }))} />
      <TextField label="// FROM" value={a} onChange={word(setA)} rows={1} placeholder="up to 9 letters" />
      <TextField label="// TO" value={b} onChange={word(setB)} rows={1} placeholder="up to 9 letters" />
      <Slider label="// A REPLACEMENT COSTS" min={1} max={2} step={1} value={sub} onChange={setSub} tone="violet" help="At 2, replacing is the same as deleting and inserting." />
      <Slider label="// CELL" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="EDIT DISTANCE" value={done ? T[n][m] : "—"} accent={AMBER} />
        <StatReadout label="LETTERS KEPT" value={done ? ops.filter((o) => o.k === "keep").length : "—"} accent={GREEN} />
      </div>
      <Legend items={[{ color: GREEN, label: "keep" }, { color: AMBER, label: "replace" }, { color: RED, label: "delete" }, { color: BLUE, label: "insert" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        How different are two words? Count the fewest single changes that turn one into the
        other: <b>insert</b> a letter, <b>delete</b> one, or <b>replace</b> one. Spell checkers,
        search engines and DNA comparison are built on this.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Each cell compares the <b>beginnings</b> of both words. The last cell compares the
          whole words.
        </DemoLI>
        <DemoLI>
          A cell needs only three neighbors: the one diagonally above, the one above, and the
          one to the left.
        </DemoLI>
        <DemoLI>
          If the letters are equal, the diagonal step is <b>free</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The path back through the table shows which letters belong together. There are often
        several paths of the same length. The table needs as many cells as the product of the
        two lengths, which becomes slow for whole books or genomes.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Levenshtein distance is a workhorse of computing: spell-checkers and
        fuzzy search rank candidates by it, diff and version-control tools compute
        it on lines, and the identical recurrence (Needleman-Wunsch / Smith-
        Waterman) aligns DNA and protein sequences in bioinformatics. It's a clean
        case of the dynamic-programming pattern: optimal substructure plus overlapping subproblems, O(m·n) in time and space (reducible to O(min(m,n))
        space if you only need the number).
      </DemoP>
      <DemoP>
        It generalizes far beyond characters: weighted edits give tunable
        similarity, and the same alignment DP underlies dynamic time warping for
        time series and CTC alignment when training speech and handwriting models.
        Whenever "how similar are these two sequences, and how do they line up?"
        comes up, this table is the answer, the string sibling of the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/knapsack/`} style={{ color: "#a855f7" }}>knapsack DP</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Edit Distance"
      subtitle="How many changes turn one word into another?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each cell compares the beginnings of the two words.","The yellow cell takes the cheapest of three ways. They are listed on the right.","Below them you see which letters belong together. Type your own words to try."],
  tries: [
    { ask: "How far is kitten from sitting?",
      set: { "// WORDS": "kitten, sitting", "// A REPLACEMENT COSTS": 1 }, do: ["TO THE END"], after: 500, check: ["EDIT DISTANCE = 3", "LETTERS KEPT = 4"],
      see: "Three changes: k becomes s, e becomes i, and a g is added.",
      why: "The yellow path follows the cheapest choices back to the start. Diagonal steps with equal letters cost nothing." },
    { ask: "What do the cells in between mean?",
      set: { "// WORDS": "kitten, sitting", "// A REPLACEMENT COSTS": 1, "// CELL": 20 }, do: [], after: 500, check: ["LETTERS KEPT has \u2014"],
      see: "This cell answers a smaller question: how to get from “kit” to “sitting”.",
      why: "Every beginning of the words is a question of its own. The answers are reused, so each one is computed only once." },
    { ask: "What if replacing costs double?",
      set: { "// WORDS": "listen, silent", "// A REPLACEMENT COSTS": 2 }, do: ["TO THE END"], after: 500, check: ["EDIT DISTANCE = 6"],
      see: "The distance rises to 6. The six letters are the same, but their order differs.",
      why: "Now replacing is never better than deleting and inserting. The distance then depends only on the longest common subsequence." },
  ],
  math: [String.raw`D[i][j] = \min \begin{cases} D[i{-}1][j{-}1] + [a_i \ne b_j] \\ D[i{-}1][j] + 1 \\ D[i][j{-}1] + 1 \end{cases}`, "D compares the first i letters of a with the first j letters of b. The three lines are: keep or replace, delete, insert."],
  trap: "Forgetting the first row and column. Turning a word of 5 letters into nothing costs 5, not 0.",
  say: "O(n · m) time. For the distance alone, two rows are enough memory. Relatives: longest common subsequence, sequence alignment (Needleman-Wunsch), word error rate in speech recognition, and dynamic time warping.",
};

window.mountDemo(<EditDistanceDemo />);
