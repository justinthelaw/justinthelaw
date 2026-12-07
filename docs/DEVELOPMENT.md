# Development

## Local website

Use the versions pinned in `.nvmrc`, `package.json`, and `.python-version`.
The website currently targets Node 26 LTS with npm 12.2.2. From the repository root:

```bash
nvm install
nvm use
npm install --global npm@12.2.2
ONNXRUNTIME_NODE_INSTALL=skip npm ci
npm run dev
```

`ONNXRUNTIME_NODE_INSTALL=skip` prevents the transitive native ONNX package from
downloading optional CUDA binaries. The website runs inference in the browser
with ONNX Runtime Web; website CI uses the same installation setting.

- The development server uses an empty base path. Production uses the configured
  GitHub Pages path; preview the built output when checking deployment behavior.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local Next.js development |
| `npm run build` | Static export to `out/`, then game export |
| `npm start` | Serve existing `out/`; build first |
| `npm run flight-check` | Required clean, lint, build, and Playwright checks |
| `npm run clean` | Remove disposable website build/test output |

- For a standalone browser test run, run `npm run build` followed by `npm run test`.
- Playwright starts a fresh production preview on port 3000 and never reuses a running server.
- Stop any competing server first.
- See [Contributing](CONTRIBUTING.md) for hooks and review evidence.

## Other packages

| Area | Entry point |
| --- | --- |
| Website architecture | [Diagrams](DIAGRAMS.md) |
| Site configuration | [Customization](CUSTOMIZATION.md) |
| Arcade controls | [Player guide](../games/PLAYER-GUIDE.md) |
| Game authoring/static checks | [Tool instructions](../tools/pokemon-dungeon/AGENTS.md) |
| Local model pipeline | [LLM instructions](../llm/AGENTS.md) |

- The Python pipeline lives directly in `llm/`; run its modules from the repository
  root as `python -m llm.persona.<module>`. Follow its instructions for isolated
  training/export environments and the required validation commands.

## Dependency decisions

Use the manifests and lockfiles for current pins. See the
[November 8 refresh](dependency-upgrades/2026-11-08.md) for dated decisions and
evidence.

| Area | Constraint |
| --- | --- |
| Node, TypeScript and lint | Keep Node types on the website runtime's major version. Website TypeScript stays below 6.1 while the selected typescript-eslint peer requires it; the isolated game tools use TypeScript 7. |
| npm graph | Preserve the Babel 7, Nano ID 3 and Protobuf.js 7 families required by parent packages. [Minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249) is overridden in both npm graphs; validate lint and both complete lockfile graphs before refreshing it. |
| Browser ONNX runtime | Preserve the exact Transformers.js-owned runtime pair, including the selected Web development build. |
| Python and GPU | Preserve the CPython version supported by ONNX Runtime wheels and leave CUDA libraries under the supported PyTorch graph. |
| Action bundles | Check [setup-python's own lockfile](https://github.com/actions/setup-python/blob/6d4fd22b20465ccc0f7354476588e8df7c9ca0e0/package-lock.json) for the [decompression](https://github.com/advisories/GHSA-xjj6-f33q-929c) and [EventSource](https://github.com/advisories/GHSA-4qv8-2p9j-2685) undici patches. The website's npm lock cannot update the action bundle. |

- Regenerate both Python hash locks with the [pipeline commands](../llm/AGENTS.md).
  Check reproducibility and run both audits before updating their pins.
- Set `ORT_DISABLE_TELEMETRY=1` before starting POSIX Python for local dependency
  smoke checks and tests, matching Ubuntu CI. Windows ETW does not honor the flag.
- npm 12.2.2 bundles undici 6.29.1 and ip-address 10.7.5; the
  [ip-address parsing fix](https://github.com/advisories/GHSA-rxp7-6hxx-x8q5)
  starts at 10.7.4.
