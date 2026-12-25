// games/poker.jsx — heads-up Kuhn poker vs an AI that trained itself toward a Nash
// equilibrium with Counterfactual Regret Minimization (CFR), live in your browser on
// load. You're Player 1. The AI even bluffs with the Jack, because game theory says so.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, DemoButton, StatReadout, ControlGroup, Toggle,
} = window;

const CARD = ["J", "Q", "K"];
const TERMINAL = new Set(["pp", "bp", "pbp", "pbb", "bb"]);
const isTerminal = (h) => TERMINAL.has(h);
function payoffP1(h, hc, ac) {
  const hi = hc > ac;
  if (h === "bp") return 1;          // AI folded to your bet
  if (h === "pbp") return -1;        // you folded to AI's bet
  if (h === "pp") return hi ? 1 : -1;
  return hi ? 2 : -2;                // pbb / bb showdown
}

// ── CFR training (vanilla, Kuhn poker) ──
function trainCFR(iters) {
  const nodes = {};
  const getNode = (k) => nodes[k] || (nodes[k] = { r: [0, 0], s: [0, 0] });
  const strat = (n) => { let sum = 0; const st = [0, 0]; for (let a = 0; a < 2; a++) { st[a] = n.r[a] > 0 ? n.r[a] : 0; sum += st[a]; } for (let a = 0; a < 2; a++) st[a] = sum > 0 ? st[a] / sum : 0.5; return st; };
  function cfr(cards, h, p0, p1) {
    const plays = h.length, player = plays % 2, opp = 1 - player;
    if (plays >= 2 && isTerminal(h)) {
      const last = h[plays - 1], hi = cards[player] > cards[opp];
      if (last === "p") return h === "pp" ? (hi ? 1 : -1) : 1;
      return hi ? 2 : -2; // bb / pbb
    }
    const info = cards[player] + h, n = getNode(info), st = strat(n);
    for (let a = 0; a < 2; a++) n.s[a] += (player === 0 ? p0 : p1) * st[a];
    const util = [0, 0]; let nu = 0;
    for (let a = 0; a < 2; a++) {
      const nh = h + (a === 0 ? "p" : "b");
      util[a] = player === 0 ? -cfr(cards, nh, p0 * st[a], p1) : -cfr(cards, nh, p0, p1 * st[a]);
      nu += st[a] * util[a];
    }
    for (let a = 0; a < 2; a++) n.r[a] += (player === 0 ? p1 : p0) * (util[a] - nu);
    return nu;
  }
  for (let i = 0; i < iters; i++) {
    const c = [0, 1, 2]; for (let j = c.length - 1; j > 0; j--) { const k = (Math.random() * (j + 1)) | 0;[c[j], c[k]] = [c[k], c[j]]; }
    cfr(c.slice(0, 2), "", 1, 1);
  }
  const avg = {};
  for (const k in nodes) { const n = nodes[k], s = n.s[0] + n.s[1]; avg[k] = s > 0 ? [n.s[0] / s, n.s[1] / s] : [0.5, 0.5]; }
  return avg;
}

// The chance to put money in: bet, or call a bet. The AI always acts second, so it needs its answers to a
// check ("p") and to a bet ("b"). Your side of the solution is used for the hint and for the comparison.
const STYLES = { always: { label: "always bet or call", p: () => 1 }, never: { label: "never bluff", p: (c, h) => (c === 2 ? 1 : c === 1 && h ? 0.5 : 0) }, coin: { label: "decide at random", p: () => 0.5 } };
// The exact average result per hand, over all six deals and all decisions.
function average(mine, avg) { let sum = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { const go = (h) => { if (isTerminal(h)) return payoffP1(h, a, b); const you = h.length % 2 === 0, q = you ? mine(a, h) : avg[b + h][1]; return q * go(h + "b") + (1 - q) * go(h + "p"); }; sum += go("") / 6; } return sum; }

function PokerDemo() {
  const avgRef = _useRef(null);
  const [ready, setReady] = _useState(false);
  const [hand, setHand] = _useState(null);          // {hc, ac, history, done, net}
  const [chips, setChips] = _useState(0);
  const [hands, setHands] = _useState(0);
  const [hint, setHint] = _useState(false);

  function newHand() {
    const c = [0, 1, 2]; for (let j = 2; j > 0; j--) { const k = (Math.random() * (j + 1)) | 0;[c[j], c[k]] = [c[k], c[j]]; }
    setHand({ hc: c[0], ac: c[1], history: "", done: false, net: 0 });
  }
  _useEffect(() => { avgRef.current = trainCFR(40000); setReady(true); newHand(); }, []);

  function aiAct(history, ac) { const st = avgRef.current[ac + history] || [0.5, 0.5]; return Math.random() < st[1] ? "b" : "p"; }
  function act(a) {
    if (!hand || hand.done) return;
    let h = hand.history + a;
    while (!isTerminal(h) && h.length % 2 === 1) h += aiAct(h, hand.ac); // AI is P2 (odd positions)
    if (isTerminal(h)) {
      const net = payoffP1(h, hand.hc, hand.ac);
      setChips(c => c + net); setHands(n => n + 1);
      setHand({ ...hand, history: h, done: true, net });
    } else setHand({ ...hand, history: h });
  }

  const sg = (k) => avgRef.current ? Math.round((avgRef.current[k] || [0, 0])[1] * 100) : 0;
  const compare = _useMemo(() => (ready ? [...Object.values(STYLES).map((q) => [q.label, average(q.p, avgRef.current)]), ["perfect play", average((a, h) => avgRef.current[a + h][1], avgRef.current)]] : []), [ready]);
  if (!ready || !hand) return (
    <DemoLayout topic="GAME · GAME THEORY" title="Heads-Up Poker" subtitle="A tiny poker game that is completely solved. The AI has found out by itself how often to bluff." tone="blue"
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY"
      stage={<div className="t-mono" style={{ color: "var(--muted)" }}>One moment. It is playing 40,000 hands against itself.</div>} controls={<div />} />
  );

  const turnHuman = !hand.done && hand.history.length % 2 === 0;
  const labels = hand.history === "" ? ["Check", "Bet"] : ["Fold", "Call"];
  const actionWord = (a, i) => a === "p" ? (i === 0 ? "checks" : "folds") : (i === 0 ? "bets" : "calls");

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, width: "100%", maxWidth: 520 }}>
      <div style={{ display: "flex", gap: 36, alignItems: "center" }}>
        <div style={{ textAlign: "center" }}>
          <div className="t-mono-s" style={{ color: "#c084fc", marginBottom: 6 }}>AI</div>
          <div style={{ width: 60, height: 84, borderRadius: 8, border: "1px solid var(--border-violet)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--f-display)", fontWeight: 700, fontSize: 34, color: hand.done ? "#c084fc" : "var(--dim)", background: hand.done ? "rgba(168,85,247,0.10)" : "rgba(13,24,52,0.7)" }}>{hand.done ? CARD[hand.ac] : "?"}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div className="t-mono-s" style={{ color: "#60a5fa", marginBottom: 6 }}>YOU</div>
          <div style={{ width: 60, height: 84, borderRadius: 8, border: "1px solid var(--blue-lt)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--f-display)", fontWeight: 700, fontSize: 34, color: "#60a5fa", background: "rgba(59,130,246,0.10)" }}>{CARD[hand.hc]}</div>
        </div>
      </div>
      <div className="t-mono-s" style={{ color: "var(--muted)", minHeight: 18 }}>
        {hand.history.split("").map((a, i) => `${i % 2 === 0 ? "You" : "AI"} ${actionWord(a, hand.history.slice(0, i).length === 0 || hand.history[i - 1] !== "b" ? 0 : 1)}`).join(" · ") || "Your move."}
      </div>
      {hand.done ? (
        <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="t-mono" style={{ fontSize: 16, color: hand.net > 0 ? "#34d399" : hand.net < 0 ? "#f87171" : "var(--muted)" }}>
            {hand.net > 0 ? `You win +${hand.net}` : hand.net < 0 ? `You lose ${hand.net}` : "Split"}
          </div>
          <DemoButton onClick={newHand} primary>NEXT HAND</DemoButton>
        </div>
      ) : turnHuman ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <DemoButton onClick={() => act("p")}>{labels[0]}</DemoButton>
          <DemoButton onClick={() => act("b")} primary>{labels[1]}</DemoButton>
        </div>
      ) : <div className="t-mono-s" style={{ color: "var(--dim)" }}>…</div>}
      {hint && turnHuman && <div className="t-mono-s" style={{ fontSize: 12, color: "#fbbf24", textAlign: "center" }}>With {CARD[hand.hc]}, a perfect player would {hand.history ? "call" : "bet"} in {sg(hand.hc + hand.history)}% of the cases.</div>}
      <div style={{ width: "100%", borderTop: "1px solid var(--border)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 7 }}>
        <div className="t-mono-s" style={{ fontSize: 11, color: "var(--muted)" }}>YOUR AVERAGE RESULT PER HAND, IF YOU</div>
        {compare.map(([t, v]) => (
          <div key={t} style={{ display: "grid", gridTemplateColumns: "minmax(120px, 160px) 1fr 58px", gap: 10, alignItems: "center" }}>
            <span className="t-mono-s" style={{ fontSize: 12, color: t === "perfect play" ? "var(--white)" : "var(--muted)" }}>{t}</span>
            <span style={{ height: 13, borderRadius: 3, background: "rgba(148,163,184,0.10)" }}><span style={{ display: "block", height: 13, borderRadius: 3, width: Math.min(100, 300 * Math.abs(v)) + "%", background: v < 0 ? (t === "perfect play" ? "#fbbf24" : "#f87171") : "#34d399" }} /></span>
            <span className="t-mono-s" style={{ fontSize: 12, color: "var(--white)", textAlign: "right" }}>{v < 0 ? "−" : "+"}{Math.abs(v).toFixed(3)}</span>
          </div>
        ))}
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOUR CHIPS" value={(chips > 0 ? "+" : "") + chips} accent={chips >= 0 ? "#34d399" : "#f87171"} />
        <StatReadout label="HANDS" value={hands} />
        <StatReadout label="YOUR AVERAGE PER HAND" value={hands ? (chips < 0 ? "−" : "+") + Math.abs(chips / hands).toFixed(2) : "—"} accent="#fbbf24" />
        <StatReadout label="THE AI BLUFFS WITH J" value={sg("0p") + "%"} accent="#c084fc" />
      </div>
      <div style={{ padding: "12px 14px", border: "1px solid var(--border)", borderRadius: 6, background: "rgba(13,24,52,0.4)" }}>
        <div className="t-mono-s" style={{ color: "var(--violet-lt)", fontSize: 11, marginBottom: 8 }}>WHAT THE AI HAS LEARNED</div>
        <table className="t-mono-s" style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", color: "var(--muted)" }}>
          <thead><tr><th style={{ textAlign: "left", fontWeight: 400, padding: "3px 0" }}>its card</th>{CARD.map((k) => <th key={k} style={{ color: "#c084fc", padding: "3px 0" }}>{k}</th>)}</tr></thead>
          <tbody>{[["bets if you check", "p"], ["calls if you bet", "b"]].map(([t, h]) => <tr key={h}><td style={{ padding: "3px 0" }}>{t}</td>{[0, 1, 2].map((k) => <td key={k} style={{ textAlign: "center", color: "var(--white)", padding: "3px 0" }}>{sg(k + h)}%</td>)}</tr>)}</tbody>
        </table>
      </div>
      <Toggle label="// TELL ME THE PERFECT PLAY" value={hint} onChange={setHint} tone="violet" />
      <DemoButton onClick={newHand}>NEW HAND</DemoButton>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Kuhn poker is the smallest interesting poker: a 3-card deck of J, Q and K, one
        card each, one round of betting. It is small enough to <i>solve</i> exactly,
        and it still has bluffing. This AI taught itself by{" "}
        <b>Counterfactual Regret Minimization (CFR)</b>:
      </DemoP>
      <DemoUL>
        <DemoLI>
          It plays the game against itself tens of thousands of times.
        </DemoLI>
        <DemoLI>
          After each one it asks, for every decision, how much it regrets <i>not</i>{" "}
          having played each other action.
        </DemoLI>
        <DemoLI>
          It shifts toward the actions it regretted not taking, and the average of
          those strategies provably converges to a <b>Nash equilibrium</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The result is genuinely game-theoretic behavior. Notice that it{" "}
        <b>bluffs with the Jack</b> about one time in three and calls
        your bet with the Queen about as often, the unexploitable mix that the math prescribes. You can win individual hands, since it is still a card game, but
        over many hands you cannot beat it. CFR is the same algorithm, scaled up
        massively, behind the bots that solved heads-up limit hold'em and beat pros at
        no-limit.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Poker is the canonical <b>imperfect-information</b> game. You cannot see the cards of the opponent, so minimax doesn't apply and good play <i>requires</i> randomized
        bluffing. <b>Counterfactual Regret Minimization (CFR)</b>, the self-play algorithm
        here, is the breakthrough that made it tractable: minimize regret over many
        iterations and the average strategy provably converges to a Nash equilibrium.
      </DemoP>
      <DemoP>
        This is real game theory, not a heuristic. The same CFR family, scaled massively with state abstraction and deep nets, produced
        Libratus and Pluribus, the bots that
        beat professionals at no-limit hold'em. The regret-matching idea connects to online
        learning and the explore/exploit problems elsewhere in the lab, and "play an
        unexploitable mixed strategy" is a principle that reaches into security and
        adversarial ML.
      </DemoP>
    </>
  );

  return (
    <DemoLayout guide={GUIDE} topic="GAME · GAME THEORY (CFR)" title="Heads-Up Poker"
      subtitle="A poker AI that trained itself to a Nash equilibrium with counterfactual regret, bluffs and all."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Three cards: J, Q and K. Each player gets one and puts in one chip. You act first: check or bet one more chip. The higher card wins. The table shows what the AI has learned, and the bars what different styles of play bring you per hand.",
  tries: [
    { ask: "Does the AI bluff?",
      set: {  }, do: ["NEW HAND"], after: 700, check: ["THE AI BLUFFS WITH J > 20", "THE AI BLUFFS WITH J < 45"],
      see: "If you check, it bets with J in about a third of the cases, although J never wins.",
      why: "Without bluffs, everyone would fold when it bets. With too many, everyone would call. One third makes both equally good for you." },
    { ask: "What is the best you can do?",
      set: { "// TELL ME THE PERFECT PLAY": true }, do: ["NEW HAND"], after: 700, check: ["THE AI BLUFFS WITH J < 37"],
      see: "Even perfect play brings about −0.056 chips per hand.",
      why: "You have to act first and give away information. The exact value is −1/18. Nobody can do better against this AI." },
    { ask: "What does a bad style cost?",
      set: {  }, do: ["NEW HAND"], after: 500, check: ["THE AI BLUFFS WITH J < 37"],
      see: "Look at the bars. Always putting money in costs twice as much as perfect play, and deciding at random three times as much.",
      why: "The AI does not look for your weaknesses. It only makes sure that no style brings you more than −1/18." },
  ],
  math: [String.raw`R_a \leftarrow R_a + \left( u_a - \bar u \right), \qquad p_a = \frac{\max(R_a, 0)}{\sum_b \max(R_b, 0)}`, "R is the regret: how much better action a would have been than the current mix. Actions with much regret are played more often. The average of all mixes comes closer and closer to the perfect one."],
  trap: "Using the last strategy instead of the average. The last one keeps swinging back and forth. Only the average over all rounds converges.",
  say: "Counterfactual regret minimization plays against itself and minimizes regret at every information set. In two-player zero-sum games, the average strategy converges to a Nash equilibrium. Kuhn poker is solvable by hand, with a value of −1/18 for the first player. Libratus used the same family of methods for no-limit hold'em.",
};

window.mountDemo(<PokerDemo />);
