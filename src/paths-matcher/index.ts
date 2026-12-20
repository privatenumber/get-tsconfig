import path from 'node:path';
import type { TsConfigResult, PathsMatcher } from '../types.js';
import { implicitBaseUrlSymbol } from '../utils/constants.js';
import {
	isRootedDiskPath,
	pathIsAbsolute,
	pathIsRelative,
	resolvePath,
} from '../utils/typescript-path.js';
import {
	assertStarCount,
	parsePattern,
	isPatternMatch,
} from './utils.js';
import type { StarPattern, PathEntry } from './types.js';

const parsePaths = (
	paths: Partial<Record<string, string[]>>,
	baseUrl: string | undefined,
) => Object.entries(paths).map(([pattern, substitutions]) => {
	assertStarCount(pattern, `Pattern '${pattern}' can have at most one '*' character.`);

	return {
		pattern: parsePattern(pattern),
		substitutions: substitutions!.map((substitution) => {
			assertStarCount(
				substitution,
				`Substitution '${substitution}' in pattern '${pattern}' can have at most one '*' character.`,
			);

			// TypeScript reports TS5090 for the same condition
			// https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/program.ts#L4193-L4194
			if (baseUrl === undefined && !pathIsRelative(substitution) && !pathIsAbsolute(substitution)) {
				throw new Error('Non-relative paths are not allowed when \'baseUrl\' is not set. Did you forget a leading \'./\'?');
			}

			return substitution;
		}),
	} as PathEntry<string | StarPattern>;
});

/**
 * Returns every candidate TypeScript 5.9 would try for a specifier, in order, following
 * `tryLoadModuleUsingOptionalResolutionSettings`: `paths` first, then `baseUrl` for
 * non-relative specifiers. Each candidate is `normalizePath(combinePaths(base, path))`.
 * TypeScript stops at the first candidate that resolves; this returns all of them.
 *
 * Reference:
 * https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L1550-L1663
 * https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L3159-L3185
 */
export const createPathsMatcher = (
	tsconfig: TsConfigResult,
): PathsMatcher | null => {
	const { compilerOptions } = tsconfig.config;
	if (!compilerOptions) {
		return null;
	}

	// An empty baseUrl is set: TypeScript resolves it to the config's directory.
	// A null baseUrl clears an inherited one, and TypeScript drops it
	const { paths } = compilerOptions;
	const baseUrl = compilerOptions.baseUrl ?? undefined;
	if (baseUrl === undefined && !paths) {
		return null;
	}

	const implicitBaseUrl = (
		implicitBaseUrlSymbol in compilerOptions
		&& (compilerOptions[implicitBaseUrlSymbol] as string)
	);

	// TypeScript resolves file-path options the same way, which keeps a URL baseUrl intact.
	// The base is absolute, so every candidate is a rooted path
	const resolvedBaseUrl = resolvePath(
		path.resolve(path.dirname(tsconfig.path)),
		baseUrl || implicitBaseUrl || '.',
	);

	const pathEntries = (
		paths
			? parsePaths(paths, baseUrl)
			: []
	);

	const toCandidate = (filePath: string) => resolvePath(resolvedBaseUrl, filePath);

	const exactPaths = new Map<string, string[]>();
	const patternPathEntries: PathEntry<StarPattern>[] = [];
	for (const { pattern, substitutions } of pathEntries) {
		if (typeof pattern === 'string') {
			exactPaths.set(pattern, substitutions.map(toCandidate));
		} else {
			patternPathEntries.push({
				pattern,
				substitutions,
			});
		}
	}

	return (specifier: string) => {
		// Relative specifiers skip both paths and baseUrl
		if (pathIsRelative(specifier)) {
			return [];
		}

		const exactPath = exactPaths.get(specifier);
		if (exactPath) {
			return exactPath.slice();
		}

		let matchedValue: PathEntry<StarPattern> | undefined;
		let longestMatchPrefixLength = -1;

		for (const pathEntry of patternPathEntries) {
			if (
				isPatternMatch(pathEntry.pattern, specifier)
				&& pathEntry.pattern.prefix.length > longestMatchPrefixLength
			) {
				longestMatchPrefixLength = pathEntry.pattern.prefix.length;
				matchedValue = pathEntry;
			}
		}

		if (!matchedValue) {
			// TypeScript treats rooted disk paths as relative, so they skip baseUrl
			return (
				baseUrl !== undefined && !isRootedDiskPath(specifier)
					? [toCandidate(specifier)]
					: []
			);
		}

		const matchedStar = specifier.slice(
			matchedValue.pattern.prefix.length,
			specifier.length - matchedValue.pattern.suffix.length,
		);

		// An empty capture leaves the substitution as is, `*` included
		return matchedValue.substitutions.map(
			substitution => toCandidate(
				matchedStar ? substitution.replace('*', matchedStar) : substitution,
			),
		);
	};
};
