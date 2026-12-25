// demos/mcts.jsx — Monte-Carlo Tree Search, simulation by simulation.
// Real UCT, real rollouts. The "game" is a small toy: at each node you
// pick from 2-3 children; leaves at depth 4 have a random fixed value in
// [0, 1] sampled when the demo loads, and the rollout's "policy" is just
// to descend uniformly at random until it hits a leaf.
//
// Press STEP and watch the four MCTS phases play out on the tree:
//   1. SELECT  — descend by UCB1 from root to a non-fully-expanded node.
//   2. EXPAND  — add one new child of that node.
//   3. ROLLOUT — random rollout from the new child to a leaf.
//   4. BACKUP  — push the leaf value up to root, incrementing N + W on
//                every visited node.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 474, TREE = 342;
const PHASES = ["SELECT", "EXPAND", "ROLLOUT", "BACKUP"], PC = ["#fbbf24", "#c084fc", "#34d399", "#60a5fa"];

// A small game with one player: three or four moves deep, and every ending has a value between 0 and 1.
function buildTree(seed) {
  const r = window.repeatableRandom(seed); let id = 0;
  const make = (d, parent) => { const n = { id: id++, d, parent, kids: [], N: 0, S: 0, leaf: null }; if (d === 4) n.leaf = Math.round(r() * 100) / 100; else { const k = d === 0 ? 3 : 2 + (r() < 0.5 ? 1 : 0); for (let i = 0; i < k; i++) n.kids.push(make(d + 1, n)); } return n; };
  const root = make(0, null), rows = [[], [], [], [], []]; (function walk(n) { rows[n.d].push(n); n.kids.forEach(walk); })(root);
  rows[4].forEach((n, i) => { n.x = (i + 0.5) / rows[4].length * W; n.y = TREE - 34; }); for (let d = 3; d >= 0; d--) for (const n of rows[d]) { n.x = n.kids.reduce((s, c) => s + c.x, 0) / n.kids.length; n.y = 44 + d * (TREE - 88) / 4; }
  const top = (n) => (n.leaf != null ? n.leaf : (n.top = Math.max(...n.kids.map(top)))); top(root); rows[4].forEach((n) => { n.top = n.leaf; });
  return { root, all: rows.flat(), n: 0 };
}
// what one round is going to do. Nothing is counted yet.
function plan(tree, c, r) {
  let n = tree.root; const path = [n];
  while (n.leaf == null) { const open = n.kids.filter((k) => !k.N); if (open.length) { n = open[(r() * open.length) | 0]; path.push(n); break; } let b = null, bv = -1; for (const k of n.kids) { const v = k.S / k.N + c * Math.sqrt(Math.log(n.N) / k.N); if (v > bv) { bv = v; b = k; } } n = b; path.push(n); }
  const roll = [n]; while (n.leaf == null) { n = n.kids[(r() * n.kids.length) | 0]; roll.push(n); }
  return { path, fresh: path[path.length - 1], roll, value: n.leaf };
}
const count = (tree, p) => { for (const n of p.path) { n.N++; n.S += p.value; } tree.n++; };

function MCTSDemo() {
  const canvasRef = _useRef(null), T = _useRef(null), rnd = _useRef(null), job = _useRef(null);
  const [seed, setSeed] = _useState(7);
  const [c, setC] = _useState(1);
  const [phase, setPhase] = _useState(-1);
  const [, setTick] = _useState(0);
  if (!T.current || T.current.seed !== seed) { T.current = buildTree(seed); T.current.seed = seed; rnd.current = window.repeatableRandom(seed + 50); job.current = null; }
  const tree = T.current, kids = tree.root.kids, chosen = tree.n ? kids.reduce((a, b) => (b.N > a.N ? b : a)) : null, best = kids.reduce((a, b) => (b.top > a.top ? b : a)), name = (n) => "ABC"[kids.indexOf(n)];

  const next = () => { const p = phase >= 3 || phase < 0 || !job.current ? 0 : phase + 1; if (p === 0) job.current = plan(tree, c, rnd.current); if (p === 3) count(tree, job.current); setPhase(p); setTick((v) => v + 1); };
  const many = (n) => { if (job.current && phase >= 0 && phase < 3) count(tree, job.current); for (let i = 0; i < n; i++) { job.current = plan(tree, c, rnd.current); count(tree, job.current); } setPhase(3); setTick((v) => v + 1); };
  const reset = () => { T.current = null; setPhase(-1); setTick((v) => v + 1); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, col = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "middle"; ctx.fillText(t, x, y); };
    PHASES.forEach((p, i) => { const on = phase === i; ctx.fillStyle = on ? PC[i] : "rgba(148,163,184,0.12)"; ctx.beginPath(); ctx.roundRect(i * 88, 0, 82, 18, 4); ctx.fill(); write(`${i + 1} ${p}`, i * 88 + 41, 9.5, on ? "#0a1022" : "#94a3b8", (on ? "600 " : "") + "10px JetBrains Mono, monospace", "center"); });
    const j = job.current, line = (a, b, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }, chain = (l, col, w) => l.forEach((n, i) => i && line(l[i - 1], n, col, w));
    for (const n of tree.all) for (const k of n.kids) line(n, k, k.N ? `rgba(148,163,184,${0.3 + 0.5 * Math.min(1, k.N / tree.n * 2)})` : "rgba(148,163,184,0.14)", k.N ? 1 + 7 * k.N / tree.n : 1);
    if (j && phase >= 0) { const old = j.path.slice(0, -1); if (phase === 0) chain(j.path.length > 1 && !j.fresh.N ? old : j.path, PC[0], 3.4); if (phase === 1) { chain(old, "rgba(251,191,36,0.5)", 2.4); line(j.fresh.parent, j.fresh, PC[1], 3.6); } if (phase === 2) chain(j.roll, PC[2], 3); if (phase === 3) chain(j.path, PC[3], 3.4); }
    for (const n of tree.all) {
      const on = n.N > 0, r = n.leaf != null ? 5 : on ? 9 + 9 * Math.sqrt(n.N / Math.max(1, tree.n)) : 4, avg = on ? n.S / n.N : 0;
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 7); ctx.fillStyle = on ? `rgb(${Math.round(20 + 30 * avg)},${Math.round(40 + 130 * avg)},${Math.round(70 + 60 * avg)})` : "#0f172a"; ctx.fill(); ctx.strokeStyle = j && phase >= 1 && n === j.fresh ? PC[1] : on ? "#cbd5e1" : "rgba(148,163,184,0.3)"; ctx.lineWidth = j && phase >= 1 && n === j.fresh ? 3 : 1.2; ctx.stroke();
      if (n.leaf != null) { ctx.save(); ctx.translate(n.x, n.y + 26); ctx.rotate(-Math.PI / 2); write(n.leaf.toFixed(2), 0, 0, n.leaf === tree.root.top ? "#34d399" : on ? "#cbd5e1" : "#64748b", (n.leaf === tree.root.top ? "600 " : "") + "10px JetBrains Mono, monospace", "center"); ctx.restore(); }
      else if (on) { write(n.N, n.x, n.y + 0.5, "#fff", "600 10px JetBrains Mono, monospace", "center"); write(avg.toFixed(2), n.x + r + 4, n.y, "#93c5fd"); }
      if (n.d === 1) write("move " + name(n), n.x + (n.x < W / 2 ? -r - 8 : 0), n.y - r - 9, n === chosen ? "#fbbf24" : "#cbd5e1", "600 11px JetBrains Mono, monospace", "center");
    }
    // the decision
    write("THE THREE POSSIBLE MOVES: WHERE THE ROUNDS WENT", 0, TREE + 22); kids.forEach((n, i) => { const y = TREE + 40 + i * 30, f = tree.n ? n.N / tree.n : 0, x0 = 64; write("move " + name(n), 0, y + 10, n === chosen ? "#fbbf24" : "#cbd5e1", "600 11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(x0, y, 330, 20); ctx.fillStyle = n === chosen ? "#fbbf24" : "#60a5fa"; ctx.fillRect(x0, y, 330 * f, 20); write(`${n.N} ${n.N === 1 ? "visit" : "visits"}, average ${n.N ? (n.S / n.N).toFixed(2) : "?"}, best ending ${n.top.toFixed(2)}`, x0 + 342, y + 10, n === best ? "#34d399" : "#94a3b8", "11px JetBrains Mono, monospace"); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={next} primary>NEXT PHASE</DemoButton>
        <DemoButton onClick={() => many(1)}>1 ROUND</DemoButton>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => many(30)}>30 ROUNDS</DemoButton>
        <DemoButton onClick={() => many(500)}>500 ROUNDS</DemoButton>
        <DemoButton onClick={reset} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// EXPLORATION C" min={0} max={3} step={0.1} value={c} onChange={setC} help="Weight of the bonus for branches that were visited rarely. 1.4 is the value from the theory." />
      <Slider label="// GAME" min={1} max={40} value={seed} onChange={(v) => { setSeed(v); setPhase(-1); }} tone="violet" help="Forty different trees." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ROUNDS" value={tree.n} />
        <StatReadout label="CHOSEN MOVE" value={chosen ? name(chosen) : "—"} accent="#fbbf24" />
        <StatReadout label="BEST MOVE" value={name(best)} accent="#34d399" />
        <StatReadout label="VISITS TO THE BEST MOVE" value={tree.n ? Math.round(100 * best.N / tree.n) + "%" : "—"} accent="#34d399" />
      </div>
      <Legend items={PHASES.map((p, i) => ({ color: PC[i], label: p.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Most games have too many positions to try them all. <b>Monte Carlo tree search</b>{" "}
        tries some of them at random and looks more closely where it goes well. One round has
        four phases:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b style={{ color: "#fbbf24" }}>Select</b>: walk down from the top. At every fork
          take the branch with the best mix of high average and few visits.
        </DemoLI>
        <DemoLI>
          <b style={{ color: "#c084fc" }}>Expand</b> a branch that was never visited, then{" "}
          <b style={{ color: "#34d399" }}>roll out</b>: play to the end with random moves.
        </DemoLI>
        <DemoLI>
          <b style={{ color: "#60a5fa" }}>Back up</b>: write the result into all nodes on the
          way back to the top.
        </DemoLI>
      </DemoUL>
      <DemoP>
        At the end the move with the <b>most visits</b> is played, not the one with the
        highest average. A high average can come from two lucky rounds. Many visits cannot.
      </DemoP>
      <DemoP>
        This game has only one player. With two players, each side selects the branch that is
        best for itself.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the search that powered <b>AlphaGo</b>, and, scaled with a learned
        policy and value net, <b>AlphaZero</b> and <b>MuZero</b>. It also shows up in
        three other places:
      </DemoP>
      <DemoUL>
        <DemoLI>Every strong Go program of the modern era.</DemoLI>
        <DemoLI>Robotics planning, as a key building block.</DemoLI>
        <DemoLI>
          The "tree of thoughts" prompting pattern in LLMs, treating a partial
          reasoning trace as a tree node and expanding and backing up as you go.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The deep idea is the exploration-against-exploitation balance baked into
        UCB1, the same idea you saw in the multi-armed bandit demo, now applied
        recursively to a tree. Any time you can simulate forward cheaply and you want
        anytime search that improves with more time, MCTS is a strong starting point.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="MCTS Tree Search"
      subtitle="Too many ways to try them all? Try some at random, and look more closely where it went well."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The tree shows all ways a small game can go. The green number at the bottom is the best possible ending. Circles show the number of visits, blue numbers the average result.",
  tries: [
    { ask: "Search for 30 rounds. Is the most visited move the right one?",
      set: { "// GAME": 7, "// EXPLORATION C": 1 }, do: ["RESET", "30 ROUNDS"], after: 300, check: ["CHOSEN MOVE = C", "BEST MOVE = B"],
      see: "No. It prefers C, but the best ending is below B.",
      why: "After 30 rounds the averages come mostly from random play. The good ending of B is still hidden among bad ones." },
    { ask: "Add 500 rounds.",
      set: { "// GAME": 7, "// EXPLORATION C": 1 }, do: ["RESET", "30 ROUNDS", "500 ROUNDS"], after: 300, check: ["CHOSEN MOVE = B", "VISITS TO THE BEST MOVE > 50%"],
      see: "Now B has most of the visits, and a thick line leads to the green ending.",
      why: "The more often a branch is visited, the more its average reflects good play instead of random play." },
    { ask: "Switch exploration off in game 8.",
      set: { "// GAME": 8, "// EXPLORATION C": 0 }, do: ["RESET", "500 ROUNDS"], after: 300, check: ["VISITS TO THE BEST MOVE < 10%"],
      see: "It stays in one branch and hardly looks at the best move.",
      why: "One bad random game was enough to write it off. Set C to 1 and it finds the right move." },
  ],
  math: [String.raw`\text{UCT}=\frac{W_i}{N_i}+c\sqrt{\frac{\ln N}{N_i}}`, "Average result of the branch plus a bonus. The bonus grows when others are visited and shrinks when this one is."],
  trap: "Playing the move with the highest average. It may rest on two visits. Take the move with the most visits.",
  say: "MCTS builds the search tree where it seems promising: select by UCT, expand, evaluate, back up. It needs only the rules, not an evaluation function, and can be stopped at any time. AlphaZero replaces the random rollout with a value network and guides the selection with a policy network. The same idea is used for reasoning steps of language models.",
};

window.mountDemo(<MCTSDemo />);
