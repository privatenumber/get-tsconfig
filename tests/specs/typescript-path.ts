import { testSuite, expect } from 'manten';
import ts from 'typescript';
import {
	isRootedDiskPath,
	pathIsAbsolute,
	pathIsRelative,
	resolvePath,
} from '../../src/paths-matcher/typescript-path.js';

// Internal TypeScript functions that the port reproduces. They exist at runtime but are not typed
const typescript = ts as unknown as {
	combinePaths: (base: string, path: string) => string;
	normalizePath: (path: string) => string;
	isRootedDiskPath: (path: string) => boolean;
	pathIsAbsolute: (path: string) => boolean;
	pathIsRelative: (path: string) => boolean;
};

// Deterministic, so a failure reproduces
const createRandom = (seed: number) => () => {
	seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
	return seed / 2_147_483_648;
};

const prefixes = ['', '/', '//', '\\\\', 'c:', 'c:/', 'C:\\', 'file://', 'file:///', 'file://localhost/', 'file:///c:', 'file:///c%3a/', 'http://', 'http://host', 'http://host/', 'x://', './', '../'];
const tokens = ['/', '/', '/', '\\', '.', '..', 'a', 'b', 'c', 'C', ':', '://', 'file', 'localhost', '%3a', '%3A', '*'];
const bases = ['/p', '/p/', '/', 'C:/p', String.raw`c:\p\q`, '//server/share', 'file:///c:/p', 'http://host/p', 'http://host'];

export default testSuite('typescript-path', ({ test }) => {
	// Source of truth: TypeScript 5.9.3's path functions, compared at runtime below
	// https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/path.ts
	test('matches TypeScript 5.9 on random paths', () => {
		const random = createRandom(1);
		const pick = (list: string[]) => list[Math.floor(random() * list.length)];
		const randomPath = (prefix: string) => {
			let path = prefix;
			for (let count = Math.floor(random() * 9); count > 0; count -= 1) {
				path += pick(tokens);
			}
			return path;
		};

		const mismatches: unknown[] = [];
		for (let i = 0; i < 20_000; i += 1) {
			const path = randomPath(pick(prefixes));
			const base = randomPath(pick(bases));
			const results = {
				pathIsAbsolute: [typescript.pathIsAbsolute(path), pathIsAbsolute(path)],
				isRootedDiskPath: [typescript.isRootedDiskPath(path), isRootedDiskPath(path)],
				pathIsRelative: [typescript.pathIsRelative(path), pathIsRelative(path)],
				resolvePath: typescript.pathIsAbsolute(base)
					? [typescript.normalizePath(typescript.combinePaths(base, path)), resolvePath(base, path)]
					: [],
			};
			for (const [name, [expected, actual]] of Object.entries(results)) {
				if (expected !== actual) {
					mismatches.push({
						name,
						base,
						path,
						expected,
						actual,
					});
				}
			}
		}

		expect(mismatches).toStrictEqual([]);
	});
});
