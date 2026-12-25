// demos/self-consistency.jsx — self-consistency (sample-and-vote) for LLMs.
//
// Instead of trusting one chain-of-thought, sample N of them and take the
// majority answer. We model each chain as a draw that is correct with
// probability p (the single-sample accuracy); when it errs it lands on a wrong
// option, either scattered uniformly over the distractors or — with correlation
// c — funnelled onto one systematic wrong answer (the failure mode voting can't
// fix). This is an honest simulation of the voting statistics, not a real model.
//
// The live chips show one set of N samples (re-sampled a couple of times a
// second so you feel the variance). The bottom curve is the real payoff:
// P(majority vote is correct) vs the number of samples, estimated by Monte
// Carlo, against the dashed single-sample baseline p.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, QS = 100, POOL = 800, NAMES = "ABCDEF", RED = "#f87171", GREEN = "#34d399";
// Answer 0 is right. A tricky question lures the model to answer 1 in most of its samples.
function makePool(p, K, tricky) { const r = window.repeatableRandom(11); return Array.from({ length: POOL }, () => { const bad = r() < tricky, pr = bad ? 0.2 : Math.max(0.02, Math.min(0.98, p + 0.12 * (r() - 0.5))), votes = Array.from({ length: 49 }, () => (r() < pr ? 0 : bad && r() < 0.85 ? 1 : 1 + ((r() * (K - 1)) | 0))); return { bad, votes }; }); }
const tally = (v, n, K) => { const c = new Array(K).fill(0); for (let i = 0; i < n; i++) c[v[i]]++; return c; }, winner = (c, v) => { const m = Math.max(...c); return v.find((x) => c[x] === m); };   // a tie goes to the answer that came first

function SelfConsistencyDemo() {
  const canvasRef = _useRef(null);
  const [p, setP] = _useState(0.55);
  const [n, setN] = _useState(9);
  const [K, setK] = _useState(4);
  const [tricky, setTricky] = _useState(0.1);
  const [pick, setPick] = _useState(0);
  const [running, setRunning] = _useState(false);
  const pool = _useMemo(() => makePool(p, K, tricky), [p, K, tricky]), win = (q, m) => winner(tally(q.votes, m, K), q.votes) === 0, curve = _useMemo(() => Array.from({ length: 25 }, (_, i) => pool.filter((q) => win(q, 2 * i + 1)).length / POOL), [pool, K]);
  const q = pool[pick], c = tally(q.votes, n, K), w = winner(c, q.votes), single = curve[0], now = curve[(n - 1) / 2];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, col = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write(`QUESTION ${pick + 1}: ${n} SAMPLED ANSWER${n > 1 ? "S" : ""}${q.bad ? "  (A TRICKY ONE)" : ""}`, 0, 11); for (let i = 0; i < n; i++) { const x = (i % 25) * 15.4, y = 20 + ((i / 25) | 0) * 18; ctx.fillStyle = q.votes[i] ? (q.votes[i] === 1 ? RED : "rgba(248,113,113,0.5)") : GREEN; ctx.fillRect(x, y, 13, 15); write(NAMES[q.votes[i]], x + 6.5, y + 11, "#0b1020", "700 10px JetBrains Mono, monospace", "center"); }
    write("THE VOTES", 412, 11); const bw = 296 / K; c.forEach((v, k) => { const x = 412 + k * bw, h = 74 * v / n, y = 112 - h; ctx.fillStyle = k ? RED : GREEN; ctx.globalAlpha = k === w ? 1 : 0.35; ctx.fillRect(x + 4, y, bw - 8, h); ctx.globalAlpha = 1; write(v, x + bw / 2, y - 5, "#e2e8f0", "600 11px JetBrains Mono, monospace", "center"); write(NAMES[k] + (k ? "" : " right"), x + bw / 2, 126, k ? "#94a3b8" : GREEN, undefined, "center"); }); write(w ? "The vote picks a wrong answer." : "The vote picks the right answer.", 0, 100, w ? RED : GREEN, "600 13px JetBrains Mono, monospace");
    write("100 QUESTIONS. CLICK ONE. THE HEIGHT SHOWS ITS SHARE OF RIGHT SAMPLES", 0, 156); for (let i = 0; i < QS; i++) { const x = (i % 25) * 28.6, y = 166 + ((i / 25) | 0) * 24, u = pool[i], good = win(u, n), s = tally(u.votes, n, K)[0] / n; ctx.fillStyle = good ? "rgba(52,211,153,0.2)" : "rgba(248,113,113,0.2)"; ctx.fillRect(x, y, 25, 20); ctx.fillStyle = good ? GREEN : RED; ctx.fillRect(x, y + 20 - 20 * s, 25, 20 * s); if (i === pick) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(x, y, 25, 20); } }
    write("RIGHT ANSWERS AGAINST THE NUMBER OF SAMPLES", 0, 284); const a = window.drawAxes(ctx, [36, 298, W - 8, H - 26], { x: [1, 49], y: [0, 1], xTicks: [1, 10, 20, 30, 40, 49], yTicks: [0, 0.25, 0.5, 0.75, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "samples" }), hline = (v, col, t, dy) => { ctx.strokeStyle = col; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(36, a.sy(v)); ctx.lineTo(W - 8, a.sy(v)); ctx.stroke(); ctx.setLineDash([]); write(t, W - 12, a.sy(v) + dy, col, undefined, "right"); }; hline(single, "#94a3b8", "one sample", 12); if (tricky > 0.02) hline(1 - tricky, "#fbbf24", "all but the tricky questions", -5);
    ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2.4; ctx.beginPath(); curve.forEach((v, i) => ctx.lineTo(a.sx(2 * i + 1), a.sy(v))); ctx.stroke(); ctx.fillStyle = "#60a5fa"; ctx.beginPath(); ctx.arc(a.sx(n), a.sy(now), 6, 0, 7); ctx.fill();
  });
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (n < 49) setN(n + 2); else setRunning(false); }, 260); return () => clearTimeout(t); }, [running, n]);
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), i = Math.floor(x / 28.6) + 25 * Math.floor((y - 166) / 24); if (y > 166 && i >= 0 && i < QS) setPick(i); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <DemoButton onClick={() => { if (!running && n >= 49) setN(1); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "ADD SAMPLES"}</DemoButton>
      <Slider label="// SAMPLES PER QUESTION" min={1} max={49} step={2} value={n} onChange={setN} help="How often the model solves the same question from scratch." />
      <Slider label="// ONE SAMPLE IS RIGHT" min={0.2} max={0.95} step={0.05} value={p} onChange={setP} tone="violet" help="How often one answer is right, for an ordinary question." />
      <Slider label="// TRICKY QUESTIONS" min={0} max={0.5} step={0.05} value={tricky} onChange={setTricky} tone="violet" help="Share of questions at which the model makes the same mistake nearly every time." />
      <Slider label="// POSSIBLE ANSWERS" min={2} max={6} step={1} value={K} onChange={setK} help="With many possible answers, wrong samples rarely agree with each other." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT WITH ONE SAMPLE" value={Math.round(single * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="RIGHT WITH THE VOTE" value={Math.round(now * 100) + "%"} accent="#60a5fa" />
        <StatReadout label="GAIN" value={(now >= single ? "+" : "−") + Math.abs(Math.round((now - single) * 100))} accent={now >= single ? GREEN : RED} />
        <StatReadout label="COST" value={n + "×"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: GREEN, label: "right" }, { color: RED, label: "wrong" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Ask a model the same hard question several times, with some randomness, and you get
        different ways of thinking and different answers. Take the answer that comes up{" "}
        <b>most often</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          There is one way to be right and many ways to be wrong. Random mistakes{" "}
          <b>scatter</b>, right answers pile up.
        </DemoLI>
        <DemoLI>
          The first few samples help most. After that the gain gets small, while the cost
          keeps growing.
        </DemoLI>
        <DemoLI>
          If the model makes the <b>same mistake</b> every time, the vote only makes it look
          more certain.
        </DemoLI>
      </DemoUL>
      <DemoP>
        So the number of samples is not what matters most. What matters is that the samples
        fail in <b>different</b> ways. For the tricky questions you need something from
        outside, such as a calculator, a test or a better model.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Self-consistency (Wang et al., 2022) is the simplest reliability pattern
        for LLMs: sample several chains at nonzero temperature, then majority-vote
        the final answer. It reliably lifts accuracy on reasoning benchmarks for
        the price of N forward passes, and it's the seed of richer schemes: best-of-N against a verifier, tree-of-thought search, and the test-time
        compute scaling behind reasoning models. The{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/decoding/`} style={{ color: "#a855f7" }}>decoding</a>{" "}
        temperature is what creates the diversity it depends on.
      </DemoP>
      <DemoP>
        The correlation knob is the practical caveat. Sampling diversity (and so
        the independence voting needs) comes from temperature: too low and every
        chain is a near-copy (high correlation, no benefit), too high and p itself
        collapses. Real deployments tune that sweet spot, cap N for cost, and pair
        voting with a verifier precisely because a model's errors are rarely fully independent, the assumption this demo lets you break on purpose.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Self-Consistency"
      subtitle="Ask several times and let the answers vote"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["At the top are the samples for one question and their votes.","Each small box is one question. Green means that the vote is right.","The curve shows how the share of right answers grows with the number of samples."],
  tries: [
    { ask: "How much do nine samples help?",
      set: { "// SAMPLES PER QUESTION": 9, "// TRICKY QUESTIONS": 0.1, "// ONE SAMPLE IS RIGHT": 0.55, "// POSSIBLE ANSWERS": 4 }, do: [], after: 400, check: ["GAIN > 15"],
      see: "The share of right answers rises from about half to more than three quarters.",
      why: "Right samples agree with each other. Wrong ones spread over three different answers." },
    { ask: "Do more samples fix everything?",
      set: { "// SAMPLES PER QUESTION": 49, "// TRICKY QUESTIONS": 0.4, "// ONE SAMPLE IS RIGHT": 0.55, "// POSSIBLE ANSWERS": 4 }, do: [], after: 400, check: ["RIGHT WITH THE VOTE < 68", "COST = 49×"],
      see: "The curve stops at the yellow line. Click on a red box: most of its samples give the same wrong answer.",
      why: "At tricky questions the model is wrong in the same way every time. 49 copies of one mistake are still a mistake." },
    { ask: "Can the vote make it worse?",
      set: { "// SAMPLES PER QUESTION": 49, "// TRICKY QUESTIONS": 0, "// ONE SAMPLE IS RIGHT": 0.4, "// POSSIBLE ANSWERS": 2 }, do: [], after: 400, check: ["RIGHT WITH THE VOTE < 25"],
      see: "The vote is much worse than a single sample.",
      why: "With two possible answers and 40% right samples, the wrong answer has the majority. Set the possible answers to six, and the vote is nearly always right." },
  ],
  math: [String.raw`\hat{a} = \arg\max_a \sum_{i=1}^{N} \mathbb{1}[a_i = a]`, "Count how often each answer a appears among the N samples and take the most common one. It wins if the right answer is the most likely one, even with less than half of the samples."],
  trap: "Reading a clear vote as certainty. A shared mistake also gives a clear vote.",
  say: "It needs a temperature above zero and answers that can be compared, such as numbers. The cost grows with N. If a check exists, like unit tests, choose the best sample with it instead of voting.",
};

window.mountDemo(<SelfConsistencyDemo />);
