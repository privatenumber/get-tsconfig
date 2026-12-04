import path from 'node:path';
import { testSuite, expect } from 'manten';
import { createFixture } from 'fs-fixture';
import slash from 'slash';
import ts from 'typescript';
import { parseTsconfig, createFilesMatcher, type TsConfigJson } from '#get-tsconfig';

/**
 * Generated configs are parsed by both get-tsconfig and TypeScript, and must mean the same thing.
 * Paths are compared after resolving them, so `./a` and `a/` are equal.
 */

type OptionDeclaration = {
	name: string;
	type: unknown;
	isFilePath?: boolean;
	isCommandLineOnly?: boolean;
	element?: { isFilePath?: boolean };
};

// Internal, but it makes a path option added by a TypeScript upgrade tested automatically
const { optionDeclarations, optionsForWatch } = ts as unknown as {
	optionDeclarations: OptionDeclaration[];
	optionsForWatch: OptionDeclaration[];
};

// The config's own path, and diagnostics output that configs rarely set
const ignoredOptions = new Set(['project', 'generateTrace', 'generateCpuProfile']);

const getPathOptions = (declarations: OptionDeclaration[]) => declarations.filter(option => (
	(option.isFilePath || option.element?.isFilePath)
	&& !option.isCommandLineOnly
	&& !ignoredOptions.has(option.name)
));

const createPathValues = (
	options: OptionDeclaration[],
	value: string,
) => Object.fromEntries(
	options.map(({ name, type }) => [name, type === 'list' ? [value] : value]),
);

const parseWithTypescript = (configPath: string) => ts.parseJsonConfigFileContent(
	ts.readConfigFile(configPath, ts.sys.readFile).config,
	ts.sys,
	path.dirname(configPath),
	undefined,
	configPath,
);

const resolveValue = (directory: string, value: unknown): unknown => {
	if (Array.isArray(value)) {
		return value.map(item => resolveValue(directory, item));
	}
	return typeof value === 'string' ? slash(path.resolve(directory, value)) : value;
};

// `<root>/` in a config is replaced with the absolute fixture path
const createConfigFile = (config: TsConfigJson) => (
	{ fixturePath }: { fixturePath: string },
) => JSON.stringify(config).replaceAll(
	'<root>/',
	() => JSON.stringify(slash(path.join(fixturePath, '/'))).slice(1, -1),
);

/**
 * Where the config under test is declared, relative to the config that gets parsed.
 * Each case adds its own config files to one shared fixture.
 */
const layouts = {
	local: (id: string, config: TsConfigJson) => ({
		[`${id}.json`]: createConfigFile(config),
	}),
	'extends from subdirectory': (id: string, config: TsConfigJson) => ({
		[`${id}.json`]: JSON.stringify({ extends: `./configs/${id}.json` }),
		[`configs/${id}.json`]: createConfigFile(config),
	}),
	'extends from extended config': (id: string, config: TsConfigJson) => ({
		[`${id}.json`]: JSON.stringify({ extends: `./configs/${id}.json` }),
		[`configs/${id}.json`]: JSON.stringify({ extends: `./nested/${id}.json` }),
		[`configs/nested/${id}.json`]: createConfigFile(config),
	}),
};

const sourceFiles = [
	'a.ts',
	'B.ts',
	'.hidden.ts',
	'src/a.ts',
	'src/types.d.ts',
	'src/.hidden/a.ts',
	'src/nested/b.ts',
	'dist/a.ts',
	'dotted.directory/a.ts',
	'node_modules/package/a.ts',
	'src/node_modules/package/a.ts',
	'configs/a.ts',
	'configs/src/a.ts',
	'data.json',
	'javascript/a.js',
	'javascript/a.min.js',
	'javascript/b.min.js/a.ts',
	'priority/a.ts',
	'priority/a.js',
	'emoji/\u{1F600}.ts',
];

const pathForms = [
	'directory',
	'./directory',
	'directory/',
	'./directory/nested/../other',
	'../directory',
	'.',
	'<root>/directory',
	'${configDir}',
	'${configDir}/directory',
	'${configDir}/directory/',
	'${configDir}/../directory',
];

const fileSpecs = [
	'src',
	'src/',
	'./src',
	'src//a.ts',
	'src/../dist',
	'src/*',
	'src/*/',
	'src/**',
	'src/**/',
	'src/**/*',
	'src/**/*.ts',
	'**/a.ts',
	'**/*',
	'**/node_modules/**/*',
	'**/../a.ts',
	'*',
	'.',
	'./',
	'?.ts',
	'?hidden.ts',
	'src/?.ts',
	'src/[a].ts',
	'a.ts',
	'a.ts/',
	'b.ts',
	'SRC',
	'dist/',
	'dotted.directory',
	'node_modules',
	'<root>/src',
	'<root>/src/',
	'<root>/a.ts',
	'<root>/src/../src/**/*.ts',
	String.raw`<root>/src\nested`,
	'${configDir}/src',
	'${configDir}/src/',
	'${configDir}/a.ts',
];

const fileSpecConfigs: Record<string, (spec: string) => TsConfigJson> = {
	include: spec => ({ include: [spec] }),
	exclude: spec => ({
		include: ['**/*'],
		exclude: [spec],
	}),
	files: spec => ({ files: [spec] }),
	outDir: spec => ({ compilerOptions: { outDir: spec } }),
};

// File specs that depend on other options, or on specific file names
const fileSelectionConfigs: TsConfigJson[] = [
	{
		compilerOptions: { resolveJsonModule: true },
		include: ['*.json'],
	},
	{
		compilerOptions: { resolveJsonModule: true },
		include: ['*'],
	},
	{
		compilerOptions: { allowJs: true },
		include: ['priority'],
	},
	{
		compilerOptions: { allowJs: true },
		include: ['javascript/*'],
	},
	{
		compilerOptions: { allowJs: true },
		include: ['javascript/a.?in.js'],
	},
	{
		compilerOptions: { checkJs: true },
		include: ['javascript/a.js'],
	},
	{ include: ['javascript/*/a.ts'] },
	{ include: ['emoji/?.ts'] },
	{ include: ['node_modul?s/package/a.ts'] },
];

/**
 * Cases where get-tsconfig is known to differ from TypeScript. Remove an entry when it is fixed:
 * an entry that no longer differs fails the test.
 */
const knownDifferences = [
	// TypeScript drops a spec with `..` after `**` (TS5065)
	'include: **/../a.ts (local): adds a.ts',
	'exclude: **/../a.ts (local): misses a.ts',
	'include: **/../a.ts (extends from subdirectory): adds configs/a.ts',
	'exclude: **/../a.ts (extends from subdirectory): misses configs/a.ts',

	// JSON files are never selected by `include`
	'{"compilerOptions":{"resolveJsonModule":true},"include":["*.json"]}: misses data.json',

	// TypeScript drops `a.js` when `a.ts` exists. The matcher does not read the filesystem
	'{"compilerOptions":{"allowJs":true},"include":["priority"]}: adds priority/a.js',

	// TypeScript keeps a wildcard from matching a package directory
	'{"include":["node_modul?s/package/a.ts"]}: adds node_modules/package/a.ts',
];

export default testSuite('TypeScript parity', ({ test }) => {
	test('path options', async () => {
		const compilerPathOptions = getPathOptions(optionDeclarations);
		const watchPathOptions = getPathOptions(optionsForWatch);
		const cases = Object.entries(layouts).flatMap(
			([layout, createFiles]) => pathForms.map(form => ({
				layout,
				createFiles,
				form,
			})),
		);

		await using fixture = await createFixture(Object.assign(
			{ 'index.ts': '' },
			...cases.map(({ createFiles, form }, index) => createFiles(`case-${index}`, {
				compilerOptions: createPathValues(compilerPathOptions, form),
				watchOptions: createPathValues(watchPathOptions, form),
			})),
		));

		const differences = cases.flatMap(({ layout, form }, index) => {
			const configPath = fixture.getPath(`case-${index}.json`);
			const directory = path.dirname(configPath);
			const expected = parseWithTypescript(configPath);
			const actual = parseTsconfig(configPath);

			return [
				...compilerPathOptions.map(({ name }) => [
					name,
					expected.options[name],
					actual.compilerOptions?.[name as 'outDir'],
				] as const),
				...watchPathOptions.map(({ name }) => [
					name,
					expected.watchOptions?.[name],
					actual.watchOptions?.[name as 'excludeFiles'],
				] as const),
			]
				.filter(([, expectedValue, actualValue]) => (
					JSON.stringify(resolveValue(directory, expectedValue))
					!== JSON.stringify(resolveValue(directory, actualValue))
				))
				.map(([name]) => `${name}: ${form} (${layout})`);
		});

		expect(differences).toStrictEqual([]);
	});

	test('file selection', async () => {
		const cases = [
			...Object.entries(layouts).flatMap(
				([layout, createFiles]) => Object.entries(fileSpecConfigs).flatMap(
					([property, createConfig]) => fileSpecs.map(spec => ({
						name: `${property}: ${spec} (${layout})`,
						createFiles,
						config: createConfig(spec),
					})),
				),
			),
			...fileSelectionConfigs.map(config => ({
				name: JSON.stringify(config),
				createFiles: layouts.local,
				config,
			})),
		];

		await using fixture = await createFixture(Object.assign(
			Object.fromEntries(sourceFiles.map(filePath => [filePath, ''])),
			...cases.map(({ createFiles, config }, index) => createFiles(`case-${index}`, config)),
		));

		const { useCaseSensitiveFileNames } = ts.sys;
		const toKey = (filePath: string) => {
			const resolved = slash(path.resolve(filePath));
			return useCaseSensitiveFileNames ? resolved : resolved.toLowerCase();
		};

		const differences = cases.flatMap(({ name }, index) => {
			const configPath = fixture.getPath(`case-${index}.json`);
			const selected = new Set(parseWithTypescript(configPath).fileNames.map(toKey));
			const matches = createFilesMatcher(
				{
					path: configPath,
					config: parseTsconfig(configPath),
				},
				useCaseSensitiveFileNames,
			);
			return sourceFiles.flatMap((filePath) => {
				const absolutePath = fixture.getPath(filePath);
				const isSelected = selected.has(toKey(absolutePath));
				return isSelected === Boolean(matches(absolutePath))
					? []
					: `${name}: ${isSelected ? 'misses' : 'adds'} ${filePath}`;
			});
		});

		expect(differences).toStrictEqual(knownDifferences);
	});
});
