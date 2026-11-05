Verified: TypeScript 7.0.2, commit [`2bd066d87f5bafd315be9f40889d0a60b9e58e0b`](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L700-L712), 2026-11-05.

# JSONC parsing and diagnostics

## Reading API

The Go file loader uses a `(string, bool)` filesystem reader. A false result produces a `Cannot read
file` diagnostic; it cannot preserve a detailed reader error through this interface
([reader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/commandlineparser.go#L216-L226),
[config loader](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1813-L1841)).
This differs from the 5.9.3 and 6.0.3 JavaScript `readConfigFile` path, which distinguishes a thrown
reader error from a missing read result
([5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L2260-L2270),
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/commandLineParser.ts#L2294-L2304)).

`ParseConfigFileTextToJson` returns a converted value and a diagnostic slice. If the source has
parser diagnostics it replaces conversion errors with the first parser diagnostic; otherwise it
returns the conversion diagnostics. This differs from the older singular error field
([Go text conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L700-L712),
[5.9.3 text conversion](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L2243-L2249)).

## JSONC grammar

The JSON source parser accepts scalar, array, and object syntax, consumes top-level input, and
constructs an array for multiple recovered top-level expressions. It validates the resulting syntax
tree and attaches diagnostics to the source
([JSON parsing](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/parser/parser.go#L137-L145),
[top-level recovery](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/parser/parser.go#L159-L226)).
The scanner skips line and block comments as trivia. A missing block-comment terminator is an error
([scanner default](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/scanner/scanner.go#L217-L225),
[comment scan](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/scanner/scanner.go#L615-L687)).
Array and object members use the same comma-delimited parser. A comma before the closing token is
accepted; a missing comma produces a diagnostic and the parser continues
([list parser](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/parser/parser.go#L653-L707),
[array and object calls](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/parser/parser.go#L5620-L5637)).
These comment and trailing-comma behaviors are unchanged from 5.9.3 and 6.0.3
([5.9.3](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/testRunner/unittests/config/tsconfigParsing.ts#L69-L111),
[6.0.3](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/parser.ts#L3490-L3558)).

Observed on 2026-11-05 with npm TypeScript 7.0.2, named `tsc7`. In `/tmp/x`, `a.ts` exists and
`tsconfig.json` contains:

```text
{
  // line comment
  "compilerOptions": { /* block */ "strict": false, },
  "files": ["a.ts",],
}
```

```sh
tsc7 --showConfig -p /tmp/x --pretty false
# { "compilerOptions": { "strict": false }, "files": [ "./a.ts" ] }
```

## Object conversion and recovery

Configuration conversion expects an object. For an array root it tries the first object element;
otherwise it returns an empty object and a root diagnostic. Values include strings, numbers,
negative numbers, booleans, null, objects, and arrays. Non-double-quoted strings and invalid
property forms receive diagnostics while other properties can still be converted
([root conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L305-L330),
[syntax validation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/parser/parser.go#L234-L277),
[object conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L743-L789),
[value conversion](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L819-L866)).
As in 5.9.3 and 6.0.3, recovery does not imply the input is valid
([5.9.3 recovery](https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/commandLineParser.ts#L2403-L2428),
[6.0.3 diagnostic aggregation](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/program.ts#L1323-L1326)).

## Diagnostic channels

Root syntax diagnostics remain on the parsed source. `GetConfigFileParsingDiagnostics` combines
them with configuration conversion and semantic errors. For extended configs, a source with parser
diagnostics is not semantically parsed or inherited; all its parse diagnostics are appended to the
consuming config's errors. These channels retain the 5.9.3/6.0.3 distinction
([root aggregation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/parsedcommandline.go#L327-L333),
[extended boundary](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1009-L1034),
[propagation](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing.go#L1080-L1084),
[Go test](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/tsoptions/tsconfigparsing_test.go#L845-L886)).

In 7.0.2, `--showConfig` serializes after checking only unrecoverable loader errors, without checking
the parsed command line's diagnostics. Normal compilation includes those diagnostics. For the
invalid extended config below, 6.0.3 `--showConfig` reports an error instead
([Go CLI](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/execute/tsc.go#L213-L230),
[normal diagnostic collection](https://github.com/microsoft/typescript-go/blob/2bd066d87f5bafd315be9f40889d0a60b9e58e0b/internal/compiler/program.go#L1755-L1766),
[6.0.3 CLI](https://github.com/microsoft/TypeScript/blob/050880ce59e30b356b686bd3144efe24f875ebc8/src/compiler/executeCommandLine.ts#L656-L695)).

Observed on 2026-11-05 with the npm 6.0.3 and 7.0.2 compilers, named `tsc6` and `tsc7`. In
`/tmp/x`, `a.ts` is `export const a = 1;`, `tsconfig.json` is
`{"extends":"./base.json","files":["a.ts"]}`, and `base.json` is
`{"compilerOptions": {"strict": false "noImplicitAny": false}}`:

```sh
tsc6 --showConfig -p /tmp/x --pretty false
# /tmp/x/base.json(1,38): error TS1005: ',' expected.
tsc7 --showConfig -p /tmp/x --pretty false
# { "compilerOptions": {}, "files": [ "./a.ts" ] }
tsc7 --noEmit -p /tmp/x --pretty false
# /tmp/x/base.json(1,38): error TS1005: ',' expected.
```

The empty options in the 7.0.2 output also show that the invalid base was not inherited. With
`tsconfig.json` instead set to
`{"compilerOptions": {"strict": false "noImplicitAny": false}, "files": ["a.ts"]}`:

```sh
tsc6 --showConfig -p /tmp/x --pretty false
# compilerOptions includes: "strict": false, "noImplicitAny": false
tsc7 --showConfig -p /tmp/x --pretty false
# compilerOptions: { "noImplicitAny": false, "strict": false }
tsc7 --noEmit -p /tmp/x --pretty false
# /tmp/x/tsconfig.json(1,38): error TS1005: ',' expected.
```
