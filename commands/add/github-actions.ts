import fs from 'node:fs/promises';
import path from 'node:path';
import {fileExists} from '../../utility.js';

const ignoredDirectories = new Set([
	'.git',
	'.next',
	'node_modules',
	'dist',
	'build',
	'coverage',
	'out',
]);

async function hasTests(directory: string): Promise<boolean> {
	const entries = await fs.readdir(directory, {withFileTypes: true});
	for (const entry of entries) {
		if (entry.isFile() && /[._](test|spec)\.[cm]?[jt]sx?$/.test(entry.name))
			return true;
		if (
			entry.isDirectory() &&
			!ignoredDirectories.has(entry.name) &&
			(await hasTests(path.join(directory, entry.name)))
		)
			return true;
	}

	return false;
}

export async function addGithubActions(): Promise<void> {
	const packageJson = JSON.parse(await fs.readFile('package.json', 'utf8')) as {
		scripts?: Record<string, string>;
		dependencies?: Record<string, string>;
		devDependencies?: Record<string, string>;
	};
	const isNext =
		packageJson.dependencies?.next ?? packageJson.devDependencies?.next;
	const commands = ['bun ci'];
	if (packageJson.scripts?.lint) commands.push('bun run lint');
	if (await fileExists('tsconfig.json')) {
		if (isNext) commands.push('bunx next typegen');
		commands.push('bun check');
	}
	commands.push('bun fmt --check');
	if (packageJson.scripts?.test) {
		commands.push('bun run test');
	} else if (await hasTests('.')) {
		commands.push('bun test');
	}

	const workflow = `name: CI
on:
  - push
  - pull_request
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
${commands.map(command => `      - run: ${command}`).join('\n')}
`;
	const directory = '.github/workflows';
	await fs.mkdir(directory, {recursive: true});
	await fs.writeFile(path.join(directory, 'main.yml'), workflow, {flag: 'wx'});
	console.log('Added .github/workflows/main.yml');
}
