import fs from 'node:fs/promises';
import path from 'node:path';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {withMockedFilesystem} from './helpers.js';

const cli = path.join(import.meta.dir, '..', 'dist', 'cli.js');

test('init next runs the template command in the current directory', async () => {
	const isWindows = process.platform === 'win32';
	const stub = isWindows ? 'bunx.cmd' : 'bunx';
	await withMockedFilesystem(
		{
			[stub]: isWindows
				? '@echo %~1 %~2 %~3 %~4 > args.txt\r\n'
				: '#!/bin/sh\necho "$@" > args.txt\n',
		},
		async () => {
			await fs.chmod(stub, 0o755);
			await execa('node', [cli, 'init', 'next'], {
				env: {PATH: [process.cwd(), process.env.PATH].join(path.delimiter)},
			});
			const command = await fs.readFile('args.txt', 'utf8');
			expect(command.trim()).toBe(
				'create-next-app@latest -e https://github.com/knutkirkhorn/next-template/tree/main',
			);
		},
	);
});

test('add prettier next uses the Next.js preset with Bun formatting', async () => {
	await withMockedFilesystem(
		{'bun.lock': '', 'package.json': '{}'},
		async () => {
			const home = process.cwd();
			await execa('node', [cli, 'add', 'prettier', 'next'], {
				env: {HOME: home, USERPROFILE: home},
			});
			const config = await fs.readFile('prettier.config.ts', 'utf8');
			expect(config).toContain('prettier-plugin-tailwindcss');
			expect(config).toContain('^@/components/ui/(.*)$');
			expect(await fs.readFile('package.json', 'utf8')).toContain(
				'bun fmt --check',
			);
		},
	);
});
