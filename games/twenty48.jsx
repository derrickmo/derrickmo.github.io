// games/twenty48.jsx — play 2048 (arrow keys / buttons) with an expectimax AI that
// can suggest the best move or take over and autoplay. Real game + real search.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, DemoButton, StatReadout, ControlGroup, Toggle,
} = window;

const N = 4;
const empty = () => Array.from({ length: N }, () => new Array(N).fill(0));
const clone = (g) => g.map(r => r.slice());
const transpose = (g) => g[0].map((_, c) => g.map(r => r[c]));
const reverse = (g) => g.map(r => r.slice().reverse());

function moveLeftRow(row) {
  const xs = row.filter(v => v), out = []; let gained = 0;
  for (let i = 0; i < xs.length; i++) { if (xs[i] === xs[i + 1]) { out.push(xs[i] * 2); gained += xs[i] * 2; i++; } else out.push(xs[i]); }
  while (out.length < N) out.push(0);
  return { row: out, gained };
}
function moveLeft(g) {
  let gained = 0, moved = false;
  const ng = g.map(row => { const r = moveLeftRow(row); gained += r.gained; if (r.row.some((v, i) => v !== row[i])) moved = true; return r.row; });
  return { grid: ng, gained, moved };
}
function move(g, dir) {
  if (dir === "left") return moveLeft(g);
  if (dir === "right") { const r = moveLeft(reverse(g)); return { grid: reverse(r.grid), gained: r.gained, moved: r.moved }; }
  if (dir === "up") { const r = moveLeft(transpose(g)); return { grid: transpose(r.grid), gained: r.gained, moved: r.moved }; }
  const r = moveLeft(reverse(transpose(g))); return { grid: transpose(reverse(r.grid)), gained: r.gained, moved: r.moved };
}
const DIRS = ["left", "up", "right", "down"];
function empties(g) { const e = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (g[r][c] === 0) e.push([r, c]); return e; }
function spawn(g) { const e = empties(g); if (!e.length) return; const [r, c] = e[(Math.random() * e.length) | 0]; g[r][c] = Math.random() < 0.9 ? 2 : 4; }
function anyMoves(g) { return DIRS.some(d => move(g, d).moved); }

const WEIGHT = [[16, 15, 14, 13], [9, 10, 11, 12], [8, 7, 6, 5], [1, 2, 3, 4]];
function evalGrid(g) { let s = 0, e = 0; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { s += WEIGHT[r][c] * g[r][c]; if (g[r][c] === 0) e++; } return s + e * 800; }
function expectimax(g, depth, chance) {
  if (depth <= 0) return evalGrid(g);
  if (!chance) {
    let best = -Infinity;
    for (const d of DIRS) { const m = move(g, d); if (m.moved) best = Math.max(best, expectimax(m.grid, depth, true)); }
    return best === -Infinity ? evalGrid(g) : best;
  }
  const e = empties(g); if (!e.length) return evalGrid(g);
  const sample = e.length > 6 ? e.filter((_, i) => i % 2 === 0) : e;
  let s = 0;
  for (const [r, c] of sample) for (const [v, p] of [[2, 0.9], [4, 0.1]]) { const ng = clone(g); ng[r][c] = v; s += p * expectimax(ng, depth - 1, false); }
  return s / sample.length;
}
// The expected value of each direction, or null if nothing moves.
const values = (g) => DIRS.map((d) => { const m = move(g, d); return m.moved ? expectimax(m.grid, 3, true) : null; });
function bestMove(g) { let best = null, bs = -Infinity; for (const d of DIRS) { const m = move(g, d); if (!m.moved) continue; const sc = expectimax(m.grid, 3, true); if (sc > bs) { bs = sc; best = d; } } return best; }

const COLORS = { 0: "rgba(13,24,52,0.5)", 2: "#1e3a8a", 4: "#1d4ed8", 8: "#3b82f6", 16: "#60a5fa", 32: "#7c3aed", 64: "#a855f7", 128: "#c084fc", 256: "#d8b4fe", 512: "#fbbf24", 1024: "#f59e0b", 2048: "#f97316" };
const colorFor = (v) => COLORS[v] || "#fb7185";

function Game2048() {
  const gridRef = _useRef(empty());
  const scoreRef = _useRef(0);
  const bestRef = _useRef(0);
  const autoRef = _useRef(null);
  const [, force] = _useState(0);
  const [score, setScore] = _useState(0);
  const [best, setBest] = _useState(0);
  const [auto, setAuto] = _useState(false);
  const [hint, setHint] = _useState(null);
  const [show, setShow] = _useState(false);
  const swipe = _useRef(null);
  const render = () => force(x => x + 1);

  function start() { const g = empty(); spawn(g); spawn(g); gridRef.current = g; scoreRef.current = 0; setScore(0); setHint(null); render(); }
  function doMove(dir) {
    if (!dir) return;
    const m = move(gridRef.current, dir); if (!m.moved) return;
    spawn(m.grid); gridRef.current = m.grid;
    scoreRef.current += m.gained; setScore(scoreRef.current);
    if (scoreRef.current > bestRef.current) { bestRef.current = scoreRef.current; setBest(bestRef.current); }
    setHint(null); render();
  }
  function stopAuto() { if (autoRef.current) { clearInterval(autoRef.current); autoRef.current = null; } setAuto(false); }
  function toggleAuto() {
    if (autoRef.current) { stopAuto(); return; }
    setAuto(true);
    autoRef.current = setInterval(() => { if (!anyMoves(gridRef.current)) { stopAuto(); return; } doMove(bestMove(gridRef.current)); }, 130);
  }

  _useEffect(() => {
    start();
    const onKey = (e) => { const map = { ArrowLeft: "left", ArrowUp: "up", ArrowRight: "right", ArrowDown: "down" }; if (map[e.code]) { e.preventDefault(); doMove(map[e.code]); } };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); stopAuto(); };
  }, []);

  const g = gridRef.current;
  const over = !anyMoves(g);
  const vals = show && !over ? values(g) : null, real = vals ? vals.filter((v) => v !== null) : [], hi = Math.max(...real), lo = Math.min(...real);
  const won = g.some(r => r.some(v => v >= 2048));

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div className="t-mono" style={{ textAlign: "center", color: won ? "#fbbf24" : over ? "#f87171" : "var(--blue-lt)", fontSize: 14 }}>
        {won ? "2048! keep going" : over ? "No moves left. Game over." : hint ? `AI suggests: ${hint.toUpperCase()}` : "Use the arrow keys, swipe, or press the buttons."}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${N}, min(84px, 18.5vw))`, gridAutoRows: "min(84px, 18.5vw)", gap: 8, padding: 10, touchAction: "none", background: "rgba(13,24,52,0.6)", border: "1px solid var(--border)", borderRadius: 10 }}
        onPointerDown={(e) => { swipe.current = [e.clientX, e.clientY]; }}
        onPointerUp={(e) => { if (!swipe.current) return; const dx = e.clientX - swipe.current[0], dy = e.clientY - swipe.current[1]; swipe.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"); }}>
        {g.flatMap((row, r) => row.map((v, c) => (
          <div key={`${r}-${c}`} style={{ display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 6, background: colorFor(v), color: v >= 512 ? "#1a1003" : "#e0e7ff", fontFamily: "var(--f-display)", fontWeight: 700, fontSize: v >= 1024 ? 22 : 30 }}>
            {v || ""}
          </div>
        )))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 44px)", gridTemplateRows: "repeat(2, 36px)", gap: 6 }}>
        <span /><DemoButton onClick={() => doMove("up")}>↑</DemoButton><span />
        <DemoButton onClick={() => doMove("left")}>←</DemoButton><DemoButton onClick={() => doMove("down")}>↓</DemoButton><DemoButton onClick={() => doMove("right")}>→</DemoButton>
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="SCORE" value={score} accent="#60a5fa" />
        <StatReadout label="BEST" value={best} accent="#fbbf24" />
        <StatReadout label="LARGEST TILE" value={Math.max(...g.flat())} accent="#c084fc" />
        <StatReadout label="EMPTY FIELDS" value={empties(g).length} accent="#34d399" />
      </div>
      <DemoButton onClick={() => setHint(bestMove(gridRef.current))} primary>AI: SUGGEST MOVE</DemoButton>
      <DemoButton onClick={toggleAuto} tone="violet">{auto ? "STOP AUTOPLAY" : "AI: AUTOPLAY"}</DemoButton>
      <DemoButton onClick={() => { stopAuto(); start(); }}>NEW GAME</DemoButton>
      <Toggle label="// SHOW THE VALUE OF EACH MOVE" value={show} onChange={setShow} tone="violet" help="The average result over all new tiles that may appear, looking three rounds ahead." />
      {vals && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {DIRS.map((d, i) => (
            <div key={d} style={{ display: "grid", gridTemplateColumns: "48px 1fr 64px", gap: 8, alignItems: "center" }}>
              <span className="t-mono-s" style={{ fontSize: 11, color: "var(--muted)" }}>{d}</span>
              <span style={{ height: 12, borderRadius: 3, background: "rgba(148,163,184,0.10)" }}><span style={{ display: "block", height: 12, borderRadius: 3, width: (vals[i] === null ? 0 : hi === lo ? 100 : 12 + 88 * (vals[i] - lo) / (hi - lo)) + "%", background: vals[i] === hi ? "#34d399" : "#64748b" }} /></span>
              <span className="t-mono-s" style={{ fontSize: 11, color: "var(--white)", textAlign: "right" }}>{vals[i] === null ? "blocked" : Math.round(vals[i]).toLocaleString("en-US")}</span>
            </div>
          ))}
        </div>
      )}
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        2048 is not adversarial. There is no opponent, just the <i>random</i> 2 or 4
        that appears after each move. So the AI uses <b>expectimax</b>, minimax's
        cousin for chance.
      </DemoP>
      <DemoUL>
        <DemoLI>At your turn it takes the best move.</DemoLI>
        <DemoLI>
          At the random tile's turn it averages over every place a 2 or 4 could land,
          weighted 90/10.
        </DemoLI>
        <DemoLI>
          It searches a few moves deep and scores each resulting board with a heuristic
          that rewards empty cells and keeping big tiles pinned to one corner.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Hit <b>Suggest</b> for a single hint, or <b>Autoplay</b> and watch it grind.
        The corner strategy emerges on its own because the heuristic rewards it. The
        same expectimax idea shows up anywhere you are optimizing against chance rather
        than a hostile player: backgammon, slot-style games, and risk-aware planning.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        2048 is a single-agent decision problem against chance, so it calls for{" "}
        <b>expectimax</b>, the minimax variant that, instead of a hostile opponent, averages
        over random outcomes (here the 90/10 spawn of a 2 or 4). That "max over my actions,
        expectation over the world's randomness" structure is the same one behind backgammon
        engines and the Bellman expectation used throughout decision-making under
        uncertainty.
      </DemoP>
      <DemoP>
        The corner-hoarding strategy you watch the bot adopt is not a fixed rule. It follows from a
        heuristic that gives points for empty cells and for large tiles near one corner. That's a small
        lesson in <b>reward/heuristic design</b>: shape the evaluation well and sophisticated
        behavior falls out of plain search, the same principle and the same reward-hacking risk, that governs reinforcement-learning agents.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · EXPECTIMAX" title="2048 + AI Assist"
      subtitle="Here the opponent is chance. The AI does not fear the worst case, it computes the average."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Push equal tiles together to double them. Use the arrow keys, swipe, or press the buttons. After each move a new tile appears at a random place: a 2 in nine of ten cases, otherwise a 4.",
  tries: [
    { ask: "How far does the AI get?",
      set: {  }, do: ["NEW GAME", "AI: AUTOPLAY"], after: 9000, check: ["LARGEST TILE > 30"],
      see: "The largest tile stays in one corner, and the others line up next to it. Let it run for a few minutes.",
      why: "Nobody taught it the corner as a rule. The estimate gives more points to large tiles there, and the search does the rest." },
    { ask: "How clear is each decision?",
      set: { "// SHOW THE VALUE OF EACH MOVE": true }, do: ["NEW GAME", "AI: SUGGEST MOVE"], after: 600, check: ["EMPTY FIELDS > 11"],
      see: "Two directions are often almost equal at the beginning. Later one is far better.",
      why: "Each value is an average over all places where a new tile may appear. In a crowded field, one wrong move may end the game." },
    { ask: "Can you do better than chance?",
      set: { "// SHOW THE VALUE OF EACH MOVE": false }, do: ["NEW GAME"], after: 300, check: ["SCORE = 0"],
      see: "Play without help. Then switch on the values and see where you and the AI disagree.",
      why: "People usually like a big merge now. The AI prefers empty fields, because they keep more options open." },
  ],
  math: [String.raw`v(s) = \max_a \sum_{s'} P(s' \mid s, a)\, v(s')`, "In your turn, take the best direction a. In the turn of chance, take the average over all new tiles, weighted with their probability P. This is expectimax."],
  trap: "Using minimax here. It would assume that the new tile always appears at the worst place, and so it would play far too carefully.",
  say: "Expectimax replaces the minimizing player by a chance node that takes the expected value. Pruning is much harder than in minimax, because an average needs all its parts. So the depth is limited, and the evaluation function matters more: free cells, ordered rows and the largest tile in a corner.",
};

window.mountDemo(<Game2048 />);
