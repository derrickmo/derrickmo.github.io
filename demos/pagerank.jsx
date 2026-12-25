// demos/pagerank.jsx — PageRank by power iteration (Page & Brin, 1998).
//
// A page is important if important pages link to it — a recursive definition that
// power iteration resolves. Each step redistributes every node's rank along its
// out-links, mixed with a damping/teleport term:
//   PR_i = (1-d)/N + d · ( Σ_{j->i} PR_j / outdeg_j  +  dangling mass / N )
// This is exactly the stationary distribution of a random surfer who follows a
// link with probability d and teleports to a random page otherwise. Node area is
// proportional to rank; watch the ranks flow toward the hubs and converge. Real
// power iteration on a directed graph.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, useIsMobile, SegmentedControl, Toggle, Legend, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc", NAMES = "ABCDEFGHIJ".split("");
const PLACE = [[200, 48], [318, 78], [386, 170], [372, 290], [292, 380], [168, 392], [66, 324], [30, 210], [82, 98], [208, 220]], LINKS = ["AJ", "BJ", "BC", "CJ", "CD", "DE", "DJ", "EF", "EJ", "FG", "GJ", "GH", "HI", "IA", "JB", "JF", "AB", "IJ"].map((s) => s.split("").map((c) => NAMES.indexOf(c)));
const key = (a, b) => a + ">" + b;
// One step: every page gives its value to the pages it links to. A small share is spread over all pages.
function pass(r, out, d) { const n = r.length, v = new Array(n).fill((1 - d) / n); r.forEach((x, i) => { if (out[i].length) out[i].forEach((j) => { v[j] += d * x / out[i].length; }); else for (let j = 0; j < n; j++) v[j] += d * x / n; }); return v; }

function PageRankDemo() {
  const canvasRef = _useRef(null), walk = _useRef(null);
  const [links, setLinks] = _useState(() => new Set(LINKS.map(([a, b]) => key(a, b))));
  const [d, setD] = _useState(0.85);
  const [trap, setTrap] = _useState(false);
  const [spam, setSpam] = _useState(false);
  const [step, setStep] = _useState(0);
  const [pick, setPick] = _useState(null);
  const [surf, setSurf] = _useState(false);
  const [running, setRunning] = _useState(false);
  const [, tick] = _useState(0);
  const n = spam ? 14 : 10, out = _useMemo(() => { const o = Array.from({ length: n }, () => []); for (const l of links) { const [a, b] = l.split(">").map(Number); if (!(trap && (a === 2 || a === 3))) o[a].push(b); } if (trap) { o[2] = [3]; o[3] = [2]; } if (spam) for (let k = 10; k < 14; k++) o[k] = [6]; return o; }, [links, trap, spam, n]), hist = _useMemo(() => { const h = [new Array(n).fill(1 / n)], ch = []; for (let i = 0; i < 100; i++) { const v = pass(h[i], out, d); ch.push(v.reduce((s, x, k) => s + Math.abs(x - h[i][k]), 0)); h.push(v); } return { h, ch }; }, [out, d, n]);
  const at = Math.min(step, 100), rank = hist.h[at], best = rank.indexOf(Math.max(...rank)), done = hist.ch.findIndex((v) => v < 0.001), change = at ? hist.ch[at - 1] : 1, inn = (k) => out.reduce((s, o) => s + (o.includes(k) ? 1 : 0), 0), name = (k) => (k < 10 ? NAMES[k] : "fake");
  const stamp = d + "/" + trap + "/" + spam + "/" + [...links].join(); if (!walk.current || walk.current.stamp !== stamp) walk.current = { stamp, r: window.repeatableRandom(3), at: 0, from: 0, u: 1, seen: new Array(n).fill(0), n: 0 };
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (at < 100 && (at === 0 || hist.ch[at - 1] > 0.001)) setStep(at + 1); else setRunning(false); }, 380); return () => clearTimeout(t); }, [running, at, hist]);
  _useEffect(() => { if (!surf) return; let raf; const due = window.makePacer(), loop = (t) => { const s = walk.current; for (let i = Math.min(12, due(t, 90)); i > 0; i--) { s.from = s.at; const o = out[s.at]; s.jump = !(o.length && s.r() < d); s.at = s.jump ? (s.r() * n) | 0 : o[(s.r() * o.length) | 0]; s.seen[s.at]++; s.n++; } tick((v) => v + 1); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [surf, out, d, n]);

  const place = (k) => (k < 10 ? PLACE[k] : [[14, 286], [22, 372], [70, 424], [128, 340]][k - 10]), size = (k) => (k < 10 ? 9 : 5) + 46 * Math.sqrt(rank[k]);
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); };
    write(pick === null ? "CLICK TWO PAGES TO ADD OR REMOVE A LINK" : `LINK FROM ${NAMES[pick]} TO WHICH PAGE?`, 0, 11, pick === null ? undefined : AMBER); out.forEach((o, i) => o.forEach((j) => { const [x1, y1] = place(i), [x2, y2] = place(j), l = Math.hypot(x2 - x1, y2 - y1) || 1, u = (x2 - x1) / l, v = (y2 - y1) / l, both = out[j].includes(i) ? 5 : 0, ax = x1 + u * size(i) - v * both, ay = y1 + v * size(i) + u * both, bx = x2 - u * (size(j) + 2) - v * both, by = y2 - v * (size(j) + 2) + u * both; ctx.strokeStyle = ctx.fillStyle = trap && (i === 2 || i === 3) ? RED : i > 9 ? "rgba(248,113,113,0.6)" : "rgba(148,163,184,0.55)"; ctx.lineWidth = 0.8 + 14 * rank[i] / o.length; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx - u * 6, by - v * 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - u * 9 - v * 4.5, by - v * 9 + u * 4.5); ctx.lineTo(bx - u * 9 + v * 4.5, by - v * 9 - u * 4.5); ctx.fill(); }));
    const col = (k) => (k > 9 ? "#7f1d1d" : k === best && at ? GREEN : trap && (k === 2 || k === 3) ? RED : BLUE); for (let k = 0; k < n; k++) { const [x, y] = place(k); ctx.fillStyle = col(k); ctx.beginPath(); ctx.arc(x, y, size(k), 0, 7); ctx.fill(); if (k === pick) { ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke(); } if (k < 10) write(NAMES[k], x, y + 4, "#0b1020", "700 12px JetBrains Mono, monospace", "center"); } if (surf) { const [x, y] = place(walk.current.at); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, size(walk.current.at) + 5, 0, 7); ctx.stroke(); }
    const x0 = 440, s = walk.current, top = Math.max(0.3, ...rank); write("VALUE OF EACH PAGE", x0, 11); write("links in", W, 11, undefined, undefined, "right"); const order = Array.from({ length: n }, (_, k) => k).filter((k) => k < 10); order.forEach((k, i) => { const y = 20 + i * 23, w = 170; write(name(k), x0, y + 12, "#e2e8f0", "600 11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.08)"; ctx.fillRect(x0 + 16, y, w, 16); ctx.fillStyle = col(k); ctx.fillRect(x0 + 16, y, w * rank[k] / top, 16); if (s.n > 20) { const q = x0 + 16 + w * Math.min(1, s.seen[k] / s.n / top); ctx.fillStyle = "#fff"; ctx.fillRect(q - 1.5, y - 2, 3, 20); } write((rank[k] * 100).toFixed(1) + "%", x0 + 236, y + 12, "#e2e8f0", "10px JetBrains Mono, monospace", "right"); write(inn(k), W, y + 12, undefined, "10px JetBrains Mono, monospace", "right"); }); if (s.n > 20) write(`white marks: ${s.n.toLocaleString("en-US")} clicks of the surfer`, x0, 262, "#fff");
    write("CHANGE IN EACH STEP", x0, 290); const a = window.drawAxes(ctx, [x0 + 40, 302, W - 6, H - 26], { x: [0, 40], y: [-4, 0], xTicks: [0, 10, 20, 30, 40], yTicks: [-4, -2, 0], yFmt: (v) => (v ? "0." + "0".repeat(-v - 1) + "1" : "1"), xLabel: "steps" }); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.2; ctx.beginPath(); hist.ch.slice(0, 40).forEach((v, i) => ctx.lineTo(a.sx(i + 1), a.sy(Math.max(-4, Math.min(0, Math.log10(v + 1e-9)))))); ctx.stroke(); if (at && at <= 40) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(at), a.sy(Math.max(-4, Math.min(0, Math.log10(change + 1e-9)))), 4.5, 0, 7); ctx.fill(); }
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), k = PLACE.findIndex(([a, b], i) => Math.hypot(a - x, b - y) < size(i) + 6); if (k < 0) return setPick(null); if (pick === null) return setPick(k); if (k !== pick) { const s = new Set(links), q = key(pick, k); s.has(q) ? s.delete(q) : s.add(q); setLinks(s); } setPick(null); };
  const reset = () => { setRunning(false); setStep(0); setLinks(new Set(LINKS.map(([a, b]) => key(a, b)))); setPick(null); setSurf(false); walk.current = null; };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { if (!running && done >= 0 && at > done) setStep(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(at + 1); }}>STEP</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep(100); }}>TO THE END</DemoButton>
        <DemoButton onClick={reset} tone="violet">RESET</DemoButton>
      </div>
      <Toggle label="// SEND A SURFER" value={surf} onChange={setSurf} help="Clicks at random links. From time to time it opens a random page." />
      <Slider label="// FOLLOWS A LINK WITH CHANCE" min={0} max={1} step={0.05} value={d} onChange={setD} help="Otherwise it jumps to any page. The usual value is 0.85." />
      <Toggle label="// C AND D LINK ONLY TO EACH OTHER" value={trap} onChange={setTrap} tone="violet" />
      <Toggle label="// FOUR FAKE PAGES LINK TO G" value={spam} onChange={setSpam} tone="violet" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FIRST PLACE" value={at ? name(best) + ", " + Math.round(rank[best] * 100) + "%" : "—"} accent={GREEN} />
        <StatReadout label="VALUE OF G" value={(rank[6] * 100).toFixed(1) + "%"} accent={AMBER} />
        <StatReadout label="C AND D TOGETHER" value={Math.round((rank[2] + rank[3]) * 100) + "%"} accent={trap ? RED : BLUE} />
        <StatReadout label="STEPS UNTIL STABLE" value={done < 0 ? "more than 100" : done + 1} accent={AMBER} />
      </div>
      <Legend items={[{ color: GREEN, label: "first place" }, { color: BLUE, label: "other pages" }, { color: RED, label: "trap or fake" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Which page is important? One that <b>important</b> pages link to. That sounds like a
        circle, but it can be computed: start with equal values, let every page pass its value
        on along its links, and repeat until nothing changes.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The result is the share of time a <b>random surfer</b> spends on each page.
        </DemoLI>
        <DemoLI>
          Not the number of links counts, but <b>who</b> links. And a page with many links gives
          each of them only a small part.
        </DemoLI>
        <DemoLI>
          The surfer sometimes jumps to <b>any</b> page. Without this, two pages that link only to
          each other would swallow everything.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This idea made Google great. It works wherever things point at each other: scientific
        papers, roads, proteins, or the documents in a search index.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        PageRank launched Google and remains the template for link-based importance:
        citation ranking, recommendation, fraud and spam detection, and graph-based
        keyword/sentence extraction (TextRank). It's an{" "}
        <b>eigenvector</b> computation, the dominant eigenvector of the damped transition
        matrix, solved by power iteration, the same engine behind{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pca/`} style={{ color: "#a855f7" }}>PCA</a>{" "}
        and spectral methods.
      </DemoP>
      <DemoP>
        At heart it's a <a href={`${window.__DM_BASE || "../../"}visualize/markov/`} style={{ color: "#a855f7" }}>Markov
        chain</a>'s stationary distribution, with the teleport making the chain
        ergodic so a unique limit exists. The "rank flows along edges and pools at
        well-connected nodes" intuition is also the message-passing idea behind a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gnn/`} style={{ color: "#a855f7" }}>graph
        neural network</a> and the label-spreading in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/label-propagation/`} style={{ color: "#a855f7" }}>label
        propagation</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="PageRank"
      subtitle="A page is important if important pages link to it."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The size of a circle is the value of the page. An arrow is a link, and its thickness shows how much value flows. The bars list all pages, and the white marks show how often a random surfer was there. Click two pages to add or remove a link.",
  tries: [
    { ask: "Do links alone decide?",
      set: {  }, do: ["RESET", "TO THE END"], after: 500, check: ["FIRST PLACE has J"],
      see: "G has only one incoming link and gets 13%. C also has one and gets 7.5%.",
      why: "What counts is who links, and to how many others. F is strong and gives G everything. B splits its value between two pages." },
    { ask: "What if two pages link only to each other?",
      set: { "// C AND D LINK ONLY TO EACH OTHER": true, "// FOLLOWS A LINK WITH CHANCE": 1 }, do: ["RESET", "TO THE END"], after: 500, check: ["C AND D TOGETHER > 95"],
      see: "They swallow everything. All other pages end at 0%. Set the chance to 0.85, and the others come back.",
      why: "A surfer who follows only links never gets out of there. The random jump opens a way out." },
    { ask: "Can one cheat?",
      set: { "// FOUR FAKE PAGES LINK TO G": true }, do: ["RESET", "TO THE END"], after: 500, check: ["VALUE OF G > 14"],
      see: "G rises from 13% to 15%, although no real page has changed.",
      why: "Every page gets a small value from the random jump, the fake ones too, and they pass it on to G. Search engines therefore look for such link farms." },
  ],
  math: [String.raw`r_j = \frac{1-d}{N} + d \sum_{i \to j} \frac{r_i}{\text{out}(i)}`, "r is the value of a page, N the number of pages, out(i) the number of links on page i, and d the chance to follow a link. The formula is repeated until r stays the same."],
  trap: "Forgetting pages without any link. Their value would vanish in every step. The usual repair: treat them as if they linked to all pages.",
  say: "PageRank is the stationary distribution of a random walk with restarts. The restart makes the Markov chain irreducible and aperiodic, so a unique solution exists, and power iteration converges at a rate of about d per step. Personalized PageRank restarts at chosen nodes and measures closeness to them.",
};

window.mountDemo(<PageRankDemo />);
