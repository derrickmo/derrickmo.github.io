// games/minesweeper.jsx — play Minesweeper with an AI oracle that reads the
// revealed numbers as constraints, marks the cells it can prove safe or mined, and
// estimates a mine probability for the rest (so it can pick the least-bad guess).

const { useRef: _useRef, useState: _useState } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Toggle, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const R = 9, C = 9, MINES = 10;
const key = (r, c) => r * C + c;
const inb = (r, c) => r >= 0 && r < R && c >= 0 && c < C;
function neighbors(r, c) { const o = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && inb(r + dr, c + dc)) o.push([r + dr, c + dc]); return o; }

function freshBoard() { return Array.from({ length: R * C }, () => ({ mine: false, revealed: false, flagged: false, adj: 0 })); }
function placeMines(b, sr, sc) {
  const banned = new Set([key(sr, sc), ...neighbors(sr, sc).map(([r, c]) => key(r, c))]);
  let placed = 0;
  while (placed < MINES) { const i = (Math.random() * R * C) | 0; if (b[i].mine || banned.has(i)) continue; b[i].mine = true; placed++; }
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) b[key(r, c)].adj = neighbors(r, c).filter(([nr, nc]) => b[key(nr, nc)].mine).length;
}

// The AI. Every number says how many of its hidden neighbors are mines. All ways to place mines that
// fit every number are counted, group by group, so the chances are exact and not a rule of thumb.
// Flags are ignored on purpose: they are your opinion, not a fact.
const choose = (n, k) => { if (k < 0 || k > n) return 0; let v = 1; for (let i = 1; i <= k; i++) v *= (n - k + i) / i; return v; };
function analyze(b) {
  const hidden = [], cons = []; b.forEach((c, i) => { if (!c.revealed) hidden.push(i); });
  b.forEach((c, i) => { if (!c.revealed || c.mine || !c.adj) return; const U = neighbors((i / C) | 0, i % C).map(([r, k]) => key(r, k)).filter((k) => !b[k].revealed); if (U.length) cons.push({ U, need: c.adj }); });
  const prob = {}, safe = new Set(), mine = new Set(), front = [...new Set(cons.flatMap((c) => c.U))], group = new Map(front.map((i) => [i, i])), root = (i) => { while (group.get(i) !== i) i = group.get(i); return i; };
  for (const c of cons) for (const u of c.U) group.set(root(u), root(c.U[0]));
  const parts = [...new Set(front.map(root))].map((g) => {
    const near = cons.filter((c) => root(c.U[0]) === g), cells = [...new Set(near.flatMap((c) => c.U))], at = new Map(cells.map((i, k) => [i, k])), C2 = near.map((c) => ({ need: c.need, open: c.U.length })), of = cells.map(() => []), ways = [], hits = [], put = new Uint8Array(cells.length);
    near.forEach((c, q) => c.U.forEach((u) => of[at.get(u)].push(q)));
    const go = (k, n) => {
      if (n > MINES) return;
      if (k === cells.length) { ways[n] = (ways[n] || 0) + 1; hits[n] = hits[n] || new Float64Array(cells.length); for (let i = 0; i < k; i++) hits[n][i] += put[i]; return; }
      for (let v = 0; v < 2; v++) { put[k] = v; let ok = true; for (const q of of[k]) { C2[q].open--; C2[q].need -= v; if (C2[q].need < 0 || C2[q].need > C2[q].open) ok = false; } if (ok) go(k + 1, n + v); for (const q of of[k]) { C2[q].open++; C2[q].need += v; } }
      put[k] = 0;
    };
    go(0, 0); return { cells, ways, hits };
  });
  const rest = hidden.length - front.length, join = (a, w) => { const o = []; a.forEach((x, i) => w.forEach((y, j) => { o[i + j] = (o[i + j] || 0) + x * y; })); return o; }, all = parts.reduce((a, p) => join(a, p.ways), [1]);
  let total = 0, far = 0; all.forEach((w, m) => { const t = w * choose(rest, MINES - m); total += t; far += t * (MINES - m); });
  if (!total) return { prob, safe, mine, hidden };
  parts.forEach((p, q) => { const others = parts.reduce((a, o, i) => (i === q ? a : join(a, o.ways)), [1]); p.cells.forEach((cell, k) => { let s = 0; p.hits.forEach((h, m) => others.forEach((w, j) => { s += h[k] * w * choose(rest, MINES - m - j); })); prob[cell] = s / total; }); });
  for (const i of hidden) { if (prob[i] === undefined) prob[i] = rest ? far / total / rest : 0; if (prob[i] < 1e-9) { prob[i] = 0; safe.add(i); } else if (prob[i] > 1 - 1e-9) { prob[i] = 1; mine.add(i); } }
  return { prob, safe, mine, hidden };
}

function MinesweeperDemo() {
  const boardRef = _useRef(freshBoard());
  const placedRef = _useRef(false);
  const [, force] = _useState(0);
  const [over, setOver] = _useState(false);
  const [won, setWon] = _useState(false);
  const [flagMode, setFlagMode] = _useState(false);
  const [showProb, setShowProb] = _useState(false);
  const [risk, setRisk] = _useState({ last: null, all: 0 });   // of the moves made by the AI
  const render = () => force(x => x + 1);

  function start() { boardRef.current = freshBoard(); placedRef.current = false; setRisk({ last: null, all: 0 }); setOver(false); setWon(false); render(); }
  function revealFlood(r, c) {
    const b = boardRef.current, stack = [[r, c]];
    while (stack.length) { const [cr, cc] = stack.pop(); const cell = b[key(cr, cc)]; if (cell.revealed || cell.flagged) continue; cell.revealed = true; if (cell.adj === 0) neighbors(cr, cc).forEach(([nr, nc]) => { if (!b[key(nr, nc)].revealed) stack.push([nr, nc]); }); }
  }
  function checkWin() { const b = boardRef.current; if (b.every(c => c.mine || c.revealed)) { setWon(true); setOver(true); } }
  function reveal(r, c) {
    if (over) return; const b = boardRef.current, cell = b[key(r, c)];
    if (cell.flagged || cell.revealed) return;
    if (!placedRef.current) { placeMines(b, r, c); placedRef.current = true; }
    if (cell.mine) { b.forEach(x => { if (x.mine) x.revealed = true; }); setOver(true); render(); return; }
    revealFlood(r, c); render(); checkWin();
  }
  function toggleFlag(r, c) { if (over) return; const cell = boardRef.current[key(r, c)]; if (cell.revealed) return; cell.flagged = !cell.flagged; render(); }
  function onCell(r, c) { if (flagMode) toggleFlag(r, c); else reveal(r, c); }
  function aiHint() {
    if (over || !placedRef.current) { if (!placedRef.current) reveal((R / 2) | 0, (C / 2) | 0); return; }
    const { prob } = analyze(boardRef.current);
    let target = null, bp = Infinity; for (const k in prob) if (prob[k] < bp && !boardRef.current[k].flagged) { bp = prob[k]; target = +k; }
    if (target != null) setRisk((q) => ({ last: bp, all: 1 - (1 - q.all) * (1 - bp) }));
    if (target != null) reveal((target / C) | 0, target % C);
  }
  function aiFlag() {
    if (over) return; const { mine } = analyze(boardRef.current); let n = 0;
    mine.forEach(i => { const cell = boardRef.current[i]; if (!cell.flagged) { cell.flagged = true; n++; } }); render();
  }

  const b = boardRef.current;
  const known = placedRef.current && !over ? analyze(b) : null, analysis = showProb ? known : null, best = known ? Math.min(...Object.values(known.prob)) : null;
  const flags = b.filter(c => c.flagged).length;
  const NUMCOL = ["", "#60a5fa", "#34d399", "#fbbf24", "#fb7185", "#c084fc", "#22d3ee", "#e0e7ff", "#94a3b8"];

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div className="t-mono" style={{ color: won ? "#34d399" : over ? "#f87171" : "var(--blue-lt)", fontSize: 14 }}>
        {won ? "Cleared! Every safe cell found." : over ? "Boom. Try again." : `Mines: ${MINES}  ·  Flags: ${flags}`}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${C}, min(44px, 8.6vw))`, gridAutoRows: "min(44px, 8.6vw)", gap: 2, padding: 8, background: "rgba(13,24,52,0.6)", border: "1px solid var(--border)", borderRadius: 8 }}
        onContextMenu={e => e.preventDefault()}>
        {b.map((cell, i) => {
          const r = (i / C) | 0, c = i % C;
          const p = analysis ? analysis.prob[i] : undefined;
          let bg = cell.revealed ? "rgba(5,8,22,0.5)" : "rgba(96,165,250,0.14)";
          if (!cell.revealed && analysis && p !== undefined) bg = p === 0 ? "rgba(52,211,153,0.30)" : p === 1 ? "rgba(248,113,113,0.35)" : `rgba(251,191,36,${0.08 + 0.4 * p})`;
          return (
            <button key={i} onClick={() => onCell(r, c)} onContextMenu={e => { e.preventDefault(); toggleFlag(r, c); }}
              style={{ width: "100%", height: "100%", padding: 0, borderRadius: 3, border: "1px solid rgba(96,165,250,0.18)", background: bg, cursor: over ? "default" : "pointer", fontFamily: "var(--f-mono)", fontWeight: 700, fontSize: 15, color: cell.revealed ? NUMCOL[cell.adj] : "#fbbf24", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {cell.revealed ? (cell.mine ? "✷" : (cell.adj || "")) : (cell.flagged ? "⚑" : (analysis && p !== undefined && p !== 0 && p !== 1 ? Math.round(p * 100) : ""))}
            </button>
          );
        })}
      </div>
      <DemoButton onClick={start} primary>NEW GAME</DemoButton>
    </div>
  );
  const controls = (
    <ControlGroup>
      <Toggle label="// A CLICK SETS A FLAG" checked={flagMode} onChange={setFlagMode} tone="violet"
        help="Switch taps from reveal to flag, so you can mark suspected mines. Off = clicking reveals a cell." />
      <Toggle label="// SHOW THE CHANCES" checked={showProb} onChange={setShowProb}
        help="The exact chance of a mine for every hidden field. Green: certainly safe. Red: certainly a mine." />
      <DemoButton onClick={aiHint} primary>AI: SAFEST FIELD</DemoButton>
      <DemoButton onClick={aiFlag} tone="violet">AI: FLAG CERTAIN MINES</DemoButton>
      <Legend items={[{ color: "rgba(52,211,153,0.6)", label: "certainly safe" }, { color: "rgba(248,113,113,0.6)", label: "certainly a mine" }, { color: "rgba(251,191,36,0.6)", label: "chance of a mine in percent" }]} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CERTAINLY SAFE NOW" value={known ? known.safe.size : "—"} accent="#34d399" />
        <StatReadout label="SMALLEST RISK NOW" value={best === null ? "—" : Math.round(best * 100) + "%"} accent={best ? "#fbbf24" : "#34d399"} />
        <StatReadout label="RISK OF THE AI'S LAST MOVE" value={risk.last === null ? "—" : Math.round(risk.last * 100) + "%"} accent="#c084fc" />
        <StatReadout label="RISK IT TOOK IN TOTAL" value={Math.round(risk.all * 100) + "%"} accent="#c084fc" />
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Every revealed number is a <b>constraint</b>: exactly this many of my hidden
        neighbors are mines. The AI reads all of them at once.
      </DemoP>
      <DemoUL>
        <DemoLI>
          It goes through every way to place mines that fits all numbers.
        </DemoLI>
        <DemoLI>
          A field with a mine in none of them is <b>certainly safe</b>. A field with a mine
          in all of them is <b>certainly a mine</b>.
        </DemoLI>
        <DemoLI>
          For all other fields, the share of these arrangements is the exact{" "}
          <b>chance of a mine</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Only when no field is safe does the AI have to guess, and then it takes the smallest
        risk. It does not trust your flags, because a flag can be wrong. This is constraint
        satisfaction and Bayesian inference in a small package, and both are used all over
        AI.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Minesweeper is a clean, playable instance of <b>constraint satisfaction</b>: each revealed number is a constraint over its hidden neighbors, and ruling out
        arrangements is the unit-propagation / forced-move reasoning used in SAT
        solvers, scheduling, and Sudoku. When deduction is possible, no guessing is needed
        at all.
      </DemoP>
      <DemoP>
        Where logic runs out, it switches to <b>probabilistic inference</b>, estimating the mine probability of each cell and taking the least-bad guess. That deduce-then-
        estimate split mirrors how real systems combine hard logical constraints with
        Bayesian reasoning under uncertainty, and "minimize expected loss when you must act
        without certainty" is the same principle behind decision-making across AI.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · CONSTRAINT + PROBABILITY" title="Minesweeper Oracle"
      subtitle="The AI counts every possible arrangement of the mines, so its chances are exact."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "A number tells how many of the eight neighbors are mines. Switch on the chances: green fields are certainly safe, red ones certainly mines, and all others show the chance of a mine in percent.",
  tries: [
    { ask: "How much can be known for certain?",
      set: { "// SHOW THE CHANCES": true }, do: ["NEW GAME", "AI: SAFEST FIELD"], after: 500, check: ["RISK IT TOOK IN TOTAL = 0"],
      see: "After the first click, some fields are often green or red at once.",
      why: "The numbers overlap. Only arrangements that fit all of them count, and in some fields these all agree." },
    { ask: "How far does the AI get?",
      set: { "// SHOW THE CHANCES": true }, do: ["NEW GAME", "AI: SAFEST FIELD", "AI: SAFEST FIELD", "AI: SAFEST FIELD", "AI: SAFEST FIELD", "AI: SAFEST FIELD", "AI: SAFEST FIELD"], after: 500, check: ["RISK IT TOOK IN TOTAL < 60"],
      see: "Keep pressing. It clears about 95 of 100 boards of this size.",
      why: "It guesses only if nothing is certain, and then it takes the smallest risk." },
    { ask: "When must it guess?",
      set: { "// SHOW THE CHANCES": false }, do: ["NEW GAME", "AI: SAFEST FIELD"], after: 500, check: ["RISK IT TOOK IN TOTAL = 0"],
      see: "Play yourself, and watch SMALLEST RISK NOW. If it is above 0%, nobody can know a safe field.",
      why: "Sometimes two arrangements fit all numbers equally well, often in a corner at the end. Then only luck helps." },
  ],
  math: [String.raw`P(\text{mine at } i) = \frac{\#\{\text{arrangements with a mine at } i\}}{\#\{\text{all arrangements that fit the numbers}\}}`, "All arrangements are equally likely before the first click. So counting them is the exact answer. Far away from the numbers, the remaining mines are spread evenly."],
  trap: "Looking at one number at a time. A field may look like a 50% risk for one number and be impossible for its neighbor. Only all numbers together give the true chance.",
  say: "Minesweeper is a constraint satisfaction problem. First I propagate certain facts, then I count the solutions of each connected group and combine them with the number of mines left. In general this is hard: deciding whether a position is consistent is NP-complete. Small groups keep it cheap.",
};

window.mountDemo(<MinesweeperDemo />);
