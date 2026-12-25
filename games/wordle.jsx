// games/wordle.jsx — guess the word; an AI solver races you using information
// theory: it always plays the guess that maximizes expected information (entropy),
// shrinking the candidate set as fast as possible.

const { useRef: _useRef, useState: _useState, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, DemoButton, StatReadout, ControlGroup, Toggle, Legend,
} = window;

const WORDS = ("about above abuse adobe agent alarm album alert alike alive allow alone angel anger angle apple apply arena argue arise array aside asset audio audit avoid award aware basic beach begin being bench birth black blade blame blank blast blend blind block board brain brand brave bread break brick brief bring broad brown brush build chain chair chaos charm chart chase cheap check chess chest chief child claim class clean clear click cliff climb clock close cloud coach coast count court cover crack craft crash cream crime cross crowd crown dance death depth doubt dozen draft drama dream dress drink drive eager early earth empty enjoy enter equal error event every exact exist extra faith false fault fiber field fight final flame flash fleet float floor focus force forth forty found frame fresh front fruit ghost giant given glass globe glory grace grade grand grant grass great green greet group guard guess guest guide heart heavy honor horse hotel house human ideal image index inner input issue joint judge knife knock known label large laser later laugh layer learn least leave legal lemon level light limit logic loose lover lower lucky lunch magic major maker march match metal meter might minor money month motor mount mouse mouth movie music never newly night noise north novel nurse ocean offer often order other ought paint panel paper party peace phase phone photo piece pilot pitch place plain plane plant plate point pound power press price pride prime print prior prize proof proud prove queen quick quiet quite radio raise range rapid reach react ready realm rebel refer relax reply rider ridge right rival river robot rough round route royal rural scale scene scope score sense serve seven shall shape share sharp sheet shelf shell shift shine shirt shock shoot shore short shown sight since skill sleep slide small smart smile smoke solid solve sorry sound south space spare speak speed spell spend spent spice spine split spoke sport stage stair stand start state steam steel steep stick still stock stone stood store storm story strip study stuff style sugar suite super sweet table taste teach thank theme there thick thing think third those three throw tight tired title today touch tough tower track trade trail train treat trend trial tribe trick troop truck truly trust truth twice under union unite until upper upset urban usage usual valid value video virus visit vital vocal voice waste watch water wheel where which while white whole whose woman world worry worth would write wrong yield young youth").split(" ").filter((w, i, a) => a.indexOf(w) === i);
const WSET = new Set(WORDS);
const MAX = 6;

function score(guess, ans) {
  const res = ["b", "b", "b", "b", "b"], cnt = {};
  for (const ch of ans) cnt[ch] = (cnt[ch] || 0) + 1;
  for (let i = 0; i < 5; i++) if (guess[i] === ans[i]) { res[i] = "g"; cnt[guess[i]]--; }
  for (let i = 0; i < 5; i++) if (res[i] !== "g" && cnt[guess[i]] > 0) { res[i] = "y"; cnt[guess[i]]--; }
  return res.join("");
}
function filterCands(cands, guess, pattern) { return cands.filter(w => score(guess, w) === pattern); }
function entropy(guess, cands) {
  const groups = {}; for (const w of cands) { const p = score(guess, w); groups[p] = (groups[p] || 0) + 1; }
  let h = 0; const n = cands.length; for (const k in groups) { const p = groups[k] / n; h -= p * Math.log2(p); } return h;
}
function bestGuess(cands) {
  if (cands.length <= 2) return cands[0];
  let best = cands[0], bh = -1;
  for (const g of WORDS) { const h = entropy(g, cands); if (h > bh) { bh = h; best = g; } }
  return best;
}
// The five guesses that are expected to tell the most, with their bits of information.
const topGuesses = (cands) => WORDS.map((w) => ({ w, h: entropy(w, cands), can: cands.includes(w) })).sort((a, b) => b.h - a.h || b.can - a.can).slice(0, 5);
function aiSolveCount(answer) {
  let cands = WORDS.slice(), guesses = 0, guess = "raise";
  for (let i = 0; i < 8; i++) { guesses++; if (guess === answer) return guesses; const pat = score(guess, answer); cands = filterCands(cands, guess, pat); guess = bestGuess(cands); }
  return guesses;
}

function WordleDemo() {
  const ansRef = _useRef("");
  const candRef = _useRef(WORDS.slice());
  const [rows, setRows] = _useState([]);       // {word, pattern}
  const [input, setInput] = _useState("");
  const [done, setDone] = _useState(false);
  const [aiTarget, setAiTarget] = _useState(0);
  const [msg, setMsg] = _useState("");
  const [show, setShow] = _useState(false);

  function start() {
    const a = WORDS[(Math.random() * WORDS.length) | 0];
    ansRef.current = a; candRef.current = WORDS.slice();
    setRows([]); setInput(""); setDone(false); setMsg(""); setAiTarget(aiSolveCount(a));
  }
  if (!ansRef.current) start();

  function submit(word) {
    if (done) return;
    const g = (word || input).toLowerCase();
    if (g.length !== 5) { setMsg("5 letters."); return; }
    if (!WSET.has(g)) { setMsg("Not in word list."); return; }
    const pat = score(g, ansRef.current);
    const before = candRef.current.length; candRef.current = filterCands(candRef.current, g, pat);
    const nrows = [...rows, { word: g, pattern: pat, left: candRef.current.length, bits: Math.log2(before / candRef.current.length) }];
    setRows(nrows); setInput(""); setMsg("");
    if (g === ansRef.current) { setDone(true); setMsg(`Solved in ${nrows.length}! (AI: ${aiTarget})`); }
    else if (nrows.length >= MAX) { setDone(true); setMsg(`Out of guesses. It was ${ansRef.current.toUpperCase()}.`); }
  }

  const COL = { g: "#34d399", y: "#fbbf24", b: "rgba(13,24,52,0.7)" };
  // Rating all words takes a moment, so it is done once per guess and not for every typed letter.
  const aiNext = _useMemo(() => (done ? null : bestGuess(candRef.current)), [rows, done]), tops = _useMemo(() => (show && !done ? topGuesses(candRef.current) : []), [rows, done, show]);
  const letters = {}; for (const q of rows) q.word.split("").forEach((ch, i) => { const v = q.pattern[i]; if (v === "g" || (v === "y" && letters[ch] !== "g") || !letters[ch]) letters[ch] = v; });

  const stage = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {Array.from({ length: MAX }).map((_, r) => {
          const row = rows[r];
          return (
            <div key={r} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              {Array.from({ length: 5 }).map((__, c) => (
                <div key={c} style={{
                  width: "min(46px, 10.5vw)", height: "min(46px, 10.5vw)", display: "flex", alignItems: "center", justifyContent: "center",
                  borderRadius: 5, border: "1px solid var(--border)",
                  background: row ? COL[row.pattern[c]] : "rgba(5,8,22,0.5)",
                  color: row && row.pattern[c] === "b" ? "#94a3b8" : "#06210f",
                  fontFamily: "var(--f-display)", fontWeight: 700, fontSize: 22, textTransform: "uppercase",
                }}>{row ? row.word[c] : ""}</div>
              ))}
              <span className="t-mono-s" style={{ width: "min(92px, 17vw)", marginLeft: 6, fontSize: 11, color: "var(--muted)" }}>{row ? <>{row.bits.toFixed(1)} bits,<br />{row.left} left</> : ""}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4, maxWidth: 330 }}>
        {"abcdefghijklmnopqrstuvwxyz".split("").map((ch) => <span key={ch} className="t-mono-s" style={{ width: 21, height: 22, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, textTransform: "uppercase", background: letters[ch] === "g" ? "#34d399" : letters[ch] === "y" ? "#fbbf24" : letters[ch] ? "rgba(13,24,52,0.4)" : "rgba(96,165,250,0.20)", color: letters[ch] === "b" ? "#475569" : letters[ch] ? "#06210f" : "#e2e8f0" }}>{ch}</span>)}
      </div>
      {!done ? (
        <form onSubmit={e => { e.preventDefault(); submit(); }} style={{ display: "flex", gap: 8 }}>
          <input value={input} onChange={e => setInput(e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 5))} maxLength={5} placeholder="type a word"
            className="t-mono" style={{ width: 160, padding: "10px 12px", background: "rgba(5,8,22,0.6)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--white)", textTransform: "uppercase", letterSpacing: "0.2em", outline: "none" }} />
          <DemoButton onClick={() => submit()} primary>GUESS</DemoButton>
        </form>
      ) : <DemoButton onClick={start} primary>NEW WORD</DemoButton>}
      <div className="t-mono-s" style={{ color: done ? "#34d399" : "var(--muted)", fontSize: 12, minHeight: 16 }}>{msg}</div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="WORDS STILL POSSIBLE" value={candRef.current.length} accent="#60a5fa" />
        <StatReadout label="THE AI NEEDS" value={aiTarget + " guesses"} accent="#c084fc" />
      </div>
      {!done && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <DemoButton onClick={() => submit(aiNext)} tone="violet">PLAY ITS BEST GUESS</DemoButton>
        </div>
      )}
      <DemoButton onClick={start}>NEW WORD</DemoButton>
      <Toggle label="// SHOW ITS BEST GUESSES" value={show} onChange={setShow} tone="violet" help="How many bits each word is expected to tell. One bit halves the list." />
      {tops.map((q) => (
        <div key={q.w} style={{ display: "grid", gridTemplateColumns: "64px 1fr 70px", gap: 8, alignItems: "center" }}>
          <span className="t-mono-s" style={{ fontSize: 12, color: q.can ? "var(--white)" : "var(--muted)" }}>{q.w.toUpperCase()}</span>
          <span style={{ height: 12, borderRadius: 3, background: "rgba(148,163,184,0.10)" }}><span style={{ display: "block", height: 12, borderRadius: 3, width: (tops[0].h ? 100 * q.h / tops[0].h : 0) + "%", background: q.can ? "#34d399" : "#64748b" }} /></span>
          <span className="t-mono-s" style={{ fontSize: 11, color: "var(--white)", textAlign: "right" }}>{q.h.toFixed(2)} bits</span>
        </div>
      ))}
      {show && !done && <Legend items={[{ color: "#34d399", label: "could be the word" }, { color: "#64748b", label: "cannot be it, but tells a lot" }]} />}
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Good Wordle is not about knowing fancy words. It is about <b>information</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Every guess splits the remaining possible answers into buckets, one per
          color pattern.
        </DemoLI>
        <DemoLI>
          The best guess is the one whose buckets are most even, because that is the
          guess that on average eliminates the most candidates no matter what the
          answer turns out to be.
        </DemoLI>
        <DemoLI>
          That expected information is literally <b>entropy</b>, measured in bits, and
          the AI here just picks the highest-entropy guess every turn.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Watch the number of words that are <b>still possible</b>{" "}
        collapse. A strong opener can cut 422 options to a dozen in one
        move. "The AI needs" runs that greedy strategy to completion on the hidden word,
        so you have a target to beat. It is the same information-gain principle behind
        decision-tree splits and active learning, just wearing a game.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Wordle is a clean demonstration of <b>information theory</b> in action: the best
        guess maximizes expected <i>entropy</i>. It splits the remaining answers into the
        most even buckets, eliminating the most candidates on average no matter the hidden
        word. Measuring "how much will this tell me?" in bits is the same idea behind data
        compression, coding, and the cross-entropy loss every classifier minimizes.
      </DemoP>
      <DemoP>
        The very same expected-information-gain criterion chooses splits in <b>decision
        trees</b> and picks the most informative examples to label in <b>active learning</b>.
        It reframes good decision-making as a search for information rather than for an immediate answer, the instinct behind well-designed experiments and the exploration
        bonuses used in reinforcement learning.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="GAME · INFORMATION THEORY" title="Wordle Solver Duel"
      subtitle="The best guess is not the most likely word, but the one that tells you the most."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Guess the word in six tries. Green: right letter, right place. Yellow: right letter, wrong place. Next to each row you see how much the guess has told you, and how many words are left.",
  tries: [
    { ask: "What makes a good first word?",
      set: { "// SHOW ITS BEST GUESSES": true }, do: ["NEW WORD"], after: 900, check: ["WORDS STILL POSSIBLE = 422"],
      see: "Words with many common letters are on top. The best ones tell almost 5.9 bits.",
      why: "A good guess splits the list into many small groups of similar size. Whatever the answer is, only few words remain." },
    { ask: "How fast does the list shrink?",
      set: { "// SHOW ITS BEST GUESSES": true }, do: ["NEW WORD", "PLAY ITS BEST GUESS"], after: 900, check: ["WORDS STILL POSSIBLE < 90"],
      see: "One guess, and of 422 words usually fewer than 20 are left.",
      why: "One bit halves the list. Almost six bits leave about one word in 60, here typically eight." },
    { ask: "Can you beat it?",
      set: { "// SHOW ITS BEST GUESSES": false }, do: ["NEW WORD"], after: 400, check: ["THE AI NEEDS < 6"],
      see: "It usually needs three guesses, sometimes two or four. Compare your bits with the bits it expected.",
      why: "It never hopes for luck. Sometimes it plays a word that cannot be the answer, because it splits the rest better." },
  ],
  math: [String.raw`H(g) = -\sum_{p} \frac{n_p}{n} \log_2 \frac{n_p}{n}`, "g is a guess, p one of the possible color patterns, n_p the number of words that would give this pattern, and n all words left. H is the information the guess tells on average, in bits."],
  trap: "Choosing the most likely word each time. At the end that is right. At the beginning, a word that cannot win but splits the list well is worth more.",
  say: "The solver picks the guess with the highest expected information gain, the entropy of the answer patterns. Decision trees choose their splits by the same rule, and active learning chooses questions this way. It is greedy, so it looks only one step ahead, but in practice it is nearly optimal.",
};

window.mountDemo(<WordleDemo />);
