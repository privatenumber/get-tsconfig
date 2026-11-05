Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# `paths` and `baseUrl`

`baseUrl` is removed: it produces TS5102 and is not used to resolve a bare specifier or to choose a
base for `paths`. `paths` instead uses the directory of the config that declared it. Compared with
5.9.3 and 6.0.3, the resolver also substitutes an empty capture into a target's `*`, including when
the key is exact. Resolution can still run and produce results when these configuration diagnostics
are present
([removed-option diagnostic](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L803-L833),
[base selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L365-L373),
[substitution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1270-L1305),
[6.0.3 resolver](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L1555-L1580),
[6.0.3 substitution](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L3169-L3195)).

## Eligible specifiers

As in 6.0.3, `paths` is considered only when it has entries and the specifier is not dot-relative.
`.`, `..`, `./...`, `../...`, and their backslash forms are dot-relative; rooted disk paths remain
eligible for a `paths` key. If `paths` does not resolve the specifier, the resolver uses the broader
external-name predicate to distinguish bare names from dot-relative or rooted names
([paths guard](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1225-L1267),
[path predicates](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L904-L935)).

## Base path without `baseUrl`

The `baseUrl` option is still declared and parsed, but program validation reports TS5102 for a
nonempty normalized value. If a config path is available, the diagnostic suggests a `paths` wildcard
rooted at the former base. Unlike 5.9.3 and 6.0.3, the resolver has no separate `baseUrl` attempt,
and `GetPathsBasePath` does not read `BaseUrl`. It uses `pathsBasePath`, then the host current
directory for API-provided options without that internal field
([declaration](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/declscompiler.go#L738-L755),
[parsing](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsinghelpers.go#L225-L230),
[diagnostic and suggestion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L803-L833),
[optional resolution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1225-L1257),
[base selection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L365-L373),
[6.0.3 resolution](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L1555-L1580)).

Parsing records the declaring config's directory in `pathsBasePath` whenever that config owns
`paths`; the field is merged with inherited options. An inherited or local `baseUrl` no longer
overrides that directory. `${configDir}` substitutions in targets are expanded using the config
parser's base path
([origin capture](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1064-L1078),
[inheritance](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1123-L1166),
[field merge](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsinghelpers.go#L592-L615),
[template expansion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1563-L1574)).

### Observed `baseUrl` and inherited `paths`

Run `tsc --project tsconfig.json --traceResolution --noEmit` with the indicated compiler version
from each fixture directory. Paths in this excerpt are normalized to `/tmp/x`.

For `index.ts` containing `import "x";`, `lib/x.ts` containing `export {};`, and this
`tsconfig.json`:

```json
{
    "compilerOptions": {
        "baseUrl": "./lib",
        "noEmit": true
    },
    "files": [
        "index.ts"
    ]
}
```

```text
TypeScript 6.0.3, exit 2:
'baseUrl' option is set to '/tmp/x/lib', using this value to resolve non-relative module name 'x'.
======== Module name 'x' was successfully resolved to '/tmp/x/lib/x.ts'. ========
tsconfig.json(3,5): error TS5101: Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0. Specify compilerOption '"ignoreDeprecations": "6.0"' to silence this error.

TypeScript 7.0.2, exit 1:
======== Module name 'x' was not resolved. ========
tsconfig.json(3,5): error TS5102: Option 'baseUrl' has been removed. Please remove it from your configuration.
  Use '"paths": {"*": ["./lib/*"]}' instead.
```

With the same fixture, TypeScript 7.0.2 `tsc --showConfig` exits 0 and includes `"baseUrl":"./lib"`
in its JSON. This command returns after config parsing, before compilation and its removed-option
check
([CLI flow](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L205-L230),
[program check](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L820-L833)).

For a second fixture, `tsconfig.json` extends `./parent/tsconfig.json` and lists `index.ts`. The
parent sets `{"baseUrl":"../lib","paths":{"x":["item"]},"noEmit":true}`. Both `lib/item.ts` and
`parent/item.ts` exist and export an empty module. The same command reports:

```text
TypeScript 6.0.3, exit 2:
Trying substitution 'item', candidate module location: 'item'.
======== Module name 'x' was successfully resolved to '/tmp/x/lib/item.ts'. ========
error TS5101: Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0. Specify compilerOption '"ignoreDeprecations": "6.0"' to silence this error.

TypeScript 7.0.2, exit 1:
Trying substitution 'item', candidate module location: 'item'.
======== Module name 'x' was successfully resolved to '/tmp/x/parent/item.ts'. ========
error TS5090: Non-relative paths are not allowed. Did you forget a leading './'?
error TS5102: Option 'baseUrl' has been removed. Please remove it from your configuration.
```

## Validation and parsing

Each key and substitution may have at most one `*`. Each key's substitutions must be a nonempty
array. Every substitution must be dot-relative or absolute, even if `baseUrl` is set; a bare target
receives TS5090, whose 7.0.2 wording omits the 6.0.3 condition "when 'baseUrl' is not set". This
validation applies to targets, not keys. Despite TS5090, the resolver can still use a bare target as
a path relative to `pathsBasePath`, as the inherited example shows
([validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L979-L997),
[diagnostic text](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/diagnostics/diagnostics_generated.go#L2333-L2333),
[path predicates](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L53-L68),
[dot-relative predicate](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L904-L919),
[6.0.3 validation](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/program.ts#L4140-L4173)).

The Go parser drops non-string array entries before program validation; a non-array becomes `nil`,
and an array containing only non-strings becomes empty. This differs from the 5.9.3 and 6.0.3
validation that reports each non-string substitution. Pattern parsing separates exact strings and
wildcard patterns, omits multi-star keys, and caches the parsed patterns on the resolver or
resolution state
([conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsinghelpers.go#L28-L52),
[validation caveat](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L979-L989),
[pattern cache and parse](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1238-L1245),
[pattern separation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1983-L2027),
[5.9.3 validation](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/program.ts#L4173-L4204),
[6.0.3 validation](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/program.ts#L4140-L4173)).

Observed with `tsc --project tsconfig.json --traceResolution --noEmit`, `files: ["index.ts"]`, an
`index.ts` containing `export {};`, and `paths: {"x":[7,"./b"],"y":7,"z":[],"q":[7]}`. The
diagnostic message excerpts omit file locations:

```text
TypeScript 6.0.3, exit 2:
error TS5064: Substitution '7' for pattern 'x' has incorrect type, expected 'string', got 'number'.
error TS5063: Substitutions for pattern 'y' should be an array.
error TS5066: Substitutions for pattern 'z' shouldn't be an empty array.
error TS5064: Substitution '7' for pattern 'q' has incorrect type, expected 'string', got 'number'.

TypeScript 7.0.2, exit 1:
error TS5063: Substitutions for pattern 'y' should be an array.
error TS5066: Substitutions for pattern 'z' shouldn't be an empty array.
error TS5066: Substitutions for pattern 'q' shouldn't be an empty array.
```

## Key selection

As in 6.0.3, exact lookup precedes wildcard lookup, regardless of declaration order. Once a key is
selected, failure of its substitutions does not cause another `paths` key to be tried
([exact lookup](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L2030-L2040),
[selected-key loop](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1270-L1305)).

A wildcard matches case-sensitively when the candidate has both the prefix and suffix and is at
least as long as their combined length. The capture can be empty. The longest prefix wins;
equal-length prefix ties retain the first matching pattern because replacement requires a strictly
longer prefix
([match and capture](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/pattern.go#L22-L38),
[best match](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/pattern.go#L41-L51),
[ordered pattern construction](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L2015-L2026)).

## Substitution order

The selected key's targets are tried in array order until the loader returns a result that stops
searching. The resolver replaces the first `*` in every target with the captured text and normalizes
the combined path. An absolute target replaces the base. Unlike 5.9.3 and 6.0.3, replacement is
unconditional: both an exact match and an empty wildcard capture substitute the empty string
([Go loop](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1270-L1305),
[exact and wildcard captures](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/pattern.go#L31-L38),
[absolute path combination](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L115-L128),
[5.9.3 truthy capture guard](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L3160-L3169),
[6.0.3 truthy capture guard](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L3169-L3195)).

Observed with `tsc --project tsconfig.json --traceResolution --noEmit`,
`paths: {"x":["./b/*"],"a*":["./b/*"]}`, `index.ts` importing `"x"` and `"a"`, and `b/index.ts`
exporting an empty module:

```text
TypeScript 6.0.3, exit 2:
Module name 'x', matched pattern 'x'.
Trying substitution './b/*', candidate module location: './b/*'.
======== Module name 'x' was not resolved. ========
Module name 'a', matched pattern 'a*'.
Trying substitution './b/*', candidate module location: './b/*'.
======== Module name 'a' was not resolved. ========

TypeScript 7.0.2, exit 0:
Module name 'x', matched pattern 'x'.
Trying substitution './b/*', candidate module location: './b/'.
======== Module name 'x' was successfully resolved to '/tmp/x/b/index.ts'. ========
Module name 'a', matched pattern 'a*'.
Trying substitution './b/*', candidate module location: './b/'.
======== Module name 'a' was successfully resolved to '/tmp/x/b/index.ts'. ========
```

## Fallback boundaries

When no key matches or all selected substitutions return `continueSearching`, `paths` returns `nil`,
and optional resolution continues. There is no separate `baseUrl` fallback in 7.0.2. The outer
Node-like resolver can then try package imports, self-name, `node_modules`, or a relative/rooted
lookup. A non-`nil` unresolved result from a loader is terminal; it is distinct from `nil`
([result contract](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L20-L42),
[paths return](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1270-L1305),
[optional settings](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1225-L1235),
[outer resolver](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L544-L585)).
In 6.0.3 a matched key returning no result was terminal within optional settings, while no matching
key allowed the separate `baseUrl` lookup
([6.0.3 flow](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L1555-L1580),
[6.0.3 matched-key result](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/moduleNameResolver.ts#L3169-L3195)).

This return change also allows `rootDirs` lookup for a rooted specifier after a matching `paths`
target fails. Observed with `tsc --project tsconfig.json --traceResolution --noEmit`: in `/tmp/x`,
`index.ts` imports `/tmp/x/first/x`, `paths` maps that exact absolute key to `["./missing"]`,
`rootDirs` is `["./first", "./second"]`, `noUncheckedSideEffectImports` is `true`, and only
`second/x.ts` exists. The config lists `index.ts` in `files`. The 6.0.3 command exits 2 and reports
that the module was not resolved. The 7.0.2 command exits 0 and reports:

```text
Module name '/tmp/x/first/x', matched pattern '/tmp/x/first/x'.
Trying substitution './missing', candidate module location: './missing'.
'rootDirs' option is set, using it to resolve relative module name '/tmp/x/first/x'.
Trying other entries in 'rootDirs'.
======== Module name '/tmp/x/first/x' was successfully resolved to '/tmp/x/second/x.ts'. ========
```

The Go resolver tries `rootDirs` after a continuing `paths` result and checks the other root
directories after the original location fails
([optional settings](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1225-L1235),
[`rootDirs` search](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1342-L1374)).

## Candidate generation versus file resolution

`paths` selects one key and generates locations, then delegates to a Node-like loader. If a
substitution has a recognized extension, the resolver first probes the exact candidate; after
failure it still invokes the normal loader. The normal loader tries a file unless the candidate ends
in a directory separator, and tries a directory only outside ESM mode
([loader delegation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1256-L1267),
[exact extension and loader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1276-L1302),
[file and directory loading](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L1383-L1417)).

Unlike the 5.9.3 Classic loader, 7.0.2 diagnoses explicit Classic and Node10 resolution as removed
and computes an effective Node16, NodeNext, or Bundler resolution kind from the module setting. The
effective loader and ESM mode still affect whether a generated location resolves
([removed modes](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L854-L871),
[effective resolution](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/core/compileroptions.go#L223-L236),
[mode setup](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/module/resolver.go#L129-L141),
[5.9.3 Classic loader](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L3273-L3317)).
