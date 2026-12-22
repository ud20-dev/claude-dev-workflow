// node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";

import { packages } from "../.claude/hooks/guard-deps.mjs";
import { compare, fixOf, READERS } from "../.claude/scripts/check-deps.mjs";

const read = (file, text) => READERS[file][1](text).filter(([n, v]) => n && v);

test("lock files", () => {
  assert.deepEqual(read("package-lock.json", JSON.stringify({ packages: { "": { version: "1.0.0" }, "node_modules/a": { version: "1.2.3" }, "node_modules/a/node_modules/@s/b": { version: "2.0.0" }, "node_modules/w": { link: true } } })), [["a", "1.2.3"], ["@s/b", "2.0.0"]]);
  assert.deepEqual(read("pnpm-lock.yaml", "packages:\n\n  '@s/b@2.0.0':\n    resolution: {}\n\n  a@1.2.3(react@19.0.0):\n    dev: true\n\n  /old@0.1.0:\n    dev: true\n"), [["@s/b", "2.0.0"], ["a", "1.2.3"], ["old", "0.1.0"]]);
  assert.deepEqual(read("yarn.lock", '# yarn lockfile v1\n\n"@s/b@^2.0.0":\n  version "2.0.1"\n\na@^1.0.0, a@^1.2.0:\n  version "1.2.3"\n'), [["@s/b", "2.0.1"], ["a", "1.2.3"]]);
  assert.deepEqual(read("go.mod", "module github.com/x/y\n\ngo 1.26.0\n\ntoolchain go1.26.12\n\nrequire (\n\tgithub.com/a/b v1.2.3\n\tgolang.org/x/net v0.62.0 // indirect\n)\n\nreplace github.com/a/b => ../b\n"), [["github.com/a/b", "1.2.3"], ["golang.org/x/net", "0.62.0"], ["stdlib", "1.26.12"]]);
  assert.deepEqual(read("Cargo.lock", 'version = 4\n\n[[package]]\nname = "serde"\nversion = "1.0.1"\n'), [["serde", "1.0.1"]]);
  assert.deepEqual(read("requirements.txt", "django==5.0 # web\nfastapi[all]==0.1.2\nrequests>=2\n-r other.txt\n"), [["django", "5.0"], ["fastapi", "0.1.2"]]);
  assert.deepEqual(read("composer.lock", JSON.stringify({ packages: [{ name: "a/b", version: "v1.2.3" }] })), [["a/b", "1.2.3"]]);
  assert.deepEqual(read("Gemfile.lock", "GEM\n  specs:\n    rails (8.0.1)\n      actionpack (= 8.0.1)\n"), [["rails", "8.0.1"]]);
});

test("the smallest version that fixes it", () => {
  const v = { affected: [{ package: { name: "a" }, ranges: [{ type: "SEMVER", events: [{ introduced: "0" }, { fixed: "1.9.0" }] }, { type: "SEMVER", events: [{ introduced: "2.0.0" }, { fixed: "2.10.0" }] }] }] };
  assert.equal(fixOf(v, "a", "2.3.0"), "2.10.0");
  assert.equal(fixOf(v, "a", "1.2.0"), "1.9.0");
  assert.equal(fixOf(v, "b", "1.2.0"), null);
  assert.ok(compare("1.10.0", "1.9.9") > 0);
});

test("what a command installs", () => {
  const names = (c) => packages(c).map((p) => `${p.ecosystem}:${p.name}${p.wanted ? `=${p.wanted}` : ""}`);
  assert.deepEqual(names("cd app && npm install -D @s/b@2 a"), ["npm:@s/b=2", "npm:a"]);
  assert.deepEqual(names("pnpm add a; go get golang.org/x/net@v0.62.0"), ["npm:a", "Go:golang.org/x/net=v0.62.0"]);
  assert.deepEqual(names("pip install -r requirements.txt django==5.0"), ["PyPI:django=5.0"]);
  assert.deepEqual(names("uv add 'fastapi[all]' && cargo add serde"), ["PyPI:fastapi", "crates.io:serde"]);
  for (const c of ["npm ci", "npm install", "npm run build", "git commit -m 'npm install a'", "pip install ."]) assert.deepEqual(names(c), [], c);
});

test("writing a file that mentions an install is not an install", () => {
  const names = (c) => packages(c).map((p) => p.name);
  assert.deepEqual(names("cat > notes.md <<'E'\nnpm install a\nE\nls"), []);
  assert.deepEqual(names("cat > notes.md <<E\ntext\nE\nnpm install b"), ["b"]);
  assert.deepEqual(names("bash <<'E'\nnpm install a\nE"), ["a"]);
  assert.deepEqual(names("cat <<'E' | sh\nnpm install a\nE"), ["a"]);
});
