import fs from 'node:fs';
import path from 'node:path';
// eslint-disable-next-line import-x/no-extraneous-dependencies -- dev-only file
import { createFixture } from 'fs-fixture';
import type * as GetTsconfig from '#get-tsconfig';

export type Library = typeof GetTsconfig;

const range = (length: number) => Array.from({ length }, (_, index) => index);

const pathOptions = {
	baseUrl: '.',
	rootDir: './src',
	outDir: './dist',
	declarationDir: './types',
	outFile: './bundle.js',
	tsBuildInfoFile: './.tsbuildinfo',
	rootDirs: ['./src', './generated'],
	typeRoots: ['./types', './node_modules/@types'],
};

const fixture = await createFixture({
	'tsconfig.json': JSON.stringify({
		compilerOptions: { strict: true },
		include: ['src'],
	}),
	'extends.json': JSON.stringify({ extends: './configs/a.json' }),
	'configs/a.json': JSON.stringify({
		extends: './b.json',
		compilerOptions: pathOptions,
	}),
	'configs/b.json': JSON.stringify({
		compilerOptions: pathOptions,
		include: ['src', 'tests', '${configDir}/scripts'],
		exclude: ['dist', '${configDir}/coverage'],
		watchOptions: { excludeDirectories: ['${configDir}/dist', 'node_modules'] },
	}),
});
process.on('exit', () => fs.rmSync(fixture.path, { recursive: true }));

const inProject = (filePath: string) => path.join(fixture.path, filePath);

const sourcePaths = range(1000).map(index => inProject(`src/directory-${index % 50}/Module${index}.ts`));
const excludedPaths = range(1000).map(index => inProject(`src/generated/directory-${index % 50}/Module${index}.ts`));
const literalFiles = range(1000).map(index => `src/directory-${index % 50}/Module${index}.ts`);

const pathAliases = Object.fromEntries([
	...range(100).map(index => [`@package${index}`, [`./packages/${index}/index.ts`]]),
	...range(12).map(index => [`@scope${index}/*`, [`./scopes/${index}/*`]]),
]);

/**
 * Each workload returns a function to time. Setup runs once, outside the timing.
 * Lookups loop over many inputs, so one run is one batch.
 */
export const createWorkloads = (library: Library): Record<string, () => unknown> => {
	const { parseTsconfig, createFilesMatcher, createPathsMatcher } = library;

	// The cache holds file contents, so this times parsing without the filesystem
	const cache = new Map();
	const smallConfigPath = inProject('tsconfig.json');
	const extendingConfigPath = inProject('extends.json');
	parseTsconfig(smallConfigPath, cache);
	parseTsconfig(extendingConfigPath, cache);

	const createMatcher = (config: object) => createFilesMatcher({
		path: inProject('tsconfig.json'),
		config,
	}, false);
	const count = (filePaths: string[], matches: ReturnType<typeof createMatcher>) => {
		let matched = 0;
		for (const filePath of filePaths) {
			if (matches(filePath)) {
				matched += 1;
			}
		}
		return matched;
	};

	const includeConfig = {
		include: ['src', 'tests/**/*.ts'],
		exclude: ['src/generated', 'coverage'],
	};
	const literalConfig = { files: literalFiles };
	const includeMatcher = createMatcher(includeConfig);
	const literalMatcher = createMatcher(literalConfig);
	const pathsConfig = {
		path: smallConfigPath,
		config: { compilerOptions: { paths: pathAliases } },
	};
	const pathsMatcher = createPathsMatcher(pathsConfig)!;
	const resolveAll = (specifiers: string[]) => {
		let candidates = 0;
		for (const specifier of specifiers) {
			candidates += pathsMatcher(specifier).length;
		}
		return candidates;
	};
	const exactSpecifiers = range(100).map(index => `@package${index}`);
	const wildcardSpecifiers = range(100).map(index => `@scope${index % 12}/module${index}`);
	const unmatchedSpecifiers = range(100).map(index => `dependency${index}`);

	return {
		'parseTsconfig: small config': () => parseTsconfig(smallConfigPath, cache),
		'parseTsconfig: inherited path options': () => parseTsconfig(extendingConfigPath, cache),
		'createFilesMatcher: 1,000 literal files': () => createMatcher(literalConfig),
		'createFilesMatcher: include and exclude': () => createMatcher(includeConfig),
		'files matcher: 1,000 included paths': () => count(sourcePaths, includeMatcher),
		'files matcher: 1,000 excluded paths': () => count(excludedPaths, includeMatcher),
		'files matcher: 1,000 paths against 1,000 literal files': () => count(sourcePaths, literalMatcher),
		'createPathsMatcher: 112 aliases': () => createPathsMatcher(pathsConfig),
		'paths matcher: 100 exact lookups': () => resolveAll(exactSpecifiers),
		'paths matcher: 100 wildcard lookups': () => resolveAll(wildcardSpecifiers),
		'paths matcher: 100 unmatched lookups': () => resolveAll(unmatchedSpecifiers),
	};
};
