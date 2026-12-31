# Release and deployment

This runbook is for maintainers with explicit publication authorization. For
local checks and PRs, start with [Contributing](CONTRIBUTING.md).

## Deploy the portfolio to GitHub Pages

1. Follow the [PR gate](../AGENTS.md#pr-validation) and confirm the signed squash
   commit on `main`. The [Deploy workflow](../.github/workflows/deploy.yml)
   builds and deploys on matching pushes to `main`. Check its path filters:
   changes confined to `docs/` do not deploy, but Markdown changes under
   `games/` match. Use manual **Run workflow** on `main` only when an authorized
   deployment is needed and no matching push will trigger it.
2. In [Deploy runs](https://github.com/justinthelaw/justinthelaw/actions/workflows/deploy.yml),
   open the run for the exact squash SHA. Check the build, lint, Playwright,
   Pages artifact upload, and dependent `deploy` job. A green PR or an uploaded
   artifact is not a deployment. When runs overlap, consult the
   [Pages deployment records](https://api.github.com/repos/justinthelaw/justinthelaw/deployments?environment=github-pages)
   and follow the matching SHA's `statuses_url`. Confirm `state: success` and
   use its `environment_url` before reporting which revision is live.
3. Open the live URL from the successful deploy job in a fresh signed-out
   browser. Confirm Home and the affected user path. For Arcade or chat
   changes, check the relevant entry point manually using the real site;
   CI uses fixtures and does not prove public integrations work.

### Résumé: check three paths

Open the [portfolio](https://justinthelaw.github.io/justinthelaw/) in a fresh
signed-out browser profile after relevant changes. Record each result separately:

1. **Embedded preview:** actual PDF pages render on the site. Drive returning an
   HTML page or the iframe firing a load event does not prove this.
2. **Open PDF:** the Drive link opens the expected résumé without sign-in.
3. **Direct download:** the Drive download returns the expected PDF, not a
   sign-in or confirmation page. A successful download does not prove the embed works.

Run `python .github/scripts/check_live_resume.py` for the unauthenticated
link/iframe configuration and PDF-response check. It sends no account cookies
and saves no résumé. Still inspect the browser render and document content
manually. Keep third-party availability out of required PR CI.

### Recover a failed or wrong deployment

- Inspect the first failing step for the exact run. Retry only a likely transient
  failure with approval; otherwise fix the cause through a reviewed PR and
  rerun the normal gate. Confirm the last successful deployment record before
  reporting which revision is live.
- If a bad release needs rollback, revert the offending change through an
  authorized PR and verify the new signed commit and live site the same way.
  Do not reset `main`, change Pages settings, or use the local `gh-pages`
  publisher to bypass Actions.

## Publish Profile-QA artifacts

Training and publication are not part of Pages CI. Confirm the local artifact
provenance and [promotion gate](../llm/AGENTS.md#promotion-gate) before changing
the browser model. With explicit authorization for the target, run from the
repository root in the [locked pipeline environment](../llm/AGENTS.md#environments-and-checks).
Run only the command for the approved target; keep credentials out of the repo and logs.

```bash
python -m llm.persona.publish --repo-id justinthelaw/teapot-profile-qa-browser-1024 \
  --artifact-dir llm/hf/model
python -m llm.persona.publish --repo-type dataset \
  --repo-id justinthelaw/profile-qa-synthetic-public-v1 --artifact-dir llm/hf/dataset
```

Verify the intended artifact revision and lineage on Hugging Face. Keep
experimental artifacts in a Hugging Face PR; releasing artifacts does not
authorize changing the live browser model.
