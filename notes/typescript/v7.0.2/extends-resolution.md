Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# `extends` resolution

## Accepted shape

The config source-file path accepts a string or an array of paths. Array strings are resolved in
order; the resolver diagnoses other surviving element types
([declaration](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L46-L53),
[resolution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L498-L545)).
The JSON source-file converter drops `null` array elements before this resolver sees them
([array conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L664-L691),
[null conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L819-L826)).
This is specific to the source-file path; it does not establish the behavior of object API inputs.

For `{"extends":[null,"./base.json"]}` with `base.json` containing
`{"compilerOptions":{"jsx":"react"}}` and an empty `file.ts`, the commands below were run in the
fixture directory. Paths to compiler installations are represented by `$TSC5`, `$TSC6` and `$TSC7`,
the `tsc` executables from `typescript@5.9.3`, `typescript@6.0.3` and `typescript@7.0.2`:

```sh
"$TSC5" --showConfig
"$TSC6" --noEmit --skipLibCheck
"$TSC7" --noEmit --skipLibCheck
```

6.0.3 exits 2 with `TS5024: Compiler option 'extends' requires a value of type string.`; 7.0.2 exits
0 and inherits `jsx: "react"`. TypeScript 5.9.3 `--showConfig` also reports TS5024 for this input. An
empty string has a dedicated diagnostic when module resolution fails
([empty-string branch](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L571-L580)).

## Path classification

Slashes are normalized before classification. Rooted paths and paths starting `./` or `../` are
resolved relative to the containing config. The exact file is tried first; if it is absent and the
name does not end in `.json`, `.json` is appended. Other requests use module resolution
([classification and lookup](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L547-L580)).
This boundary and the JSON suffix probe match
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3646-L3677)
and [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3612-L3644).

## Package resolution mode

Package config requests use a dedicated NodeNext resolver with CommonJS mode and JSON extensions,
regardless of the consuming config's module resolution setting
([entry](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L2077-L2080),
[config state](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L371-L376)).
Its conditions are `require`, `types`, and `node`; `default` also matches. Conditional target keys
are visited in declaration order, not condition-list order
([conditions](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1922-L1941),
[conditional targets](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L834-L864),
[matching](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1905-L1912)).
Ancestor `node_modules` directories are searched; scoped package names and subpaths are split
before selecting the package directory
([ancestor walk](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L981-L1025),
[package split](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1057-L1068)).

Successful external, non-relative resolutions normally use the host's realpath unless symlinks are
preserved; config lookup constructs options with only NodeNext resolution, so it uses that default
([canonicalization](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1157-L1169),
[config options](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L2077-L2080)).
Further inheritance starts at the resolved file's directory
([recursive parse](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1026-L1033)).
This matches [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L224-L252)
and [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L221-L250).
The distinction matters for pnpm's [symlinked dependency layout](../../pnpm/v10.19.0/symlinked-node-modules-layout.md).

## Package exports and fallbacks

Truthy package `exports` takes priority over the candidate's file and directory fallbacks; a
top-level falsy value such as `null` does not enter that branch
([lookup boundary](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1100-L1139)).
Exact, prefix and one-star subpath keys are considered, and target paths are validated before
loading. A `null` target returns an unresolved result rather than trying the next conditional or
array target
([subpaths](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L702-L740),
[target validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L743-L806),
[null target](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L865-L882)).
This retains the 6.0.3 null-target behavior
([6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L2855-L2859)).
The resolver also recognizes `#` package imports, including the 6.0.3 `#/` form
([imports dispatch](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L544-L553),
[imports resolution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L635-L667),
[NodeNext features](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/types.go#L38-L44)).

Without a blocking exports result, package metadata can provide a `tsconfig` path; otherwise the
directory lookup uses `tsconfig` with the JSON suffix probe
([metadata field](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1740-L1746),
[directory fallback](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1619-L1663),
[JSON probe](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1532-L1559)).
An extensionless package file is not itself a candidate; the resolver probes the `.json` form.
Likewise, a requested `.ts` file is not itself accepted as a JSON config
([file loading](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1420-L1450),
[extension handling](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1532-L1559)).

### Diagnostic observation

Unlike 6.0.3, 7.0.2 `--showConfig` can exit successfully despite errors collected while parsing
`extends`. The config-loading function returns those errors inside the parsed command line, while
the CLI's `--showConfig` branch returns before reporting them
([parsed errors](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1370-L1382),
[loader return](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1821-L1841),
[CLI branch](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L213-L230)).
Successful JSON output alone therefore does not prove successful resolution.

The following fixtures each contain an empty `file.ts` and the indicated `tsconfig.json` and
package files. For each fixture, run the following commands in its directory with the versioned
executables defined above:

```sh
"$TSC6" --showConfig
"$TSC6" --noEmit --skipLibCheck
"$TSC7" --showConfig
"$TSC7" --noEmit --skipLibCheck
```

| Fixture | Input in addition to `file.ts` | 6.0.3 `--showConfig` | 7.0.2 `--showConfig` | Both `--noEmit` |
| --- | --- | --- | --- | --- |
| Extensionless | `extends: "dep/tsconfig"`; JSON content at `node_modules/dep/tsconfig` only | TS6053 | Exit 0, empty options | TS6053 |
| Other extension | `extends: "dep/tsconfig.ts"`; JSON content at that package path only | TS6053 | Exit 0, empty options | TS6053 |
| Missing condition | `extends: "dep"`; `exports: {"asdf":"./some-config.json"}`; both target and `tsconfig.json` exist | TS6053 | Exit 0, empty options | TS6053 |
| Missing subpath | `extends: "dep/missing"`; `exports: {"./config":"./some-config.json"}` | TS6053 | Exit 0, empty options | TS6053 |
| Root blocked | `extends: "dep"`; `exports: {"./*":null}` and a package `tsconfig.json` | TS6053 | Exit 0, empty options | TS6053 |
| Symlink | `extends: "shared-config"`; `node_modules/shared-config -> ../../linked/shared-config`; the linked config extends `dep`, present only under the consumer's `node_modules` | TS6053 at linked config | Exit 0, empty options | TS6053 at linked config |

For example, the other-extension fixture produces `tsconfig.json(1,12): error TS6053: File
'dep/tsconfig.ts' not found.` with both normal compilations. The symlink fixture produces
`../linked/shared-config/tsconfig.json(1,12): error TS6053: File 'dep' not found.` with both normal
compilations. In these six cases the differing `--showConfig` result is a diagnostic-reporting
difference, not evidence that TypeScript 7 resolved the rejected target.
Adding `node_modules/dep/package.json` containing `{}` to either the extensionless or
other-extension fixture leaves both normal compilations reporting the same TS6053 diagnostics.

## Extended-config cache

The parser accepts an extended-config cache keyed by the host-canonicalized config path. It bypasses
the cache for a path already in the active resolution stack, then preserves cached read and parse
errors along with the parsed result
([cache interface](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L154-L162),
[cache selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L972-L1006),
[entry creation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1009-L1034)).
