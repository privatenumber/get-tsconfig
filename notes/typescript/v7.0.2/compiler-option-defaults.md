Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# Compiler option defaults

## Representation boundary

An ordinary config begins with an empty `CompilerOptions`; omitted settings are generally computed
by getters, not inserted into the parsed options
([preset](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L887-L898),
[getters](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L195-L299)).
`--showConfig` serializes explicitly stored values, then considers a fixed list of implied values.
It adds an implied value only if a listed direct dependency was explicitly serialized and its
effective value differs from the empty-options result. It does not add strict-family children or
interop flags: those are absent from its implied list
([list](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L32-L50),
[algorithm](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L297-L359)).
Unlike [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L2686-L2710),
`strict: false` does not cause the eight strict children to appear in `--showConfig`.

For example, with `cases/strict/tsconfig.json` containing
`{"compilerOptions":{"strict":false},"files":["a.ts"]}` and an `a.ts` containing `export {};`,
`tsc -p cases/strict --showConfig --pretty false` on 7.0.2 prints the excerpt
`"compilerOptions": { "strict": false }`. The same command on 6.0.3 also prints all eight strict
children as false.

## Headline defaults

| Effective setting | 7.0.2 | Comparison |
| --- | --- | --- |
| `target`, `module`, `moduleResolution` | ES2025, ES2022, Bundler | Same empty chain as 6.0.3; 5.9.3 used ES5, CommonJS, Node10 ([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L195-L237), [ES2025 alias](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L506-L527), [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/utilities.ts#L8969-L9016)) |
| Strict children | On unless the child or `strict` is false | Same effective default as 6.0.3; 5.9.3 defaulted them off ([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L294-L299), [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9368-L9371)) |
| `rootDir` effect | Config directory when a config path exists | Same as 6.0.3 ([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/outputpaths/commonsourcedirectory.go#L59-L75), [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/emitter.ts#L635-L656)) |
| Automatic `types` | None without `"*"` | Same as 6.0.3; 5.9.3 enumerated visible packages when absent ([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L2082-L2093), [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L810-L839)) |
| `noUncheckedSideEffectImports` | True unless explicitly false | Same as 6.0.3 ([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/checker/checker.go#L5300-L5309), [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/checker.ts#L1528-L1545)) |
| `libReplacement` | False unless explicitly true | Same as 6.0.3 ([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/fileloader.go#L651-L655), [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/program.ts#L3835-L3848)) |

## Changes from 6.0.3

The empty-option effective defaults in the table above do not change. The following table covers
the observed changes in the audited computed-option graph and its serialization, including
unsupported configurations, plus the changed literal declaration default and new package
deduplication option. It does not claim to cover every runtime behavior in the compiler. Removed
settings and values are listed in
[compiler option values](./compiler-option-values.md#removed-options-and-values).

| Setting or condition | 6.0.3 | 7.0.2 |
| --- | --- | --- |
| Explicit `moduleResolution: classic` or `node10` | Effective resolution remains the explicitly selected kind; dependent package-map and JSON defaults are false ([source](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9077-L9097)) | Effective resolution falls back from the removed kind to Node16, NodeNext, or Bundler according to module; package-map getters default true. Compilation diagnoses the removed value ([resolution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L223-L256), [diagnostic](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L854-L872)) |
| Omitted resolution with `module: amd`, `system`, `umd`, or `none` | Classic ([source](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9077-L9097)) | Bundler for the still-parsed AMD, System, and UMD; `none` is not in the enum map. These module values are not valid 7.0.2 compilation settings ([getter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L223-L237), [enum map](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/enummaps.go#L171-L186), [diagnostics](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L844-L852)) |
| Explicit `alwaysStrict: false`, `esModuleInterop: false`, or `allowSyntheticDefaultImports: false` | Explicit false overrides their true defaults ([source](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9117-L9133)) | False is a removed value, diagnosed during compilation. These fields are marked for parsing and validation, not general use ([fields](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L122-L133), [diagnostics](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L858-L868)) |
| `stableTypeOrdering` declared default | False ([declaration](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L979-L986)) | True ([declaration](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/declscompiler.go#L634-L642)). Evidence gap: the effect of this option on ordering was not verified. |
| `deduplicatePackages` | No matching 6.0.3 compiler option declaration | New option, defaults true; file loading deduplicates packages unless it is false ([declaration](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/declscompiler.go#L188-L195), [loader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/filesparser.go#L338-L345)) |
| `strict: false` in `--showConfig` | Eight false child values are serialized ([source](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L2686-L2710)) | Children remain effective false but are not serialized unless explicitly present ([getter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L294-L299), [implied list](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L35-L50)) |
| `jsconfig.json` stored preset | Includes `allowSyntheticDefaultImports: true` ([6.0.3 preset](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3745-L3749)) | Stores `allowJs`, `maxNodeModuleJsDepth`, `skipLibCheck`, `noEmit`; no stored synthetic-default flag ([preset](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L887-L897)) |

## Target, module, and resolution

An omitted target is ES2025. An explicit target selects the module when module is omitted: ESNext
selects ESNext, ES2022 and later select ES2022, ES2020 and ES2021 select ES2020, ES2015 through
ES2019 select ES2015, and older parsed targets select CommonJS
([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L195-L221)).
Node16, Node18 and Node20 modules select Node16 resolution, NodeNext selects NodeNext, and other
modules select Bundler unless a supported resolution is explicit
([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L223-L237)).
For an omitted library, ES2025 selects `lib.es2025.full.d.ts`
([library map](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/enummaps.go#L207-L231)).

## Strict family

`noImplicitAny`, `noImplicitThis`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`,
`strictPropertyInitialization`, `strictBuiltinIteratorReturn`, and `useUnknownInCatchVariables`
use an explicit child value when set; otherwise they follow `strict != false`
([getter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L294-L299),
[checker initialization](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/checker/checker.go#L919-L926)).
`alwaysStrict` is not one of these children, and false is removed rather than being a valid override
([validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L854-L868)).

## Config-file root directory

When `rootDir` is absent and a config path exists, the common source directory is the config's
directory; otherwise it is computed from source files. This is an effective value, not a stored
`rootDir` property
([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/outputpaths/commonsourcedirectory.go#L59-L75)).

## Automatic type packages

Without `types`, no automatic type directives are returned. Explicit names are retained; `"*"`
enumerates effective type roots and is replaced at its position in the list
([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L2082-L2126)).

## Side-effect imports

The checker resolves imports without a clause unless `noUncheckedSideEffectImports` is explicitly
false ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/checker/checker.go#L5300-L5309)).

## Library replacement

The loader tries library replacement only when `libReplacement` is true
([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/fileloader.go#L651-L655)).
