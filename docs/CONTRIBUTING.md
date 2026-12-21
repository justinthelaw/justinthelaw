# Contributing

Keep changes focused, preserve unrelated work, and follow the applicable
[nested instructions](../AGENTS.md#work-by-area). See [Development](DEVELOPMENT.md)
for the pinned toolchain and local setup. For an authorized deployment or
recovery, use the [maintainer release runbook](RELEASE.md).

## Validation

Run commands from the repository root:

| Command | Purpose |
| --- | --- |
| `npm run flight-check` | Required clean, lint, static build, and Playwright checks |
| `pre-commit install --hook-type pre-commit --hook-type pre-push` | Install configured hooks once per clone |
| `pre-commit run --all-files` | Check Markdown, YAML, workflows, shell, whitespace, and conflicts |
| `pre-commit run --all-files --hook-stage pre-push` | Also check large files, private keys, and applicable app lint |

- Install pre-commit with `uv tool install pre-commit` or `pipx install pre-commit`.
  The configured minimum version and hook revisions live in
  `.pre-commit-config.yaml`. Keep `engine-strict` and stable upstream hook tags.

- Playwright uses a fresh production preview on port 3000.
- Build before standalone `npm run test` and stop any competing server.
- UI tests stub third-party requests. Disclose stubbed résumé embeds or paused
  animations in review evidence.

PRs must pass `pre-commit` (including changed-file private-key and added-file
size checks) and `test`. The latter requires website validation plus the
relevant [game](../tools/AGENTS.md) and [Profile-QA](../llm/AGENTS.md) checks.
Keep game validation static; manual play is separate.

## Pull requests

- Use a short title and explain the problem, the change, and resulting behavior.
- Link applicable issues, include screenshots for UI changes, and list validation commands with their outcomes.
- State blockers, remaining risks, and breaking changes.
- Update affected instructions and human guides without duplicating them.

- Follow [PR validation](../AGENTS.md#pr-validation), including the signed squash
  commit and post-merge CI check. Merging, deploying, and changing issue/PR
  metadata require explicit authorization.
