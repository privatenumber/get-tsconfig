import path from 'node:path';
import { promises as fs } from 'node:fs';
import spawn, { type SubprocessError } from 'nano-spawn';
import type { TsconfigJson } from '#get-tsconfig';

const randomId = () => Math.random().toString(36).slice(2);

const tscPath = path.resolve('node_modules/.bin/tsc');

export const getTscTsconfig = async (
	cwd: string,
	tsconfigPath?: string,
): Promise<TsconfigJson> => {
	const tscArgs = ['--showConfig'];

	if (tsconfigPath) {
		tscArgs.push('--project', tsconfigPath);
	}

	const tscProcess = await spawn(
		tscPath,
		tscArgs,
		{ cwd },
	).catch((error: SubprocessError) => {
		// Re-throw with stdout/stderr so tests can match on tsc output
		throw new Error(error.stderr || error.stdout || error.message);
	});

	return JSON.parse(tscProcess.stdout);
};

const resolveAttemptPattern = /^(File|Directory) '(.+)'/gm;

const divider = '='.repeat(8);

const parseTscResolve = async (
	stdout: string,
	request: string,
) => {
	const resolveLog = stdout.slice(
		stdout.indexOf(`${divider} Resolving module '${request}'`),
		stdout.indexOf(`${divider} Module name '${request}'`),
	);
	const resolveAttempts = resolveLog.matchAll(resolveAttemptPattern);

	return Array.from(resolveAttempts).map((
		[, type, filePath],
	) => ({
		type,
		filePath,
	}));
};

export const getTscResolution = async (
	request: string,
	fixturePath: string,
) => {
	const filePath = path.join(fixturePath, `${randomId()}.ts`);

	await fs.writeFile(filePath, `import '${request}'`);

	const { stdout } = await spawn(
		tscPath,
		[
			'--traceResolution',
			'--noEmit',
		],
		{ cwd: fixturePath },
	);

	const parsed = await parseTscResolve(stdout, request);

	await fs.rm(filePath, {
		force: true,
	});

	return parsed;
};

/**
 * The candidates TypeScript tries from `paths` and `baseUrl` for each request, read from
 * `--traceResolution`. A `paths` candidate is the first location after each "Trying substitution"
 * line: a file probe for a target with an extension, otherwise the loader location. A `baseUrl`
 * candidate is on its "relative to base url" line. Locations from ordinary resolution afterwards
 * are excluded. TypeScript stops at the first candidate that resolves.
 */
export const getTscPathsCandidates = async (
	requests: string[],
	fixturePath: string,
) => {
	const filePath = path.join(fixturePath, `${randomId()}.ts`);
	await fs.writeFile(
		filePath,
		requests.map(request => `import ${JSON.stringify(request)};`).join('\n'),
	);

	// Fixtures may produce diagnostics, such as missing lib files under `noLib`. The trace is
	// still complete, and a missing trace section throws below
	const { stdout } = await spawn(
		tscPath,
		[
			'--traceResolution',
			'--noEmit',
		],
		{ cwd: fixturePath },
	).catch((error: SubprocessError) => error);

	await fs.rm(filePath, { force: true });

	return requests.map((request) => {
		const start = stdout.indexOf(`${divider} Resolving module '${request}' from`);
		const end = stdout.indexOf(`${divider} Module name '${request}'`, start);
		if (start === -1 || end === -1) {
			throw new Error(`No resolution trace for '${request}':\n${stdout}`);
		}
		const lines = stdout.slice(start, end).split('\n');

		const baseUrlCandidate = lines
			.map(line => line.match(/relative to base url '.*' - '(.*)'\.$/)?.[1])
			.find(Boolean);
		if (baseUrlCandidate) {
			return [baseUrlCandidate];
		}

		// Each extension pass starts with a "matched pattern" line. Keep only the first pass
		const passStarts = lines.flatMap((line, index) => (line.includes('matched pattern') ? [index] : []));
		return lines
			.slice(0, passStarts[1])
			.flatMap((line, index, passLines) => {
				if (!line.startsWith('Trying substitution')) {
					return [];
				}
				const location = passLines.slice(index + 1)
					.map(next => (
						next.match(/candidate module location '(.*)', target/)
						?? next.match(/^File '(.*)' (?:exists|does not exist)/)
					)?.[1])
					.find(Boolean);
				if (!location) {
					throw new Error(`No candidate after: ${line}`);
				}
				return [location];
			});
	});
};
