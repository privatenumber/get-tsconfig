import { describe, test, expect } from 'manten';
import { createFixture } from 'fs-fixture';
import { readTsconfig } from '#get-tsconfig';
import { createTsconfigJson } from '../utils/fixture-helpers.ts';
import { getTscTsconfig } from '../utils/typescript-helpers.ts';

describe('parses tsconfig', () => {
	describe('errors', () => {
		test('non-existent path', async () => {
			expect(
				() => readTsconfig('non-existent-path'),
			).toThrow('Cannot resolve tsconfig at path: ');
		});

		test('empty file', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': '',
			});

			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});

		test('json invalid', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': 'asdf',
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config).toStrictEqual({
				compilerOptions: {},
			});
		});

		test('json non-object', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': '"asdf"',
			});

			expect(
				() => readTsconfig(fixture.getPath('tsconfig.json')),
			).toThrow('Failed to parse tsconfig at');
		});

		test('json empty', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': '{}',
			});

			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});
	});

	test('parses a path', async () => {
		await using fixture = await createFixture({
			'file.ts': '',
			'tsconfig.json': createTsconfigJson({
				compilerOptions: {
					moduleResolution: 'node10',
					isolatedModules: true,
					module: 'esnext',
					esModuleInterop: true,
					declaration: true,
					outDir: 'dist',
					declarationDir: 'dist-declaration',
					strict: true,
					target: 'esnext',
					rootDir: 'root-dir',
				},
			}),
		});

		const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
		const expectedTsconfig = await getTscTsconfig(fixture.path);
		delete expectedTsconfig.files;

		// TODO: TS 5.5 resolve excludes paths
		if (expectedTsconfig.exclude) {
			expectedTsconfig.exclude = expectedTsconfig.exclude.map(excludePath => excludePath.split('/').pop()!);
		}

		expect(expectedTsconfig).toStrictEqual(parsedTsconfig.config);
	});

	describe('baseUrl', () => {
		test('relative path', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': createTsconfigJson({
					compilerOptions: {
						baseUrl: '.',
					},
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));

			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});

		test('absolute path', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': createTsconfigJson({
					compilerOptions: {
						baseUrl: process.platform === 'win32' ? 'C:\\' : '/',
					},
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));

			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});
	});

	describe('exclude', () => {
		test('does not add outDir when exclude is explicit', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': createTsconfigJson({
					compilerOptions: {
						outDir: 'dist',
					},
					exclude: ['node_modules'],
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});

		test('does not add outDir when exclude is empty array', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': createTsconfigJson({
					compilerOptions: {
						outDir: 'dist',
					},
					exclude: [],
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});

		test('does not add outDir when exclude is inherited', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'base.json': createTsconfigJson({
					compilerOptions: {
						outDir: 'dist',
					},
					exclude: ['node_modules'],
				}),
				'tsconfig.json': createTsconfigJson({
					extends: './base.json',
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			const expectedTsconfig = await getTscTsconfig(fixture.path);
			delete expectedTsconfig.files;

			expect(parsedTsconfig.config).toStrictEqual(expectedTsconfig);
		});

		test('auto-adds outDir when exclude is not specified', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'tsconfig.json': createTsconfigJson({
					compilerOptions: {
						outDir: 'dist',
					},
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config.exclude).toStrictEqual(['dist']);
		});

		test('adds the overriding outDir, not the inherited one', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'base.json': createTsconfigJson({
					compilerOptions: {
						outDir: 'dist',
					},
				}),
				'tsconfig.json': createTsconfigJson({
					extends: './base.json',
					compilerOptions: {
						outDir: 'build',
					},
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config.exclude).toStrictEqual(['build']);
		});

		test('adds outDir and declarationDir across extends', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'base.json': createTsconfigJson({
					compilerOptions: {
						declaration: true,
						declarationDir: 'types',
					},
				}),
				'tsconfig.json': createTsconfigJson({
					extends: './base.json',
					compilerOptions: {
						outDir: 'build',
					},
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config.exclude).toStrictEqual(['build', 'types']);
		});

		test('adds output directories from nested configs relative to the root', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'base/tsconfig.json': createTsconfigJson({
					compilerOptions: {
						declarationDir: 'types',
						outDir: 'dist',
					},
				}),
				'intermediate/tsconfig.json': createTsconfigJson({
					extends: '../base/tsconfig.json',
					compilerOptions: {
						outDir: 'build',
					},
				}),
				'tsconfig.json': createTsconfigJson({
					extends: './intermediate/tsconfig.json',
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config.exclude).toStrictEqual(['intermediate/build', 'base/types']);
		});

		test('adds output directories from the last extended config', async () => {
			await using fixture = await createFixture({
				'file.ts': '',
				'first/tsconfig.json': createTsconfigJson({
					compilerOptions: {
						outDir: 'dist',
					},
				}),
				'second/tsconfig.json': createTsconfigJson({
					compilerOptions: {
						declarationDir: 'types',
						outDir: 'build',
					},
				}),
				'tsconfig.json': createTsconfigJson({
					extends: [
						'./first/tsconfig.json',
						'./second/tsconfig.json',
					],
				}),
			});

			const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'));
			expect(parsedTsconfig.config.exclude).toStrictEqual(['second/build', 'second/types']);
		});
	});

	test('cache', async () => {
		await using fixture = await createFixture({
			'file.ts': '',
			'tsconfig.json': createTsconfigJson({
				compilerOptions: {
					baseUrl: '.',
					moduleResolution: 'node10',
					isolatedModules: true,
					module: 'esnext',
					esModuleInterop: true,
					declaration: true,
					outDir: 'dist',
					strict: true,
					target: 'esnext',
				},
			}),
		});

		const cache = new Map();
		// Opt out of version-aware defaults so cache assertions only count
		// tsconfig parse cache entries, not the version-detection walk.
		const parsedTsconfig = readTsconfig(fixture.getPath('tsconfig.json'), {
			cache,
			typescriptVersion: false,
		});
		expect(cache.size).toBe(1);

		const expectedTsconfig = await getTscTsconfig(fixture.path);
		delete expectedTsconfig.files;

		// TODO: TS 5.5 resolve excludes paths
		if (expectedTsconfig.exclude) {
			expectedTsconfig.exclude = expectedTsconfig.exclude.map(excludePath => excludePath.split('/').pop()!);
		}

		expect(expectedTsconfig).toStrictEqual(parsedTsconfig.config);

		const parsedTsconfigCached = readTsconfig(fixture.getPath('tsconfig.json'), {
			cache,
			typescriptVersion: false,
		});
		expect(cache.size).toBe(1);

		expect(expectedTsconfig).toStrictEqual(parsedTsconfigCached.config);
	});

	test('compilerOptions override applies before implied options', async () => {
		await using fixture = await createFixture({
			'tsconfig.json': createTsconfigJson({
				compilerOptions: { strict: true },
			}),
		});

		const { config } = readTsconfig(fixture.getPath('tsconfig.json'), {
			compilerOptions: { strict: false },
			typescriptVersion: false,
		});
		expect(config.compilerOptions!.strict).toBe(false);
		expect(config.compilerOptions!.strictNullChecks).toBeUndefined();
	});
});
