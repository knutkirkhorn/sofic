import fs from 'node:fs/promises';
import path from 'node:path';
import {fileExists, getPackageRoot} from '../../utility.js';

export async function addDockerfile(): Promise<void> {
	const directory = path.join(
		await getPackageRoot(),
		'commands/add/snippets/dockerfile',
	);
	await fs.copyFile(
		path.join(directory, 'Dockerfile'),
		'Dockerfile',
		fs.constants.COPYFILE_EXCL,
	);
	if (!(await fileExists('.dockerignore'))) {
		await fs.copyFile(
			path.join(directory, 'dockerignore'),
			'.dockerignore',
			fs.constants.COPYFILE_EXCL,
		);
	}
	console.log('Added Dockerfile');
}
