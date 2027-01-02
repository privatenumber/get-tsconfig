/**
 * TypeScript 5.9.3's path handling (`normalizePath(combinePaths(base, path))`), for rooted paths
 * only. tests/specs/typescript-path.ts compares it with TypeScript at runtime
 */

/**
 * The root of a path, as in TypeScript's `getEncodedRootLength`: POSIX `/`, UNC `//server/`,
 * DOS `c:/`, or a URL (group 1) up to the first `/` after `://`. A local file URL's root also
 * includes its drive, such as `file:///c:/`. The scheme and `localhost` are case-sensitive
 */
const rootPattern = /^(?:\/\/[^/]*\/?|\\\\[^\\]*\\?|[/\\]|[a-zA-Z]:(?:[/\\]|$)|(file:\/\/(?:localhost)?\/[a-zA-Z](?::|%3[aA])(?:\/|$)|[\s\S]*?:\/\/[^/]*(?:\/|$)))/;

const getRootLength = (path: string) => rootPattern.exec(path)?.[0].length ?? 0;

/** A rooted disk path or a URL */
export const pathIsAbsolute = (path: string) => rootPattern.test(path);

/** A POSIX, UNC, or DOS root. URLs have a root but are not rooted disk paths */
export const isRootedDiskPath = (path: string) => {
	const root = rootPattern.exec(path);
	return root !== null && root[1] === undefined;
};

/** Starts with `.` or `..` as a path segment, with either separator */
export const pathIsRelative = (path: string) => /^\.\.?(?:$|[/\\])/.test(path);

/**
 * TypeScript's `normalizePath` for a rooted path: resolves `.` and `..`, which cannot go above the
 * root, and collapses repeated separators. It keeps TypeScript's quirks: a trailing `//` stays
 * when the path also needed other changes, and `http://host//.` loses the root's trailing `/`.
 * Returns the path itself when nothing changes
 */
const normalizeRootedPath = (path: string) => {
	// Most paths have no `//`, `.`, or `..`, and are already normalized
	if (!/\/\/|(?:^|\/)\.\.?(?:$|\/)/.test(path)) {
		return path;
	}

	const rootLength = getRootLength(path);
	const { length } = path;

	// Built only once a change is needed. Until then, the result is `path.slice(0, keptLength)`
	let normalized: string | undefined;
	let keptLength = rootLength;
	let index = rootLength;
	while (index < length) {
		const start = index;

		// Skip repeated separators, but not the last character
		while (path[index] === '/' && index + 1 < length) {
			index += 1;
		}
		if (index > start) {
			normalized ??= path.slice(0, start - 1);
		}

		let end = path.indexOf('/', index + 1);
		if (end === -1) {
			end = length;
		}

		const segmentLength = end - index;
		if (segmentLength === 1 && path[index] === '.') {
			normalized ??= path.slice(0, keptLength);
		} else if (segmentLength === 2 && path.startsWith('..', index)) {
			const parent = normalized ?? path.slice(0, keptLength);
			const lastSlash = parent.lastIndexOf('/');
			normalized = lastSlash === -1
				? path.slice(0, rootLength)
				: parent.slice(0, Math.max(rootLength, lastSlash));
		} else if (normalized === undefined) {
			keptLength = end;
		} else {
			normalized += `${normalized.length === rootLength ? '' : '/'}${path.slice(index, end)}`;
		}

		index = end + 1;
	}

	if (normalized === undefined) {
		return length > rootLength && path.endsWith('//') ? path.slice(0, -1) : path;
	}

	return path.endsWith('/') && !normalized.endsWith('/') ? `${normalized}/` : normalized;
};

/**
 * TypeScript's `normalizePath(combinePaths(base, path))` for an absolute `base`. A `path` with a
 * root, including a URL, replaces the base
 */
export const resolvePath = (base: string, path: string) => {
	const slashedPath = path.replaceAll('\\', '/');
	if (pathIsAbsolute(slashedPath)) {
		return normalizeRootedPath(slashedPath);
	}

	const slashedBase = base.replaceAll('\\', '/');
	if (!slashedPath) {
		return normalizeRootedPath(slashedBase);
	}

	// Drop a leading `./`, as in most `paths` substitutions, so the path can skip normalization.
	// Keep it where it changes the result: a `//` in the base can make it part of the root, `/`
	// or `.` after it changes the segments, and a trailing `//` stays only if other changes are made
	const relativePath = (
		slashedPath.startsWith('./')
		&& !slashedBase.includes('//')
		&& slashedPath.length > 2
		&& slashedPath[2] !== '/'
		&& slashedPath[2] !== '.'
		&& !slashedPath.endsWith('//')
	)
		? slashedPath.slice(2)
		: slashedPath;

	return normalizeRootedPath(
		`${slashedBase.endsWith('/') ? slashedBase : `${slashedBase}/`}${relativePath}`,
	);
};
