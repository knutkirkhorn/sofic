import fs from 'node:fs/promises';
import path from 'node:path';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {checkPrettierConfig} from '../checkers/javascript.js';
import {
	addFormatCheckScript,
	applyPrettierConfig,
	defaultPrettierFileName,
	readImportsFromConfig,
} from '../commands/add/prettier.js';
import {withMockedFilesystem} from './helpers.js';

test('default Prettier configs use TypeScript when Node can load the ESM snippet', async () => {
	await withMockedFilesystem(
		{'package.json': '{"type":"module"}'},
		async () => {
			expect(await defaultPrettierFileName('npm', true)).toBe(
				'prettier.config.ts',
			);
			expect(await defaultPrettierFileName('npm', false)).toBe(
				'prettier.config.mjs',
			);
			await fs.writeFile('package.json', '{"type":"commonjs"}');
			expect(await defaultPrettierFileName('npm', true)).toBe(
				'prettier.config.mjs',
			);
			expect(await defaultPrettierFileName('bun', false)).toBe(
				'prettier.config.ts',
			);
		},
	);
});

test('Bun projects use the default TypeScript config without installing Prettier or plugins', async () => {
	const cli = path.join(import.meta.dir, '..', 'dist', 'cli.js');
	const devDependencies = {
		'eslint-config-prettier': '1.0.0',
		tailwindcss: '1.0.0',
	};
	await withMockedFilesystem(
		{
			'project/bun.lock': '',
			'project/package.json': JSON.stringify({devDependencies}),
		},
		async () => {
			const home = process.cwd();
			await execa('node', [cli, 'add', 'prettier', '-d'], {
				cwd: 'project',
				env: {HOME: home, USERPROFILE: home},
			});

			const packageJson = JSON.parse(
				await fs.readFile('project/package.json', 'utf8'),
			);
			expect(packageJson.devDependencies).toEqual(devDependencies);
			expect(packageJson.scripts['format:check']).toBe('bun fmt --check');
			expect(await fs.readdir('project')).not.toContain('prettier.config.mjs');
			const config = await fs.readFile('project/prettier.config.ts', 'utf8');
			expect(config).toContain('@ianvs/prettier-plugin-sort-imports');
			expect(config).not.toContain('import("prettier")');
			expect(await checkPrettierConfig('project')).toEqual([]);
			await execa('bun', ['run', 'format:check'], {cwd: 'project'});
		},
	);
});

test('Bun keeps the selected custom config filename and existing format check', async () => {
	const scripts = {'format:check': 'my-formatter --check'};
	const config = 'export default {singleQuote: true};\n';
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({scripts}),
			'custom/prettier.config.mjs': config,
		},
		async () => {
			await applyPrettierConfig(
				{
					configFilePath: 'custom/prettier.config.mjs',
					configFileName: 'prettier.config.mjs',
				},
				'bun',
			);
			expect(await fs.readFile('prettier.config.mjs', 'utf8')).toBe(config);
			expect(await fs.readFile('package.json', 'utf8')).toBe(
				JSON.stringify({scripts}),
			);
		},
	);
});

test('has dependencies', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				devDependencies: {
					prettier: '1.0.0',
					'eslint-config-prettier': '1.0.0',
					'@ianvs/prettier-plugin-sort-imports': '1.0.0',
				},
			}),
		},
		async () => {
			const prettierConfigErrors = await checkPrettierConfig('.');
			expect(prettierConfigErrors).toEqual([]);
		},
	);
});

test('missing dev dependencies', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				devDependencies: {},
			}),
		},
		async () => {
			const prettierConfigErrors = await checkPrettierConfig('.');
			const expectedResult = [
				'package.json: missing `prettier` in `devDependencies`',
				'package.json: missing `eslint-config-prettier` in `devDependencies`',
				'package.json: missing `@ianvs/prettier-plugin-sort-imports` in `devDependencies`',
			];
			expect(prettierConfigErrors).toEqual(expectedResult);
		},
	);
});

test('missing tailwindcss', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				devDependencies: {
					prettier: '1.0.0',
					'eslint-config-prettier': '1.0.0',
					'@ianvs/prettier-plugin-sort-imports': '1.0.0',
					tailwindcss: '1.0.0',
				},
			}),
		},
		async () => {
			const prettierConfigErrors = await checkPrettierConfig('.');
			const expectedResult = [
				'package.json: missing `prettier-plugin-tailwindcss` in `devDependencies`',
			];
			expect(prettierConfigErrors).toEqual(expectedResult);
		},
	);
});

test('has all prettier and tailwind dependencies', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				devDependencies: {
					prettier: '1.0.0',
					'eslint-config-prettier': '1.0.0',
					'@ianvs/prettier-plugin-sort-imports': '1.0.0',
					'prettier-plugin-tailwindcss': '1.0.0',
					tailwindcss: '1.0.0',
				},
			}),
		},
		async () => {
			const prettierConfigErrors = await checkPrettierConfig('.');
			expect(prettierConfigErrors).toEqual([]);
		},
	);
});

test('parse plugins imports from config file', async () => {
	await withMockedFilesystem(
		{
			'prettier.config.js': `
			export default {
				plugins: [
					'prettier-plugin-tailwindcss',
					'@ianvs/prettier-plugin-sort-imports',
					'some/other-plugin',
					'some/another-plugin',
				]
			}
		`,
		},
		async () => {
			const result = await readImportsFromConfig(
				path.resolve('./prettier.config.js'),
			);

			expect(result).toEqual([
				'prettier-plugin-tailwindcss',
				'@ianvs/prettier-plugin-sort-imports',
				'some',
			]);
		},
	);
});

test('adds format:check script when no format:check script exists', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				name: 'test-project',
				scripts: {
					build: 'tsc',
				},
			}),
		},
		async () => {
			const result = await addFormatCheckScript();
			expect(result).toBe(true);

			const packageJson = JSON.parse(
				await fs.readFile('package.json', 'utf8'),
			) as {scripts: Record<string, string>};
			expect(packageJson.scripts['format:check']).toBe('prettier . --check');
			// Ensure existing scripts are preserved
			expect(packageJson.scripts.build).toBe('tsc');
		},
	);
});

test('does not add format:check script when one already exists', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				name: 'test-project',
				scripts: {
					'format:check': 'custom-formatter --check',
				},
			}),
		},
		async () => {
			const result = await addFormatCheckScript();
			expect(result).toBe(false);

			const packageJson = JSON.parse(
				await fs.readFile('package.json', 'utf8'),
			) as {scripts: Record<string, string>};
			// Ensure the existing format:check script is not overwritten
			expect(packageJson.scripts['format:check']).toBe(
				'custom-formatter --check',
			);
		},
	);
});

test('returns false for format:check when no package.json exists', async () => {
	await withMockedFilesystem({}, async () => {
		const result = await addFormatCheckScript();
		expect(result).toBe(false);
	});
});

test('adds format:check script when scripts object does not exist', async () => {
	await withMockedFilesystem(
		{
			'package.json': JSON.stringify({
				name: 'test-project',
			}),
		},
		async () => {
			const result = await addFormatCheckScript();
			expect(result).toBe(true);

			const packageJson = JSON.parse(
				await fs.readFile('package.json', 'utf8'),
			) as {scripts: Record<string, string>};
			expect(packageJson.scripts['format:check']).toBe('prettier . --check');
		},
	);
});
