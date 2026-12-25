// demos/graph-coloring.jsx — map/graph coloring as a CSP, solved by backtracking
// with optional AC-3 arc-consistency propagation.
//
// The textbook Australia-map instance: color each region so no two neighbors
// share a color, using k colors. Variables = regions, domains = available colors,
// constraints = "adjacent regions differ". Backtracking with MRV variable
// ordering assigns one region at a time; AC-3 propagates each assignment by
// deleting now-impossible colors from neighbors' domains (and cascading), pruning
// dead branches before they're explored. k=3 is solvable; k=2 is not, so the
// search exhausts and reports it — a vivid backtracking run.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 430, N = 26, GRID = 126, CAP = 60000, PAINT = [[248, 113, 113], [52, 211, 153], [96, 165, 250], [251, 191, 36], [192, 132, 252]], GREEN = "#34d399", RED = "#f87171";
const MODES = { plain: { label: "Just try", color: "#94a3b8" }, look: { label: "Look ahead", color: "#60a5fa" }, few: { label: "Hardest country first", color: GREEN } };
// A map: every pixel belongs to the nearest of 26 capitals.
function makeMap(seed) {
  const r = window.repeatableRandom(seed), S = []; while (S.length < N) { const p = [0.04 + 0.92 * r(), 0.04 + 0.92 * r()]; if (S.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.13)) S.push(p); } const own = []; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { let b = 0, bd = 9; S.forEach((s, i) => { const d = Math.hypot(s[0] - (x + 0.5) / GRID, s[1] - (y + 0.5) / GRID); if (d < bd) { bd = d; b = i; } }); own.push(b); }
  const len = {}; own.forEach((p, i) => { for (const q of [(i + 1) % GRID ? own[i + 1] : p, own[i + GRID]]) if (q !== undefined && q !== p) { const k = Math.min(p, q) + "," + Math.max(p, q); len[k] = (len[k] || 0) + 1; } }); const near = S.map(() => []); for (const [k, v] of Object.entries(len)) if (v > 2) { const [a, b] = k.split(",").map(Number); near[a].push(b); near[b].push(a); } return { S, own, near };
}
function solve(m, K, mode, frames) {
  const c = new Array(N).fill(-1); let tries = 0, back = 0; const opts = (i) => { const o = []; for (let k = 0; k < K; k++) if (!m.near[i].some((j) => c[j] === k)) o.push(k); return o; }, note = (i) => { if (frames) frames.push({ c: [...c], i }); };
  const go = () => { if (tries > CAP) return true; const left = c.map((_, i) => i).filter((i) => c[i] < 0); if (!left.length) return true; const i = mode === "few" ? left.reduce((a, b) => { const d = opts(a).length - opts(b).length; return d > 0 || (d === 0 && m.near[b].length > m.near[a].length) ? b : a; }) : left[0]; for (const k of opts(i)) { tries++; c[i] = k; note(i); if (mode === "plain" || m.near[i].every((j) => c[j] >= 0 || opts(j).length)) if (go()) return true; c[i] = -1; back++; note(i); } return false; };
  const ok = go(); return { tries, back, ok: ok && tries <= CAP, cut: tries > CAP };
}

function GraphColoringDemo() {
  const canvasRef = _useRef(null);
  const [K, setK] = _useState(4);
  const [mode, setMode] = _useState("few");
  const [seed, setSeed] = _useState(1);
  const [step, setStep] = _useState(15);
  const [running, setRunning] = _useState(false);
  const m = _useMemo(() => makeMap(seed), [seed]), run = _useMemo(() => { const frames = [{ c: new Array(N).fill(-1), i: -1 }], r = solve(m, K, mode, frames); return { frames, ...r }; }, [m, K, mode]), all = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((k) => [k, solve(m, K, k)])), [m, K]);
  const last = run.frames.length - 1, at = Math.min(step, last), now = run.frames[at], done = at === last, hop = Math.max(1, Math.round(last / 400)), clash = now.c.map((c, i) => (c < 0 ? Array.from({ length: K }, (_, k) => k).filter((k) => !m.near[i].some((j) => now.c[j] === k)) : null));
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(Math.min(last, at + hop)); else setRunning(false); }, last < 60 ? 170 : 40); return () => clearTimeout(t); }, [running, at, last, hop]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 392, g = S / GRID; write("NEIGHBORS NEED DIFFERENT COLORS. DOTS: COLORS THAT ARE STILL POSSIBLE", 0, 11); m.own.forEach((o, k) => { const x = k % GRID, y = (k / GRID) | 0, c = now.c[o], edge = m.own[k + 1] !== o && x < GRID - 1 || (m.own[k + GRID] !== undefined && m.own[k + GRID] !== o); ctx.fillStyle = edge ? "#0b1020" : c < 0 ? "#273449" : `rgb(${PAINT[c].map((v) => Math.round(v * 0.82)).join()})`; ctx.fillRect(x * g, 20 + y * g, g + 0.4, g + 0.4); });
    m.S.forEach((s, i) => { const x = s[0] * S, y = 20 + s[1] * S; if (now.c[i] >= 0) return; if (!clash[i].length) { write("✕", x, y + 6, RED, "700 18px JetBrains Mono, monospace", "center"); return; } clash[i].forEach((k, j) => { ctx.fillStyle = `rgb(${PAINT[k].join()})`; ctx.beginPath(); ctx.arc(x + (j - (clash[i].length - 1) / 2) * 9, y, 3.4, 0, 7); ctx.fill(); }); }); if (now.i >= 0 && !done) { const s = m.S[now.i]; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(s[0] * S, 20 + s[1] * S, 16, 0, 7); ctx.stroke(); }
    write("COUNTRIES WITH A COLOR, MOVE BY MOVE", 420, 11); const a = window.drawAxes(ctx, [450, 26, W - 8, 180], { x: [0, last], y: [0, N], xTicks: window.niceTicks(0, last, 3), yTicks: [0, 13, 26], xLabel: "moves" }), sk = Math.max(1, Math.floor(last / 1200)), n = (f) => f.c.filter((c) => c >= 0).length; ctx.strokeStyle = MODES[mode].color; ctx.lineWidth = last > 900 ? 1 : 1.8; ctx.beginPath(); for (let i = 0; i <= at; i += sk) ctx.lineTo(a.sx(i), a.sy(n(run.frames[i]))); ctx.lineTo(a.sx(at), a.sy(n(now))); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(at), a.sy(n(now)), 4, 0, 7); ctx.fill();
    write(all.plain.ok ? "COLORS TRIED UNTIL THE MAP WAS FULL" : "COLORS TRIED UNTIL IT WAS PROVEN IMPOSSIBLE", 420, 234); const lg = (v) => Math.log10(Math.max(1, v)), top = Math.max(2, ...Object.values(all).map((v) => lg(v.tries))); Object.entries(MODES).forEach(([k, o], i) => { const y = 246 + i * 44, v = all[k]; write(o.label, 420, y + 10, k === mode ? "#fff" : "#94a3b8", "10px JetBrains Mono, monospace"); ctx.globalAlpha = k === mode ? 1 : 0.5; ctx.fillStyle = o.color; ctx.fillRect(420, y + 16, 210 * lg(v.tries) / top, 14); ctx.globalAlpha = 1; write((v.cut ? "over " : "") + v.tries.toLocaleString("en-US"), 426 + 210 * lg(v.tries) / top, y + 27, "#e2e8f0", "600 11px JetBrains Mono, monospace"); });
    write("each step to the right on these bars is a multiple", 420, 388); if (done) write(run.cut ? "Stopped: too many tries" : run.ok ? `Done with ${K} colors` : `Impossible with ${K} colors`, 420, 412, run.ok ? GREEN : RED, "600 13px JetBrains Mono, monospace");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && done) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "SOLVE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW MAP</DemoButton>
      </div>
      <SegmentedControl label="// STRATEGY" value={mode} onChange={(v) => { setRunning(false); setMode(v); }} options={Object.entries(MODES).map(([value, o]) => ({ value, label: o.label }))} help="Look ahead: take a color back at once if a neighbor has no color left." />
      <Slider label="// COLORS" min={2} max={5} step={1} value={K} onChange={(v) => { setRunning(false); setK(v); }} help="Four colors are always enough for a flat map." />
      <Slider label="// MOVE" min={0} max={last} step={1} value={at} onChange={(v) => { setRunning(false); setStep(v); }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="COLORS TRIED" value={run.tries.toLocaleString("en-US")} accent={MODES[mode].color} />
        <StatReadout label="TAKEN BACK" value={run.back.toLocaleString("en-US")} accent={RED} />
        <StatReadout label="JUST TRYING NEEDS" value={(all.plain.cut ? "over " : "") + all.plain.tries.toLocaleString("en-US")} accent="#94a3b8" />
        <StatReadout label="RESULT" value={run.cut ? "gave up" : run.ok ? "possible" : "impossible"} accent={run.ok ? GREEN : RED} />
      </div>
      <Legend items={Object.values(MODES).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Color a map so that neighbors never look the same. This is a <b>constraint problem</b>:
        there are unknowns (the countries), possible values (the colors) and rules (the
        borders). Timetables, frequencies and registers in a processor are the same problem.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Just try</b> colors one country after the other and goes back when it is stuck.
        </DemoLI>
        <DemoLI>
          <b>Look ahead</b> crosses out colors for the neighbors. If one has none left, it goes
          back at once.
        </DemoLI>
        <DemoLI>
          <b>Hardest country first</b> continues where the fewest colors are left. There, a
          mistake shows up early.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Three colors are often not enough. To <b>prove</b> this, a program must rule out every
        possibility. This is where a good order saves most of the work.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Map coloring is the canonical CSP, and graph coloring underlies real
        problems: register allocation in compilers, exam/timetable scheduling,
        frequency assignment in wireless networks, and Sudoku (a 9-coloring with
        extra constraints). AC-3 is the standard arc-consistency algorithm; combined
        with MRV and least-constraining-value ordering it's the textbook recipe that
        makes backtracking practical on large instances.
      </DemoP>
      <DemoP>
        It's the propagation-heavy sibling of the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/n-queens/`} style={{ color: "#a855f7" }}>N-Queens</a>{" "}
        demo (which used the lighter forward checking), and a complete method like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pathfinding/`} style={{ color: "#a855f7" }}>A* search</a>:
        it will find a coloring if one exists or prove none does. For the hardest
        instances, constraint solvers escalate to conflict-driven clause learning
        (the engine inside modern SAT/SMT solvers), but the assign-propagate-
        backtrack loop you're watching is the foundation under all of it.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Graph Coloring (AC-3)"
      subtitle="Neighbors must differ: how a solver finds or excludes a solution"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each country gets a color that none of its neighbors has.","Small dots are the colors that are still possible. A red cross means that none is left.","The bars show how many colors each strategy had to try."],
  tries: [
    { ask: "Are four colors enough?",
      set: { "// COLORS": 4, "// STRATEGY": "Hardest country first" }, do: ["TO THE END"], after: 600, check: ["RESULT = possible", "TAKEN BACK < 10"],
      see: "26 countries, 26 tries. Not a single color had to be taken back.",
      why: "It always continues where the fewest colors are left. So no country is surprised at the end." },
    { ask: "What if the order is bad?",
      set: { "// COLORS": 4, "// STRATEGY": "Just try" }, do: ["TO THE END"], after: 600, check: ["COLORS TRIED > 1000"],
      see: "The same map takes thousands of tries. The curve goes up and down for a long time.",
      why: "An early wrong color is noticed only much later. Until then, everything in between is tried in vain." },
    { ask: "Can it be done with three?",
      set: { "// COLORS": 3, "// STRATEGY": "Hardest country first" }, do: ["TO THE END"], after: 600, check: ["RESULT = impossible", "JUST TRYING NEEDS > 10000"],
      see: "No, and this is proven after 45 tries. Simple trying needs 48,396 for the same proof.",
      why: "To exclude a solution, every branch must fail. A good order makes the branches short." },
  ],
  math: [String.raw`\text{Find } c: V \to \{1, \dots, k\} \;\text{ with }\; c(u) \ne c(v) \;\text{ for every border } (u, v)`, "V are the countries. For k = 2 this is easy, for k = 3 it is already NP-complete."],
  trap: "Thinking that greedy coloring fails often because the problem is hard. Often only the order is bad. Try the countries with the most neighbors first.",
  say: "Name the three tools: forward checking or arc consistency (AC-3) for propagation, minimum remaining values for the choice of the variable, and least constraining value for the choice of the color.",
};

window.mountDemo(<GraphColoringDemo />);
