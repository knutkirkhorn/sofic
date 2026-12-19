import fs from 'node:fs/promises';
import path from 'node:path';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {addGithubActions} from '../commands/add/github-actions.js';
import {withMockedFilesystem} from './helpers.js';

const workflow = '.github/workflows/main.yml';

test('add github-actions creates a standalone Bun workflow', async () => {
	const cli = path.join(import.meta.dir, '..', 'dist', 'cli.js');
	await withMockedFilesystem(
		{
			'package.json': '{}',
			'node_modules/example/index.test.ts': '',
		},
		async () => {
			await execa('node', [cli, 'add', 'github-actions']);
			const content = await fs.readFile(workflow, 'utf8');
			expect(content).toContain('oven-sh/setup-bun@v2');
			expect(content).toContain('bun ci');
			expect(content).toContain('bun fmt --check');
			expect(content).not.toMatch(/lint$|bun check|typegen|bun test/m);
		},
	);
});

test('generates route types before checking Next.js projects and discovers tests', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				dependencies: {next: 'latest'},
				scripts: {lint: 'eslint .'},
			}),
			'tsconfig.json': '{}',
			'src/example.spec.tsx': '',
		},
		async () => {
			await addGithubActions();
			const content = await fs.readFile(workflow, 'utf8');
			expect(content.match(/- run: .+/g)).toEqual([
				'- run: bun ci',
				'- run: bun run lint',
				'- run: bunx next typegen',
				'- run: bun check',
				'- run: bun fmt --check',
				'- run: bun test',
			]);
		},
	);
});

test('respects a test script and refuses to overwrite an existing workflow', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({scripts: {test: 'vitest'}}),
			'tsconfig.json': '{}',
		},
		async () => {
			await addGithubActions();
			const content = await fs.readFile(workflow, 'utf8');
			expect(content).toContain('bun run test');
			expect(content).not.toContain('typegen');
			await fs.writeFile(workflow, 'custom');
			await expect(addGithubActions()).rejects.toThrow('EEXIST');
			expect(await fs.readFile(workflow, 'utf8')).toBe('custom');
		},
	);
});
