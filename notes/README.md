# Engineering research notes

Tracked maintainer references for the tools and contracts that shape get-tsconfig.

## Ownership

Each upstream folder owns that tool's behavior, implementation, configuration, and version
boundaries. The get-tsconfig folder owns project policy, integration, and cross-tool synthesis, and
links to upstream evidence.

## Index

| Folder                                    | Owns                                                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [get-tsconfig/](./get-tsconfig/README.md) | Which TypeScript behavior each API follows, and known differences from each TypeScript release                       |
| [typescript/](./typescript/README.md)     | TypeScript configuration discovery, parsing, inheritance, option values, root-file selection, and `paths` resolution |
| [pnpm/](./pnpm/README.md)                 | pnpm `node_modules` layout that affects resolving `extends` from packages                                            |

## Evidence

Cite upstream facts beside the claim using primary sources accessible to the intended readers,
preferably pinned releases or commits. Ground project behavior in repository source or tests, and
label decisions with their rationale. Distinguish documented and observed behavior from inference.
Keep executable contracts in the test suite.

## Maintenance

When upstream evidence changes, update the notes and identify affected project decisions and tests.
Make implementation or packaging changes only when they are within the requested scope.

The `notes/` directory is not published: `package.json` `files` lists only `dist`.
