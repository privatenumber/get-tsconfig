# TypeScript compatibility

Verified 2026-11-05 against `typescript@5.9.3`, `typescript@6.0.3`, and `typescript@7.0.2`, at
get-tsconfig commit `ae9c0c6d5c51f8a5a44ae4042a3e4771c28ceda8`.

`createPathsMatcher` changed after that commit, so its entries below describe the current code. It
now builds every candidate with a port of TypeScript 5.9.3's `combinePaths` and `normalizePath`
([`typescript-path.ts`](../../src/paths-matcher/typescript-path.ts)), and a test compares its
candidates with the ones `tsc` tries for overlapping patterns, empty captures, rooted and
backslash specifiers, and URLs
([`create-paths-matcher.ts`](../../tests/specs/create-paths-matcher.ts)).
The test-suite counts below are from the audited commit.

## get-tsconfig follows TypeScript 5.9

The test suite compares get-tsconfig with the `tsc` installed as a devDependency,
`typescript@~5.9.3` ([`package.json`](../../package.json)).
[`tests/utils/typescript-helpers.ts`](../../tests/utils/typescript-helpers.ts) runs
`tsc --showConfig` for parsing tests and `tsc --traceResolution` for `paths` tests. `parseTsconfig`
computes implied options with 5.9 rules, for example expanding `strict: true` into its child options
in [`normalizeCompilerOptions`](../../src/parse-tsconfig/index.ts#L341-L346).

TypeScript 6.0 changed many defaults, and TypeScript 7.0 removed options and changed resolution.
Whether get-tsconfig should follow a newer release is an open project decision. This note records
how far each release is from the current behavior, so that decision can be made with evidence.

## Which TypeScript behavior each API follows

| API                           | Source                                                                                           | TypeScript behavior it reimplements                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getTsconfig`, `findTsconfig` | [`get-tsconfig.ts`](../../src/get-tsconfig.ts)                                                   | [Configuration discovery](../typescript/v7.0.2/configuration-discovery.md), including the language service's project selection ([`get-tsconfig.ts:86`](../../src/get-tsconfig.ts#L86) cites tsserver)                                                                                                                                                                                                                                                                   |
| `parseTsconfig`               | [`parse-tsconfig/`](../../src/parse-tsconfig/), [`read-jsonc.ts`](../../src/utils/read-jsonc.ts) | [Pipeline](../typescript/v7.0.2/configuration-pipeline.md), [JSONC](../typescript/v7.0.2/jsonc-parsing-and-diagnostics.md), [`extends` resolution](../typescript/v7.0.2/extends-resolution.md) and [inheritance](../typescript/v7.0.2/extends-inheritance.md), [config-relative paths](../typescript/v7.0.2/config-relative-paths.md), [option values](../typescript/v7.0.2/compiler-option-values.md) and [defaults](../typescript/v7.0.2/compiler-option-defaults.md) |
| `createFilesMatcher`          | [`files-matcher.ts`](../../src/files-matcher.ts)                                                 | [Root-file selection](../typescript/v7.0.2/root-file-selection.md), [wildcard matching](../typescript/v7.0.2/wildcard-matching.md), [UNC paths](../typescript/v7.0.2/unc-paths.md)                                                                                                                                                                                                                                                                                      |
| `createPathsMatcher`          | [`paths-matcher/`](../../src/paths-matcher/)                                                     | [`paths` and `baseUrl`](../typescript/v7.0.2/paths-and-baseurl.md)                                                                                                                                                                                                                                                                                                                                                                                                      |

The links point to the 7.0.2 notes. Each topic also has 5.9.3 and 6.0.3 notes, listed in the
[TypeScript corpus index](../typescript/README.md#topics).

## Test suite against each release

Running the existing test suite with each compiler shows how far each release is from get-tsconfig:

| `tsc` | Passed | Failed | Main cause of new failures                                                                                                                |
| ----- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 5.9.3 | 217    | 3      | None. The Yarn PnP test fails in this environment even without the changes below, and the two "error cases" tests fail because of step 2. |
| 6.0.3 | 177    | 43     | `--showConfig` prints 6.0's implied defaults, such as the `strict` children and `esModuleInterop`, which `parseTsconfig` does not compute |
| 7.0.2 | 160    | 60     | 6.0's defaults, plus the 7.0 changes listed below                                                                                         |

To reproduce, copy the repository, then change `tests/utils/typescript-helpers.ts` in the copy:

1. Read the compiler from an environment variable:
   `const tscPath = process.env.TSC_PATH ?? path.resolve('node_modules/.bin/tsc');`.
2. In `getTscResolution`, pass `reject: false` to `execa`. 6.0.3 reports deprecation errors and
   7.0.2 reports removed options for some fixtures, and without this change the non-zero exit hides
   the resolution trace. Two "error cases" tests then fail, because they expect `tsc` to fail.

Then run
`TSC_PATH=<typescript@version>/node_modules/.bin/tsc npx tsx --conditions=development tests` once
per version. The table counts come from runs with both changes. Without step 2, 6.0.3 reports 56
failures instead of 43, because tests that only look at the resolution trace fail on the non-zero
exit.

## Differences from TypeScript 7.0.2

Each entry names the get-tsconfig source, the TypeScript 7.0.2 behavior, and whether the difference
also exists against 5.9.3. "Not compared" means the entry was checked only against 7.0.2.

### `parseTsconfig`

- **Implied options follow 5.9.** [`index.ts:341-524`](../../src/parse-tsconfig/index.ts#L341-L524)
  computes 5.9-style values. For `target: es2020`, it yields `module: es6` and Classic resolution,
  where 7.0.2 computes `module: es2020` and `useDefineForClassFields: false`. It also serializes
  Node10 resolution as `node10`, where 7.0.2 prints `node`. Matches 5.9.3. See
  [compiler option defaults](../typescript/v7.0.2/compiler-option-defaults.md).
- **`--showConfig` output differs by design in 7.0.2.** 7.0.2 no longer prints the `strict`
  children, `compileOnSave`, or an empty `exclude`, while get-tsconfig returns them. These are
  serialization differences, not different effective options. See
  [configuration pipeline](../typescript/v7.0.2/configuration-pipeline.md#--showconfig-is-not-the-effective-state).
- **`watchOptions` are kept.** [`index.ts:285-313`](../../src/parse-tsconfig/index.ts#L285-L313)
  parses, inherits, and normalizes them. 7.0.2 ignores config-file `watchOptions` entirely. Matches
  5.9.3. See [compiler option values](../typescript/v7.0.2/compiler-option-values.md#watch-options).
- **Removed options are kept.** [`index.ts:535-538`](../../src/parse-tsconfig/index.ts#L535-L538)
  keeps `importsNotUsedAsValues`, which 7.0.2 reports as unknown (TS5023). Matches 5.9.3.
- **`null` in an `extends` array throws a `TypeError`.** `parseTsconfig` on
  `{"extends": [null, "./base.json"]}` throws `Cannot read properties of null (reading '0')` from
  [`resolve-extends-path.ts:78`](../../src/parse-tsconfig/resolve-extends-path.ts#L78), reached
  through [`index.ts:210`](../../src/parse-tsconfig/index.ts#L210). 7.0.2 ignores the element. 5.9.3
  and 6.0.3 report TS5024, so failing matches 5.9.3, but the error is accidental rather than a
  diagnostic. See [`extends` resolution](../typescript/v7.0.2/extends-resolution.md#accepted-shape).
- **Package `extends` resolution.**
  [`resolve-extends-path.ts:40`](../../src/parse-tsconfig/resolve-extends-path.ts#L40) uses the
  `require` and `types` conditions but not `node`. Lines 97-99 do not resolve package imports
  (`#...`). Lines 172-177 accept extensionless and `.ts` package files when `package.json` exists,
  which 7.0.2 rejects during compilation. Not compared.
- **Path rebasing.** [`index.ts:78-140`](../../src/parse-tsconfig/index.ts#L78-L140) does not rebase
  inherited `outFile` or `tsBuildInfoFile`, and prefixes rooted inherited file specifications. A
  differently cased `${CONFIGDIR}` rebases differently. Not compared.
- **`jsconfig.json`.** [`index.ts:174-185`](../../src/parse-tsconfig/index.ts#L174-L185) does not
  apply TypeScript's `jsconfig.json` preset, such as `allowJs: true`. Not compared.
- **UNC paths on POSIX.** [`index.ts:584`](../../src/parse-tsconfig/index.ts#L584) collapses the
  leading double slash of a UNC path. Not compared.

### `getTsconfig`

- **Search scope.** [`get-tsconfig.ts:17`](../../src/get-tsconfig.ts#L17) searches one config name
  and continues past `node_modules`. The 7.0.2 language service also searches `jsconfig.json`, falls
  back from a custom name, and stops at `node_modules`. Not compared. See
  [configuration discovery](../typescript/v7.0.2/configuration-discovery.md).

### `createFilesMatcher`

- **JSON includes.** [`files-matcher.ts:29-53,225-228`](../../src/files-matcher.ts#L29-L53) rejects
  `a.json` for `{"resolveJsonModule": true, "include": ["*.json"]}`; 7.0.2 selects it. Not compared.
- **Extension priority.** With `allowJs`, same-basename `a.ts` and `a.js` are both accepted; 7.0.2
  selects only `a.ts`. Not compared.
- **`?` wildcard.** [`files-matcher.ts:193-200`](../../src/files-matcher.ts#L193-L200) lets `?a.ts`
  match `.a.ts`, which 7.0.2 rejects, and treats an emoji as two characters, where 7.0.2 matches one
  code point. `node_modul?s/a.ts` matches `node_modules/a.ts` only in get-tsconfig. Not compared.
- **`.min.js`.** `a.?in.js` matches `a.min.js`, and `*/a.ts` matches `b.min.js/a.ts`, only in
  get-tsconfig. Not compared.
- **Invalid and missing specifications.** `include: ["src/**"]` matches `src/a.ts`, but 7.0.2
  rejects the pattern. An include for a missing file matches without a filesystem check. Not
  compared.
- **`checkJs`.** [`files-matcher.ts:42`](../../src/files-matcher.ts#L42) does not derive `allowJs`
  from `checkJs` for a raw config; `parseTsconfig` output does derive it. Not compared.
- **Literal case.** [`files-matcher.ts:221`](../../src/files-matcher.ts#L221) compares literal
  `files` case-sensitively. On a case-insensitive filesystem, 7.0.2 selects `a.ts` for
  `files: ["A.ts"]`. Not compared.

### `createPathsMatcher`

The matcher returns every candidate TypeScript 5.9.3 would try, in order; TypeScript stops at the
first one that resolves. Two differences remain against 5.9.3, and the rest are from 7.0.2.

Against 5.9.3:

- **A URL `baseUrl` is rewritten.** `parseTsconfig` resolves `baseUrl` with Node's `path` and
  stores it relative to the config ([`parse-tsconfig/index.ts:238-249`](../../src/parse-tsconfig/index.ts#L238-L249)),
  so `file:///store/src` becomes a directory under the config. 5.9.3 keeps the URL and tries
  `file:///store/src/a` for `@/a` with `@/*: ["./*"]`.
- **Invalid targets.**
  [`parse-tsconfig/index.ts:610-615`](../../src/parse-tsconfig/index.ts#L610-L615) throws on
  non-string targets, and `x: []` is accepted where 5.9.3 and 7.0.2 report TS5066 (`Substitutions
  for pattern 'x' shouldn't be an empty array`). 7.0.2 drops non-string targets; 5.9.3 was not
  compared for them.

Against 7.0.2:

- **`baseUrl` is still used.** Bare specifiers that match no pattern fall back to `baseUrl`
  ([`paths-matcher/index.ts:120`](../../src/paths-matcher/index.ts#L120)). 7.0.2 removed `baseUrl`
  (TS5102) and does not try that candidate. See
  [`paths` and `baseUrl`](../typescript/v7.0.2/paths-and-baseurl.md).
- **Bare targets.** A bare target is accepted when `baseUrl` is set
  ([`paths-matcher/index.ts:34`](../../src/paths-matcher/index.ts#L34)), as in 5.9.3. 7.0.2 reports
  TS5090 either way, though it can still resolve them.
- **An empty capture leaves `*` in the target.** For an exact key such as `x: ["./b/*"]`, or a
  wildcard key whose capture is empty, the target is used unchanged, so `*` stays where it is: the
  candidate is `/tmp/x/b/*`, and `./src/*/` gives `/tmp/x/src/*/`
  ([`paths-matcher/index.ts`](../../src/paths-matcher/index.ts), as in
  [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L3168)).
  7.0.2 substitutes the empty capture instead.
- **`$` patterns in the capture.** The capture is passed to `String.prototype.replace`, as in
  5.9.3, so `$&` inserts the matched `*`: `p$&` against `p*: ["./s/*"]` gives `/tmp/x/s/*`. 7.0.2
  uses Go's literal `strings.Replace`
  ([`resolver.go`](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1270-L1278))
  and tries `./s/$&`.

## Evidence gaps

- Entries marked "Not compared" may be existing bugs against 5.9.3 or new TypeScript 7 differences.
  Compare each with 5.9.3 before deciding whether to fix it.
- Native Windows, real UNC shares, and the language service end to end were source-audited but not
  run.

## Re-evaluate when

- The project decides to follow TypeScript 6 or 7 defaults, or raises its `typescript`
  devDependency.
- A new TypeScript snapshot is added to [`notes/typescript/`](../typescript/README.md).
