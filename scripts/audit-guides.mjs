#!/usr/bin/env node
// audit-guides.mjs - is every demo's and game's GUIDE complete, and can its text be trusted to read well?
//
// The GUIDE constant is what the page says around the figure: what to look at, three experiments
// that set the controls themselves, the formula, the common mistake and an interview answer.
//
// This check reads the text only. Whether an experiment still SHOWS what it claims needs a browser:
// `npm run sweep -- --guides` runs all of them. Run that after changing a demo or one of its labels.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const bad = [];
const BRITISH = /\b(?:\w*(?:colour|neighbour|behaviour|favour)\w*|centre[sd]?|modell(?:ed|ing)|labell(?:ed|ing)|grey|learnt|whilst|defence|(?:optim|minim|maxim|general|normal|real|initial|regular|recogn|random|token|visual|summar|penal|quant)is(?:e[sdr]?|ing|ation))\b/i;
const norm = (s) => String(s).replace(/^[\s/]+/, "").replace(/\s+/g, " ").trim().toLowerCase();
let experiments = 0, files = 0;

for (const dir of ["demos", "games"]) for (const f of readdirSync(join(ROOT, dir))) {
  if (!f.endsWith(".jsx")) continue;
  files++;
  const at = `${dir}/${f}`, src = readFileSync(join(ROOT, at), "utf8"), say = (m) => bad.push(`${at}: ${m}`);
  const found = /^const GUIDE = (\{[\s\S]*?^\});$/m.exec(src);
  if (!found) { say("no GUIDE constant at the start of a line"); continue; }
  if (!/guide=\{GUIDE\}/.test(src)) say("GUIDE is written but not passed on (guide={GUIDE})");
  let g; try { g = new Function(`return (${found[1]})`)(); } catch (e) { say("GUIDE does not parse: " + e.message); continue; }

  for (const k of ["read", "trap", "say"]) if ([].concat(g[k] || []).join(" ").length < 40) say(`"${k}" is missing or too short`);
  if (Array.isArray(g.read) && g.read.length > 3) say(`"read" has ${g.read.length} points, 3 at most`);
  if (!Array.isArray(g.math) || g.math.length !== 2 || !g.math.every((x) => typeof x === "string" && x)) say(`"math" needs [formula, meaning]`);
  if (!Array.isArray(g.tries) || g.tries.length < 3 || g.tries.length > 4) say(`needs 3 experiments (4 at most), has ${(g.tries || []).length}`);
  (g.tries || []).forEach((t, i) => {
    experiments++;
    const n = `experiment ${i + 1}`;
    for (const k of ["ask", "see", "why"]) if (typeof t[k] !== "string" || !t[k]) say(`${n}: no "${k}"`);
    if (!t.set && !t.do) say(`${n}: changes nothing (no "set" and no "do")`);
    // Without a check nothing notices when the demo stops doing what the text says.
    const checks = [].concat(t.check || []);
    if (!checks.length) say(`${n}: no "check"`);
    for (const c of checks) if (!/^(.+) (<=|>=|<|>|=|has) (.+)$/.test(c)) say(`${n}: cannot read the check "${c}"`);
    // A setting whose label is nowhere in the file cannot be found on the page. Labels built from
    // parts are only caught in the browser, so look for the first word as well.
    for (const label of Object.keys(t.set || {})) if (!norm(src.replace(found[0], "")).includes(norm(label)) && !norm(src.replace(found[0], "")).includes(norm(label).split(" ")[0])) say(`${n}: no control called "${label}"`);
  });

  const text = [].concat(g.read, g.trap, g.say, (g.math || [])[1], (g.tries || []).flatMap((t) => [t.ask, t.see, t.why])).filter((x) => typeof x === "string");
  for (const t of text) {
    if (/[a-z)] [-—–] [a-z(]/i.test(t)) say(`dash used as punctuation: ${t.slice(0, 70)}`);
    if (BRITISH.test(t)) say(`British spelling "${BRITISH.exec(t)[0]}": ${t.slice(0, 60)}`);
  }
}

if (process.argv.includes("--plant")) {   // CONTROL: the check must be able to fail
  const s = "Smooth it - then look at the colour.";
  if (!/[a-z)] [-—–] [a-z(]/i.test(s) || !BRITISH.test(s)) { console.log("CONTROL FAILED"); process.exit(1); }
  console.log("CONTROL OK");
}
for (const b of bad.slice(0, 60)) console.log("  ! " + b);
if (bad.length > 60) console.log(`  … ${bad.length - 60} more`);
console.log(`\nguides: ${files} files · ${experiments} experiments · ${bad.length} problems`);
if (bad.length) { console.log("FAIL"); process.exit(1); }
console.log("OK - every demo and game has a complete guide. `npm run sweep -- --guides` tests what they claim.");
