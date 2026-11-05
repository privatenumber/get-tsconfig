Verified: TypeScript 7.0.2, `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# Root-file selection

"Root files" means the parsed config's file names. The parser computes them from the effective file
specifications and returns them in the parsed command line
([worker](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1329-L1332),
[result](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1370-L1377)).
Imports and references can add files beyond these roots; `--listFilesOnly` is therefore not always a
pure view of the config root list
([loader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/fileloader.go#L127-L154)).

## Selection pipeline

Relative specifications use the normalized config directory as their base. The selector stores
literal, wildcard source, and wildcard JSON paths in separate ordered maps, and returns them in
that order. A nonempty validated include scans the filesystem with the supported extensions and
validated excludes
([base](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1200-L1210),
[maps and scan](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1676-L1708),
[return order](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1749-L1759)).
This overall pipeline matches the [6.0.3 selector](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3928-L4014),
which retained the [5.9.3 pipeline](../v5.9.3/root-file-selection.md#selection-pipeline), but
literal-map keys differ from both versions as described below.

## Defaults and empty arrays

The default include is `**/*` when both parsed `files` and `include` slices are nil. Valid empty
arrays suppress it: the JSON conversion explicitly creates an empty slice, and the raw-property
reader preserves that slice
([empty arrays](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L664-L680),
[property reader and default](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1215-L1231),
[default include](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1257-L1277)).
As in [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3109-L3196),
`files: []` emits TS18002 when there are no references and no `extends`; `include: []` contributes
no files. TS18003 requires an empty root list and neither an own `files` nor `references` property
([TS18002](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1233-L1255),
[TS18003](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1392-L1399)).

`exclude: []` suppresses synthesized output exclusions and permits files under `outDir`, just as in
6.0.3. The empty slice is present to the property reader; synthesis requires `wrongValue == "no-prop"`
([property reader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1215-L1231),
[default excludes](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1257-L1273)).
However, 7.0.2 `--showConfig` omits `exclude: []`: validation starts with a nil result and appends
only entries, and the output field uses `omitzero`
([validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1402-L1424),
[output](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L52-L59),
[assignment](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/showconfig.go#L121-L129)).
This is a serialization difference, not an added exclusion.

Observed on 2026-11-05 using the 6.0.3 and 7.0.2 `tsc` executables, with `/tmp/x` standing for
the fixture directory:

```sh
# /tmp/x/tsconfig.json: {"compilerOptions":{"noLib":true,"outDir":"dist"},"exclude":[]}
# /tmp/x/a.ts and /tmp/x/dist/b.ts are empty files
<tsc-6.0.3> --showConfig -p /tmp/x/tsconfig.json
<tsc-7.0.2> --showConfig -p /tmp/x/tsconfig.json
<tsc-6.0.3> --listFilesOnly -p /tmp/x/tsconfig.json
<tsc-7.0.2> --listFilesOnly -p /tmp/x/tsconfig.json
```

The 6.0.3 `--showConfig` output includes:

```text
    "files": [
        "./a.ts",
        "./dist/b.ts"
    ],
    "exclude": []
```

The 7.0.2 output includes the same `files` array but no `exclude` property. Both
`--listFilesOnly` commands print these paths, shortened to the generic fixture path:

```text
/tmp/x/a.ts
/tmp/x/dist/b.ts
```

With `exclude` absent, both omit `dist/b.ts` from the file list.

## Literal and wildcard roots

`files` and `include` are additive. Literal entries are normalized to absolute paths and inserted
without checking existence or extension; `exclude` is passed only to the directory scan
([literal insertion and scan](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1698-L1708)).
Thus a literal root remains even when excluded or missing, while an include discovers existing
supported files. This boundary is unchanged from
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3960-L3971).

Unlike 6.0.3, 7.0.2 keys literals by the original specification but keys discovered files by their
absolute path. A relative literal can consequently fail the wildcard duplicate and higher-priority
checks
([literal key](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1698-L1703),
[wildcard keys](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1732-L1745),
[6.0.3 absolute literal key](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3960-L3966)).
Observed with empty `a.ts` and `b.ts`, `files: ["a.ts"]`, `include: ["**/*"]`, and `noLib: true`:
`<tsc-7.0.2> --showConfig -p /tmp/x/tsconfig.json` reports `"files": ["./a.ts", "./a.ts", "./b.ts"]`;
`<tsc-6.0.3> --listFilesOnly -p /tmp/x/tsconfig.json` and 7.0.2's list each print `a.ts` once.
The latter command processes the program's files, so it does not expose the duplicate config root.
With `files: ["a.ts"]`, `include: ["*.js"]`, `allowJs: true`, and empty `a.ts` and `a.js`,
`<tsc-6.0.3> --listFilesOnly -p /tmp/x/tsconfig.json` prints only `/tmp/x/a.ts` while 7.0.2
prints both paths. The 7.0.2 run also reports emit-collision diagnostics.

## Supported extensions

The extension priority groups remain `.ts`/`.tsx`/`.d.ts`, `.cts`/`.d.cts`, and
`.mts`/`.d.mts`. Effective `allowJs` adds `.js`/`.jsx`, `.cjs`, and `.mjs` respectively; it uses
explicit `allowJs` when set, otherwise `checkJs`. JSX emit mode is not consulted by this selection
([groups](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/extension.go#L24-L35),
[selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1762-L1776),
[effective allowJs](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L282-L286)).
These rules match [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9214-L9218).

Effective `resolveJsonModule` adds `.json` to scan extensions, but a discovered JSON root must match
an include ending in `.json`; default `**/*` does not select JSON. JSON results follow the source
wildcards. This matches 6.0.3
([extension selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1788-L1799),
[JSON filter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1705-L1724),
[6.0.3 filter](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3969-L3987)).
The 7.0.2 selector also clears its `extraFileExtensions` argument before computing supported
extensions, so this call path does not add host-provided extra extensions
([reset](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1669-L1697)).

## Default output exclusions

When `exclude` is absent or null, effective `outDir` and `declarationDir` become default excludes;
any valid explicit array, including an empty one, suppresses them. Literal files bypass these
exclusions. This is unchanged from
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3129-L3141)
([synthesis](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1257-L1273),
[literal boundary](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1698-L1708)).

## Ordering and extension priority

Discovery returns buckets in include order. The ordinary filesystem uses `fs.ReadDir` and visits
files before child directories; Go's `fs.ReadDir` returns entries sorted by filename
([filesystem](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/internal/internal.go#L68-L76),
[read](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/internal/internal.go#L117-L128),
[Go `fs.ReadDir`](https://pkg.go.dev/io/fs#ReadDir),
[visit and buckets](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L608-L644),
[flatten](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L665-L673)).
Custom filesystem hosts supply their own entry order.

Higher-priority same-basename extensions suppress lower-priority wildcard roots. Already discovered
lower-priority wildcard entries are removed, while literals are not removed. The legacy exception
retains `.js` or `.jsx` beside `.d.ts`; the relative literal-key issue above can also prevent a
literal from suppressing a wildcard
([priority check and exception](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1608-L1637),
[removal](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1640-L1660),
[application](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1726-L1746)).
The priority groups and exception match
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L4201-L4245).
