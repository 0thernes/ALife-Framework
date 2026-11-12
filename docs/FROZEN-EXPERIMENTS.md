# Experiments against captured source

Long experiments can run while other agents develop unrelated files:

```powershell
npm run assay:frozen -- causal-sweep
npm run assay:frozen -- pilot-physiology
npm run assay:frozen -- pilot-fission
npm run assay:frozen -- pilot-foraging
npm run assay:frozen -- tune-foraging
npm run assay:frozen -- benchmark-multirate
```

The runner copies source, scripts, kernels, public artifacts, specification, documentation and `index.html` when present, and package/config files into a unique directory beneath `artifacts/frozen-runs/`. Documentation includes JSON imported by runtime UI modules, and `index.html` supplies the Vite browser entrypoint; older synthetic fixtures may omit those inputs. Each captured byte string is hashed and registered before launching a separate Node process. The experiment resolves local imports inside that copy, keeps its normal before/after fingerprints, and writes its receipt beneath the copy. The parent checks all captured files again, retains process failures/timeouts, and only republishes the experiment receipt when execution completes without source mutation. It adds the capture ID, manifest digest and source path to the receipt.

This prevents subsequent edits in the development checkout from changing loaded source or invalidating an unrelated long measurement. It preserves the exact captured source instead of relying solely on the current Git tree. A capture can span concurrent edits; successful loading, validation and tests are still needed to establish that its files form a coherent revision. A captured experiment is not automatically a qualified promotion.

This is a reproducibility tool, not a hostile-code sandbox. Node itself and any packages resolved from the existing `node_modules` remain host dependencies. The current numerical experiments use local source and Node built-ins; package manifests/lockfiles are captured but a dependency tree is not independently vendored. The child is bounded by a five-minute default timeout; all captures and outputs remain available for audit. Tests exercise original-source mutation during execution, captured-source tampering, path rejection and a hung child.
