// demos/agent-router.jsx — tool routing / dispatch for an agent.
//
// Before an agent acts, a router decides WHICH tool handles the query. Here each
// tool has a keyword profile; the router scores the incoming query against every
// tool, softmaxes the scores into a confidence, and routes to the top tool — but
// only if its confidence clears a threshold. Below it (or when nothing matches),
// it falls back to the general model. Keyword matching stands in for the learned
// classifier / function-calling a real router uses; the dispatch logic is the same.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, StatReadout, Legend, ControlGroup, Toggle, DemoButton, TextField,
} = window;

const W = 720, H = 140;
const TOOLS = [
  ["Calculator", "#60a5fa", "Does math.", "Calculator for numbers: percent of an amount, plus, minus, times, divided, sum, average, square root"],
  ["Weather", "#34d399", "Gets the weather.", "Weather forecast for a city: rain, snow, sun, wind, temperature, cold, hot, umbrella, jacket"],
  ["Code runner", "#c084fc", "Runs code.", "Runs code: execute a Python script, test a function, loop, find the bug or error in a program"],
  ["Calendar", "#fbbf24", "Manages the calendar.", "Calendar: schedule or move a meeting, appointment, reminder, free time on Monday to Friday"],
  ["Web search", "#f472b6", "Searches the web.", "Web search for facts and news: who, when, latest, won, president, price, founded, invented, world cup"],
];
// The second value is the right tool, -1 means: no tool, just answer.
const ASK = [["What is 17 percent of 240?", 0], ["What is the average of 3, 8 and 13?", 0], ["Split a sum of 96 dollars by 4", 0], ["Will it rain in Tokyo today?", 1], ["Do I need a jacket in Oslo?", 1], ["Run this Python function for me", 2], ["Why does my loop never stop?", 2], ["Move my meeting to Friday", 3], ["Am I free on Monday?", 3], ["Who won the last world cup?", 4], ["Latest price of the new phone", 4], ["Tell me a joke about otters", -1], ["Thanks, that was a great help!", -1], ["I had a cold week and feel sad", -1], ["Write a poem about time", -1]];
const SEARCH = { short: window.wordSearch(TOOLS.map((t) => t[2])), long: window.wordSearch(TOOLS.map((t) => t[3])) };
const route = (q, how) => { const s = SEARCH[how](q), best = window.rankOf(s)[0]; return { s, best: s[best] > 0 ? best : -1, top: s[best] }; };
function count(how, limit) { const c = { ok: 0, wrong: 0, missed: 0 }; for (const [q, a] of ASK) { const r = route(q, how), pick = r.top >= limit ? r.best : -1; if (pick === a) c.ok++; else if (pick === -1) c.missed++; else c.wrong++; } return c; }

function AgentRouterDemo() {
  const canvasRef = _useRef(null), mobile = window.useIsMobile ? window.useIsMobile() : false;
  const [how, setHow] = _useState("long");
  const [limit, setLimit] = _useState(0.1);
  const [own, setOwn] = _useState("");
  const rows = own.trim() ? [[own.trim(), null], ...ASK] : ASK, c = count(how, limit), curve = _useMemo(() => Array.from({ length: 61 }, (_, i) => count(how, i / 100)), [how]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const write = (t, x, y, col = "#94a3b8") => { ctx.fillStyle = col; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText(t, x, y); }; write("OF 15 REQUESTS, FOR EVERY LIMIT", 0, 11); const a = window.drawAxes(ctx, [30, 24, W - 8, H - 28], { x: [0, 0.6], y: [0, 15], xTicks: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6], yTicks: [0, 5, 10, 15], xLabel: "limit" }), step = (W - 38) / 60; curve.forEach((v, i) => { let y = 0; for (const [k, col] of [["ok", "#34d399"], ["missed", "#fbbf24"], ["wrong", "#f87171"]]) { ctx.fillStyle = col; ctx.globalAlpha = 0.6; const y0 = a.sy(y), y1 = a.sy(y + v[k]); ctx.fillRect(a.sx(i / 100) - (i ? step / 2 : 0), y1, i % 60 ? step + 0.5 : step / 2, y0 - y1); y += v[k]; } }); ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.sx(limit), 24); ctx.lineTo(a.sx(limit), H - 28); ctx.stroke();
  });

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.03em" }, cols = `minmax(0,1fr) repeat(5, ${mobile ? 30 : 58}px) ${mobile ? 52 : 96}px`;
  const stage = (
    <div style={{ width: "100%", display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gap: 3 }}>
        {TOOLS.map((t, i) => <div key={i} style={{ fontSize: 11.5, lineHeight: 1.35, color: "var(--muted)" }}><b style={{ color: t[1] }}>{t[0]}</b> {how === "long" ? t[3].split(": ").slice(1).join(": ") || t[3] : t[2]}</div>)}
      </div>
      <div style={{ display: "grid", gap: 2 }}>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 3, ...mono, color: "var(--muted)" }}><span>REQUEST</span>{TOOLS.map((t, i) => <span key={i} style={{ textAlign: "center", color: t[1], overflow: "hidden", whiteSpace: "nowrap" }}>{mobile ? t[0].slice(0, 4) : ["Math", "Weather", "Code", "Calendar", "Web"][i]}</span>)}<span>GOES TO</span></div>
        {rows.map(([q, a], k) => { const r = route(q, how), pick = r.top >= limit ? r.best : -1, good = a === null ? null : pick === a; return (
          <div key={k} style={{ display: "grid", gridTemplateColumns: cols, gap: 3, alignItems: "center" }}>
            <span style={{ fontSize: 12, lineHeight: 1.25, color: a === null ? "#fff" : undefined }}>{q}</span>
            {r.s.map((v, i) => <span key={i} style={{ ...mono, height: 20, lineHeight: "20px", textAlign: "center", borderRadius: 3, color: v > 0 ? "#fff" : "#475569", background: `${TOOLS[i][1]}${Math.round(Math.min(1, v * 1.8) * 200 + 8).toString(16).padStart(2, "0")}`, outline: pick === i ? "2px solid #fff" : "none", outlineOffset: -2 }}>{v > 0 ? v.toFixed(2).slice(1) : ""}</span>)}
            <span style={{ ...mono, color: good === null ? "#fff" : good ? "#34d399" : pick === -1 ? "#fbbf24" : "#f87171" }}>{pick < 0 ? "no tool" : TOOLS[pick][0]}{good === false ? " ✕" : ""}</span>
          </div>
        ); })}
      </div>
      <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DESCRIPTION OF THE TOOLS" value={how} onChange={setHow} options={[{ value: "short", label: "Short" }, { value: "long", label: "With examples" }]} help="The router compares each request with these texts. It knows nothing else about the tools." />
      <Slider label="// LIMIT FOR USING A TOOL" min={0} max={0.6} step={0.01} value={limit} onChange={setLimit} help="If the best score is lower than this, no tool is called and the model simply answers." />
      <TextField label="// YOUR OWN REQUEST" value={own} onChange={setOwn} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT CHOICES" value={c.ok + " of 15"} accent="#34d399" />
        <StatReadout label="WRONG TOOL CALLED" value={c.wrong} accent={c.wrong ? "#f87171" : "#34d399"} />
        <StatReadout label="TOOL NOT USED" value={c.missed} accent={c.missed ? "#fbbf24" : "#34d399"} />
      </div>
      <Legend items={[{ color: "#34d399", label: "right" }, { color: "#fbbf24", label: "a tool was needed" }, { color: "#f87171", label: "wrong tool" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An agent with several tools has to decide for every request which one to use, or
        whether to use <b>none</b>. Often the only thing it knows about a tool is a short
        text that describes it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The router scores how well the request fits each <b>description</b> and picks the
          best one.
        </DemoLI>
        <DemoLI>
          If even the best score is low, <b>no tool</b> fits. Then the model should just
          answer.
        </DemoLI>
        <DemoLI>
          A low limit calls tools for small talk. A high limit ignores tools that were
          needed.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The cheapest way to better routing is a better text: say what the tool is for, when to
        use it, and give examples. This page compares words. A language model understands much
        more, but it makes the same kind of mistakes when descriptions are vague or overlap.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Tool routing is the dispatch layer of agentic systems, the decision that
        precedes the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/react-agent/`} style={{ color: "#a855f7" }}>ReAct act step</a>.
        In practice the router is the function-calling of the model itself, emitting
        which tool and arguments, or a small intent classifier over query embeddings,
        or a cheap LLM selector. The same pattern scales up to plan-and-execute
        agents, model routing that sends easy queries to a small model, and MoE-style
        expert selection.
      </DemoP>
      <DemoP>The failure modes the demo surfaces are the real ones:</DemoP>
      <DemoUL>
        <DemoLI>Over-eager routing fires the wrong tool on ambiguous input.</DemoLI>
        <DemoLI>
          A missing fallback turns out-of-scope requests into nonsense tool calls.
        </DemoLI>
        <DemoLI>
          Production routers pair the confidence threshold with a default path, log
          mis-routes to improve the classifier, and lean on{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/guardrails/`} style={{ color: "#a855f7" }}>guardrails</a>{" "}
          to catch what slips through.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Good routing is mostly about calibrated confidence and a graceful escape hatch.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Agent Tool Router"
      subtitle="Which tool fits, and when is no tool the right choice?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each row is one request. Colored cells show how well it fits each tool.","The white frame marks the tool that is called. The last column is green if this is right.","The chart counts the mistakes for every limit."],
  tries: [
    { ask: "Are short descriptions enough?",
      set: { "// DESCRIPTION OF THE TOOLS": "Short", "// LIMIT FOR USING A TOOL": 0.1 }, do: [], after: 400, check: ["RIGHT CHOICES < 7 of 15", "TOOL NOT USED > 7"],
      see: "Ten requests that need a tool do not get one.",
      why: "The text “Does math” has nothing in common with “What is 17 percent of 240?”. The router cannot know that this belongs together." },
    { ask: "What do examples change?",
      set: { "// DESCRIPTION OF THE TOOLS": "With examples", "// LIMIT FOR USING A TOOL": 0.1 }, do: [], after: 400, check: ["RIGHT CHOICES > 12"],
      see: "14 of 15 are right. Only the cold week is taken for a question about the weather.",
      why: "The descriptions now contain the words that people really use. The model behind it is exactly the same." },
    { ask: "Why not a stricter limit?",
      set: { "// DESCRIPTION OF THE TOOLS": "With examples", "// LIMIT FOR USING A TOOL": 0.3 }, do: [], after: 400, check: ["WRONG TOOL CALLED = 0", "TOOL NOT USED > 4"],
      see: "No wrong tool is called any more, but several good calls are lost.",
      why: "Right calls with a low score fall below the limit too. Move the slider and compare the red and the yellow area in the chart." },
  ],
  math: [String.raw`t^* = \arg\max_t \operatorname{sim}(q, d_t), \qquad \text{call } t^* \text{ only if } \operatorname{sim}(q, d_{t^*}) \ge \tau`, "The request q is compared with the description d of each tool t. Below the limit τ, no tool is called."],
  trap: "Adding more and more tools. Descriptions begin to overlap, the prompt gets longer, and the choice gets worse for all of them.",
  say: "With function calling, the model itself is the router. With many tools, first search for the few that fit. Measure on a list of real requests, including those that need no tool.",
};

window.mountDemo(<AgentRouterDemo />);
