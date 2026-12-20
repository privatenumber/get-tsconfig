import path from 'node:path';
import { expect, testSuite } from 'manten';
import slash from 'slash';
import { createFixture } from 'fs-fixture';
import typescript from 'typescript';
import { isFsCaseSensitive } from 'is-fs-case-sensitive';
import { createTsconfigJson } from '../utils/fixture-helpers.js';
import {
	createFilesMatcher,
	getTsconfig,
	parseTsconfig,
	type TsConfigJsonResolved,
	type FileMatcher,
} from '#get-tsconfig';

const fsCaseSensitive = isFsCaseSensitive();

const isWindows = process.platform === 'win32';

const assertFilesMatch = (
	matcher: FileMatcher,
	files: string[],
) => {
	for (const file of files) {
		expect(matcher(file)).toBeTruthy();

		if (isWindows) {
			expect(matcher(file.replaceAll('/', '\\'))).toBeTruthy();
		}
	}
};

const fileNames = Object.freeze([
	'ts.ts',
	'tsx.tsx',
	'dts.d.ts',
	'mts.mts',
	'dmts.d.mts',
	'cts.cts',
	'dcts.d.cts',
]);

const testFiles = Object.fromEntries(
	fileNames.map(fileName => [fileName, '']),
);

const {
	sys: tsSys,
	readConfigFile,
	parseJsonConfigFileContent,
} = typescript;

const getTscMatchingFiles = (
	tsconfigPath: string,
) => {
	const tsconfigDirectoryPath = path.dirname(tsconfigPath);

	// Read tsconfig.json file
	const tsconfig = readConfigFile(tsconfigPath, tsSys.readFile);

	if (tsconfig.error) {
		throw new Error(tsconfig.error.messageText as string);
	}

	// Resolve extends
	const parsedTsconfig = parseJsonConfigFileContent(
		tsconfig.config,
		tsSys,
		tsconfigDirectoryPath,
	);

	return parsedTsconfig.fileNames.sort();
};

export default testSuite('createFilesMatcher', ({ describe }) => {
	describe('error handling', ({ test }) => {
		test('should throw on relative path', async () => {
			const tsconfig: TsConfigJsonResolved = {};
			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'index.ts': '',
			});

			const matches = createFilesMatcher({
				config: tsconfig,
				path: fixture.getPath('tsconfig.json'),
			});

			expect(() => matches('index.ts')).toThrow('Path must be absolute');
		});

		test('should not match path outside of directory', async () => {
			const tsconfig: TsConfigJsonResolved = {};

			const tsconfigSubpath = 'some-dir/tsconfig.json';
			await using fixture = await createFixture({
				[tsconfigSubpath]: createTsconfigJson(tsconfig),
				'index.ts': '',
			});

			const tsconfigPath = fixture.getPath(tsconfigSubpath);
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches('/index.ts')).toBe(undefined);
		});
	});

	describe('files', ({ test }) => {
		test('case insensitive paths', () => {
			const projectDirectory = path.resolve('/project-root');
			const config: TsConfigJsonResolved = {
				files: ['Source/File.TS', slash(path.join(projectDirectory, '../Shared/Types.d.ts'))],
				exclude: ['**/*'],
			};
			const matches = createFilesMatcher({
				config,
				path: path.join(projectDirectory, 'tsconfig.json'),
			}, false);

			expect(matches(path.join(projectDirectory, 'source/file.ts'))).toBe(config);
			expect(matches(path.join(projectDirectory, '../shared/types.d.ts'))).toBe(config);
			expect(matches(path.join(projectDirectory, 'source/other.ts'))).toBe(undefined);
		});

		test('case sensitive paths', () => {
			const projectDirectory = path.resolve('/project-root');
			const config: TsConfigJsonResolved = {
				files: ['Source/File.ts'],
			};
			const matches = createFilesMatcher({
				config,
				path: path.join(projectDirectory, 'tsconfig.json'),
			}, true);

			expect(matches(path.join(projectDirectory, 'Source/File.ts'))).toBe(config);
			expect(matches(path.join(projectDirectory, 'source/file.ts'))).toBe(undefined);
		});

		test('default case sensitivity follows the filesystem', async () => {
			const config: TsConfigJsonResolved = {
				files: ['source/file.ts'],
			};
			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(config),
				'Source/File.ts': '',
			});
			const tsconfigPath = fixture.getPath('tsconfig.json');
			const filePath = fixture.getPath('Source/File.ts');
			const matches = createFilesMatcher({
				config,
				path: tsconfigPath,
			});

			expect(matches(filePath)).toBe(fsCaseSensitive ? undefined : config);
			expect(getTsconfig(filePath, 'tsconfig.json', new Map(), true)?.path).toBe(
				fsCaseSensitive ? undefined : slash(tsconfigPath),
			);
		});

		test('case insensitive paths preserve distinct dotted I names', () => {
			const projectDirectory = path.resolve('/project-root');
			const config: TsConfigJsonResolved = {
				files: ['\u0130.ts'],
			};
			const matches = createFilesMatcher({
				config,
				path: path.join(projectDirectory, 'tsconfig.json'),
			}, false);

			expect(matches(path.join(projectDirectory, '\u0130.ts'))).toBe(config);
			expect(matches(path.join(projectDirectory, 'i\u0307.ts'))).toBe(undefined);
		});

		test('disables default include', async () => {
			const tsconfig: TsConfigJsonResolved = {
				files: ['index.ts'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'index.ts': '',
				'no-match.ts': '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);

			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('index.ts')),
			]);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			assertFilesMatch(matches, tsFiles);
			expect(matches(fixture.getPath('no-match.ts'))).toBe(undefined);
		});

		test('trailing slash', async () => {
			const tsconfig: TsConfigJsonResolved = {
				files: ['index.ts/'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'index.ts': '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);

			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('index.ts')),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('files outside of project', async () => {
			const tsconfig: TsConfigJsonResolved = {
				files: ['../index.ts'],
			};

			await using fixture = await createFixture({
				'project/tsconfig.json': createTsconfigJson(tsconfig),
				'index.ts': '',
			});

			const tsconfigPath = fixture.getPath('project/tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('index.ts')),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('files takes precedence over extensions', async () => {
			const tsconfig: TsConfigJsonResolved = {
				files: ['some-dir/index.js'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'some-dir/index.js': '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('some-dir/index.js')),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('files takes precedence over exclude', async () => {
			const tsconfig: TsConfigJsonResolved = {
				files: ['some-dir/index.ts'],
				exclude: ['some-dir/index.ts'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'some-dir/index.ts': '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('some-dir/index.ts')),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});
	});

	describe('include', ({ test, describe }) => {
		test('default include matches all TS files', async () => {
			const tsconfig: TsConfigJsonResolved = {};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'some-directory': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('specific directories', async () => {
			const periodInPath = 'period.in.path/directory';
			const tsconfig: TsConfigJsonResolved = {
				include: [
					'directory',
					'ends-with-slash/',
					periodInPath,
					'non-existent',
				],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				directory: testFiles,
				'ends-with-slash': testFiles,
				[periodInPath]: testFiles,
				'no-match': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(21);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('trailing slash', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['dir-a/*/'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'dir-a': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(7);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('ends in recursive wildcard', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['dir-a/**', 'dir-b/**/'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'dir-a': testFiles,
				'dir-b': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches(
				fixture.getPath('dir-a/ts.ts'),
			)).toBe(undefined);

			expect(matches(
				fixture.getPath('dir-b/ts.ts'),
			)).toBe(undefined);
		});

		test('include matches nested directories', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['dir-a'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'dir-a/dir-b/dir-c': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('should not match directory with prefix', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['dir-a'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'dir-abc': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches(
				fixture.getPath('dir-abc/ts.ts'),
			)).toBe(undefined);
		});

		test('relative parent directory', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['../src'],
			};

			await using fixture = await createFixture({
				'src/a.ts': '',
				'project/tsconfig.json': createTsconfigJson(tsconfig),
			});

			const tsconfigPath = fixture.getPath('project/tsconfig.json');

			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('src/a.ts')),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		describe('hidden files', ({ test }) => {
			test('should not match hidden files by default', async () => {
				const directoryName = 'some-dir';
				const tsconfig: TsConfigJsonResolved = {};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					[directoryName]: Object.fromEntries(
						fileNames.map(fileName => [`.${fileName}`, '']),
					),
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(0);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});
				expect(matches(
					path.join(fixture.path, directoryName, '.index.ts'),
				)).toBe(undefined);
			});

			test('should not match hidden directory by default', async () => {
				const directoryName = '.hidden-dir';
				const tsconfig: TsConfigJsonResolved = {};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					[directoryName]: testFiles,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(0);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});
				expect(matches(
					path.join(fixture.path, directoryName, 'index.ts'),
				)).toBe(undefined);
			});

			test('explicit directory name without star should not match', async () => {
				const directoryName = '.hidden-dir';

				const tsconfig: TsConfigJsonResolved = {
					include: [directoryName],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					[directoryName]: testFiles,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(0);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});
				expect(matches(
					path.join(fixture.path, directoryName, 'index.ts'),
				)).toBe(undefined);
			});

			test('explicit directory name with star should match', async () => {
				const directoryName = '.hidden-dir';

				const tsconfig: TsConfigJsonResolved = {
					include: [`${directoryName}/*`],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					[directoryName]: testFiles,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(7);

				assertFilesMatch(
					createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					}),
					tsFiles,
				);
			});

			test('explicit hidden glob should match hidden directory', async () => {
				const directoryName = '.hidden-dir';

				const tsconfig: TsConfigJsonResolved = {
					include: ['.*/*'],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					[directoryName]: testFiles,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(7);

				assertFilesMatch(
					createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					}),
					tsFiles,
				);
			});

			test('explicit hidden glob should match hidden files', async () => {
				const directoryName = 'some-dir';

				const tsconfig: TsConfigJsonResolved = {
					include: ['**/.*'],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					[directoryName]: Object.fromEntries(
						fileNames.map(fileName => [`.${fileName}`, '']),
					),
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(7);

				assertFilesMatch(
					createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					}),
					tsFiles,
				);
			});
		});

		for (const directory of ['node_modules', 'bower_components', 'jspm_packages']) {
			describe(directory, ({ test }) => {
				test('exclude by default', async () => {
					const directoryName = `${directory}/some-pkg`;
					const tsconfig: TsConfigJsonResolved = {};

					await using fixture = await createFixture({
						'tsconfig.json': createTsconfigJson(tsconfig),
						[directoryName]: testFiles,
					});

					const tsconfigPath = fixture.getPath('tsconfig.json');
					const tsFiles = getTscMatchingFiles(tsconfigPath);
					expect(tsFiles.length).toBe(0);

					const matches = createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					});
					expect(matches(
						path.join(fixture.path, directoryName, 'index.ts'),
					)).toBe(undefined);
				});

				test('explictly include', async () => {
					const tsconfig: TsConfigJsonResolved = {
						include: [directory],
					};

					await using fixture = await createFixture({
						'tsconfig.json': createTsconfigJson(tsconfig),
						[`${directory}/some-pkg`]: testFiles,
					});

					const tsconfigPath = fixture.getPath('tsconfig.json');
					const tsFiles = getTscMatchingFiles(tsconfigPath);
					expect(tsFiles.length).toBe(7);

					assertFilesMatch(
						createFilesMatcher({
							config: tsconfig,
							path: tsconfigPath,
						}),
						tsFiles,
					);
				});

				test(`project in ${directory}`, async () => {
					const tsconfig: TsConfigJsonResolved = {};

					await using fixture = await createFixture({
						[directory]: {
							'tsconfig.json': createTsconfigJson(tsconfig),
							'some-dir': testFiles,
						},
					});

					const tsconfigPath = path.join(fixture.path, directory, 'tsconfig.json');
					const tsFiles = getTscMatchingFiles(tsconfigPath);
					expect(tsFiles.length).toBe(7);

					assertFilesMatch(
						createFilesMatcher({
							config: tsconfig,
							path: tsconfigPath,
						}),
						tsFiles,
					);
				});
			});
		}

		describe('case sensitivity', ({ test }) => {
			test('default', async () => {
				const projectDirectory = '/project-root';
				const matches = createFilesMatcher({
					config: {
						include: ['SOME-DIR'],
					},
					path: path.join(projectDirectory, 'tsconfig.json'),
				});

				expect(matches(
					path.join(projectDirectory, 'SOME-DIR/INDEX.ts'),
				)).toBeTruthy();

				if (fsCaseSensitive) {
					expect(matches(
						path.join(projectDirectory, 'some-dir/index.ts'),
					)).toBe(undefined);
				} else {
					expect(matches(
						path.join(projectDirectory, 'some-dir/index.ts'),
					)).toBeTruthy();
				}
			});

			test('case sensitive', async () => {
				const projectDirectory = '/project-root';
				const matches = createFilesMatcher(
					{
						config: {
							include: ['SOME-DIR'],
						},
						path: path.join(projectDirectory, 'tsconfig.json'),
					},
					true,
				);

				expect(matches(
					path.join(projectDirectory, 'SOME-DIR/index.ts'),
				)).toBeTruthy();
				expect(matches(
					path.join(projectDirectory, 'some-dir/index.ts'),
				)).toBe(undefined);
			});
		});

		describe('globs', ({ describe, test }) => {
			test('?', async () => {
				const tsconfig: TsConfigJsonResolved = {
					include: [
						'some-dir/?.ts',
						'some-dir/?b??ts',
					],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'some-dir': {
						'a.ts': '',
						'abc.ts': '',
						'nested-dir': {
							'd.ts': '',
						},
					},
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(2);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				assertFilesMatch(matches, tsFiles);
				expect(matches(
					fixture.getPath('some-dir/nested-dir/d.ts'),
				)).toBe(undefined);
			});

			describe('*', ({ test }) => {
				test('single', async () => {
					const tsconfig: TsConfigJsonResolved = {
						include: ['*'],
					};

					await using fixture = await createFixture({
						'tsconfig.json': createTsconfigJson(tsconfig),
						'a.ts': '',
					});

					const tsconfigPath = fixture.getPath('tsconfig.json');

					const tsFiles = getTscMatchingFiles(tsconfigPath);
					expect(tsFiles).toStrictEqual([
						slash(fixture.getPath('a.ts')),
					]);

					assertFilesMatch(
						createFilesMatcher({
							config: tsconfig,
							path: tsconfigPath,
						}),
						tsFiles,
					);
				});

				test('multiple', async () => {
					const tsconfig: TsConfigJsonResolved = {
						include: [
							'some-dir/*b*',
							'some-dir/dot*ts',
						],
					};

					await using fixture = await createFixture({
						'tsconfig.json': createTsconfigJson(tsconfig),
						'some-dir': {
							'a.ts': '',
							'aaabccc.ts': '',
							'dot.ts': '',
							'nested-dir': {
								'd.ts': '',
							},
						},
					});

					const tsconfigPath = fixture.getPath('tsconfig.json');
					const tsFiles = getTscMatchingFiles(tsconfigPath);
					expect(tsFiles).toStrictEqual([
						fixture.getPath('some-dir/aaabccc.ts'),
						fixture.getPath('some-dir/dot.ts'),
					].map(slash));

					const matches = createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					});

					assertFilesMatch(matches, tsFiles);
					expect(matches(
						fixture.getPath('some-dir/nested-dir/d.ts'),
					)).toBe(undefined);
				});
			});

			test('**/', async () => {
				const tsconfig: TsConfigJsonResolved = {
					include: ['some-dir/**/*'],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'some-dir': {
						'a.ts': '',
						'bc.ts': '',
						'nested-dir': {
							'd.ts': '',
						},
					},
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles).toStrictEqual([
					fixture.getPath('some-dir/a.ts'),
					fixture.getPath('some-dir/bc.ts'),
					fixture.getPath('some-dir/nested-dir/d.ts'),
				].map(slash));

				assertFilesMatch(
					createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					}),
					tsFiles,
				);
			});

			test('** inside segment in include is not recursive', async () => {
				const tsconfig: TsConfigJsonResolved = {
					include: ['some-dir/**.ts'],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'some-dir.ts': '',
					'some-dir': {
						'a.ts': '',
						'nested-dir': {
							'd.ts': '',
						},
					},
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles).toStrictEqual([
					slash(fixture.getPath('some-dir/a.ts')),
				]);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				assertFilesMatch(matches, tsFiles);
				expect(matches(fixture.getPath('some-dir.ts'))).toBe(undefined);
				expect(matches(fixture.getPath('some-dir/nested-dir/d.ts'))).toBe(undefined);
			});

			test('** inside segment in exclude is not recursive', async () => {
				const tsconfig: TsConfigJsonResolved = {
					include: ['**/*'],
					exclude: ['some-dir/foo**/bar.ts'],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'some-dir': {
						'foobar.ts': '',
						foo: {
							'bar.ts': '',
							sub: {
								'bar.ts': '',
							},
						},
						foo123: {
							'bar.ts': '',
						},
					},
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles).toStrictEqual([
					fixture.getPath('some-dir/foo/sub/bar.ts'),
					fixture.getPath('some-dir/foobar.ts'),
				].map(slash));

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				assertFilesMatch(matches, tsFiles);
				expect(matches(fixture.getPath('some-dir/foo/bar.ts'))).toBe(undefined);
				expect(matches(fixture.getPath('some-dir/foo123/bar.ts'))).toBe(undefined);
			});
		});
	});

	describe('.min.js', ({ test }) => {
		const filePath = 'some-dir/index.min.js';

		test('explicit files', async () => {
			const tsconfig: TsConfigJsonResolved = {
				compilerOptions: {
					allowJs: true,
				},
				files: [filePath],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[filePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(path.join(fixture.path, filePath)),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('explicit include', async () => {
			const tsconfig: TsConfigJsonResolved = {
				compilerOptions: {
					allowJs: true,
				},
				include: [filePath],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[filePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(path.join(fixture.path, filePath)),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('empty exclude', async () => {
			const tsconfig: TsConfigJsonResolved = {
				compilerOptions: {
					allowJs: true,
				},
				exclude: [],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[filePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches(
				path.join(fixture.path, filePath),
			)).toBe(undefined);
		});

		test('empty exclude with directory include', async () => {
			const tsconfig: TsConfigJsonResolved = {
				compilerOptions: {
					allowJs: true,
				},
				include: ['some-dir'],
				exclude: [],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[filePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches(
				path.join(fixture.path, filePath),
			)).toBe(undefined);
		});
	});

	describe('exclude', ({ test, describe }) => {
		describe('default: outDir & declarationDir', ({ test }) => {
			const directoryNames = ['out-dir', 'declaration-dir'];

			const directoryFileNames = directoryNames.flatMap(
				directoryName => fileNames.map(fileName => `${directoryName}/${fileName}`),
			);

			const directories = Object.freeze(
				Object.fromEntries(directoryFileNames.map(
					filePath => [filePath, ''],
				)),
			);

			test('exclude by default', async () => {
				const tsconfig: TsConfigJsonResolved = {
					compilerOptions: {
						outDir: 'out-dir',
						declarationDir: 'declaration-dir',
					},
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					...directories,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(0);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				for (const filePath of directoryFileNames) {
					const absoluteFilePath = path.join(fixture.path, filePath);
					expect(matches(absoluteFilePath)).toBe(undefined);
				}
			});

			test('trailing slash', async () => {
				const tsconfig: TsConfigJsonResolved = {
					compilerOptions: {
						outDir: 'out-dir/',
						declarationDir: 'declaration-dir/',
					},
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					...directories,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(0);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				for (const filePath of directoryFileNames) {
					const absoluteFilePath = path.join(fixture.path, filePath);
					expect(matches(absoluteFilePath)).toBe(undefined);
				}
			});

			test('overwritable', async () => {
				const tsconfig: TsConfigJsonResolved = {
					compilerOptions: {
						outDir: 'out-dir',
						declarationDir: 'declaration-dir',
					},
					exclude: [],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					...directories,
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);

				expect(tsFiles).toStrictEqual(
					directoryFileNames.map(filePath => slash(path.join(fixture.path, filePath))).sort(),
				);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				for (const filePath of directoryFileNames) {
					const absoluteFilePath = path.join(fixture.path, filePath);
					expect(matches(absoluteFilePath)).toBeTruthy();
				}
			});
		});

		test('exclude takes precedence over include', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['some-dir'],
				exclude: ['some-dir'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'some-dir/index.ts': '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches(
				fixture.getPath('some-dir/index.ts'),
			)).toBe(undefined);
		});

		test('trailing slash', async () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['some-dir', 'other-dir'],
				exclude: ['some-dir/', 'other-dir/**/'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'some-dir/index.ts': '',
				'other-dir/index.ts': '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});

			expect(matches(
				fixture.getPath('some-dir/index.ts'),
			)).toBe(undefined);

			expect(matches(
				fixture.getPath('other-dir/index.ts'),
			)).toBe(undefined);
		});

		test('should not ignore directory with prefix', async () => {
			const tsconfig: TsConfigJsonResolved = {
				exclude: ['dir-prefix'],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				'dir-prefixabc': testFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(7);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		describe('case sensitivity', ({ test }) => {
			test('default', async () => {
				const projectDirectory = '/project-root';
				const matches = createFilesMatcher({
					config: {
						exclude: ['SOME-DIR'],
					},
					path: path.join(projectDirectory, 'tsconfig.json'),
				});

				expect(matches(
					path.join(projectDirectory, 'SOME-DIR/INDEX.ts'),
				)).toBe(undefined);

				if (fsCaseSensitive) {
					expect(matches(
						path.join(projectDirectory, 'some-dir/index.ts'),
					)).toBeTruthy();
				} else {
					expect(matches(
						path.join(projectDirectory, 'some-dir/index.ts'),
					)).toBe(undefined);
				}
			});

			test('case sensitive', async () => {
				const projectDirectory = '/project-root';
				const matches = createFilesMatcher(
					{
						config: {
							exclude: ['SOME-DIR'],
						},
						path: path.join(projectDirectory, 'tsconfig.json'),
					},
					true,
				);

				expect(matches(
					path.join(projectDirectory, 'SOME-DIR/index.ts'),
				)).toBe(undefined);
				expect(matches(
					path.join(projectDirectory, 'some-dir/index.ts'),
				)).toBeTruthy();
			});
		});

		describe('globs', ({ test }) => {
			test('?', async () => {
				const tsconfig: TsConfigJsonResolved = {
					exclude: [
						'some-dir/?.ts',
						'some-dir/?b??ts',
					],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'some-dir': {
						'a.ts': '',
						'abc.ts': '',
						'nested-dir': {
							'd.ts': '',
						},
					},
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);

				expect(tsFiles).toStrictEqual([
					slash(fixture.getPath('some-dir/nested-dir/d.ts')),
				]);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				expect(matches(
					fixture.getPath('some-dir/a.ts'),
				)).toBe(undefined);
				expect(matches(
					fixture.getPath('some-dir/abc.ts'),
				)).toBe(undefined);

				assertFilesMatch(matches, tsFiles);
			});

			test('*', async () => {
				const tsconfig: TsConfigJsonResolved = {
					exclude: [
						'some-dir/*b*',
						'some-dir/q*eee*t*',
					],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'some-dir': {
						'a.ts': '',
						'abc.ts': '',
						'qwwweeerrrt.ts': '',
						'nested-dir': {
							'd.ts': '',
						},
					},
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles).toStrictEqual([
					fixture.getPath('some-dir/a.ts'),
					fixture.getPath('some-dir/nested-dir/d.ts'),
				].map(slash));

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				assertFilesMatch(matches, tsFiles);
				expect(matches(
					fixture.getPath('some-dir/abc.ts'),
				)).toBe(undefined);
				expect(matches(
					fixture.getPath('some-dir/qwwweeerrrt.ts'),
				)).toBe(undefined);
			});

			test('**/', async () => {
				const tsconfig: TsConfigJsonResolved = {
					exclude: ['some-dir/**/*'],
				};

				const files = [
					'a.ts',
					'some-dir/b.ts',
					'some-dir/nested-dir/c.ts',
				];

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					...Object.fromEntries(
						files.map(fileName => [fileName, '']),
					),
				});

				const tsconfigPath = fixture.getPath('tsconfig.json');
				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles).toStrictEqual([
					slash(path.join(fixture.path, files[0])),
				]);

				const matches = createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				});

				expect(matches(
					path.join(fixture.path, files[0]),
				)).toBeTruthy();
				expect(matches(
					path.join(fixture.path, files[1]),
				)).toBe(undefined);
				expect(matches(
					path.join(fixture.path, files[2]),
				)).toBe(undefined);
			});
		});
	});

	describe('.js', ({ test }) => {
		test('should not match', async () => {
			const tsconfig: TsConfigJsonResolved = {};

			const jsFilePath = 'index.js';
			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[jsFilePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');

			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});
			expect(matches(
				path.join(fixture.path, jsFilePath),
			)).toBe(undefined);
		});

		test('should match with allowJs', async () => {
			const tsconfig: TsConfigJsonResolved = {
				compilerOptions: {
					allowJs: true,
				},
			};

			const jsFilePath = 'index.js';
			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[jsFilePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);

			expect(tsFiles).toStrictEqual([
				slash(path.join(fixture.path, jsFilePath)),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});

		test('shouldnt match .js even if explicitly in "includes"', async () => {
			const filePath = 'file.js';
			const tsconfig: TsConfigJsonResolved = {
				include: [filePath],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[filePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(0);

			const matches = createFilesMatcher({
				config: tsconfig,
				path: tsconfigPath,
			});
			expect(matches(
				path.join(fixture.path, filePath),
			)).toBe(undefined);
		});

		test('matches .js if explicitly in "files"', async () => {
			const filePath = 'file.js';
			const tsconfig: TsConfigJsonResolved = {
				files: [filePath],
			};

			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				[filePath]: '',
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);

			// Matches but errors: Did you mean to enable the 'allowJs' option?
			expect(tsFiles).toStrictEqual([
				slash(path.join(fixture.path, filePath)),
			]);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});
	});

	describe('.json', ({ test }) => {
		const jsonFiles = {
			'index.ts': '',
			'data/a.json': '{}',
			'data/b.json': '{}',
			'other.json': '{}',
		};

		const assertTscJsonMatches = async (
			tsconfig: TsConfigJsonResolved,
			expectedFiles: string[],
		) => {
			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson(tsconfig),
				...jsonFiles,
			});

			const tsconfigPath = fixture.getPath('tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual(
				expectedFiles.map(filePath => slash(fixture.getPath(filePath))).sort(),
			);

			const matches = createFilesMatcher({
				config: parseTsconfig(tsconfigPath),
				path: tsconfigPath,
			});
			assertFilesMatch(matches, tsFiles);

			for (const filePath of Object.keys(jsonFiles)) {
				if (!expectedFiles.includes(filePath)) {
					expect(matches(fixture.getPath(filePath))).toBe(undefined);
				}
			}
		};

		test('should not match without resolveJsonModule', async () => {
			await assertTscJsonMatches(
				{
					include: ['index.ts', 'data/*.json'],
				},
				['index.ts'],
			);
		});

		test('should match include ending in .json with resolveJsonModule', async () => {
			await assertTscJsonMatches(
				{
					compilerOptions: {
						resolveJsonModule: true,
					},
					include: ['index.ts', 'data/*.json'],
				},
				['index.ts', 'data/a.json', 'data/b.json'],
			);
		});

		test('should match include ending in .json with implied resolveJsonModule', async () => {
			await assertTscJsonMatches(
				{
					compilerOptions: {
						module: 'preserve',
					},
					include: ['index.ts', 'other.json'],
				},
				['index.ts', 'other.json'],
			);
		});

		test('generic include should not match .json', async () => {
			await assertTscJsonMatches(
				{
					compilerOptions: {
						resolveJsonModule: true,
					},
					include: ['**/*'],
				},
				['index.ts'],
			);
		});

		test('exclude takes precedence over .json include', async () => {
			await assertTscJsonMatches(
				{
					compilerOptions: {
						resolveJsonModule: true,
					},
					include: ['**/*.ts', 'data/*.json'],
					exclude: ['data/b.json'],
				},
				['index.ts', 'data/a.json'],
			);
		});

		test('matches .json if explicitly in "files"', async () => {
			await assertTscJsonMatches(
				{
					files: ['other.json'],
				},
				['other.json'],
			);
		});
	});

	describe('extends', ({ test }) => {
		test('must be resolved', async () => {
			expect(
				() => createFilesMatcher({
					config: {
						// @ts-expect-error extends must be pre-resolved
						extends: '../tsconfig.json',
					},
					path: '',
				}),
			).toThrow('tsconfig#extends must be resolved. Use getTsconfig or parseTsconfig to resolve it.');
		});

		test('should match', async () => {
			await using fixture = await createFixture({
				'tsconfig.json': createTsconfigJson({
					compilerOptions: {
						allowJs: true,
					},
				}),
				'a.js': '',
				project: {
					'tsconfig.json': createTsconfigJson({
						extends: '../tsconfig.json',
					}),
					'b.js': '',
				},
			});

			const tsconfigPath = fixture.getPath('project/tsconfig.json');

			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles).toStrictEqual([
				slash(fixture.getPath('project/b.js')),
			]);

			const tsconfig = parseTsconfig(tsconfigPath);

			assertFilesMatch(
				createFilesMatcher({
					config: tsconfig,
					path: tsconfigPath,
				}),
				tsFiles,
			);
		});
	});

	describe('${configDir}', ({ test }) => {
		test('matches files when include uses ${configDir}', async () => {
			await using fixture = await createFixture({
				'tsconfig.base.json': createTsconfigJson({
					include: ['${configDir}/src'],
				}),
				project: {
					'tsconfig.json': createTsconfigJson({
						extends: '../tsconfig.base.json',
					}),
					'src/index.ts': '',
				},
			});

			const tsconfigPath = fixture.getPath('project/tsconfig.json');
			const tsFiles = getTscMatchingFiles(tsconfigPath);
			expect(tsFiles.length).toBe(1);

			const config = parseTsconfig(tsconfigPath);
			const matches = createFilesMatcher({
				config,
				path: tsconfigPath,
			});

			assertFilesMatch(matches, tsFiles);
		});
	});

	// https://github.com/privatenumber/get-tsconfig/issues/133
	describe('UNC paths', ({ test }) => {
		const uncProjectPath = '//server/share/project';
		const uncTsconfigPath = `${uncProjectPath}/tsconfig.json`;

		test('default include', () => {
			const tsconfig: TsConfigJsonResolved = {};
			const matches = createFilesMatcher({
				config: tsconfig,
				path: uncTsconfigPath,
			});

			expect(matches(`${uncProjectPath}/index.ts`)).toBe(tsconfig);
			expect(matches('//server/other-share/project/index.ts')).toBe(undefined);
		});

		test('relative include', () => {
			const tsconfig: TsConfigJsonResolved = {
				include: ['src'],
			};
			const matches = createFilesMatcher({
				config: tsconfig,
				path: uncTsconfigPath,
			});

			expect(matches(`${uncProjectPath}/src/index.ts`)).toBe(tsconfig);
			expect(matches(`${uncProjectPath}/excluded/index.ts`)).toBe(undefined);
		});

		test('relative files', () => {
			const tsconfig: TsConfigJsonResolved = {
				files: ['src/index.ts'],
			};
			const matches = createFilesMatcher({
				config: tsconfig,
				path: uncTsconfigPath,
			});

			expect(matches(`${uncProjectPath}/src/index.ts`)).toBe(tsconfig);
			expect(matches(`${uncProjectPath}/src/excluded.ts`)).toBe(undefined);
		});

		if (isWindows) {
			test('matches tsc through a real UNC path', async () => {
				const tsconfig: TsConfigJsonResolved = {
					include: ['src'],
				};

				await using fixture = await createFixture({
					'tsconfig.json': createTsconfigJson(tsconfig),
					'src/index.ts': '',
					'excluded/index.ts': '',
				});

				// C:\path -> \\localhost\C$\path
				const tsconfigPath = fixture.getPath('tsconfig.json').replace(
					/^(\w):/,
					(_, driveLetter) => `\\\\localhost\\${driveLetter}$`,
				);

				const tsFiles = getTscMatchingFiles(tsconfigPath);
				expect(tsFiles.length).toBe(1);

				assertFilesMatch(
					createFilesMatcher({
						config: tsconfig,
						path: tsconfigPath,
					}),
					tsFiles,
				);
			});
		}
	});
});
