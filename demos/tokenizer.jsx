// demos/tokenizer.jsx — Byte-Pair Encoding lab.
//
// Trains a real BPE on a small built-in corpus in the browser (no deps), then encodes your text.
// Honest: it's a small BPE on English, not GPT's tokenizer.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, ControlGroup, TextField,
} = window;

const CORPUS = `
the model learns to predict the next token from the previous tokens.
tokenization splits text into subword units so common words become single
tokens and rare words break into smaller pieces. token tokens tokenize
tokenizer tokenization. learn learns learning learned learner. predict
prediction predicting predicted. transform transformer transformers
transformation transforming. attend attention attentions attending. a
transformer reads these tokens and attends to the most relevant ones. the
network trains on data and the training updates the weights. encoding decoding
encoder decoder. embedding embeddings embed. generate generation generating
generated. understand understanding understands. represent representation
representations. the quick brown fox jumps over the lazy dog again and again.
a model reads text as a list of numbers. each number stands for a piece of text and the list of all pieces is the
vocabulary. common words such as the, and, for, with, that, this, from, have, will and when get a piece of their own.
longer words are built from parts such as ing, tion, able, less, ness, ment, er, est, un, re, pre and dis. when the model
writes, it chooses one piece after another. the more pieces a sentence needs, the longer it takes and the more it costs.
people use language models for writing, reading, searching, coding, planning and answering questions. a good answer
depends on a good question and on the information that the model can find. the system searches the documents, reads the
most useful parts and writes a short summary with the sources. testing matters as much as building. start with a small
test, measure the result, change one thing and measure again. if the result is better, keep the change. if it is not,
undo the change and try something else. a learning rate that is too large makes the loss jump, and one that is too small
makes the training slow. the best teams write down what they tried and what they learned. they share the results with
other people, so that nobody has to repeat the same mistake. reading about a method is a good start, but building it
yourself is the best way to understand it. the first version will be simple and slow. the second version will be better.
after some time you will know which parts matter and which parts do not. then you can explain the method to other people,
and explaining it to them will show you what you have not understood yet. that is how learning works for people, and in
some ways it is also how learning works for machines. they start with a guess, they compare it with the right answer,
they change a little and they try again, thousands and thousands of times, until the answers are good enough to be useful.
`;

function wordFreq() {
  const m = new Map();
  CORPUS.toLowerCase().split(/[^a-z]+/).filter(Boolean).forEach(w => m.set(w, (m.get(w) || 0) + 1));
  return m;
}
function trainBPE(maxMerges) {
  const wf = wordFreq();
  let words = [...wf.entries()].map(([w, f]) => ({ sym: w.split(""), f }));
  const merges = [];
  for (let it = 0; it < maxMerges; it++) {
    const pairs = new Map();
    for (const { sym, f } of words)
      for (let i = 0; i < sym.length - 1; i++) {
        const k = sym[i] + " " + sym[i + 1];
        pairs.set(k, (pairs.get(k) || 0) + f);
      }
    if (!pairs.size) break;
    let best = null, bc = -1;
    for (const [k, c] of pairs) if (c > bc) { bc = c; best = k; }
    if (bc < 2) break;
    const [a, b] = best.split(" ");
    merges.push([a, b, bc]);
    for (const wobj of words) {
      const s = wobj.sym, out = []; let i = 0;
      while (i < s.length) {
        if (i < s.length - 1 && s[i] === a && s[i + 1] === b) { out.push(a + b); i += 2; }
        else { out.push(s[i]); i++; }
      }
      wobj.sym = out;
    }
  }
  return merges;
}

const ALL_MERGES = trainBPE(400);
const MAXM = ALL_MERGES.length;

function encodeWord(word, rank) {
  let syms = word.split("");
  while (true) {
    let bestRank = Infinity, bi = -1;
    for (let i = 0; i < syms.length - 1; i++) {
      const r = rank.get(syms[i] + " " + syms[i + 1]);
      if (r !== undefined && r < bestRank) { bestRank = r; bi = i; }
    }
    if (bi < 0) break;
    const a = syms[bi], b = syms[bi + 1], out = []; let i = 0;
    while (i < syms.length) {
      if (i < syms.length - 1 && syms[i] === a && syms[i + 1] === b) { out.push(a + b); i += 2; }
      else { out.push(syms[i]); i++; }
    }
    syms = out;
  }
  return syms;
}

const CHIP = ["#60a5fa", "#c084fc"];
const SAMPLES = {
  common: "The transformer learns to predict the next token from the previous tokens.",
  rare: "How many r are in strawberry? Ask an otorhinolaryngologist.",
  german: "Die Verarbeitung natürlicher Sprache lernt aus vielen Texten.",
  numbers: "In 2024 the bill was 1284.50 and in 2025 it was 12845.00.",
};
const KNOWN = new Set(wordFreq().keys());

function TokenizerDemo() {
  const [text, setText] = _useState(SAMPLES.common);
  const [sample, setSample] = _useState("common");
  const [mode, setMode] = _useState("bpe");
  const [n, setN] = _useState(MAXM);
  const rank = _useMemo(() => new Map(ALL_MERGES.slice(0, n).map(([a, b], i) => [a + " " + b, i])), [n]);

  // words, punctuation and digits are split first, exactly like the first stage of a real tokenizer
  const groups = (text.toLowerCase().match(/\s+|\p{L}+|\d+|[^\s\p{L}\d]/gu) || []).map((w) => {
    if (/^\s+$/.test(w)) return { space: true };
    if (mode === "char") return { tokens: Array.from(w) };
    if (mode === "word") return { tokens: [w], unknown: /\p{L}/u.test(w) ? !KNOWN.has(w) : /\d/.test(w) };
    return { tokens: encodeWord(w, rank) };
  });
  const total = groups.reduce((a, g) => a + (g.tokens ? g.tokens.length : 0), 0), unknown = groups.filter((g) => g.unknown).length;
  const chars = Array.from(text.replace(/\s/g, "")).length;
  const next = mode === "bpe" && n < MAXM ? ALL_MERGES[n] : null;

  let ti = 0;
  const stage = (
    <div style={{ width: "100%", maxWidth: 860, display: "flex", flexDirection: "column", gap: 26 }}>
      <div>
        <div className="t-mono-s" style={{ color: "var(--muted)", marginBottom: 10 }}>WHAT THE MODEL RECEIVES: ONE BOX PER TOKEN</div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 4px" }}>
          {groups.map((g, gi) => g.space ? <span key={gi} style={{ width: 9 }} /> : (
            <span key={gi} style={{ display: "inline-flex", gap: 2 }}>
              {g.tokens.map((t, k) => { const color = g.unknown ? "#f87171" : CHIP[(ti++) % 2]; return (
                <span key={k} className="t-mono" style={{ padding: "6px 8px", borderRadius: 4, fontSize: 17, background: color + "22", border: `1px solid ${color}88`, color: g.unknown ? "#fca5a5" : "#e0e7ff" }}>{g.unknown ? "[unk]" : t}</span>
              ); })}
            </span>
          ))}
        </div>
      </div>
      {mode === "bpe" && (
        <div>
          <div className="t-mono-s" style={{ color: "var(--muted)", marginBottom: 10 }}>
            {next ? "THE LAST MERGES, AND THE NEXT ONE IN AMBER" : "THE LAST MERGES THAT WERE LEARNED"}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {[...ALL_MERGES.slice(0, n).slice(-14).map((m) => [m, 0]), ...(next ? [[next, 1]] : [])].map(([[a, b, c], isNext], i) => (
              <span key={i} className="t-mono" style={{ padding: "4px 9px", borderRadius: 999, fontSize: 12, border: "1px solid " + (isNext ? "#fbbf24" : "var(--border)"), color: isNext ? "#fbbf24" : "var(--violet-lt)", background: "rgba(13,24,52,0.5)" }}>{a} + {b} → {a + b} <span style={{ opacity: 0.6 }}>×{c}</span></span>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// EXAMPLE" value={sample} onChange={(v) => { setSample(v); setText(SAMPLES[v]); }}
        options={[{ value: "common", label: "Common words" }, { value: "rare", label: "Rare words" }, { value: "german", label: "German" }, { value: "numbers", label: "Numbers" }]} />
      <TextField label="// INPUT TEXT" value={text} onChange={setText} rows={3} tone="violet"
        placeholder="type something to tokenize…" />
      <SegmentedControl label="// SCHEME" value={mode} onChange={setMode}
        options={[{ value: "bpe", label: "BPE" }, { value: "word", label: "Word" }, { value: "char", label: "Character" }]}
        help="BPE uses learned pieces. Word has one token per known word and nothing for the rest. Character has one token per letter." />
      <Slider label="// MERGES LEARNED" min={0} max={MAXM} value={n} onChange={setN} tone="violet"
        help="How many times the most frequent neighboring pair was joined. 0 leaves single letters. Used by BPE only." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TOKENS" value={total} accent="var(--violet-lt)" />
        <StatReadout label="LETTERS PER TOKEN" value={total ? (chars / total).toFixed(1) : "0"} accent="#34d399" />
        <StatReadout label="VOCABULARY SIZE" value={mode === "bpe" ? 26 + n : mode === "word" ? KNOWN.size : 26} />
        <StatReadout label="UNKNOWN WORDS" value={unknown} accent={unknown ? "#f87171" : "var(--blue-lt)"} />
      </div>
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Models do not read characters or whole words. They read{" "}
        <b>subword tokens</b>, and Byte-Pair Encoding finds them automatically:
        start from individual characters, then repeatedly merge the most frequent
        adjacent pair into a new symbol. Do that a few hundred times and common
        strings like "tion" or "token" become single tokens, while rare words still
        break into reusable pieces. That is the slider here.
      </DemoP>
      <DemoP>
        This BPE is trained live, in your browser, on a small English corpus, so it
        will not exactly match the GPT tokenizer, but the algorithm is the real
        thing. Compare the three schemes:
      </DemoP>
      <DemoUL>
        <DemoLI><b>Word</b> level cannot handle anything it has not seen.</DemoLI>
        <DemoLI><b>Char</b> level makes sequences painfully long.</DemoLI>
        <DemoLI>
          <b>BPE</b> lands in between, which is why every modern LLM uses it. The
          tokens-per-word ratio is exactly what drives your API token bill.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Tokenization is the unglamorous first step of every LLM, and it quietly
        shapes everything downstream: vocabulary size, sequence length and your
        per-token bill all flow from it. BPE, and its cousins WordPiece and
        SentencePiece Unigram, is the universal choice because it sits between word
        and character level. Frequent words stay whole, while rare or unseen strings
        degrade gracefully into pieces instead of becoming an unknown token.
      </DemoP>
      <DemoP>
        Token boundaries explain a lot of model behavior people find surprising:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Why LLMs struggle to spell, reverse words or count letters. They see
          subwords, not characters.
        </DemoLI>
        <DemoLI>Why numbers and code tokenize awkwardly.</DemoLI>
        <DemoLI>Why rare languages cost more tokens for the same meaning.</DemoLI>
      </DemoUL>
      <DemoP>
        Modern systems often use <i>byte-level</i> BPE so any input is encodable,
        and the tokens-per-word ratio you see here is exactly the lever behind
        context-window limits and inference cost.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Tokenizer Lab"
      subtitle="A language model never sees your letters. Watch how text is cut into tokens, and where that goes wrong."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/huggingface_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each box is one token, the smallest unit a language model sees. BPE learned its pieces from a short English text by joining the most frequent pair again and again. Below are the last pairs it joined.",
  tries: [
    { ask: "Set the merges to 0, then move the slider up slowly.",
      set: { "// EXAMPLE": "Common words", "// SCHEME": "BPE", "// MERGES LEARNED": 0 }, do: [], after: 300, check: ["LETTERS PER TOKEN = 1.0"],
      see: "63 single letters. They grow into pieces and then words, until 17 tokens are left.",
      why: "Frequent pairs are joined first. Whole words like “the” come early, and rare ones stay in pieces." },
    { ask: "Look at rare words. Could the model count the letter r in strawberry?",
      set: { "// EXAMPLE": "Rare words", "// SCHEME": "BPE", "// MERGES LEARNED": 242 }, do: [], after: 300, check: ["LETTERS PER TOKEN < 2.5"],
      see: "The word falls into odd pieces, and the long doctor's title into many.",
      why: "The model receives a number per piece, not its letters. In large tokenizers strawberry is often just a few tokens, so its spelling is hidden." },
    { ask: "Now German, with the same tokenizer.",
      set: { "// EXAMPLE": "German", "// SCHEME": "BPE", "// MERGES LEARNED": 242 }, do: [], after: 300, check: ["LETTERS PER TOKEN < 2.5"],
      see: "More than twice as many tokens as the English sentence for similar content.",
      why: "The merges were learned from English. You pay per token, so languages that were rare in training cost more and fill the context sooner." },
  ],
  math: [String.raw`(a,b)^*=\arg\max_{(a,b)}\ \text{count}(ab)`, "In every round, join the most frequent neighboring pair everywhere and add it to the vocabulary. New text replays the merges in the same order."],
  trap: "Counting words to estimate costs. For English one token is about three quarters of a word, for code and other languages far less. Use the model's own tokenizer to count.",
  say: "BPE starts from bytes and repeatedly merges the most frequent pair until the vocabulary is full. It never meets an unknown word, and frequent words stay short. The tokenizer explains many odd failures: spelling, arithmetic, trailing spaces. A bigger vocabulary shortens sequences but enlarges the embedding table.",
};

window.mountDemo(<TokenizerDemo />);
