# CyberBrown/gstack fork guide

This is a public repository. This guide records fork-specific safety rules and decisions that differ from upstream.

## Public-repo hygiene

Do not disclose estate hostnames, IP addresses, internal URLs, gateway names, or other infrastructure identifiers in public commits, commit messages, code comments, pull requests, issues, or review comments. Review both the message and the complete diff before publishing.

Keep credentials in OpenBao or Proton Pass, never in repository files or public state. Historical infrastructure disclosures do not justify repeating them; do not rewrite public history solely to remove them.

## Egress and secret storage

- **SEC-05 telemetry:** Chris must decide whether telemetry to upstream Supabase is `off` or explicitly approved as `anonymous`. The fork's code default is already `off`, but that does not change existing per-host configuration. Record the final choice here after Chris decides.
- **SEC-06 outside voices:** Chris must approve which repositories and data classes may be sent to the LiteLLM `pro` lane (Kimi) and to `api.openai.com`. Until then, this document grants no approval for those sinks.
- **SEC-07 OpenAI credentials:** The design CLI reads `gstack/openai` at runtime through `claude-bao get`, with `OPENAI_API_KEY` as a fallback. `GSTACK_OPENAI_BAO_PATH` can select another OpenBao path. The CLI neither reads nor writes `~/.gstack/openai.json`; migrating and deleting an existing per-host file is a separate operational step.

## Hosting

- **OPS-05:** Chris must decide whether GitHub-only public hosting is accepted or a Forgejo mirror is required. The decision is currently **pending**. Record the chosen policy here. If a mirror is created, also record its location and sync procedure here and in the estate wiki through `write-to-notes`.
