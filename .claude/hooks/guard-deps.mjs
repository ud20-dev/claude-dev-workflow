#!/usr/bin/env node
// PreToolUse hook (Bash): looks at a package BEFORE it gets installed. Refuses
// (exit 2, the reason goes back to Claude) one that does not exist (typo, or a
// name made up by the AI, which attackers register), is deprecated, was created
// less than a month ago, or has a known vulnerability in the asked version.
// Covers npm, pnpm, yarn, bun, go get, pip, uv, poetry and cargo. A plain
// "npm ci" or "npm install" names nothing: nothing to check. No network: lets
// it through, the check at session start catches up.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MONTH = 30 * 24 * 3600_000;
const RULES = [
  ["npm", /(?:^|\s)(?:npm(?:@[\w.]+)?|pnpm|yarn|bun)\s+(?:i|install|add)\s+(.*)/, /^(@[\w.-]+\/)?[\w][\w.-]*(@[^\s/]+)?$/, "@"],
  ["Go", /(?:^|\s)go\s+get\s+(.*)/, /^[\w.-]+\.[a-z]+\/\S+$/, "@"],
  ["PyPI", /(?:^|\s)(?:pip3?|uv\s+pip)\s+install\s+(.*)|(?:^|\s)(?:poetry|uv)\s+add\s+(.*)/, /^[A-Za-z][\w.-]*(\[[^\]]*\])?(==\S+)?$/, "=="],
  ["crates.io", /(?:^|\s)cargo\s+add\s+(.*)/, /^[a-z][\w-]*(@\S+)?$/, "@"],
];

// The body of a heredoc is the content of a file being written, not commands,
// unless a shell reads it.
const withoutFileContents = (command) => command.replace(/^(.*)<<-?\s*(['"]?)(\w+)\2(.*)\n[\s\S]*?\n\s*\3$/gm, (all, before, _q, _word, after) => (/(^|[\s;|&/])(ba|z|da|k)?sh\b[^|]*$/.test(before) || /\|\s*\S*(ba|z|da|k)?sh\b/.test(after) ? all : before + after));

export function packages(command) {
  const out = [];
  for (const part of withoutFileContents(command).split(/&&|\|\||[;|\n]/)) {
    for (const [ecosystem, verb, name, sep] of RULES) {
      const args = part.match(verb)?.slice(1).find(Boolean);
      if (!args) continue;
      const words = args.replace(/["']/g, "").split(/\s+/);
      words.forEach((w, i) => {
        // "-r requirements.txt", "--registry url": the value is not a package.
        if (w.startsWith("-") || /^(-r|-c|-e|--requirement|--registry|--index-url|--prefix|--filter|--features|-F)$/.test(words[i - 1] ?? "") || !name.test(w)) return;
        const at = w.indexOf(sep, 1);
        out.push({ ecosystem, name: (at > 0 ? w.slice(0, at) : w).replace(/\[.*\]$/, ""), wanted: at > 0 ? w.slice(at + sep.length) : null });
      });
    }
  }
  return out;
}

async function get(url, options) {
  const r = await fetch(url, { headers: { "User-Agent": "claude-dev-workflow" }, ...options, signal: AbortSignal.timeout(8000) });
  return { missing: r.status === 404 || r.status === 410, data: r.ok ? await r.json() : null };
}
const encodeGo = (s) => s.replace(/[A-Z]/g, (c) => `!${c.toLowerCase()}`);

// -> { missing } or { version, created, deprecated }
const REGISTRY = {
  async npm({ name, wanted }) {
    const { missing, data } = await get(`https://registry.npmjs.org/${name.replace("/", "%2F")}`);
    if (!data) return { missing };
    const tags = data["dist-tags"] ?? {};
    const range = wanted?.replace(/^[\^~]/, "");
    const version = tags[wanted ?? "latest"] ?? (data.versions?.[range] ? range : tags.latest);
    return { version, created: data.time?.created, deprecated: data.versions?.[version]?.deprecated };
  },
  async Go({ name, wanted }) {
    const path = encodeGo(name);
    const { data } = await get(`https://proxy.golang.org/${path}/${wanted && wanted !== "latest" ? `@v/${wanted}.info` : "@latest"}`);
    // A private module is unknown to the public proxy: not "missing".
    return data ? { version: data.Version.replace(/^v/, "") } : {};
  },
  async PyPI({ name, wanted }) {
    const { missing, data } = await get(`https://pypi.org/pypi/${name}/json`);
    if (!data) return { missing };
    const dates = Object.values(data.releases ?? {}).flat().map((f) => f.upload_time_iso_8601).sort();
    return { version: wanted ?? data.info.version, created: dates[0], deprecated: data.info.yanked ? data.info.yanked_reason || "yanked" : null };
  },
  async "crates.io"({ name, wanted }) {
    const { missing, data } = await get(`https://crates.io/api/v1/crates/${name}`);
    return data ? { version: wanted ?? data.crate.max_stable_version, created: data.crate.created_at } : { missing };
  },
};

export async function inspect(p) {
  const info = await REGISTRY[p.ecosystem](p);
  if (info.missing) return [`${p.name} does not exist on ${p.ecosystem}: a typo, or a made-up name.`];
  if (!info.version) return [];
  const reasons = [];
  const label = `${p.name} ${info.version}`;
  if (info.deprecated) reasons.push(`${label} is deprecated: ${info.deprecated}`);
  if (info.created && Date.now() - Date.parse(info.created) < MONTH) reasons.push(`${p.name} is less than a month old (${info.created.slice(0, 10)}).`);
  const { data } = await get("https://api.osv.dev/v1/query", { method: "POST", body: JSON.stringify({ package: { ecosystem: p.ecosystem, name: p.name }, version: info.version }) });
  const vulns = data?.vulns ?? [];
  if (vulns.length) reasons.push(`${label} has ${vulns.length} known vulnerabilities: ${vulns.slice(0, 3).map((v) => `${v.id} ${v.summary ?? ""}`.trim()).join("; ")}${vulns.length > 3 ? "; ..." : ""}`);
  return reasons;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  let command = "";
  try {
    command = JSON.parse(input).tool_input?.command ?? "";
  } catch {}
  const list = packages(command);
  const reasons = (await Promise.all(list.map((p) => inspect(p).catch(() => [])))).flat();
  if (reasons.length) {
    console.error(`Dependency guard: install refused.\n- ${reasons.join("\n- ")}\nPick another version or another package, and never work around this check. If it is really wanted, the user runs the command in their own terminal.`);
    process.exit(2);
  }
  if (list.length) console.log(`Dependency guard: ${list.map((p) => p.name).join(", ")} checked. Tell the user a dependency was added, and note it in docs/STACK.md.`);
}
