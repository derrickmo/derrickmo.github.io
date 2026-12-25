// demos/mixture-of-depths.jsx — per-token dynamic compute (Mixture-of-Depths).
//
// In a normal transformer every token flows through every block's full compute.
// Mixture-of-Depths (Raposo et al., 2024) puts a tiny ROUTER in front of each
// block that, under a fixed CAPACITY, selects only the top-scoring tokens to be
// processed; the rest take the residual skip with zero compute for that block.
// Because capacity is fixed, the FLOPs are fixed and lower than dense — and if
// the router spends its budget on the tokens that actually need depth, quality
// barely moves. If it routes badly (or capacity is too tight for the hard
// tokens), the underserved tokens degrade.
//
// The routing simulation is exact: each layer fills its capacity with the
// highest-scoring tokens by *unmet compute need*. The per-token "need" is a
// stylized model (a few hard tokens need many blocks, most need few), which is
// the qualitative finding behind MoD and early-exit. "Quality" = mean fraction
// of each token's required depth that it actually received.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, DemoButton, TextField,
} = window;

const W = 720, H = 430, BLOCKS = 8, SENT = 300, ROUTER = "#c084fc", RANDOM = "#f87171", SAME = "#fbbf24";
// Each word and the number of blocks it needs. Made up, but with the usual pattern: little words need little.
const WORDS = [["The", 1], ["capital", 4], ["of", 1], ["Australia", 6], ["is", 2], ["not", 5], ["Sydney", 6], [",", 1], ["as", 1], ["many", 3], ["people", 2], ["think", 3], [",", 1], ["but", 4], ["Canberra", 8], [".", 1]], N = WORDS.length, NEED = WORDS.map((w) => w[1]);
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// Every block has room for k tokens. The router estimates what each token needs, more or less exactly.
// It plans for as many tokens as fit, the cheapest first, and in each block takes those with the most left to do.
function route(need, share, skill, how, r) {
  const n = need.length, k = Math.max(0, Math.round(share * n)), got = new Array(n).fill(0), grid = [], est = need.map((v) => skill * v + (1 - skill) * (1 + 7 * r())), plan = new Set(); let left = k * BLOCKS; for (const i of est.map((_, i) => i).sort((a, b) => est[a] - est[b])) if (est[i] <= left) { plan.add(i); left -= Math.ceil(est[i] - 0.3); } for (let b = 0; b < BLOCKS; b++) { let on; if (how === "same") on = b < Math.round(share * BLOCKS) ? need.map((_, i) => i) : []; else { const s = need.map((v, i) => (how === "random" ? r() : est[i] - got[i] + (plan.has(i) ? 20 : 0) - (est[i] - got[i] <= 0.3 ? 40 : 0))); on = s.map((_, i) => i).sort((a, b) => s[b] - s[a]).slice(0, k); } on.forEach((i) => got[i]++); grid.push(new Set(on)); }
  return { grid, got, ok: need.map((v, i) => got[i] >= v) };
}
const quality = (share, skill, how) => { const r = window.repeatableRandom(40); let ok = 0; for (let s = 0; s < SENT; s++) { const need = NEED.map((v) => Math.max(1, Math.min(8, v + Math.round(1.2 * gauss(r))))); ok += route(need, share, skill, how, r).ok.filter(Boolean).length; } return ok / SENT / N; };

function MixtureOfDepthsDemo() {
  const canvasRef = _useRef(null);
  const [share, setShare] = _useState(0.5);
  const [skill, setSkill] = _useState(0.85);
  const [how, setHow] = _useState("router");
  const [seed, setSeed] = _useState(1);
  const one = _useMemo(() => route(NEED, share, skill, how, window.repeatableRandom(seed)), [share, skill, how, seed]), xs = Array.from({ length: 9 }, (_, i) => i / 8), curves = _useMemo(() => ({ router: xs.map((x) => quality(x, skill, "router")), random: xs.map((x) => quality(x, 0, "random")), same: xs.map((x) => quality(x, 0, "same")) }), [skill]), now = curves[how][Math.round(share * 8)], INFO = { router: ["Router", ROUTER], random: ["Random", RANDOM], same: ["Same for all", SAME] };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const x0 = 46, cw = (W - x0) / N; write("WHICH BLOCKS EACH WORD GOES THROUGH, FROM THE BOTTOM UP", 0, 11); for (let b = 0; b < BLOCKS; b++) { const y = 22 + (BLOCKS - 1 - b) * 19; write("block " + (b + 1), 0, y + 12); for (let i = 0; i < N; i++) { const on = one.grid[b].has(i), extra = on && [...Array(b).keys()].filter((q) => one.grid[q].has(i)).length >= NEED[i]; ctx.fillStyle = on ? (extra ? "rgba(192,132,252,0.35)" : ROUTER) : "rgba(148,163,184,0.08)"; ctx.fillRect(x0 + i * cw + 1, y, cw - 2, 16); } }
    WORDS.forEach(([w, need], i) => { const x = x0 + (i + 0.5) * cw, good = one.ok[i]; write(w, x, 190, good ? "#e2e8f0" : RANDOM, "600 " + (w.length > 7 ? 8 : 10) + "px JetBrains Mono, monospace", "center"); write(`${one.got[i]}/${need}`, x, 204, good ? "#34d399" : RANDOM, undefined, "center"); }); write("got/needs", 0, 204);
    write("WORDS WITH ENOUGH BLOCKS, FOR EVERY AMOUNT OF COMPUTE (AVERAGE OF 300 SENTENCES)", 0, 240); const a = window.drawAxes(ctx, [36, 254, W - 8, H - 26], { x: [0, 1], y: [0, 1], xTicks: [0, 0.25, 0.5, 0.75, 1], xFmt: (v) => v * 100 + "%", yTicks: [0, 0.25, 0.5, 0.75, 1], yFmt: (v) => v * 100 + "%", xLabel: "compute" }); for (const [k, [, c]] of Object.entries(INFO)) { ctx.strokeStyle = c; ctx.globalAlpha = k === how ? 1 : 0.4; ctx.lineWidth = k === how ? 2.6 : 1.5; ctx.beginPath(); curves[k].forEach((v, i) => ctx.lineTo(a.sx(i / 8), a.sy(v))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = INFO[how][1]; ctx.beginPath(); ctx.arc(a.sx(share), a.sy(now), 6, 0, 7); ctx.fill();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// ROOM IN EACH BLOCK" min={0.125} max={1} step={0.125} value={share} onChange={setShare} help="The share of the words that a block may work on. The others are passed on unchanged." />
      <SegmentedControl label="// WHO GETS IN" value={how} onChange={setHow} options={Object.entries(INFO).map(([value, [label]]) => ({ value, label }))} help="Same for all: every word gets only the first blocks." />
      <Slider label="// SKILL OF THE ROUTER" min={0} max={1} step={0.05} value={skill} onChange={setSkill} tone="violet" help="How well the router knows which words still need work. 0 is guessing." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>ROUTE AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="COMPUTE" value={Math.round(share * 100) + "%"} accent="#60a5fa" />
        <StatReadout label="WORDS WITH ENOUGH BLOCKS" value={Math.round(now * 100) + "%"} accent={INFO[how][1]} />
        <StatReadout label="WITH A RANDOM CHOICE" value={Math.round(curves.random[Math.round(share * 8)] * 100) + "%"} accent={RANDOM} />
        <StatReadout label="IN THIS SENTENCE" value={one.ok.filter(Boolean).length + " of " + N} />
      </div>
      <Legend items={Object.values(INFO).map(([label, color]) => ({ color, label: label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An ordinary transformer sends every word through every block. The comma gets as much
        work as the word that decides the meaning. <b>Mixture of depths</b> gives each block
        only limited room and lets a small router choose who gets in.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Words that are not chosen simply <b>skip</b> the block. They keep their old value,
          and that costs nothing.
        </DemoLI>
        <DemoLI>
          The room is <b>fixed</b>, so the cost is known in advance. That makes it easy to plan
          on real hardware.
        </DemoLI>
        <DemoLI>
          All depends on the router. If it guesses, hard words are left out while commas take
          up the room.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Half of the compute can be nearly enough, because most words need little. The numbers
        for the need are made up here. In a real model nobody knows them. The router learns
        them during training, together with everything else.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Mixture-of-Depths is conditional computation along the <i>depth</i> axis,
        and it pairs naturally with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/moe/`} style={{ color: "#a855f7" }}>mixture-of-experts</a>,
        which is conditional computation along the <i>width</i> axis (route to a few
        experts instead of a few blocks). Both spend a fixed budget where it
        matters. It's also the per-token cousin of the whole-model{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/model-cascade/`} style={{ color: "#a855f7" }}>cascade /
        early-exit</a> idea and of token-level{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/speculative-decoding/`} style={{ color: "#a855f7" }}>speculative
        decoding</a>.
      </DemoP>
      <DemoP>
        The fixed-capacity top-k is the key engineering trick: it keeps the compute
        graph static (so it batches and compiles cleanly) while still being
        input-dependent, unlike early-exit which gives ragged, hard-to-batch depths.
        The cost is a learned router that must be trained jointly. A bad router, as the slider shows, throws the efficiency away. The same "is this token worth
        the compute?" signal connects to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kv-cache-eviction/`} style={{ color: "#a855f7" }}>KV-cache
        eviction</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Mixture-of-Depths"
      subtitle="Spend the compute on the words that need it"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each column is a word, each row a block. Violet means that the block works on the word.","Under each word: blocks it got, and blocks it needs. Pale cells were not needed any more.","The chart compares three ways to choose, for every amount of compute."],
  tries: [
    { ask: "Is half of the compute enough?",
      set: { "// ROOM IN EACH BLOCK": 0.5, "// WHO GETS IN": "Router", "// SKILL OF THE ROUTER": 0.85 }, do: [], after: 400, check: ["COMPUTE = 50%", "WORDS WITH ENOUGH BLOCKS > 95"],
      see: "Almost every word gets what it needs, at half the cost.",
      why: "The words need 49 blocks together, and 64 are available. The router only has to put them in the right place." },
    { ask: "What if every word gets the same?",
      set: { "// ROOM IN EACH BLOCK": 0.5, "// WHO GETS IN": "Same for all" }, do: [], after: 400, check: ["WORDS WITH ENOUGH BLOCKS < 80"],
      see: "Commas get four blocks and need one. “Canberra” gets four and needs eight.",
      why: "This is an ordinary model with half of its layers. It saves at the wrong end: the hard words suffer." },
    { ask: "What if the router only guesses?",
      set: { "// ROOM IN EACH BLOCK": 0.5, "// WHO GETS IN": "Router", "// SKILL OF THE ROUTER": 0 }, do: [], after: 400, check: ["WORDS WITH ENOUGH BLOCKS < 76"],
      see: "The result is no better than a random choice.",
      why: "All the savings come from knowing which words are easy. The idea is worth exactly as much as its router." },
  ],
  math: [String.raw`h_{b+1} = \begin{cases} h_b + f_b(h_b) & \text{if chosen} \\ h_b & \text{otherwise} \end{cases}, \qquad \text{cost} \approx c \cdot \text{full cost}`, "h is the state of a word and f the work of block b. Words that are not chosen keep their state. With room for the share c, the cost falls to about c."],
  trap: "Confusing it with mixture of experts. There, every token goes through every layer but only to a few experts. Here, tokens skip whole layers.",
  say: "The capacity is fixed per block, so batches keep a fixed shape. Early exit is related, but there a token never comes back. The router is trained together with the model.",
};

window.mountDemo(<MixtureOfDepthsDemo />);
