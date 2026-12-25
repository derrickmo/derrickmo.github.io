// games/neuroevolution.jsx — birds with small networks evolve to fly through pipes. Nobody shows them
// how: the best ones of a generation have children. You can fly against the best bird yourself.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const Wc = 640, Hc = 360, H = Hc + 160;                  // the course, and the strip with curve and network below it
const R = 8, PW = 58, SPACING = 210, SPEED = 2, GRAV = 0.42, FLAP = -7, POP = 60, GOAL = 40;
const gap = (k) => Math.max(42, 70 - k);                 // half the opening of pipe k: it gets narrower
let net;   // made on first use, because the helper lives in another file
const sees = (bird, p) => [(bird.y - p.y) / 100, bird.vy / 10, (p.x - bird.x) / 300, bird.y / Hc - 0.5];
const NAMES = ["over gap", "speed", "distance", "height"];

const makePipe = (x, k) => ({ x, k, y: 100 + Math.random() * (Hc - 200) });
const makeBird = (x, w) => ({ x, w, y: Hc / 2, vy: 0, alive: true, fit: 0, score: 0 });
const ahead = (world, bird) => world.pipes.find((p) => p.x + PW > bird.x);
const fresh = (birds) => ({ pipes: [makePipe(Wc, 0), makePipe(Wc + SPACING, 1)], birds });

// One time step for all birds that still fly. Birds with weights decide for themselves.
function advance(world) {
  for (const p of world.pipes) p.x -= SPEED;
  const last = world.pipes[world.pipes.length - 1];
  if (last.x < Wc) world.pipes.push(makePipe(last.x + SPACING, last.k + 1));
  if (world.pipes[0].x + PW < 0) world.pipes.shift();
  for (const b of world.birds) {
    if (!b.alive) continue;
    const p = ahead(world, b);
    if (b.w && net.run(b.w, sees(b, p)) > 0) b.vy = FLAP;
    b.vy += GRAV; b.y += b.vy; b.fit++;
    const inside = b.x + R > p.x && b.x - R < p.x + PW;
    if (b.y < R || b.y > Hc - R || (inside && Math.abs(b.y - p.y) > gap(p.k) - R)) { b.alive = false; b.fit -= Math.abs(b.y - p.y) / 10; }
    else if (p.x + PW - SPEED <= b.x) b.score++;
  }
}

function NeuroEvolutionGame() {
  net ||= window.evoNet(4, 6, { start: 0.02 });
  const canvasRef = _useRef(null), sim = _useRef(null), live = _useRef({ mode: "ai", rate: 0.1, speed: 4, running: true });
  const [, force] = _useState(0);
  const [mode, setMode] = _useState("ai"), [speed, setSpeed] = _useState(4), [rate, setRate] = _useState(0.1), [running, setRunning] = _useState(true);
  Object.assign(live.current, { mode, rate, speed, running });

  const firstGen = () => ({ gen: 1, hist: [], champ: null, champGen: 0, mine: [], best: 0, over: false, world: fresh(Array.from({ length: POP }, () => makeBird(130, net.make()))) });
  if (!sim.current) sim.current = firstGen();

  function nextGen() {
    const s = sim.current, ranked = s.world.birds.slice().sort((a, b) => b.fit - a.fit);
    s.champ = ranked[0].w; s.champGen = s.gen; s.hist.push(ranked[0].score);
    s.world = fresh(net.next(ranked.map((b) => b.w), POP, live.current.rate).map((w) => makeBird(130, w))); s.gen++;
  }
  function step() {
    const s = sim.current; if (s.over || s.wait) return;
    advance(s.world);
    const alive = s.world.birds.some((b) => b.alive);
    if (live.current.mode === "ai") { if (!alive || s.world.birds.some((b) => b.score >= GOAL)) nextGen(); }
    else if (!alive) { s.over = true; s.mine.push(s.world.birds[0].score); s.best = Math.max(s.best, s.world.birds[0].score); }
  }
  function round(m = live.current.mode) {
    const s = sim.current; s.over = false; s.wait = m !== "ai";   // your round begins with your first flap
    s.world = m === "ai" ? fresh(net.next(s.champ ? [s.champ, s.champ] : [net.make(), net.make()], POP, live.current.rate).map((w) => makeBird(130, w)))
      : fresh(m === "versus" ? [makeBird(108, null), makeBird(162, s.champ || net.make())] : [makeBird(130, null)]);
  }
  function flap() {
    if (live.current.mode === "ai") return;
    if (sim.current.over) { round(); return; }
    sim.current.wait = false; const b = sim.current.world.birds[0]; if (b.alive) b.vy = FLAP;
  }

  function draw() {
    const ctx = window.fitCanvas(canvasRef.current, Wc, H); if (!ctx) return;
    const s = sim.current, w = s.world, ai = live.current.mode === "ai";
    ctx.clearRect(0, 0, Wc, H); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, Wc, Hc); ctx.clip();
    for (const p of w.pipes) for (const [y, h] of [[0, p.y - gap(p.k)], [p.y + gap(p.k), Hc - p.y - gap(p.k)]]) { ctx.fillStyle = "rgba(96,165,250,0.16)"; ctx.strokeStyle = "rgba(96,165,250,0.5)"; ctx.lineWidth = 1.5; ctx.fillRect(p.x, y, PW, h); ctx.strokeRect(p.x, y, PW, h); }
    ctx.fillStyle = "rgba(248,113,113,0.55)"; ctx.fillRect(0, 0, Wc, 2); ctx.fillRect(0, Hc - 2, Wc, 2);
    const flying = w.birds.filter((b) => b.alive), lead = ai ? flying.reduce((a, b) => (!a || b.fit > a.fit ? b : a), null) : w.birds[1] && w.birds[1].alive ? w.birds[1] : null;
    for (const b of flying) { ctx.fillStyle = b.w ? (ai ? "rgba(192,132,252,0.5)" : "#c084fc") : "#fbbf24"; ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7); ctx.fill(); }
    if (ai && lead) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(lead.x, lead.y, R + 1, 0, 7); ctx.stroke(); }
    if (!ai) {
      ctx.textAlign = "center"; ctx.fillStyle = "rgba(226,232,240,0.7)"; ctx.font = "12px JetBrains Mono, monospace"; if (!s.over) ctx.fillText(s.wait ? "space bar or tap to start" : "space bar or tap to flap", Wc / 2, 22);
      if (s.over) {
        const [you, it] = w.birds; ctx.fillStyle = "rgba(5,8,22,0.75)"; ctx.fillRect(0, 0, Wc, Hc);
        ctx.fillStyle = "#e0e7ff"; ctx.font = "700 26px Space Grotesk, sans-serif"; ctx.fillText(!it ? `${you.score} pipes` : you.score > it.score ? "You win!" : you.score < it.score ? "The AI wins" : "A tie", Wc / 2, Hc / 2 - 14);
        ctx.fillStyle = "#94a3b8"; ctx.font = "13px JetBrains Mono, monospace"; if (it) ctx.fillText(`you ${you.score}, AI ${it.score}`, Wc / 2, Hc / 2 + 12); ctx.fillText("space bar or tap to play again", Wc / 2, Hc / 2 + 38);
      }
      ctx.textAlign = "left";
    }
    ctx.restore();
    // The strip: how far the best got so far, and what the network of the marked bird is doing.
    const v = ai ? s.hist : s.mine, top = Math.max(5, ...v), n = Math.max(10, v.length), box = [44, Hc + 32, 296, H - 30], ax = window.drawAxes(ctx, box, { x: [1, n], y: [0, top], xLabel: ai ? "generation" : "your rounds", xTicks: window.niceTicks(1, n, 5).filter(Number.isInteger), yTicks: window.niceTicks(0, top, 3) });
    ctx.fillStyle = "#94a3b8"; ctx.font = "10px JetBrains Mono, monospace"; ctx.fillText(ai ? "PIPES PASSED BY THE BEST BIRD" : "PIPES YOU PASSED", box[0], Hc + 20);
    ctx.strokeStyle = ctx.fillStyle = ai ? "#34d399" : "#fbbf24"; ctx.lineWidth = 2; ctx.beginPath(); v.forEach((y, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, ax.sx(i + 1), ax.sy(y))); ctx.stroke(); v.forEach((y, i) => { ctx.beginPath(); ctx.arc(ax.sx(i + 1), ax.sy(y), 2.2, 0, 7); ctx.fill(); });
    if (lead) { ctx.fillStyle = "#94a3b8"; ctx.fillText(ai ? "INSIDE THE MARKED BIRD" : "INSIDE THE AI BIRD", 340, Hc + 20); net.draw(ctx, [340, Hc + 30, Wc - 4, H - 12], lead.w, sees(lead, ahead(w, lead)), NAMES, (o) => (o > 0 ? "flap" : "wait")); }
  }

  function pick(m) { live.current.mode = m; live.current.running = true; setMode(m); setRunning(true); round(m); force((x) => x + 1); }
  function reset() { sim.current = firstGen(); setRunning(true); force((x) => x + 1); }
  function ahead5() { const g = sim.current.gen + 5; for (let i = 0; i < 60000 && sim.current.gen < g; i++) step(); draw(); force((x) => x + 1); }

  _useEffect(() => {
    let raf = 0, k = 0; const due = window.makePacer();
    const loop = (t) => { const q = live.current, n = due(t, q.mode === "ai" ? 60 * q.speed : 60); if (q.running) for (let i = 0; i < n; i++) step(); draw(); if (++k % 6 === 0) force((x) => x + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const onKey = (e) => { if ((e.code === "Space" || e.code === "ArrowUp") && live.current.mode !== "ai" && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); flap(); } };
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); };
  }, []);

  const s = sim.current, isAI = mode === "ai", [one, two] = s.world.birds;
  const stage = <canvas ref={canvasRef} onPointerDown={flap} style={{ maxWidth: "100%", borderRadius: 4, cursor: isAI ? "default" : "pointer", touchAction: isAI ? "auto" : "manipulation" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// MODE" value={mode} onChange={pick}
        options={[{ value: "ai", label: "Watch AI" }, { value: "versus", label: "You vs AI" }, { value: "human", label: "You Only" }]}
        help="You vs AI: you fly against the best bird of the last generation, through the same pipes." />
      {isAI ? (
        <>
          <SegmentedControl label="// SPEED" value={String(speed)} onChange={(v) => setSpeed(+v)} options={[{ value: "1", label: "1x" }, { value: "4", label: "4x" }, { value: "20", label: "20x" }]} />
          <Slider label="// MUTATION RATE" min={0.01} max={0.4} step={0.01} value={rate} onChange={setRate} tone="violet" help="The share of the weights that are changed in every child." />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <DemoButton onClick={() => setRunning(!running)} primary tone="violet">{running ? "PAUSE" : "RUN"}</DemoButton>
            <DemoButton onClick={ahead5}>+5 GENERATIONS</DemoButton>
            <DemoButton onClick={reset}>RESET</DemoButton>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <StatReadout label="GENERATION" value={s.gen} accent="var(--violet-lt)" />
            <StatReadout label="STILL FLYING" value={s.world.birds.filter((b) => b.alive).length} />
            <StatReadout label="PIPES PASSED" value={Math.max(...s.world.birds.map((b) => b.score))} accent="#fbbf24" />
            <StatReadout label="THE BEST SO FAR" value={Math.max(0, ...s.hist)} accent="#34d399" />
          </div>
          <Legend items={[{ color: "#c084fc", label: "birds" }, { color: "#ffffff", label: "the best one" }, { color: "#60a5fa", label: "positive weight or signal" }, { color: "#fb7185", label: "negative" }]} />
        </>
      ) : (
        <>
          <DemoButton onClick={() => { round(); force((x) => x + 1); }} primary>RESTART ROUND</DemoButton>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <StatReadout label="YOUR SCORE" value={one.score} accent="#fbbf24" />
            {two && <StatReadout label="AI SCORE" value={two.score} accent="#c084fc" />}
            <StatReadout label="YOUR BEST" value={s.best} accent="#34d399" />
            {two && <StatReadout label="THE AI HAS TRAINED FOR" value={s.champGen ? s.champGen + (s.champGen === 1 ? " generation" : " generations") : "nothing yet"} />}
          </div>
          <Legend items={[{ color: "#fbbf24", label: "you" }, ...(two ? [{ color: "#c084fc", label: "the best AI bird" }] : [])]} />
        </>
      )}
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        In <b>Watch AI</b>, nobody programmed these birds to fly and there is no
        backpropagation. Each is steered by its own tiny neural network: height,
        velocity and the next gap go in, flap-or-not comes out.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The first generation knows nothing and dies at once.
        </DemoLI>
        <DemoLI>
          A <b>genetic algorithm</b> keeps the longest-surviving birds and breeds the
          next generation by <b>crossover</b> and <b>mutation</b>.
        </DemoLI>
        <DemoLI>
          Watch the{" "}
          <span style={{ color: "#34d399" }}>green curve</span> climb as the population
          cracks the game, although the openings get narrower.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Then switch to <b>You vs AI</b> and take the controls with <b>SPACE</b> or a
        tap. You fly head-to-head against the{" "}
        <span style={{ color: "#c084fc" }}>champion</span> the evolution just produced,
        on the same pipes. Early on it is easy to out-fly a few-generations-old brain,
        but train it longer and the bird that started as random noise will calmly
        out-survive you. That is the whole arc of learning from nothing, made playable.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is gradient-free learning. There's no backprop and no labels. A population of neural-net controllers is improved purely by <b>evolution</b>: keep the fittest,
        recombine and mutate, repeat. That puts it in the evolutionary-strategies / genetic-
        algorithm family, still competitive for reinforcement-learning control, neural
        architecture search, and any objective that's non-differentiable or has sparse,
        delayed reward.
      </DemoP>
      <DemoP>
        It chases the same "improve a policy from reward alone" goal as the RL demos, but by a different route: selection pressure instead of policy gradients. Population size, mutation rate and the choice of survivors are the core
        dials of evolutionary computation, and the approach scales: OpenAI showed evolution
        strategies can train sizable networks on hard control tasks competitively with
        gradient methods.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="NEUROEVOLUTION · GAME" title="Neuroevolution: Flappy"
      subtitle="Nobody teaches these birds to fly. The ones that get far have children."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "60 birds, each with its own small network. It sees its height, its speed and the next opening, and decides whether to flap. Below the course: how far the best bird of each generation came, and what happens inside the marked bird.",
  tries: [
    { ask: "How long until they can fly?",
      set: { "// MODE": "Watch AI", "// MUTATION RATE": 0.1 }, do: ["RESET", "+5 GENERATIONS", "+5 GENERATIONS"], after: 1500, check: ["GENERATION > 10", "THE BEST SO FAR > 9"],
      see: "In generation 1, no bird gets through the first opening. After about ten, the best one usually reaches the goal of 40 pipes.",
      why: "The networks of the best birds are mixed and changed a little. Good ideas stay, bad ones die out." },
    { ask: "What if the children change too much?",
      set: { "// MODE": "Watch AI", "// MUTATION RATE": 0.4 }, do: ["RESET", "+5 GENERATIONS", "+5 GENERATIONS"], after: 2500, check: ["GENERATION > 10"],
      see: "The best bird still gets far, but many of its children crash at once. Watch how many are still flying.",
      why: "Four of ten weights are changed in every child. The best two birds are copied without a change, so the record is safe, but the average suffers." },
    { ask: "Are you better than the best one?",
      set: { "// MODE": "You vs AI" }, do: [], after: 800, check: ["AI SCORE >= 0"],
      see: "Flap with the space bar or a tap. If you let the birds train longer before, it gets harder.",
      why: "You fly against a copy of the best bird of the last generation, through the same pipes." },
  ],
  math: [String.raw`w_{\text{child}} = \operatorname{mix}(w_{\text{mother}}, w_{\text{father}}) + \varepsilon \cdot m`, "Each weight comes from one of the two parents. The mask m chooses a few weights, as many as the mutation rate says, and ε is a small random change."],
  trap: "Judging only by who gets furthest once. A bird can be lucky with its pipes. Here all birds of a generation meet the same ones, but the next generation meets others. That is why the curve sometimes falls.",
  say: "Neuroevolution optimizes the weights with selection, crossover and mutation, without gradients. It works if the reward is rare or not differentiable, and it runs in parallel easily. For large networks it needs far more trials than backpropagation, so I use it for small controllers or for architecture search.",
};

window.mountDemo(<NeuroEvolutionGame />);
