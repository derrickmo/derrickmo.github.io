// demos/max-flow.jsx — maximum flow / minimum cut (Ford-Fulkerson, Edmonds-Karp).
//
// Push as much flow as possible from a source S to a sink T through a network of
// capacitated edges. Edmonds-Karp repeatedly finds a shortest augmenting path in
// the RESIDUAL graph (BFS), sends the bottleneck capacity along it, and updates
// residuals (including the reverse edges that let later paths "undo" flow). When
// no augmenting path remains, the flow is maximum — and the nodes still reachable
// from S in the residual graph define the MINIMUM CUT, whose capacity equals the
// max flow (the max-flow min-cut theorem). Real Edmonds-Karp, one path per step.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc", NAMES = ["S", "A", "B", "C", "D", "E", "F", "T"];
const PLACE = [[34, 220], [150, 96], [150, 344], [272, 56], [272, 220], [386, 96], [386, 344], [480, 220]], PIPES = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 6], [3, 5], [4, 7], [4, 6], [5, 7], [6, 7]], START = [7, 9, 6, 9, 5, 6, 8, 5, 6, 8, 2];
// A shortest way from S to T through pipes with room left. Water already flowing can also be pushed back.
function route(cap, flow, back, deep) { const from = new Array(8).fill(null), Q = [0]; from[0] = { root: true }; while (Q.length) { const u = deep ? Q.pop() : Q.shift(); if (u === 7) break; PIPES.forEach(([a, b], e) => { if (a === u && !from[b] && flow[e] < cap[e]) { from[b] = { e, u, d: 1 }; Q.push(b); } if (back && b === u && !from[a] && flow[e] > 0) { from[a] = { e, u, d: -1 }; Q.push(a); } }); } return from; }
function solve(cap, back, deep) { const log = [{ flow: cap.map(() => 0), path: [], add: 0, total: 0 }]; for (let t = 0; t < 60; t++) { const { flow, total } = log[log.length - 1], from = route(cap, flow, back, deep); if (!from[7]) return { log, side: from.map(Boolean) }; const path = []; for (let v = 7; v !== 0; v = from[v].u) path.unshift({ ...from[v], v }); const add = Math.min(...path.map((p) => (p.d > 0 ? cap[p.e] - flow[p.e] : flow[p.e]))), f = [...flow]; for (const p of path) f[p.e] += p.d * add; log.push({ flow: f, path, add, total: total + add }); } return { log, side: [] }; }

function MaxFlowDemo() {
  const canvasRef = _useRef(null);
  const [cap, setCap] = _useState(START);
  const [back, setBack] = _useState(true);
  const [step, setStep] = _useState(0);
  const [seed, setSeed] = _useState(0);
  const [running, setRunning] = _useState(false);
  const s = _useMemo(() => solve(cap, back, false), [cap, back]), truth = _useMemo(() => solve(cap, true, false), [cap]), max = truth.log[truth.log.length - 1].total, last = s.log.length - 1, at = Math.min(step, last), now = s.log[at], end = at === last && step > 0, cut = truth.side, inCut = (e) => cut[PIPES[e][0]] && !cut[PIPES[e][1]];
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (step <= last) setStep(step + 1); else setRunning(false); }, 900); return () => clearTimeout(t); }, [running, step, last]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); };
    write("WATER FLOWS FROM S TO T. CLICK A PIPE TO MAKE IT WIDER, UP TO 12", 0, 11); PIPES.forEach(([a, b], e) => { const [x1, y1] = PLACE[a], [x2, y2] = PLACE[b], l = Math.hypot(x2 - x1, y2 - y1), u = (x2 - x1) / l, v = (y2 - y1) / l, p = now.path.find((q) => q.e === e), red = end && back && inCut(e), c = p ? (p.d > 0 ? AMBER : VIOLET) : BLUE; ctx.lineCap = "butt"; ctx.strokeStyle = red ? "rgba(248,113,113,0.55)" : "rgba(148,163,184,0.22)"; ctx.lineWidth = 2 + 1.7 * cap[e]; ctx.beginPath(); ctx.moveTo(x1 + 18 * u, y1 + 18 * v); ctx.lineTo(x2 - 20 * u, y2 - 20 * v); ctx.stroke(); if (now.flow[e]) { ctx.strokeStyle = red ? RED : c; ctx.lineWidth = 1.7 * now.flow[e]; ctx.beginPath(); ctx.moveTo(x1 + 18 * u, y1 + 18 * v); ctx.lineTo(x2 - 20 * u, y2 - 20 * v); ctx.stroke(); } const ax = x2 - 17 * u, ay = y2 - 17 * v; ctx.fillStyle = red ? RED : p ? c : "#94a3b8"; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - 11 * u - 7 * v, ay - 11 * v + 7 * u); ctx.lineTo(ax - 11 * u + 7 * v, ay - 11 * v - 7 * u); ctx.fill(); const mx = x1 + (x2 - x1) * 0.45, my = y1 + (y2 - y1) * 0.45; ctx.fillStyle = "#0b1020"; ctx.fillRect(mx - 18, my - 10, 36, 19); ctx.strokeStyle = red ? RED : p ? c : "rgba(148,163,184,0.4)"; ctx.lineWidth = 1.2; ctx.strokeRect(mx - 18, my - 10, 36, 19); write(`${now.flow[e]}/${cap[e]}`, mx, my + 4, now.flow[e] === cap[e] ? "#fff" : "#cbd5e1", "600 11px JetBrains Mono, monospace", "center"); });
    PLACE.forEach(([x, y], k) => { const inS = end && back && cut[k]; ctx.fillStyle = k === 0 || k === 7 ? "#e2e8f0" : inS ? GREEN : "#64748b"; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); write(NAMES[k], x, y + 5, "#0b1020", "700 14px JetBrains Mono, monospace", "center"); }); write(!step ? "labels: water now / room in the pipe" : end ? (back ? "red pipes: the narrowest place. They are all full" : now.total < max ? "stuck: no way with room left, but more would be possible" : "no way with room left") : `path ${at}: ${now.add} more`, 0, 424, end ? (now.total < max ? RED : GREEN) : at ? AMBER : "#cbd5e1", "600 11px JetBrains Mono, monospace");
    const x0 = 528; write("PATHS SO FAR", x0, 11); s.log.slice(1, at + 1).slice(-8).forEach((q, i) => { const y = 32 + i * 24; let x = x0; const put = (t, c) => { write(t, x, y, c, "600 12px JetBrains Mono, monospace"); x += 7.4 * t.length; }; put("S", "#e2e8f0"); q.path.forEach((p) => { put(p.d > 0 ? "→" : "←", p.d > 0 ? "#64748b" : VIOLET); put(NAMES[p.v], p.d > 0 ? "#e2e8f0" : VIOLET); }); write("+" + q.add, W, y, AMBER, "600 12px JetBrains Mono, monospace", "right"); }); if (now.path.some((p) => p.d < 0) || s.log.slice(1, at + 1).some((q) => q.path.some((p) => p.d < 0))) write("violet ←: water is sent back", x0, 236, VIOLET);
    write("WATER ARRIVING AT T", x0, 270); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(x0, 280, W - x0, 22); ctx.fillStyle = now.total === max ? GREEN : BLUE; ctx.fillRect(x0, 280, (W - x0) * now.total / Math.max(1, max), 22); write(`${now.total} of at most ${max}`, x0, 320, "#e2e8f0", "600 12px JetBrains Mono, monospace"); write("THE NARROWEST PLACE", x0, 354); const list = PIPES.map((p, e) => e).filter(inCut); if (end && back) { write(list.map((e) => cap[e]).join(" + ") + " = " + max, x0, 376, RED, "600 14px JetBrains Mono, monospace"); write(list.map((e) => NAMES[PIPES[e][0]] + "→" + NAMES[PIPES[e][1]]).join(", "), x0, 396, "#cbd5e1", "11px JetBrains Mono, monospace"); } else write("shown at the end", x0, 374);
  });
  const click = (ev) => { const [x, y] = window.pixelAt(ev, W, H); let best = -1, low = 20; PIPES.forEach(([a, b], e) => { const [x1, y1] = PLACE[a], [x2, y2] = PLACE[b], t = Math.max(0.12, Math.min(0.88, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2))), d = Math.hypot(x1 + t * (x2 - x1) - x, y1 + t * (y2 - y1) - y); if (d < low) { low = d; best = e; } }); if (best >= 0) { setRunning(false); setCap(cap.map((c, i) => (i === best ? (c >= 12 ? 0 : c + 1) : c))); } };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && step > last) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(Math.min(step + 1, last + 1)); }}>NEXT PATH</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(1e6); }}>TO THE END</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(0); setCap(START); }} tone="violet">RESET</DemoButton>
      </div>
      <Toggle label="// WATER MAY BE SENT BACK" value={back} onChange={(v) => { setRunning(false); setBack(v); }} help="A later path may take back water that an earlier path has sent, and lead it another way." />
      <DemoButton onClick={() => { const r = window.repeatableRandom(seed + 1); setSeed(seed + 1); setRunning(false); setStep(0); setCap(PIPES.map(() => 2 + ((r() * 8) | 0))); }}>OTHER PIPES</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="WATER AT T" value={now.total} accent={now.total === max ? GREEN : BLUE} />
        <StatReadout label="MOST POSSIBLE" value={max} accent={GREEN} />
        <StatReadout label="PATHS USED" value={at} accent={AMBER} />
        <StatReadout label="STATE" value={!step ? "start" : end ? (now.total < max ? "stuck" : "finished") : "running"} accent={end ? (now.total < max ? RED : GREEN) : AMBER} />
      </div>
      <Legend items={[{ color: AMBER, label: "newest path" }, { color: VIOLET, label: "sent back" }, { color: RED, label: "narrowest place" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        How much water can flow from S to T if every pipe holds only so much? The method is
        simple: find a way with room left, send as much as fits, and repeat. The trick that
        makes it perfect is that water may be <b>sent back</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A path can carry only as much as its <b>narrowest</b> pipe.
        </DemoLI>
        <DemoLI>
          An early path may block a better one. Going <b>backward</b> through a pipe takes water out
          of it, and the water finds another way.
        </DemoLI>
        <DemoLI>
          In the end some full pipes separate S from T. Their total is exactly the flow. This is
          the <b>minimum cut</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        So the largest flow and the narrowest place are the same number. Many other tasks can be
        written as pipes: assigning jobs to people, cutting an object out of a picture, or
        finding the weak spot of a network.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Max-flow/min-cut is one of the most reused results in algorithms: it solves
        bipartite matching and assignment, image segmentation (graph cuts), network
        reliability and scheduling, and baseball elimination. The augmenting-path
        search is the same breadth-first exploration as{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bfs-dfs-astar/`} style={{ color: "#a855f7" }}>BFS</a>,
        run on a graph whose weights change as flow is pushed.
      </DemoP>
      <DemoP>
        Its duality, where flow as a maximization equals cut as a minimization, is a concrete
        instance of linear-programming duality, the same primal/dual
        structure behind SVM margins and many optimization methods. And the min-cut
        objective links directly to graph partitioning: normalized cuts are the
        relaxation behind{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/spectral-clustering/`} style={{ color: "#a855f7" }}>spectral
        clustering</a> and the community splits in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/louvain/`} style={{ color: "#a855f7" }}>community
        detection</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Max Flow / Min Cut"
      subtitle="Send as much water as possible through a network of pipes, and find its narrowest place."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The width of a gray pipe is its size, the colored part is the water in it. The labels show water / size. Each step finds a way from S to T with room left. Click a pipe to make it wider.",
  tries: [
    { ask: "How much gets through?",
      set: { "// WATER MAY BE SENT BACK": true }, do: ["RESET", "TO THE END"], after: 500, check: ["WATER AT T = 13", "STATE = finished"],
      see: "13, over four paths. The red pipes A→C, D→T and F→T are full: 6 + 5 + 2 = 13.",
      why: "Every way from S to T has to go through one of the red pipes. So no more than 13 is possible." },
    { ask: "What if water cannot be sent back?",
      set: { "// WATER MAY BE SENT BACK": false }, do: ["RESET", "TO THE END"], after: 500, check: ["WATER AT T = 9", "STATE = stuck"],
      see: "It gets stuck at 9.",
      why: "The first path took the short way over D and filled the pipe D→T. The water from B could use it too, but nobody can clear it any more." },
    { ask: "Which pipe is worth making wider?",
      set: { "// WATER MAY BE SENT BACK": true }, do: ["RESET", [0.285, 0.177], "TO THE END"], after: 500, check: ["MOST POSSIBLE = 14"],
      see: "A→C is wider by 1, and 14 get through. Now try a pipe that is not red: nothing changes.",
      why: "Only the narrowest place limits the flow. After some widening, another place becomes the narrowest one." },
  ],
  math: [String.raw`\max_{f} \sum_{e \text{ out of } S} f_e \;=\; \min_{(A,B)\,:\, S \in A,\, T \in B} \;\sum_{e: A \to B} c_e`, "f is the water in a pipe and c its size. Left: the largest possible flow. Right: the smallest total size of the pipes that separate S from T. Both are always equal."],
  trap: "Forgetting the way back in an implementation. Without backward edges, the program looks right in simple tests and gives too small results in some networks.",
  say: "Ford-Fulkerson pushes flow along augmenting paths in the residual graph. Edmonds-Karp always takes a shortest one, which gives O(V E²). When no path is left, the nodes still reachable from the source define a minimum cut. Bipartite matching and image segmentation can both be solved this way.",
};

window.mountDemo(<MaxFlowDemo />);
