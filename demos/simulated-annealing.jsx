// demos/simulated-annealing.jsx — simulated annealing on the Traveling
// Salesman Problem. Random cities, a "2-opt" move (reverse a random
// segment), Metropolis acceptance with a cooling temperature.
// Real algorithm; watch a tangle of crossings untie itself into a tour.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, SegmentedControl, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 480, MAPH = 370, T_END = 0.5;

function genCities(n, seed) {
  let a = seed >>> 0;
  const rng = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([24 + rng() * (W - 48), 20 + rng() * (MAPH - 40)]);
  return pts;
}
function tourLen(tour, cities) {
  let L = 0;
  for (let i = 0; i < tour.length; i++) {
    const a = cities[tour[i]], b = cities[tour[(i + 1) % tour.length]];
    const dx = a[0] - b[0], dy = a[1] - b[1]; L += Math.sqrt(dx * dx + dy * dy);
  }
  return L;
}
// One annealing run on `tour`, in place. The new length is worked out from the two edges that
// change, not by walking the whole tour. onMove hears about every accepted or refused move.
function anneal(cities, tour, len, T, alpha, steps, onMove) {
  const n = tour.length, d = (a, b) => Math.hypot(cities[a][0] - cities[b][0], cities[a][1] - cities[b][1]);
  for (let s = 0; s < steps; s++, T *= alpha) {
    let i = Math.floor(Math.random() * n), j = Math.floor(Math.random() * n); if (i > j) [i, j] = [j, i];
    if (i === j || (i === 0 && j === n - 1)) continue;
    const a = tour[(i + n - 1) % n], b = tour[i], c = tour[j], e = tour[(j + 1) % n], dE = d(a, c) + d(b, e) - d(a, b) - d(c, e);
    if (dE >= 0 && !(T > 0 && Math.random() < Math.exp(-dE / T))) continue;
    for (let x = i, y = j; x < y; x++, y--) { const t = tour[x]; tour[x] = tour[y]; tour[y] = t; }
    len += dE; if (onMove) onMove(len, dE);
  }
  return { len, T };
}

function SADemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const rafRef = _useRef(0);
  const citiesRef = _useRef([]);
  const tourRef = _useRef([]);
  const bestRef = _useRef({ tour: [], len: Infinity });
  const lossesRef = _useRef([]);
  const runRef = _useRef({ T: 80, step: 0, worse: 0, ref: 1 });
  const [n, setN] = _useState(40);
  const [seed, setSeed] = _useState(3);
  const [T0, setT0] = _useState(80);
  const [cool, setCool] = _useState(20000);   // how many steps the cooling takes
  const [running, setRunning] = _useState(false);
  const [, setVer] = _useState(0);

  function reset() {
    citiesRef.current = genCities(n, seed);
    const init = Array.from({ length: n }, (_, i) => i);
    tourRef.current = init;
    bestRef.current = { tour: init.slice(), len: tourLen(init, citiesRef.current) };
    lossesRef.current = [bestRef.current.len];
    // A long quiet run gives a tour to compare with. It is very good, not proven optimal.
    let ref = Infinity;
    for (let k = 0; k < 2; k++) { const t = init.slice(); anneal(citiesRef.current, t, tourLen(t, citiesRef.current), 80, Math.exp(Math.log(0.3 / 80) / 120000), 120000, (l) => { if (l < ref) ref = l; }); }
    runRef.current = { T: T0, step: 0, worse: 0, ref };
    setRunning(false); setVer(v => v + 1);
  }

  function iterate(K = 1) {
    const r = runRef.current, left = Math.min(K, cool - r.step); if (left <= 0) return true;
    const alpha = Math.exp(Math.log(T_END / Math.max(T0, T_END)) / cool);
    const out = anneal(citiesRef.current, tourRef.current, tourLen(tourRef.current, citiesRef.current), r.T, alpha, left, (len, dE) => {
      if (dE > 0) r.worse++;
      if (len < bestRef.current.len - 1e-9) bestRef.current = { tour: tourRef.current.slice(), len };
    });
    r.T = out.T; r.step += left;
    lossesRef.current.push(out.len);
    setVer(v => v + 1);
    return r.step >= cool;
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cities = citiesRef.current, tour = tourRef.current;
    if (!cities.length) return;

    // best tour faint behind
    const best = bestRef.current.tour;
    if (best.length) {
      ctx.strokeStyle = "rgba(96,165,250,0.30)"; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < best.length; i++) {
        const c = cities[best[i]];
        if (i === 0) ctx.moveTo(c[0], c[1]); else ctx.lineTo(c[0], c[1]);
      }
      ctx.closePath(); ctx.stroke();
    }
    // current tour
    ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < tour.length; i++) {
      const c = cities[tour[i]];
      if (i === 0) ctx.moveTo(c[0], c[1]); else ctx.lineTo(c[0], c[1]);
    }
    ctx.closePath(); ctx.stroke();
    // cities
    for (const [x, y] of cities) {
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#e0e7ff"; ctx.fill();
    }

    // length of the current tour over the whole cooling schedule
    const arr = lossesRef.current, r = runRef.current, top = Math.max(...arr);
    const { sx, sy } = window.drawAxes(ctx, [44, MAPH + 26, W - 14, H - 32], { x: [0, cool], y: [0, top], xTicks: [0, cool / 2, cool], yTicks: window.niceTicks(0, top, 3), xLabel: "step", yLabel: "tour length" });
    ctx.strokeStyle = "rgba(52,211,153,0.7)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx(0), sy(r.ref)); ctx.lineTo(sx(cool), sy(r.ref)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 1.6; ctx.beginPath();
    arr.forEach((v, i) => { const X = sx(arr.length > 1 ? r.step * i / (arr.length - 1) : 0), Y = sy(v); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    reset();
  }, []);
  _useEffect(() => { reset(); /* eslint-disable-next-line */ }, [n, seed, T0, cool]);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ });
  _useEffect(() => {
    if (!running) { cancelAnimationFrame(rafRef.current); return; }
    const due = window.makePacer();
    // Every schedule plays in about seven seconds, however many steps it has.
    const loop = (t) => { const k = due(t, cool / 7); if (k && iterate(k)) { setRunning(false); return; } rafRef.current = requestAnimationFrame(loop); };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line
  }, [running, T0, cool]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// CITIES" min={15} max={80} step={1} value={n} onChange={setN}
        help="Number of cities. TSP is NP-hard, but simulated annealing handles dozens of cities in seconds." />
      <Slider label="// SEED" min={1} max={32} step={1} value={seed} onChange={setSeed}
        help="Resamples the city positions. Worth trying a few, because some layouts are much harder than others." />
      <Slider label="// START TEMPERATURE" min={0} max={200} step={5} value={T0} onChange={setT0} tone="violet"
        help="How willing the search is to accept a longer tour at the start. A move that adds as many pixels as the temperature is accepted 37% of the time. At 0 it only ever accepts improvements." />
      <Slider label="// COOLING STEPS" min={1000} max={60000} step={1000} value={cool} onChange={setCool} tone="violet"
        help="How many moves the temperature takes to fall to almost zero. Slower cooling finds shorter tours and costs more work." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <DemoButton onClick={() => iterate(100)}>STEP 100</DemoButton>
        <DemoButton onClick={() => iterate(2000)}>STEP 2000</DemoButton>
        <DemoButton onClick={() => { if (!running && runRef.current.step >= cool) reset(); setRunning(r => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={reset}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TEMPERATURE" value={runRef.current.T.toFixed(1)} accent="#fbbf24" />
        <StatReadout label="BEST LENGTH" value={bestRef.current.len.toFixed(0)} accent="#60a5fa" />
        <StatReadout label="ABOVE BEST KNOWN" value={"+" + Math.max(0, 100 * (bestRef.current.len / runRef.current.ref - 1)).toFixed(1) + "%"} accent="#34d399" />
        <StatReadout label="WORSE MOVES TAKEN" value={runRef.current.worse} accent="#c084fc" />
      </div>
      <Legend items={[
        { color: "#c084fc", label: "CURRENT TOUR" },
        { color: "#60a5fa", label: "BEST SO FAR" },
        { color: "#34d399", label: "BEST KNOWN LENGTH" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The Traveling Salesman Problem is NP-hard, but simulated annealing finds
        near-optimal tours surprisingly fast. The move is <b>2-opt</b>: pick two edges,
        reverse the segment between them, and see if the new tour is shorter.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The trick is what to do when it is <i>longer</i>. Accept it anyway, with
          probability e<sup>-ΔE/T</sup>.
        </DemoLI>
        <DemoLI>
          At a high <b style={{ color: "#fbbf24" }}>temperature</b> the search jumps
          around freely, willing to take ugly intermediate states to escape local
          minima.
        </DemoLI>
        <DemoLI>
          As T cools, only improvements survive and the tour crystallizes.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Hit RUN and watch the violet tour stop crossing itself. The faint blue tour is
        the best one seen so far, and the strip at the bottom is the current length
        over the whole cooling, wild at first and calm at the end. Each step multiplies the
        temperature by the same factor, just below 1, the classic geometric schedule. More{" "}
        <b>COOLING STEPS</b> bring this factor closer to 1, and the tour usually gets shorter.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Simulated annealing is the most general-purpose metaheuristic ever invented. Wherever you have a discrete or continuous combinatorial
        search and a way to perturb a candidate solution, SA gives you a
        sensible baseline. VLSI layout, hyperparameter search, scheduling,
        protein folding, the original IBM TSP solver: all variations on this
        same pattern. The Metropolis acceptance rule comes straight from statistical mechanics, annealing a metal slowly so its atoms settle
        into a low-energy configuration.
      </DemoP>
      <DemoP>
        It's also a useful contrast to gradient descent. SA needs no
        gradients, handles non-smooth landscapes, and provably converges to
        the global optimum (with the right schedule, very slowly). When you
        meet a problem where the loss is not differentiable, whether from discrete choices, combinatorial structure or
        expensive simulators, reach for SA, evolutionary strategies, or Bayesian optimization, not Adam.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Simulated Annealing"
      subtitle="Untangle a delivery route by accepting some bad moves early and none at the end."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/`}
      tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the current tour in violet and the best so far in faint blue. Bottom: the length of the current tour over the whole cooling schedule. The dashed green line is a very good tour found by a much longer run.",
  tries: [
    { ask: "Start at temperature 0, so only improvements are accepted. How good is the result?",
      set: { "// START TEMPERATURE": 0 }, do: ["RUN"], after: 7800, check: ["WORSE MOVES TAKEN = 0", "ABOVE BEST KNOWN < 25%"],
      see: "It improves fast, then stops for good, usually 3 to 12% above the best known tour.",
      why: "It reaches a tour that no single reversal can shorten. Leaving it would require a step in the wrong direction, and that is never allowed." },
    { ask: "Now 80 degrees with slow cooling, 60,000 steps.",
      set: { "// START TEMPERATURE": 80, "// COOLING STEPS": 60000 }, do: ["RUN"], after: 7800, check: ["WORSE MOVES TAKEN > 1000", "ABOVE BEST KNOWN < 6%"],
      see: "It looks like chaos at first, then settles within about 1% of the best known tour.",
      why: "While it is hot the search can climb out of bad arrangements. By the time it cools, the rough shape is right and only small fixes remain." },
    { ask: "Same temperature, but rush the cooling: 2,000 steps.",
      set: { "// START TEMPERATURE": 80, "// COOLING STEPS": 2000 }, do: ["RUN"], after: 7800, check: ["ABOVE BEST KNOWN > 1%"],
      see: "Worse than never heating it at all, often more than 10% above the best.",
      why: "Most of the budget went into random moves, and it froze before it could tidy up. Annealing only pays if you can afford to cool slowly." },
  ],
  math: [String.raw`P(\text{accept})=\begin{cases}1&\Delta E<0\\ e^{-\Delta E/T}&\Delta E\ge0\end{cases}`, "Always take an improvement. Take a worse move with a chance that shrinks as it gets worse and as the temperature falls."],
  trap: "Reporting the last state. Keep the best one you have seen. Also, the guarantee of finding the optimum needs cooling far slower than anyone uses in practice.",
  say: "It is local search that sometimes accepts a worse move, less often as the temperature drops, so it can leave local optima. I would use it when the objective is a black box and I have a cheap way to score small changes. The cooling schedule matters more than anything else.",
};

window.mountDemo(<SADemo />);
