Verified: TypeScript 7.0.2, commit `2bd066d87f5bafd315be9f40889d0a60b9e58e0b`, 2026-11-05.

# UNC paths

## Path representation

TypeScript normalizes backslashes to forward slashes, so `\\server\share` becomes
`//server/share`. A doubled leading separator is recognized as a UNC root; specifically, the
root parser includes the server and its following separator in the root, not the share name
([slash normalization](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L282-L284),
[root parsing](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L168-L188)).

`CombinePaths` normalizes slashes and appends a relative path without collapsing the leading double
slash. A later rooted argument replaces the earlier base. Absolute-path normalization uses this
combination and retains the parsed root
([combination](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L90-L130),
[normalization](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tspath/path.go#L393-L415)).
The UNC representation and root behavior match the
[5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/path.ts#L161-L177)
and [6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/path.ts#L161-L177)
implementations.

## Config file specifications

The config worker derives the file-specification base from the config name and base directory,
normalizes it, and uses it to absolutize literal `files` entries. Those literal entries are not
removed by `include` or `exclude`
([base directory](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1199-L1205),
[literal files](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1691-L1702),
[directory helper](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L695-L698)).

For `include` and `exclude`, the parser sends the normalized base and specifications to
`vfsmatch.ReadDirectory`. The Go matcher normalizes and combines paths before traversing the
filesystem. It handles rooted include paths directly and combines relative includes with the base
([directory scan](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1705-L1707),
[include bases](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L57-L79),
[matcher](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L648-L667)).
The literal-versus-wildcard distinction and UNC-preserving base remain as in 5.9.3 and 6.0.3,
although the Go implementation uses a compiled glob matcher rather than the earlier regular-
expression matcher
([Go matcher type](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/vfs/vfsmatch/vfsmatch.go#L98-L110),
[6.0.3 matcher](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/utilities.ts#L9802-L9887)).

Evidence gap: these source paths were audited, but no Windows network share or UNC-backed config
was exercised in a runtime experiment for this snapshot.
