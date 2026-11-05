Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# `extends` inheritance

## Graph traversal and circularity

Each config is identified by a normalized path using the host's case-sensitivity. A path already in the active
resolution stack produces TS18000; the current config is retained as raw data but does not supply
parsed options at the cycle boundary
([cycle check](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1037-L1062),
[path canonicalization](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L979-L991)).
The stack is appended before visiting parents; the code explicitly intends sibling branches of a
diamond graph to have independent ancestry
([branch traversal](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1135-L1146)).
This retains the active-ancestry cycle rule of
[5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3371-L3409)
and [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3405-L3493).

The CLI's reporting changed. In a directory containing empty `file.ts` and
`tsconfig.json` with `{"extends":"./tsconfig.json"}`, run these commands using the respective
version's `tsc` executable. `$TSC6` and `$TSC7` refer to the executables from `typescript@6.0.3`
and `typescript@7.0.2`, respectively:

```sh
"$TSC6" --showConfig
"$TSC6" --noEmit --skipLibCheck
"$TSC7" --showConfig
"$TSC7" --noEmit --skipLibCheck
```

6.0.3 reports `TS18000: Circularity detected while resolving configuration: /tmp/x/tsconfig.json ->
/tmp/x/tsconfig.json` for both commands. 7.0.2 `--showConfig` exits 0 with empty compiler options
and `"files": ["./file.ts"]`; normal compilation exits 1 with `TS18000: Circularity detected while
resolving configuration: {0}`. The Go cycle diagnostic is constructed without a path-chain
argument, and `--showConfig` returns before parsed diagnostics are reported
([diagnostic construction](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1048-L1054),
[CLI branch](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L213-L230)).
The successful `--showConfig` result is not evidence that the cycle is accepted by normal
compilation.

## Compiler option precedence

Multiple parents are applied left to right; later parent options replace earlier ones. The child's
options merge last. Explicit `null` compiler options clear an inherited value via the raw source
map, while ordinary nonzero parsed values are copied
([parent and child merge](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1123-L1165),
[merge implementation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsinghelpers.go#L566-L615)).
These precedence rules match
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3405-L3493)
and [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3400-L3450).

For example, with `base.json` containing `{"compilerOptions":{"jsx":"react"}}`, the child
`{"extends":"./base.json","compilerOptions":{"jsx":null}}` and an empty `file.ts`, both
`"$TSC6" --showConfig` and `"$TSC7" --showConfig` exit 0 with `"compilerOptions": {}`.

## `files`, `include`, and `exclude`

Each property inherits as a complete array, not a concatenation. Later parents replace earlier
arrays; any own property blocks a parent's array. Relative inherited entries are rebased from the
parent config's directory, except rooted paths and `${configDir}` templates
([selection and rebasing](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1080-L1125),
[parent order and assignment](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1135-L1156)).
The properties are independent. A child `files: []` does not itself block a parent's `include`.

The own-property test is a change from 5.9.3 and 6.0.3: an own `null` now blocks inherited
`files`, `include`, or `exclude` rather than being treated as absent. The later raw-list extraction
treats `null` as no list; if neither `files` nor `include` is present, default inclusion applies
([own-property check](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1086-L1092),
[raw list extraction](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1215-L1235),
[default include](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1257-L1277),
[6.0.3 inheritance](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3405-L3493)).

For example, create empty `file.ts` and `only.ts`, `base.json` containing
`{"include":["only.ts"]}`, and `tsconfig.json` containing
`{"extends":"./base.json","include":null}`. Running `"$TSC6" --showConfig` yields
`"files":["./only.ts"]` and `"include":["only.ts"]`; `"$TSC7" --showConfig` yields
`"files":["./file.ts","./only.ts"]` and no `include` property. Both commands exit 0. TypeScript
5.9.3 `--showConfig` also returns only `./only.ts` and the inherited `include`.

## Watch options

Unlike 5.9.3 and 6.0.3, the 7.0.2 config parser does not populate parsed watch options: the
declaration, parsed fields, and merge are commented out, and the returned parsed options omit them
([declaration](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L55-L62),
[parsed fields](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L171-L188),
[unimplemented merge](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1165-L1169),
[returned options](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1370-L1382)).
The older implementation merges parent and child properties
([5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3417-L3420),
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3405-L3493)).

With empty `file.ts`, a base containing
`{"watchOptions":{"synchronousWatchDirectory":true,"excludeDirectories":["a","b"]}}`, and a
child containing `{"extends":"./base.json","watchOptions":{"fallbackPolling":"fixedinterval",
"excludeDirectories":["c"]}}`, run `"$TSC6" --showConfig` and `"$TSC7" --showConfig` in the
fixture directory. 6.0.3 outputs `synchronousWatchDirectory: true`, `fallbackPolling:
"fixedinterval"`, and `excludeDirectories: ["/tmp/x/c"]`; 7.0.2 outputs no `watchOptions`.
Both exit 0. This verifies the output difference and, together with the parser source above, the
absence of inherited parsed watch options. It does not by itself measure watch-mode behavior.

Two non-inheritance controls also differ. With no `extends` and an empty `file.ts`, run both
`"$TSC6" --showConfig` and `"$TSC7" --showConfig` on each of these configs:

- `{"watchOptions":{"excludeFiles":["file.ts"]}}`: 6.0.3 prints `"excludeFiles":["/tmp/x/file.ts"]`.
- `{"watchOptions":{"watchFile":"useFsEvents","watchDirectory":"useFsEvents","fallbackPolling":"dynamicPriority"}}`:
  6.0.3 prints `"watchFile":"usefsevents"`, `"watchDirectory":"usefsevents"`, and
  `"fallbackPolling":"dynamicpriority"`.

In both controls 7.0.2 exits 0 without a `watchOptions` property. These are not evidence of a
separate inheritance failure. The 7.0.2 output structure has no watch-options field
([output shape](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L52-L60)).

## Project references

The parent accumulator carries compiler options, file specifications, `compileOnSave`, and source
metadata, but not project references. Final references come from the consuming config's raw
`references`
([accumulator](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L23-L32),
[reference extraction](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1346-L1367)).
This matches [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3405-L3493)
and [5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3357-L3366).

## `compileOnSave` and `--showConfig`

Raw inheritance still tracks boolean `compileOnSave`: a later parent value wins, and an own value
blocks copying a true inherited value
([raw merge](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1123-L1129),
[raw assignment](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1157-L1159)).
However, the parsed command line returned by the worker does not set `CompileOnSave`, and the
serializer only emits that field when the parsed value is true
([worker result](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1370-L1389),
[serializer](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L131-L135)).

For a nested chain `tsconfig.json -> a.json -> b -> c.json`, with `c.json` containing
`{"compileOnSave":true}`, `b` containing `{"extends":"./c.json","compilerOptions":{"module":"commonjs"}}`,
and `a.json` containing `{"extends":"./b","compilerOptions":{"allowJs":true}}`, both versions'
`--showConfig` commands exit 0. 6.0.3 includes `"compileOnSave": true`; 7.0.2 omits it while
retaining `module: "commonjs"` and `allowJs: true`. An own `compileOnSave: true` is also omitted
by 7.0.2 `--showConfig`. This is an output and parsed-representation difference, not evidence that
raw inheritance stopped.
