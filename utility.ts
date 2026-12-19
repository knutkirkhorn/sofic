import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export async function getPackageRoot(): Promise<string> {
	// This module runs at the package root in source and under dist in builds
	const directory = path.dirname(fileURLToPath(import.meta.url));
	return (await fileExists(path.join(directory, 'package.json')))
		? directory
		: path.dirname(directory);
}

export async function fileExists(filePath: string): Promise<boolean> {
	try {
		const stats = await fs.stat(filePath);
		return stats.isFile();
	} catch {
		return false;
	}
}
