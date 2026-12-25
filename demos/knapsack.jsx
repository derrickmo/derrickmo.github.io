// demos/knapsack.jsx — 0/1 knapsack by dynamic programming.
//
// Maximize total value of items packed into a weight budget C, each item taken
// at most once. The DP table dp[i][c] = best value using the first i items within
// capacity c, filled by the recurrence
//   dp[i][c] = max( dp[i-1][c],  dp[i-1][c - w_i] + v_i )   (second term if w_i ≤ c).
// We animate the table filling cell by cell (highlighting the two cells each new
// value comes from), then backtrack from the bottom-right to recover which items
// were chosen — overlapping subproblems + optimal substructure made visible.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", AMBER = "#fbbf24", BLUE = "#60a5fa", RED = "#f87171", NAMES = ["tent", "stove", "coat", "food", "map", "lamp"], TINT = ["#60a5fa", "#fb923c", "#c084fc", "#34d399", "#f472b6", "#fbbf24"];
// The first list is chosen so that taking the best value per kilogram goes wrong.
const FIRST = [[6, 13], [5, 10], [5, 9], [3, 4], [1, 1], [2, 2]];
const makeItems = (seed, n) => { if (seed === 1) return FIRST.slice(0, n).map(([w, v]) => ({ w, v })); const r = window.repeatableRandom(seed); return Array.from({ length: n }, () => { const w = 1 + ((r() * 6) | 0); return { w, v: Math.max(1, Math.round(w * (1 + 1.4 * r()))) }; }); };
function solve(items, C) { const T = [new Array(C + 1).fill(0)]; items.forEach((t, i) => T.push(Array.from({ length: C + 1 }, (_, c) => Math.max(T[i][c], c >= t.w ? T[i][c - t.w] + t.v : 0)))); const take = [], path = [[items.length, C]]; let c = C; for (let i = items.length; i > 0; i--) { if (T[i][c] !== T[i - 1][c]) { take.unshift(i - 1); c -= items[i - 1].w; } path.push([i - 1, c]); } return { T, take, path }; }
function greedy(items, C) { const take = []; let left = C; for (const i of items.map((_, k) => k).sort((a, b) => items[b].v / items[b].w - items[a].v / items[a].w)) if (items[i].w <= left) { take.push(i); left -= items[i].w; } return take; }

function KnapsackDemo() {
  const canvasRef = _useRef(null);
  const [n, setN] = _useState(5);
  const [C, setC] = _useState(10);
  const [seed, setSeed] = _useState(1);
  const [step, setStep] = _useState(32);
  const [running, setRunning] = _useState(false);
  const items = _useMemo(() => makeItems(seed, n), [seed, n]), { T, take, path } = _useMemo(() => solve(items, C), [items, C]), quick = _useMemo(() => greedy(items, C), [items, C]), sum = (l, k) => l.reduce((s, i) => s + items[i][k], 0);
  const last = n * (C + 1), at = Math.min(step, last), done = at === last, i = done ? 0 : 1 + ((at / (C + 1)) | 0), c = done ? 0 : at % (C + 1), item = done ? null : items[i - 1], fits = item && c >= item.w;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, 170); return () => clearTimeout(t); }, [running, at, last]);

  const cw = Math.min(42, 600 / (C + 1)), ch = 29, x0 = 112, y0 = 40;
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, col = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("BEST VALUE WITH THE FIRST ITEMS (ROW) IN A BACKPACK FOR SO MANY KILOGRAMS (COLUMN). CLICK A CELL", 0, 11); for (let k = 0; k <= C; k++) write(k + " kg", x0 + (k + 0.5) * cw, 33, undefined, undefined, "center"); const top = T[n][C] || 1; for (let r = 0; r <= n; r++) { const y = y0 + r * ch, on = done && take.includes(r - 1); write(r ? `+ ${NAMES[r - 1]}` : "nothing", 0, y + 13, r ? TINT[r - 1] : "#94a3b8", (on ? "700 " : "") + "11px JetBrains Mono, monospace"); if (r) write(`${items[r - 1].w} kg, value ${items[r - 1].v}`, 0, y + 25); for (let k = 0; k <= C; k++) { const seen = r === 0 || (r - 1) * (C + 1) + k < at, x = x0 + k * cw; ctx.fillStyle = seen ? `rgba(96,165,250,${0.06 + 0.5 * T[r][k] / top})` : "rgba(148,163,184,0.04)"; ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2); if (seen) write(T[r][k], x + cw / 2, y + 19, "#e2e8f0", "11px JetBrains Mono, monospace", "center"); } }
    const ring = (r, k, col, w = 2.4) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.strokeRect(x0 + k * cw + 1.5, y0 + r * ch + 1.5, cw - 3, ch - 3); }, ty = y0 + (n + 1) * ch + 18; if (!done) { ring(i - 1, c, "#94a3b8"); if (fits) ring(i - 1, c - item.w, GREEN); ring(i, c, AMBER, 3); const a = T[i - 1][c], b = fits ? T[i - 1][c - item.w] + item.v : 0; write(`Up to ${c} kg, ${NAMES[i - 1]} allowed:`, 0, ty, "#e2e8f0", "600 12px JetBrains Mono, monospace"); write(`leave it: ${a}`, 230, ty, "#94a3b8", "600 12px JetBrains Mono, monospace"); write(fits ? `take it: ${items[i - 1].v} + ${b - item.v} = ${b}` : "too heavy to take", 350, ty, fits ? GREEN : RED, "600 12px JetBrains Mono, monospace"); write(`best: ${Math.max(a, b)}`, 590, ty, AMBER, "600 12px JetBrains Mono, monospace"); }
    else { ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6; ctx.beginPath(); path.forEach(([r, k]) => ctx.lineTo(x0 + (k + 0.5) * cw, y0 + (r + 0.5) * ch)); ctx.stroke(); path.forEach(([r, k]) => ring(r, k, AMBER)); write("The path back: where the value changes from the row above, the item was taken.", 0, ty, "#e2e8f0", "600 12px JetBrains Mono, monospace"); }
    const pack = (y, list, t, show) => { const u = 470 / C; write(t, 0, y + 20, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(x0, y, 470, 30); let x = x0; if (show) for (const k of list) { ctx.fillStyle = TINT[k]; ctx.fillRect(x + 1, y + 1, items[k].w * u - 2, 28); if (items[k].w * u > 38) write(NAMES[k], x + items[k].w * u / 2, y + 19, "#0b1020", "700 11px JetBrains Mono, monospace", "center"); x += items[k].w * u; } write(show ? `value ${sum(list, "v")}` : "fill the table first", x0 + 480, y + 20, show ? "#e2e8f0" : "#94a3b8", show ? "600 13px JetBrains Mono, monospace" : undefined); }, y1 = Math.max(ty + 24, 318); write(`THE BACKPACK, ${C} KILOGRAMS WIDE`, 0, y1 - 1); pack(y1 + 10, take, "table", done); pack(y1 + 48, quick, "greedy", true); write("greedy: again and again the item with the best value per kilogram that still fits", x0, y1 + 94);
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), k = Math.floor((x - x0) / cw), r = Math.floor((y - y0) / ch); if (k >= 0 && k <= C && r > 0 && r <= n) { setRunning(false); setStep((r - 1) * (C + 1) + k); } };

  const best = T[n][C], stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && done) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "FILL THE TABLE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW ITEMS</DemoButton>
      </div>
      <Slider label="// THE BACKPACK HOLDS" min={4} max={14} step={1} value={C} onChange={(v) => { setRunning(false); setC(v); }} suffix=" kg" />
      <Slider label="// ITEMS" min={3} max={6} step={1} value={n} onChange={(v) => { setRunning(false); setN(v); }} />
      <Slider label="// CELL" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="BEST VALUE" value={done ? best : "—"} accent={AMBER} />
        <StatReadout label="VALUE OF GREEDY" value={sum(quick, "v")} accent={sum(quick, "v") < best ? RED : GREEN} />
        <StatReadout label="CELLS TO FILL" value={last} accent={BLUE} />
        <StatReadout label="POSSIBLE PACKINGS" value={2 ** n} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: AMBER, label: "this cell" }, { color: "#94a3b8", label: "leave the item" }, { color: GREEN, label: "take the item" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Which items give the most value without making the backpack too heavy? Trying all
        combinations doubles the work with <b>every</b> further item. Dynamic programming solves
        many small backpacks instead and reuses the answers.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Every cell asks: what is the best value with <b>these</b> items and <b>this</b> weight?
        </DemoLI>
        <DemoLI>
          For the newest item there are two choices. <b>Leave</b> it: take the value from the row
          above. <b>Take</b> it: add its value to the best packing of the remaining weight.
        </DemoLI>
        <DemoLI>
          At the end, walk <b>back</b> from the last cell to see which items were taken.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Taking the best value per kilogram first is quick and often good, but not always best.
        With few items, trying everything is even less work than the table. The table wins when
        there are many items and the weights are small whole numbers.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Dynamic programming is one of the pillars of algorithms: optimal substructure plus overlapping subproblems, solved once and memoized. The
        knapsack table is the canonical example, but the same pattern powers edit
        distance, sequence alignment in bioinformatics, shortest paths
        (Bellman-Ford, Floyd-Warshall), and resource allocation. It's the
        complete, exact alternative to the greedy heuristics and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/n-queens/`} style={{ color: "#a855f7" }}>backtracking</a>{" "}
        search elsewhere in this section.
      </DemoP>
      <DemoP>
        It runs through machine learning too: the Bellman equation behind{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/value-iteration/`} style={{ color: "#a855f7" }}>value
        iteration</a> is dynamic programming over states, the Viterbi algorithm
        decodes HMMs, and CTC alignment trains speech models, all the same "build optimal answers from optimal sub-answers" idea. The catch knapsack
        exposes: the table is O(N·C), pseudo-polynomial in the capacity, so DP is
        only practical when that dimension stays small.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Knapsack (DP)"
      subtitle="Solve many small backpacks to solve the big one"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each row allows one more item, each column one more kilogram.","The yellow cell compares two older cells: leaving the item (gray) and taking it (green).","Below: the packing from the table, and the one from the greedy rule."],
  tries: [
    { ask: "How is one cell computed?",
      set: { "// THE BACKPACK HOLDS": 10, "// ITEMS": 5, "// CELL": 32 }, do: [], after: 400, check: ["CELLS TO FILL = 55"],
      see: "With the coat, 10 kilograms are worth 19: 9 for the coat, and 10 for the best use of the other 5 kilograms.",
      why: "The best packing for 5 kilograms is already in the table. It never has to be computed again." },
    { ask: "Is greedy good enough?",
      set: { "// THE BACKPACK HOLDS": 10, "// ITEMS": 5 }, do: ["TO THE END"], after: 500, check: ["BEST VALUE = 19", "VALUE OF GREEDY = 18"],
      see: "Greedy takes the tent, because it has the best value per kilogram. The table shows that stove and coat are better.",
      why: "After the tent, 4 kilograms are left, and nothing valuable fits exactly. Greedy never takes a decision back." },
    { ask: "When does greedy catch up?",
      set: { "// THE BACKPACK HOLDS": 14, "// ITEMS": 5 }, do: ["TO THE END"], after: 500, check: ["VALUE OF GREEDY > 25"],
      see: "With more room, both find the same value.",
      why: "The more fits in, the less a single bad gap matters. If items could be cut, greedy would even always be best." },
  ],
  math: [String.raw`B[i][c] = \max\big(B[i-1][c],\; v_i + B[i-1][c - w_i]\big)`, "B is the best value with the first i items and c kilograms. v and w are value and weight of item i. The second part is allowed only if it fits."],
  trap: "Calling this fast in general. The table has n · C cells, and C can be huge. The time grows with the number itself, not with its digits (pseudo-polynomial).",
  say: "With one row and c running from high to low, you need only C + 1 numbers. From low to high, each item may be used several times. That is the unbounded version.",
};

window.mountDemo(<KnapsackDemo />);
