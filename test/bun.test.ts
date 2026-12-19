import fs from 'node:fs/promises';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {
	configureBunPackage,
	createInitialCommit,
} from '../commands/init/bun.js';
import {withMockedFilesystem} from './helpers.js';

for (const directory of ['bin', 'project']) {
	test(`skips the initial commit in a parent repository's ${directory} directory`, async () => {
		await withMockedFilesystem(
			{
				'.gitignore': '/bin/\n',
				'unrelated.txt': 'staged',
				[`${directory}/index.ts`]: '',
			},
			async () => {
				await execa('git', ['init', '--quiet']);
				await execa('git', ['add', 'unrelated.txt']);
				process.chdir(directory);
				await createInitialCommit();
				expect(await fs.readdir('.')).toEqual(['index.ts']);
				const staged = await execa('git', ['diff', '--cached', '--name-only']);
				expect(staged.stdout).toBe('unrelated.txt');
			},
		);
	});
}

test('pins the installed Bun version and preserves other fields', async () => {
	await withMockedFilesystem(
		{
			'package.json':
				'{"name":"example","peerDependencies":{"typescript":"^7"}}',
		},
		async () => {
			await configureBunPackage(true);
			expect(JSON.parse(await fs.readFile('package.json', 'utf8'))).toEqual({
				name: 'example',
				peerDependencies: {typescript: '^5.9.3'},
				packageManager: `bun@${process.versions.bun}`,
			});
		},
	);
});

test('preserves an existing package manager pin', async () => {
	const content = '{"packageManager":"bun@1.4.4"}';
	await withMockedFilesystem({'package.json': content}, async () => {
		await configureBunPackage(false);
		expect(await fs.readFile('package.json', 'utf8')).toBe(content);
	});
});
