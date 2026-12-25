// demos/react-agent.jsx — the ReAct (Reason + Act) agent loop.
//
// An agent answers a question by interleaving Thought -> Action (a tool call) ->
// Observation, step by step, until it can answer. Tools ground the model in
// facts and arithmetic it can't do reliably from weights alone. The traces here
// are worked examples (scripted ideal tool sequences), but a per-step RELIABILITY
// knob injects missteps: with reliability < 1 the agent may call the wrong tool,
// get a junk observation, and the whole chain derails — which is why real agents
// wrap the loop in verification, retries, and guardrails.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, ControlGroup, Toggle, Legend, TextField,
} = window;

const W = 720, H = 150, RUNS = 600, BLIND = "#f87171", RETRY = "#fbbf24", CHECK = "#34d399";
const num = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 1 });
// Every step works on the earlier results, so a wrong one is carried on. good/bad compute the result.
const TASKS = {
  capital: { label: "2 steps", q: "How many people live in the capital of France?", steps: [
    { t: () => "First I need the capital of France.", tool: "search", arg: () => "capital of France", good: () => "Paris", bad: () => "Lyon", show: (v) => v },
    { t: (s) => `Now the number of people in ${s[0]}.`, tool: "search", arg: (s) => `population of ${s[0]}`, good: (s) => (s[0] === "Paris" ? 2100000 : 520000), bad: () => 11000000, show: num }], end: (s) => `About ${num(s[1])} people live in ${s[0]}.` },
  users: { label: "3 steps", q: "We have 1,240 users and lose 17 percent every month. How many are left after three months?", steps: [0, 1, 2].map((k) => ({ t: (s) => (k ? `${num(s[k - 1])} are left. Next month.` : "After one month, 83 percent are left."), tool: "calculator", arg: (s) => `${num(k ? s[k - 1] : 1240)} × 0.83`, good: (s) => (k ? s[k - 1] : 1240) * 0.83, bad: (s) => (k ? s[k - 1] : 1240) * 0.17, show: num })), end: (s) => `About ${Math.round(s[2])} users are left.` },
  weight: { label: "5 steps", q: "What is heavier: three pianos or forty bicycles?", steps: [
    { t: () => "I need the weight of a piano.", tool: "search", arg: () => "weight of a piano in kg", good: () => 250, bad: () => 25, show: (v) => v + " kg" },
    { t: () => "And the weight of a bicycle.", tool: "search", arg: () => "weight of a bicycle in kg", good: () => 14, bad: () => 140, show: (v) => v + " kg" },
    { t: () => "Three pianos together.", tool: "calculator", arg: (s) => `3 × ${s[0]}`, good: (s) => 3 * s[0], bad: (s) => 3 + s[0], show: (v) => num(v) + " kg" },
    { t: () => "Forty bicycles together.", tool: "calculator", arg: (s) => `40 × ${s[1]}`, good: (s) => 40 * s[1], bad: (s) => 40 + s[1], show: (v) => num(v) + " kg" },
    { t: () => "Compare the two.", tool: "calculator", arg: (s) => `${num(s[2])} > ${num(s[3])}`, good: (s) => (s[2] > s[3] ? "pianos" : "bicycles"), bad: (s) => (s[2] > s[3] ? "bicycles" : "pianos"), show: (v) => v }], end: (s) => `The ${s[4]} are heavier.` },
};
// Half of the failed calls end in an error message, the other half in a wrong result that looks fine.
function play(r, steps, p, mode) {
  const s = [], log = []; let calls = 0;
  for (const st of steps) {
    let tries = 0; for (;;) {
      calls++; tries++; const ok = r() < p, loud = !ok && r() < 0.5, arg = st.arg(s);
      if (loud) { log.push({ st, thought: tries > 1 ? "That failed. I try it again." : st.t(s), arg, text: "error: no answer", kind: "error" }); if (mode === "blind" || tries > 5) return { log, calls, ok: false, end: "No answer. The agent gave up after an error." }; continue; }
      const v = (ok ? st.good : st.bad)(s); if (mode === "check") { calls++; if (!ok && r() < 0.85 && tries < 6) { log.push({ st, thought: st.t(s), arg, text: st.show(v), kind: "caught" }); continue; } }
      log.push({ st, thought: tries > 1 ? "Once more, with more care." : st.t(s), arg, text: st.show(v), kind: ok ? "ok" : "wrong" }); s.push(v); break;
    }
  } return { log, calls, s, ok: log.every((l) => l.kind !== "wrong"), end: "" };
}
const MODES = { blind: ["Stop at errors", BLIND], retry: ["Try again", RETRY], check: ["Check every result", CHECK] };

function ReactAgentDemo() {
  const canvasRef = _useRef(null);
  const [id, setId] = _useState("capital");
  const [p, setP] = _useState(0.85);
  const [mode, setMode] = _useState("blind");
  const [seed, setSeed] = _useState(1);
  const [shown, setShown] = _useState(99);
  const [running, setRunning] = _useState(false);
  const task = TASKS[id], run = play(window.repeatableRandom(seed), task.steps, p, mode), done = shown >= run.log.length;
  const sums = _useMemo(() => Object.fromEntries(Object.keys(MODES).map((m) => { const r = window.repeatableRandom(77); return [m, Array.from({ length: 12 }, (_, n) => { let ok = 0, calls = 0; for (let k = 0; k < RUNS; k++) { const v = play(r, Array.from({ length: n + 1 }, () => TASKS.users.steps[0]), p, m); ok += v.ok; calls += v.calls; } return [ok / RUNS, calls / RUNS]; })]; })), [p]), now = sums[mode][task.steps.length - 1];
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (shown < run.log.length) setShown(shown + 1); else setRunning(false); }, 900); return () => clearTimeout(t); }, [running, shown, run.log.length]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("SOLVED TASKS, FOR EVERY LENGTH OF THE TASK (600 RUNS EACH)", 0, 11);
    const a = window.drawAxes(ctx, [36, 24, W - 8, H - 28], { x: [1, 12], y: [0, 1], xTicks: [1, 2, 3, 4, 5, 6, 8, 10, 12], yTicks: [0, 0.5, 1], yFmt: (v) => v * 100 + "%", xLabel: "steps" }); for (const [m, [, c]] of Object.entries(MODES)) { ctx.strokeStyle = c; ctx.globalAlpha = m === mode ? 1 : 0.35; ctx.lineWidth = m === mode ? 2.6 : 1.4; ctx.beginPath(); sums[m].forEach(([v], i) => ctx.lineTo(a.sx(i + 1), a.sy(v))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = MODES[mode][1]; ctx.beginPath(); ctx.arc(a.sx(task.steps.length), a.sy(now[0]), 5.5, 0, 7); ctx.fill();
  });

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.04em" }, KIND = { ok: ["#34d399", "result"], wrong: ["#f87171", "wrong, and nobody notices"], error: ["#fbbf24", "error message"], caught: ["#c084fc", "the check finds a mistake"] };
  const stage = (
    <div style={{ width: "100%", display: "grid", gap: 7 }}>
      <div style={{ fontSize: 14, lineHeight: 1.4 }}><b>{task.q}</b></div>
      {run.log.slice(0, shown).map((l, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "20px 1fr", gap: 8, padding: "7px 10px", border: "1px solid var(--border)", borderLeft: `3px solid ${KIND[l.kind][0]}`, borderRadius: 7, background: "rgba(148,163,184,0.04)", fontSize: 12.5, lineHeight: 1.45 }}>
          <span style={{ ...mono, color: "var(--muted)", paddingTop: 3 }}>{i + 1}</span>
          <div>
            <div><span style={{ ...mono, color: "#c084fc" }}>THOUGHT</span> <i>{l.thought}</i></div>
            <div><span style={{ ...mono, color: "#60a5fa" }}>ACTION</span> {l.st.tool}: <b>{l.arg}</b></div>
            <div><span style={{ ...mono, color: KIND[l.kind][0] }}>OBSERVATION</span> <b>{l.text}</b> <span style={{ color: KIND[l.kind][0], fontSize: 11 }}>{l.kind === "ok" ? "" : "(" + KIND[l.kind][1] + ")"}</span></div>
          </div>
        </div>
      ))}
      {done && <div style={{ padding: "8px 12px", borderRadius: 7, border: `1px solid ${run.ok ? CHECK : BLIND}`, background: `${run.ok ? CHECK : BLIND}18`, fontSize: 13 }}><span style={{ ...mono, color: run.ok ? CHECK : BLIND }}>ANSWER</span> {run.end || task.end(run.s)} {!run.ok && !run.end ? <span style={{ color: BLIND }}>This is built on a wrong result.</span> : ""}</div>}
      <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4, marginTop: 4 }} />
    </div>
  );
  const start = (k) => { setSeed((v) => v + 1); setShown(k); };
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => { if (running) setRunning(false); else { if (done) start(1); setRunning(true); } }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); if (done) start(1); else setShown(shown + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); start(99); }} tone="violet">NEW TRY</DemoButton>
      </div>
      <SegmentedControl label="// LENGTH OF THE TASK" value={id} onChange={(v) => { setId(v); setShown(99); setRunning(false); }} options={Object.entries(TASKS).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// RELIABILITY OF ONE STEP" min={0.5} max={1} step={0.05} value={p} onChange={setP} help="How often a single tool call gives the right result. Half of the failures show an error, half look fine." />
      <SegmentedControl label="// WHEN SOMETHING GOES WRONG" value={mode} onChange={(v) => { setMode(v); setShown(99); }} options={Object.entries(MODES).map(([value, [label]]) => ({ value, label }))} help="Checking uses a second call per step and finds 85% of the hidden mistakes." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="THIS RUN" value={done ? (run.ok ? "solved" : "failed") : "running"} accent={done ? (run.ok ? CHECK : BLIND) : "#94a3b8"} />
        <StatReadout label="SOLVED ON AVERAGE" value={Math.round(now[0] * 100) + "%"} accent={MODES[mode][1]} />
        <StatReadout label="CALLS PER TASK" value={now[1].toFixed(1)} accent="#c084fc" />
        <StatReadout label="STEPS NEEDED" value={task.steps.length} />
      </div>
      <Legend items={Object.values(MODES).map(([label, color]) => ({ color, label: label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A language model on its own must answer at once, from memory. An <b>agent</b> may work
        in a loop: it thinks, uses a tool, reads the result and thinks again, until it can
        answer.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>thought</b> decides what is missing. The <b>action</b> calls a tool. The{" "}
          <b>observation</b> brings in facts that the model does not have to guess.
        </DemoLI>
        <DemoLI>
          Each step builds on the ones before. One wrong result is carried on, and the final
          answer sounds just as sure.
        </DemoLI>
        <DemoLI>
          So reliability <b>multiplies</b>. With 85% per step, five steps succeed only 44% of
          the time.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Because the agent reads each result, it can react. An error message is easy to handle:
        try again. Results that are wrong but look fine are worse. They are only found if
        something checks them.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        ReAct (Yao et al., 2022) is the backbone of tool-using agents, the pattern
        under function calling, tool routing, and frameworks like LangChain agents
        and the OpenAI and Anthropic tool-use loops. Interleaving reasoning with
        external actions is what lets a model browse, run code, query a database or
        call an API instead of hallucinating the result. The same loop drives{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/rag-chunking/`} style={{ color: "#a855f7" }}>retrieval-augmented</a>{" "}
        answering, where the "tool" is a vector search.
      </DemoP>
      <DemoP>
        The reliability knob is the whole ballgame in practice. Compounding per-step
        error is why agents get three extra layers:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <a href={`${window.__DM_BASE || "../../"}visualize/reflection/`} style={{ color: "#a855f7" }}>Self-correction</a>{" "}
          and{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/self-consistency/`} style={{ color: "#a855f7" }}>voting</a>{" "}
          to catch a bad step before it propagates.
        </DemoLI>
        <DemoLI>
          <a href={`${window.__DM_BASE || "../../"}visualize/guardrails/`} style={{ color: "#a855f7" }}>Guardrails</a>{" "}
          on what a tool call is allowed to do.
        </DemoLI>
        <DemoLI>
          Short chains and constrained tool schemas rather than free-form calls.
        </DemoLI>
      </DemoUL>
      <DemoP>
        An agent is only as reliable as the product of its steps, so shrinking that
        product, step by step, is the job.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="ReAct: Reason + Act"
      subtitle="Think, act, look at the result, and repeat"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each box is one step: a thought, a tool call and what came back.","Green boxes are right. Red ones are wrong results that nobody noticed.","The chart shows how many tasks are solved for each number of steps."],
  tries: [
    { ask: "How much do small mistakes add up?",
      set: { "// LENGTH OF THE TASK": "5 steps", "// WHEN SOMETHING GOES WRONG": "Stop at errors", "// RELIABILITY OF ONE STEP": 0.85 }, do: ["NEW TRY"], after: 400, check: ["SOLVED ON AVERAGE < 52"],
      see: "Each step works 85% of the time, but less than half of the tasks are solved.",
      why: "All five steps have to work. 0.85 to the power of 5 is 0.44." },
    { ask: "What does it help to read the errors?",
      set: { "// LENGTH OF THE TASK": "5 steps", "// WHEN SOMETHING GOES WRONG": "Try again", "// RELIABILITY OF ONE STEP": 0.85 }, do: ["NEW TRY"], after: 400, check: ["SOLVED ON AVERAGE > 60", "CALLS PER TASK < 6"],
      see: "Two thirds are solved now, for less than one extra call per task.",
      why: "The agent sees the error message and repeats the call. Wrong results without a message still slip through." },
    { ask: "And if every result is checked?",
      set: { "// LENGTH OF THE TASK": "5 steps", "// WHEN SOMETHING GOES WRONG": "Check every result", "// RELIABILITY OF ONE STEP": 0.85 }, do: ["NEW TRY"], after: 400, check: ["SOLVED ON AVERAGE > 90", "CALLS PER TASK > 9"],
      see: "More than nine out of ten are solved. The number of calls has doubled.",
      why: "The check catches most of the hidden mistakes before the next step builds on them. The price is a second call per step." },
  ],
  math: [String.raw`P(\text{solved}) = p^{\,n}, \qquad 0.95^{20} \approx 0.36`, "With p per step and n steps in a row, all of them must succeed. Even 95% per step leaves only a third of the tasks with 20 steps."],
  trap: "Judging an agent by a demo with two steps. The difference between 95% and 99% per step looks small, but decides everything in long tasks.",
  say: "ReAct mixes reasoning and actions in one loop, and function calling is the standard form of it. Limit the number of steps, make tools return clear errors, and log every step so that failures can be traced.",
};

window.mountDemo(<ReactAgentDemo />);
