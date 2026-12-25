// demos/markov.jsx — n-gram Markov text generator (char or word level).
// Builds the model in-browser from a corpus; sample with order + temperature.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, ControlGroup, TextField,
} = window;

const DEFAULT_CORPUS = `The best way to learn machine learning is to build every algorithm from scratch. Read the math, implement it in NumPy, then graduate to a framework. A model is just a function with parameters you tune by following the gradient downhill. Attention lets a transformer look at every token in a sequence at once. Reinforcement learning is learning from delayed reward, one episode at a time. Diffusion models learn to turn noise back into structure. The more you build, the more the black boxes disappear. Curiosity compounds: every concept you truly understand makes the next one easier. A model that is too small cannot learn the pattern, and a model that is too large will learn the noise. The best way to find the right size is to try a few and look at the validation error. When the loss goes down on the training data but goes up on the validation data, the model has started to memorize. A good test is a question that the model has never seen before. The gradient tells you which way is downhill, and the learning rate tells you how far to step. A step that is too large will jump over the valley, and a step that is too small will take forever. Every token in a sequence can look at every other token, and the model learns which ones matter. The more data you have, the less you have to guess. The more you guess, the more you have to check.`;

function tokenize(text, mode) {
  if (mode === "word") return text.split(/\s+/).filter(Boolean);
  return Array.from(text);
}
function joiner(mode) { return mode === "word" ? " " : ""; }

function buildModel(tokens, order, mode) {
  const j = joiner(mode), m = new Map();
  // the source is treated as a loop, so no context is a dead end
  const ring = [...tokens, ...(mode === "word" ? [] : [" "])], n = ring.length, long = [...ring, ...ring.slice(0, order)];
  for (let i = 0; i < n; i++) {
    const ctx = long.slice(i, i + order).join(j);
    const nxt = long[i + order];
    if (!m.has(ctx)) m.set(ctx, new Map());
    const fm = m.get(ctx); fm.set(nxt, (fm.get(nxt) || 0) + 1);
  }
  return m;
}
function sample(fm, T, rnd) {
  const entries = [...fm.entries()];
  const w = entries.map(([, c]) => Math.pow(c, 1 / Math.max(0.05, T)));
  const sum = w.reduce((a, b) => a + b, 0);
  let r = rnd() * sum;
  for (let i = 0; i < entries.length; i++) { r -= w[i]; if (r <= 0) return entries[i][0]; }
  return entries[entries.length - 1][0];
}

// How much of the output was copied: every stretch of at least `min` tokens that also occurs in the source.
function copied(res, tokens, min, j) {
  const hay = j + tokens.join(j) + j, mark = new Uint8Array(res.length);
  for (let i = 0; i + min <= res.length; i++) if (hay.includes(j + res.slice(i, i + min).join(j) + j)) mark.fill(1, i, i + min);
  return mark;
}

function MarkovDemo() {
  const rand = _useRef(null); if (!rand.current) rand.current = window.repeatableRandom(4);
  const [corpus, setCorpus] = _useState(DEFAULT_CORPUS);
  const [mode, setMode] = _useState("char");
  const [order, setOrder] = _useState(3);
  const [temp, setTemp] = _useState(1);
  const [len, setLen] = _useState(300);
  const [round, setRound] = _useState(0);
  const [pick, setPick] = _useState(null);
  const j = joiner(mode), ord = mode === "word" ? Math.min(order, 3) : order;
  const { tokens, model } = _useMemo(() => { const tokens = tokenize(corpus, mode); return { tokens, model: buildModel(tokens, ord, mode) }; }, [corpus, mode, ord]);
  const res = _useMemo(() => {
    rand.current.restart();
    if (tokens.length <= ord + 1) return null;
    const keys = [...model.keys()], out = tokens.slice(0, ord);
    for (let i = 0; i < len; i++) {
      let fm = model.get(out.slice(out.length - ord).join(j));
      if (!fm) fm = model.get(keys[Math.floor(rand.current() * keys.length)]);
      out.push(sample(fm, temp, rand.current));
    }
    return out;
  }, [model, tokens, ord, temp, len, round]);
  const min = mode === "word" ? 6 : 25, mark = _useMemo(() => (res ? copied(res, tokens, min, j) : []), [res, tokens]);
  const share = res ? mark.reduce((a, b) => a + b, 0) / res.length : 0;
  const single = [...model.values()].filter((m) => m.size === 1).length / Math.max(1, model.size);
  const ways = (i) => { const m = model.get(res.slice(i - ord, i).join(j)); return m ? m.size : 0; };
  // start at the most open choice in the first lines
  let first = ord; if (res) for (let i = ord; i < Math.min(res.length, 140); i++) if (ways(i) > ways(first)) first = i;
  const at = res ? Math.min(res.length - 1, Math.max(ord, pick == null ? first : pick)) : 0;
  const ctx = res ? res.slice(at - ord, at) : [], fm = res && model.get(ctx.join(j)), opts = fm ? [...fm.entries()].sort((a, b) => b[1] - a[1]) : [];
  const pw = opts.map(([, c]) => Math.pow(c, 1 / Math.max(0.05, temp))), ps = pw.reduce((a, b) => a + b, 0), show = (t) => (t === " " ? "space" : t);

  const stage = (
    <div style={{ width: "100%", maxWidth: 860, display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="t-mono-s" style={{ color: "var(--muted)" }}>GENERATED TEXT. AMBER = COPIED WORD FOR WORD FROM THE SOURCE. CLICK A POSITION</div>
      <div className="t-body" style={{ minHeight: 190, padding: "16px 18px", border: "1px solid var(--border)", borderRadius: 8, background: "rgba(5,8,22,0.6)", color: "var(--white)", fontSize: 16, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>
        {res ? res.map((t, i) => (
          <span key={i} onClick={() => setPick(i)} style={{ cursor: "pointer", color: mark[i] ? "#fbbf24" : undefined, background: i === at ? "#34d39955" : i >= at - ord && i < at ? "#60a5fa44" : undefined }}>{t}{mode === "word" ? " " : ""}</span>
        )) : "Give it a bit more text to learn from."}
      </div>
      {res && (
        <div>
          <div className="t-mono-s" style={{ color: "var(--muted)", marginBottom: 8 }}>AFTER “{ctx.join(j)}” THE SOURCE CONTINUES WITH</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, minHeight: 74 }}>
            {opts.slice(0, 8).map(([t, c], i) => (
              <div key={t} style={{ width: mode === "word" ? 116 : 82, padding: "6px 8px", border: "1px solid " + (t === res[at] ? "#34d399" : "var(--border)"), borderRadius: 6 }}>
                <div className="t-mono" style={{ fontSize: 14, color: t === res[at] ? "#34d399" : "var(--white)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{show(t)}</div>
                <div style={{ height: 6, margin: "5px 0", borderRadius: 3, width: `${Math.max(4, 100 * pw[i] / ps)}%`, background: "#60a5fa" }} />
                <div className="t-mono-s" style={{ fontSize: 10, color: "var(--muted)" }}>{Math.round(100 * pw[i] / ps)}% · {c}×</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// LEVEL" value={mode} onChange={(v) => { setMode(v); setPick(null); }}
        options={[{ value: "char", label: "Character" }, { value: "word", label: "Word" }]} />
      <Slider label="// ORDER" min={1} max={mode === "word" ? 3 : 8} value={ord} onChange={setOrder} tone="violet"
        help="How many tokens it looks back before choosing the next one. Up to 8 characters or 3 words." />
      <Slider label="// TEMPERATURE" min={0.1} max={2} step={0.1} value={temp} onChange={setTemp}
        help="1 follows the counts. Lower prefers the most frequent continuation, higher evens them out." />
      <Slider label="// LENGTH" min={40} max={600} step={20} value={len} onChange={setLen} />
      <DemoButton onClick={() => { rand.current.next(); setRound((r) => r + 1); }} primary>GENERATE AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="COPIED FROM THE SOURCE" value={Math.round(share * 100) + "%"} accent="#fbbf24" />
        <StatReadout label="ONLY ONE WAY TO GO ON" value={Math.round(single * 100) + "%"} accent="#f87171" />
        <StatReadout label="DIFFERENT CONTEXTS" value={model.size} />
        <StatReadout label="SOURCE LENGTH" value={tokens.length} accent="var(--violet-lt)" />
      </div>
      <TextField label="// SOURCE TEXT TO LEARN FROM" value={corpus} onChange={setCorpus} rows={5} tone="violet" />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A Markov chain is the simplest language model: it assumes the next token
        depends only on the last <i>n</i> tokens. We slide a window over the corpus,
        tally which token follows each <b>n-gram</b>, then generate by sampling from
        those tallies. No neural network, just counting. This is the conceptual
        ancestor of every modern LLM, which keeps the "predict the next token" idea
        and replaces the lookup table with a transformer.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Turn <b>order</b> up and the output gets more coherent.
        </DemoLI>
        <DemoLI>
          But at high order on a small corpus it just regurgitates the source
          verbatim. It has memorized.
        </DemoLI>
        <DemoLI>
          Drop it to 1 and you get word salad with roughly the right letter
          statistics and none of the meaning.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This counting-based n-gram model is the literal ancestor of today's LLMs. The
        objective, predicting the next token from the previous ones, is identical,
        and n-grams powered production speech recognition, autocomplete and machine
        translation for decades. What changed is the function approximator: a
        transformer replaces the lookup table, so context can be thousands of tokens
        instead of n, and <i>similar</i> contexts share statistics instead of being
        memorized separately.
      </DemoP>
      <DemoP>The two knobs transfer directly:</DemoP>
      <DemoUL>
        <DemoLI>
          <b>Temperature</b> is the exact sampling control you set on any generative
          model.
        </DemoLI>
        <DemoLI>
          The <b>order</b>-against-overfitting tradeoff, where too much context on
          too little data just regurgitates training text, is a tiny and transparent
          version of LLM memorization.
        </DemoLI>
        <DemoLI>
          Markov chains also underpin MCMC, PageRank and the MDPs of reinforcement
          learning, so "the next state depends only on the current one" is worth
          internalizing on its own.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Markov Text Generator"
      subtitle="The simplest language model only counts. With a short memory it babbles, with a long one it copies."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rnn-nlp/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The machine counts which character or word follows each short context in the source, then writes by drawing from those counts. Amber text is copied. Click any position to see what could have come next.",
  tries: [
    { ask: "Look back only one character.",
      set: { "// LEVEL": "Character", "// ORDER": 1, "// TEMPERATURE": 1 }, do: [], after: 300, check: ["COPIED FROM THE SOURCE < 5%"],
      see: "Nonsense, although the letters have about the right frequency.",
      why: "One character says little about what comes next. The model is too simple, which is the same as underfitting." },
    { ask: "Now look back eight characters.",
      set: { "// LEVEL": "Character", "// ORDER": 8, "// TEMPERATURE": 1 }, do: [], after: 300, check: ["COPIED FROM THE SOURCE > 70%", "ONLY ONE WAY TO GO ON > 90%"],
      see: "Perfect English, and nearly all of it is copied.",
      why: "Almost every context of eight characters occurs once. There is only one way to go on, so the model recites its source. That is overfitting." },
    { ask: "Use whole words with order 1.",
      set: { "// LEVEL": "Word", "// ORDER": 1, "// TEMPERATURE": 1 }, do: [], after: 300, check: ["COPIED FROM THE SOURCE < 75%"],
      see: "Each pair of words fits, but the sentences lead nowhere.",
      why: "It never looks further back than one word. Longer contexts need far more text, because the number of possible contexts explodes." },
  ],
  math: [String.raw`P(w_t\mid w_{t-n},\dots,w_{t-1})=\frac{\text{count}(w_{t-n}\dots w_t)}{\text{count}(w_{t-n}\dots w_{t-1})}`, "Count how often the context was followed by this token, divided by how often the context occurred."],
  trap: "Giving a continuation that was never seen a probability of zero. One such word makes a whole sentence impossible. Real n-gram models smooth or fall back to shorter contexts.",
  say: "An n-gram model predicts from the last n tokens by counting. The table grows exponentially with n and most entries stay empty. Neural models solve that by giving similar contexts similar vectors, so they can handle contexts they have never seen. It is still a good baseline and is used for speech and for fast draft tokens.",
};

window.mountDemo(<MarkovDemo />);
