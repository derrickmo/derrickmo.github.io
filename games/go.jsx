// games/go.jsx — 7x7 Go vs a Monte-Carlo search AI. Real rules (liberties/captures,
// suicide illegal, simple ko, two-pass end, area scoring + komi). The AI evaluates
// moves with UCB-allocated random rollouts to the end and plays the best.

const { useRef: _useRef, useState: _useState } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, DemoButton, StatReadout, Legend, ControlGroup, Toggle, SegmentedControl,
} = window;

const N = 7, KOMI = 4.5, CAP = 110;     // human = Black (1), AI = White (2)
const NB = (() => { const a = []; for (let i = 0; i < N * N; i++) { const r = (i / N) | 0, c = i % N, n = []; if (r > 0) n.push(i - N); if (r < N - 1) n.push(i + N); if (c > 0) n.push(i - 1); if (c < N - 1) n.push(i + 1); a.push(n); } return a; })();
const keyOf = (b) => b.join("");

function groupOf(b, i) {
  const color = b[i], stones = [], seen = new Set([i]), libs = new Set(), st = [i];
  while (st.length) { const c = st.pop(); stones.push(c); for (const n of NB[c]) { if (b[n] === 0) libs.add(n); else if (b[n] === color && !seen.has(n)) { seen.add(n); st.push(n); } } }
  return { stones, libs: libs.size };
}
function play(b, i, color) {
  if (b[i] !== 0) return null;
  const nb = b.slice(); nb[i] = color; const opp = 3 - color;
  for (const j of NB[i]) if (nb[j] === opp) { const g = groupOf(nb, j); if (g.libs === 0) for (const s of g.stones) nb[s] = 0; }
  if (groupOf(nb, i).libs === 0) return null; // suicide
  return nb;
}
const isEye = (b, i, color) => b[i] === 0 && NB[i].every(n => b[n] === color);
function randMove(b, color) {
  const e = []; for (let i = 0; i < N * N; i++) if (b[i] === 0 && !isEye(b, i, color)) e.push(i);
  while (e.length) { const k = (Math.random() * e.length) | 0, i = e[k]; const nb = play(b, i, color); if (nb) return nb; e.splice(k, 1); }
  return null;
}
function playout(b, color) {
  let board = b, t = color, passes = 0, m = 0;
  while (passes < 2 && m < CAP) { const nb = randMove(board, t); if (nb) { board = nb; passes = 0; } else passes++; t = 3 - t; m++; }
  return score(board);
}
function score(b) {
  let black = 0, white = 0; const seen = new Set();
  for (let i = 0; i < N * N; i++) { if (b[i] === 1) black++; else if (b[i] === 2) white++; }
  for (let i = 0; i < N * N; i++) {
    if (b[i] !== 0 || seen.has(i)) continue;
    const region = [], borders = new Set(), st = [i]; seen.add(i);
    while (st.length) { const c = st.pop(); region.push(c); for (const n of NB[c]) { if (b[n] === 0) { if (!seen.has(n)) { seen.add(n); st.push(n); } } else borders.add(b[n]); } }
    if (borders.size === 1) { if (borders.has(1)) black += region.length; else white += region.length; }
  }
  return { black, white };
}
// Monte Carlo tree search for White. Every imagined game walks down the tree, always to the move that is
// good so far or was tried rarely, adds one new position, and is then played to the end at random.
function aiSearch(b, ko, games) {
  const node = (i, board, before) => ({ i, board, before, n: 0, w: 0, kids: null });
  const grow = (v, color) => {
    const kids = [];
    for (let i = 0; i < N * N; i++) { if (v.board[i] !== 0 || isEye(v.board, i, color)) continue; const nb = play(v.board, i, color); if (nb && keyOf(nb) !== v.before) kids.push(node(i, nb, keyOf(v.board))); }
    kids.push(node("pass", v.board, null));
    for (let q = kids.length - 1; q > 0; q--) { const r = (Math.random() * (q + 1)) | 0; [kids[q], kids[r]] = [kids[r], kids[q]]; }
    return kids;
  };
  const top = node(null, b, ko);
  for (let g = 0; g < games; g++) {
    const path = [top]; let v = top, color = 2, passes = 0;
    while (passes < 2 && (v === top || v.n > 0)) {
      if (!v.kids) v.kids = grow(v, color);
      let best = null, bv = -1;
      for (const k of v.kids) { const u = k.n === 0 ? 1e6 : k.w / k.n + 0.4 * Math.sqrt(Math.log(v.n + 1) / k.n); if (u > bv) { bv = u; best = k; } }
      v = best; path.push(v); passes = v.i === "pass" ? passes + 1 : 0; color = 3 - color;
    }
    const s = passes >= 2 ? score(v.board) : playout(v.board, color), white = s.white + KOMI > s.black;
    path.forEach((k, depth) => { k.n++; if ((depth % 2 === 1) === white) k.w++; });
  }
  return { pick: top.kids.reduce((p, k) => (k.n > p.n ? k : p)), cands: top.kids };
}

function GoDemo() {
  const boardRef = _useRef(new Array(N * N).fill(0));
  const koRef = _useRef(null), passRef = _useRef(0), overRef = _useRef(false), resRef = _useRef("");
  const lockRef = _useRef(false);
  const [budget, setBudget] = _useState(1000), [show, setShow] = _useState(false), [idea, setIdea] = _useState(null);
  const [, force] = _useState(0); const [thinking, setThinking] = _useState(false);
  const render = () => force(x => x + 1);

  function endGame() { overRef.current = true; const s = score(boardRef.current); const w = s.white + KOMI; resRef.current = w > s.black ? `AI wins ${w} – ${s.black}` : `You win ${s.black} – ${w}`; }
  function aiTurn() {
    const { pick, cands } = aiSearch(boardRef.current, koRef.current, budget), most = Math.max(...cands.map((q) => q.n));
    setIdea({ win: pick.w / pick.n, share: Object.fromEntries(cands.map((q) => [q.i, q.n / budget])), most: most / budget, at: pick.i });
    if (pick.i === "pass") { passRef.current++; koRef.current = null; if (passRef.current >= 2) endGame(); }
    else { koRef.current = keyOf(boardRef.current); boardRef.current = pick.board; passRef.current = 0; }
    lockRef.current = false; setThinking(false); render();
  }
  function humanPlay(i) {
    if (overRef.current || lockRef.current || boardRef.current[i] !== 0) return;
    const nb = play(boardRef.current, i, 1); if (!nb) return;
    if (koRef.current && keyOf(nb) === koRef.current) return;
    koRef.current = keyOf(boardRef.current); boardRef.current = nb; passRef.current = 0; render();
    lockRef.current = true; setThinking(true); setTimeout(aiTurn, 50);
  }
  function humanPass() {
    if (overRef.current || lockRef.current) return;
    passRef.current++; koRef.current = null;
    if (passRef.current >= 2) { endGame(); render(); return; }
    render(); lockRef.current = true; setThinking(true); setTimeout(aiTurn, 50);
  }
  function reset() { boardRef.current = new Array(N * N).fill(0); koRef.current = null; passRef.current = 0; overRef.current = false; resRef.current = ""; lockRef.current = false; setThinking(false); setIdea(null); render(); }

  const b = boardRef.current, s = score(b);
  const status = overRef.current ? resRef.current : thinking ? "AI is thinking…" : "Your move (you are Blue).";

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div className="t-mono" style={{ color: overRef.current ? "#fbbf24" : "var(--blue-lt)", fontSize: 14 }}>{status}</div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${N}, min(56px, 11.5vw))`, gridAutoRows: "min(56px, 11.5vw)", background: "rgba(120,90,40,0.10)", border: "1px solid var(--border)", borderRadius: 6, padding: 6 }}>
        {b.map((v, i) => (
          <button key={i} onClick={() => humanPlay(i)} disabled={overRef.current || lockRef.current || v !== 0}
            style={{ width: "100%", height: "100%", padding: 0, position: "relative", background: "transparent", border: "1px solid rgba(96,165,250,0.18)", cursor: (overRef.current || v !== 0) ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {show && idea && idea.share[i] > 0.012 && <span className="t-mono-s" style={{ position: "absolute", inset: 3, borderRadius: 4, background: `rgba(251,191,36,${0.75 * idea.share[i] / idea.most})`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff", zIndex: v ? 1 : 0, ...(v ? { inset: "28% 22%", background: "none", color: "#0b1020" } : {}) }}>{Math.round(idea.share[i] * 100)}%</span>}
            {v !== 0 && <span style={{ width: "72%", height: "72%", borderRadius: 999, background: v === 1 ? "#60a5fa" : "#c084fc", boxShadow: idea && idea.at === i ? "0 0 0 2px #fff" : "0 1px 3px rgba(0,0,0,0.5)" }} />}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={humanPass}>PASS</DemoButton>
        <DemoButton onClick={reset} primary>NEW GAME</DemoButton>
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOUR AREA" value={s.black} accent="#60a5fa" />
        <StatReadout label="AI AREA + 4.5" value={(s.white + KOMI)} accent="#c084fc" />
        <StatReadout label="IT GIVES ITSELF" value={idea ? Math.round(idea.win * 100) + "%" : "—"} accent="#fbbf24" />
        <StatReadout label="GAMES IT IMAGINED" value={idea ? budget.toLocaleString("en-US") : "—"} accent="#fbbf24" />
      </div>
      <SegmentedControl label="// GAMES IT IMAGINES PER MOVE" value={String(budget)} onChange={(v) => setBudget(+v)} options={[100, 1000, 3000].map((v) => ({ value: String(v), label: v.toLocaleString("en-US") }))} help="It plays this many random games to the end before it moves. 3,000 take a moment." />
      <Toggle label="// SHOW WHAT IT CONSIDERED" value={show} onChange={setShow} tone="violet" help="How it divided the imagined games among the possible moves, for its latest move." />
      <Legend items={[{ color: "#60a5fa", label: "you" }, { color: "#c084fc", label: "AI" }, { color: "#fbbf24", label: "share of the imagined games" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Go's rules are tiny but its search space dwarfs chess. It is far too big for
        the alpha-beta approach, and there is no simple "material count" to evaluate a
        position. The breakthrough was <b>Monte-Carlo search</b>: instead of evaluating
        a position with a formula, you <i>play it out at random to the end</i> many
        times and see who tends to win.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Before each move, this AI imagines a thousand games. Each one adds a position
          to a tree and is then played to the end at random.
        </DemoLI>
        <DemoLI>
          It uses <b>UCB</b> to spend more games on the moves that look promising.
        </DemoLI>
        <DemoLI>
          Then it plays the move that it has tried most often.
        </DemoLI>
      </DemoUL>
      <DemoP>
        It plays real Go. Stones with no liberties are captured, suicide and ko are
        illegal, and the game ends on two passes with area scoring plus komi for White.
        It is only a mini board with light rollouts, so treat it as a casual opponent,
        but it is the same Monte-Carlo Tree Search idea that, married to deep neural
        networks, became AlphaGo and finally cracked the game humans thought computers
        could not.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Go is the landmark where classical AI hit a wall and a new paradigm broke through.
        Its branching factor and the lack of any simple board evaluation made alpha-beta
        hopeless, so the field turned to <b>Monte-Carlo Tree Search</b>, estimating a position by random playouts rather than a
        formula, which is exactly what this AI does, using
        UCB to spend its rollouts where they matter most.
      </DemoP>
      <DemoP>
        That MCTS core, fused with deep policy and value networks, became <b>AlphaGo</b>
        (which beat Lee Sedol in 2016) and then <b>AlphaZero</b>, which learned Go, chess,
        and shogi from self-play with no human games at all. The selection rule here
        (UCB/UCT) is the same explore-exploit math as the multi-armed bandit, and MCTS now
        guides reasoning and planning well beyond board games.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · MONTE-CARLO SEARCH" title="Go 7x7"
      subtitle="The AI plays a thousand random games to the end and counts who wins."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "You are blue and move first. Surround stones to capture them, and surround area to win. After its move, switch on the yellow numbers: how the AI divided its imagined games among the possible moves.",
  tries: [
    { ask: "How does it choose a move?",
      set: { "// GAMES IT IMAGINES PER MOVE": "1,000", "// SHOW WHAT IT CONSIDERED": true }, do: ["NEW GAME", [24]], after: 3500, check: ["GAMES IT IMAGINED > 900"],
      see: "You play the center. The AI tries all other points at least once and spends more games on the promising ones.",
      why: "Every imagined game is random, but on average more of them are won from a good position." },
    { ask: "What if it imagines less?",
      set: { "// GAMES IT IMAGINES PER MOVE": "100", "// SHOW WHAT IT CONSIDERED": true }, do: ["NEW GAME", [24]], after: 1500, check: ["GAMES IT IMAGINED < 200"],
      see: "Every point gets only a few games. The choice is little more than luck.",
      why: "With 48 possible moves and 100 games, there is not much to compare. This level is easy to beat." },
    { ask: "And with more?",
      set: { "// GAMES IT IMAGINES PER MOVE": "3,000", "// SHOW WHAT IT CONSIDERED": true }, do: ["NEW GAME", [24]], after: 7000, check: ["GAMES IT IMAGINED > 2900"],
      see: "Now the games gather at a few points, and the others get hardly any.",
      why: "The more often a move has won, the more games it gets. Uncertain moves get some games too, in case they are better than they look." },
  ],
  math: [String.raw`\text{next game for } \arg\max_i \left( \frac{w_i}{n_i} + c \sqrt{\frac{\ln N}{n_i}} \right)`, "w_i of n_i imagined games with move i were won, and N games were played in total. The first part prefers good moves, the second one moves that were tried rarely."],
  trap: "Believing the winning chance. The imagined games are played by beginners, at random. A position that only a good player would win looks worse than it is.",
  say: "Monte Carlo search needs no evaluation function, only the rules. The bandit rule UCB balances exploration and exploitation. Applied at every level of the tree, this is UCT, the standard form of Monte Carlo tree search. AlphaGo replaced the random games by a value network and guided the choice with a policy network.",
};

window.mountDemo(<GoDemo />);
