import { parse } from 'jsonc-parser';
import type { Cache } from '../types.js';
import { readFile } from './fs-cached.js';

export const readJsonc = (
	jsonPath: string,
	cache?: Cache,
) => {
	const text = readFile(cache, jsonPath, 'utf8') as string;
	try {
		// Much faster than the JSONC parser, and gives the same value for strict JSON
		return JSON.parse(text) as unknown;
	} catch {
		// Comments, trailing commas, or invalid JSON, which the JSONC parser recovers from
		return parse(text) as unknown;
	}
};
