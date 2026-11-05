Verified: TypeScript 7.0.2, `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# Wildcard matching

TypeScript 7.0.2 compiles config globs into path components and matches them without regular
expressions. This differs from the [6.0.3 regex implementation](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9607-L9777).
Most familiar cases agree, but `?`, package-folder case handling, and `.min.js` have differences
from both 6.0.3 and the [5.9.3 baseline](../v5.9.3/wildcard-matching.md) as identified below
([component compilation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L139-L183),
[matching](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L234-L279)).

## Operators

`*` matches zero or more characters within one component, `?` matches one non-slash Unicode code
point, and only an entire `**` component matches zero or more directories. Other characters,
including brackets and braces, are literal rather than minimatch operators
([segments](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L124-L137),
[parsing](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L171-L215),
[recursive and component matching](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L250-L279),
[UTF-8 question mark](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L397-L402)).
Includes require the whole path to match; an exclude may match a prefix and thereby exclude its
subtree
([prefix behavior](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L234-L248)).

Unlike 7.0.2's UTF-8 rune matching, 6.0.3's question mark uses a JavaScript regex without the
Unicode flag and therefore consumes one UTF-16 code unit
([6.0.3 fragment](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9773-L9777),
[flags](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9816-L9819)).
Observed on 2026-11-05 with `include: ["?a.ts"]`, `noLib: true`, and a file whose name starts with
U+1F600 followed by `a.ts`: `<tsc-6.0.3> --listFilesOnly -p /tmp/x/tsconfig.json` emitted TS18003;
`<tsc-7.0.2> --listFilesOnly -p /tmp/x/tsconfig.json` listed that file. The filename can be created
without embedding the character in a script using
`python3 -c 'open("/tmp/x/" + chr(0x1f600) + "a.ts", "w").close()'`.

## Implicit directory patterns

A final component containing none of `.`, `*`, or `?` is expanded as a directory glob: `src`
becomes `src/**/*` without checking whether `src` is a directory. A dotted last component such as
`src.test` is not expanded. This matches
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9670-L9714)
([predicate](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L35-L40),
[expansion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L139-L155)).

## Invalid specifications

An include ending in `**` or `**/` is diagnosed and removed; exclude allows it. A `..` component
following a recursive `**` is invalid in either list. Multiple recursive components are otherwise
accepted. These rules match
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L4036-L4107)
([validation and filtering](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1402-L1441),
[parent check](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1444-L1465),
[multiple recursion test](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch_test.go#L504-L515)).

## Package directories

Wildcard include components and `**` skip `node_modules`, `bower_components`, and
`jspm_packages`, independently of `exclude`. A literal component can name one explicitly; an empty
exclude does not override wildcard suppression
([component setup](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L171-L183),
[matching](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L250-L273),
[folder names](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L492-L503)).
The ordinary lowercase cases match [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9615-L9640).

A source-level difference is that 7.0.2 compares package-folder names with `strings.EqualFold`
even on a case-sensitive host, whereas 6.0.3's regex uses the host's case sensitivity
([7.0.2](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L492-L503),
[6.0.3 regex flags](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9816-L9819)).
Inference: a generic include suppresses `NODE_MODULES/a.ts` on a case-sensitive 7.0.2 host even
where 6.0.3 would not. The local compiler comparison ran on a case-insensitive filesystem, so this
case-sensitive consequence was not independently reproduced.

## Hidden paths

Include wildcards beginning a component cannot match a leading dot, and recursive `**` cannot
implicitly traverse dot-prefixed components. Explicit dot-prefixed components and literal files can
select hidden paths. Exclude patterns do not have the include-side dot restriction
([leading wildcard](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L360-L365),
[recursion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L250-L257),
[literal roots](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1698-L1703)).
These rules match [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9728-L9762).

## `.min.js`

For file include matching, 7.0.2 rejects a wildcard-matched component ending in `.min.js`, unless
a literal segment of that component contains `.min.js` or `.min.`. Case sensitivity follows the
host. Literal components and exclude matching do not use this filter
([wildcard filter](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L360-L376),
[suffix and explicit-literal check](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L433-L476)).
As in 6.0.3, generic `*` omits `a.min.js` and `*.min.js` includes it when `allowJs` is enabled.

There are two observed differences from 6.0.3, which implements the restriction in a star fragment
anchored to the end of the full path
([6.0.3 star fragment](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9615-L9640)):

- With `include: ["a.?in.js"]`, `allowJs: true`, and an empty `a.min.js`, 6.0.3 selects the file;
  7.0.2 emits TS18003. The question mark leaves no literal `.min.` segment.
- With `include: ["*/a.ts"]` and an empty `b.min.js/a.ts`, 6.0.3 selects the file; 7.0.2 emits
  TS18003. The 7.0.2 file matcher applies the suffix filter to the wildcard directory component as
  well as the filename.

Both observations used `noLib: true` and `<tsc-version> --listFilesOnly -p /tmp/x/tsconfig.json`
on 2026-11-05. The first also set `noEmit: true`.

```text
6.0.3, a.?in.js: /tmp/x/a.min.js
7.0.2, a.?in.js: error TS18003: No inputs were found in config file '/tmp/x/tsconfig.json'. Specified 'include' paths were '["a.?in.js"]' and 'exclude' paths were '[]'.
6.0.3, */a.ts: /tmp/x/b.min.js/a.ts
7.0.2, */a.ts: error TS18003: No inputs were found in config file '/tmp/x/tsconfig.json'. Specified 'include' paths were '["*/a.ts"]' and 'exclude' paths were '[]'.
```

## Traversal and case sensitivity

The visitor filters each filename by supported extension, then the file matcher applies excludes
and the first matching include. Directory matching prunes rejected subtrees. Real paths are tracked
to prevent revisiting a directory through symlink cycles; results are grouped by include order
([file and directory matching](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L539-L577),
[visitor](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L594-L644),
[buckets](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L648-L673)).
This general traversal matches [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9802-L9887).

Literal component matching and path deduplication use the host's case sensitivity; extension checks
remain case-sensitive. Package-folder classification is the unconditional case-folding exception
noted above
([component comparison](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L479-L485),
[canonical keys](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1676-L1678),
[extension check](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L1045-L1047)).
