// demos/pd-tournament.jsx — Axelrod's iterated prisoner's dilemma tournament.
// A round-robin where classic strategies (TitForTat, AllD, Grim, Pavlov, ...)
// play repeated PD against each other; total score ranks them. The famous
// result: nice, reciprocal strategies (TitForTat) win, and cooperation emerges
// among reciprocators even though defection dominates any single round. Real
// deterministic strategies, real PD payoffs, optional execution noise.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 450, GENS = 60, REPEAT = 12;
const payoff = (me, you) => (me ? (you ? 3 : 0) : you ? 5 : 1);   // true = cooperate
const PLAYERS = [
  { name: "Tit for tat", rule: "copies your last move", col: "#34d399", f: (h, o) => (o.length ? o[o.length - 1] : true) },
  { name: "Grim", rule: "never forgives", col: "#f472b6", f: (h, o, r, m) => { if (o.length && !o[o.length - 1]) m.hurt = true; return !m.hurt; } },
  { name: "Pavlov", rule: "repeats what worked", col: "#22d3ee", f: (h, o) => (h.length ? h[h.length - 1] === o[o.length - 1] : true) },
  { name: "Tit for two tats", rule: "forgives one slip", col: "#a78bfa", f: (h, o) => !(o.length > 1 && !o[o.length - 1] && !o[o.length - 2]) },
  { name: "Always nice", rule: "always cooperates", col: "#60a5fa", f: () => true },
  { name: "Random", rule: "flips a coin", col: "#94a3b8", f: (h, o, r) => r() < 0.5 },
  { name: "Always mean", rule: "always defects", col: "#fb923c", f: () => false },
];
function tournament(rounds, noise, seed) {
  const r = window.repeatableRandom(seed), n = PLAYERS.length, M = PLAYERS.map(() => new Array(n).fill(0)); let coop = 0, all = 0;
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) for (let q = 0; q < REPEAT; q++) { const a = [], b = [], ma = {}, mb = {}; let sa = 0, sb = 0; for (let t = 0; t < rounds; t++) { let x = PLAYERS[i].f(a, b, r, ma), y = PLAYERS[j].f(b, a, r, mb); if (r() < noise) x = !x; if (r() < noise) y = !y; sa += payoff(x, y); sb += payoff(y, x); a.push(x); b.push(y); coop += x + y; all += 2; } const k = REPEAT * rounds; if (i === j) M[i][i] += (sa + sb) / 2 / k; else { M[i][j] += sa / k; M[j][i] += sb / k; } }
  const score = M.map((row) => row.reduce((a, b) => a + b, 0) / n), order = score.map((_, i) => i).sort((a, b) => score[b] - score[a]);
  // then let the population follow the score: good strategies get more followers
  const pop = [new Array(n).fill(1 / n)]; for (let g = 0; g < GENS; g++) { const p = pop[g], f = M.map((row) => row.reduce((s, v, j) => s + v * p[j], 0)), avg = f.reduce((s, v, i) => s + v * p[i], 0); pop.push(p.map((v, i) => v * f[i] / avg)); }
  return { M, score, order, pop, coop: coop / all };
}

function PdTournamentDemo() {
  const canvasRef = _useRef(null);
  const [rounds, setRounds] = _useState(60);
  const [noise, setNoise] = _useState(0);
  const [seed, setSeed] = _useState(1);
  const t = _useMemo(() => tournament(rounds, noise, seed), [rounds, noise, seed]), end = t.pop[GENS], lead = end.indexOf(Math.max(...end));

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    write("POINTS PER ROUND AGAINST ALL SEVEN", 0, 11); t.order.forEach((i, k) => { const p = PLAYERS[i], y = 24 + k * 30; write(p.name, 0, y + 10, p.col, "600 11px JetBrains Mono, monospace"); write(p.rule, 0, y + 21); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(128, y, 210, 22); ctx.fillStyle = p.col; ctx.globalAlpha = 0.85; ctx.fillRect(128, y, 210 * t.score[i] / 4.5, 22); ctx.globalAlpha = 1; write(t.score[i].toFixed(2), 346, y + 15, "#e2e8f0", "600 12px JetBrains Mono, monospace"); });
    const X = 488, C = 30; write("ROW AGAINST COLUMN: POINTS PER ROUND OF THE ROW", 400, 11); t.order.forEach((i, a) => { write(PLAYERS[i].name.replace("Tit for two tats", "Two tats"), X - 6, 24 + a * C + 19, PLAYERS[i].col, undefined, "right"); t.order.forEach((j, b) => { const v = t.M[i][j], q = Math.max(0, Math.min(1, v / 5)); ctx.fillStyle = v >= 3 ? `rgba(52,211,153,${0.25 + (q - 0.6) * 1.8})` : v >= 1.6 ? "rgba(148,163,184,0.22)" : `rgba(248,113,113,${0.2 + (1.6 - v) * 0.3})`; ctx.fillRect(X + b * C + 1, 24 + a * C + 1, C - 2, C - 2); write(v.toFixed(1), X + b * C + C / 2, 24 + a * C + 18, "#e2e8f0", undefined, "center"); }); });
    const x0 = 36, x1 = W - 132, y0 = 264, y1 = H - 26, SX = (g) => x0 + g / GENS * (x1 - x0), SY = (v) => y1 - v * (y1 - y0); write("IF GOOD STRATEGIES GET MORE FOLLOWERS: SHARE OF EACH OVER 60 GENERATIONS", 0, 252); const low = t.pop.map(() => 0); [...t.order].reverse().forEach((i) => { ctx.fillStyle = PLAYERS[i].col; ctx.globalAlpha = 0.85; ctx.beginPath(); t.pop.forEach((p, g) => ctx.lineTo(SX(g), SY(low[g] + p[i]))); for (let g = GENS; g >= 0; g--) ctx.lineTo(SX(g), SY(low[g])); ctx.fill(); ctx.globalAlpha = 1; const m = low[GENS] + end[i] / 2; if (end[i] > 0.05) write(PLAYERS[i].name + " " + Math.round(100 * end[i]) + "%", x1 + 6, SY(m) + 3, PLAYERS[i].col); t.pop.forEach((p, g) => { low[g] += p[i]; }); });
    write("start", x0, y1 + 13); write("60 generations", x1, y1 + 13, undefined, undefined, "right"); write("100%", x0 - 6, y0 + 4, undefined, undefined, "right"); write("0%", x0 - 6, y1 + 3, undefined, undefined, "right");
  }, [t]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// ROUNDS PER MATCH" min={1} max={200} step={1} value={rounds} onChange={setRounds} help="How often two players meet. With 1 there is no future to protect." />
      <Slider label="// MISTAKES" min={0} max={0.2} step={0.01} value={noise} onChange={setNoise} tone="violet" help="Chance that a move comes out the wrong way by accident." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>PLAY AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TOURNAMENT WINNER" value={PLAYERS[t.order[0]].name} accent={PLAYERS[t.order[0]].col} />
        <StatReadout label="LAST PLACE" value={PLAYERS[t.order[6]].name} accent={PLAYERS[t.order[6]].col} />
        <StatReadout label="LARGEST GROUP AT THE END" value={PLAYERS[lead].name} accent={PLAYERS[lead].col} />
        <StatReadout label="ALWAYS MEAN AT THE END" value={Math.round(100 * end[6]) + "%"} accent="#fb923c" />
        <StatReadout label="COOPERATIVE MOVES" value={Math.round(100 * t.coop) + "%"} accent="#34d399" />
      </div>
      <Legend items={[{ color: "#34d399", label: "3 or more points" }, { color: "#f87171", label: "exploited or at war" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two players choose at the same time. If both cooperate, each gets 3 points. If both
        defect, each gets 1. If only one defects, that one gets 5 and the other gets nothing.
        In a <b>single</b> game defecting is always better.
      </DemoP>
      <DemoUL>
        <DemoLI>
          If the same two meet <b>again and again</b>, a defection can be answered. Being mean
          then costs more than it brings.
        </DemoLI>
        <DemoLI>
          The strategies at the top never defect first, but they <b>hit back</b>. “Always
          nice” does not, and pays for it.
        </DemoLI>
        <DemoLI>
          No strategy is the best in every group. The result depends on <b>who else</b> takes
          part.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The lower picture goes one step further. Strategies that do well get more followers.
        “Always mean” lives on those it can exploit. When they are gone, it dies out as well.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The iterated prisoner's dilemma is the canonical model for the <b>evolution of cooperation</b>: in biology (reciprocal altruism), economics (repeated trade and contracts), and the design of
        multi-agent and LLM-agent systems where self-interested agents must coordinate. It's the
        repeated-game complement to the one-shot Nash analysis you see in
        <a href={`${window.__DM_BASE || "../../"}visualize/regret-matching/`}> regret matching</a>, and the
        strategy ecology connects directly to <a href={`${window.__DM_BASE || "../../"}visualize/replicator-dynamics/`}>replicator
        dynamics</a>: run an evolutionary version and reciprocal cooperators take over the population.
      </DemoP>
      <DemoP>
        The deeper lessons generalize: cooperation needs a long enough <b>shadow of the future</b> (the
        ROUNDS knob), and robustness to <b>noise</b> favors <i>forgiveness</i> over pure retaliation, a direct design principle for any system of interacting agents, including AI ones negotiating,
        trading, or moderating each other. It's also a clean reminder that "rational in one shot" and
        "rational over time" can point in opposite directions.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Iterated Prisoner's Dilemma Tournament"
      subtitle="When does it pay to be nice?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Seven strategies play the prisoner's dilemma against each other many times.","The table shows how many points the row player gets against each column.","The lower picture shows what happens if successful strategies get more followers."],
  tries: [
    { ask: "Who wins if they meet again and again?",
      set: { "// ROUNDS PER MATCH": 60, "// MISTAKES": 0 }, do: [], after: 400, check: ["ALWAYS MEAN AT THE END < 5", "LAST PLACE = Random"],
      see: "The top places go to strategies that never defect first. “Always mean” dies out.",
      why: "Nice strategies earn 3 points per round with each other. “Always mean” gets 5 once and then only 1." },
    { ask: "And if they meet only once?",
      set: { "// ROUNDS PER MATCH": 1, "// MISTAKES": 0 }, do: [], after: 400, check: ["TOURNAMENT WINNER = Always mean", "ALWAYS MEAN AT THE END > 80"],
      see: "“Always mean” wins and takes over the whole population.",
      why: "Without a next round nobody can answer. Defecting pays more, whatever the other one does." },
    { ask: "What do mistakes change?",
      set: { "// ROUNDS PER MATCH": 60, "// MISTAKES": 0.05 }, do: [], after: 400, check: ["LARGEST GROUP AT THE END = Tit for two tats"],
      see: "Grim may still win the tournament, but in the long run the forgiving strategy has the largest group.",
      why: "One accident starts a war between two unforgiving players. A strategy that overlooks one slip gets back to cooperation." },
  ],
  math: [String.raw`T > R > P > S, \qquad 2R > T + S, \qquad \delta \ge \frac{T - R}{T - P} \;\Rightarrow\; \text{cooperation can last}`, "Here T = 5, R = 3, P = 1, S = 0. If the chance δ of another round is at least 0.5, Grim makes cooperation worthwhile."],
  trap: "Saying that tit for tat is the best strategy. It never beats anyone in a single match, and here it does not even win. It does well because it gets good results with many different partners.",
  say: "Axelrod's lesson was: be nice, hit back, forgive and be clear. The result depends on the field, the number of rounds and the noise. With noise, generous strategies do better.",
};

window.mountDemo(<PdTournamentDemo />);
