import fs from 'node:fs/promises';
import path from 'node:path';
import schedule from 'node-releases/data/release-schedule/release-schedule.json' with {type: 'json'};
import {fileExists} from '../utility.js';

function isLts(tag: string, today: string): boolean {
	const version = tag.split('-', 1)[0];
	if (version === 'lts') return true;
	return Object.entries(schedule).some(([key, release]) => {
		const isSupported =
			'lts' in release && release.lts <= today && today < release.end;
		return (
			isSupported &&
			(key === 'v' + version?.split('.', 1)[0] ||
				('codename' in release && release.codename.toLowerCase() === version))
		);
	});
}

export async function checkDockerfile(
	directoryPath: string,
	date = new Date(),
): Promise<string[]> {
	const file = path.join(directoryPath, 'Dockerfile');
	if (!(await fileExists(file))) return [];
	const content = await fs.readFile(file, 'utf8');
	const errors: string[] = [];
	const today = date.toISOString().slice(0, 10);
	for (const line of content.split('\n')) {
		const image = /^\s*FROM\s+(?:--platform=\S+\s+)?(\S+)/i.exec(line)?.[1];
		if (!image || image.includes('$')) continue;
		const match =
			/^(?:docker\.io\/)?(?:library\/)?node(?::([^@]+))?(?:@.+)?$/.exec(image);
		if (!match || (!match[1] && image.includes('@'))) continue;
		if (!isLts(match[1] ?? 'latest', today)) {
			errors.push(
				`Dockerfile: use a supported Node.js LTS image instead of \`${image}\``,
			);
		}
	}
	return errors;
}
