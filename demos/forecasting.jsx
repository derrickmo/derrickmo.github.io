// demos/forecasting.jsx — time-series forecasting. Real moving-average, simple /
// double (Holt) / triple (Holt-Winters) exponential smoothing, fit on history and
// scored against a held-out future so you can see each method's error.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 440, N = 120, HOLD = 24, SEASON = 12, MANY = 40;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const METHODS = [["repeat", "Same as last year", "#94a3b8"], ["mean", "Average", "#60a5fa"], ["ses", "Smoothing", "#2dd4bf"], ["holt", "+ trend", "#fbbf24"], ["hw", "+ season", "#c084fc"]];
function series(seed, { wave, noise, jump }) { const r = window.repeatableRandom(seed), slope = 0.05 + 0.08 * r(), ph = r() * 6; let level = 30; return Array.from({ length: N }, (_, t) => (level += 0.4 * gauss(r)) + slope * t + wave * Math.sin(2 * Math.PI * t / SEASON + ph) + noise * gauss(r) + (jump && t >= N - HOLD - 16 ? 14 : 0)); }
// Exponential smoothing. Each part keeps a share of its old value and takes a share of the new one.
function forecast(x, method, a, b = 0.02, g = 0.2) {
  const n = x.length, h = Array.from({ length: HOLD }, (_, i) => i); if (method === "repeat") return h.map((i) => x[n - SEASON + (i % SEASON)]); if (method === "mean") { const m = x.slice(-24).reduce((s, v) => s + v, 0) / 24; return h.map(() => m); }
  let l = x.slice(0, SEASON).reduce((s, v) => s + v, 0) / SEASON, t = method === "ses" ? 0 : (x.slice(SEASON, 2 * SEASON).reduce((s, v) => s + v, 0) / SEASON - l) / SEASON; const S = x.slice(0, SEASON).map((v, i) => (method === "hw" ? v - l - t * (i - 5.5) : 0));
  if (method === "ses") { l = x[0]; for (const v of x) l = a * v + (1 - a) * l; return h.map(() => l); }
  l += t * 5.5; for (let i = SEASON; i < n; i++) { const old = l, k = i % SEASON; l = a * (x[i] - S[k]) + (1 - a) * (l + t); t = b * (l - old) + (1 - b) * t; if (method === "hw") S[k] = g * (x[i] - l) + (1 - g) * S[k]; } return h.map((i) => l + (i + 1) * t + S[(n + i) % SEASON]);
}
const miss = (f, y) => f.reduce((s, v, i) => s + Math.abs(v - y[i]), 0) / y.length;

function ForecastDemo() {
  const canvasRef = _useRef(null);
  const [method, setMethod] = _useState("hw");
  const [alpha, setAlpha] = _useState(0.2);
  const [wave, setWave] = _useState(7);
  const [noise, setNoise] = _useState(1.5);
  const [jump, setJump] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const cut = N - HOLD, set = _useMemo(() => Array.from({ length: MANY }, (_, k) => series(500 + k, { wave, noise, jump })), [wave, noise, jump]), one = _useMemo(() => series(seed, { wave, noise, jump }), [seed, wave, noise, jump]), past = one.slice(0, cut), future = one.slice(cut), f = forecast(past, method, alpha);
  const score = (m, a) => set.reduce((s, x) => s + miss(forecast(x.slice(0, cut), m, a), x.slice(cut)), 0) / MANY, all = _useMemo(() => METHODS.map(([m]) => score(m, alpha)), [set, alpha]), curve = _useMemo(() => (method === "repeat" || method === "mean" ? null : Array.from({ length: 20 }, (_, i) => score(method, 0.05 * (i + 1) - 0.02))), [set, method]), bestA = curve ? 0.05 * (curve.indexOf(Math.min(...curve)) + 1) - 0.02 : null, col = METHODS.find((m) => m[0] === method)[2], now = all[METHODS.findIndex((m) => m[0] === method)];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const lo = Math.min(...one, ...f) - 2, hi = Math.max(...one, ...f) + 2, a = window.drawAxes(ctx, [36, 24, W - 8, 222], { x: [0, N - 1], y: [lo, hi], xTicks: [0, 24, 48, 72, 96, 119], xFmt: (v) => (v === 119 ? "120" : v), yTicks: window.niceTicks(lo, hi, 4), xLabel: "month" }); write("THE PAST", 0, 11); write("THE HIDDEN FUTURE", a.sx(cut - 0.5) + 6, 11);
    ctx.fillStyle = "rgba(148,163,184,0.07)"; ctx.fillRect(a.sx(cut - 0.5), 24, W - 8 - a.sx(cut - 0.5), 198); const line = (v, from, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); v.forEach((q, i) => ctx.lineTo(a.sx(from + i), a.sy(q))); ctx.stroke(); ctx.setLineDash([]); }; line(past, 0, "#cbd5e1", 1.6); line([past[cut - 1], ...future], cut - 1, "#cbd5e1", 1.6, [3, 3]); line(f, cut, col, 3); future.forEach((v, i) => { ctx.strokeStyle = "rgba(248,113,113,0.35)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.sx(cut + i), a.sy(v)); ctx.lineTo(a.sx(cut + i), a.sy(f[i])); ctx.stroke(); });
    write("AVERAGE MISS OVER 40 SERIES LIKE THIS ONE", 0, 268); const mx = Math.max(...all) * 1.02; METHODS.forEach(([m, t, c], i) => { const y = 280 + i * 29; write(t, 0, y + 14, m === method ? c : "#cbd5e1", (m === method ? "600 " : "") + "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(112, y, 200, 20); ctx.fillStyle = c; ctx.globalAlpha = m === method ? 1 : 0.45; ctx.fillRect(112, y, 200 * all[i] / mx, 20); ctx.globalAlpha = 1; write(all[i].toFixed(1), 320, y + 14, "#e2e8f0", "600 11px JetBrains Mono, monospace"); });
    write("THE SAME MISS FOR EVERY α", 384, 268); if (curve) { const cl = Math.min(...curve) * 0.9, ch = Math.max(...curve) * 1.04, b = window.drawAxes(ctx, [420, 282, W - 8, H - 26], { x: [0, 1], y: [cl, ch], xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: window.niceTicks(cl, ch, 3), yFmt: (v) => +v.toFixed(1), xLabel: "α" }); ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); curve.forEach((v, i) => ctx.lineTo(b.sx(0.05 * (i + 1) - 0.02), b.sy(v))); ctx.stroke(); ctx.strokeStyle = "#e2e8f0"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b.sx(alpha), 282); ctx.lineTo(b.sx(alpha), H - 26); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#34d399"; ctx.beginPath(); ctx.arc(b.sx(bestA), b.sy(Math.min(...curve)), 5, 0, 7); ctx.fill(); } else write("this method has no α", 552, 350, "#94a3b8", "11px JetBrains Mono, monospace", "center");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// METHOD" value={method} onChange={setMethod} options={METHODS.map(([value, label]) => ({ value, label }))} help="Smoothing follows the level. The next two add a trend (Holt) and a yearly pattern (Holt-Winters)." />
      <Slider label="// MEMORY α" min={0.02} max={0.98} step={0.02} value={alpha} onChange={setAlpha} help="How much the newest value counts. Small: a long, calm memory. Large: quick, but nervous." />
      <Slider label="// STRENGTH OF THE SEASON" min={0} max={12} step={1} value={wave} onChange={setWave} tone="violet" help="Height of the yearly wave." />
      <Slider label="// NOISE" min={0} max={6} step={0.5} value={noise} onChange={setNoise} tone="violet" help="Random ups and downs that nobody can predict." />
      <Toggle label="// SUDDEN JUMP BEFORE THE END" checked={jump} onChange={setJump} help="The level rises by 14 in the last 16 months of the past." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW SERIES</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="MISS IN THIS SERIES" value={miss(f, future).toFixed(1)} accent={col} />
        <StatReadout label="AVERAGE MISS" value={now.toFixed(1)} accent={col} />
        <StatReadout label="AGAINST LAST YEAR AGAIN" value={(now / all[0]).toFixed(2) + "×"} accent={now < all[0] ? "#34d399" : "#f87171"} />
        <StatReadout label="BEST α" value={bestA === null ? "—" : bestA.toFixed(2)} accent="#34d399" />
      </div>
      <Legend items={[{ color: "#cbd5e1", label: "what really happened" }, { color: col, label: "forecast" }, { color: "#f87171", label: "miss" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A series over time often has three parts: a <b>level</b>, a <b>trend</b> and a{" "}
        <b>season</b> that repeats. Exponential smoothing keeps a running estimate of each
        one. New values count more than old ones.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A method can only predict what it <b>knows about</b>. Without a season it draws a
          flat or sloped line through the waves.
        </DemoLI>
        <DemoLI>
          <b>α</b> sets how fast the level reacts. Slow is good against noise, fast is good
          after a sudden change.
        </DemoLI>
        <DemoLI>
          Always compare with something simple, such as <b>the same month last year</b>. Many
          complicated models do not beat it.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The test must respect time: learn from the past, test on the future. If you mix the
        months at random, the model sees the future during training, and the result looks
        better than it is.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Time-series forecasting is one of the most commercially deployed forms of ML:
        demand and inventory planning, capacity and staffing, energy load, finance
        and anomaly detection on operational metrics all run on it. Exponential
        smoothing and ARIMA are decades old and still the backbone of tools like
        Prophet: cheap, interpretable and genuinely hard to beat on many real series.
      </DemoP>
      <DemoP>
        The level, trend and seasonality decomposition you are toggling is the mental
        model behind the whole field, including modern neural forecasters like
        DeepAR, N-BEATS and Temporal Fusion Transformers, which <i>learn</i> those
        components instead of hand-specifying them. Two field-specific lessons
        surface here:
      </DemoP>
      <DemoUL>
        <DemoLI>
          You must validate on the <b>held-out future</b>. Never shuffle time-series
          data.
        </DemoLI>
        <DemoLI>
          These classical models are the baseline any fancier method has to justify
          beating.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Time-Series Forecasting"
      subtitle="Level, trend and season, and a fair test on the future"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-applications/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The white line is what happened. The colored line is the forecast for the last 24 months.","Red strokes show how far each forecast is off.","The bars compare all methods on 40 series of the same kind."],
  tries: [
    { ask: "Does it help to know the season?",
      set: { "// METHOD": "+ season", "// MEMORY α": 0.2 }, do: [], after: 400, check: ["AGAINST LAST YEAR AGAIN < 1"],
      see: "The forecast follows the waves, and the average miss is the lowest of all five.",
      why: "The method has learned one value per month of the year and adds it to the level and the trend." },
    { ask: "Are more parts always better?",
      set: { "// METHOD": "+ trend", "// MEMORY α": 0.6 }, do: [], after: 400, check: ["AGAINST LAST YEAR AGAIN > 1.2"],
      see: "This method is worse than simply repeating the last year.",
      why: "It knows no seasons, so it takes the last wave for a new level. A model that misses the main pattern does not get better by adding parts." },
    { ask: "What if the world suddenly changes?",
      set: { "// METHOD": "+ season", "// MEMORY α": 0.02, "// SUDDEN JUMP BEFORE THE END": true }, do: [], after: 400, check: ["AGAINST LAST YEAR AGAIN > 1.5", "BEST α > 0.05"],
      see: "The forecast stays far too low. The chart on the right shows that a larger α would have been much better.",
      why: "With a small α the method averages over years and hardly notices the new level. Quick methods adapt, but also react to noise." },
  ],
  math: [String.raw`\ell_t = \alpha\,(y_t - s_{t-m}) + (1 - \alpha)(\ell_{t-1} + b_{t-1}), \qquad \hat{y}_{t+h} = \ell_t + h\,b_t + s_{t+h-m}`, "The level ℓ mixes the new value, without its season s, with the old forecast. The forecast adds h steps of trend b and the season."],
  trap: "Testing with randomly chosen months. The model then knows the neighbors of every test month. Use the last part of the series, or move the split through time.",
  say: "Always report the result against the seasonal naive forecast. MASE does this by design. ETS and ARIMA are strong for single series, while global models pay off with many related series.",
};

window.mountDemo(<ForecastDemo />);
