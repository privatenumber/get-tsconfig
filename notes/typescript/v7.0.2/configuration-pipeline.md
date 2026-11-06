Verified: TypeScript 7.0.2, commit [`2bd066d87f5bafd315be9f40889d0a60b9e58e0b`](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L159-L213), 2026-11-05.

# Configuration pipeline

## End-to-end CLI path

After choosing a config, `tsc` wraps command-line raw options under `compilerOptions`, creates an
extended-config cache, and calls `GetParsedCommandLineOfConfigFile`. An unreadable file is an
unrecoverable read error. Otherwise the loader parses a JSON source file and passes its directory to
`ParseJsonSourceFileConfigFileContent`
([CLI](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L199-L225),
[loader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1801-L1841)).

The object and source-file entry points converge on a worker. Its stages are:

1. Parse the root and its `extends` graph.
2. Merge caller-provided compiler options, then substitute `${configDir}`.
3. Validate file specifications, apply their defaults and substitutions, and enumerate root files.
4. Resolve project references and return the parsed command line.

The base for filenames and references is the directory containing `configFileName`, or `basePath`
when no filename is supplied
([entry points](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L726-L741),
[object entry](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L869-L875),
[worker and base](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1180-L1213),
[specifications](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1257-L1309),
[roots and references](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1323-L1389)).

This sequence is broadly unchanged from [5.9.3](../v5.9.3/configuration-pipeline.md) and
[6.0.3](../v6.0.3/#configuration-pipeline), but the Go worker does not populate watch options: its
`WatchOptions` return field and watch-option merge are commented out
([result](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1370-L1381),
[inheritance](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1160-L1168)).

Observed on 2026-11-05 with npm compilers named `tsc6` (6.0.3) and `tsc7` (7.0.2). In `/tmp/x`,
`a.ts` exists and `tsconfig.json` is
`{"watchOptions":{"watchFile":"fixedPollingInterval"},"files":["a.ts"]}`:

```sh
tsc6 --showConfig -p /tmp/x --pretty false
# includes: "watchOptions": { "watchFile": "fixedpollinginterval" }
tsc7 --showConfig -p /tmp/x --pretty false
# { "compilerOptions": {}, "files": [ "./a.ts" ] }
```

## Precedence of API-provided options

The worker overlays `existingOptions` after parsing inheritance and before config-directory
substitution. The merge copies nonzero source fields and uses `existingOptionsRaw` to identify
explicit `null` fields that must clear the target
([worker](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1207-L1210),
[merge](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsinghelpers.go#L570-L615)).
Unlike the 5.9.3 worker, this Go API has no existing watch-options argument
([5.9.3 worker](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3025-L3052),
[7.0.2 signature](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1186-L1197)).

## Four configuration representations

### JSON source file

The source holds syntax and parse diagnostics; `ParsedCommandLine.ConfigFile` retains that source
and validated specifications. Its diagnostics are combined with `Errors` for compilation
([source construction](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L277-L297),
[aggregation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsedcommandline.go#L327-L333)).

### Raw object

`Raw` is converted JSON with inherited `files`, `include`, and `exclude` potentially copied into it.
It is not the effective options object; `--showConfig` serializes parsed compiler options and
validated specifications instead
([inheritance](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1148-L1165),
[serializer](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L74-L96)).

### Parsed command line

`ParsedCommandLine` holds parsed compiler options, type acquisition, root names, project
references, source, raw JSON, and errors. Wildcard metadata is computed separately; root names are
enumerated from validated specifications, not copied from `include`
([representation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsedcommandline.go#L27-L40),
[worker result](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1323-L1332),
[returned fields](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1370-L1389)).

### Effective compiler values

Go compiler options retain unset tristates. Getters calculate values such as `allowJs` and strict
family flags separately: an unset strict-family flag is enabled unless `strict` is explicitly false
([getters](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L282-L299)).

## `--showConfig` is not the effective state

The serializer writes stored options and then considers a fixed list of implied options. An entry is
added only if it is absent, one of its listed dependencies is explicitly provided, and its computed
value differs from the value with empty options. The provided-key set is built once before the loop
([implied list](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L21-L50),
[algorithm](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L297-L359)).
The list does not contain strict-family options, so `strict: false` does not serialize their false
values even though those are effective. This differs from 6.0.3; 5.9.3 instead printed strict-family
true values for `strict: true`
([6.0.3 computation and serialization](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L2661-L2708),
[5.9.3 serialization](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L2625-L2677)).

Observed with the npm compilers on 2026-11-05. The input directory `/tmp/x` contains `a.ts` with
`export function f(a) { return a }` and the indicated `tsconfig.json`; `tsc6` and `tsc7` are the
6.0.3 and 7.0.2 `tsc` executables:

```sh
# tsconfig.json: {"compilerOptions":{"strict":false},"files":["a.ts"]}
tsc6 --showConfig -p /tmp/x --pretty false
# compilerOptions includes: "strict": false, "noImplicitAny": false, "strictNullChecks": false
tsc7 --showConfig -p /tmp/x --pretty false
# compilerOptions: { "strict": false }
tsc7 --noEmit -p /tmp/x --pretty false
# no output
# With tsconfig.json: {"files":["a.ts"]}
tsc7 --noEmit -p /tmp/x --pretty false
# /tmp/x/a.ts(1,19): error TS7006: Parameter 'a' implicitly has an 'any' type.
```

The commands demonstrate an effective strict default not printed by `--showConfig` and an explicit
false setting that suppresses it. The complete diagnostic channels and `--showConfig` behavior on
invalid extended configs are described in [JSONC parsing and diagnostics](./jsonc-parsing-and-diagnostics.md).
