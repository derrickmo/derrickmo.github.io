// demos/constrained-decoding.jsx — grammar-constrained generation (JSON mode).
//
// Two streams generate a small JSON object token by token from the SAME toy
// model. The model puts mass `competence` on grammar-valid tokens and the rest
// on invalid ones, then temperature flattens it. A finite template grammar says
// which tokens are legal at each position:
//     { "name" : <"ada"|"max"|"sam"> , "age" : <7|19|42> }
//
//   UNCONSTRAINED samples from the raw distribution — one invalid token and the
//     JSON fails to parse.
//   CONSTRAINED masks every grammar-invalid token to zero probability and
//     renormalizes before sampling, so the output is valid by construction.
//
// The validity tally makes the point: constrained is always 100% valid; the
// unconstrained rate collapses as the model gets weaker or the temperature rises
// — which is exactly when you reach for constrained decoding / function calling.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", RED = "#f87171", AMBER = "#fbbf24";
const VOCAB = ["{", "}", ":", ",", "\"name\"", "\"age\"", "\"Ada\"", "\"Max\"", "19", "42", "null", "Sure!", "unknown", "'"], ix = (t) => VOCAB.indexOf(t);
// For every place: what the grammar allows, what is right, and the favorite mistakes of the model.
const PLACES = [
  { say: "an opening brace", ok: ["{"], right: "{", slips: { "Sure!": 3.4 } }, { say: "the key name", ok: ["\"name\""], right: "\"name\"", slips: { "'": 2.2 } }, { say: "a colon", ok: [":"], right: ":", slips: {} },
  { say: "a text", ok: ["\"Ada\"", "\"Max\""], right: "\"Ada\"", slips: { "'": 2 } }, { say: "a comma", ok: [","], right: ",", slips: { "}": 2.4 } }, { say: "the key age", ok: ["\"age\""], right: "\"age\"", slips: { "}": 1.6 } }, { say: "a colon", ok: [":"], right: ":", slips: {} },
  { say: "a number", ok: ["19", "42"], right: "19", slips: {} }, { say: "a closing brace", ok: ["}"], right: "}", slips: { ",": 2.6 } },
];
function chances(k, { skill, temp, known, nullable }) {
  const P = PLACES[k], age = k === 7, ok = age && nullable ? [...P.ok, "null"] : P.ok, right = age && !known ? "null" : P.right, logit = VOCAB.map((t) => (t === right ? 1.5 + 6 * skill : P.slips[t] || (ok.includes(t) ? 1.2 : 0)));
  if (age && !known) { logit[ix("unknown")] = 2.6 + 4 * skill; logit[ix("null")] = 2.2 + 4 * skill; logit[ix("19")] = 1.6; logit[ix("42")] = 1.8; }
  const e = logit.map((v) => Math.exp(v / temp)), s = e.reduce((a, b) => a + b, 0), raw = e.map((v) => v / s), sum = ok.reduce((a, t) => a + raw[ix(t)], 0); return { raw, ok, right, sum, masked: raw.map((v, i) => (ok.includes(VOCAB[i]) ? v / sum : 0)) };
}
const draw = (p, r) => { let u = r(); for (let i = 0; i < p.length; i++) { u -= p[i]; if (u <= 0) return i; } return p.length - 1; };
// Exact shares: multiply the chances of all nine places.
function shares(set) { let free = 1, freeTrue = 1, maskTrue = 1; for (let k = 0; k < 9; k++) { const c = chances(k, set); free *= c.sum; const t = c.right; freeTrue *= c.ok.includes(t) ? c.raw[ix(t)] : 0; maskTrue *= c.ok.includes(t) ? c.masked[ix(t)] : 0; } return { free, freeTrue, maskTrue }; }

function ConstrainedDecodingDemo() {
  const canvasRef = _useRef(null), rand = _useRef(null); if (!rand.current) rand.current = window.repeatableRandom(9);
  const [skill, setSkill] = _useState(0.6);
  const [temp, setTemp] = _useState(1);
  const [known, setKnown] = _useState("yes");
  const [nullable, setNullable] = _useState(false);
  const [toks, setToks] = _useState({ free: [], mask: [], k: 0 });
  const [running, setRunning] = _useState(false);
  const set = { skill, temp, known: known === "yes", nullable }, all = shares(set), k = Math.min(8, toks.k), c = chances(k, set), broken = toks.free.some((t) => t.bad), done = toks.k > 8;
  const curve = _useMemo(() => Array.from({ length: 28 }, (_, i) => shares({ ...set, temp: 0.3 + 0.0629 * i }).free), [skill, known, nullable]);
  const step = () => setToks((v) => { const q = v.k > 8 ? { free: [], mask: [], k: 0 } : v, c = chances(q.k, set), f = draw(c.raw, rand.current), m = draw(c.masked, rand.current), dead = q.free.some((t) => t.bad); return { free: dead ? q.free : [...q.free, { t: VOCAB[f], bad: !c.ok.includes(VOCAB[f]) }], mask: [...q.mask, { t: VOCAB[m] }], k: q.k + 1 }; });
  _useEffect(() => { if (!running) return; const t = setInterval(step, 500); return () => clearInterval(t); }, [running, skill, temp, known, nullable]);
  _useEffect(() => { if (running && done) setRunning(false); }, [done]);
  const clear = () => setToks({ free: [], mask: [], k: 0 });

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%", mono = "JetBrains Mono, monospace";
    const write = (t, x, y, col = "#94a3b8", f = "9px " + mono, al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write(`TEXT: "${set.known ? "Ada is 19 years old." : "Ada wrote to us. (No age is given.)"}"   WANTED: {"name": text, "age": number${nullable ? " or null" : ""}}`, 0, 13, "#e2e8f0", "11px " + mono);
    const row = (list, y, title, end, col) => { write(title, 0, y); let x = 0; list.forEach((t) => { ctx.font = "600 13px " + mono; const w = ctx.measureText(t.t).width + 12; ctx.fillStyle = t.bad ? "rgba(248,113,113,0.25)" : "rgba(148,163,184,0.12)"; ctx.fillRect(x, y + 8, w, 25); write(t.t, x + w / 2, y + 25, t.bad ? RED : "#e2e8f0", "600 13px " + mono, "center"); x += w + 4; }); if (end) write(end, x + 8, y + 25, col, "11px " + mono); };
    const lie = done && !set.known && toks.mask[7].t !== "null"; row(toks.free, 40, "FREE", broken ? "not valid JSON from here on" : done ? "valid" : "", broken ? RED : GREEN); row(toks.mask, 88, "WITH THE GRAMMAR", done ? (lie ? "valid, but the age is invented" : toks.mask[3].t !== "\"Ada\"" ? "valid, but the name is wrong" : "valid") : "", lie || (done && toks.mask[3].t !== "\"Ada\"") ? AMBER : GREEN);
    write(`THE NEXT TOKEN SHOULD BE ${PLACES[k].say.toUpperCase()}. BARS: WHAT THE MODEL WANTS`, 0, 150); const cw = W / 14, base = 236; VOCAB.forEach((t, i) => { const x = i * cw, ok = c.ok.includes(t), h = 66 * c.raw[i], hm = 66 * c.masked[i]; ctx.fillStyle = ok ? "rgba(52,211,153,0.10)" : "rgba(248,113,113,0.05)"; ctx.fillRect(x + 1, 160, cw - 2, base - 160); if (ok) { ctx.fillStyle = "rgba(52,211,153,0.35)"; ctx.fillRect(x + 6, base - hm, cw - 12, hm); } ctx.fillStyle = ok ? GREEN : RED; ctx.fillRect(x + 14, base - h, cw - 28, h); write(t, x + cw / 2, base + 14, ok ? "#fff" : "#64748b", (ok ? "600 " : "") + "10px " + mono, "center"); if (!ok) { ctx.strokeStyle = "rgba(248,113,113,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 6, base + 10); ctx.lineTo(x + cw - 6, base + 10); ctx.stroke(); } });
    write("wide pale bars: the chances after the forbidden tokens are removed", W, 268, "#94a3b8", undefined, "right");
    write("OF ALL ANSWERS", 0, 296); [["free: valid", all.free, RED], ["free: valid and true", all.freeTrue, RED], ["grammar: valid", 1, GREEN], ["grammar: valid and true", all.maskTrue, AMBER]].forEach(([t, v, col], i) => { const y = 306 + i * 27; write(t, 0, y + 14, "#cbd5e1", "10px " + mono); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(150, y, 150, 19); ctx.fillStyle = col; ctx.fillRect(150, y, 150 * v, 19); write(pct(v), 308, y + 14, "#e2e8f0", "600 11px " + mono); });
    write("VALID JSON FOR EVERY TEMPERATURE", 384, 296); const a = window.drawAxes(ctx, [420, 308, W - 8, H - 26], { x: [0.3, 2], y: [0, 1], xTicks: [0.5, 1, 1.5, 2], yTicks: [0, 0.5, 1], yFmt: pct, xLabel: "temperature" }); ctx.strokeStyle = GREEN; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(420, a.sy(1)); ctx.lineTo(W - 8, a.sy(1)); ctx.stroke(); ctx.strokeStyle = RED; ctx.beginPath(); curve.forEach((v, i) => ctx.lineTo(a.sx(0.3 + 0.0629 * i), a.sy(v))); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(temp), a.sy(all.free), 5, 0, 7); ctx.fill();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (!running && done) clear(); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); step(); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); clear(); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// SKILL OF THE MODEL" min={0} max={1} step={0.05} value={skill} onChange={setSkill} help="How clearly the model prefers the right token. Small models are weaker here." />
      <Slider label="// TEMPERATURE" min={0.3} max={2} step={0.1} value={temp} onChange={setTemp} tone="violet" help="Higher values make unlikely tokens more common." />
      <SegmentedControl label="// IS THE AGE IN THE TEXT?" value={known} onChange={(v) => { setKnown(v); clear(); }} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
      <Toggle label="// THE AGE MAY BE null" checked={nullable} onChange={(v) => { setNullable(v); clear(); }} help="Gives the model a legal way to say that it does not know." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="VALID WITHOUT THE GRAMMAR" value={Math.round(all.free * 100) + "%"} accent={RED} />
        <StatReadout label="VALID WITH THE GRAMMAR" value="100%" accent={GREEN} />
        <StatReadout label="TRUE WITH THE GRAMMAR" value={Math.round(all.maskTrue * 100) + "%"} accent={AMBER} />
      </div>
      <Legend items={[{ color: GREEN, label: "allowed" }, { color: RED, label: "forbidden here" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Programs need answers in an exact format, such as JSON. A model writes one token after
        the other and only <b>prefers</b> the right one. A single slip, and the program cannot
        read the answer.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A <b>grammar</b> knows which tokens may come next. After the opening brace, for
          example, only a key is allowed.
        </DemoLI>
        <DemoLI>
          Before each choice, all forbidden tokens get the chance <b>zero</b>. The model
          chooses among the rest.
        </DemoLI>
        <DemoLI>
          The result is always valid, even with a weak model or a high temperature.
        </DemoLI>
      </DemoUL>
      <DemoP>
        But valid does not mean <b>true</b>. If the grammar demands a number and the text gives
        none, the model has to invent one. A good format always leaves room for “not known”.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Constrained, or grammar-guided, decoding is how JSON mode, function and tool
        calling, and structured outputs actually work. At every step the decoder
        intersects the probability vector of the model with the set of tokens a
        grammar permits next, whether that grammar is a JSON schema, a regex or a
        context-free grammar compiled to a finite-state machine, then samples from
        the survivors. It is the same per-step distribution you tune in the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/decoding/`} style={{ color: "#a855f7" }}>decoding</a>{" "}
        demo, with an extra hard mask laid over it.
      </DemoP>
      <DemoP>
        In production it is the backbone of reliable tool use, with Outlines,
        Guidance and XGrammar, and the constrained-decoding endpoints in vLLM and
        llama.cpp, all compiling a schema into exactly this mask. Three tradeoffs the
        demo hides:
      </DemoP>
      <DemoUL>
        <DemoLI>
          A too-tight grammar can suppress tokens the model wanted and dent answer
          quality.
        </DemoLI>
        <DemoLI>
          Building the per-step token mask efficiently, without scanning the whole
          vocabulary every step, is the real engineering.
        </DemoLI>
        <DemoLI>
          It pairs naturally with{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/self-consistency/`} style={{ color: "#a855f7" }}>validation and retry</a>{" "}
          as the output-side guardrail of an LLM system.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Constrained Decoding"
      subtitle="A grammar that forbids every token that would break the format"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Two answers are written at the same time: one free, one with a grammar.","The bars show what the model wants to write next. Crossed out tokens are forbidden here.","Bottom: how many answers are valid, and how many are also true."],
  tries: [
    { ask: "How often is free writing valid?",
      set: { "// SKILL OF THE MODEL": 0.6, "// TEMPERATURE": 1, "// IS THE AGE IN THE TEXT?": "Yes", "// THE AGE MAY BE null": false }, do: ["RESET", "RUN"], after: 5500, check: ["VALID WITHOUT THE GRAMMAR < 50", "TRUE WITH THE GRAMMAR > 90"],
      see: "Only about a third of the free answers can be read by a program. With the grammar it is all of them.",
      why: "Nine tokens have to be right in a row. A small chance of a slip at each one adds up." },
    { ask: "What if the text gives no age?",
      set: { "// SKILL OF THE MODEL": 0.6, "// TEMPERATURE": 1, "// IS THE AGE IN THE TEXT?": "No", "// THE AGE MAY BE null": false }, do: ["RESET", "RUN"], after: 5500, check: ["VALID WITH THE GRAMMAR = 100%", "TRUE WITH THE GRAMMAR = 0%"],
      see: "The answer is perfect JSON, and the age in it is invented.",
      why: "The model wants to write “unknown”, but the grammar allows only numbers. So it has to pick one." },
    { ask: "How can it be honest?",
      set: { "// SKILL OF THE MODEL": 0.6, "// TEMPERATURE": 1, "// IS THE AGE IN THE TEXT?": "No", "// THE AGE MAY BE null": true }, do: ["RESET", "RUN"], after: 5500, check: ["TRUE WITH THE GRAMMAR > 75"],
      see: "Most answers now say null, which is true.",
      why: "The format has a place for “not known”. The model already knew that the age was missing. It only had no way to say so." },
  ],
  math: [String.raw`p'(t) = \frac{p(t)\,\mathbb{1}[t \in A]}{\sum_{u \in A} p(u)}`, "A is the set of tokens that the grammar allows at this place. All others get zero, and the rest is scaled up so that the sum is one again."],
  trap: "Trusting the content because the format is right. A schema checks the shape of an answer, never its truth.",
  say: "The grammar is compiled into a state machine, and each state has a mask over the vocabulary. JSON mode and strict tool calls work this way. Let the model think in free text first, because a tight format can lower the quality of reasoning.",
};

window.mountDemo(<ConstrainedDecodingDemo />);
