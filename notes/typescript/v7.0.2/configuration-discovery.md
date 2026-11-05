Verified: TypeScript 7.0.2, commit [`2bd066d87f5bafd315be9f40889d0a60b9e58e0b`](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L159-L197), 2026-11-05.

# Configuration discovery

## Ancestor search

The CLI's `findConfigFile` checks the given directory and each ancestor, including the filesystem
root, for a named file and returns the first existing candidate. It neither parses candidates nor
tests membership. As in 5.9.3 and 6.0.3, ordinary CLI discovery supplies `tsconfig.json`
([Go search](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L179-L181),
[finder](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L266-L277),
[ancestor traversal](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L1066-L1080),
[6.0.3 finder](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/program.ts#L328-L333)).

## No-input invocation

With no explicit input files or `--project`, `tsc` searches upward from its current directory. An
explicit `--project` directory selects exactly its `tsconfig.json`; a non-directory selects the
given file. Missing explicit paths report an error. If ancestor discovery finds nothing,
`--showConfig` reports the missing config and an ordinary invocation prints version and help
([selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L159-L197)).
These rules match the [5.9.3 baseline](../v5.9.3/configuration-discovery.md#tsc-selection-rules)
and [6.0.3](../v6.0.3/configuration-discovery.md#no-input-invocation).

## Explicit source files

As in 6.0.3, explicit source files without `--project` trigger an ancestor search from the current
directory unless `--ignoreConfig` is set. A found config produces TS5112 instead of being loaded.
An explicit `--project` cannot be combined with source files
([Go CLI](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L159-L186),
[6.0.3 CLI](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/executeCommandLine.ts#L624-L654)).
This differs from 5.9.3, whose implicit search was restricted to invocations without source files
([5.9.3 CLI](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/executeCommandLine.ts#L595-L620)).

Observed on 2026-11-05 with npm compilers named `tsc5` (5.9.3) and `tsc7` (7.0.2). With working
directory `/tmp/x`, a `tsconfig.json` containing `{"compilerOptions":{"strict":false}}`, and
`a.ts` containing `export function f(a) { return a }`:

```sh
tsc5 a.ts --pretty false --noEmit
# no output
tsc7 a.ts --pretty false --noEmit
# error TS5112: tsconfig.json is present but will not be loaded if files are specified on commandline. Use '--ignoreConfig' to skip this error.
tsc7 a.ts --pretty false --noEmit --ignoreConfig
# a.ts(1,19): error TS7006: Parameter 'a' implicitly has an 'any' type.
```

## Language-service project selection

The Go project service searches from the opened file's directory. With a custom config filename,
it first searches all ancestors for that name; if none is found, it searches for `tsconfig.json`,
then `jsconfig.json` at each directory. Each search stops after checking `node_modules`. For an
ancestor search from `tsconfig.json`, the service skips that file but can check a `jsconfig.json` in
the same directory; from `jsconfig.json`, it skips both names in that directory
([search algorithm](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/configfileregistrybuilder.go#L581-L631),
[ancestor call](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/configfileregistrybuilder.go#L670-L695),
[custom-name fallback test](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/customconfigfilename_test.go#L69-L83)).
The 6.0.3 tsserver search also prioritizes `tsconfig.json` then `jsconfig.json` and has a
`node_modules` stop, but additionally limits the search to a containing project root
([6.0.3 search](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/server/editorServices.ts#L2576-L2635)).
The Go routine above contains no project-root limit; no end-to-end project-root comparison was run.

Selection is not just matching the open file against root specifications. The service loads the
candidate, traverses project references breadth-first, updates the program, and checks whether the
program contains the file. Composite projects reject a file absent from their root list early;
otherwise a file imported into the program can count even when it is not a root. A direct inclusion
is preferred over a source from a project reference, and the search can continue through ancestor
configs. If no configured project is found, the caller can use an inferred project
([reference traversal and checks](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/projectcollectionbuilder.go#L827-L905),
[program membership](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/project.go#L230-L239),
[fallback and ancestors](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/projectcollectionbuilder.go#L924-L982),
[inferred-project path](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/projectcollectionbuilder.go#L718-L732)).
This is a different selection mechanism from the 5.9.3/6.0.3 `isMatchedByConfig` root-list-first
fallback described in the older notes; it is not a general claim that every final project selection
differs
([6.0.3 matcher](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/server/editorServices.ts#L4491-L4531)).

The service's own test opens a JS file in a directory containing both config names: when the
`tsconfig.json` project does not contain it, `jsconfig.json` is selected
([test](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/project/session_test.go#L1538-L1574)).
The `jsconfig.json` preset enables `allowJs`, `skipLibCheck`, and `noEmit`, and sets the maximum
node-module JS depth to two
([preset](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L887-L898)).
As in 6.0.3, the default Bundler resolution enables `resolveJsonModule`, which makes JSON eligible
for root enumeration when the include matches it explicitly
([Go default](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L223-L235),
[JSON default](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L266-L275),
[supported extensions](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1788-L1798),
[6.0.3 comparison](../v6.0.3/configuration-discovery.md#language-service-project-selection)).

Observed with npm TypeScript 7.0.2 on 2026-11-05: if `/tmp/x/tsconfig.json` is
`{"include":["*.json"]}` and `/tmp/x/a.json` is `{}`:

```sh
tsc7 -p /tmp/x --showConfig --pretty false
# { "compilerOptions": {}, "files": [ "./a.json", "./tsconfig.json" ], "include": [ "*.json" ] }
```

Observed on 2026-11-05 with npm TypeScript 7.0.2. In `/tmp/x`, `tsconfig.json` is
`{"files":["a.ts"],"exclude":["b.ts"]}`, `a.ts` is
`import { b } from "./b"; export { b };`, and `b.ts` is `export const b = 1;`:

```sh
tsc7 -p /tmp/x --listFilesOnly
# ...
# /tmp/x/b.ts
# /tmp/x/a.ts
```

This observes program inclusion through an import despite exclusion from roots. It does not by
itself demonstrate the language service's final project choice; that follows the source path above.
