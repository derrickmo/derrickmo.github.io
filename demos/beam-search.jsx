// demos/beam-search.jsx — beam search vs greedy vs sampling, on a tiny
// hand-crafted language model. The LM is a context→distribution lookup over a
// small vocab; we draw the search frontier as a tree, then compare what each
// decoding rule keeps.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 372;

// Two toy language models. The next word depends only on the last one, so every sentence can be checked by hand.
const MODELS = {
  cat: {
    "<s>": { the: 0.85, dog: 0.1, cat: 0.05 }, the: { cat: 0.55, dog: 0.4, slept: 0.03, ran: 0.02 }, cat: { slept: 0.5, ran: 0.45, ".": 0.05 }, dog: { ran: 0.65, slept: 0.25, ".": 0.1 },
    ran: { fast: 0.7, well: 0.2, ".": 0.1 }, slept: { well: 0.6, ".": 0.35, fast: 0.05 }, fast: { ".": 0.95, well: 0.05 }, well: { ".": 0.95, fast: 0.05 },
  },
  short: {
    "<s>": { yes: 0.52, I: 0.48 }, yes: { ".": 0.36, sure: 0.34, please: 0.3 }, sure: { ".": 0.5, please: 0.5 }, please: { ".": 1 }, I: { agree: 0.9, see: 0.1 }, see: { ".": 1 },
    agree: { with: 0.7, ".": 0.3 }, with: { you: 0.9, that: 0.1 }, you: { fully: 0.6, ".": 0.4 }, that: { ".": 1 }, fully: { ".": 1 },
  },
};
const MAXLEN = 7;
const score = (b, alpha) => b.logp / Math.pow(Math.max(1, b.seq.length), alpha);

// Every round: extend all open beams by every possible word, sort, keep the best K.
function beamDecode(LM, K, alpha) {
  let beams = [{ seq: [], tok: "<s>", logp: 0, done: false, parent: null, kept: true }], scored = 0;
  const rounds = [beams];
  for (let t = 0; t < MAXLEN && !beams.every((b) => b.done); t++) {
    const cands = [];
    for (const b of beams) {
      if (b.done) { cands.push({ ...b, parent: b, again: true }); continue; }
      for (const [w, p] of Object.entries(LM[b.tok])) { scored++; cands.push({ seq: b.seq.concat(w), tok: w, logp: b.logp + Math.log(p), done: w === ".", parent: b, p }); }
    }
    cands.sort((a, b) => score(b, alpha) - score(a, alpha)); cands.forEach((c, i) => { c.kept = i < K; });
    beams = cands.slice(0, K); rounds.push(cands);
  }
  return { best: beams[0], rounds, scored };
}
// every complete sentence, to know what the best possible answer is
function bestOf(LM, alpha) { let best = null; const walk = (b) => { if (b.done) { if (!best || score(b, alpha) > score(best, alpha)) best = b; return; } if (b.seq.length >= MAXLEN) return; for (const [w, p] of Object.entries(LM[b.tok])) walk({ seq: b.seq.concat(w), tok: w, logp: b.logp + Math.log(p), done: w === "." }); }; walk({ seq: [], tok: "<s>", logp: 0 }); return best; }
const say = (b) => b.seq.join(" ").replace(" .", ".");

function BeamSearchDemo() {
  const canvasRef = _useRef(null);
  const [model, setModel] = _useState("cat");
  const [K, setK] = _useState(2);
  const [alpha, setAlpha] = _useState(0);
  const [step, setStep] = _useState(null);          // null = finished, otherwise rounds shown
  const LM = MODELS[model];
  const { best, rounds, scored } = _useMemo(() => beamDecode(LM, K, alpha), [LM, K, alpha]);
  const greedy = _useMemo(() => beamDecode(LM, 1, 0).best, [LM]), ideal = _useMemo(() => bestOf(LM, alpha), [LM, alpha]);
  const n = step == null ? rounds.length - 1 : Math.min(step, rounds.length - 1), over = n === rounds.length - 1;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const text = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.fillText(s, x, y); };
    const cols = rounds.length - 1, cw = W / cols, bw = Math.min(100, cw - 30), rh = 44, top = 26, SHOW = 8;
    const pos = (t, i) => [(t - 1) * cw + (cw - bw) / 2, top + i * rh], win = new Set(); if (over) for (let b = best; b; b = b.parent) win.add(b);
    for (let t = 1; t <= n; t++) {
      text("WORD " + t, (t - 1) * cw + cw / 2, 11, "#94a3b8", undefined, "center");
      rounds[t].slice(0, SHOW).forEach((b, i) => {
        const [x, y] = pos(t, i), gold = win.has(b), col = gold ? "#fbbf24" : b.kept ? (b.done ? "#34d399" : "#60a5fa") : "#64748b";
        const pi = t > 1 ? rounds[t - 1].indexOf(b.parent) : -1;
        if (pi >= 0 && pi < SHOW) { const [px, py] = pos(t - 1, pi); ctx.strokeStyle = col; ctx.globalAlpha = b.kept ? 0.9 : 0.35; ctx.lineWidth = gold ? 2.6 : 1; ctx.beginPath(); ctx.moveTo(px + bw, py + 16); ctx.bezierCurveTo(px + bw + 16, py + 16, x - 16, y + 16, x, y + 16); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.globalAlpha = b.kept ? 1 : 0.8; ctx.fillStyle = b.kept ? col + "26" : "rgba(15,23,42,0.6)"; ctx.strokeStyle = col; ctx.lineWidth = gold ? 2 : 1; ctx.beginPath(); ctx.roundRect(x, y, bw, 33, 5); ctx.fill(); ctx.stroke();
        text(b.again ? (say(b).length > 13 ? "…" + say(b).slice(-11) : say(b)) : b.tok, x + 7, y + 14, b.kept ? "#f1f5f9" : "#94a3b8", (b.again ? "" : "600 ") + (b.again ? "10px" : "12px") + " JetBrains Mono, monospace");
        if (!b.again) text(`${(b.p * 100).toFixed(0)}%`, x + bw - 6, y + 14, "#94a3b8", undefined, "right");
        text(alpha ? "score " + score(b, alpha).toFixed(2) : "all: " + (Math.exp(b.logp) * 100).toFixed(1) + "%", x + 7, y + 27, col); ctx.globalAlpha = 1;
      });
      if (rounds[t].length > SHOW) text(`+${rounds[t].length - SHOW} more dropped`, (t - 1) * cw + cw / 2, top + SHOW * rh + 6, "#64748b", undefined, "center");
    }
  }, [rounds, best, n, over, alpha]);

  const pct = (b) => (Math.exp(b.logp) * 100).toFixed(1) + "%";
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// MODEL" value={model} onChange={(v) => { setModel(v); setStep(null); }} options={[{ value: "cat", label: "Cat and dog" }, { value: "short", label: "Short or long answer" }]} />
      <Slider label="// BEAM WIDTH" min={1} max={5} step={1} value={K} onChange={(v) => { setK(v); setStep(null); }}
        help="How many unfinished sentences are kept after each word. 1 is the same as greedy." />
      <Slider label="// LENGTH NORMALIZATION" min={0} max={1.2} step={0.1} value={alpha} onChange={(v) => { setAlpha(v); setStep(null); }} tone="violet"
        help="Divide the log-probability by length to this power. 0 switches it off, and 0.6 to 1 is usual." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setStep((s) => (s == null || s >= rounds.length - 1 ? 1 : s + 1))} primary>NEXT WORD</DemoButton>
        <DemoButton onClick={() => setStep(null)}>SHOW ALL</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="BEAM SEARCH SAYS" value={over ? say(best) : "..."} accent="#fbbf24" />
        <StatReadout label="ITS PROBABILITY" value={over ? pct(best) : "..."} accent="#fbbf24" />
        <StatReadout label="GREEDY SAYS" value={say(greedy)} />
        <StatReadout label="GREEDY PROBABILITY" value={pct(greedy)} />
        <StatReadout label="FOUND THE BEST SENTENCE" value={over ? (say(best) === say(ideal) ? "yes" : "no") : "..."} accent={say(best) === say(ideal) ? "#34d399" : "#f87171"} />
        <StatReadout label="WORDS SCORED" value={scored} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "kept" }, { color: "#475569", label: "dropped" }, { color: "#34d399", label: "finished" }, { color: "#fbbf24", label: "winner" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Each step, a language model gives you a probability distribution over the
        next word. Two ways to walk through that tree:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Greedy</b> takes the top one. Fast, but often suboptimal, because a
          locally best token can lead into a low-probability dead end.
        </DemoLI>
        <DemoLI>
          <b>Beam search</b> keeps the top <i>K</i> running candidates by total
          log-probability and expands all of them in parallel.
        </DemoLI>
        <DemoLI>
          The yellow path is the winner. Gray boxes were scored and dropped.
        </DemoLI>
      </DemoUL>
      <DemoP>
        With a beam width of 1 both are the same. A wider beam costs more time and finds
        sentences with a higher probability, but that is not always what you want. The
        probability of a sentence is a product, so it shrinks with every word and{" "}
        <b>short answers win</b>. Dividing by the length corrects this.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Decoding is the unsung hero of LLMs, because the same model can sound smart
        or stupid depending on the strategy:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Greedy</b> for code completion, where you want the highest-probability
          token, and <b>beam</b> for translation and summarization, where a coherent
          global sequence matters.
        </DemoLI>
        <DemoLI>
          <b>Nucleus or top-p</b> for chat, which buys variety without garbage.
        </DemoLI>
        <DemoLI>
          <b>Temperature</b> for everything. It is the single most impactful knob
          most users never touch.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Modern systems combine tricks on top of the same tree. Constrained decoding
        forces grammars or JSON schemas, speculative decoding uses a small draft
        model to propose K tokens that a big model verifies in parallel, and length
        normalization and coverage penalties stop beam search from preferring
        boringly short outputs.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Beam Search Tree"
      subtitle="Keep the second-best idea alive for a while. It may turn out to be the best sentence."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-nlp/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each column is one more word. A box shows the word, its probability after the previous word, and below that the probability of the whole sentence so far. Gray boxes were scored and dropped.",
  tries: [
    { ask: "Beam width 1 always takes the best next word. Is the result the best sentence?",
      set: { "// MODEL": "Cat and dog", "// BEAM WIDTH": 1, "// LENGTH NORMALIZATION": 0 }, do: [], after: 300, check: ["ITS PROBABILITY < 14%", "FOUND THE BEST SENTENCE = no"],
      see: "No. “The cat slept well” has 13.3%, and there is a better sentence.",
      why: "“Cat” looked better than “dog” at first. Greedy search can never go back on an early choice." },
    { ask: "Keep two candidates instead of one.",
      set: { "// MODEL": "Cat and dog", "// BEAM WIDTH": 2, "// LENGTH NORMALIZATION": 0 }, do: [], after: 300, check: ["ITS PROBABILITY > 14%", "FOUND THE BEST SENTENCE = yes"],
      see: "“The dog ran fast” wins with 14.7%.",
      why: "The dog stays in the race as runner-up and catches up later. That costs less than twice the work." },
    { ask: "Other model, beam width 4. Does a wider beam give the better answer?",
      set: { "// MODEL": "Short or long answer", "// BEAM WIDTH": 4, "// LENGTH NORMALIZATION": 0 }, do: [], after: 300, check: ["BEAM SEARCH SAYS = yes."],
      see: "It only says “yes.” Now set the length normalization to 0.8: “I agree with you fully.”",
      why: "Every word multiplies by a number below 1, so short sentences have an advantage. Dividing by the length makes the comparison fair." },
  ],
  math: [String.raw`\text{score}(y)=\frac{1}{|y|^{\alpha}}\sum_t\log p(y_t\mid y_{<t})`, "Add up the log-probabilities and divide by the length to the power α. Without that division, short sentences win."],
  trap: "Using a wide beam for open-ended text. The most probable text is dull and tends to repeat itself. For chat and stories, sample instead.",
  say: "Beam search keeps the k best partial sequences by total log-probability. I use it when there is one right output, such as translation or speech recognition, with k around 4 and length normalization. For open generation I sample. The cost grows with k, because every beam needs its own forward pass and its own KV cache.",
};

window.mountDemo(<BeamSearchDemo />);
