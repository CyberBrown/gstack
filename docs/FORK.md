# CyberBrown/gstack fork guide

CyberBrown/gstack is Chris's public fork of
[garrytan/gstack](https://github.com/garrytan/gstack). This file inventories the
intentional delta; upstream `VERSION` and release semantics remain unchanged.

## Remotes and trunk

- `origin` means `CyberBrown/gstack`; all pushes and PRs belong there.
- `upstream` is `https://github.com/garrytan/gstack.git`, fetch-only. Set its push
  URL to `DISABLED`; never push or open PRs, issues, or comments there.
- Work lands by branch and PR, never by a direct push to the default branch.
- Chris still needs to confirm the consolidated default branch name. The
  recommendation is `main`, replacing the stale mirror only after the sync PR
  merges and its checks pass.

The M2 trunk is current `upstream/main` plus the small delta below. The sync
acceptance check is `git rev-list --count HEAD..upstream/main`, which must print
`0` immediately after fetching the public upstream.

## Intentional delta

- Prune the unused Kiro, OpenCode, Factory, Cursor, and Slate hosts while keeping
  newer upstream hosts. Uninstall retains provenance-gated cleanup for old
  installs.
- Add the experimental Muse Code host (`./setup --host muse`), with generated
  skills under `~/.config/muse/skills/` and runtime-root discovery in the
  install registry and team init. Chris still needs to confirm that Muse should
  run from this install directory rather than a development checkout.
- Keep the SessionStart-anchor and pending-call regression coverage. Current
  upstream owns the production fixes. Immutable autoplan artifacts are
  explicitly chmodded after creation so their mode does not depend on umask.
- Route gstack-owned Codex calls through the LiteLLM profile only when
  `${CODEX_HOME:-$HOME/.codex}/gstack.config.toml` exists; otherwise retain the
  default Codex lane. Credentials come from the approved secret store and never
  from repository files.
- Allow `/autoplan` to select Hermes through `outside_voice` and
  `hermes_profile`. The implementation reuses upstream's resolver and private
  prompt-file plumbing, fingerprints the repository around every Hermes call,
  and reports `[hermes-unavailable: wrote to tree]` rather than attempting a
  stash or restore.

## Hermes reviewer profile

Select the voice with `gstack-config set outside_voice hermes`; restore upstream
behavior with `gstack-config set outside_voice auto`. `GSTACK_OUTSIDE_VOICE`
overrides the selection per run. `hermes_profile` defaults to `gstack-reviewer`;
`GSTACK_HERMES_PROFILE` overrides that name.

A human must create the profile on each host that will use it. Keep credentials
in the approved secret store and substitute the approved gateway at setup time:

```bash
hermes profile create gstack-reviewer --no-skills --no-alias \
  --description "Adversarial outside-voice reviewer for gstack /autoplan"
hermes --profile gstack-reviewer config set model.default pro
hermes --profile gstack-reviewer config set model.provider custom
hermes --profile gstack-reviewer config set model.base_url <gateway>/v1
hermes --profile gstack-reviewer config set model.context_length 262144
hermes --profile gstack-reviewer config set model.api_key '${GSTACK_LLM_API_KEY}'
hermes --profile gstack-reviewer config set agent.max_turns 40
hermes --profile gstack-reviewer config set agent.environment_probe false
hermes --profile gstack-reviewer tools disable web browser terminal \
  code_execution vision image_gen video_gen tts skills todo memory \
  session_search clarify delegation cronjob computer_use kanban
```

`hermes --profile gstack-reviewer tools list` should show only the `file`
toolset. That toolset is not guaranteed read-only, so the runner also compares
`git status --porcelain` and a binary diff hash before and after every call. A
changed tree discards the review and remains untouched for human inspection.
No live Hermes call is part of the free test suite.

## Post-merge branch retirement (OPS-04)

This is blocked until the sync PR has merged and Chris has chosen the new
trunk name. No remote operation is part of the M2 code change. A human with the
approved credentials must first read current state; the clone's cached remote
refs are not proof of the live repository:

```bash
repo=CyberBrown/gstack
gh api "repos/$repo" --jq '.default_branch'
gh api "repos/$repo/branches" --paginate --jq '.[] | [.name, .commit.sha] | @tsv'
gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha'
gh api "repos/$repo/git/ref/heads/chris/autoplan-hermes-voice" --jq '.object.sha'
gh api "repos/$repo/git/ref/heads/fix/sessionstart-anchor" --jq '.object.sha'
```

Confirm that the merged current default contains the accepted sync commit and
that no installation still depends on the two feature branches. Stop if any ref
or the current default differs from what was reviewed.

For the recommended name `main`, retire the known stale mirror first. Its
reviewed M2 starting SHA was `eaef89ed29be09c0fabd4f831ea6aaf720055167`; stop
if the live ref differs. Then rename the merged default, which preserves its
history and moves GitHub's default-branch setting atomically:

```bash
old=<current-default-branch>
old_encoded=${old//\//%2F}
gh api -X DELETE "repos/$repo/git/refs/heads/main"
gh api -X POST "repos/$repo/branches/$old_encoded/rename" -f new_name=main
gh api -X DELETE "repos/$repo/git/refs/heads/chris/autoplan-hermes-voice"
gh api -X DELETE "repos/$repo/git/refs/heads/fix/sessionstart-anchor"
gh api "repos/$repo" --jq '.default_branch'
```

If Chris chooses a name other than `main`, do not run the stale-`main` deletion
or rename as written; substitute the chosen branch only after reviewing the
current refs. Never perform any of these operations on garrytan/gstack.

## Sync and verification

1. Fetch `upstream` over public HTTPS and confirm its push URL is disabled.
2. Start from `upstream/main`, reapply only this delta, and review upstream's
   installer, hooks, dependencies, and network changes before landing.
3. Run `bun install --frozen-lockfile`, `bun run test`, and
   `bun run gen:skill-docs --dry-run`; run the fork Hermes, Codex, host, and
   publication-guard tests as focused checks while editing.
4. Do not bump upstream version numbers for fork-only changes. Add the fork
   change to the changelog below.

## Changelog

- 2026-12-07 (M2): consolidated the fork onto current upstream; adapted host
  pruning and Muse; carried forward SessionStart/pending-call regression tests;
  restored conditional LiteLLM selection and the resolver-based, prompt-file
  safe Hermes outside voice.
- 2026-10-27: added private outside-voice prompt files and the Hermes tree-write
  guard; documented probe hardening.
- 2026-10-16: added the Hermes outside voice and LiteLLM Codex lane.
- 2026-09-27: added Muse and pruned unused hosts.
