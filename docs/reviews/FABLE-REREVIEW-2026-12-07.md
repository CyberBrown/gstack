# Fable Re-review — CyberBrown/gstack — 2026-12-07

> Mode: re-review of `docs/reviews/FABLE-REVIEW-2026-10-20.md`.
> Target: `origin/chris/remove-unused-hosts` (`ec4fe3ba4437773a52b799047f404b89e4325e76`),
> which is the default branch named by `origin/HEAD` and `docs/FORK.md`.
> Local upstream reference: `upstream/main` (`ae79886951bab583ace101569873e0e3decb12af`).
> No remote refs, installed checkouts, credential stores, or live services were accessed.

## Scope and classification rule

The original report is present in local history at `d44a907a`, although the 2026-10-29
upstream sync did not retain it on the default branch. It is restored alongside this
re-review. The working branch is based on the stale `main` (`eaef89ed`), but that branch
is not the review target and no finding is credited for an unmerged remediation branch.

**FIXED** means the default-branch code or operating documentation resolves the original
finding. **PERSISTS** means part of the original code finding remains, the default branch
still documents the affected runtime topology, or the finding's required operator/live
acceptance remains open. Live-only state that could not be inspected is not called FIXED.
**REGRESSED** means behavior previously fixed had regressed; no such case was found.

**Totals: 14 FIXED · 14 PERSISTS · 0 REGRESSED.**

The fork has substantial remediation: a fork operating manual, prompt-file outside
reviews, a provider resolver and trust gate, fork CI, an upstream-sync skill, current
dependency fixes, and consolidated Codex lane handling. It is not at the milestone end
state. The default branch is 1,472 commits behind the local upstream ref, no `fork-v*`
tag exists in the local refs, the install guide still records divergent runtimes, Hermes
can still modify the real tree before its output is rejected, and several Chris decisions
remain open.

## Finding classification

### Documentation

| ID | Status | Evidence |
|---|---|---|
| DOC-01 | FIXED | `CLAUDE.md:557-572` now gives a reviewed-tag, fork-remote deploy procedure. The exact prohibited string `reset --hard origin/main` is absent from the default-branch file. |
| DOC-02 | FIXED | `CLAUDE.md:1-37` is a fork operating manual. Upstream maintainer workflows are marked `UPSTREAM-ONLY` at `CLAUDE.md:394-405` and `CLAUDE.md:548-555`. |
| DOC-03 | PERSISTS | The fork banner exists at `README.md:14-17`, but the cold-install command at `README.md:36` still clones `https://github.com/garrytan/gstack.git`, not CyberBrown. |
| DOC-04 | FIXED | `docs/FORK.md:76-92` disables `kanban`, says only `file` should remain enabled, documents the expected tools output, and warns that `file` is not guaranteed read-only. |

### Tooling and CI

| ID | Status | Evidence |
|---|---|---|
| TOOL-01 | FIXED | `.github/workflows/fork-ci.yml:5-8` triggers on every PR and the default branch. Its required fork-delta job runs the named free tests at lines 41-70. The live latest-PR check remains external acceptance, below. |
| TOOL-02 | PERSISTS | No fresh install cleanup was verified. `docs/FORK.md:115-127` still records divergent install sources and says landing a PR changes none of them; the old untracked-executable acceptance therefore remains open. |
| TOOL-03 | FIXED | `gstack-fork-sync/SKILL.md.tmpl:24-61` detects remotes and drift, lines 63-133 require a sync branch and supply-chain review, and lines 135-179 cover tests, PR, tag, and install verification. |

### Security

| ID | Status | Evidence |
|---|---|---|
| SEC-01 | PERSISTS | SHA-pinned fork CI exists, but `gstack-upgrade/SKILL.md.tmpl:143-147` still selects `origin/main`, `setup:2310-2311` still has unpinned Windows `npm install --no-save` fallbacks, and `docs/FORK.md:149-153` leaves branch protection and reviewed-tag-only upgrades open. |
| SEC-03 | FIXED | `scripts/resolvers/outside-voice.ts:206-216` requires a private prompt file and forbids interpolating user text into shell source. The four phase sections use a private `mktemp` directory and redirect that file into Codex, for example `autoplan/sections/ceo-phase.md:110-125`. |
| SEC-02 | PERSISTS | The default tree has the fixes: `basic-ftp` is absent from `bun.lock`, `sharp` is 0.35.5 and `adm-zip` is 0.6.1, and `browse/src/server.ts:300-322` uses an exact extension origin plus loopback Host check. However, `docs/FORK.md:115-127` still records plain-upstream and v1.35-era runtime topology; no install was reverified. |
| SEC-04 | PERSISTS | `lib/outside-voice-runner.ts:318-338` launches Hermes with `-t file` in the real `req.cwd`. The fingerprint detects changes and discards the review, but explicitly does not restore the tree. This is detection, not the milestone requirement that Hermes cannot write the tree. |
| SEC-05 | PERSISTS | The code default is now correctly `telemetry) echo "off"` at `bin/gstack-config:318`. Chris's off-versus-anonymous decision is nevertheless still open at `docs/FORK.md:147-153`, and current live config/egress receipts were not inspected. |
| SEC-06 | PERSISTS | The trust mechanism is implemented (`bin/gstack-outside-voice:69-83`, `bin/gstack-codex-probe:332-349`), but the default deny list is empty at `bin/gstack-config:330` and Chris's path/data-class decision remains open at `docs/FORK.md:105-113,147-153`. |
| SEC-07 | PERSISTS | `design/src/auth.ts:1-7,71-95` still reads `~/.gstack/openai.json`, and lines 118-149 still save and recommend that plaintext file. The live file was not accessed. |
| SEC-08 | FIXED | The vulnerable `bin/gstack-hermes-probe` is gone. Hermes availability and profile handling now run in TypeScript at `lib/outside-voice-runner.ts:284-299`; the shell indirect-expansion gadget no longer exists. |
| SEC-09 | FIXED | `docs/FORK.md:142-145` now explicitly forbids estate hostnames, IPs, internal URLs, and gateway names in public commits, comments, code, and PR text. Historical history remains unchanged as recommended. |

### Code quality

| ID | Status | Evidence |
|---|---|---|
| QUAL-01 | FIXED | Outside-voice behavior is centralized in `scripts/resolvers/outside-voice.ts:48-60` and `lib/outside-voice-runner.ts`; the four copied Hermes shell blocks are gone. |
| QUAL-02 | FIXED | The default branch has one consolidated lane/profile implementation in `lib/llm-lane.ts` and `bin/gstack-codex-probe:120-150,813-820`; the former fork fix branch is recorded as superseded at `docs/FORK.md:16-18,41-46`. |

### Bugs

| ID | Status | Evidence |
|---|---|---|
| BUG-01 | PERSISTS | The default code now honors `outside_voice` at `lib/outside-voice-runner.ts:432-469`, but `docs/FORK.md:115-127` still records installs that do not run that code. A controlled preflight selected Hermes with a stub, but without Hermes it selected Codex; the real configured install was not verified. |
| BUG-02 | FIXED | `lib/llm-lane.ts:92-109` validates the selected profile file and gateway before returning a ready lane. `bin/gstack-codex-probe:120-150,813-820` adds `-p` only for a usable LiteLLM lane, not unconditionally. |
| BUG-03 | PERSISTS | `docs/FORK.md:115-127` still documents multiple runtime sources and no automatic convergence on merge. No shared-state or daemon inspection was performed. |
| BUG-04 | FIXED | The old Hermes `/tmp` usage-file blocks are gone. Outside-review scratch directories use `mktemp` plus an EXIT trap, for example `autoplan/sections/ceo-phase.md:110-113`, and Hermes usage output lives under that scratch root (`lib/outside-voice-runner.ts:314-321`). |
| BUG-05 | FIXED | `lib/llm-lane.ts:92-109` refuses a missing key, missing/unparseable profile, missing model, or invalid gateway. `bin/gstack-codex-probe:147-151` reports `AUTH_OK` only after that lane resolution succeeds. |

### Operations

| ID | Status | Evidence |
|---|---|---|
| OPS-01 | PERSISTS | `git rev-list --count origin/chris/remove-unused-hosts..upstream/main` is **1472**; the reverse count is **16**. The last sync is v1.91.327.0 from 2026-10-29 (`docs/FORK.md:16-18`), consolidation/default naming is still open (`docs/FORK.md:149`), and the old install matrix remains at lines 115-127. |
| OPS-02 | FIXED | `docs/FORK.md:16-18,41-46` records that the sync supersedes `fix/sessionstart-anchor`, carries its regression tests, and uses upstream's rewrites for the fixes. The fixes are no longer preserved only on the live feature branch. |
| OPS-03 | PERSISTS | `bin/gstack-settings-hook:75` still targets shared `~/.claude/settings.json`; `setup:4075-4086,4373-4399` registers canonical absolute hook paths, not the required guarded `$HOME`/`exec` form. The unmerged hook-guard branch is not credited. |
| OPS-04 | PERSISTS | Local remote refs still include stale `origin/main`, merged `origin/chris/autoplan-hermes-voice`, and `origin/fix/sessionstart-anchor`. `docs/FORK.md:13-18,149` still calls `main` stale and leaves the trunk decision open. |
| OPS-05 | PERSISTS | GitHub-only versus Forgejo remains an explicit open decision at `docs/FORK.md:153`. No remote hosting check was attempted. |

## Final-validation checklist

| Check | Result | Evidence / remaining action |
|---|---|---|
| Small default-to-upstream delta and sync PR cadence | FAIL | Behind **1472**, ahead **16** using local refs. A detailed sync runbook exists, but no recurring time cadence is documented and the current delta is not small. Refresh refs and run a sync PR through `/gstack-fork-sync`. |
| Claude, Codex/.agents, Hermes on identical reviewed tags with origin=CyberBrown | BLOCKED | No `fork-v*` tag exists in local refs. A human must run the requested `git describe --tags`, `VERSION`, and `git remote -v` loop in all three installs, then align them to one reviewed tag and disable upstream push. |
| Muse `bin` is not under `~/projects` | BLOCKED | `docs/FORK.md:122` still says Muse symlinks into `~/projects/gstack`. A human must run `readlink -f ~/.config/muse/skills/gstack/bin` and reinstall Muse from the reviewed install if it still resolves there. |
| No `reset --hard origin/main` in CLAUDE.md | PASS on default | Exact search returned no match in the default-branch file. The stale `main` working branch still contains the old upstream text and is not the review target. |
| Branch protection returns 200; latest PR has green fork-ci | BLOCKED | Requires authenticated GitHub API and live PR inspection. Locally, fork CI exists, but its live status cannot be inferred. |
| `egress.jsonl` sinks match Chris's approved list; no `~/.gstack/openai.json` | BLOCKED | Chris must first record the approved telemetry/lane sinks (`docs/FORK.md:147-153` is still open), then compare actual receipts and check file absence without printing the key. |
| Autoplan preflight prints configured outside voice | PARTIAL | With a no-op Hermes stub and `GSTACK_OUTSIDE_VOICE=hermes`, selection printed `OUTSIDE_PROVIDER: hermes` and autoplan's helper printed `OUTSIDE_SWAP: Hermes reviews in place of Codex`. Without the stub it selected Codex. The literal legacy marker `OUTSIDE_VOICE:` is not emitted; real-install acceptance remains. |

## Local verification

The default branch was exported into a temporary directory inside this clone. With a
scrubbed environment, `bun install --frozen-lockfile` succeeded (228 packages). The
fork-delta test files named by `.github/workflows/fork-ci.yml` then produced:

```text
1377 pass
7 skip
1 fail
18026 expect() calls
Ran 1385 tests across 9 files.
```

The sole failure is `timeout(1) KILLs a child that ignores TERM after the grace period`
in `test/codex-hardening.test.ts`; it hit the test's 5-second outer timeout both in the
full set and in isolation. This host provides **uutils coreutils `timeout` 0.10.0**, not
the GNU timeout used by the Ubuntu 24.04 CI image. The bash-native counterpart passed.
No timeout or test expectation was loosened, so this local run is **not** a green fork-CI
substitute. A human still needs the actual GitHub fork-ci result.

## Blocked human acceptance steps

1. Refresh public refs, then rerun the behind/ahead counts and open a sync PR using the
   documented supply-chain checklist. Decide and document a recurring sync cadence.
2. Create the reviewed `fork-v<upstream-version>-<n>` tag after the sync and run the exact
   install loop from WP #2797. Set every install's `origin` to CyberBrown and upstream
   push URL to `DISABLED`; run `readlink -f ~/.config/muse/skills/gstack/bin` for Muse.
3. Run `gh api repos/CyberBrown/gstack/branches/chris%2Fremove-unused-hosts/protection` and
   inspect the newest PR's checks. Require the fork-delta check in branch protection.
4. Record Chris's telemetry and outside-provider sink decisions, compare them with
   `~/.gstack/security/egress.jsonl`, migrate the design credential to the approved secret
   store, and verify `~/.gstack/openai.json` is absent without printing its contents.
5. Run Hermes in a throwaway worktree or a genuinely read-only sandbox and prove a canary
   cannot change the real tree. Then run the actual configured autoplan preflight and
   record its provider line.
