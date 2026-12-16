import path from 'node:path';
import slash from 'slash';
import type { TsConfigJson, TsConfigJsonResolved, Cache } from '../types.js';
import { normalizeRelativePath } from '../utils/normalize-relative-path.js';
import { readJsonc } from '../utils/read-jsonc.js';
import { implicitBaseUrlSymbol, configDirPlaceholder } from '../utils/constants.js';
import { resolveExtendsPath } from './resolve-extends-path.js';

const pathRelative = (from: string, to: string) => normalizeRelativePath(path.relative(from, to));

// An absolute path is not joined to the config directory
const relativizeToConfig = (directoryPath: string, filePath: string) => (
	path.isAbsolute(filePath)
		? pathRelative(directoryPath, filePath)
		: normalizeRelativePath(filePath)
);

const filesProperties = [
	'files',
	'include',
	'exclude',
] as const;

const watchOptionsPathsProperties = [
	'excludeDirectories',
	'excludeFiles',
] as const;

/**
 * Resolves a path from extended config to canonical form relative to parent config.
 * TypeScript normalizes these paths: nested/../. → .
 * Used for: baseUrl, outDir, rootDir, declarationDir, outFile, tsBuildInfoFile
 */
const resolveAndRelativize = (
	fromDirectoryPath: string,
	extendsDirectoryPath: string,
	filePath: string,
): string => {
	const absolutePath = path.resolve(extendsDirectoryPath, filePath);
	const relativePath = path.relative(fromDirectoryPath, absolutePath);
	return slash(relativePath) || './';
};

/**
 * Prefixes a pattern with relative directory path without normalization.
 * TypeScript literally prefixes: nested/../. stays as nested/../.
 * Used for: files, include, exclude patterns
 */
const prefixPattern = (
	fromDirectoryPath: string,
	extendsDirectoryPath: string,
	pattern: string,
): string => {
	const relativeDir = path.relative(fromDirectoryPath, extendsDirectoryPath);
	if (!relativeDir || path.isAbsolute(pattern)) {
		return pattern;
	}

	// Remove leading ./ from pattern to avoid double prefix like ./some-dir/./file.ts
	const cleanPattern = pattern.startsWith('./') ? pattern.slice(2) : pattern;
	return slash(`${relativeDir}/${cleanPattern}`);
};

const resolveExtends = (
	extendsPath: string,
	fromDirectoryPath: string,
	circularExtendsTracker: Set<string>,
	cache?: Cache<string>,
) => {
	const resolvedExtendsPath = resolveExtendsPath(
		extendsPath,
		fromDirectoryPath,
		cache,
	);

	if (!resolvedExtendsPath) {
		throw new Error(`File '${extendsPath}' not found.`);
	}

	if (circularExtendsTracker.has(resolvedExtendsPath)) {
		throw new Error(`Circularity detected while resolving configuration: ${resolvedExtendsPath}`);
	}

	circularExtendsTracker.add(resolvedExtendsPath);

	const extendsDirectoryPath = path.dirname(resolvedExtendsPath);
	const extendsConfig = _parseTsconfig(resolvedExtendsPath, cache, circularExtendsTracker, true);
	delete extendsConfig.references;

	const { compilerOptions } = extendsConfig;
	if (compilerOptions) {
		const { baseUrl } = compilerOptions;
		if (baseUrl && !baseUrl.startsWith(configDirPlaceholder)) {
			compilerOptions.baseUrl = resolveAndRelativize(
				fromDirectoryPath,
				extendsDirectoryPath,
				baseUrl,
			);
		}

		const { outDir } = compilerOptions;
		if (outDir && !outDir.startsWith(configDirPlaceholder)) {
			compilerOptions.outDir = resolveAndRelativize(
				fromDirectoryPath,
				extendsDirectoryPath,
				outDir,
			);
		}

		const { declarationDir } = compilerOptions;
		if (declarationDir && !declarationDir.startsWith(configDirPlaceholder)) {
			compilerOptions.declarationDir = resolveAndRelativize(
				fromDirectoryPath,
				extendsDirectoryPath,
				declarationDir,
			);
		}

		const { rootDir } = compilerOptions;
		if (rootDir && !rootDir.startsWith(configDirPlaceholder)) {
			compilerOptions.rootDir = resolveAndRelativize(
				fromDirectoryPath,
				extendsDirectoryPath,
				rootDir,
			);
		}

		const { outFile } = compilerOptions;
		if (outFile && !outFile.startsWith(configDirPlaceholder)) {
			compilerOptions.outFile = resolveAndRelativize(
				fromDirectoryPath,
				extendsDirectoryPath,
				outFile,
			);
		}

		const { tsBuildInfoFile } = compilerOptions;
		if (tsBuildInfoFile && !tsBuildInfoFile.startsWith(configDirPlaceholder)) {
			compilerOptions.tsBuildInfoFile = resolveAndRelativize(
				fromDirectoryPath,
				extendsDirectoryPath,
				tsBuildInfoFile,
			);
		}

		const { rootDirs } = compilerOptions;
		if (rootDirs) {
			compilerOptions.rootDirs = rootDirs.map(dir => (dir.startsWith(configDirPlaceholder)
				? dir
				: resolveAndRelativize(fromDirectoryPath, extendsDirectoryPath, dir)));
		}

		const { typeRoots } = compilerOptions;
		if (typeRoots) {
			compilerOptions.typeRoots = typeRoots.map(root => (root.startsWith(configDirPlaceholder)
				? root
				: resolveAndRelativize(fromDirectoryPath, extendsDirectoryPath, root)));
		}
	}

	for (const property of filesProperties) {
		const filesList = extendsConfig[property];
		if (filesList) {
			extendsConfig[property] = filesList.map((file) => {
				if (file.startsWith(configDirPlaceholder)) {
					return file;
				}

				return prefixPattern(fromDirectoryPath, extendsDirectoryPath, file);
			});
		}
	}

	return extendsConfig;
};

const outputFields = [
	'outDir',
	'declarationDir',
] as const;

/**
 * The synthesized default `exclude` is a file spec, so an output directory
 * containing a parent directory after a recursive wildcard must be normalized
 * first. As a spec, TypeScript would drop it instead of excluding the output
 */
const normalizeOutputDirectoryForExclude = (outputPath: string) => {
	const slashedPath = slash(outputPath);
	const segments = slashedPath.split('/');
	const recursiveWildcardIndex = segments.indexOf('**');
	return (
		recursiveWildcardIndex !== -1
		&& segments.slice(recursiveWildcardIndex + 1).includes('..')
			? path.posix.normalize(slashedPath)
			: outputPath
	);
};

const _parseTsconfig = (
	tsconfigPath: string,
	cache?: Cache<string>,
	circularExtendsTracker = new Set<string>(),

	/**
	 * The default `exclude` comes from the effective `outDir` and `declarationDir`,
	 * so it can only be derived after `extends` is merged. Deriving it in an
	 * extended config would leak into the extending config as an explicit `exclude`.
	 */
	isExtendedConfig = false,
): TsConfigJsonResolved => {
	/**
	 * Decided not to cache the TsConfigJsonResolved object because it's
	 * mutable.
	 *
	 * Note how `resolveExtends` can call `parseTsconfig` rescursively
	 * and actually mutates the object. It can also be mutated in
	 * user-land.
	 *
	 * By only caching fs results, we can avoid serving mutated objects
	 */
	let config: TsConfigJson;
	try {
		config = readJsonc(tsconfigPath, cache) || {};
	} catch {
		throw new Error(`Cannot resolve tsconfig at path: ${tsconfigPath}`);
	}

	if (typeof config !== 'object') {
		throw new SyntaxError(`Failed to parse tsconfig at: ${tsconfigPath}`);
	}

	const directoryPath = path.dirname(tsconfigPath);

	if (config.compilerOptions) {
		const { compilerOptions } = config;
		if (
			compilerOptions.paths
			&& !compilerOptions.baseUrl
		) {
			type WithImplicitBaseUrl = TsConfigJson.CompilerOptions & {
				[implicitBaseUrlSymbol]: string;
			};
			(compilerOptions as WithImplicitBaseUrl)[implicitBaseUrlSymbol] = directoryPath;
		}
	}

	if (config.extends) {
		const extendsPathList = (
			Array.isArray(config.extends)
				? config.extends
				: [config.extends]
		);

		delete config.extends;

		for (const extendsPath of extendsPathList.reverse()) {
			const extendsConfig = resolveExtends(
				extendsPath,
				directoryPath,
				new Set(circularExtendsTracker),
				cache,
			);
			const merged = {
				...extendsConfig,
				...config,

				compilerOptions: {
					...extendsConfig.compilerOptions,
					...config.compilerOptions,
				},
			};

			if (extendsConfig.watchOptions) {
				merged.watchOptions = {
					...extendsConfig.watchOptions,
					...config.watchOptions,
				};
			}
			config = merged;
		}
	}

	if (config.compilerOptions) {
		const { compilerOptions } = config;
		const normalizedPaths = [
			'baseUrl',
			'rootDir',
			'outFile',
			'tsBuildInfoFile',
		] as const;

		for (const property of normalizedPaths) {
			const unresolvedPath = compilerOptions[property];
			if (unresolvedPath && !unresolvedPath.startsWith(configDirPlaceholder)) {
				const resolvedBaseUrl = path.resolve(directoryPath, unresolvedPath);
				const relativeBaseUrl = pathRelative(directoryPath, resolvedBaseUrl);
				compilerOptions[property] = relativeBaseUrl;
			}
		}

		for (const outputField of outputFields) {
			let outputPath = compilerOptions[outputField];

			if (outputPath) {
				if (!isExtendedConfig && !Array.isArray(config.exclude)) {
					config.exclude = outputFields
						.map(field => compilerOptions[field])
						.filter(Boolean)
						.map(outputDirectory => normalizeOutputDirectoryForExclude(outputDirectory as string));
				}

				if (!outputPath.startsWith(configDirPlaceholder)) {
					outputPath = relativizeToConfig(directoryPath, outputPath);
				}

				compilerOptions[outputField] = outputPath;
			}
		}
	} else {
		config.compilerOptions = {};
	}

	if (config.include) {
		config.include = config.include.map(slash);
	}

	if (config.files) {
		config.files = config.files.map(file => (
			file.startsWith(configDirPlaceholder)
				? file
				: relativizeToConfig(directoryPath, file)
		));
	}

	if (config.watchOptions) {
		const { watchOptions } = config;

		for (const property of watchOptionsPathsProperties) {
			const value = watchOptions[property];
			if (value) {
				watchOptions[property] = value.map(excludePath => (
					excludePath.startsWith(configDirPlaceholder)
						? excludePath
						: slash(path.resolve(directoryPath, excludePath))
				));
			}
		}

		if (watchOptions.watchFile) {
			watchOptions.watchFile = watchOptions.watchFile.toLowerCase() as
				TsConfigJson.WatchOptions['watchFile'];
		}

		if (watchOptions.watchDirectory) {
			watchOptions.watchDirectory = watchOptions.watchDirectory.toLowerCase() as
				TsConfigJson.WatchOptions['watchDirectory'];
		}

		if (watchOptions.fallbackPolling) {
			watchOptions.fallbackPolling = watchOptions.fallbackPolling.toLowerCase() as
				TsConfigJson.WatchOptions['fallbackPolling'];
		}
	}

	return config;
};

const interpolateConfigDir = (
	filePath: string,
	configDir: string,
) => {
	if (filePath.startsWith(configDirPlaceholder)) {
		return slash(path.resolve(configDir, `./${filePath.slice(configDirPlaceholder.length)}`));
	}
};

/**
 * @see https://github.com/microsoft/TypeScript/issues/57485#issuecomment-2027787456
 * exclude paths, as it requires custom processing
 */
const compilerFieldsWithConfigDir = [
	'outDir',
	'declarationDir',
	'outFile',
	'rootDir',
	'baseUrl',
	'tsBuildInfoFile',
] as const;

const normalizeCompilerOptions = (
	compilerOptions: TsConfigJson.CompilerOptions,
) => {
	if (compilerOptions.strict) {
		const strictOptions = [
			'noImplicitAny',
			'noImplicitThis',
			'strictNullChecks',
			'strictFunctionTypes',
			'strictBindCallApply',
			'strictPropertyInitialization',
			'strictBuiltinIteratorReturn',
			'alwaysStrict',
			'useUnknownInCatchVariables',
		] as const;

		for (const key of strictOptions) {
			if (compilerOptions[key] === undefined) {
				compilerOptions[key] = true;
			}
		}
	}

	if (compilerOptions.composite) {
		compilerOptions.declaration ??= true;
		compilerOptions.incremental ??= true;
	}

	if (compilerOptions.target) {
		let target = compilerOptions.target.toLowerCase() as TsConfigJson.CompilerOptions.Target;

		if (target === 'es2015') {
			target = 'es6';
		}

		// Lower case
		compilerOptions.target = target;

		if (target === 'esnext') {
			compilerOptions.module ??= 'es6';
			compilerOptions.useDefineForClassFields ??= true;
		}

		if (
			target === 'es6'
			|| target === 'es2016'
			|| target === 'es2017'
			|| target === 'es2018'
			|| target === 'es2019'
			|| target === 'es2020'
			|| target === 'es2021'
			|| target === 'es2022'
			|| target === 'es2023'
			|| target === 'es2024'
		) {
			compilerOptions.module ??= 'es6';
		}

		if (
			target === 'es2022'
			|| target === 'es2023'
			|| target === 'es2024'
		) {
			compilerOptions.useDefineForClassFields ??= true;
		}
	}

	if (compilerOptions.module) {
		let module = compilerOptions.module.toLowerCase() as TsConfigJson.CompilerOptions.Module;

		if (module === 'es2015') {
			module = 'es6';
		}

		compilerOptions.module = module;

		if (
			module === 'es6'
			|| module === 'es2020'
			|| module === 'es2022'
			|| module === 'esnext'
			|| module === 'none'
			|| module === 'system'
			|| module === 'umd'
			|| module === 'amd'
		) {
			compilerOptions.moduleResolution ??= 'classic';
		}

		if (module === 'system') {
			compilerOptions.allowSyntheticDefaultImports ??= true;
		}

		if (
			module === 'node16'
			|| module === 'node18'
			|| module === 'node20'
			|| module === 'nodenext'
			|| module === 'preserve'
		) {
			compilerOptions.esModuleInterop ??= true;
			compilerOptions.allowSyntheticDefaultImports ??= true;
		}

		if (
			module === 'node16'
			|| module === 'node18'
			|| module === 'node20'
			|| module === 'nodenext'
		) {
			compilerOptions.moduleDetection ??= 'force';
		}

		if (module === 'node16') {
			compilerOptions.target ??= 'es2022';
			compilerOptions.moduleResolution ??= 'node16';
		}

		if (module === 'node18') {
			compilerOptions.target ??= 'es2022';
			compilerOptions.moduleResolution ??= 'node16';
		}

		if (module === 'node20') {
			compilerOptions.target ??= 'es2023';
			compilerOptions.moduleResolution ??= 'node16';
			compilerOptions.resolveJsonModule ??= true;
		}

		if (module === 'nodenext') {
			compilerOptions.target ??= 'esnext';
			compilerOptions.moduleResolution ??= 'nodenext';
			compilerOptions.resolveJsonModule ??= true;
		}

		// useDefineForClassFields is implied when effective target >= ES2022
		// TypeScript treats es3 as "not set", falling through to module's default target
		if (
			module === 'node16'
			|| module === 'node18'
			|| module === 'node20'
			|| module === 'nodenext'
		) {
			const effectiveTarget = compilerOptions.target;
			if (
				effectiveTarget === 'es3'
				|| effectiveTarget === 'es2022'
				|| effectiveTarget === 'es2023'
				|| effectiveTarget === 'es2024'
				|| effectiveTarget === 'esnext'
			) {
				compilerOptions.useDefineForClassFields ??= true;
			}
		}

		if (module === 'preserve') {
			compilerOptions.moduleResolution ??= 'bundler';
		}
	}

	if (compilerOptions.moduleResolution) {
		let moduleResolution = compilerOptions.moduleResolution.toLowerCase() as
				TsConfigJson.CompilerOptions.ModuleResolution;

		if (moduleResolution === 'node') {
			moduleResolution = 'node10';
		}

		compilerOptions.moduleResolution = moduleResolution;

		if (
			moduleResolution === 'node16'
			|| moduleResolution === 'nodenext'
			|| moduleResolution === 'bundler'
		) {
			compilerOptions.resolvePackageJsonExports ??= true;
			compilerOptions.resolvePackageJsonImports ??= true;
		}

		if (moduleResolution === 'bundler') {
			compilerOptions.allowSyntheticDefaultImports ??= true;
			compilerOptions.resolveJsonModule ??= true;
		}
	}

	if (compilerOptions.jsx) {
		compilerOptions.jsx = compilerOptions.jsx.toLowerCase() as TsConfigJson.CompilerOptions.JSX;
	}

	if (compilerOptions.moduleDetection) {
		compilerOptions.moduleDetection = compilerOptions.moduleDetection.toLowerCase() as
			TsConfigJson.CompilerOptions.ModuleDetection;
	}

	if (compilerOptions.importsNotUsedAsValues) {
		compilerOptions.importsNotUsedAsValues = compilerOptions.importsNotUsedAsValues.toLowerCase() as
			TsConfigJson.CompilerOptions.ImportsNotUsedAsValues;
	}

	if (compilerOptions.newLine) {
		compilerOptions.newLine = compilerOptions.newLine.toLowerCase() as
			TsConfigJson.CompilerOptions.NewLine;
	}

	if (compilerOptions.esModuleInterop) {
		compilerOptions.allowSyntheticDefaultImports ??= true;
	}

	if (compilerOptions.verbatimModuleSyntax) {
		compilerOptions.isolatedModules ??= true;
		compilerOptions.preserveConstEnums ??= true;
	}

	if (compilerOptions.isolatedModules) {
		compilerOptions.preserveConstEnums ??= true;
	}

	if (compilerOptions.rewriteRelativeImportExtensions) {
		compilerOptions.allowImportingTsExtensions ??= true;
	}

	if (compilerOptions.lib) {
		compilerOptions.lib = compilerOptions.lib.map(
			library => library.toLowerCase() as TsConfigJson.CompilerOptions.Lib,
		);
	}

	if (compilerOptions.checkJs) {
		compilerOptions.allowJs ??= true;
	}
};

/**
 * Parses a tsconfig file at a given path
 *
 * @param tsconfigPath - Path to the tsconfig file.
 * @param cache - Cache for storing parsed tsconfig results (default: new `Map()`).
 * @returns The parsed and resolved tsconfig JSON.
 */
export const parseTsconfig = (
	tsconfigPath: string,
	cache: Cache<string> = new Map(),
): TsConfigJsonResolved => {
	const resolvedTsconfigPath = path.resolve(tsconfigPath);
	const config = _parseTsconfig(resolvedTsconfigPath, cache);
	const configDir = path.dirname(resolvedTsconfigPath);

	const { compilerOptions } = config;
	if (compilerOptions) {
		for (const property of compilerFieldsWithConfigDir) {
			const value = compilerOptions[property];
			if (value) {
				const resolvedPath = interpolateConfigDir(value, configDir);
				compilerOptions[property] = resolvedPath ? pathRelative(configDir, resolvedPath) : value;
			}
		}

		for (const property of ['rootDirs', 'typeRoots'] as const) {
			const value = compilerOptions[property];
			if (value) {
				compilerOptions[property] = value.map(directory => relativizeToConfig(
					configDir,
					interpolateConfigDir(directory, configDir) ?? directory,
				));
			}
		}

		const { paths } = compilerOptions;
		if (paths) {
			for (const name of Object.keys(paths)) {
				paths[name] = paths[name].map(
					filePath => interpolateConfigDir(filePath, configDir) ?? filePath,
				);
			}
		}

		normalizeCompilerOptions(compilerOptions);
	}

	for (const property of filesProperties) {
		const value = config[property];
		if (value) {
			config[property] = value.map(
				filePath => interpolateConfigDir(filePath, configDir) ?? filePath,
			);
		}
	}

	const { watchOptions } = config;
	if (watchOptions) {
		for (const property of watchOptionsPathsProperties) {
			const value = watchOptions[property];
			if (value) {
				watchOptions[property] = value.map(
					excludePath => interpolateConfigDir(excludePath, configDir) ?? excludePath,
				);
			}
		}
	}

	return config;
};
