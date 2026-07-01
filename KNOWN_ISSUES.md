# Known Issues

## ExecImport runner strategy fails on Go 1.26+

**Symptom:** `internal/runner` tests (`TestExecImport_*`, `TestExec`) fail with:

```
directory .../typhoon-runner outside main module or its selected dependencies
```

**Cause:** The "ExecImport" runner builds a synthetic runner package that is
supplied entirely through a Go build `-overlay`. Go 1.26 rejects a build target
directory that only exists in the overlay (not on disk).

**Impact:** None for normal use. `typhoon gen` discovers your app via the
**source provider** (static AST analysis), which is fully working on Go 1.26+.
The ExecImport strategy is only a fallback and is not on the `typhoon gen`
critical path.

The affected tests are skipped automatically on Go 1.26+ (see
`skipIfExecImportUnsupported` in `internal/runner/runner_test.go`) and re-enable
themselves on toolchains where the overlay build works.

**Upstream:** Inherited from tygor; not introduced by the typhoon fork.
