// demos/spectral-clustering.jsx — clustering by the graph Laplacian's eigenvectors.
//
// k-means can only carve convex blobs; it fails on rings and crescents. Spectral
// clustering instead builds a similarity GRAPH (RBF weights W_ij), forms the
// normalized Laplacian, and clusters in the space of its smallest eigenvectors:
//   W_ij = exp(−‖x_i−x_j‖²/2σ²),  M = D^{−1/2} W D^{−1/2}
// the top-k eigenvectors of M (smallest eigenvalues of L = I−M) give each point a
// few coordinates where connected components pull apart; row-normalize and run
// k-means THERE (Ng–Jordan–Weiss). Connectivity, not distance, defines a cluster —
// so two interlocking shapes separate cleanly. Flip to plain k-means to watch it fail.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, Toggle, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 400;
const PAL = ["#60a5fa", "#a855f7", "#34d399", "#fbbf24", "#f87171"];

function SpectralClusteringDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [dataset, setDataset] = _useState("circles");
  const [method, setMethod] = _useState("spectral");
  const [sigma, setSigma] = _useState(0.06);
  const [K, setK] = _useState(2);
  const [seed, setSeed] = _useState(1);
  const [showEdges, setShowEdges] = _useState(true);
  const [, setTick] = _useState(0);
  const ref = _useRef(null);

  function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const d2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const t = a[i] - b[i]; s += t * t; } return s; };

  // The generators add the shapes one after another, so the index gives the true group.
  const truth = (i) => (dataset === "blobs" ? Math.floor(i / 34) : Math.floor(i / 50));
  // Share of points in the right group, under the best way of pairing cluster names with groups.
  function agreement(asn) {
    const G = dataset === "blobs" ? 3 : 2, m = Array.from({ length: K }, () => new Array(G).fill(0)); asn.forEach((c, i) => m[c][truth(i)]++);
    const best = (c, used) => (c === K ? 0 : Math.max(best(c + 1, used), ...m[c].map((v, g) => (used.includes(g) ? 0 : v + best(c + 1, [...used, g])))));
    return best(0, []) / asn.length;
  }
  function gen(r) {
    const pts = [];
    if (dataset === "circles") {
      const n = 50;
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * (i + r()) / n; pts.push([0.5 + 0.16 * Math.cos(a) + 0.02 * randn(r), 0.5 + 0.16 * Math.sin(a) + 0.02 * randn(r)]); }
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * (i + r()) / n; pts.push([0.5 + 0.4 * Math.cos(a) + 0.02 * randn(r), 0.5 + 0.4 * Math.sin(a) + 0.02 * randn(r)]); }
    } else if (dataset === "moons") {
      const n = 50;
      for (let i = 0; i < n; i++) { const t = Math.PI * (i + r()) / n; pts.push([0.32 + 0.28 * Math.cos(t) + 0.02 * randn(r), 0.48 + 0.28 * Math.sin(t) + 0.02 * randn(r)]); }
      for (let i = 0; i < n; i++) { const t = Math.PI * (i + r()) / n; pts.push([0.68 - 0.28 * Math.cos(t) + 0.02 * randn(r), 0.52 - 0.28 * Math.sin(t) + 0.02 * randn(r)]); }
    } else { // blobs
      const ctr = [[0.3, 0.35], [0.7, 0.4], [0.5, 0.72]];
      for (let c = 0; c < 3; c++) for (let i = 0; i < 34; i++) pts.push([ctr[c][0] + 0.07 * randn(r), ctr[c][1] + 0.07 * randn(r)]);
    }
    return pts;
  }

  // top-k eigenvectors of symmetric M via power iteration + deflation. Stops when the vector
  // stops turning; near-connected clusters have eigenvalues close to 1 and need hundreds of
  // steps, which the original fixed 120 did not give them.
  function topEig(M, k, r, iters) {
    const N = M.length, vecs = [];
    for (let e = 0; e < k; e++) {
      let v = Array.from({ length: N }, () => r() - 0.5);
      for (let it = 0; it < iters; it++) {
        // Mv
        let mv = new Array(N).fill(0);
        for (let i = 0; i < N; i++) { let s = 0; const Mi = M[i]; for (let j = 0; j < N; j++) s += Mi[j] * v[j]; mv[i] = s; }
        // deflate against previous eigvecs
        for (const u of vecs) { let dot = 0; for (let i = 0; i < N; i++) dot += mv[i] * u[i]; for (let i = 0; i < N; i++) mv[i] -= dot * u[i]; }
        let nrm = Math.sqrt(mv.reduce((a, x) => a + x * x, 0)) || 1e-9;
        const next = mv.map(x => x / nrm);
        let turn = 0; for (let i = 0; i < N; i++) turn += Math.abs(next[i] - v[i]);
        v = next;
        if (turn < 1e-7) break;
      }
      vecs.push(v);
    }
    return vecs; // each length N
  }

  function kmeans(P, k, r, iters) {
    const N = P.length, dim = P[0].length;
    const cs = [P[Math.floor(r() * N)].slice()];
    while (cs.length < k) {
      const dd = P.map(p => Math.min(...cs.map(c => d2(p, c))));
      let tot = dd.reduce((a, b) => a + b, 0) || 1, t = r() * tot, idx = 0;
      for (let i = 0; i < N; i++) { t -= dd[i]; if (t <= 0) { idx = i; break; } }
      cs.push(P[idx].slice());
    }
    let asn = new Array(N).fill(0);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < N; i++) { let best = 0, bd = Infinity; for (let c = 0; c < k; c++) { const dist = d2(P[i], cs[c]); if (dist < bd) { bd = dist; best = c; } } asn[i] = best; }
      const sx = Array.from({ length: k }, () => new Array(dim).fill(0)), cnt = new Array(k).fill(0);
      for (let i = 0; i < N; i++) { cnt[asn[i]]++; for (let d = 0; d < dim; d++) sx[asn[i]][d] += P[i][d]; }
      for (let c = 0; c < k; c++) if (cnt[c]) for (let d = 0; d < dim; d++) cs[c][d] = sx[c][d] / cnt[c];
    }
    return asn;
  }

  function build() {
    const r = rng(seed * 92821 + (dataset === "circles" ? 1 : dataset === "moons" ? 2 : 3));
    const pts = gen(r);
    const N = pts.length;
    // similarity graph
    const Wm = Array.from({ length: N }, () => new Array(N).fill(0));
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const w = Math.exp(-d2(pts[i], pts[j]) / (2 * sigma * sigma)); Wm[i][j] = w; Wm[j][i] = w; }
    const deg = Wm.map(row => row.reduce((a, b) => a + b, 0));
    let asn, view = pts;
    if (method === "kmeans") {
      asn = kmeans(pts, K, rng(777), 25);
    } else {
      // M = D^-1/2 W D^-1/2
      const M = Array.from({ length: N }, () => new Array(N).fill(0));
      // Adding the identity shifts every eigenvalue from [-1, 1] to [0, 2] without moving the
      // vectors, so the largest in magnitude is also the largest.
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) M[i][j] = Wm[i][j] / Math.sqrt((deg[i] || 1e-9) * (deg[j] || 1e-9)) + (i === j ? 1 : 0);
      const vecs = topEig(M, K, rng(4242), 1500);            // K top eigenvectors (length N each)
      // embedding rows, normalized
      const emb = [];
      for (let i = 0; i < N; i++) { const row = vecs.map(v => v[i]); const nrm = Math.sqrt(row.reduce((a, x) => a + x * x, 0)) || 1e-9; emb.push(row.map(x => x / nrm)); }
      asn = kmeans(emb, K, rng(777), 25); view = emb;
    }
    ref.current = { pts, Wm, deg, asn, view, score: agreement(asn) };
  }
  _useEffect(() => { build(); setTick(t => t + 1); /* eslint-disable-next-line */ }, [dataset, method, sigma, K, seed]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    const st = ref.current; if (!st) return;
    const pad = 36, plot = H - 40;
    const PX = (x) => 18 + x * 340;
    const PY = (y) => 36 + y * 340;

    ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1";
    ctx.fillText(method === "spectral" ? "THE POINTS AND THEIR SIMILARITY GRAPH" : "THE POINTS", 18, 20);

    // edges (strongest few per node)
    if (showEdges && method === "spectral") {
      ctx.lineWidth = 1;
      for (let i = 0; i < st.pts.length; i++) {
        const order = st.Wm[i].map((w, j) => [w, j]).sort((a, b) => b[0] - a[0]).slice(0, 3);
        for (const [w, j] of order) {
          if (w < 0.05) continue;
          ctx.strokeStyle = `rgba(148,163,184,${Math.min(0.35, w * 0.4)})`;
          ctx.beginPath(); ctx.moveTo(PX(st.pts[i][0]), PY(st.pts[i][1])); ctx.lineTo(PX(st.pts[j][0]), PY(st.pts[j][1])); ctx.stroke();
        }
      }
    }
    // points
    st.pts.forEach((p, i) => { ctx.fillStyle = PAL[st.asn[i] % PAL.length]; ctx.beginPath(); ctx.arc(PX(p[0]), PY(p[1]), 4, 0, 7); ctx.fill(); });

    // the space k-means works in: the plane itself, or two eigenvectors of the graph
    const bx = 400, bw = 284, by = 64; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1";
    ctx.fillText(method === "spectral" ? "THE SAME POINTS IN GRAPH COORDINATES" : "WHAT K-MEANS SEES: THE SAME PICTURE", bx, by - 12);
    ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, bw);
    const lo = method === "spectral" ? -1.15 : 0, hi = method === "spectral" ? 1.15 : 1, r = rng(5);
    st.view.forEach((p, i) => { const j = method === "spectral" ? 5 : 0; ctx.fillStyle = PAL[st.asn[i] % PAL.length] + "bb"; ctx.beginPath(); ctx.arc(bx + (p[0] - lo) / (hi - lo) * bw + (r() - 0.5) * j, by + (p[1] - lo) / (hi - lo) * bw + (r() - 0.5) * j, 3.5, 0, 7); ctx.fill(); });
    ctx.fillStyle = "#94a3b8"; ctx.fillText(method === "spectral" ? "k-means runs here, where each shape is one small clump" : "it draws straight borders between centers", bx, by + bw + 16);
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// METHOD" value={method} onChange={setMethod}
        options={[{ value: "spectral", label: "Spectral" }, { value: "kmeans", label: "k-means" }]}
        help="Spectral clusters in the Laplacian eigenvector space (connectivity-based). k-means clusters the raw coordinates (distance-based). On rings and moons, watch k-means cut straight through a shape while spectral keeps each shape whole." />
      <SegmentedControl label="// DATASET" value={dataset} onChange={setDataset}
        options={[{ value: "circles", label: "Rings" }, { value: "moons", label: "Moons" }, { value: "blobs", label: "Blobs" }]}
        help="Rings and Moons are non-convex, the classic cases k-means cannot separate. Blobs are convex, where both methods agree." />
      <Slider label="// RBF WIDTH σ" min={0.04} max={0.3} step={0.01} value={sigma} onChange={setSigma}
        help="Bandwidth of the similarity kernel, meaning how close two points must be to be 'connected'. Too small fragments the graph into many pieces; too large links everything into one. The key spectral knob." />
      <Slider label="// CLUSTERS K" min={2} max={4} step={1} value={K} onChange={setK}
        help="Number of clusters, and the number of bottom Laplacian eigenvectors used as the embedding. Set it to the number of shapes you see." />
      <DemoButton onClick={() => setSeed(s => s + 1)} primary>RESAMPLE</DemoButton>
      <Toggle label="// SHOW THE GRAPH" checked={showEdges} onChange={setShowEdges}
        help="The strongest links of the similarity graph. Spectral clustering cuts where links are few and weak." />
      <StatReadout label="MATCHES THE TRUE GROUPS" value={ref.current ? (ref.current.score * 100).toFixed(0) + "%" : "-"} accent="#34d399" />
      <Legend items={[
        { color: "#60a5fa", label: "cluster 1" },
        { color: "#a855f7", label: "cluster 2" },
        { color: "#34d399", label: "cluster 3" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Start on RINGS with METHOD = k-means. It draws a straight split right through
        the two circles, because k-means only knows Euclidean distance and the inner
        ring's far side is "closer" to the outer ring than to itself. Switch to
        SPECTRAL and the two rings come apart cleanly.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Build a graph where each point links to its near neighbors, the faint edges.
        </DemoLI>
        <DemoLI>
          Cluster using the smallest eigenvectors of the graph Laplacian, coordinates
          in which connected regions collapse to the same spot.
        </DemoLI>
        <DemoLI>
          Connectivity, not raw distance, now defines a cluster.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The RBF width σ is the whole game. Too small and the graph shatters into
        disconnected fragments, giving spurious clusters. Too large and every point
        links to every other, blurring the shapes into one. There is a sweet band where
        the graph has exactly K well-connected pieces and the eigenvectors snap them
        apart. Choose <b>BLOBS</b> and both methods agree, which is the point: the
        advantage of spectral clustering is precisely the non-convex shapes that defeat
        centroid methods.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Spectral clustering connects linear algebra to geometry: the eigenvectors of
        the graph Laplacian are a relaxation of the normalized-cut graph-partitioning
        objective, and the same Laplacian spectrum underlies Laplacian eigenmaps,
        manifold learning, and image segmentation. It's the connectivity-based
        complement to centroid methods like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kmeans/`} style={{ color: "#a855f7" }}>k-means</a> and
        density methods like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dbscan/`} style={{ color: "#a855f7" }}>DBSCAN</a>,
        and the eigenvector embedding is a cousin of the dimensionality reduction in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pca/`} style={{ color: "#a855f7" }}>PCA</a> and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/tsne/`} style={{ color: "#a855f7" }}>t-SNE</a>.
      </DemoP>
      <DemoP>
        Caveats: it needs the number of clusters K up front (though the eigenvalue
        gap hints at it), and it's sensitive to the similarity graph, the σ here or the choice of k-NN graph. Exact eigendecomposition is O(n³), so large datasets
        need sparse graphs and iterative eigensolvers (this demo uses a small power-
        iteration). And the final step is still k-means in eigenvector space, so it
        inherits k-means' initialization sensitivity there.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Spectral Clustering"
      subtitle="Two rings that k-means cannot separate become easy once you cluster by connection instead of distance."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: the points and the links between similar ones. Right: the same points in the coordinates that the graph produces. k-means runs on the right picture and the colors carry over to the left.",
  tries: [
    { ask: "Two rings. What does plain k-means do?",
      set: { "// METHOD": "k-means" }, do: [], after: 600, check: ["MATCHES THE TRUE GROUPS < 70%"],
      see: "It cuts both rings in half. That is about as good as guessing.",
      why: "It assigns each point to the nearest center, and that always gives straight borders." },
    { ask: "Use the graph instead.",
      set: { "// METHOD": "Spectral" }, do: [], after: 1200, check: ["MATCHES THE TRUE GROUPS > 98%"],
      see: "Perfect. In the right picture each ring has shrunk to one small clump.",
      why: "Points that are connected get almost the same coordinates, however far apart they are. After that, k-means has an easy job." },
    { ask: "Make the links reach much further: σ = 0.2.",
      set: { "// METHOD": "Spectral", "// RBF WIDTH σ": 0.2 }, do: [], after: 1200, check: ["MATCHES THE TRUE GROUPS < 80%"],
      see: "It fails like k-means does.",
      why: "The rings are 0.24 apart. With wide links they are tied together everywhere, and the graph no longer shows where one ends." },
  ],
  math: [String.raw`L_{\text{sym}}=I-D^{-1/2}WD^{-1/2}`, "W holds the similarities, D the total for each point. The eigenvectors with the smallest eigenvalues change little along strong links."],
  trap: "Forgetting the cost. The full similarity matrix has n² entries and its eigenvectors cost up to n³. Use a sparse neighbor graph and an iterative solver.",
  say: "Spectral clustering builds a similarity graph, takes the lowest eigenvectors of its Laplacian and runs k-means there. It is a relaxed way of finding a cheap cut through the graph. It finds shapes that k-means cannot, and its weak point is choosing the similarity width.",
};

window.mountDemo(<SpectralClusteringDemo />);
