// demos/autoscaling.jsx — Horizontal autoscaling control loop. A time-varying
// request load scrolls across the screen; an HPA-style controller sizes the replica
// pool to desired = ceil(load / (targetUtil * perReplicaCapacity)). New replicas
// take COLD START seconds to become ready, so demand spikes outrun capacity and
// breach the SLO until the pool catches up. Lower target utilization buys headroom
// (fewer breaches) at higher cost. Real control-loop simulation in JS.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, LEN = 120, DT = 0.25, EACH = 20, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc", TARGETS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95];
const MODES = { fixed: { label: "Fixed number", color: "#94a3b8" }, react: { label: "React to the load", color: BLUE }, ahead: { label: "Look ahead", color: GREEN } };
// Two hours of requests per second: a slow wave, and one sudden rush that lasts about 15 minutes.
const load = (t, at, rush) => { const u = t - at, r = u < 0 ? 0 : u < 1 ? u : u < 12 ? 1 : Math.exp(-(u - 12) / 3); return 95 + 50 * Math.sin(2 * Math.PI * t / 120 - 1.3) + 6 * Math.sin(t * 1.7) + 4 * Math.sin(t * 0.61 + 1) + rush * r; };
// Average of two minutes, up to step e. Look ahead compares now with eight minutes ago and draws the line further.
const mean = (d, e) => { const p = d.slice(Math.max(0, e - 8), Math.max(1, e)); return p.reduce((a, b) => a + b, 0) / p.length; };
function simulate(mode, target, boot, at, rush) {
  const need = (d) => Math.max(1, Math.ceil(d / (target * EACH))), d = Array.from({ length: LEN / DT }, (_, i) => load(i * DT, at, rush)), fixed = need(150), out = []; let ready = mode === "fixed" ? fixed : need(d[0]), coming = [], queue = 0, hours = 0, late = 0, total = 0, worst = 0, busy = 0, room = 0; const want = [];
  d.forEach((v, i) => { const t = i * DT; if (mode !== "fixed") { const seen = d.slice(Math.max(0, i - 3), i + 1).reduce((a, b) => a + b, 0) / Math.min(4, i + 1), goal = need(mode === "ahead" ? Math.max(seen, seen + (mean(d, i + 1) - mean(d, i - 31)) / 8 * (boot + 2)) : seen); want.push(goal); ready += coming.filter((c) => c <= t).length; coming = coming.filter((c) => c > t); for (let k = ready + coming.length; k < goal; k++) coming.push(t + boot); const calm = Math.max(...want.slice(-24)); if (calm < ready && !coming.length) ready = calm; }
    const cap = ready * EACH; queue = Math.max(0, queue + (v - cap) * DT * 60); const wait = queue / cap; worst = Math.max(worst, wait); total += v; if (wait > 1) late += v; hours += (ready + coming.length) * DT / 60; busy += Math.min(v, cap); room += cap; out.push({ t, v, cap, wait, coming: coming.length }); });
  return { out, late: late / total, hours, worst, use: busy / room };
}

function AutoscalingDemo() {
  const canvasRef = _useRef(null);
  const [mode, setMode] = _useState("react");
  const [target, setTarget] = _useState(0.7);
  const [boot, setBoot] = _useState(4);
  const [rush, setRush] = _useState(140);
  const [at, setAt] = _useState(55);
  const all = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((k) => [k, simulate(k, target, boot, at, rush)])), [target, boot, at, rush]), curve = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((k) => [k, TARGETS.map((g) => { const s = simulate(k, g, boot, at, rush); return [s.hours, s.late]; })])), [boot, at, rush]), s = all[mode];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("YELLOW: REQUESTS PER SECOND. BLUE: WHAT THE MACHINES CAN HANDLE. CLICK TO MOVE THE RUSH", 0, 11); const top = 420, a = window.drawAxes(ctx, [36, 22, W - 6, 206], { x: [0, LEN], y: [0, top], xTicks: [0, 20, 40, 60, 80, 100, 120], yTicks: [0, 100, 200, 300, 400], xFmt: (v) => v + " min" }), P = s.out; ctx.fillStyle = "rgba(96,165,250,0.12)"; P.forEach((p) => ctx.fillRect(a.sx(p.t), a.sy(Math.min(top, p.cap)), 1.7, 206 - a.sy(Math.min(top, p.cap)))); P.forEach((p) => { if (p.v > p.cap) { ctx.fillStyle = "rgba(248,113,113,0.75)"; ctx.fillRect(a.sx(p.t), a.sy(p.v), 1.7, a.sy(p.cap) - a.sy(p.v)); } if (p.coming) { ctx.fillStyle = VIOLET; ctx.fillRect(a.sx(p.t), 22, 1.7, 4); } }); ctx.strokeStyle = BLUE; ctx.lineWidth = 2; ctx.beginPath(); P.forEach((p, i) => { if (i) ctx.lineTo(a.sx(p.t), a.sy(Math.min(top, P[i - 1].cap))); ctx.lineTo(a.sx(p.t), a.sy(Math.min(top, p.cap))); }); ctx.stroke(); ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.beginPath(); P.forEach((p) => ctx.lineTo(a.sx(p.t), a.sy(p.v))); ctx.stroke(); if (P.some((p) => p.coming)) write("violet: machines are starting", W - 10, 38, VIOLET, undefined, "right");
    write("HOW LONG A NEW REQUEST WAITS", 0, 244); const wt = Math.max(5, Math.ceil(s.worst / 5) * 5), b = window.drawAxes(ctx, [36, 252, W - 6, 300], { x: [0, LEN], y: [0, wt], xTicks: [], yTicks: [0, wt], yFmt: (v) => v + " s" }); ctx.fillStyle = RED; P.forEach((p) => { if (p.wait > 0) ctx.fillRect(a.sx(p.t), b.sy(p.wait), 1.7, 300 - b.sy(p.wait)); });
    write("COST AND LATE REQUESTS, FOR EVERY TARGET", 0, 330); const hs = Object.values(curve).flat().map((q) => q[0]), hi = Math.ceil(Math.max(...hs) / 10) * 10, lt = Math.max(0.1, Math.ceil(Math.max(...Object.values(curve).flat().map((q) => q[1])) * 10) / 10), c = window.drawAxes(ctx, [36, 342, 400, H - 26], { x: [0, hi], y: [0, lt], xTicks: window.niceTicks(0, hi, 4), yTicks: [0, lt], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "machine hours" }); for (const [k, o] of Object.entries(MODES)) { ctx.strokeStyle = o.color; ctx.globalAlpha = k === mode ? 1 : 0.5; ctx.lineWidth = k === mode ? 2.4 : 1.4; ctx.beginPath(); curve[k].forEach((q) => ctx.lineTo(c.sx(q[0]), c.sy(q[1]))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(c.sx(s.hours), c.sy(s.late), 5, 0, 7); ctx.fill(); write("lower left is best", 396, 354, undefined, undefined, "right");
    write("late", 566, 330, undefined, undefined, "right"); write("machine hours", W, 330, undefined, undefined, "right"); Object.entries(MODES).forEach(([k, o], i) => { const y = 354 + i * 26, q = all[k]; ctx.fillStyle = o.color; ctx.fillRect(424, y - 9, 10, 10); write(o.label, 440, y, k === mode ? "#fff" : "#94a3b8", "11px JetBrains Mono, monospace"); write((q.late * 100).toFixed(1) + "%", 604, y, q.late > 0.01 ? RED : GREEN, "600 12px JetBrains Mono, monospace", "right"); write(q.hours.toFixed(1), W, y, "#e2e8f0", "600 12px JetBrains Mono, monospace", "right"); });
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H); if (y < 300) setAt(Math.round(Math.max(5, Math.min(100, (x - 36) / (W - 42) * LEN)))); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// HOW MANY MACHINES" value={mode} onChange={setMode} options={Object.entries(MODES).map(([value, o]) => ({ value, label: o.label }))} help="Look ahead: continues the current trend until new machines would be ready." />
      <Slider label="// TARGET USE" min={0.3} max={0.95} step={0.05} value={target} onChange={setTarget} help="0.7 means: as many machines as needed to keep each one 70% busy." />
      <Slider label="// A NEW MACHINE NEEDS" min={0} max={12} step={1} value={boot} onChange={setBoot} suffix=" min" tone="violet" help="Finding a free machine, loading the program and the model weights." />
      <Slider label="// SIZE OF THE RUSH" min={0} max={200} step={20} value={rush} onChange={setRush} suffix=" per second" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LATE REQUESTS" value={(s.late * 100).toFixed(1) + "%"} accent={s.late > 0.01 ? RED : GREEN} />
        <StatReadout label="LONGEST WAIT" value={s.worst < 1 ? "under 1 s" : Math.round(s.worst) + " s"} accent={s.worst > 1 ? RED : GREEN} />
        <StatReadout label="MACHINE HOURS" value={s.hours.toFixed(1)} accent={BLUE} />
        <StatReadout label="REALLY BUSY" value={Math.round(s.use * 100) + "%"} accent={AMBER} />
      </div>
      <Legend items={[{ color: AMBER, label: "requests" }, { color: BLUE, label: "capacity" }, { color: RED, label: "too few machines" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The number of users changes all day. A fixed number of machines is either too expensive
        or too small. <b>Autoscaling</b> measures the load and starts or stops machines to match
        it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The rule is simple: enough machines so that each one is about <b>70% busy</b>.
        </DemoLI>
        <DemoLI>
          The hard part is the <b>delay</b>. A new machine must load the program and gigabytes
          of weights first. Until then, requests pile up.
        </DemoLI>
        <DemoLI>
          A lower target keeps machines in <b>reserve</b>. That costs money every hour, but
          covers the first minutes of a rush.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Looking ahead helps when the load rises steadily. It does not help against a rush
        without warning. The best cure is a shorter start: weights already on the disk, and a
        few machines kept warm.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is exactly the Kubernetes Horizontal Pod Autoscaler, cloud autoscaling
        groups and serverless concurrency control. The cold-start tax is why "scale
        to zero" is hard for big models, since loading weights can take many seconds,
        and why teams keep warm pools or provisioned concurrency. The reactive
        controller here is the simplest form; real systems add predictive scaling,
        scale-in cooldowns to avoid flapping, and request{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/batching/`}>batching</a>{" "}
        underneath each replica to raise per-replica capacity in the first place.
      </DemoP>
      <DemoP>
        Underneath it is the same queueing reality as batching. Utilization above
        100% means the queue and the latency run away, so the SLO breaks the instant
        demand crosses ready capacity. That leaves two levers:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Choosing the target utilization is a risk and cost decision, the serving
          analogue of a confidence threshold in a{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/model-cascade/`}>cascade</a>.
        </DemoLI>
        <DemoLI>
          Load shedding or admission control is the fallback when even max replicas
          are not enough.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Autoscaling"
      subtitle="Start machines when many users come, and stop them when they leave. The delay is the problem."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Two hours. Yellow is the number of requests, blue what the running machines can handle. Red means too few machines, and the strip below shows how long people then wait. Click in the chart to move the rush.",
  tries: [
    { ask: "Why does it fail during the rush?",
      set: { "// HOW MANY MACHINES": "React to the load", "// A NEW MACHINE NEEDS": 4 }, do: [], after: 600, check: ["LATE REQUESTS > 5", "LONGEST WAIT > 30"],
      see: "The machines are ordered in time, but they arrive minutes too late. Some people wait up to a minute.",
      why: "The rush needs one minute, a new machine four. All requests in between pile up." },
    { ask: "What does a reserve cost?",
      set: { "// HOW MANY MACHINES": "React to the load", "// TARGET USE": 0.4 }, do: [], after: 600, check: ["LATE REQUESTS < 1", "MACHINE HOURS > 28"],
      see: "Nobody waits, but the bill is 70% higher.",
      why: "At 40% use, more than half of every machine is free. This reserve covers the first minutes, and it is paid for all day." },
    { ask: "When does looking ahead help?",
      set: { "// HOW MANY MACHINES": "Look ahead", "// SIZE OF THE RUSH": 0, "// TARGET USE": 0.9, "// A NEW MACHINE NEEDS": 10 }, do: [], after: 600, check: ["LATE REQUESTS < 5"],
      see: "2.6% late instead of 28.7% when only reacting.",
      why: "Without a rush, the load rises slowly and steadily. The program continues the trend and orders machines ten minutes earlier. A sudden rush cannot be seen in any trend." },
  ],
  math: [String.raw`n(t) = \left\lceil \frac{\text{load}(t)}{u \cdot c} \right\rceil`, "n is the number of machines, c what one machine can handle, and u the target use. A smaller u means more reserve."],
  trap: "Scaling down as fast as up. The load often comes back a minute later, and the new start costs more than the short pause has saved. So wait a few minutes before stopping a machine.",
  say: "I scale on a signal that shows saturation early, such as queue length or requests in flight, and not only on processor use. The key number is the cold start: the reserve must cover the load growth during that time. For language models I shorten it with weights on local disk and a warm pool.",
};

window.mountDemo(<AutoscalingDemo />);
