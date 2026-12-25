// demos/activation-patching.jsx — causal tracing in a small net. Run a CLEAN
// input and a CORRUPTED input (one feature changed so the prediction flips),
// then copy a single hidden activation from the clean run into the corrupted
// run and measure how much the clean answer is RESTORED. The neurons whose
// patch restores the most are the ones the network causally uses. Real trained
// MLP, real per-neuron patching — the causal counterpart to linear probing.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 440, HID = 8, sigmoid = (v) => 1 / (1 + Math.exp(-v)), GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa";
const FACTS = [["has a key", "has no key"], ["alarm is on", "alarm is off"], ["wears a hat", "wears no hat"]], CLEAN = [1, -1, 1], rule = (x) => (x[0] > 0 && x[1] < 0 ? 1 : 0);
// The network learns: the door opens with a key and without alarm. The hat does not matter.
function trainNet(seed) { const r = window.repeatableRandom(seed), net = window.tinyNet([3, HID, HID, 1], r); for (let s = 0; s < 500; s++) { for (let b = 0; b < 16; b++) { const x = [0, 1, 2].map(() => (r() < 0.5 ? 1 : -1) * (0.8 + 0.4 * r())); net.back([sigmoid(net.run(x)[0]) - rule(x)]); } net.step(0.01, 16); } return net; }
// Run the network. swap may overwrite single neurons of a hidden layer on the way.
function runNet(net, x, swap) { let h = x; const A = []; net.layers.forEach((l, k) => { const o = new Array(l.n); for (let i = 0; i < l.n; i++) { let s = l.b[i]; for (let j = 0; j < l.m; j++) s += l.w[i * l.m + j] * h[j]; o[i] = k === 2 ? s : Math.tanh(s); if (swap && k < 2 && swap[k][i] !== undefined) o[i] = swap[k][i]; } A.push(o); h = o; }); return A; }

function ActivationPatchingDemo() {
  const canvasRef = _useRef(null);
  const [fact, setFact] = _useState("0");
  const [seed, setSeed] = _useState(1);
  const [on, setOn] = _useState([]);
  const net = _useMemo(() => trainNet(seed), [seed]), bad = CLEAN.map((v, i) => (i === +fact ? -v : v)), C = runNet(net, CLEAN), B = runNet(net, bad), y0 = C[2][0], y1 = B[2][0], matters = Math.abs(y0 - y1) > 1.5, share = (ids) => { const swap = [{}, {}]; for (const [k, i] of ids) swap[k][i] = C[k][i]; return (runNet(net, bad, swap)[2][0] - y1) / (y0 - y1); };
  const effect = [0, 1].map((k) => Array.from({ length: HID }, (_, i) => (matters ? share([[k, i]]) : 0))), swapNow = [{}, {}]; for (const s of on) { const [k, i] = s.split("-"); swapNow[k][i] = C[k][i]; } const P = runNet(net, bad, swapNow), y2 = P[2][0], order = effect[0].map((_, i) => i).sort((a, b) => effect[0][b] - effect[0][a]), curve = Array.from({ length: HID + 1 }, (_, n) => (matters ? share(order.slice(0, n).map((i) => [0, i])) : 0)), back = matters ? (y2 - y1) / (y0 - y1) : 0;
  const need = matters ? curve.findIndex((v) => v > 0.8) : 0;

  const X = [70, 250, 430, 580], spot = (k, i) => [X[k + 1], 44 + i * 27];
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("THE DISTURBED RUN. CLICK A NEURON TO COPY ITS VALUE FROM THE CLEAN RUN", 0, 11); const inp = (i) => [X[0], 90 + i * 50], pos = [[0, 1, 2].map(inp), effect[0].map((_, i) => spot(0, i)), effect[1].map((_, i) => spot(1, i)), [[X[3], 138]]]; net.layers.forEach((l, k) => { for (let i = 0; i < l.n; i++) for (let j = 0; j < l.m; j++) { const w = l.w[i * l.m + j], [a, b] = pos[k][j], [c, d] = pos[k + 1][i]; ctx.strokeStyle = w > 0 ? "rgba(96,165,250,0.5)" : "rgba(251,146,60,0.5)"; ctx.globalAlpha = Math.min(1, Math.abs(w) / 1.6) * 0.8; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); } }); ctx.globalAlpha = 1;
    bad.forEach((v, i) => { const [x, y] = inp(i), chg = i === +fact; ctx.fillStyle = chg ? RED : "#334155"; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); write(FACTS[i][v > 0 ? 0 : 1], x - 66, y - 14, chg ? RED : "#cbd5e1", (chg ? "600 " : "") + "11px JetBrains Mono, monospace"); });
    [0, 1].forEach((k) => { write(k ? "layer 2" : "layer 1", X[k + 1], 30, undefined, undefined, "center"); effect[k].forEach((v, i) => { const [x, y] = spot(k, i), sel = on.includes(k + "-" + i), e = Math.max(0, Math.min(1, Math.abs(v) * 2.5)); ctx.fillStyle = "#1e293b"; ctx.beginPath(); ctx.arc(x, y, 11.5, 0, 7); ctx.fill(); ctx.fillStyle = v >= 0 ? `rgba(52,211,153,${e})` : `rgba(248,113,113,${e})`; ctx.beginPath(); ctx.arc(x, y, 11.5, 0, 7); ctx.fill(); ctx.strokeStyle = sel ? "#fbbf24" : "rgba(148,163,184,0.5)"; ctx.lineWidth = sel ? 3.4 : 1; ctx.stroke(); write(Math.round(v * 100), x, y + 3.5, "#fff", "600 9px JetBrains Mono, monospace", "center"); }); });
    const p = sigmoid(y2); ctx.fillStyle = p > 0.5 ? GREEN : RED; ctx.beginPath(); ctx.arc(X[3], 138, 13, 0, 7); ctx.fill(); write(p > 0.5 ? "opens" : "stays shut", X[3] + 20, 143, p > 0.5 ? GREEN : RED, "600 13px JetBrains Mono, monospace"); write("number in a neuron: percent of the clean answer that comes back if only this one is copied", 0, 276);
    write("THE SCORE OF THE DOOR", 0, 306); const m = Math.max(Math.abs(y0), Math.abs(y1), 1) * 1.1, bar = (y, v, c, t) => { write(t, 0, y + 14, "#cbd5e1", "10px JetBrains Mono, monospace"); const z = 230; ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(120, y, 220, 20); ctx.fillStyle = c; ctx.fillRect(Math.min(z, z + 110 * v / m), y, 110 * Math.abs(v) / m, 20); ctx.fillStyle = "#e2e8f0"; ctx.fillRect(z - 0.7, y - 2, 1.4, 24); write(v.toFixed(1).replace("-", "−"), 348, y + 14, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }; bar(318, y0, GREEN, "clean run"); bar(346, y1, RED, "disturbed run"); bar(374, y2, "#fbbf24", `${on.length} copied`); write("shut", 120, 410); write("open", 340, 410, undefined, undefined, "right");
    write("COPYING THE BEST NEURONS OF LAYER 1, ONE AFTER THE OTHER", 400, 306); const a = window.drawAxes(ctx, [438, 320, W - 8, H - 26], { x: [0, HID], y: [0, 1.05], xTicks: [0, 2, 4, 6, 8], yTicks: [0, 0.5, 1], yFmt: pct, xLabel: "neurons copied" }); ctx.strokeStyle = GREEN; ctx.lineWidth = 2.4; ctx.beginPath(); curve.forEach((v, i) => ctx.lineTo(a.sx(i), a.sy(Math.max(0, Math.min(1.05, v))))); ctx.stroke(); curve.forEach((v, i) => { ctx.fillStyle = GREEN; ctx.beginPath(); ctx.arc(a.sx(i), a.sy(Math.max(0, Math.min(1.05, v))), 3.4, 0, 7); ctx.fill(); });
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H); for (const k of [0, 1]) for (let i = 0; i < HID; i++) { const [a, b] = spot(k, i); if (Math.hypot(x - a, y - b) < 15) { const s = k + "-" + i; setOn((o) => (o.includes(s) ? o.filter((v) => v !== s) : [...o, s])); return; } } };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DISTURB" value={fact} onChange={(v) => { setFact(v); setOn([]); }} options={[{ value: "0", label: "Take away the key" }, { value: "1", label: "Switch the alarm on" }, { value: "2", label: "Take off the hat" }]} help="In the clean run the person has a key and a hat, and the alarm is off." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => setOn((o) => { const n = order.map((i) => "0-" + i).find((s) => !o.includes(s)); return n ? [...o, n] : o; })} primary>COPY THE NEXT BEST NEURON</DemoButton>
        <DemoButton onClick={() => setOn([])} tone="violet">RESET</DemoButton>
        <DemoButton onClick={() => { setSeed((v) => v + 1); setOn([]); }}>TRAIN ANOTHER NETWORK</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="THE DOOR" value={sigmoid(y2) > 0.5 ? "opens" : "stays shut"} accent={sigmoid(y2) > 0.5 ? GREEN : RED} />
        <StatReadout label="CLEAN ANSWER RESTORED" value={matters ? Math.round(back * 100) + "%" : "nothing to restore"} accent="#fbbf24" />
        <StatReadout label="NEURONS COPIED" value={on.length} />
        <StatReadout label="NEEDED FOR 80%, LAYER 1" value={matters ? need + " of " + HID : "0"} accent={GREEN} />
      </div>
      <Legend items={[{ color: GREEN, label: "brings the answer back" }, { color: "#fbbf24", label: "copied from the clean run" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Many neurons react to the key. But which ones really <b>carry</b> the information to the
        answer? Looking is not enough. You have to interfere and see what happens.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Run the network twice: once <b>clean</b>, and once with one fact <b>disturbed</b>, so
          that the answer changes.
        </DemoLI>
        <DemoLI>
          In the disturbed run, copy the value of a single neuron from the clean run.
        </DemoLI>
        <DemoLI>
          If the clean answer comes back, this neuron carries the fact. If nothing happens, it
          does not.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Often no single neuron is enough, because the network spreads a fact over several. In
        large language models the same method is used for whole attention heads, layers or
        positions in the text. There it has found small circuits for single tasks.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Activation patching (a.k.a. causal tracing or interchange intervention) is the backbone of
        circuit-level <b>mechanistic interpretability</b>: it's how researchers found where GPT-style
        models store facts (ROME/causal tracing), identified induction heads and the indirect-object-
        identification circuit, and now localize and edit behaviors in production models. Unlike a
        <a href={`${window.__DM_BASE || "../../"}visualize/probing-classifier/`}> probe</a> or a
        <a href={`${window.__DM_BASE || "../../"}visualize/saliency/`}> saliency</a> map, it makes a
        <b> causal</b> claim because it intervenes rather than just correlates.
      </DemoP>
      <DemoP>
        The honest subtleties are an active research area: results depend on your corruption (a bad
        baseline gives misleading effects), patching one component at a time can miss distributed or
        redundant circuits, and self-repair means ablating a component sometimes does less than
        expected because others compensate. Still, "change one thing and measure the effect" is the
        cleanest available evidence that a specific part of a network does a specific job, the same interventional logic as <a href={`${window.__DM_BASE || "../../"}visualize/do-intervention/`}>causal
        inference</a>, applied to a model's own internals.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Activation Patching (Causal Tracing)"
      subtitle="Copy a single neuron and see whether the answer comes back"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/neural-nets/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The network decides whether a door opens. It needs a key and no alarm.","The picture shows the disturbed run. Greener neurons bring back more of the clean answer.","Click neurons to copy their values from the clean run."],
  tries: [
    { ask: "Does one neuron carry the key?",
      set: { "// DISTURB": "Take away the key" }, do: ["RESET", "COPY THE NEXT BEST NEURON"], after: 500, check: ["THE DOOR = stays shut", "CLEAN ANSWER RESTORED < 45"],
      see: "Even the best neuron brings back only a small part. The door stays shut.",
      why: "The network has spread the fact over several neurons. That makes it robust, and harder to understand." },
    { ask: "How many does it take?",
      set: { "// DISTURB": "Take away the key" }, do: ["RESET", "COPY THE NEXT BEST NEURON", "COPY THE NEXT BEST NEURON", "COPY THE NEXT BEST NEURON", "COPY THE NEXT BEST NEURON"], after: 500, check: ["THE DOOR = opens", "CLEAN ANSWER RESTORED > 70"],
      see: "With four of eight neurons the door opens, although the person has no key.",
      why: "These neurons are the path of the fact through the network. The remaining ones hardly matter here." },
    { ask: "What if the fact does not matter?",
      set: { "// DISTURB": "Take off the hat" }, do: ["RESET"], after: 500, check: ["THE DOOR = opens", "CLEAN ANSWER RESTORED has nothing"],
      see: "The score barely moves, and there is nothing to restore.",
      why: "The method explains a difference between two runs. So both runs must differ in the answer, and in as little else as possible." },
  ],
  math: [String.raw`\text{effect}(n) = \frac{y(\text{disturbed, } n \leftarrow \text{clean}) - y(\text{disturbed})}{y(\text{clean}) - y(\text{disturbed})}`, "y is the score of the answer. 0% means that copying neuron n changes nothing, 100% that it brings back the whole clean answer."],
  trap: "Copying from a random other input or setting neurons to zero. This creates states the network has never seen, and the result is hard to read.",
  say: "Also called causal tracing or interchange intervention. The reverse direction, disturbed into clean, tests whether a part is necessary. Attribution patching approximates all effects with one backward pass.",
};

window.mountDemo(<ActivationPatchingDemo />);
