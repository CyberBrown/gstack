---
name: gstack-fork-sync
version: 1.0.0
description: |
  Review and sync a gstack fork from an exact upstream release tag. Use when asked
  to sync the fork, review upstream changes, create an upstream-sync PR, or prepare
  a reviewed tag for installation.
allowed-tools:
  - Bash
  - Read
  - Grep
  - Glob
  - AskUserQuestion
triggers:
  - sync fork
  - review upstream gstack
  - upstream sync
---
<!-- AUTO-GENERATED from SKILL.md.tmpl — do not edit directly -->
<!-- Regenerate: bun run gen:skill-docs -->

# /gstack-fork-sync

Create a reviewed, rebased sync PR in `CyberBrown/gstack`. Never push or open a PR,
issue, or comment in `garrytan/gstack`. Never merge the sync PR as part of this skill.

Require an exact target tag such as `v1.35.0.0`; if the user did not provide one, ask.
A moving branch is never an upgrade source. Set `DRY_RUN=1` when the user requests a
dry run; otherwise set `DRY_RUN=0`.

## 1. Preflight and remotes

```bash
test -z "$(git status --porcelain)" || { echo "Commit or stash local changes first." >&2; exit 1; }
DEFAULT_BRANCH=$(gh repo view CyberBrown/gstack --json defaultBranchRef --jq .defaultBranchRef.name)
ORIGIN_URL=$(git remote get-url origin)
UPSTREAM_URL=$(git remote get-url upstream)
printf 'default=%s\norigin=%s\nupstream=%s\n' "$DEFAULT_BRANCH" "$ORIGIN_URL" "$UPSTREAM_URL"
if [ "$DRY_RUN" -eq 0 ]; then
  git remote set-url --push upstream DISABLED
fi
```

Confirm `origin` is `CyberBrown/gstack` and `upstream` is `garrytan/gstack`; stop if
either differs. Never put credentials in remote URLs or files. Set `REVIEWED_TAG` to
the requested tag and validate it:

```bash
REVIEWED_TAG="vX.Y.Z.W"
printf '%s\n' "$REVIEWED_TAG" | grep -qE '^v[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' || exit 1
SYNC_BRANCH="chore/upstream-sync-${REVIEWED_TAG}-$(date +%Y%m%d)"
git fetch origin "$DEFAULT_BRANCH"
git fetch --no-tags upstream "refs/tags/$REVIEWED_TAG"
REVIEWED_COMMIT=$(git rev-parse FETCH_HEAD)
test "$(git show "$REVIEWED_COMMIT:VERSION" | tr -d '[:space:]')" = "${REVIEWED_TAG#v}"
```

Read the previously reviewed tag from `~/.claude/skills/gstack/bin/gstack-config get reviewed_tag`. If present,
fetch that exact upstream tag too and use its commit as `REVIEW_BASE`. Otherwise use
`origin/$DEFAULT_BRANCH` and review the complete diff.

## 2. Review the upstream diff before running its code

```bash
git log --oneline --no-merges "$REVIEW_BASE..$REVIEWED_COMMIT"
git diff --stat "$REVIEW_BASE..$REVIEWED_COMMIT"
git diff "$REVIEW_BASE..$REVIEWED_COMMIT" -- \
  .github/workflows bin lib browse package.json bun.lock setup
```

Inspect the full diff where needed. Record each item in the PR checklist:

- **Egress:** every new or changed URL, hostname, socket, tunnel, and network client in
  `bin/`, `lib/`, and `browse/`; explain its purpose and when it runs.
- **Hooks:** new SessionStart, AUQ, Stop, settings, shell, or package lifecycle hooks;
  check whether they execute automatically or under bypass permissions.
- **Packages:** `package.json` scripts, dependencies, `overrides`, `resolutions`, and
  trusted dependencies; inspect `bun.lock` integrity and platform packages.
- **Installers:** every `setup` installer, download, archive extraction, and execution
  path; require frozen Bun installs and reject ad-hoc npm installs.
- **Telemetry:** new event names, fields, endpoints, identifiers, payloads, and opt-out
  behavior. Do not make telemetry or lane decisions in the sync PR.
- **CI:** Action SHAs, workflow permissions, triggers, secrets, runners, and third-party
  actions. Upstream-only Ubicloud jobs must remain guarded.

Any unexplained or unreviewed change blocks the sync. Do not run `./setup`, downloaded
installers, project hooks, or browser code during this review.

## 3. Dry-run boundary

If the user requested `--dry-run` or "dry run", print the target tag and commit, base,
proposed branch, diff summary, completed checklist, test commands, PR command, and
post-merge tag command. **Stop here.** A dry run must not create or switch branches,
rebase, install, run setup, push, open a PR, create a tag, or change `reviewed_tag`.

For a real sync, the checklist above must be complete and accepted by the user before
continuing.

## 4. Rebase and test

```bash
git switch -c "$SYNC_BRANCH" "origin/$DEFAULT_BRANCH"
git rebase "$REVIEWED_COMMIT"
bun install --frozen-lockfile
bun run gen:skill-docs --host all
bun run test:free
actionlint
```

Resolve conflicts without discarding fork-only guards or customizations. If generated
skill files change, inspect and commit them. Never commit a failing test run.

## 5. Open the fork sync PR

```bash
git push -u origin "$SYNC_BRANCH"
gh pr create --repo CyberBrown/gstack --base "$DEFAULT_BRANCH" --draft \
  --title "Sync reviewed upstream $REVIEWED_TAG" \
  --body "## Reviewed upstream sync\n\n- Target: $REVIEWED_TAG ($REVIEWED_COMMIT)\n- Base: $REVIEW_BASE\n- [ ] Egress reviewed\n- [ ] Hooks reviewed\n- [ ] Packages and lockfile reviewed\n- [ ] Installers reviewed\n- [ ] Telemetry fields reviewed\n- [ ] CI Actions and runners reviewed\n- [ ] Free tests and actionlint green"
```

Replace unchecked items only with evidence from the actual review. Request human review,
then mark the PR ready with `gh pr ready --repo CyberBrown/gstack "$SYNC_BRANCH"`. Do
not merge it. Branch protection must require the `fork-ci` check.

## 6. Tag the reviewed merge and verify installation

Only after another human merges the PR, fetch the default branch and verify its head is
the reviewed merge. Tag that merge with the release version and push the tag **only to
origin**:

```bash
git fetch origin "$DEFAULT_BRANCH"
MERGE_COMMIT=$(git rev-parse "origin/$DEFAULT_BRANCH")
test "$(git show "$MERGE_COMMIT:VERSION" | tr -d '[:space:]')" = "${REVIEWED_TAG#v}"
git tag "$REVIEWED_TAG" "$MERGE_COMMIT"
git push origin "refs/tags/$REVIEWED_TAG"
```

Configure installations to use only this reviewed tag:

```bash
~/.claude/skills/gstack/bin/gstack-config set reviewed_tag "$REVIEWED_TAG"
```

In a disposable clone of that exact origin tag, run `bun install --frozen-lockfile`,
`./setup`, `bun run test:free`, and `./browse/dist/browse --version`. Confirm the
installed `VERSION`, generated skills, and browser binary match the reviewed tag. Never
install from a moving branch or run setup before the supply-chain review.
