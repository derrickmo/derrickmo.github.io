// demos/regret-matching.jsx — no-regret learning converges to Nash. Two players
// in a normal-form game both update their mixed strategy by regret matching
// (strategy proportional to positive cumulative regret). The AVERAGE strategy
// provably converges to a Nash equilibrium; exploitability -> 0. Real exact
// regret-matching (the normal-form core of CFR, the algorithm behind superhuman
// poker). Several games incl. zero-sum (RPS, matching pennies, biased RPS) and
// general-sum (prisoner's dilemma).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 430, MAXN = 5000;
const GAMES = {
  rps: { label: "Rock, paper, scissors", acts: ["rock", "paper", "scissors"], A: [[0, -1, 1], [1, 0, -1], [-1, 1, 0]], nash: [1 / 3, 1 / 3, 1 / 3] },
  biased: { label: "Rock pays double", acts: ["rock", "paper", "scissors"], A: [[0, -1, 2], [1, 0, -1], [-2, 1, 0]], nash: [1 / 4, 1 / 2, 1 / 4] },
  pd: { label: "Prisoner's dilemma", acts: ["cooperate", "defect"], A: [[3, 0], [5, 1]], B: [[3, 5], [0, 1]], nash: [0, 1] },
};
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = (v) => { const s = v.reduce((a, b) => a + b, 0); return s > 1e-12 ? v.map((x) => x / s) : v.map(() => 1 / v.length); }, fromRegret = (R) => norm(R.map((v) => Math.max(0, v)));
// what each action of the two players pays against the other one's mix
const pay = (g, p, q) => { const B = g.B || g.A.map((r) => r.map((v) => -v)); return [g.A.map((r) => dot(r, q)), q.map((_, j) => p.reduce((s, v, i) => s + v * B[i][j], 0))]; };
function newRun(g) { const n = g.acts.length; return { R: [g.acts.map((_, i) => (i === 0 ? 1 : 0)), g.acts.map((_, i) => (i === 1 ? 0.5 : 0))], sum: [new Array(n).fill(0), new Array(n).fill(0)], n: 0, hist: [] }; }
function round(s, g, stubborn) {
  const p = fromRegret(s.R[0]), q = stubborn ? g.acts.map((_, i) => (i === 0 ? 0.5 : 0.5 / (g.acts.length - 1))) : fromRegret(s.R[1]), [u, v] = pay(g, p, q), a = dot(p, u), b = dot(q, v);
  for (let i = 0; i < p.length; i++) { s.sum[0][i] += p[i]; s.sum[1][i] += q[i]; s.R[0][i] += u[i] - a; s.R[1][i] += v[i] - b; }
  s.now = [p, q]; s.n++; const P = norm(s.sum[0]), Q = norm(s.sum[1]), [U, V] = pay(g, P, Q); s.gap = Math.max(...U) - dot(P, U) + Math.max(...V) - dot(Q, V); s.hist.push([p[0], P[0], s.gap]);
}

function RegretMatchingDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [game, setGame] = _useState("rps");
  const [stubborn, setStubborn] = _useState(false);
  const [speed, setSpeed] = _useState(20);
  const [running, setRunning] = _useState(false);
  const [reset, setReset] = _useState(0);
  const [, setTick] = _useState(0);
  const g = GAMES[game], key = game + stubborn + reset; if (!run.current || run.current.key !== key) { run.current = newRun(g); run.current.key = key; }
  const s = run.current, go = (n) => { for (let i = 0; i < n && run.current.n < MAXN; i++) round(run.current, g, stubborn); };
  const avg = s.sum.map(norm), now = s.now || [fromRegret(s.R[0]), stubborn ? g.acts.map((_, i) => (i === 0 ? 0.5 : 0.5 / (g.acts.length - 1))) : fromRegret(s.R[1])];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const n = g.acts.length, PW = 236; [0, 1].forEach((k) => {
      const ox = k * 252, bw = PW / n, base = 160, Y = (v) => base - v * 128; write(k ? (stubborn ? "PLAYER 2 NEVER CHANGES" : "PLAYER 2") : "PLAYER 1", ox, 11, "#cbd5e1"); ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, base); ctx.lineTo(ox + PW, base); ctx.stroke();
      g.acts.forEach((t, i) => { const x = ox + i * bw + 8, w = (bw - 16) / 2; ctx.fillStyle = "#60a5fa"; ctx.fillRect(x, Y(now[k][i]), w - 2, base - Y(now[k][i])); ctx.fillStyle = "#c084fc"; if (s.n) ctx.fillRect(x + w, Y(avg[k][i]), w - 2, base - Y(avg[k][i])); if (!stubborn) { ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 3, Y(g.nash[i])); ctx.lineTo(x + 2 * w + 1, Y(g.nash[i])); ctx.stroke(); } if (s.n) write(Math.round(avg[k][i] * 100) + "%", x + 1.5 * w - 1, Y(avg[k][i]) - 6, "#e2e8f0", "10px JetBrains Mono, monospace", "center"); write(t, x + w, base + 13, "#cbd5e1", "10px JetBrains Mono, monospace", "center"); });
    });
    // regrets
    const X = 512; write("REGRET OF PLAYER 1 SO FAR", X, 11); const mx = Math.max(1, ...s.R[0].map(Math.abs)), mid = X + 118; s.R[0].forEach((v, i) => { const y = 26 + i * 44, w = Math.abs(v) / mx * 84; write(g.acts[i], X, y + 8, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = v > 0 ? "#fbbf24" : "rgba(148,163,184,0.35)"; ctx.fillRect(v > 0 ? mid : mid - w, y + 14, w, 14); write((v < 0 ? "−" : "") + Math.abs(v).toFixed(1), v > 0 ? mid - 6 : mid + 6, y + 25, "#e2e8f0", "10px JetBrains Mono, monospace", v > 0 ? "right" : "left"); }); ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mid, 34); ctx.lineTo(mid, 30 + n * 44 - 14); ctx.stroke();
    // over time
    const N = Math.max(100, s.n), st = Math.max(1, Math.floor(s.n / 600)), a = window.drawAxes(ctx, [36, 212, 356, H - 26], { x: [0, N], y: [0, 1], xTicks: window.niceTicks(0, N, 4), xFmt: (v) => v.toLocaleString(), yTicks: [0, 0.5, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "rounds" }); write(`HOW OFTEN PLAYER 1 PLAYS ${g.acts[0].toUpperCase()}`, 0, 199);
    if (!stubborn) { ctx.strokeStyle = "#34d399"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(36, a.sy(g.nash[0])); ctx.lineTo(356, a.sy(g.nash[0])); ctx.stroke(); ctx.setLineDash([]); } [["#60a5fa", 0, 1.2], ["#c084fc", 1, 2.6]].forEach(([c, k, w]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < s.n; i += st) ctx.lineTo(a.sx(i + 1), a.sy(s.hist[i][k])); ctx.stroke(); });
    const b = window.drawAxes(ctx, [432, 212, W - 8, H - 26], { x: [0, N], y: [-3, 1], xTicks: window.niceTicks(0, N, 4), xFmt: (v) => v.toLocaleString(), yTicks: [-3, -2, -1, 0, 1], yFmt: (v) => String(+(10 ** v).toFixed(3)), xLabel: "rounds" }); write("WHAT A PERFECT OPPONENT COULD STILL GAIN PER ROUND", 396, 199); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < s.n; i += st) ctx.lineTo(b.sx(i + 1), b.sy(Math.max(-3, Math.min(1, Math.log10(Math.max(1e-9, s.hist[i][2])))))); ctx.stroke();
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, speed); go(k); if (k) setTick((v) => v + 1); if (run.current.n >= MAXN) { setRunning(false); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, speed, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "PLAY"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(1); setTick((v) => v + 1); }}>ONE ROUND</DemoButton>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { setRunning(false); go(1000); setTick((v) => v + 1); }}>1000 ROUNDS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setReset((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// GAME" value={game} onChange={(v) => { setRunning(false); setGame(v); }} options={Object.entries(GAMES).map(([value, o]) => ({ value, label: o.label }))} help="Rock pays double: a win with rock counts 2, so paper becomes more important." />
      <Toggle label="// PLAYER 2 NEVER CHANGES" checked={stubborn} onChange={(v) => { setRunning(false); setStubborn(v); }} help="Player 2 uses the first move half of the time, whatever happens." />
      <Slider label="// ROUNDS PER SECOND" min={1} max={200} step={1} value={speed} onChange={setSpeed} tone="violet" help="Speed of the animation only." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ROUNDS" value={s.n.toLocaleString()} />
        <StatReadout label="STILL TO GAIN" value={s.n ? s.gap.toFixed(3) : "—"} accent="#34d399" />
        <StatReadout label="AVERAGE OF PLAYER 1" value={s.n ? avg[0].map((v) => Math.round(v * 100) + "%").join(" / ") : "—"} accent="#c084fc" />
        <StatReadout label="PLAYER 1 NOW" value={now[0].map((v) => Math.round(v * 100) + "%").join(" / ")} accent="#60a5fa" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "now" }, { color: "#c084fc", label: "average so far" }, { color: "#34d399", label: "equilibrium" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        After every round each player asks: how much better off would I be if I had always
        played rock? The answer is the <b>regret</b> of rock. The next move is then chosen in
        proportion to the positive regrets.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>current</b> mix keeps running in circles. When one player likes rock, the
          other one learns paper, and so on.
        </DemoLI>
        <DemoLI>
          The <b>average</b> over all rounds settles. In these games it reaches the{" "}
          <b>Nash equilibrium</b>, where nobody gains by changing alone.
        </DemoLI>
        <DemoLI>
          Against a stubborn player the method finds the <b>best answer</b> instead.
        </DemoLI>
      </DemoUL>
      <DemoP>
        No player knows the other one's payoffs or solves the game. This simple rule, applied
        at every decision point of a card game, is the core of the poker programs that beat
        professionals.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the beating heart of <b>Counterfactual Regret Minimization (CFR)</b>. Run regret matching at every decision point of a large game and the average strategy converges to Nash.
        CFR is how Libratus and Pluribus beat top humans at no-limit poker, and the
        <a href={`${window.__DM_BASE || "../../"}play/poker/`}> poker</a> agent on this site is trained
        the same way. No-regret learning also underlies online learning, boosting, and the training
        dynamics of <a href={`${window.__DM_BASE || "../../"}visualize/gan/`}>GANs</a> (a two-player
        minimax game).
      </DemoP>
      <DemoP>
        The subtlety worth keeping: it's the <i>time-average</i> that converges, not the current strategy. The iterates can orbit the equilibrium forever (you can see the blue bars cycling).
        That distinction matters in multi-agent RL and GAN training, where people mistake a non-settling
        policy for a failure when the averaged behavior is actually at equilibrium. Regret minimization
        is also the bridge from single-agent <a href={`${window.__DM_BASE || "../../"}visualize/bandit/`}>bandits</a>
        (minimize regret against a fixed world) to games (minimize regret against an adapting opponent).
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Regret Matching to Nash"
      subtitle="Two learners reach a balance without looking for one"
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
  read: ["Blue bars show how each player plays now, violet bars the average so far.","Green lines mark the equilibrium.","The chart on the right shows how much could still be gained against the average strategies."],
  tries: [
    { ask: "Do two learners settle down?",
      set: {  }, do: ["RESET", "1000 ROUNDS"], after: 400, check: ["STILL TO GAIN < 0.15"],
      see: "The blue line keeps jumping between 0% and 100%. The violet average settles at a third.",
      why: "Each player reacts to the other, so the current play runs in circles. Over a full circle everything evens out." },
    { ask: "What if a win with rock counts double?",
      set: { "// GAME": "Rock pays double" }, do: ["RESET", "1000 ROUNDS"], after: 400, check: ["STILL TO GAIN < 0.15"],
      see: "Now paper is played half of the time, and rock only a quarter.",
      why: "Rock is more tempting, so the other player protects against it with paper. In balance rock is not played more often." },
    { ask: "What if the opponent never learns?",
      set: { "// PLAYER 2 NEVER CHANGES": true }, do: ["RESET", "1000 ROUNDS"], after: 400, check: ["STILL TO GAIN > 0.5"],
      see: "Player 1 plays only paper. It wins, but it could now be beaten easily.",
      why: "Against someone who prefers rock, paper is the best answer. Playing the equilibrium would be safe, but would win nothing." },
  ],
  math: [String.raw`R_T(a) = \sum_{t=1}^{T} \big[u(a, \sigma_t^{-i}) - u(\sigma_t)\big], \qquad \sigma_{T+1}(a) = \frac{\max(R_T(a), 0)}{\sum_{a'} \max(R_T(a'), 0)}`, "The regret of an action is what it would have brought more than the actual play. The next mix is proportional to the positive regrets."],
  trap: "Using the last strategy as the solution. Only the average converges. The current strategy can be easy to beat at any time.",
  say: "If both players have no regret on average, their average strategies form a Nash equilibrium in two-player zero-sum games. In other games one gets a coarse correlated equilibrium. CFR applies this at each information set.",
};

window.mountDemo(<RegretMatchingDemo />);
