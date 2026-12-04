# TypeScript compatibility

Verified 2026-11-06 on the beta branch, after merging master at `678ee07`, with `typescript@4.9.5`,
`5.7.3`, `5.9.3`, `6.0.3`, and `7.0.2` from npm.

## Which TypeScript get-tsconfig follows

get-tsconfig follows the TypeScript version that is installed next to the config.
[`readTsconfig`](../../src/read-tsconfig.ts) detects it with
[`detectTypeScriptVersion`](../../src/utils/typescript-version.ts) (option
`typescriptVersion: 'auto'`, the default), and
[`resolve-extends-chain.ts`](../../src/resolve-extends-chain.ts) applies the defaults of every major
up to that version from [`version-defaults/`](../../src/version-defaults/index.ts): v4, v5, and v6.
TypeScript 7 has no entry, so a config read with TypeScript 7 installed gets the v6 defaults.

The development dependency is `typescript@~5.9.3`, so the test suite compares against 5.9.3 by
default.

## How differences are caught

Added 2026-12-04 with `typescript@5.9.3`, after merging master at `f49c262`.

[`typescript-parity.ts`](../../tests/integration/typescript-parity.ts) generates configs, parses each one
with get-tsconfig and with TypeScript's API in the same process, and requires the same meaning:

- **Path options:** the file-path options TypeScript declares, except command-line and diagnostics
  options such as `generateTrace`, in every path form (relative,
  trailing slash, absolute, `${configDir}`), declared locally or inherited. The option list comes
  from TypeScript's own declarations, so an option added by an upgrade is tested without a change
  here.
- **File selection:** each `files`, `include`, `exclude`, and `outDir` spec, compared by which files
  of a source tree are selected.

`knownDifferences` in that file lists the accepted mismatches. A new mismatch fails the test, and so
does an entry that no longer differs. Record a difference there rather than only in this note: the
inherited `outFile`, literal `files` case, and `src/**` differences were listed here as "Not
compared" and were later reported as bugs by users.

The test compares resolved paths, so it does not see spelling differences such as a trailing slash.
Tests that compare with `tsc --showConfig` cover those. It also does not cover `paths`, which
[`paths-matcher-integration.ts`](../../tests/integration/paths-matcher-integration.ts) compares
with the candidates `tsc` tries, or the language service.

### Rules behind the fixed differences

- **Absolute paths are never prefixed.** An absolute option value or file spec keeps its location,
  whether local or inherited. Prepending `./` to one silently points it inside the project.
  Absolute file specs are still normalized: `..` is resolved and backslashes become slashes.
  On POSIX, a path that relies on backslashes as separators, such as `\project\src`, can still
  differ from TypeScript.
- **A trailing slash is not part of a file spec.** TypeScript splits a spec into normalized
  components before it builds the pattern, so `dist/` is `dist`
  ([`getSubPatternFromSpec`](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/utilities.ts#L9631-L9647)).
- **An include that ends in `**` selects nothing**, as `src/**` does
  ([same function](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/utilities.ts#L9641-L9643)).
- **`${configDir}` is substituted last, then normalized.** This includes
  `watchOptions.excludeDirectories` and `excludeFiles`, so they must not be resolved earlier
  ([substitution](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3270-L3272)).
- **Case-insensitive comparison is not `toLowerCase()`.** TypeScript leaves `\u0130` (dotted capital
  I) unchanged, because filesystems disagree on whether it equals its lowercase form
  ([`toFileNameLowerCase`](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/core.ts#L1861-L1879)).

## Which TypeScript behavior each API follows

| API                                                      | Source                                                                                                                                                                                                                                                                                                                     | TypeScript behavior it reimplements                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getTsconfig`, `findTsconfig`                            | [`get-tsconfig.ts`](../../src/get-tsconfig.ts)                                                                                                                                                                                                                                                                             | [Configuration discovery](../typescript/v7.0.2/configuration-discovery.md)                                                                                                                                                                                                                                                                                                                                                                                              |
| `readTsconfig`, `getExtendsChain`, `resolveExtendsChain` | [`read-tsconfig.ts`](../../src/read-tsconfig.ts), [`resolve-extends-chain.ts`](../../src/resolve-extends-chain.ts), [`resolve-extends-path.ts`](../../src/resolve-extends-path.ts), [`normalize-compiler-options.ts`](../../src/normalize-compiler-options.ts), [`version-defaults/`](../../src/version-defaults/index.ts) | [Pipeline](../typescript/v7.0.2/configuration-pipeline.md), [JSONC](../typescript/v7.0.2/jsonc-parsing-and-diagnostics.md), [`extends` resolution](../typescript/v7.0.2/extends-resolution.md) and [inheritance](../typescript/v7.0.2/extends-inheritance.md), [config-relative paths](../typescript/v7.0.2/config-relative-paths.md), [option values](../typescript/v7.0.2/compiler-option-values.md) and [defaults](../typescript/v7.0.2/compiler-option-defaults.md) |
| `isFileIncluded`                                         | [`files-matcher.ts`](../../src/files-matcher.ts)                                                                                                                                                                                                                                                                           | [Root-file selection](../typescript/v7.0.2/root-file-selection.md), [wildcard matching](../typescript/v7.0.2/wildcard-matching.md), [UNC paths](../typescript/v7.0.2/unc-paths.md)                                                                                                                                                                                                                                                                                      |
| `resolvePathAlias`                                       | [`paths-matcher.ts`](../../src/paths-matcher.ts), [`utils/typescript-path.ts`](../../src/utils/typescript-path.ts)                                                                                                                                                                                                         | [`paths` and `baseUrl`](../typescript/v7.0.2/paths-and-baseurl.md)                                                                                                                                                                                                                                                                                                                                                                                                      |

Each topic also has 5.9.3 and 6.0.3 notes in the
[TypeScript corpus index](../typescript/README.md#topics).

## `resolvePathAlias` follows TypeScript 5.8 and later

`resolvePathAlias` returns every candidate TypeScript would try, in order: each `paths`
substitution, then the `baseUrl` fallback. Each is TypeScript's
`normalizePath(combinePaths(base, path))`. TypeScript stops at the first candidate that resolves.

The candidate rules are the same from 4.9.5 through 6.0.3: the specifier must be at least as long as
the pattern's prefix and suffix
([`isPatternMatch` at 6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/core.ts)),
an empty capture leaves the target unchanged, and each candidate is normalized against the base. The
normalizer itself changed in 5.8
([microsoft/TypeScript#60812](https://github.com/microsoft/TypeScript/pull/60812), "Write path
normalization without array allocations"): before 5.8 it reduced path components, and from 5.8 it is
a single-pass loop with different results for repeated separators.

**Decision:** follow 5.8 and later, the behavior of 5.8 through 6.x. `resolvePathAlias` does not
know the installed version. Following one rule costs nothing for ordinary paths:

| Inputs compared with `normalizePath(combinePaths(base, path))`                                                               | 4.9.5            | 5.7.3            | 5.9.3 | 6.0.3   |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------- | ----- | ------- |
| 200,000 realistic paths: names, scoped packages, `.`, `..`, POSIX and Windows roots, and URLs with a path, single separators | 0                | 0                | 0     | 0       |
| 200,000 random paths from separators, dots, drives, `file`, `localhost`, `%3a`, and `://`                                    | about 16% differ | about 16% differ | 0     | not run |

Every difference with 4.9.5 and 5.7.3 involves a degenerate input: repeated separators, including
next to the root (`c:///` gives `c:/` before 5.8 and `c://` after), a URL that is only a root
(`file:///d:` gives `file:///d:/` before 5.8), or an unusual URL authority such as `.`.
[`tests/unit/typescript-path.ts`](../../tests/unit/typescript-path.ts) compares the port with
TypeScript's own functions on 20,000 seeded random paths, and
[`tests/integration/paths-matcher-integration.ts`](../../tests/integration/paths-matcher-integration.ts)
compares `resolvePathAlias` with the candidates in `tsc --traceResolution`.

Differences that remain against 5.9.3: `readTsconfig` rewrites a URL `baseUrl`, such as
`file:///store/src`, into a path relative to the config, and `paths: { x: [] }` is accepted where
TypeScript reports TS5066.

## Test suite against each installed TypeScript

The suite compares get-tsconfig with `tsc`. To test version detection too, each run installed the
listed version as the `typescript` development dependency, so both `tsc` and the detected version
change:

| `typescript` | Passed | Failed | Cause                                                                                                                                                                                                         |
| ------------ | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.9.3        | 524    | 0      |                                                                                                                                                                                                               |
| 6.0.3        | 473    | 51     | 15: `tsc` exits with code 2 on deprecation errors such as TS5101 for `baseUrl`, and the helper treats that as a crash. 36: `--showConfig` prints a different set of implied options than get-tsconfig returns |
| 7.0.2        |        |        | Not runnable: TypeScript 7 has no JavaScript API, so the build cannot emit declarations                                                                                                                       |

Reproduce with `pnpm add -D typescript@<version> && pnpm build && pnpm test` in a copy of the
repository.

In the 36 value mismatches, every differing key is an implied option. get-tsconfig returns the eight
`strict` children, `allowSyntheticDefaultImports`, `esModuleInterop`, `resolvePackageJsonExports`,
`resolvePackageJsonImports`, `useDefineForClassFields`, and the `target` that `module: node16`
implies. 6.0.3 `--showConfig` omits them, and instead prints implied `false` values such as
`resolveJsonModule: false` for `moduleResolution: node10`. Checked by hand against TypeScript's
derivation rules, get-tsconfig's value matches 6.0's effective value in each case; this was not
checked with TypeScript's effective-value getters.

**Consequence:** `tsc --showConfig` is not a stable test oracle across versions, because each major
prints a different set of implied options
([configuration pipeline](../typescript/v7.0.2/configuration-pipeline.md#--showconfig-is-not-the-effective-state)).
Comparing with TypeScript's effective values, such as `getStrictOptionValue` and
`getEmitScriptTarget` through the compiler API, would test version-aware defaults directly.

## Evidence gaps

- The per-API differences from TypeScript 7.0.2 were audited on master, not on beta; see this note's
  master version at `f49c262`. On beta, only `resolvePathAlias` and the cases in
  `typescript-parity.ts` were verified, against 5.9.3.
- TypeScript 7 defaults are not modeled, and the suite cannot run against it.
- Native Windows, real UNC shares, and the language service end to end were source-audited but not
  run.

## Re-evaluate when

- A TypeScript 7 entry is added to `version-defaults/`, or the development dependency changes.
- TypeScript changes `normalizePath` again;
  [`tests/unit/typescript-path.ts`](../../tests/unit/typescript-path.ts) fails when the installed
  version disagrees.
