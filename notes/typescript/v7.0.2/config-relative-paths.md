Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# Config-relative paths

## File-path compiler options

As in 5.9.3 and 6.0.3, path-valued compiler options are slash-normalized and resolved relative to
the directory of the config declaring them. List elements use the same conversion. Extended configs
are parsed using their own directory, so ordinary inherited paths retain their declaration origin
([conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L398-L448),
[list path declarations](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/commandlineoption.go#L104-L120),
[extended-config parse](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1009-L1033)).
The effective omitted-`rootDir` rule uses the consuming config directory, as in 6.0.3; it is
independent of ownership of explicitly specified paths
([common source directory](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/outputpaths/commonsourcedirectory.go#L59-L75)).

## `pathsBasePath`

`paths` substitutions are not ordinary file-path list options. When a config declares `paths`, the
parser records its directory as `pathsBasePath`, so inherited mappings retain their origin
([capture](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1064-L1078),
[fallback getter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L365-L373)).
This ownership rule is unchanged from
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3427-L3432).

## File specifications

When inheriting `files`, `include`, and `exclude`, the parser prefixes ordinary relative strings
with the path from the consuming config to the declaring config. Rooted paths and placeholder
prefixes are not rebased
([inheritance](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1080-L1125)).
This preserves the same ownership rule as
[5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L3424-L3443).
Literal `files` are subsequently absolutized; `include` and `exclude` are passed to directory
matching ([selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1691-L1707)).

## `${configDir}` purpose

A path beginning with `${configDir}` bypasses initial absolute-path conversion and survives
inheritance. After inheritance and existing-option overlays, compiler-option substitutions use the
file-name base directory, ordinarily the consuming config directory
([guard](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L428-L448),
[order and base](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1200-L1210)).
Thus an ordinary inherited path is parent-relative, while a correctly spelled placeholder is
consumer-relative, as in 5.9.3
([7.0.2 substitution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1538-L1604),
[5.9.3 test](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/testRunner/unittests/config/configurationExtension.ts#L270-L295)).

Substitution is prefix-only and uses copy-on-write for lists and `paths` mappings
([list and map handling](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1542-L1574)).
There is a casing edge: the prefix test lowercases its input, but substitution replaces the literal
case-sensitive `${configDir}`. A differently cased prefix passes the guard yet remains a literal
path component when the resulting path is normalized
([guard](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L428-L445),
[replacement](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1538-L1540)).
6.0.3 has the same case-insensitive test and case-sensitive replacement
([source](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L3299-L3305)).

## Supported configuration fields

The compiler-option pass explicitly handles `paths`, `rootDirs`, `typeRoots`, `generateCpuProfile`,
`generateTrace`, `outFile`, `outDir`, `rootDir`, `tsBuildInfoFile`, `baseUrl`, and
`declarationDir`. Some of these are CLI-only or removed for compilation; handling the template does
not make such a setting valid
([pass](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1558-L1604),
[removed options](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L820-L838)).
The validated top-level `files`, `include`, and `exclude` specifications have separate substitution
passes ([source](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1282-L1313)).

Unlike 5.9.3 and 6.0.3, 7.0.2 does not parse config-file `watchOptions`, so its exclude-list
placeholders are not substituted through that config path
([root declaration](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L55-L63),
[parser](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L180-L212)).
See [watch options](./compiler-option-values.md#watch-options) for the separate CLI declarations.

CLI file-path options are absolutized before config parsing, making a command-line placeholder a
literal path component rather than a template
([CLI path conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/commandlineparser.go#L29-L52),
[upstream CLI test](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsctests/tsc_test.go#L1025-L1048),
[test invocation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsctests/tsc_test.go#L1129-L1132)).
