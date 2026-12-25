// demos/replicator-dynamics.jsx — evolutionary game theory on the simplex.
// A population of three strategies evolves by the replicator equation
// x_i' = x_i ( f_i(x) - phi(x) ), f_i = (A x)_i, phi = x . A x. Strategies that
// beat the average grow. On the 2-simplex (triangle) you see the iconic
// behavior: Rock-Paper-Scissors cycles in closed orbits around the center,
// coordination games flow to a corner, a dominated game collapses to one vertex.
// Real replicator ODE (Euler), real payoff matrices, drag the start point.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 430, COL = ["#60a5fa", "#34d399", "#f472b6"], DT = 0.05;
const GAMES = {
  rps: { label: "Rock, paper, scissors", names: ["rock", "paper", "scissors"], A: (w) => [[0, -1, w], [w, 0, -1], [-1, w, 0]] },
  coord: { label: "Everyone the same", names: ["A", "B", "C"], A: () => [[1, 0, 0], [0, 0.8, 0], [0, 0, 0.6]] },
  hawk: { label: "Hawks and doves", names: ["hawk", "dove", "bully"], A: () => [[-1, 2, 2], [0, 1, 0], [0, 2, 1]] },
};
const rate = (x, A) => { const f = A.map((r) => r[0] * x[0] + r[1] * x[1] + r[2] * x[2]), m = f[0] * x[0] + f[1] * x[1] + f[2] * x[2]; return x.map((v, i) => v * (f[i] - m)); };
// Fourth-order steps. Simple Euler steps would slowly drift outward and break the closed circles.
function step(x, A, h = DT) { const add = (a, b, s) => a.map((v, i) => v + s * b[i]), k1 = rate(x, A), k2 = rate(add(x, k1, h / 2), A), k3 = rate(add(x, k2, h / 2), A), k4 = rate(add(x, k3, h), A), y = x.map((v, i) => Math.max(1e-9, v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]))), s = y[0] + y[1] + y[2]; return y.map((v) => v / s); }
const TRI = [[190, 26], [14, 336], [366, 336]], toXY = (x) => [0, 1].map((k) => x[0] * TRI[0][k] + x[1] * TRI[1][k] + x[2] * TRI[2][k]);
const fromXY = (px, py) => { const a = (TRI[1][1] - py) / (TRI[1][1] - TRI[0][1]), c = (px - TRI[1][0] - a * (TRI[0][0] - TRI[1][0])) / (TRI[2][0] - TRI[1][0]); return [a, 1 - a - c, c]; };

function ReplicatorDynamicsDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [game, setGame] = _useState("rps");
  const [win, setWin] = _useState(1);
  const [start, setStart] = _useState([0.5, 0.3, 0.2]);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  const g = GAMES[game], A = g.A(win), key = game + win + start.join(); if (!run.current || run.current.key !== key) run.current = { key, x: start, hist: [start] };
  const s = run.current, go = (n) => { const s = run.current; for (let i = 0; i < n; i++) { s.x = step(s.x, A); s.hist.push(s.x); } }, away = (x) => Math.sqrt(x.reduce((a, v) => a + (v - 1 / 3) ** 2, 0) / (2 / 3)), big = s.x.indexOf(Math.max(...s.x)), fit = A.map((r) => r[0] * s.x[0] + r[1] * s.x[1] + r[2] * s.x[2]), avg = fit.reduce((a, v, i) => a + v * s.x[i], 0);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    ctx.fillStyle = "rgba(148,163,184,0.05)"; ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1.4; ctx.beginPath(); TRI.forEach((p) => ctx.lineTo(...p)); ctx.closePath(); ctx.fill(); ctx.stroke(); g.names.forEach((n, i) => write("all " + n, TRI[i][0] + [0, -14, 14][i], TRI[i][1] + [-10, 16, 16][i], COL[i], "600 11px JetBrains Mono, monospace", ["center", "left", "right"][i]));
    const N = 11; for (let i = 1; i < N; i++) for (let j = 1; j < N - i; j++) { const x = [i / N, j / N, (N - i - j) / N], d = rate(x, A), [px, py] = toXY(x), [qx, qy] = toXY(x.map((v, k) => v + d[k])), L = Math.hypot(qx - px, qy - py); if (L < 0.4) continue; const l = Math.min(15, 5 + L * 0.12), ux = (qx - px) / L, uy = (qy - py) / L; ctx.strokeStyle = ctx.fillStyle = "rgba(148,163,184,0.55)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px - ux * l / 2, py - uy * l / 2); ctx.lineTo(px + ux * l / 2, py + uy * l / 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(px + ux * (l / 2 + 3), py + uy * (l / 2 + 3)); ctx.lineTo(px + ux * (l / 2 - 2) - uy * 2.6, py + uy * (l / 2 - 2) + ux * 2.6); ctx.lineTo(px + ux * (l / 2 - 2) + uy * 2.6, py + uy * (l / 2 - 2) - ux * 2.6); ctx.fill(); }
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.beginPath(); const from = Math.max(0, s.hist.length - 6000), st = Math.max(1, Math.floor((s.hist.length - from) / 2000)); for (let i = from; i < s.hist.length; i += st) ctx.lineTo(...toXY(s.hist[i])); ctx.stroke(); const [ax, ay] = toXY(s.hist[0]), [bx, by] = toXY(s.x); ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(ax, ay, 5, 0, 7); ctx.stroke(); ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, 8, 0, 7); ctx.fill(); ctx.stroke(); write("each point is a mix of the three. Click to start somewhere else", 190, 372, "#94a3b8", undefined, "center");
    // shares over time
    const T = Math.max(40, (s.hist.length - 1) * DT), a = window.drawAxes(ctx, [420, 26, W - 8, 216], { x: [0, T], y: [0, 1], xTicks: window.niceTicks(0, T, 5), yTicks: [0, 0.5, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "time" }); write("SHARE OF THE POPULATION OVER TIME", 392, 11); const sk = Math.max(1, Math.floor(s.hist.length / 900)); COL.forEach((c, k) => { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < s.hist.length; i += sk) ctx.lineTo(a.sx(i * DT), a.sy(s.hist[i][k])); ctx.stroke(); });
    // who earns more than average right now
    write("PAYOFF NOW, COMPARED WITH THE AVERAGE", 392, 262); const lim = Math.max(0.5, ...fit.map((v) => Math.abs(v - avg))), mid = 584; fit.forEach((v, i) => { const y = 276 + i * 44, d = v - avg, w = Math.abs(d) / lim * 96; write(g.names[i], 392, y + 16, COL[i], "11px JetBrains Mono, monospace"); ctx.fillStyle = COL[i]; ctx.globalAlpha = d > 0 ? 0.9 : 0.35; ctx.fillRect(d > 0 ? mid : mid - w, y + 4, w, 18); ctx.globalAlpha = 1; if (s.x[i] > 0.005 && Math.abs(d) > 0.01) write(d > 0 ? "grows" : "shrinks", d > 0 ? mid - 8 : mid + 8, y + 17, "#cbd5e1", "10px JetBrains Mono, monospace", d > 0 ? "right" : "left"); }); ctx.strokeStyle = "rgba(148,163,184,0.6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mid, 274); ctx.lineTo(mid, 394); ctx.stroke();
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 100); go(k); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);
  const click = (e) => { const x = fromXY(...window.pixelAt(e, W, H)); if (x.every((v) => v > 0.005)) setStart(x); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(2000); setTick((v) => v + 1); }}>SKIP 100</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStart([0.5, 0.3, 0.2]); run.current = null; setTick((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// GAME" value={game} onChange={(v) => { setRunning(false); setGame(v); }} options={Object.entries(GAMES).map(([value, o]) => ({ value, label: o.label }))} help="Everyone the same: meeting your own kind pays, and A pays most. Hawks and doves: hawks fight, doves share, bullies only threaten." />
      <Slider label="// WHAT A WIN PAYS" min={0.5} max={2} step={0.1} value={win} onChange={setWin} tone="violet" help="Only for rock, paper, scissors. A loss always costs 1." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="POPULATION NOW" value={s.x.map((v) => Math.round(v * 100) + "%").join(" / ")} accent="#fbbf24" />
        <StatReadout label="MOST COMMON" value={g.names[big]} accent={COL[big]} />
        <StatReadout label="DISTANCE FROM AN EVEN MIX" value={away(s.x).toFixed(2)} accent="#e2e8f0" />
        <StatReadout label="TIME" value={Math.round((s.hist.length - 1) * DT)} />
      </div>
      <Legend items={g.names.map((n, i) => ({ color: COL[i], label: n }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Imagine a large population. Everyone always plays the same strategy and meets others
        at random. Whoever earns more than <b>average</b> has more followers next time. Nobody
        thinks or plans.
      </DemoP>
      <DemoUL>
        <DemoLI>
          In <b>rock, paper, scissors</b> success destroys itself. Much rock feeds paper, much
          paper feeds scissors, and the mix runs in circles.
        </DemoLI>
        <DemoLI>
          If meeting your own kind pays, the group that is <b>large enough</b> at the start
          takes over, even if it is not the best one.
        </DemoLI>
        <DemoLI>
          With hawks and doves, a <b>mix</b> can be stable. Rare strategies earn more there,
          so they come back.
        </DemoLI>
      </DemoUL>
      <DemoP>
        A point where nothing changes is a balance, but only some are <b>stable</b>. What
        counts is what happens after a small push. The slider for the win shows all three
        cases: back to the middle, around it, or away from it.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Replicator dynamics is the foundation of <b>evolutionary game theory</b>: modeling animal behavior, the spread of conventions and languages, and the rise and fall of strategies in
        markets and ecosystems. The fixed points are exactly the Nash equilibria, but it adds the
        crucial idea of an <b>evolutionarily stable strategy</b> (one that resists invasion), and it's
        the continuous-time cousin of the discrete <a href={`${window.__DM_BASE || "../../"}visualize/regret-matching/`}>regret-matching</a>{" "}
        learning on the same games.
      </DemoP>
      <DemoP>
        The cycling you see is not a bug. It is the central cautionary tale of <b>multi-agent
        learning</b>. Gradient-style dynamics on games (including <a href={`${window.__DM_BASE || "../../"}visualize/gan/`}>GAN</a>{" "}
        training and competitive multi-agent RL) can orbit an equilibrium forever instead of converging,
        which is why people use time-averaging, optimism, or regularization to damp the rotation. The
        same simplex picture explains why "the agents keep changing strategies" can be perfectly healthy:
        the <i>average</i> behavior is sitting right at the Nash point in the middle.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Replicator Dynamics"
      subtitle="Evolution on a triangle: what earns more, grows"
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
  read: ["Each point of the triangle is a mix of three strategies. A corner means that everybody plays the same.","Arrows show where the mix moves, and the yellow line is its path.","The bars show who earns more than the average right now."],
  tries: [
    { ask: "Does rock, paper, scissors ever settle?",
      set: { "// WHAT A WIN PAYS": 1 }, do: ["RESET", "SKIP 100"], after: 400, check: ["DISTANCE FROM AN EVEN MIX > 0.15"],
      see: "The path is a closed loop. The mix runs through the same states forever.",
      why: "Whatever is common feeds what beats it. With equal wins and losses nothing pushes the mix inward or outward." },
    { ask: "What if a win pays more than a loss costs?",
      set: { "// WHAT A WIN PAYS": 1.5 }, do: ["RESET", "SKIP 100"], after: 400, check: ["DISTANCE FROM AN EVEN MIX < 0.05"],
      see: "The path spirals into the middle and stays there.",
      why: "Now any mixed group earns more than a uniform one, and rare strategies gain. Try 0.7 as well: the path then spirals outward." },
    { ask: "Does the best strategy always win?",
      set: { "// GAME": "Everyone the same" }, do: ["RESET", "SKIP 100"], after: 400, check: ["MOST COMMON = A"],
      see: "A takes over. Then click near the corner “all C” and run again: C wins, although it pays least.",
      why: "Meeting your own kind pays, so size matters. A worse habit stays if almost everyone already has it." },
  ],
  math: [String.raw`\dot{x}_i = x_i\big[(A x)_i - x^{\top} A x\big]`, "The share x of strategy i grows if its payoff (Ax) is above the average payoff of the whole population."],
  trap: "Taking every resting point for a result of evolution. At the corners nothing changes either, simply because a strategy with share 0 cannot grow.",
  say: "Every Nash equilibrium is a rest point of the replicator dynamics, and every evolutionarily stable strategy attracts nearby states. The opposite is not true in general.",
};

window.mountDemo(<ReplicatorDynamicsDemo />);
