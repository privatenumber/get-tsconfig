Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# Compiler option values

## JSON conversion

Config-file property names are case-sensitive: the source-file parser checks the name against the
canonical declaration and treats a mismatch as unknown. CLI names use a case-insensitive name map
([JSON](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L764-L785),
[unknown-option diagnostics](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L204-L235),
[CLI map](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/namemap.go#L15-L22)).
As in 5.9.3, enum strings are lowercased before lookup; primitive types are checked and path-valued
options are normalized relative to the declaring config
([enum conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/commandlineparser.go#L384-L402),
[JSON conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L335-L366),
[path conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L398-L448)).

`es6` and `es2015` still alias each other for target and module. `node` and `node10` still alias
the same resolution value, but 7.0.2 lists `node` first and `--showConfig` serializes that spelling;
5.9.3 and 6.0.3 serialize `node10`
([7.0.2 maps](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/enummaps.go#L145-L157),
[reverse serialization](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L278-L295),
[6.0.3 map](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L1097-L1108)).
The Node10 resolution value is removed for compilation, as detailed below.

## Stored and effective values

Absent values remain absent in the parsed options; the ordinary preset is empty. The `jsconfig.json`
preset stores `allowJs: true`, `maxNodeModuleJsDepth: 2`, `skipLibCheck: true`, and `noEmit: true`.
Unlike 5.9.3, it does not store `allowSyntheticDefaultImports: true`
([7.0.2 preset](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L887-L898),
[5.9.3 preset](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3711-L3724)).
Getters compute effective values separately from stored values. `--showConfig` adds only a fixed set
of implied options; see [compiler option defaults](./compiler-option-defaults.md#representation-boundary)
for the serialization boundary
([getters](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L195-L299),
[implied list](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L32-L50)).

## Computed dependency graph

The following describes effective values, not necessarily output properties. The empty defaults and
conditional differences from 6.0.3 are in [compiler option defaults](./compiler-option-defaults.md).

| Effective option | Dependencies and computation |
| --- | --- |
| `target` | Explicit parsed target, otherwise ES2025 ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L195-L200)) |
| `module` | Explicit module, otherwise selected by effective target ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L202-L221)) |
| `moduleResolution` | Explicit supported resolution; otherwise Node16 for Node16/18/20, NodeNext for NodeNext, Bundler elsewhere. Explicit Classic and Node10 also fall back, and are diagnosed as removed ([getter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L223-L237), [validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L854-L872)) |
| `moduleDetection` | Explicit value; otherwise Force for Node16 through NodeNext, Auto elsewhere ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L239-L248)) |
| `resolvePackageJsonExports`, `resolvePackageJsonImports` | Each defaults true unless explicitly false, independent of resolution getter ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L250-L256)) |
| `resolveJsonModule` | Explicit value; otherwise true for Node20/NodeNext modules or Bundler resolution ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L266-L276)) |
| `allowImportingTsExtensions` | Its own flag or `rewriteRelativeImportExtensions` ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L258-L260)) |
| `isolatedModules`, `preserveConstEnums` | Effective isolation is its flag or `verbatimModuleSyntax`; const-enum preservation is its flag or effective isolation ([isolation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L330-L332), [preservation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L278-L280)) |
| `declaration`, `incremental`, `declarationMap` | Declaration and incremental each follow their flag or `composite`; declaration maps need their flag and effective declaration ([incremental and declarations](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L334-L355)) |
| `allowJs` | Explicit value, otherwise `checkJs` ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L282-L287)) |
| `useDefineForClassFields` | Explicit value, otherwise true for effective target ES2022 or later ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L342-L347)) |
| Strict children | Explicit child, otherwise `strict != false` ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L294-L299)) |

## Important override semantics

Strict children can override `strict` in either direction. `composite: true` makes declaration and
incremental effective even when explicitly false, and validation diagnoses the false values
([strict](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L294-L299),
[declaration and incremental](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L334-L350),
[validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L903-L909)).
Likewise `verbatimModuleSyntax` makes isolation effective even when `isolatedModules` is false;
effective isolation implies const-enum preservation
([getters](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L278-L280),
[isolation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L330-L332)).

## Removed options and values

The compiler's explicit "Removed in TS7" validation covers the complete list below. The first two
rows use TS5102; value-specific removals use TS5108
([validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L803-L876)).

| Removed setting | Condition |
| --- | --- |
| `baseUrl`, `outFile` | Nonempty path. For `baseUrl`, the diagnostic suggests a `paths` wildcard. |
| `downlevelIteration` | Either explicit boolean value. |
| `target` | `es5`. |
| `module` | `amd`, `system`, or `umd`. |
| `moduleResolution` | `classic`, `node`, or `node10`. |
| `alwaysStrict`, `esModuleInterop`, `allowSyntheticDefaultImports` | Explicit `false`; `true` is not rejected by this removed-value check. |

These still have declarations and fields, so `--showConfig` can print them before program validation.
By contrast, nine 6.0.3 option declarations are absent from the 7.0.2 compiler declaration set:
`importsNotUsedAsValues`, `out`, `charset`, `noImplicitUseStrict`,
`suppressExcessPropertyErrors`, `suppressImplicitAnyIndexErrors`, `noStrictGenericChecks`,
`preserveValueImports`, and `keyofStringsOnly`. Unknown config properties receive TS5023 during
compilation, but are not stored or printed by `--showConfig`
([6.0.3 first declaration](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L836-L850),
[remaining 6.0.3 declarations](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L1378-L1659),
[7.0.2 declaration set](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/declscompiler.go#L1-L1262),
[diagnostics](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L204-L235),
[showConfig early return](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L213-L230)).
`target: es3` and `module: none` are absent from the enum maps and produce TS6046 on compilation,
rather than the removed-value diagnostic; the invalid values are omitted from `--showConfig`
([maps](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/enummaps.go#L154-L186),
[enum failure](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/commandlineparser.go#L384-L402)).

Observed with TypeScript 7.0.2, `cases/repro/tsconfig.json` containing
`{"compilerOptions":{"baseUrl":"."},"files":["a.ts"]}` and `a.ts` containing `export {};`:
`tsc -p cases/repro --showConfig --pretty false` prints `"baseUrl": "./"`;
`tsc -p cases/repro --noEmit --pretty false` reports `error TS5102: Option 'baseUrl' has been removed.`
With `importsNotUsedAsValues: "REMOVE"` instead, `--showConfig` prints empty compiler options and
compilation reports `error TS5023: Unknown compiler option 'importsNotUsedAsValues'.`

## Watch options

This release differs materially from 5.9.3 and 6.0.3. The config-file root declaration omits
`watchOptions`, both config parse paths omit its conversion, and the `--showConfig` output type has
no watch-options field. Consequently the earlier config-file behavior of lowercasing watch enums and
absolutizing exclude lists does not apply to 7.0.2 config-file watch options
([root declarations](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L55-L63),
[source-file parser](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L180-L212),
[object parser](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L924-L949),
[output fields](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L52-L60)).

Separate CLI watch declarations and enum maps still exist, including the new `watchInterval`;
their parser has fields for all three watch enums, the boolean and exclusion lists
([declarations](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/declswatch.go#L8-L88),
[maps](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/enummaps.go#L234-L255),
[parser](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsinghelpers.go#L489-L515)).
The watch-interval getter defaults to 2000 ms
([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/watchoptions.go#L47-L53)).
This does not establish that every declared CLI strategy is implemented by the runtime watcher.

Observed with `cases/repro/tsconfig.json` containing
`{"watchOptions":{"watchFile":"UseFsEvents","excludeFiles":["x.ts"]},"files":["a.ts"]}` and
`a.ts` containing `export {};`: `tsc -p cases/repro --showConfig --pretty false` on 6.0.3 prints
`"watchFile": "usefsevents"` and an absolute `excludeFiles` entry; on 7.0.2 it prints no
`watchOptions` field.
