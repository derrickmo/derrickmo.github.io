// games/connect-four.jsx — you (blue) vs a real minimax + alpha-beta engine
// (violet). Depth = difficulty. Heuristic scores 4-cell windows + center control.

const { useRef: _useRef, useState: _useState, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  SegmentedControl, Toggle, DemoButton, StatReadout, ControlGroup,
} = window;

const ROWS = 6, COLS = 7, HUMAN = 1, AI = 2;
const emptyBoard = () => Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
const clone = (b) => b.map(r => r.slice());
const validCols = (b) => { const v = []; for (let c = 0; c < COLS; c++) if (b[0][c] === 0) v.push(c); return v; };
function drop(b, c, p) { for (let r = ROWS - 1; r >= 0; r--) if (b[r][c] === 0) { b[r][c] = p; return r; } return -1; }

const WINDOWS = (() => {
  const w = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (c + 3 < COLS) w.push([[r, c], [r, c + 1], [r, c + 2], [r, c + 3]]);
    if (r + 3 < ROWS) w.push([[r, c], [r + 1, c], [r + 2, c], [r + 3, c]]);
    if (r + 3 < ROWS && c + 3 < COLS) w.push([[r, c], [r + 1, c + 1], [r + 2, c + 2], [r + 3, c + 3]]);
    if (r + 3 < ROWS && c - 3 >= 0) w.push([[r, c], [r + 1, c - 1], [r + 2, c - 2], [r + 3, c - 3]]);
  }
  return w;
})();
function winner(b) {
  for (const win of WINDOWS) { const v = b[win[0][0]][win[0][1]]; if (v && win.every(([r, c]) => b[r][c] === v)) return v; }
  return 0;
}
function heuristic(b) {
  let s = 0;
  for (let r = 0; r < ROWS; r++) if (b[r][3] === AI) s += 3; else if (b[r][3] === HUMAN) s -= 3;
  for (const win of WINDOWS) {
    let ai = 0, hu = 0, e = 0;
    for (const [r, c] of win) { const v = b[r][c]; if (v === AI) ai++; else if (v === HUMAN) hu++; else e++; }
    if (ai === 4) s += 1000; else if (ai === 3 && e === 1) s += 8; else if (ai === 2 && e === 2) s += 2;
    if (hu === 4) s -= 1000; else if (hu === 3 && e === 1) s -= 10; else if (hu === 2 && e === 2) s -= 2;
  }
  return s;
}
const ORDER = [3, 2, 4, 1, 5, 0, 6];
let checked = 0, pruning = true;   // how many positions the last search has looked at
function minimax(b, depth, alpha, beta, maxing) {
  checked++;
  const w = winner(b);
  if (w === AI) return { score: 1e6 + depth };
  if (w === HUMAN) return { score: -1e6 - depth };
  const valid = ORDER.filter(c => b[0][c] === 0);
  if (valid.length === 0) return { score: 0 };
  if (depth === 0) return { score: heuristic(b) };
  let best = { score: maxing ? -Infinity : Infinity, col: valid[0] };
  for (const c of valid) {
    const nb = clone(b); drop(nb, c, maxing ? AI : HUMAN);
    const r = minimax(nb, depth - 1, alpha, beta, !maxing);
    if (maxing) { if (r.score > best.score) best = { score: r.score, col: c }; alpha = Math.max(alpha, r.score); }
    else { if (r.score < best.score) best = { score: r.score, col: c }; beta = Math.min(beta, r.score); }
    if (alpha >= beta && pruning) break;
  }
  return best;
}

function ConnectFourDemo() {
  const [board, setBoard] = _useState(emptyBoard());
  const [diff, setDiff] = _useState("hard");
  const [aiStarts, setAiStarts] = _useState(false);
  const [tally, setTally] = _useState({ w: 0, l: 0, d: 0 });
  const [show, setShow] = _useState(false);
  const [cut, setCut] = _useState(true);
  const [last, setLast] = _useState(null);   // where the AI has just played, and how many positions it checked
  const lockRef = _useRef(false);
  const depth = diff === "easy" ? 2 : diff === "hard" ? 4 : 6;
  const w = winner(board);
  const over = w !== 0 || validCols(board).length === 0;
  const line = w ? WINDOWS.find((win) => win.every(([r, k]) => board[r][k] === w)) : [];
  const mine = !over && board.flat().filter(Boolean).length % 2 === (aiStarts ? 1 : 0);
  // What each column is worth for you, seen as deep as the AI looks. Positive is good for you.
  const value = _useMemo(() => (show && mine ? board[0].map((v, k) => { if (v) return null; const b = clone(board); drop(b, k, HUMAN); return -minimax(b, depth - 1, -Infinity, Infinity, true).score; }) : null), [show, mine, board, depth]), top = value ? Math.max(...value.filter((v) => v !== null)) : 0;
  const status = w === HUMAN ? "You win!" : w === AI ? "AI wins." : over ? "Draw." : "Drop a disc.";

  function finish(b) { const ww = winner(b); if (ww === HUMAN) setTally(t => ({ ...t, w: t.w + 1 })); else if (ww === AI) setTally(t => ({ ...t, l: t.l + 1 })); else if (validCols(b).length === 0) setTally(t => ({ ...t, d: t.d + 1 })); }
  function aiPlay(b) {
    checked = 0; pruning = cut; const col = minimax(b, depth, -Infinity, Infinity, true).col; pruning = true;
    if (col != null) setLast({ r: drop(b, col, AI), c: col, checked });
    setBoard(clone(b)); lockRef.current = false;
    if (winner(b) || validCols(b).length === 0) finish(b);
  }
  function playCol(c) {
    if (lockRef.current || over || board[0][c] !== 0) return;
    const b = clone(board); drop(b, c, HUMAN); setBoard(b);
    if (winner(b) || validCols(b).length === 0) { finish(b); return; }
    lockRef.current = true; setTimeout(() => aiPlay(b), 260);
  }
  function reset(aiFirst) { const b = emptyBoard(); lockRef.current = false; setLast(null); setBoard(b); if (aiFirst) { lockRef.current = true; setTimeout(() => aiPlay(b), 120); } }

  const cell = (v) => v === HUMAN ? "#60a5fa" : v === AI ? "#c084fc" : "rgba(5,8,22,0.7)";
  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <div className="t-mono" style={{ color: over ? (w === HUMAN ? "#34d399" : w === AI ? "#c084fc" : "var(--muted)") : "var(--blue-lt)", fontSize: 15 }}>{status}</div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${COLS}, 1fr)`, gap: 6, padding: 12, background: "rgba(13,24,52,0.6)", border: "1px solid var(--border)", borderRadius: 10 }}>
        {Array.from({ length: COLS }).map((_, c) => (
          <button key={c} onClick={() => playCol(c)} disabled={over || lockRef.current || board[0][c] !== 0}
            style={{ display: "flex", flexDirection: "column", gap: 6, background: "transparent", border: "none", padding: 0, cursor: (over || board[0][c] !== 0) ? "default" : "pointer" }}
            onMouseEnter={e => { if (!over && board[0][c] === 0 && !lockRef.current) e.currentTarget.style.opacity = 0.8; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = 1; }}>
            {value && <span className="t-mono-s" style={{ fontSize: 11, fontWeight: 600, height: 14, color: value[c] === null ? "transparent" : value[c] > 1e5 ? "#34d399" : value[c] < -1e5 ? "#f87171" : value[c] === top ? "#e2e8f0" : "#94a3b8" }}>{value[c] === null ? "·" : value[c] > 1e5 ? "win" : value[c] < -1e5 ? "lose" : (value[c] > 0 ? "+" : value[c] < 0 ? "−" : "") + Math.abs(value[c])}</span>}
            {Array.from({ length: ROWS }).map((__, r) => (
              <span key={r} style={{ width: "min(44px, 9.5vw)", height: "min(44px, 9.5vw)", borderRadius: 999, background: cell(board[r][c]), border: "1px solid rgba(96,165,250,0.25)", display: "block", boxSizing: "border-box", boxShadow: line.some(([x, y]) => x === r && y === c) ? "0 0 0 3px #34d399" : last && last.r === r && last.c === c ? "0 0 0 2px #fff" : "none" }} />
            ))}
          </button>
        ))}
      </div>
      <DemoButton onClick={() => reset(aiStarts)} primary>NEW GAME</DemoButton>
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DIFFICULTY" value={diff} onChange={setDiff}
        options={[{ value: "easy", label: "Easy" }, { value: "hard", label: "Hard" }, { value: "expert", label: "Expert" }]}
        help="Search depth in plies (Easy 2, Hard 4, Expert 6). Deeper look-ahead spots forced wins and threats further out, but costs more time per move." />
      <Toggle label="// AI MOVES FIRST" checked={aiStarts} onChange={v => { setAiStarts(v); reset(v); }} tone="violet"
        help="Let the AI open in the center column, a known first-player advantage (Connect Four is a first-player win with perfect play)." />
      <Toggle label="// SHOW WHAT EACH COLUMN IS WORTH" value={show} onChange={setShow} help="The value for you, seen as many moves ahead as the AI looks." />
      <Toggle label="// SKIP HOPELESS BRANCHES" value={cut} onChange={setCut} tone="violet" help="Alpha-beta pruning. The AI plays the same moves without it, only more slowly." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOU" value={tally.w} accent="#60a5fa" />
        <StatReadout label="DRAWS" value={tally.d} />
        <StatReadout label="AI" value={tally.l} accent="#c084fc" />
        <StatReadout label="POSITIONS CHECKED" value={last ? last.checked.toLocaleString("en-US") : "—"} accent="#fbbf24" />
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The AI here plays <b>minimax with alpha-beta pruning</b>. It builds the game
        tree a few moves deep, assumes you will always answer with your best reply, and
        picks the column that maximizes its worst-case outcome.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Unlike tic-tac-toe, the tree is far too big to search to the end, so it stops
          at a fixed <b>depth</b>.
        </DemoLI>
        <DemoLI>
          It <i>estimates</i> the leftover positions with a heuristic, scoring every
          4-in-a-row window by who is closer to completing it, plus a bonus for the
          center column.
        </DemoLI>
        <DemoLI>
          <b>Alpha-beta</b> is the speed trick. Once a branch is proven worse than one
          already found it is abandoned unsearched, which with good move ordering,
          here center-out, lets the same depth run far faster.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Crank the difficulty to <b>Expert</b> and you are facing a 6-ply look-ahead
        that rarely misses a forced win or an open three. This is the exact family of
        algorithms behind classic chess and checkers engines.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Connect Four is the step up from tic-tac-toe where the game tree is too large to
        solve live, so it shows the two pillars of real game engines: a depth-limited search
        plus a hand-crafted <b>evaluation function</b> that scores non-terminal positions
        (here, who's closer to four-in-a-row, plus center control). Every classic chess and
        checkers engine is this same recipe run deeper.
      </DemoP>
      <DemoP>
        <b>Alpha-beta pruning</b> is the workhorse optimization on display. Proving a branch is worse than one already found lets you skip it entirely, and with good move
        ordering (center-out here) it roughly doubles the depth reachable for the same
        compute. The upgrades from here, transposition tables and iterative deepening and quiescence
        search and ultimately learned evaluation, are exactly how engines climbed from amateur to superhuman.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · MINIMAX + ALPHA-BETA" title="Connect Four vs AI"
      subtitle="The tree is too big to search to the end. So the AI looks a few moves ahead and estimates the rest."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "You are blue. Click a column to drop a disc. The numbers above the columns show what a move is worth for you, as deep as the AI looks. The white ring marks its latest move.",
  tries: [
    { ask: "How much work do hopeless branches make?",
      set: { "// DIFFICULTY": "Hard", "// AI MOVES FIRST": true, "// SKIP HOPELESS BRANCHES": false }, do: ["NEW GAME"], after: 900, check: ["POSITIONS CHECKED > 2500"],
      see: "2,801 positions for the first move. Switch the skipping on and press NEW GAME: 175, and the same move.",
      why: "If one answer already refutes a move, the other answers do not matter. The move is out anyway." },
    { ask: "What does looking further cost?",
      set: { "// DIFFICULTY": "Expert", "// AI MOVES FIRST": true, "// SKIP HOPELESS BRANCHES": true }, do: ["NEW GAME"], after: 1500, check: ["POSITIONS CHECKED > 1000"],
      see: "Two moves deeper: 1,331 positions instead of 175. Without skipping, it would be 137,257.",
      why: "Each position has up to seven continuations. Two more levels mean 49 times the work without pruning, and here about 8 times with it." },
    { ask: "Where should you begin?",
      set: { "// AI MOVES FIRST": false, "// SHOW WHAT EACH COLUMN IS WORTH": true }, do: ["NEW GAME"], after: 700, check: ["AI = 0"],
      see: "The middle column has the best number.",
      why: "More rows of four go through the middle than through the edge. The estimate gives extra points for it." },
  ],
  math: [String.raw`\text{stop if } \alpha \ge \beta`, "α is what the AI can already be sure of, β what you can already be sure of. If a branch gets outside this window, one side would never allow it, and the search leaves it at once."],
  trap: "Trusting the estimate in the middle of a fight. If the search stops one move before the disaster, it does not see it. This is called the horizon effect.",
  say: "Alpha-beta gives exactly the same result as minimax and, with good move ordering, needs only about the square root of the nodes. So the search gets twice as deep in the same time. That is why engines first try the most promising moves, here the middle columns.",
};

window.mountDemo(<ConnectFourDemo />);
