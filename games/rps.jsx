// games/rps.jsx — rock-paper-scissors against an AI that learns your patterns.
// It predicts your next throw from your history (order-2 Markov, backing off to
// order-1, then frequency) and plays the counter. Beat it by staying unpredictable.

const { useRef: _useRef, useState: _useState } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  DemoButton, StatReadout, ControlGroup, Toggle, Legend,
} = window;

const NAMES = ["Rock", "Paper", "Scissors"], EMO = ["✊", "✋", "✌"];
// result for player move p vs ai move a: 1 win, 0 tie, -1 loss
const result = (p, a) => p === a ? 0 : ((p - a + 3) % 3 === 1 ? 1 : -1);
const counter = (m) => (m + 1) % 3; // the move that beats m

function RPSDemo() {
  const histRef = _useRef([]);            // player's past moves
  const t1 = _useRef(Array.from({ length: 3 }, () => [0, 0, 0]));        // order-1 counts
  const t2 = _useRef(Array.from({ length: 9 }, () => [0, 0, 0]));        // order-2 counts
  const [last, setLast] = _useState(null); // {p, a, r, predicted}
  const [score, setScore] = _useState({ w: 0, l: 0, t: 0 });
  const [hit, setHit] = _useState({ n: 0, ok: 0 });
  const [show, setShow] = _useState(false);
  const [log, setLog] = _useState([]);     // recent results (1/0/-1)

  // How often you have thrown each move in the same situation, and which memory was used for it.
  function memory() {
    const h = histRef.current, n = h.length, sum = (a) => a[0] + a[1] + a[2];
    if (n >= 2) { const row = t2.current[h[n - 2] * 3 + h[n - 1]]; if (sum(row) >= 2) return { row, after: [h[n - 2], h[n - 1]] }; }
    if (n >= 1) { const row = t1.current[h[n - 1]]; if (sum(row) >= 2) return { row, after: [h[n - 1]] }; }
    return null;
  }
  const guess = (m) => (m ? m.row.indexOf(Math.max(...m.row)) : (Math.random() * 3) | 0);

  function throwMove(p) {
    const m = memory(), predicted = guess(m);
    const a = counter(predicted);          // AI plays to beat its prediction of you
    const r = result(p, a);
    // learn AFTER committing the AI move
    const h = histRef.current, n = h.length;
    if (n >= 1) t1.current[h[n - 1]][p] += 1;
    if (n >= 2) t2.current[h[n - 2] * 3 + h[n - 1]][p] += 1;
    h.push(p);
    setLast({ p, a, r, predicted, blind: !m });
    if (m) setHit((q) => ({ n: q.n + 1, ok: q.ok + (predicted === p ? 1 : 0) }));
    setScore(s => ({ w: s.w + (r > 0 ? 1 : 0), l: s.l + (r < 0 ? 1 : 0), t: s.t + (r === 0 ? 1 : 0) }));
    setLog(l => [r, ...l].slice(0, 40));
  }
  function reset() {
    histRef.current = []; t1.current = Array.from({ length: 3 }, () => [0, 0, 0]); t2.current = Array.from({ length: 9 }, () => [0, 0, 0]);
    setLast(null); setScore({ w: 0, l: 0, t: 0 }); setLog([]); setHit({ n: 0, ok: 0 });
  }

  const total = score.w + score.l + score.t;
  const mem = memory(), seen = mem ? mem.row[0] + mem.row[1] + mem.row[2] : 0;
  // Let a random number generator or a person with a habit play many rounds.
  function many(kind) { for (let i = 0; i < 100; i++) { const h = histRef.current, n = h.length; throwMove(kind === "random" || !n ? (Math.random() * 3) | 0 : Math.random() < 0.7 ? (h[n - 1] + 1) % 3 : (Math.random() * 3) | 0); } }
  const winRate = total ? Math.round((score.w / total) * 100) : 0;

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, width: "100%", maxWidth: 520 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 28, minHeight: 96 }}>
        {last ? (
          <>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 52, lineHeight: 1 }}>{EMO[last.p]}</div>
              <div className="t-mono-s" style={{ color: "#60a5fa", marginTop: 6 }}>YOU</div>
            </div>
            <div className="t-mono" style={{ fontSize: 16, color: last.r > 0 ? "#34d399" : last.r < 0 ? "#f87171" : "var(--muted)" }}>
              {last.r > 0 ? "WIN" : last.r < 0 ? "LOSE" : "TIE"}
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 52, lineHeight: 1 }}>{EMO[last.a]}</div>
              <div className="t-mono-s" style={{ color: "#c084fc", marginTop: 6 }}>AI</div>
            </div>
          </>
        ) : (
          <div className="t-body" style={{ color: "var(--muted)" }}>Make your throw. The AI is watching.</div>
        )}
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        {EMO.map((e, i) => (
          <button key={i} onClick={() => throwMove(i)} title={NAMES[i]}
            style={{ width: 84, height: 84, fontSize: 38, borderRadius: 12, cursor: "pointer", background: "rgba(13,24,52,0.5)", border: "1px solid var(--border)", transition: "transform .12s, border-color .15s" }}
            onMouseEnter={e2 => { e2.currentTarget.style.borderColor = "var(--violet-lt)"; e2.currentTarget.style.transform = "translateY(-3px)"; }}
            onMouseLeave={e2 => { e2.currentTarget.style.borderColor = "var(--border)"; e2.currentTarget.style.transform = "translateY(0)"; }}>
            {e}
          </button>
        ))}
      </div>
      {last && <div className="t-mono-s" style={{ color: "var(--muted)", fontSize: 12 }}>{last.blind ? "It had no memory of this situation and guessed." : <>It expected {NAMES[last.predicted].toLowerCase()} from you{last.predicted === last.p ? ", and it was right." : ", and it was wrong."}</>}</div>}
      {show && (
        <div style={{ width: "100%", maxWidth: 360, display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="t-mono-s" style={{ color: "var(--violet-lt)", fontSize: 11 }}>{mem ? `AFTER ${mem.after.map((k) => NAMES[k].toUpperCase()).join(", ")} YOU HAVE THROWN` : "IT KNOWS TOO LITTLE SO FAR"}</div>
          {NAMES.map((t, i) => (
            <div key={t} style={{ display: "grid", gridTemplateColumns: "72px 1fr 44px", gap: 8, alignItems: "center" }}>
              <span className="t-mono-s" style={{ fontSize: 11, color: "var(--muted)" }}>{t}</span>
              <span style={{ height: 12, borderRadius: 3, background: "rgba(148,163,184,0.10)" }}><span style={{ display: "block", height: 12, borderRadius: 3, width: (seen ? 100 * mem.row[i] / seen : 0) + "%", background: mem && i === guess(mem) ? "#c084fc" : "#64748b" }} /></span>
              <span className="t-mono-s" style={{ fontSize: 11, color: "var(--white)", textAlign: "right" }}>{seen ? Math.round(100 * mem.row[i] / seen) + "%" : "—"}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 4, height: 24, flexWrap: "wrap", justifyContent: "center" }}>
        {log.map((r, i) => <span key={i} style={{ width: 9, height: 9, borderRadius: 999, background: r > 0 ? "#34d399" : r < 0 ? "#f87171" : "var(--dim)" }} />)}
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        <StatReadout label="YOU" value={score.w} accent="#34d399" />
        <StatReadout label="TIES" value={score.t} />
        <StatReadout label="AI" value={score.l} accent="#f87171" />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ROUNDS" value={total} />
        <StatReadout label="YOU WIN" value={total ? winRate + "%" : "—"} accent="#60a5fa" />
        <StatReadout label="IT GUESSED YOU RIGHT" value={hit.n ? Math.round(100 * hit.ok / hit.n) + "%" : "—"} accent="#c084fc" />
        <StatReadout label="BY PURE CHANCE" value="33%" accent="#94a3b8" />
      </div>
      <Toggle label="// LOOK INTO ITS HEAD" value={show} onChange={setShow} tone="violet" help="Shows what it expects from you next. Then it is easy to beat." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => many("habit")}>100 ROUNDS WITH A HABIT</DemoButton>
        <DemoButton onClick={() => many("random")}>100 ROUNDS AT RANDOM</DemoButton>
        <DemoButton onClick={reset} primary>RESET</DemoButton>
      </div>
      <Legend items={[{ color: "#34d399", label: "you won" }, { color: "#f87171", label: "it won" }, { color: "#64748b", label: "tie" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Rock-paper-scissors is only "random" if <i>you</i> are. This AI keeps a running
        tally of what you tend to throw after each recent sequence.
      </DemoP>
      <DemoUL>
        <DemoLI>
          It is an <b>order-2 Markov model</b>, meaning it tracks what follows each
          pair of moves.
        </DemoLI>
        <DemoLI>
          It backs off to order-1, and then to a pure guess, when it has not seen enough.
        </DemoLI>
        <DemoLI>
          It predicts your next throw and plays the move that beats it. Try to win by
          going on streaks, or by "obviously" switching, and watch it catch on.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Pure randomness guarantees you a 1/3 win rate that no model can beat. The
        moment you fall into a habit, the AI's win rate climbs above chance. That is
        the whole idea behind sequence models, the same machinery that powers
        next-token prediction in a language model, just with three tokens instead of
        fifty thousand. Humans are famously bad at being random, which is exactly the
        edge it exploits.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is a sequence model in disguise, an order-2 <b>Markov model</b> predicting
        your next move from your recent pattern, backing off to lower orders when data is
        thin. It's the same predict-the-next-token machinery as a language model, just with
        three tokens instead of fifty thousand, and the same back-off smoothing that
        classical n-gram NLP relied on.
      </DemoP>
      <DemoP>
        It also illustrates a sharp game-theory truth: the Nash-optimal RPS strategy is
        uniformly random, which guarantees a 1/3 win rate that <i>no</i> predictor can beat.
        The AI only profits because humans are notoriously bad at being random. The moment you fall into a habit, a model exploits it. That gap between optimal randomness and
        human predictability is exactly what side-channel attacks and adversarial models
        prey on.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · SEQUENCE MODEL" title="Rock-Paper-Scissors Mind-Reader"
      subtitle="Try to be unpredictable. The AI remembers what you usually do next."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Choose a hand. The AI looks at your last one or two throws, remembers what you did in this situation before, and plays against it. The dots show the latest rounds, green if you won.",
  tries: [
    { ask: "What if you have a habit?",
      set: { "// LOOK INTO ITS HEAD": true }, do: ["RESET", "100 ROUNDS WITH A HABIT"], after: 500, check: ["IT GUESSED YOU RIGHT > 55", "YOU WIN < 25"],
      see: "It soon guesses about three of four throws. You win only about one round in eight.",
      why: "This player usually goes from rock to paper to scissors. After a few rounds, the memory shows it clearly." },
    { ask: "What if you play completely at random?",
      set: { "// LOOK INTO ITS HEAD": true }, do: ["RESET", "100 ROUNDS AT RANDOM"], after: 500, check: ["YOU WIN > 18", "IT GUESSED YOU RIGHT < 50"],
      see: "Everything stays near 33%. Nobody can win against this, but you do not win more either.",
      why: "Without a pattern there is nothing to learn. Random play is the only one that cannot be exploited." },
    { ask: "And you?",
      set: { "// LOOK INTO ITS HEAD": false }, do: ["RESET"], after: 200, check: ["BY PURE CHANCE = 33"],
      see: "Play 50 rounds and look at the share it guessed right. For most people it is above 33%.",
      why: "People avoid repeating the same throw, and after a loss they change more often. Both are patterns." },
  ],
  math: [String.raw`P(x_t \mid x_{t-1}, x_{t-2}) \approx \frac{\text{count}(x_{t-2}, x_{t-1}, x_t)}{\text{count}(x_{t-2}, x_{t-1})}`, "The chance of your next throw after your last two. It is simply counted. If a situation is new, only the last throw is used."],
  trap: "Using a long memory at once. With five throws of history there are 243 situations, and each one is seen too rarely. A short memory learns faster, a long one learns more.",
  say: "This is an n-gram model with back-off, the ancestor of today's language models: predict the next symbol from the last ones. It shows the trade-off between context length and data. Against an opponent who adapts, the only safe strategy is the mixed equilibrium, one third each.",
};

window.mountDemo(<RPSDemo />);
