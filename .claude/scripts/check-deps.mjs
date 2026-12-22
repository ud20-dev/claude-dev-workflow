#!/usr/bin/env node
// Known vulnerabilities in every dependency of this project, whatever the
// stack. Runs at each session start (.claude/settings.json) and on demand:
//
//   node .claude/scripts/check-deps.mjs            cached for 6 h
//   node .claude/scripts/check-deps.mjs --fresh    check again now
//   node .claude/scripts/check-deps.mjs --session  used by the hook: prints the
//     last result at once, refreshes it in the background when it is stale.
//     Never makes a session wait for the network.
//
// Reads the lock files (npm, pnpm, yarn, Go, Cargo, Poetry, uv, pip, Composer,
// Bundler) and asks https://osv.dev, the public database behind npm audit,
// govulncheck and Dependabot. Only package names and versions are sent. Never
// changes a file. A vulnerability reviewed and accepted is silenced by its id on
// a line of docs/SECURITY.md that says "Accepté" (or "Accepted"), with why.
// No dependency of its own: plain Node 18+.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const CACHE_DIR = join(homedir(), ".cache", "claude-dev-workflow");
const CACHE = join(CACHE_DIR, `${createHash("sha256").update(ROOT).digest("hex").slice(0, 16)}.json`);
const KEEP = 6 * 3600_000;
const SKIP = new Set(["node_modules", "vendor", "dist", "build", "out", "target", "worktrees", ".git", ".next", ".venv", "venv"]);

const uniq = (list) => [...new Map(list.filter(([n, v]) => n && v).map((x) => [x.join("@"), x])).values()];
const toml = (s) => s.split(/^\[\[package\]\]$/m).slice(1).map((b) => [b.match(/^name = "(.+)"/m)?.[1], b.match(/^version = "(.+)"/m)?.[1]]);

// file name -> [ecosystem, content -> [[name, version]]]
export const READERS = {
  "package-lock.json": ["npm", (s) => Object.entries(JSON.parse(s).packages ?? {}).filter(([p, x]) => p && !x.link).map(([p, x]) => [x.name ?? p.split("node_modules/").at(-1), x.version])],
  "pnpm-lock.yaml": ["npm", (s) => [...s.matchAll(/^ {2}['"]?\/?((?:@[^/@\s'"]+\/)?[^@\s'"(]+)@(\d[^\s'":(]*)/gm)].map((m) => [m[1], m[2]])],
  "yarn.lock": ["npm", (s) => s.split(/\n\n+/).map((b) => [b.match(/^"?((?:@[^/@\s"]+\/)?[^@\s"]+)@/m)?.[1], b.match(/^ {2}version:? "?([^"\s]+)"?/m)?.[1]])],
  "go.mod": ["Go", (s) => [...s.replace(/^(replace|exclude|retract)\s*(\([\s\S]*?\)|.*)$/gm, "").matchAll(/^\s*(?:require\s+)?([\w.-]+\.[a-z]+\/\S+)\s+v(\S+)/gm)].map((m) => [m[1], m[2]]).concat([["stdlib", s.match(/^toolchain go(\S+)/m)?.[1] ?? s.match(/^go (\d+\.\d+\.\d+)/m)?.[1]]])],
  "Cargo.lock": ["crates.io", toml],
  "poetry.lock": ["PyPI", toml],
  "uv.lock": ["PyPI", toml],
  "requirements.txt": ["PyPI", (s) => [...s.matchAll(/^([\w.-]+)(?:\[[^\]]*\])?==([^\s;#]+)/gm)].map((m) => [m[1], m[2]])],
  "composer.lock": ["Packagist", (s) => ["packages", "packages-dev"].flatMap((k) => JSON.parse(s)[k] ?? []).map((x) => [x.name, x.version.replace(/^v/, "")])],
  "Gemfile.lock": ["RubyGems", (s) => [...s.matchAll(/^ {4}([\w.-]+) \(([^)]+)\)$/gm)].map((m) => [m[1], m[2]])],
};

function lockFiles(dir, depth = 0) {
  if (depth > 4) return [];
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => (e.isDirectory() ? (SKIP.has(e.name) ? [] : lockFiles(join(dir, e.name), depth + 1)) : READERS[e.name] ? [join(dir, e.name)] : []));
}

// Slow or cut network: a second try, then say so instead of "nothing found".
async function osv(path, body) {
  for (let left = 1; ; left--) {
    try {
      const r = await fetch(`https://api.osv.dev/v1/${path}`, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`osv.dev: HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (!left) throw e;
    }
  }
}

const parts = (v) => v.split(/[.+-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : -1));
export const compare = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};
// Smallest published version above ours that contains the fix.
export function fixOf(vuln, name, version) {
  return vuln.affected?.filter((a) => a.package?.name === name).flatMap((a) => a.ranges ?? []).filter((r) => r.type !== "GIT").flatMap((r) => r.events).map((e) => e.fixed).filter((f) => f && compare(f, version) > 0).sort(compare)[0] ?? null;
}
const LEVEL = { CRITICAL: 0, HIGH: 1, MODERATE: 2, MEDIUM: 2, LOW: 3 };

function accepted(root) {
  try {
    return new Set(readFileSync(join(root, "docs", "SECURITY.md"), "utf8").split("\n").filter((l) => /accept(é|ed)/i.test(l)).flatMap((l) => l.match(/\b(?:GHSA|GO|CVE|PYSEC|RUSTSEC|MAL)-[\w-]+/g) ?? []));
  } catch {
    return new Set();
  }
}

export async function check(root = ROOT) {
  const files = [];
  for (const file of lockFiles(root)) {
    const name = file.split(/[\\/]/).at(-1);
    const [ecosystem, read] = READERS[name];
    const out = { file: relative(root, file), found: [] };
    files.push(out);
    try {
      const packages = uniq(read(readFileSync(file, "utf8")));
      out.count = packages.length;
      const hits = [];
      for (let i = 0; i < packages.length; i += 500) {
        const slice = packages.slice(i, i + 500);
        const { results } = await osv("querybatch", { queries: slice.map(([n, version]) => ({ package: { ecosystem, name: n }, version })) });
        results.forEach((r, k) => r.vulns?.forEach((v) => hits.push([slice[k], v.id])));
      }
      const details = new Map();
      const ids = [...new Set(hits.map(([, id]) => id))];
      for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map(async (id) => details.set(id, await osv(`vulns/${id}`))));
      for (const [[n, version], id] of hits) {
        const v = details.get(id);
        if (v.withdrawn) continue;
        out.found.push({ name: n, version, id, ids: [id, ...(v.aliases ?? [])], level: LEVEL[v.database_specific?.severity?.toUpperCase()] ?? 2, fix: fixOf(v, n, version), summary: v.summary ?? "" });
      }
    } catch (e) {
      out.error = e.message;
    }
  }
  return { date: Date.now(), files };
}

// Returns how many are left to deal with.
export function print(state, root = ROOT, title = "DEPENDENCIES") {
  const known = accepted(root);
  const before = state.files.flatMap((f) => f.found).length;
  state = { ...state, files: state.files.map((f) => ({ ...f, found: f.found.filter((x) => !x.ids.some((id) => known.has(id))) })) };
  const all = state.files.flatMap((f) => f.found);
  const silenced = before - all.length;
  const failed = state.files.filter((f) => f.error);
  const minutes = Math.round((Date.now() - state.date) / 60_000);
  if (!state.files.length) return 0;
  console.log(`${title} (checked ${minutes} min ago): ${all.length ? `${all.length} known vulnerabilities, ${all.filter((x) => x.level < 2).length} of them high or critical` : "no known vulnerability"}${silenced ? `, ${silenced} already reviewed and accepted in docs/SECURITY.md` : ""}${failed.length ? `. WARNING: ${failed.length} file(s) NOT checked, run again with --fresh` : ""}.`);
  for (const f of state.files) {
    if (f.error) console.log(`- ${f.file}: NOT CHECKED (${f.error})`);
    if (!f.found.length) continue;
    console.log(`- ${f.file} (${f.count} packages):`);
    const byPackage = Map.groupBy ? Map.groupBy(f.found, (x) => `${x.name} ${x.version}`) : f.found.reduce((m, x) => m.set(`${x.name} ${x.version}`, [...(m.get(`${x.name} ${x.version}`) ?? []), x]), new Map());
    for (const [name, list] of [...byPackage].sort((a, b) => Math.min(...a[1].map((x) => x.level)) - Math.min(...b[1].map((x) => x.level)))) {
      const worst = list.reduce((a, b) => (b.level < a.level ? b : a));
      const fixes = list.map((x) => x.fix).filter(Boolean).sort(compare);
      console.log(`    ${["critical", "high", "moderate", "low"][worst.level]}: ${name}${list.length > 1 ? `, ${list.length} vulnerabilities` : ""}. ${fixes.length ? `Fixed in ${fixes.at(-1)}` : "No fix yet"}. ${worst.id} ${worst.summary}`);
    }
  }
  if (all.length && title === "DEPENDENCIES") console.log('Before any other task: tell the user in one line, then follow docs/SECURITY.md > "Dépendances" (smallest version that fixes it, never a forced upgrade, run the tests).');
  return all.length + failed.length;
}

const args = process.argv.slice(2);
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let state = null;
  if (!args.includes("--fresh") && existsSync(CACHE)) {
    try {
      state = JSON.parse(readFileSync(CACHE, "utf8"));
    } catch {}
  }
  const stale = !state || Date.now() - state.date > KEEP;
  if (stale && args.includes("--session")) {
    if (lockFiles(ROOT).length) {
      spawn(process.execPath, [fileURLToPath(import.meta.url), "--fresh"], { cwd: ROOT, detached: true, stdio: "ignore", env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT } }).unref();
      console.log(`DEPENDENCIES: checking in the background. Read the result before finishing the first task: node .claude/scripts/check-deps.mjs${state ? ". Meanwhile, the previous one:" : ""}`);
    }
  } else if (stale) {
    state = await check();
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(CACHE, JSON.stringify(state));
  }
  if (state) print(state);
}
