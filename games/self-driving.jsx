// games/self-driving.jsx — cars with five distance sensors and a small network evolve to stay on a
// track. Fitness is the way they make along it. The track can be changed while the drivers stay.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 520, HT = 380, H = HT + 160;                   // the track, and the strip with curve and network below it
const HALF = 18, SPEED = 3, TURN = 0.12, RANGE = 130, POP = 40, LAPS = 2;
const SENS = [-1.05, -0.52, 0, 0.52, 1.05], NAMES = ["far left", "left", "ahead", "right", "far right"];
let net;   // made on first use, because the helper lives in another file

const SHAPES = {
  oval: { label: "Oval", pts: Array.from({ length: 12 }, (_, i) => [260 + 205 * Math.cos(i * Math.PI / 6), 190 + 145 * Math.sin(i * Math.PI / 6)]) },
  bends: { label: "Bends", pts: [[90, 90], [200, 60], [270, 130], [340, 60], [450, 80], [465, 190], [380, 235], [430, 310], [330, 335], [250, 255], [170, 330], [70, 300], [120, 200]] },
  other: { label: "Other bends", pts: [[70, 70], [170, 60], [190, 160], [280, 190], [290, 80], [400, 55], [465, 140], [400, 220], [460, 310], [340, 325], [230, 270], [130, 325], [60, 240]] },
};
// A smooth closed line through the points, and for every pixel on the track the nearest place on that line.
function buildTrack(pts) {
  const n = pts.length, line = [];
  for (let i = 0; i < n; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]); for (let s = 0; s < 24; s++) { const t = s / 24; line.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); } }
  const at = new Int16Array(W * HT).fill(-1), near = new Float32Array(W * HT).fill(HALF * HALF);
  line.forEach(([x, y], i) => { for (let py = Math.max(0, Math.floor(y - HALF)); py <= Math.min(HT - 1, y + HALF); py++) for (let px = Math.max(0, Math.floor(x - HALF)); px <= Math.min(W - 1, x + HALF); px++) { const d = (px - x) ** 2 + (py - y) ** 2, k = py * W + px; if (d < near[k]) { near[k] = d; at[k] = i; } } });
  return { line, at, dir: Math.atan2(line[2][1] - line[0][1], line[2][0] - line[0][0]) };
}
const TRACKS = {}, trackOf = (id) => TRACKS[id] || (TRACKS[id] = buildTrack(SHAPES[id].pts));
const where = (t, x, y) => (x < 0 || y < 0 || x >= W || y >= HT ? -1 : t.at[(y | 0) * W + (x | 0)]);
function look(t, x, y, a) { const dx = Math.cos(a) * 4, dy = Math.sin(a) * 4; let r = 0; while (r < RANGE && where(t, x, y) >= 0) { x += dx; y += dy; r += 4; } return Math.min(1, r / RANGE); }
const sees = (t, c) => SENS.map((s) => 2 * look(t, c.x, c.y, c.a + s) - 1);

function SelfDrivingDemo() {
  net ||= window.evoNet(5, 6);
  const canvasRef = _useRef(null), sim = _useRef(null), live = _useRef({});
  const [, force] = _useState(0);
  const [track, setTrack] = _useState("bends"), [speed, setSpeed] = _useState(3), [rate, setRate] = _useState(0.2), [running, setRunning] = _useState(true);
  Object.assign(live.current, { rate, speed, running });

  const line = (id, weights) => { const t = trackOf(id); return weights.map((w) => ({ w, x: t.line[0][0], y: t.line[0][1], a: t.dir, at: 0, fit: 0, time: 0, alive: true })); };
  const first = (id) => ({ track: id, gen: 1, hist: [], done: null, cars: line(id, Array.from({ length: POP }, net.make)) });
  if (!sim.current) sim.current = first(track);

  function nextGen() {
    const s = sim.current, ranked = s.cars.slice().sort((a, b) => b.fit - a.fit || a.time - b.time);
    s.done = ranked.filter((c) => c.fit >= 1).length; s.hist.push({ v: ranked[0].fit, id: s.track, done: s.done });
    s.cars = line(s.track, net.next(ranked.map((c) => c.w), POP, live.current.rate)); s.gen++;
  }
  function step() {
    const s = sim.current, t = trackOf(s.track), n = t.line.length; let alive = 0;
    for (const c of s.cars) {
      if (!c.alive) continue;
      c.a += Math.tanh(net.run(c.w, sees(t, c))) * TURN; c.x += Math.cos(c.a) * SPEED; c.y += Math.sin(c.a) * SPEED; c.time++;
      const k = where(t, c.x, c.y); if (k < 0) { c.alive = false; continue; }
      let d = k - c.at; if (d > n / 2) d -= n; if (d < -n / 2) d += n; c.at = k; c.fit += d / n;
      if (c.fit >= LAPS || c.fit < -0.03 || c.time > 2500) c.alive = false; else alive++;
    }
    if (!alive) nextGen();
  }

  function draw() {
    const ctx = window.fitCanvas(canvasRef.current, W, H); if (!ctx) return;
    const s = sim.current, t = trackOf(s.track); ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round"; for (const [w, col] of [[2 * HALF + 4, "rgba(96,165,250,0.55)"], [2 * HALF, "#0e1a36"]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); t.line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke(); }
    const [sx, sy] = t.line[0], nx = -Math.sin(t.dir) * HALF, ny = Math.cos(t.dir) * HALF; ctx.strokeStyle = "#34d399"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx - nx, sy - ny); ctx.lineTo(sx + nx, sy + ny); ctx.stroke();
    const on = s.cars.filter((c) => c.alive), lead = on.reduce((a, b) => (!a || b.fit > a.fit ? b : a), null);
    if (lead) for (const q of SENS) { const r = look(t, lead.x, lead.y, lead.a + q) * RANGE; ctx.strokeStyle = "rgba(251,191,36,0.55)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(lead.x, lead.y); ctx.lineTo(lead.x + Math.cos(lead.a + q) * r, lead.y + Math.sin(lead.a + q) * r); ctx.stroke(); }
    for (const c of s.cars) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.globalAlpha = c.alive ? 1 : 0.25; ctx.fillStyle = c === lead ? "#fbbf24" : c.alive ? "rgba(192,132,252,0.85)" : "#94a3b8"; ctx.fillRect(-6, -3.5, 12, 7); ctx.restore(); }
    const v = s.hist, n = Math.max(10, v.length), box = [38, HT + 32, 236, H - 30], ax = window.drawAxes(ctx, box, { x: [1, n], y: [0, LAPS], xLabel: "generation", xTicks: window.niceTicks(1, n, 4).filter(Number.isInteger), yTicks: [0, 1, 2] });
    ctx.fillStyle = "#94a3b8"; ctx.font = "10px JetBrains Mono, monospace"; ctx.fillText("LAPS OF THE BEST CAR", box[0], HT + 20);
    v.forEach((q, i) => { if (i && v[i - 1].id !== q.id) { ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax.sx(i + 0.5), box[1]); ctx.lineTo(ax.sx(i + 0.5), box[3]); ctx.stroke(); ctx.setLineDash([]); } });
    ctx.strokeStyle = ctx.fillStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); v.forEach((q, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, ax.sx(i + 1), ax.sy(q.v))); ctx.stroke(); v.forEach((q, i) => { ctx.beginPath(); ctx.arc(ax.sx(i + 1), ax.sy(q.v), 2.2, 0, 7); ctx.fill(); });
    if (lead) { ctx.fillStyle = "#94a3b8"; ctx.fillText("INSIDE THE BEST CAR", 262, HT + 20); net.draw(ctx, [262, HT + 30, W - 4, H - 10], lead.w, sees(t, lead), NAMES, (o) => (o < -0.15 ? "left" : o > 0.15 ? "right" : "straight")); }
  }

  const show = () => { draw(); force((x) => x + 1); };
  function pick(id) { setTrack(id); const s = sim.current; s.track = id; s.done = null; s.cars = line(id, s.cars.map((c) => c.w)); show(); }
  function reset() { sim.current = first(sim.current.track); setRunning(true); show(); }
  function ahead5() { const g = sim.current.gen + 5; for (let i = 0; i < 20000 && sim.current.gen < g; i++) step(); show(); }

  _useEffect(() => {
    let raf = 0, k = 0; const due = window.makePacer();
    const loop = (t) => { const q = live.current, n = due(t, 60 * q.speed); if (q.running) for (let i = 0; i < n; i++) step(); draw(); if (++k % 6 === 0) force((x) => x + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);

  const s = sim.current;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// TRACK" value={track} onChange={pick} options={Object.entries(SHAPES).map(([value, q]) => ({ value, label: q.label }))} help="The drivers stay the same when you change the track." />
      <SegmentedControl label="// SPEED" value={String(speed)} onChange={(v) => setSpeed(+v)} options={[{ value: "1", label: "1x" }, { value: "3", label: "3x" }, { value: "10", label: "10x" }]} />
      <Slider label="// MUTATION RATE" min={0.01} max={0.4} step={0.01} value={rate} onChange={setRate} tone="violet" help="The share of the weights that are changed in every child." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => setRunning(!running)} primary tone="violet">{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={ahead5}>+5 GENERATIONS</DemoButton>
        <DemoButton onClick={reset}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="GENERATION" value={s.gen} accent="var(--violet-lt)" />
        <StatReadout label="STILL DRIVING" value={s.cars.filter((c) => c.alive).length} />
        <StatReadout label="LAPS OF THE BEST CAR" value={s.hist.length ? s.hist[s.hist.length - 1].v.toFixed(2) : "—"} accent="#34d399" />
        <StatReadout label="CARS THAT FINISHED A LAP" value={s.done === null ? "—" : `${s.done} of ${POP}`} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#c084fc", label: "cars" }, { color: "#fbbf24", label: "the best one and what it sees" }, { color: "#94a3b8", label: "crashed" }, { color: "#34d399", label: "start" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Each car is blind except for <b>five distance sensors</b>, with the leader's
        rays drawn, feeding a tiny neural network that outputs one number: how hard to
        steer.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The first cars know nothing. Most hit the edge in the first bend.
        </DemoLI>
        <DemoLI>
          Cars that happen to steer away from walls travel further around the loop, and{" "}
          <b>distance traveled is their fitness</b>.
        </DemoLI>
        <DemoLI>
          They become the parents of the next generation via <b>crossover</b> and{" "}
          <b>mutation</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This is <b>neuroevolution</b> again, now with continuous control and real
        sensor input, the same setup researchers use to evolve robot and vehicle
        controllers when there is no labeled "correct steering" to learn from. Watch
        the <span style={{ color: "#34d399" }}>green</span> curve climb as the
        population goes from crashing instantly to smoothly carving the whole circuit.
        Bump the speed to fast-forward the generations.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is continuous sensorimotor control learned from reward alone: five range sensors in, a steering angle out, improved by evolution rather than backprop or any
        labeled "correct" steering. It's the toy version of how learned controllers are
        trained for robots, drones, and vehicles when the right action can't be supervised
        directly, only scored after the fact (here, distance traveled).
      </DemoP>
      <DemoP>
        The ray-sensor setup is a deliberate <b>state representation</b> choice, compressing raw geometry into a few meaningful
        distances so a tiny network can act on it, the
        same feature-vs-end-to-end tradeoff real autonomy stacks face. And training entirely
        in simulation surfaces the field's central practical problem, <i>sim-to-real
        transfer</i>: a policy that aces the simulator still has to survive the messier real
        world.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="NEUROEVOLUTION · CONTROL" title="Evolving Drivers"
      subtitle="Cars with five distance sensors learn to stay on the track, only by selection."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "40 cars, each with its own small network. The yellow lines show what the best car sees: the distance to the edge in five directions. The network turns these five numbers into one: how far to steer. Whoever leaves the track is out. After two laps, a car has won.",
  tries: [
    { ask: "How long until one completes a lap?",
      set: { "// TRACK": "Bends", "// MUTATION RATE": 0.2 }, do: ["RESET", "+5 GENERATIONS", "+5 GENERATIONS", "+5 GENERATIONS", "+5 GENERATIONS"], after: 1500, check: ["LAPS OF THE BEST CAR > 0.9"],
      see: "For ten generations or more, all cars fail in the same bends. Then one manages them and drives two whole laps.",
      why: "The distance covered decides who has children. The curve climbs in steps: each new step is a bend that somebody has learned." },
    { ask: "Can they drive a track they have never seen?",
      set: { "// TRACK": "Oval", "// MUTATION RATE": 0.2 }, do: ["RESET", "+5 GENERATIONS", "+5 GENERATIONS"], after: 1500, check: ["LAPS OF THE BEST CAR > 0.9", "CARS THAT FINISHED A LAP > 9"],
      see: "The oval is learned in two or three generations. Now choose Bends and wait for one generation: not one of the 40 finishes a lap.",
      why: "On the oval, a car that only ever turns to one side is good enough. Try it the other way around: most cars that learned on the bends manage the oval at once." },
    { ask: "What if the children hardly change?",
      set: { "// TRACK": "Bends", "// MUTATION RATE": 0.01 }, do: ["RESET", "+5 GENERATIONS", "+5 GENERATIONS", "+5 GENERATIONS"], after: 1500, check: ["LAPS OF THE BEST CAR < 0.7"],
      see: "All cars soon drive almost alike, and all fail in the same bend.",
      why: "Mixing two parents only combines what is already there. New ideas come from the changes." },
  ],
  math: [String.raw`\text{steer} = \tanh\!\left(v^\top \tanh(W d + b) + c\right)`, "d are the five distances, W and v the weights of the network, b and c its offsets. The result lies between −1 (sharp left) and 1 (sharp right). Evolution changes W, v, b and c."],
  trap: "Testing on the training track. Two perfect laps on the oval say little about the next track. Change it and count again how many cars finish.",
  say: "The policy maps sensor readings directly to a steering command and is evolved, not trained with gradients. The fitness function is the real design decision: here distance along the track. A bad one gets exploited, for example by driving in circles. And I would randomize the tracks to get a policy that generalizes.",
};

window.mountDemo(<SelfDrivingDemo />);
