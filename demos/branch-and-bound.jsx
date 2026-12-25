// demos/branch-and-bound.jsx — branch-and-bound on the 0/1 knapsack.
//
// Brute force tries all 2^n subsets. Branch-and-bound explores the same binary
// decision tree (include / exclude each item) but PRUNES whole subtrees it can
// prove are hopeless. At each node it computes an optimistic upper bound via the
// fractional (LP) relaxation: greedily fill the remaining capacity with the
// best value-per-weight items, taking a fraction of the last. If that bound
// can't beat the best complete solution found so far (the incumbent), the
// subtree is discarded unopened. Toggle BOUNDING off to watch the tree explode
// back to brute force.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa", AMBER = "#fbbf24";
const HOPES = { none: { label: "No bound", color: "#94a3b8" }, rough: { label: "Rough bound", color: BLUE }, tight: { label: "Tight bound", color: GREEN } };
function makeItems(seed, n, sorted) { const r = window.repeatableRandom(seed * 13 + 1), it = Array.from({ length: n }, () => { const w = 3 + ((r() * 12) | 0); return { w, v: Math.max(2, Math.round(w * (0.8 + 0.5 * r()) + 2)) }; }); return it.sort((a, b) => (sorted ? 1 : -1) * (b.v / b.w - a.v / a.w)); }
// How much could still be won below a node? Rough: everything that is left. Tight: fill up by value per kilogram, cutting the last item.
function hope(it, C, d, w, v, kind) { if (kind === "none") return Infinity; const rest = it.slice(d); if (kind === "rough") return v + rest.reduce((s, t) => s + t.v, 0); let c = C - w, b = v; for (const t of rest.sort((x, y) => y.v / y.w - x.v / x.w)) { if (t.w > c) return b + t.v * c / t.w; c -= t.w; b += t.v; } return b; }
function search(it, C, kind) { const seen = []; let best = 0; const go = (d, w, v, pos, up) => { const h = hope(it, C, d, w, v, kind), cut = kind !== "none" && Math.floor(h) <= best && seen.length > 0, better = v > best; if (better && !cut) best = v; const id = seen.length; seen.push({ d, w, v, h, pos, up, state: cut ? "cut" : better ? "better" : "open", best }); if (cut || d === it.length) return; if (w + it[d].w <= C) go(d + 1, w + it[d].w, v + it[d].v, pos * 2, id); else seen.push({ d: d + 1, w: w + it[d].w, v, h: 0, pos: pos * 2, up: id, state: "heavy", best }); go(d + 1, w, v, pos * 2 + 1, id); }; go(0, 0, 0, 0, -1); return { seen, best, opened: seen.filter((s) => s.state !== "heavy").length }; }

function BranchAndBoundDemo() {
  const canvasRef = _useRef(null);
  const [n, setN] = _useState(6);
  const [kind, setKind] = _useState("tight");
  const [sorted, setSorted] = _useState(true);
  const [seed, setSeed] = _useState(10);
  const [step, setStep] = _useState(12);
  const [running, setRunning] = _useState(false);
  const it = _useMemo(() => makeItems(seed, n, sorted), [seed, n, sorted]), C = Math.round(it.reduce((s, t) => s + t.w, 0) / 2), run = _useMemo(() => search(it, C, kind), [it, C, kind]), all = _useMemo(() => Object.fromEntries(Object.keys(HOPES).map((k) => [k, search(it, C, k).opened])), [it, C]);
  const last = run.seen.length, at = Math.max(1, Math.min(step, last)), cur = run.seen[at - 1], done = at === last;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, last < 60 ? 260 : 60); return () => clearTimeout(t); }, [running, at, last]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const x0 = 118, TW = W - x0, X = (s) => x0 + (s.pos + 0.5) / 2 ** s.d * TW, Y = (d) => 34 + d * (250 / n), COL = { cut: RED, better: GREEN, open: BLUE, heavy: "#64748b" }; write("LEFT: TAKE THE ITEM. RIGHT: LEAVE IT", x0, 11); it.forEach((t, d) => { const y = (Y(d) + Y(d + 1)) / 2; write(`item ${d + 1}`, 0, y - 1, "#cbd5e1", "600 11px JetBrains Mono, monospace"); write(`${t.w} kg, value ${t.v}`, 0, y + 11); });
    ctx.strokeStyle = "rgba(148,163,184,0.10)"; ctx.lineWidth = 1; for (let d = 0; d < n; d++) for (let k = 0; k < 2 ** d; k++) for (const q of [0, 1]) { ctx.beginPath(); ctx.moveTo(X({ d, pos: k }), Y(d)); ctx.lineTo(X({ d: d + 1, pos: 2 * k + q }), Y(d + 1)); ctx.stroke(); }
    const show = run.seen.slice(0, at); show.forEach((s) => { if (s.up < 0) return; const u = run.seen[s.up]; ctx.strokeStyle = s.state === "heavy" ? "rgba(100,116,139,0.6)" : "rgba(203,213,225,0.75)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(u), Y(u.d)); ctx.lineTo(X(s), Y(s.d)); ctx.stroke(); }); show.forEach((s, k) => { const x = X(s), y = Y(s.d), big = s.d < 4 && n < 8; ctx.fillStyle = COL[s.state]; ctx.beginPath(); ctx.arc(x, y, big ? 10 : 4.5, 0, 7); ctx.fill(); if (big && s.state !== "heavy") write(kind === "none" ? s.v : Math.floor(s.h), x, y + 3.5, "#0b1020", "700 9px JetBrains Mono, monospace", "center"); if (s.state === "cut" || s.state === "heavy") { ctx.strokeStyle = COL[s.state]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 9, y + (big ? 15 : 9)); ctx.lineTo(x + 9, y + (big ? 15 : 9)); ctx.stroke(); } if (k === at - 1 && !done) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, big ? 14 : 8, 0, 7); ctx.stroke(); } });
    if (kind !== "none" && n < 8) write("number in a node: the most that could be won below it", W, 11, undefined, undefined, "right"); const h = Math.floor(cur.h); write(done ? `Finished. The best value is ${run.best}, and this is proven.` : cur.state === "heavy" ? "Too heavy: over the limit of " + C + " kg" : cur.state === "cut" ? `At most ${h} possible here, but ${cur.best} is already found. Cut.` : cur.state === "better" ? `New best value: ${cur.v}` : kind === "none" ? `Value so far: ${cur.v}` : `Up to ${h} possible here. Go on.`, x0, 316, done ? GREEN : COL[cur.state] === "#64748b" ? "#cbd5e1" : COL[cur.state], "600 12px JetBrains Mono, monospace");
    write("NODES OPENED UNTIL THE BEST PACKING IS PROVEN", 0, 344); const top = Math.max(...Object.values(all)); Object.entries(HOPES).forEach(([k, o], i) => { const y = 354 + i * 27; write(o.label, 0, y + 14, k === kind ? "#fff" : "#94a3b8", "11px JetBrains Mono, monospace"); ctx.globalAlpha = k === kind ? 1 : 0.5; ctx.fillStyle = o.color; ctx.fillRect(x0, y, 520 * all[k] / top, 19); ctx.globalAlpha = 1; write(all[k], x0 + 8 + 520 * all[k] / top, y + 14, "#e2e8f0", "600 12px JetBrains Mono, monospace"); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && done) setStep(1); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "SEARCH"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW ITEMS</DemoButton>
      </div>
      <SegmentedControl label="// BOUND" value={kind} onChange={(v) => { setRunning(false); setKind(v); }} options={Object.entries(HOPES).map(([value, o]) => ({ value, label: o.label }))} help="Rough: add all items that are left. Tight: fill up the backpack, and allow cutting the last item." />
      <SegmentedControl label="// ORDER" value={sorted ? "best" : "worst"} onChange={(v) => { setRunning(false); setSorted(v === "best"); }} options={[{ value: "best", label: "Best items first" }, { value: "worst", label: "Worst items first" }]} help="Best means the most value per kilogram." />
      <Slider label="// ITEMS" min={4} max={9} step={1} value={n} onChange={(v) => { setRunning(false); setN(v); }} />
      <Slider label="// NODE" min={1} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="NODES OPENED" value={all[kind]} accent={HOPES[kind].color} />
        <StatReadout label="WITHOUT A BOUND" value={all.none} accent="#94a3b8" />
        <StatReadout label="BEST VALUE SO FAR" value={cur.best} accent={GREEN} />
        <StatReadout label="BRANCHES CUT" value={run.seen.slice(0, at).filter((s) => s.state === "cut").length} accent={RED} />
      </div>
      <Legend items={[{ color: BLUE, label: "opened" }, { color: GREEN, label: "new best" }, { color: RED, label: "cut" }, { color: "#64748b", label: "too heavy" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Take an item or leave it: every decision doubles the number of possible packings. To be
        sure of the best one, it seems that all have to be checked. But often you can{" "}
        <b>prove</b> that a whole branch cannot win, without opening it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Remember the <b>best</b> packing found so far.
        </DemoLI>
        <DemoLI>
          For each branch, compute an <b>optimistic</b> value that can never be exceeded there.
        </DemoLI>
        <DemoLI>
          If even this is not better than the best one, <b>cut</b> the whole branch.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The result is exact, not a guess. How much work is saved depends on two things: how
        tight the bound is, and how early a good solution is found. That is why the best items
        come first.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Branch-and-bound is the backbone of exact combinatorial optimization: it's
        what integer-programming solvers (CPLEX, Gurobi, CBC) run under the hood,
        usually paired with the LP relaxation as the bound and with cutting planes
        (branch-and-cut). The same shape powers exact TSP, scheduling, and the
        alpha-beta pruning you see in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/mcts/`} style={{ color: "#a855f7" }}>game search</a>.
        It's the exact-search cousin of the dynamic-programming{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/knapsack/`} style={{ color: "#a855f7" }}>knapsack</a> demo: DP exploits overlapping subproblems, B&B exploits bounds to prune.
      </DemoP>
      <DemoP>
        Two things make or break it: the <i>bound</i> (tighter relaxations prune more,
        but cost more to compute) and the <i>branching/ordering</i> heuristic (finding
        a strong incumbent early prunes everything after it). Worst case it is still exponential, because bounding helps on average, not in the limit. Best-first
        (most promising bound first) and other node-selection rules trade memory for fewer
        expansions; this demo uses simple depth-first to keep the tree readable.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Branch & Bound"
      subtitle="Prove that a branch cannot win, and never open it"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each level decides about one item: left is take, right is leave.","The number in a node is the most that could be won below it.","Red branches were cut. Pale lines were never opened."],
  tries: [
    { ask: "How big is the whole tree?",
      set: { "// BOUND": "No bound", "// ITEMS": 6, "// ORDER": "Best items first" }, do: ["TO THE END"], after: 500, check: ["NODES OPENED > 50"],
      see: "Almost everything is opened. Only packings that are too heavy fall away.",
      why: "Without a bound, nothing can be excluded. With each further item, the tree doubles." },
    { ask: "What does a tight bound save?",
      set: { "// BOUND": "Tight bound", "// ITEMS": 6, "// ORDER": "Best items first" }, do: ["TO THE END"], after: 500, check: ["NODES OPENED < 40", "BRANCHES CUT > 1"],
      see: "The same best value with a small part of the nodes.",
      why: "The bound allows cutting the last item. No real packing can be better, so a branch below the best value is safely lost." },
    { ask: "Does the order matter?",
      set: { "// BOUND": "Tight bound", "// ITEMS": 6, "// ORDER": "Worst items first" }, do: ["TO THE END"], after: 500, check: ["NODES OPENED > 40"],
      see: "54 nodes instead of 13, with the same bound.",
      why: "Cutting needs a good solution to compare with. If the best items come first, it is found on the way down the first branch." },
  ],
  math: [String.raw`\text{cut node } n \;\text{ if }\; \lfloor U(n) \rfloor \le \text{best}, \qquad U(n) = v + \text{value of the best fractional filling}`, "U is the upper bound: the value so far plus the best filling when items may be cut. If U is not better than the best packing found, nothing below n can win."],
  trap: "Using a bound that can be too low. Then the best solution may be cut, and nobody notices.",
  say: "Integer programming solvers do exactly this, with linear programming as the bound. You can stop early and still know the gap between the best solution and the best bound.",
};

window.mountDemo(<BranchAndBoundDemo />);
