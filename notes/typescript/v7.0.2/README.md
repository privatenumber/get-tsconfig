# TypeScript 7.0.2

This full baseline is pinned to TypeScript 7.0.2, tag `typescript/v7.0.2` in
[`microsoft/typescript-go`](https://github.com/microsoft/typescript-go) at
[`2bd066d87f5bafd315be9f40889d0a60b9e58e0b`](https://github.com/microsoft/typescript-go/tree/2bd066d87f5bafd315be9f40889d0a60b9e58e0b).

TypeScript 7 is a rewrite of the compiler in Go, so every topic was re-audited against the Go source
rather than carried forward from 6.0.3. Each note cites typescript-go at the pinned commit and
states where behavior differs from 5.9.3 and 6.0.3. Observed behavior was checked with the
`typescript@5.9.3`, `typescript@6.0.3`, and `typescript@7.0.2` npm packages on 2026-11-05.

## Audited topics

| Topic                                                             | Note                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| Parsing stages, configuration representations, and `--showConfig` | [Configuration pipeline](./configuration-pipeline.md)               |
| JSONC grammar, recovery, and diagnostic channels                  | [JSONC parsing and diagnostics](./jsonc-parsing-and-diagnostics.md) |
| CLI discovery and language-service project selection              | [Configuration discovery](./configuration-discovery.md)             |
| Relative, absolute, and package-valued inheritance targets        | [`extends` resolution](./extends-resolution.md)                     |
| Multi-parent merge order and inherited fields                     | [`extends` inheritance](./extends-inheritance.md)                   |
| Declaring-config path ownership and `${configDir}`                | [Config-relative paths](./config-relative-paths.md)                 |
| UNC path normalization and config file specifications             | [UNC paths](./unc-paths.md)                                         |
| Stored and computed values, removed options, and watch options    | [Compiler option values](./compiler-option-values.md)               |
| Effective defaults and how `--showConfig` prints them             | [Compiler option defaults](./compiler-option-defaults.md)           |
| Literal roots, wildcard roots, extensions, and output exclusions  | [Root-file selection](./root-file-selection.md)                     |
| Wildcard operators, hidden and package paths, and `.min.js`       | [Wildcard matching](./wildcard-matching.md)                         |
| `paths` resolution after the removal of `baseUrl`                 | [`paths` and `baseUrl`](./paths-and-baseurl.md)                     |

## Largest changes from 6.0.3

- **`baseUrl` is removed.** It reports TS5102 and is not used for resolution. `paths` resolves from
  the declaring config's directory, and bare `paths` targets report TS5090. See
  [`paths` and `baseUrl`](./paths-and-baseurl.md).
- **Config-file `watchOptions` are ignored.** The root declaration is commented out, so they are
  neither parsed, inherited, nor printed by `--showConfig`. See
  [compiler option values](./compiler-option-values.md#watch-options).
- **`--showConfig` prints less.** It omits `compileOnSave`, an empty `exclude`, strict-family
  children of `strict`, and diagnostics from extended configs. It is a weaker reference for the
  effective configuration than in earlier releases. See
  [configuration pipeline](./configuration-pipeline.md#--showconfig-is-not-the-effective-state) and
  [compiler option defaults](./compiler-option-defaults.md#representation-boundary).
- **Options deprecated in 6.0 are removed,** for example `importsNotUsedAsValues`, which now reports
  TS5023 as unknown. See
  [compiler option values](./compiler-option-values.md#removed-options-and-values).
- **`extends` ignores `null` array elements,** which 5.9.3 and 6.0.3 reject with TS5024. See
  [`extends` resolution](./extends-resolution.md#accepted-shape).
- **Wildcard `?` matches one Unicode code point,** and the `.min.js` filter also applies to wildcard
  directory components. See [wildcard matching](./wildcard-matching.md).
- **The language service selects projects by program membership,** not only by root patterns. See
  [configuration discovery](./configuration-discovery.md#language-service-project-selection).

## Known future change

TypeScript 7.1, in beta on 2026-11-05, adds content mappers. When `tsc` runs with
`--runExternalCode`, a directory `include` also selects files whose extensions a registered mapper
handles, such as `.md`
([`tsconfigparsing.go` on `main` at `89d5d5b`](https://github.com/microsoft/typescript-go/blob/89d5d5b2849a0db0957065889ca58536fa6d2e4a/internal/tsoptions/tsconfigparsing.go#L1424-L1456)).
`internal/tsoptions/contentmappers.go` does not exist at the 7.0.2 commit, so this baseline does not
cover it. Audit it in a 7.1 snapshot once 7.1 is stable.
