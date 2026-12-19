import fs from 'node:fs/promises';
import path from 'node:path';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {withMockedFilesystem} from './helpers.js';

test.if(process.env.SOFIC_TEST_AOT === '1')(
	'standalone CLI checks projects and writes embedded defaults outside the checkout',
	async () => {
		const root = path.resolve(import.meta.dir, '..');
		const executable = path.join(
			root,
			'bin',
			process.platform === 'win32' ? 'sofic.exe' : 'sofic',
		);
		const {version} = JSON.parse(
			await fs.readFile(path.join(root, 'package.json'), 'utf8'),
		);
		await withMockedFilesystem(
			{'project/package.json': '{}', 'project/bun.lock': ''},
			async () => {
				const home = process.cwd();
				const run = execa({
					cwd: 'project',
					env: {HOME: home, USERPROFILE: home},
					reject: false,
				});
				const info = await run(executable, ['--version']);
				expect(info.stdout).toBe(version);
				const result = await run(executable, ['check', '.']);
				expect(result.exitCode).toBe(1);
				expect(result.stdout).toContain('.editorconfig');
				for (const [tool, snippet, output] of [
					['editorconfig', '.editorconfig', '.editorconfig'],
					['gitattributes', '.gitattributes', '.gitattributes'],
					['prettier', 'prettier.config.mjs', 'prettier.config.ts'],
				] as const) {
					const added = await run(executable, ['add', tool, '--default']);
					expect(added.exitCode).toBe(0);
					expect(await fs.readFile(path.join('project', output), 'utf8')).toBe(
						await fs.readFile(
							path.join(root, 'commands/add/snippets', snippet),
							'utf8',
						),
					);
				}
			},
		);
	},
);
