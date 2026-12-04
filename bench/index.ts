import path from 'node:path';
import { pathToFileURL } from 'node:url';
// eslint-disable-next-line import-x/no-extraneous-dependencies -- dev-only file
import { bench, run, summary } from 'mitata';
import { createWorkloads, fixture, type Library } from './workloads.js';
import * as current from '#get-tsconfig';

// Other builds to compare with, such as another checkout's dist/index.mjs
const builds: [name: string, library: Library][] = [['current', current]];
for (const filePath of process.argv.slice(2)) {
	builds.push([filePath, await import(pathToFileURL(path.resolve(filePath)).href)]);
}

const workloads = builds.map(([name, library]) => [name, createWorkloads(library)] as const);

for (const workload of Object.keys(workloads[0][1])) {
	summary(() => {
		for (const [name, functions] of workloads) {
			bench(builds.length > 1 ? `${workload} (${name})` : workload, functions[workload]);
		}
	});
}

await run();
await fixture.rm();
