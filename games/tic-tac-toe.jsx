// games/tic-tac-toe.jsx — you vs a minimax player. The full game tree is tiny, so
// "Perfect" mode is genuinely unbeatable; the AI also prefers faster wins / slower
// losses. Difficulty injects random mistakes.

const { useRef: _useRef, useState: _useState, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  SegmentedControl, Toggle, DemoButton, StatReadout, ControlGroup,
} = window;

const HUMAN = "X", AI = "O";
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b) => { for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return null; };
const full = (b) => b.every(Boolean);

let checked = 0;   // how many positions the last search has looked at
function minimax(b, player, depth) {
  checked++;
  const w = winner(b);
  if (w === AI) return { score: 10 - depth };
  if (w === HUMAN) return { score: depth - 10 };
  if (full(b)) return { score: 0 };
  let best = player === AI ? { score: -Infinity } : { score: Infinity };
  for (let i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = player;
    const r = minimax(b, player === AI ? HUMAN : AI, depth + 1);
    b[i] = null;
    if (player === AI ? r.score > best.score : r.score < best.score) best = { score: r.score, move: i };
  }
  return best;
}
function aiMove(b, mistake) {
  const empties = b.map((v, i) => v ? -1 : i).filter(i => i >= 0);
  if (Math.random() < mistake) return empties[(Math.random() * empties.length) | 0];
  return minimax(b.slice(), AI, 0).move;
}
// What an empty field is worth for you, if both sides play perfectly from then on.
const WORTH = { win: ["you win", "#34d399"], draw: ["draw", "#94a3b8"], lose: ["you lose", "#f87171"] };
function worth(board, i) { const b = board.slice(); b[i] = HUMAN; const s = minimax(b, AI, 1).score; return s < 0 ? "win" : s > 0 ? "lose" : "draw"; }

function TicTacToeDemo() {
  const [board, setBoard] = _useState(Array(9).fill(null));
  const [diff, setDiff] = _useState("hard");
  const [aiStarts, setAiStarts] = _useState(false);
  const [tally, setTally] = _useState({ w: 0, l: 0, d: 0 });
  const [show, setShow] = _useState(false);
  const [seen, setSeen] = _useState(0);
  const lockRef = _useRef(false);
  const mistake = diff === "perfect" ? 0 : diff === "hard" ? 0.18 : 0.45;
  const w = winner(board);
  const over = w || full(board);
  const mine = !over && board.filter(Boolean).length % 2 === (aiStarts ? 1 : 0);
  const value = _useMemo(() => (show && mine ? board.map((v, i) => (v ? null : worth(board, i))) : null), [show, mine, board]);
  const status = w === HUMAN ? "You win!" : w === AI ? "AI wins." : over ? "Draw." : "Your move.";

  function finish(b) {
    const ww = winner(b);
    if (ww === HUMAN) setTally(t => ({ ...t, w: t.w + 1 }));
    else if (ww === AI) setTally(t => ({ ...t, l: t.l + 1 }));
    else if (full(b)) setTally(t => ({ ...t, d: t.d + 1 }));
  }
  function play(i) {
    if (lockRef.current || board[i] || over) return;
    const b = board.slice(); b[i] = HUMAN; setBoard(b);
    if (winner(b) || full(b)) { finish(b); return; }
    lockRef.current = true;
    setTimeout(() => {
      checked = 0; const mv = aiMove(b, mistake); setSeen(checked);
      if (mv != null) b[mv] = AI;
      setBoard(b.slice()); lockRef.current = false;
      if (winner(b) || full(b)) finish(b);
    }, 280);
  }
  function reset(aiFirst) {
    const b = Array(9).fill(null);
    checked = 0; if (aiFirst) b[aiMove(b, mistake)] = AI; setSeen(checked);
    setBoard(b); lockRef.current = false;
  }
  function newGame() { reset(aiStarts); }

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <div className="t-mono" style={{ color: over ? (w === HUMAN ? "#34d399" : w === AI ? "#f87171" : "var(--muted)") : "var(--blue-lt)", fontSize: 15, letterSpacing: "0.06em" }}>{status}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, min(104px, 25vw))", gridAutoRows: "min(104px, 25vw)", gap: 8 }}>
        {board.map((c, i) => (
          <button key={i} onClick={() => play(i)} disabled={!!c || over || lockRef.current}
            style={{
              fontFamily: "var(--f-display)", fontWeight: 700, fontSize: 40,
              color: c === HUMAN ? "#60a5fa" : c === AI ? "#c084fc" : "transparent",
              background: "rgba(13,24,52,0.5)", border: "1px solid var(--border)", borderRadius: 8,
              cursor: (!c && !over && !lockRef.current) ? "pointer" : "default", transition: "border-color .15s, background .15s",
            }}
            onMouseEnter={e => { if (!c && !over) e.currentTarget.style.borderColor = "var(--blue-lt)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; }}>
            {c || (value ? <span style={{ fontFamily: "var(--f-mono)", fontSize: 12, fontWeight: 600, color: WORTH[value[i]][1] }}>{WORTH[value[i]][0]}</span> : "·")}
          </button>
        ))}
      </div>
      <DemoButton onClick={newGame} primary>NEW GAME</DemoButton>
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DIFFICULTY" value={diff} onChange={setDiff}
        options={[{ value: "easy", label: "Easy" }, { value: "hard", label: "Hard" }, { value: "perfect", label: "Perfect" }]}
        help="How often the AI plays optimally. Perfect searches the whole game tree (unbeatable); Easy and Hard inject random mistakes that give you a chance to win." />
      <Toggle label="// AI MOVES FIRST" checked={aiStarts} onChange={v => { setAiStarts(v); reset(v); }} tone="violet"
        help="Let the AI take the opening move (the center is strongest). Moving first is a real advantage in tic-tac-toe." />
      <Toggle label="// SHOW WHAT EACH FIELD IS WORTH" value={show} onChange={setShow} help="For every empty field: how the game ends if you play there and both sides make no mistake afterwards." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOU" value={tally.w} accent="#60a5fa" />
        <StatReadout label="DRAWS" value={tally.d} />
        <StatReadout label="AI" value={tally.l} accent="#c084fc" />
        <StatReadout label="POSITIONS CHECKED" value={seen ? seen.toLocaleString("en-US") : "—"} accent="#fbbf24" />
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        This opponent plays <b>minimax</b>. It imagines every possible continuation of
        the game, assuming you will always make <i>your</i> best reply, and picks the
        move that maximizes its worst-case outcome.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Tic-tac-toe's game tree is small enough to search completely, so on{" "}
          <b>Perfect</b> the AI is provably unbeatable and the best any human can
          achieve is a draw.
        </DemoLI>
        <DemoLI>
          A depth term breaks ties toward faster wins and slower losses, so it punishes
          mistakes quickly.
        </DemoLI>
        <DemoLI>
          Drop the difficulty and the AI starts injecting random mistakes. Now there is
          an opening to win.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This is the exact algorithm, plus alpha-beta pruning to skip hopeless branches,
        behind classic game AI like chess and checkers engines. The only thing that
        changes at scale is that you can no longer search the whole tree, so you cut it
        off and <i>estimate</i> the leaves.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Minimax is the foundational algorithm of adversarial game AI: assume a perfectly rational opponent, then choose the move with the best worst-case outcome. Because
        tic-tac-toe's tree is tiny it can be solved exactly, which is why <b>Perfect</b> is
        provably unbeatable; the same logic, just truncated, drives chess and checkers
        engines.
      </DemoP>
      <DemoP>
        The two ideas that scale up are here in miniature. The depth-aware scoring (prefer
        faster wins, slower losses) is a tiny <i>evaluation function</i>, and the only thing
        that changes for big games is that you cannot reach the leaves, so you cut the search off early and estimate the position. That's the whole leap from solved games
        to heuristic engines, and eventually to learned evaluations like AlphaZero's.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · MINIMAX" title="Tic-Tac-Toe"
      subtitle="An opponent that looks at every possible game before it moves."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "You are X, the AI is O. Switch on the values to see what every empty field is worth: how the game ends if you play there and nobody makes a mistake afterwards.",
  tries: [
    { ask: "Is there a best first move?",
      set: { "// DIFFICULTY": "Perfect", "// SHOW WHAT EACH FIELD IS WORTH": true }, do: ["NEW GAME"], after: 400, check: ["AI = 0"],
      see: "All nine fields say draw.",
      why: "Tic-tac-toe is a draw if both sides play well, wherever you begin. A win is only possible after a mistake." },
    { ask: "How should you answer a corner?",
      set: { "// DIFFICULTY": "Perfect", "// AI MOVES FIRST": true, "// SHOW WHAT EACH FIELD IS WORTH": true }, do: ["NEW GAME"], after: 600, check: ["POSITIONS CHECKED > 500000"],
      see: "Only the center saves the draw. Every other answer loses. To find its own first move, the AI checked 549,946 positions.",
      why: "From a corner, the AI can soon threaten two lines at once. Only the center stands in the way of both." },
    { ask: "Can you win against the easy one?",
      set: { "// DIFFICULTY": "Easy", "// AI MOVES FIRST": false, "// SHOW WHAT EACH FIELD IS WORTH": true }, do: ["NEW GAME"], after: 400, check: ["AI = 0"],
      see: "Play a few moves. As soon as a field says \"you win\", the AI has made a mistake.",
      why: "On Easy, almost half of its moves are random. The values show at once which ones were bad." },
  ],
  math: [String.raw`v(s) = \begin{cases} \max_a v(s_a) & \text{AI to move} \\ \min_a v(s_a) & \text{you to move} \end{cases}`, "v is the value of a position. At the end of a game it is known. Backward from there, each side picks what is best for it. This is minimax."],
  trap: "Giving every win the same value. Then the AI may play around although it could win at once. Subtracting the number of moves makes it prefer quick wins and late losses.",
  say: "Minimax assumes a perfect opponent and propagates the final results up the game tree. It is exact for two-player, zero-sum games with full information. The cost grows with the branching factor to the power of the depth, so real games need pruning, a depth limit and an evaluation function.",
};

window.mountDemo(<TicTacToeDemo />);
