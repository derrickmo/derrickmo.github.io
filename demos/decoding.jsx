// demos/decoding.jsx — how temperature / top-k / top-p reshape a next-token
// distribution and what gets sampled. Real softmax + truncation + renormalize.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, SegmentedControl, Legend,
} = window;

// Made-up scores for three situations: many good answers, one right answer, and something in between.
const PROMPTS = {
  open: { text: "My favorite animal is the", vocab: [["dog", 2.5], ["cat", 2.4], ["horse", 1.9], ["dolphin", 1.8], ["elephant", 1.7], ["owl", 1.5], ["tiger", 1.5], ["penguin", 1.3], ["fox", 1.1], ["lawyer", -1.6], ["spoon", -2.2], ["of", -3]] },
  middle: { text: "The cat sat on the", vocab: [["mat", 3.2], ["floor", 2.4], ["sofa", 2.1], ["rug", 1.9], ["couch", 1.6], ["bed", 1.3], ["table", 1], ["chair", 0.7], ["grass", 0.2], ["roof", -0.3], ["car", -1], ["moon", -2]] },
  sure: { text: "The capital of France is", vocab: [["Paris", 7.2], ["the", 1.8], ["a", 1.2], ["located", 1.1], ["Lyon", 0.9], ["called", 0.4], ["London", 0.2], ["Nice", 0], ["France", -0.4], ["Berlin", -0.6], ["cheese", -1.4], ["blue", -2.5]] },
};

function distribution(vocab, temp, topk, topp, minp) {
  const logits = vocab.map(([, l]) => l / Math.max(0.05, temp)), mx = Math.max(...logits), ex = logits.map((l) => Math.exp(l - mx)), sum = ex.reduce((a, b) => a + b, 0);
  const rows = vocab.map(([t], i) => ({ t, p: ex[i] / sum })), order = [...rows].sort((a, b) => b.p - a.p), top = order[0].p;
  let left = topk > 0 ? order.slice(0, topk) : order;
  if (topp < 0.999) { let cum = 0; left = left.filter((o) => { const take = cum < topp; cum += o.p; return take; }); }
  if (minp > 0) left = left.filter((o) => o.p >= minp * top);
  const keep = new Set(left), kp = left.reduce((a, b) => a + b.p, 0);
  rows.forEach((r) => { r.kept = keep.has(r); r.sample = r.kept ? r.p / kp : 0; }); return { rows, mass: kp };
}

function DecodingDemo() {
  const rand = _useRef(null); if (!rand.current) rand.current = window.repeatableRandom(11);
  const [prompt, setPrompt] = _useState("middle");
  const [temp, setTemp] = _useState(1);
  const [topk, setTopk] = _useState(0);
  const [topp, setTopp] = _useState(1);
  const [minp, setMinp] = _useState(0);
  const [tally, setTally] = _useState({ n: 0, by: {}, last: null });
  const { rows, mass } = distribution(PROMPTS[prompt].vocab, temp, topk, topp, minp);
  _useEffect(() => { setTally({ n: 0, by: {}, last: null }); }, [prompt, temp, topk, topp, minp]);

  const max = Math.max(...rows.map((r) => Math.max(r.p, r.sample))), kept = rows.filter((r) => r.kept).length;
  const choices = Math.exp(-rows.reduce((a, r) => a + (r.sample ? r.sample * Math.log(r.sample) : 0), 0));
  const draw = (n) => setTally((s) => { const by = { ...s.by }; let last = s.last; for (let i = 0; i < n; i++) { let r = rand.current(), pick = rows.find((x) => x.kept); for (const row of rows) { if (!row.kept) continue; r -= row.sample; if (r <= 0) { pick = row; break; } } by[pick.t] = (by[pick.t] || 0) + 1; last = pick.t; } return { n: s.n + n, by, last }; });

  const stage = (
    <div style={{ width: "100%", maxWidth: 860 }}>
      <div className="t-body" style={{ color: "var(--white)", fontSize: 19, marginBottom: 14 }}>{PROMPTS[prompt].text} <b style={{ color: "#fbbf24" }}>{tally.last || "___"}</b></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {rows.map((r) => {
          const seen = tally.n ? (tally.by[r.t] || 0) / tally.n : 0, hot = tally.last === r.t;
          return (
            <div key={r.t} style={{ display: "flex", alignItems: "center", gap: 10, opacity: r.kept ? 1 : 0.4 }}>
              <span className="t-mono" style={{ width: 74, textAlign: "right", color: hot ? "#fbbf24" : "var(--white)", fontSize: 14, textDecoration: r.kept ? "none" : "line-through" }}>{r.t}</span>
              <div style={{ flex: 1, height: 22, background: "rgba(96,165,250,0.08)", borderRadius: 3, position: "relative" }}>
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(r.sample / max) * 100}%`, background: "linear-gradient(90deg,#3b82f6,#a855f7)", borderRadius: 3 }} />
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(r.p / max) * 100}%`, border: "1px solid rgba(226,232,240,0.55)", boxSizing: "border-box", borderRadius: 3 }} />
                {tally.n > 0 && <div style={{ position: "absolute", left: `calc(${Math.min(100, (seen / max) * 100)}% - 1px)`, top: -3, bottom: -3, width: 3, background: "#fbbf24" }} />}
              </div>
              <span className="t-mono" style={{ width: 54, color: "var(--muted)", fontSize: 12 }}>{(r.sample * 100).toFixed(1)}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SITUATION" value={prompt} onChange={setPrompt}
        options={[{ value: "open", label: "Many answers" }, { value: "middle", label: "Some answers" }, { value: "sure", label: "One answer" }]} />
      <Slider label="// TEMPERATURE" min={0.1} max={3} step={0.1} value={temp} onChange={setTemp} tone="violet"
        help="Divides all scores before they become probabilities. Below 1 favors the leader, above 1 evens things out." />
      <Slider label="// TOP-K" min={0} max={12} value={topk} onChange={setTopk}
        help="Keep only the k most likely tokens. 0 switches it off." />
      <Slider label="// TOP-P" min={0.1} max={1} step={0.05} value={topp} onChange={setTopp} tone="violet"
        help="Keep the smallest group of tokens that together reach this probability. 1 switches it off." />
      <Slider label="// MIN-P" min={0} max={0.5} step={0.05} value={minp} onChange={setMinp}
        help="Keep tokens that are at least this fraction as likely as the most likely one. 0 switches it off." />
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => draw(1)} primary>SAMPLE ONE</DemoButton>
        <DemoButton onClick={() => draw(200)}>SAMPLE 200</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TOKENS KEPT" value={kept + " of 12"} />
        <StatReadout label="PROBABILITY KEPT" value={(mass * 100).toFixed(1) + "%"} accent="#34d399" />
        <StatReadout label="EFFECTIVE CHOICES" value={choices.toFixed(1)} accent="var(--violet-lt)" />
        <StatReadout label="TOP TOKEN" value={(Math.max(...rows.map((r) => r.sample)) * 100).toFixed(0) + "%"} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#a855f7", label: "chance to be sampled" }, { color: "#e2e8f0", label: "outline: before cutting" }, { color: "#fbbf24", label: "share of your samples" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A language model outputs a probability over the whole vocabulary. How you{" "}
        <i>sample</i> from it decides the character of the output.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Temperature</b> rescales the logits before softmax. Below 1 it sharpens
          toward the top token, safe and repetitive. Above 1 it flattens the
          distribution, diverse and riskier. Drag it and watch the bars concentrate
          or spread.
        </DemoLI>
        <DemoLI>
          <b>Top-k</b> keeps only the k most likely tokens.
        </DemoLI>
        <DemoLI>
          <b>Top-p</b>, nucleus sampling, keeps the smallest set whose probabilities
          sum to p.
        </DemoLI>
        <DemoLI>
          <b>Min-p</b> keeps every token that is at least a given fraction as likely as
          the best one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        All three cuts then renormalize and sample only from what is left,
        since the greyed tokens can never be chosen. That is how you cut off the long
        tail of nonsense while still allowing variety. Sample 200
        times and compare the yellow marks with the bars.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Decoding is the last mile of every generative language model. The network
        only ever produces a probability distribution over the next token, and
        temperature, top-k and top-p are the dials that turn that distribution into
        actual text. They are exposed directly on every major LLM API, so tuning them
        is a daily part of building anything on top of one: low temperature and tight
        top-p for structured output and factual answers, higher temperature for
        brainstorming and creative work.
      </DemoP>
      <DemoP>
        The same idea generalizes far beyond text. Any model that samples from a
        learned distribution faces the identical explore-against-exploit tradeoff
        between "most likely" and "diverse":
      </DemoP>
      <DemoUL>
        <DemoLI>Image and audio generators.</DemoLI>
        <DemoLI>Code models, where an unreliable tail is a syntax error.</DemoLI>
        <DemoLI>RL policies that sample actions.</DemoLI>
      </DemoUL>
      <DemoP>
        Understanding how truncation cuts the unreliable tail while temperature
        reshapes confidence is what lets you control the quality, safety and variety
        of a generative system instead of hoping for the best.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Decoding Strategies"
      subtitle="The model gives probabilities, and your settings choose the word. See what each one cuts away."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-nlp/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The outline is the model's probability for the next word, the filled bar is the chance that it is sampled after your settings. Crossed-out words cannot be chosen anymore.",
  tries: [
    { ask: "One right answer, but temperature 3. Sample 200 times.",
      set: { "// SITUATION": "One answer", "// TEMPERATURE": 3, "// TOP-K": 0, "// TOP-P": 1, "// MIN-P": 0 }, do: ["SAMPLE 200"], after: 300, check: ["TOP TOKEN < 60%"],
      see: "Paris drops to about half. Cheese and blue now have a real chance.",
      why: "A high temperature flattens the scores, and the model's knowledge goes with them. For facts, code and extraction use a low temperature." },
    { ask: "Keep a fixed number of words: top-k 5, with many good answers.",
      set: { "// SITUATION": "Many answers", "// TEMPERATURE": 1, "// TOP-K": 5, "// TOP-P": 1, "// MIN-P": 0 }, do: [], after: 300, check: ["PROBABILITY KEPT < 75%"],
      see: "More than a quarter of the probability is thrown away, including good answers. Switch to one answer: now k = 5 keeps four wrong ones.",
      why: "The right number of candidates depends on the situation. A fixed k is too small in one place and too large in another." },
    { ask: "Use top-p 0.9 instead and compare the situations.",
      set: { "// SITUATION": "One answer", "// TEMPERATURE": 1, "// TOP-K": 0, "// TOP-P": 0.9, "// MIN-P": 0 }, do: [], after: 300, check: ["TOKENS KEPT has 1 of 12"],
      see: "With one right answer a single word is kept, with many answers eight.",
      why: "It keeps as many words as are needed to reach 90%. The model's own certainty decides how many that are." },
  ],
  math: [String.raw`p_i=\frac{e^{z_i/T}}{\sum_j e^{z_j/T}}`, "Divide the scores by the temperature T, then apply softmax. T close to 0 always takes the leader, and a large T makes all words equally likely."],
  trap: "Expecting identical output at temperature 0. Floating point sums in different batches can change a close decision, so answers may still differ.",
  say: "Temperature reshapes the distribution, top-k and top-p cut off its tail. Top-p adapts to how certain the model is. Min-p compares with the best token and holds up better at high temperature. I start with temperature 0 to 0.3 for extraction and code and 0.7 to 1 for writing, and tune only one of temperature and top-p.",
};

window.mountDemo(<DecodingDemo />);
