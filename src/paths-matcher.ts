import path from 'node:path';
import type { TsconfigResult } from './types.js';
import { implicitBaseUrlSymbol } from './utils/constants.js';
import {
	isRootedDiskPath,
	pathIsAbsolute,
	pathIsRelative,
	resolvePath,
} from './utils/typescript-path.js';

type StarPattern = {
	prefix: string;
	suffix: string;
};

type PathEntry<T extends string | StarPattern> = {
	pattern: T;
	substitutions: string[];
};

const starPattern = /\*/g;

const assertStarCount = (
	pattern: string,
	errorMessage: string,
) => {
	const starCount = pattern.match(starPattern);
	if (starCount && starCount.length > 1) {
		throw new Error(errorMessage);
	}
};

const parsePattern = (pattern: string) => {
	if (pattern.includes('*')) {
		const [prefix, suffix] = pattern.split('*');
		return {
			prefix,
			suffix,
		} as StarPattern;
	}

	return pattern;
};

const isPatternMatch = (
	{ prefix, suffix }: StarPattern,
	candidate: string,
) => (
	candidate.length >= prefix.length + suffix.length
	&& candidate.startsWith(prefix)
	&& candidate.endsWith(suffix)
);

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

type CompiledPaths = {
	exactEntries: Map<string, string[]>;
	patternEntries: PathEntry<StarPattern>[];
	resolvedBaseUrl: string;
	baseUrl: string | undefined;
} | null;

const compilePaths = (
	tsconfig: TsconfigResult,
): CompiledPaths => {
	const { compilerOptions } = tsconfig.config;
	if (!compilerOptions) {
		return null;
	}

	// An empty baseUrl is set: TypeScript resolves it to the config's directory
	const { baseUrl, paths } = compilerOptions;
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

	const pathEntries = paths
		? parsePaths(paths, baseUrl)
		: [];

	const exactEntries = new Map<string, string[]>();
	const patternEntries: PathEntry<StarPattern>[] = [];

	for (const entry of pathEntries) {
		if (typeof entry.pattern === 'string') {
			exactEntries.set(entry.pattern, entry.substitutions);
		} else {
			patternEntries.push(entry as PathEntry<StarPattern>);
		}
	}

	return {
		exactEntries,
		patternEntries,
		resolvedBaseUrl,
		baseUrl,
	};
};

const compiledCache = new WeakMap<TsconfigResult, CompiledPaths>();

/**
 * Resolves a specifier against a tsconfig's `compilerOptions.paths` mappings.
 *
 * Returns every candidate TypeScript 5.8+ would try, in order: `paths` first, then `baseUrl`
 * for non-relative specifiers. TypeScript stops at the first candidate that resolves. Returns an
 * empty array when no `paths` are configured or no pattern matches.
 *
 * Each candidate is `normalizePath(combinePaths(base, path))`, as in TypeScript's resolver:
 * https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L1550-L1663
 * https://github.com/microsoft/TypeScript/blob/c63de15a992d37f0d6cec03ac7631872838602cb/src/compiler/moduleNameResolver.ts#L3159-L3185
 * Does not perform actual file resolution — compatible with any
 * file/build system resolver.
 *
 * Results are cached per tsconfig object. The tsconfig must not be
 * mutated after the first call.
 *
 * @param tsconfig - The resolved tsconfig to resolve against (treat as immutable).
 * @param specifier - The import specifier to resolve.
 * @returns Array of possible file paths, or empty array if no match.
 */
export const resolvePathAlias = (
	tsconfig: TsconfigResult,
	specifier: string,
): string[] => {
	let compiled = compiledCache.get(tsconfig);
	if (compiled === undefined) {
		compiled = compilePaths(tsconfig);
		compiledCache.set(tsconfig, compiled);
	}

	if (!compiled) {
		return [];
	}

	// Relative specifiers skip both paths and baseUrl
	if (pathIsRelative(specifier)) {
		return [];
	}

	const {
		exactEntries, patternEntries, resolvedBaseUrl, baseUrl,
	} = compiled;

	const toCandidate = (filePath: string) => resolvePath(resolvedBaseUrl, filePath);

	const exactMatch = exactEntries.get(specifier);
	if (exactMatch) {
		return exactMatch.map(toCandidate);
	}

	let matchedValue: PathEntry<StarPattern> | undefined;
	let longestMatchPrefixLength = -1;

	for (const pathEntry of patternEntries) {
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
