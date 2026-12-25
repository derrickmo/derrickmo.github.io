// demos/reflection.jsx — the self-correction / reflection agent loop.
//
// An agent drafts an answer, a critic scores it and gives feedback, the agent
// revises, repeat — until the critic is satisfied or a budget runs out
// (Reflexion-style). We model the answer's true quality q in [0,1]: each revision
// moves it toward 1 by an amount set by how INFORMATIVE the critic's feedback is,
//     q <- q + 0.55 * (1 - q) * informativeness + noise,
// so an informative critic converges fast and a useless one plateaus. The critic
// is also only ACCURATE some of the time: it can false-pass a bad answer (ship
// garbage) or false-fail a good one (loop forever, burn budget).
//
// The whole point: self-correction is bounded by the verifier. A great critic
// makes reflection shine; a weak one wastes calls or ships the wrong thing.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, RUNS = 1500, GREEN = "#34d399", RED = "#f87171", AMBER = "#fbbf24";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, clamp = (v) => Math.max(0.02, Math.min(0.99, v));
// Draft, then: the critic says pass or revise. Good advice closes part of the gap, bad advice shakes the answer.
function runOnce(r, { judge, advice, need, most }) {
  let q = clamp(0.55 + 0.14 * gauss(r)); const log = [];
  for (let k = 0; ; k++) { const pass = (r() < judge) === (q >= need); log.push([q, pass]); if (pass || k === most) return { log, q, good: q >= need, out: !pass, calls: 1 + 2 * k + (k < most || pass ? 1 : 0) }; q = clamp(r() < advice ? q + 0.4 * (1 - q) + 0.03 * gauss(r) : q - 0.04 + 0.08 * gauss(r)); }
}

function ReflectionDemo() {
  const canvasRef = _useRef(null);
  const [judge, setJudge] = _useState(0.85);
  const [advice, setAdvice] = _useState(0.6);
  const [need, setNeed] = _useState(0.7);
  const [most, setMost] = _useState(4);
  const [seed, setSeed] = _useState(3);
  const [shown, setShown] = _useState(99);
  const [running, setRunning] = _useState(false);
  const set = { judge, advice, need, most }, one = runOnce(window.repeatableRandom(seed), set), end = Math.min(shown, one.log.length), done = end === one.log.length;
  const all = _useMemo(() => Array.from({ length: 11 }, (_, m) => { const r = window.repeatableRandom(500), c = { good: 0, bad: 0, outGood: 0, outBad: 0, calls: 0 }; for (let k = 0; k < RUNS; k++) { const v = runOnce(r, { ...set, most: m }); c[v.out ? (v.good ? "outGood" : "outBad") : v.good ? "good" : "bad"]++; c.calls += v.calls; } return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v / RUNS])); }), [judge, advice, need]), now = all[most], better = now.good + now.outGood, before = all[0].good + all[0].outGood;

  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (shown < one.log.length) setShown(shown + 1); else setRunning(false); }, 700); return () => clearTimeout(t); }, [running, shown, one.log.length]);
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, col = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("ONE ANSWER ON ITS WAY", 0, 11); const m = Math.max(4, most), a = window.drawAxes(ctx, [36, 24, W - 8, 188], { x: [-0.6, m + 0.4], y: [0, 1], xTicks: Array.from({ length: m + 1 }, (_, i) => i), xFmt: (v) => (v ? v : "draft"), yTicks: [0, 0.5, 1], yFmt: pct, xLabel: "revisions" }); ctx.fillStyle = "rgba(52,211,153,0.07)"; ctx.fillRect(36, 24, W - 44, a.sy(need) - 24); ctx.strokeStyle = GREEN; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(36, a.sy(need)); ctx.lineTo(W - 8, a.sy(need)); ctx.stroke(); ctx.setLineDash([]); write("good enough", W - 12, a.sy(need) - 5, GREEN, undefined, "right");
    const L = one.log.slice(0, end); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2.4; ctx.beginPath(); L.forEach(([q], i) => ctx.lineTo(a.sx(i), a.sy(q))); ctx.stroke(); L.forEach(([q, pass], i) => { const x = a.sx(i), y = a.sy(q), wrong = pass !== (q >= need); ctx.fillStyle = pass ? GREEN : AMBER; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); if (wrong) { ctx.strokeStyle = RED; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); } const low = y > 130; write(pass ? "critic: pass" : "critic: revise", x, low ? y - 16 : y + 23, wrong ? RED : "#cbd5e1", undefined, "center"); });
    if (done) write(one.out ? (one.good ? "Out of rounds. The answer was good all along." : "Out of rounds. The answer is still not good.") : one.good ? "Delivered, and good." : "Delivered, but not good enough.", 44, 39, one.good ? GREEN : RED, "600 12px JetBrains Mono, monospace");
    write("WHAT HAPPENS TO 1,500 ANSWERS, FOR EVERY LIMIT ON THE ROUNDS", 0, 226); const b = window.drawAxes(ctx, [36, 240, W - 8, H - 26], { x: [-0.5, 10.5], y: [0, 1], xTicks: Array.from({ length: 11 }, (_, i) => i), yTicks: [0, 0.5, 1], yFmt: pct, xLabel: "most revisions allowed" }), bw = (W - 44) / 11; all.forEach((v, k) => { let y = 0; for (const [key, col, al] of [["good", GREEN, 0.95], ["outGood", GREEN, 0.4], ["outBad", AMBER, 0.6], ["bad", RED, 0.9]]) { const y0 = b.sy(y), y1 = b.sy(y + v[key]); ctx.fillStyle = col; ctx.globalAlpha = al * (k === most ? 1 : 0.55); ctx.fillRect(b.sx(k) - bw * 0.38, y1, bw * 0.76, y0 - y1); y += v[key]; } ctx.globalAlpha = 1; if (k === most) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.strokeRect(b.sx(k) - bw * 0.38, b.sy(1), bw * 0.76, b.sy(0) - b.sy(1)); } });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (running) { setRunning(false); return; } if (done) { setSeed((v) => v + 1); setShown(1); } setRunning(true); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); setShown(99); }} tone="violet">NEW ANSWER</DemoButton>
      </div>
      <Slider label="// THE CRITIC JUDGES RIGHT" min={0.5} max={1} step={0.05} value={judge} onChange={setJudge} help="0.5 is a coin flip. 1 is a perfect test, for example code that either runs or not." />
      <Slider label="// THE ADVICE IS USEFUL" min={0} max={1} step={0.05} value={advice} onChange={setAdvice} help="How often a revision really improves the answer. Otherwise it only changes it, sometimes for the worse." />
      <Slider label="// QUALITY NEEDED" min={0.4} max={0.95} step={0.05} value={need} onChange={setNeed} tone="violet" help="From here on, an answer counts as good." />
      <Slider label="// MOST REVISIONS" min={0} max={10} step={1} value={most} onChange={setMost} tone="violet" help="After this many rounds the current answer is used." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="GOOD WITHOUT THE LOOP" value={Math.round(before * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="GOOD WITH THE LOOP" value={Math.round(better * 100) + "%"} accent={GREEN} />
        <StatReadout label="BAD, BUT PASSED" value={Math.round(now.bad * 100) + "%"} accent={RED} />
        <StatReadout label="CALLS PER ANSWER" value={now.calls.toFixed(1)} accent="#c084fc" />
      </div>
      <Legend items={[{ color: GREEN, label: "good" }, { color: AMBER, label: "out of rounds, not good" }, { color: RED, label: "bad, but passed" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Instead of using the first draft, let a <b>critic</b> read it. The critic says pass or
        revise, and gives advice. The writer improves the answer, and the critic reads again.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The critic has two jobs: to <b>judge</b> whether the answer is good, and to{" "}
          <b>help</b> improve it. Each can fail on its own.
        </DemoLI>
        <DemoLI>
          A weak judge lets bad answers pass, or sends good ones back until the rounds are
          used up.
        </DemoLI>
        <DemoLI>
          Weak advice costs calls without making the answer better.
        </DemoLI>
      </DemoUL>
      <DemoP>
        A model that checks its own work often misses its own mistakes, because it believes
        the same wrong things twice. The loop is strongest when the critic knows something new:
        a test that runs, a source to compare with, or another model.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the Reflexion / self-refine pattern and the core of agentic
        workflows: generate, critique, revise. It's the sequential cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/self-consistency/`} style={{ color: "#a855f7" }}>self-consistency</a>{" "}
        (which votes over parallel samples instead of iterating on one), and the
        critic is exactly where a learned{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/reward-model/`} style={{ color: "#a855f7" }}>reward
        / verifier model</a> plugs in. Verifier-guided revision is also what
        powers test-time-compute reasoning loops.
      </DemoP>
      <DemoP>
        The demo's lesson is the field's hard-won one: LLM self-correction helps
        when there's an <i>external, reliable</i> signal such as unit tests, a calculator, a retrieval check
        or a strong reward model, and is weak or even harmful when the model is just grading its own homework, because the same
        blind spots that produced the error also pass it. That's why production
        agents wire reflection to tools and verifiers, cap the budget, and prefer a
        trustworthy critic over more rounds.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Self-Correction (Reflection)"
      subtitle="Write, criticize, improve, and know when to stop"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Top: one answer and its quality after each revision. The dots are the verdicts of the critic.","A red ring marks a wrong verdict.","Bottom: what happens to many answers. Green is good, red is bad but passed."],
  tries: [
    { ask: "How much does a decent critic help?",
      set: { "// THE CRITIC JUDGES RIGHT": 0.85, "// THE ADVICE IS USEFUL": 0.6, "// MOST REVISIONS": 4, "// QUALITY NEEDED": 0.7 }, do: [], after: 400, check: ["GOOD WITH THE LOOP > 60", "GOOD WITHOUT THE LOOP < 25"],
      see: "The share of good answers rises from 14% to about 70%. Every answer costs about five calls.",
      why: "Most bad drafts are sent back, and most revisions improve them." },
    { ask: "What if the critic only guesses?",
      set: { "// THE CRITIC JUDGES RIGHT": 0.55, "// THE ADVICE IS USEFUL": 0.6, "// MOST REVISIONS": 4, "// QUALITY NEEDED": 0.7 }, do: [], after: 400, check: ["BAD, BUT PASSED > 45"],
      see: "More than half of the answers are bad and pass anyway. More rounds do not help.",
      why: "Nearly every second bad draft gets a pass at once. This happens when a model checks its own work and shares its own blind spots." },
    { ask: "And with perfect tests?",
      set: { "// THE CRITIC JUDGES RIGHT": 1, "// THE ADVICE IS USEFUL": 0.6, "// MOST REVISIONS": 8, "// QUALITY NEEDED": 0.7 }, do: [], after: 400, check: ["GOOD WITH THE LOOP > 90", "BAD, BUT PASSED = 0%"],
      see: "Nothing bad gets through, and almost every answer becomes good in the end.",
      why: "A test that really runs cannot be talked into a pass. Then the loop only needs enough rounds." },
  ],
  math: [String.raw`q_{k+1} = q_k + \alpha\,(1 - q_k) \;\text{ with useful advice}, \qquad \text{stop when the critic passes or } k = K`, "A useful revision closes a share α of the gap to a perfect answer. The number of rounds K limits the cost."],
  trap: "Asking the same model “are you sure?” and calling it a check. It may even talk itself out of a right answer.",
  say: "Self-Refine and Reflexion are the known names. The loop needs a signal from outside, such as tests, tools or sources. Always set a limit on the rounds and keep the best version, not the last one.",
};

window.mountDemo(<ReflectionDemo />);
