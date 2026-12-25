// demos/speculative-decoding.jsx — speculative decoding (draft + verify).
//
// A small fast DRAFT model proposes k tokens; the big TARGET model verifies all k
// in one parallel forward pass. The longest prefix the target agrees with is
// accepted; the first disagreement is replaced by a token resampled from the
// target (and if all k are accepted, a free bonus token comes along). So each
// target pass emits accepted+1 tokens instead of 1 — a lossless speedup whose
// size depends on how often the draft agrees (its quality) and the lookahead k.
// Honest simulation: per-token acceptance ~ Bernoulli(agreement), prefix-stopping.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", RED = "#f87171", VIOLET = "#c084fc", AMBER = "#fbbf24";
const TEXT = "The small model writes a few words ahead . The large model reads them all at once and keeps the part it agrees with . At the first word it would not have written , it puts its own word and the game starts again . The result is the same text as before , only sooner .".split(" ");
// How often will k drafts in a row be right? Each round costs k small steps and one large one.
const perRound = (p, k) => (p >= 1 ? k + 1 : (1 - p ** (k + 1)) / (1 - p)), speedup = (p, k, c) => perRound(p, k) / (1 + k * c);
function play(p, k, seed) { const r = window.repeatableRandom(seed), luck = TEXT.map(() => r()), rounds = []; let i = 0; while (i < TEXT.length) { const draft = []; let ok = 0; for (let j = 0; j < k && i + j < TEXT.length - 1; j++) { const good = luck[i + j] < p && ok === j; if (good) ok++; draft.push({ word: good ? TEXT[i + j] : ok === j ? TEXT[(luck[i + j] * 997 | 0) % TEXT.length] : TEXT[i + j], state: good ? "ok" : ok === j ? "wrong" : "unused" }); if (!good && ok === j) ok = j; if (draft[j].state === "wrong") for (j++; j < k && i + j < TEXT.length - 1; j++) draft.push({ word: TEXT[i + j], state: "unused" }); } rounds.push({ from: i, draft, ok, own: TEXT[i + ok] }); i += ok + 1; } return rounds; }

function SpeculativeDecodingDemo() {
  const canvasRef = _useRef(null);
  const [p, setP] = _useState(0.7);
  const [k, setK] = _useState(4);
  const [cost, setCost] = _useState(0.1);
  const [seed, setSeed] = _useState(1);
  const [step, setStep] = _useState(100);
  const [running, setRunning] = _useState(false);
  const rounds = _useMemo(() => play(p, k, seed), [p, k, seed]), last = rounds.length, at = Math.min(step, last), now = rounds.slice(0, at), words = now.reduce((s, r) => s + r.ok + 1, 0), time = now.reduce((s, r) => s + 1 + cost * k, 0), KS = Array.from({ length: 13 }, (_, i) => i), best = KS.reduce((a, b) => (speedup(p, b, cost) > speedup(p, a, cost) ? b : a), 0), waste = now.reduce((s, r) => s + r.draft.length - r.ok, 0), drafts = now.reduce((s, r) => s + r.draft.length, 0);
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < last) setStep(at + 1); else setRunning(false); }, 450); return () => clearTimeout(t); }, [running, at, last]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("EACH LINE IS ONE STEP OF THE LARGE MODEL", 0, 11); const fit = 22, rows = now.slice(-fit), skip = now.length - rows.length; ctx.save(); ctx.beginPath(); ctx.rect(0, 14, 452, H); ctx.clip(); rows.forEach((r, i) => { const y = 18 + i * 19; let x = 26; write(skip + i + 1, 18, y + 12, undefined, undefined, "right"); ctx.font = "10px JetBrains Mono, monospace"; const chip = (t, bg, c, line) => { const w = ctx.measureText(t).width + 9; ctx.fillStyle = bg; ctx.fillRect(x, y, w, 16.5); write(t, x + 4.5, y + 12, c, "10px JetBrains Mono, monospace"); if (line) { ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + 3, y + 8.5); ctx.lineTo(x + w - 3, y + 8.5); ctx.stroke(); } x += w + 2; }; r.draft.forEach((d) => { if (d.state === "ok") chip(d.word, "rgba(52,211,153,0.28)", "#d1fae5"); }); chip(r.own, "rgba(192,132,252,0.45)", "#fff"); r.draft.forEach((d) => { if (d.state === "wrong") chip(d.word, "rgba(248,113,113,0.22)", RED, true); if (d.state === "unused") chip(d.word, "rgba(148,163,184,0.08)", "#64748b", true); }); }); ctx.restore();
    write("TIME FOR THE WORDS SO FAR", 474, 11); const tm = Math.max(words, 1), bar = (y, t, v, parts) => { write(t, 474, y + 8, "#cbd5e1", "10px JetBrains Mono, monospace"); let x = 474; parts.forEach(([q, c]) => { ctx.fillStyle = c; ctx.fillRect(x, y + 14, 200 * q / Math.max(tm, time), 15); x += 200 * q / Math.max(tm, time); }); write(v, x + 6, y + 26, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }; bar(24, "large model alone", words, [[words, VIOLET]]); bar(66, "with drafts", time.toFixed(1), [[at, VIOLET], [time - at, GREEN]]); write("violet: large model, green: small one", 474, 114);
    write("SPEEDUP FOR EVERY NUMBER OF DRAFT WORDS", 474, 152); const top = Math.max(2, Math.ceil(Math.max(...KS.map((q) => speedup(p, q, cost))))), a = window.drawAxes(ctx, [500, 168, W - 8, 330], { x: [0, 12], y: [0, top], xTicks: [0, 2, 4, 6, 8, 10, 12], yTicks: window.niceTicks(0, top, 4), yFmt: (v) => v + "×", xLabel: "draft words" }); ctx.strokeStyle = "rgba(148,163,184,0.7)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(500, a.sy(1)); ctx.lineTo(W - 8, a.sy(1)); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6; ctx.beginPath(); KS.forEach((q) => ctx.lineTo(a.sx(q), a.sy(speedup(p, q, cost)))); ctx.stroke(); ctx.fillStyle = GREEN; ctx.beginPath(); ctx.arc(a.sx(best), a.sy(speedup(p, best, cost)), 4.5, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(k), a.sy(speedup(p, k, cost)), 5.5, 0, 7); ctx.fill();
    write(`best: ${best} words, ${speedup(p, best, cost).toFixed(1)} times as fast`, 474, 376, GREEN, "600 11px JetBrains Mono, monospace"); write("white: your setting", 474, 394);
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (!running && at >= last) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "WRITE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">AGAIN</DemoButton>
      </div>
      <Slider label="// DRAFT WORDS PER ROUND" min={0} max={12} step={1} value={k} onChange={(v) => { setRunning(false); setK(v); }} />
      <Slider label="// HOW OFTEN A DRAFT IS RIGHT" min={0.2} max={0.95} step={0.05} value={p} onChange={(v) => { setRunning(false); setP(v); }} help="Depends on the small model and on the text. Code and fixed phrases are easy to guess." />
      <Slider label="// COST OF THE SMALL MODEL" min={0.02} max={0.5} step={0.02} value={cost} onChange={setCost} tone="violet" help="Time for one word, compared with one step of the large model." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FASTER, IN THIS TEXT" value={at ? (words / time).toFixed(2) + "×" : "—"} accent={AMBER} />
        <StatReadout label="FASTER, ON AVERAGE" value={speedup(p, k, cost).toFixed(2) + "×"} accent={AMBER} />
        <StatReadout label="WORDS PER LARGE STEP" value={at ? (words / at).toFixed(1) : "—"} accent={VIOLET} />
        <StatReadout label="DRAFTS THROWN AWAY" value={drafts ? Math.round(100 * waste / drafts) + "%" : "—"} accent={RED} />
      </div>
      <Legend items={[{ color: GREEN, label: "draft accepted" }, { color: VIOLET, label: "from the large model" }, { color: RED, label: "draft rejected" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A large language model writes one word per step. Checking several words at once takes
        hardly longer, because most of the time goes into moving the weights.{" "}
        <b>Speculative decoding</b> uses this: a small model guesses ahead, and the large one
        checks.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The small model writes a few <b>draft</b> words. This is cheap.
        </DemoLI>
        <DemoLI>
          The large model checks them all in <b>one</b> step and keeps everything up to the
          first mistake.
        </DemoLI>
        <DemoLI>
          It adds <b>one word of its own</b>. So every round brings at least one word.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The quality does not suffer: the result follows exactly the same probabilities as with
        the large model alone. But too many drafts are wasted work, because after the first
        mistake everything is thrown away.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Speculative decoding (Leviathan et al.; Chen et al., 2023) is a leading
        LLM inference-latency optimization, exact rather than lossy. It trades a
        little extra compute (the draft + verifying tokens that get rejected) for
        far fewer sequential steps of the expensive model, and it composes with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kv-cache/`} style={{ color: "#a855f7" }}>KV
        caching</a> and the sampling you tune in the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/decoding/`} style={{ color: "#a855f7" }}>decoding</a>{" "}
        demo (the accept/reject test is built to preserve the target's exact
        distribution at any temperature).
      </DemoP>
      <DemoP>
        Variants change where the draft comes from: a separate small model, the
        target's own early layers (self-speculation), n-gram/prompt lookup, or
        learned multi-token heads (Medusa, EAGLE). All share this loop and live or
        die on acceptance rate × lookahead. It sits in the efficiency toolkit
        beside quantization, pruning, and MoE, but uniquely it speeds up{" "}
        <i>inference latency</i> with zero quality loss.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Speculative Decoding"
      subtitle="A small model guesses ahead, and the large one checks several words at once."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/llm-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each line is one step of the large model. Green words were guessed by the small model and accepted. Red is the first wrong guess, gray everything after it. Violet is the word the large model writes itself. The chart shows the speedup for every number of draft words.",
  tries: [
    { ask: "Are more drafts always better?",
      set: { "// DRAFT WORDS PER ROUND": 12, "// HOW OFTEN A DRAFT IS RIGHT": 0.4 }, do: ["TO THE END"], after: 500, check: ["FASTER, ON AVERAGE < 1", "DRAFTS THROWN AWAY > 85"],
      see: "It is slower than the large model alone. More than 90% of the drafts are thrown away.",
      why: "After the first mistake everything else is useless, but the small model has already spent the time." },
    { ask: "What if the text is easy to guess?",
      set: { "// DRAFT WORDS PER ROUND": 10, "// HOW OFTEN A DRAFT IS RIGHT": 0.9 }, do: ["TO THE END"], after: 500, check: ["FASTER, ON AVERAGE > 3"],
      see: "More than three times as fast. The whole text needs only 8 large steps.",
      why: "Long runs of green words are common now. The better the guesses, the longer the drafts should be." },
    { ask: "How cheap must the small model be?",
      set: { "// DRAFT WORDS PER ROUND": 4, "// HOW OFTEN A DRAFT IS RIGHT": 0.7, "// COST OF THE SMALL MODEL": 0.4 }, do: ["TO THE END"], after: 500, check: ["FASTER, ON AVERAGE < 1.2"],
      see: "The gain is almost gone, although 70% of the guesses are right.",
      why: "Four drafts cost 1.6 large steps. A larger draft model guesses better, but its own time eats up the profit." },
  ],
  math: [String.raw`\text{speedup} = \frac{1 - p^{\,k+1}}{(1-p)\,(1 + k\,c)}`, "p is the chance that a draft word is right, k the number of drafts, and c the cost of one small step. The first part is the average number of words per round, the last factor is the time per round."],
  trap: "Measuring only the share of accepted words. A draft model that is right more often but twice as slow can be worse. What counts is the time per written word.",
  say: "Speculative decoding drafts k tokens with a cheap model and verifies them in one forward pass of the target model. With the right acceptance rule, the output distribution is exactly that of the target model. It lowers latency, and it helps most when the hardware is not already busy with a large batch.",
};

window.mountDemo(<SpeculativeDecodingDemo />);
