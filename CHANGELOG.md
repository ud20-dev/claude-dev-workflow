# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.6.0] - 2026-12-22

### Added

- `.claude/scripts/check-deps.mjs`: known vulnerabilities in every dependency, at each session start. Reads the lock files of npm, pnpm, yarn, Go (standard library included), Cargo, Poetry, uv, pip, Composer and Bundler, in any subfolder, and asks osv.dev in one batch: about 15 seconds where running each stack's audit tool took minutes. Runs in the background when its result is older than 6 hours, so a session never waits for the network. A file that could not be checked is reported as not checked, never as clean. Needs Node 18+; without it, the hook says so.
- `.claude/hooks/guard-deps.mjs`: looks at a package before it is installed (npm, pnpm, yarn, bun, Go, pip, uv, Poetry, Cargo) and refuses one that does not exist, is deprecated, is less than a month old, or has a known vulnerability. Found via real usage: a project was building its desktop app with a language version that had 28 vulnerabilities fixed since, and nothing said so.
- `.claude/hooks/guard-commit.sh`: refuses a commit that contains a secrets file; asks once, per set of files, whether `docs/` follows the code.
- `docs/SECURITY.md` > "Dépendances": what to do about a vulnerability, and where to write the ones reviewed and accepted (the check then stops reporting them).
- `docs/frontend/FEEDBACK.md`, `docs/backend/FEEDBACK.md`: seven generic (`Date : —`) patterns from a real multi-repository project — too much text on screen, fixed-height scroll box, session code checked only over HTTP, looking at a secret to check it exists, advising to delete a production variable, an old route left open after a new rule, too few random values in tests.
- `tests/`: checks for the lock file readers and the install guard (`node --test tests/*.test.mjs`). Not installed into projects.

### Changed

- `docs/CLAUDE.md` > "Règles absolues": four lines (dependencies, secrets, "done" means seen working, text in an interface). `docs/frontend/UI-QUALITY.md`: one symptom.
- `.claude/settings.json`: one more `SessionStart` hook, and a `PreToolUse` entry for `Bash`. A project already on 2.x adds these two keys by hand (step 3 of "Mise à jour du template").

## [2.5.0] - 2026-09-18

### Changed

- `docs/frontend/ERRORS.md`/`FEEDBACK.md`/`docs/CLAUDE.md`: found by a post-release supervision agent right after 2.4.0 — unhedged React/JS-framework-specific wording left in seed content that ships to every project regardless of frontend framework (`useEffect`, "crash React", "côté React", Index table listing "React" as an example bug category). Generalized to framework-neutral wording, same fix as the DaisyUI cleanup in 2.4.0, same underlying principle just missed on the JS side.
- `CHANGELOG.md`/`PROGRESS.md` (root): the [2.4.0] entry and its session log overstated the DaisyUI removal (said 2 entries removed + 1 generalized; it was actually 1 removed + 2 generalized). Corrected for accuracy.

## [2.4.0] - 2026-09-18

### Added

- `docs/CLAUDE.md`: banner stating the file changes rarely by design — a reflex, bug, decision, or component never gets added there, only real structural changes (new file, new routing entry). Found via real usage: repeated git conflicts on `docs/CLAUDE.md` in pull requests when a frontend and backend dev both added a line in parallel — the fix belongs in `FEEDBACK.md`/`ERRORS.md`/`DECISIONS.md`/`COMPONENTS.md`, which already handle concurrent edits.

### Changed

- `docs/frontend/ERRORS.md`/`FEEDBACK.md`: removed one DaisyUI-specific entry and generalized two others — this content ships to every project regardless of stack, but was duplicating (word-for-word, in the removed case) content that already lives in `frontend/presets/tailwind-daisyui.md`, its correct home. A project on `css-pur` or `tailwind-only` was inheriting an inapplicable bug report.

## [2.3.0] - 2026-09-18

### Added

- `.claude/hooks/pre-tool-use.sh`: new `PreToolUse` hook on Write/Edit that prints a targeted reminder based on the file path being touched (a path under `components/` → check `COMPONENTS.md`; a code file → does this need `ERRORS.md`/`CHANGELOG.md`; a schema/migration path → check `backend/DATABASE.md`). Never blocks — always exits 0, silent on no match or unreadable input. Wired into `.claude/settings.json`.
- `docs/CLAUDE.md`: explicit rule that `docs/` is the only memory that counts for a project — any AI memory system that persists across projects must never hold project-specific facts, only general collaboration habits.
- `docs/CLAUDE.md` > "Aiguillage": now states explicitly that the routing table re-applies at every topic switch within a session, not only at session start.
- `docs/CLAUDE.md` > "Règles absolues": explicit-verification rule (state "COMPONENTS.md vérifié" or equivalent in the response before creating a file with a dedicated registry) and an end-of-*task* rule for `ERRORS.md`/`CHANGELOG.md`, distinct from the existing end-of-*session* rule for PROGRESS.md.
- `docs/CLAUDE.md` > "Structure du dossier docs/": a new structural file must be added to the tree diagram and the "Index" table in the same change that creates it — found via a real audit where 5 project files (`API.md`, `INTERNAL.md`, `PROGRESS-archive.md`, two backend files) existed on disk but nowhere in the orchestrator's map.

## [2.2.0] - 2026-08-31

### Added

- `docs/frontend/FEEDBACK.md`: new generic (`Date : —`) pattern — mixing a viewport-height section (`svh`/`vh`/`min-h-screen`) with fixed-pixel-height content inside it looks fine on small/medium screens but leaves the content stranded in empty space on large ones.

## [2.1.0] - 2026-08-24

### Added

- `.claude/scripts/apply-update.sh`: automates the purely mechanical part of a template update — clones the latest template and copies any file entirely missing locally in `.claude/hooks/`, `.claude/scripts/`, `.claude/SKILLS/`, `.github/workflows/`, and `docs/`, never overwriting anything. Leaves only `docs/CLAUDE.md` (line-level additions) and `.claude/settings.json` (new keys) for judgment-based comparison, instead of six separate locations checked by hand. `docs/CLAUDE.md` > "Mise à jour du template" now calls it at step 2.
- `docs/CLAUDE.md` > "Aiguillage" now routes security work to `SECURITY.md` explicitly (previously only reachable via the catch-all "neither layer" row — a security bug on either layer would never surface it).
- A closing note under the "Index — quand lire quoi" table: grep `### ` titles in `ERRORS.md`/`FEEDBACK.md`/`DECISIONS.md` before reading one in full, once it's grown large.

### Changed

- `.claude/hooks/session-start.sh` no longer injects the full "Mise à jour du template" procedure (~24% of `docs/CLAUDE.md`'s word count) on every session — only when an update is actually available. Same content, still fully readable on demand, just not force-fed on the vast majority of sessions where it's not actionable.

### Fixed

- `.claude/scripts/merge-progress.sh`: a session entry containing a fenced code block whose content happened to start with `### Session` was misparsed as a new session boundary, silently fragmenting that entry. Session splitting is now fence-aware.
- `.claude/scripts/merge-progress.sh`: two sessions sharing the same date had their order inverted in the merged output (older one first). Fixed the sort key so ties resolve to source order (newest-on-top, per the LIFO convention).
- `.claude/scripts/apply-update.sh`: a failed fetch (no network, DNS failure) was silently swallowed — `curl`'s exit status was lost in the `curl | tar` pipe (an empty stream still makes `tar` exit 0), so the script reported "nothing to add" instead of failing loudly. Now fetches to a file first and checks both the exit code and that the file isn't empty before extracting.
- `.claude/scripts/changelog.sh`: a project on 1.x checking for updates against a hypothetical future 3.x+ release would silently get the "1.x to 2.x" migration text as if it were complete and correct for that jump. Now warns explicitly when the known migration steps don't cover the actual version gap.

## [2.0.0] - 2026-08-24

### Added

- Bunch of skills to improve dev workflow and code quality, including:
    - `unslop`: Removes AI patterns from writing and adds human voice.
    - `bum-dev`: Encourages minimalistic coding practices to avoid over-engineering.
    - `minmax`: Promotes removing complexity before adding new features.
- `SessionStart` hook (`.claude/hooks/session-start.sh`) that loads `docs/CLAUDE.md` and the latest sessions of `docs/frontend/PROGRESS.md` and `docs/backend/PROGRESS.md` automatically, and checks the template version in silence.
- `.claude/scripts/changelog.sh`: prints what changed upstream and, for a known major version jump, the migration steps to follow.
- One-liner remote install: `curl -fsSL .../install.sh | bash` from a project's root now scaffolds `docs/`, `.claude/` and `.github/workflows/` directly, no manual clone needed.
- `docs/PROGRESS.md` split into `docs/frontend/PROGRESS.md` and `docs/backend/PROGRESS.md`, each edited only by its own layer — a frontend dev and a backend dev on separate branches no longer collide on the same tracking file. Session numbering is independent per layer.
- `.claude/scripts/merge-progress.sh`: rebuilds `docs/PROGRESS.md` from the two layer files (tables recombined, sessions interleaved by date).
- `.github/workflows/merge-progress.yml`: runs the merge automatically, once, server-side, whenever `main` moves — including a PR merge. Falls back to running `merge-progress.sh` by hand on a project without GitHub Actions.

### Changed

- **Breaking**: `docs/PROGRESS.md` is now a generated file — never edit it by hand, it's rebuilt from `docs/frontend/PROGRESS.md` and `docs/backend/PROGRESS.md`. See migration steps in `.claude/scripts/changelog.sh`.
- `DECISIONS.md`, `CHANGELOG.md`, `ERRORS.md`, and `FEEDBACK.md` now use newest-first ordering with a `<!-- SENTINEL -->` marker at the insertion point, so new entries always go on top and the latest one is immediately visible.
- Template version check no longer runs as a manual step Claude performs each session — it's handled by the `SessionStart` hook instead.
- `install.sh` no longer requires cloning the whole repo as a subfolder of the target project; it fetches only what it needs and is purely additive (refuses instead of overwriting).
- Template update procedure now compares `.claude/` (`hooks/`, `scripts/`, `SKILLS/`, `settings.json`) and `.github/workflows/` against the installed project too, not just `docs/CLAUDE.md` — new automation files now reach existing installs on update, not just fresh ones.


## [1.1.0] - 2026-08-16

### Added

- Improved documentation structure for working with Claude on web projects.
- Installation scripts for setting up the project environment.

## [1.0.0] - 2026-05-09

- Initial release of the project with basic features and documentation.