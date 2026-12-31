import fs from 'node:fs/promises';
import path from 'node:path';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {withMockedFilesystem} from './helpers.js';

const cli = path.join(import.meta.dir, '..', 'dist', 'cli.js');

test('init --list includes expo', async () => {
	const {stdout} = await execa('node', [cli, 'init', '--list']);
	expect(stdout).toContain('  - expo');
});

test('init expo only skips prompts when defaults are requested', async () => {
	const isWindows = process.platform === 'win32';
	const stub = isWindows ? 'bun.cmd' : 'bun';
	await withMockedFilesystem(
		{
			[stub]: isWindows ? '@echo %~1 %~2 %~3\r\n' : '#!/bin/sh\necho "$@"\n',
		},
		async () => {
			await fs.chmod(stub, 0o755);
			const options = {
				env: {PATH: [process.cwd(), process.env.PATH].join(path.delimiter)},
			};
			const arguments_ = [cli, 'init', 'expo'];
			const interactive = await execa('node', arguments_, options);
			expect(interactive.stdout.trim()).toBe('create expo');
			const defaults = await execa('node', [...arguments_, '-d'], options);
			expect(defaults.stdout).toBe('create expo --yes');
		},
	);
});
