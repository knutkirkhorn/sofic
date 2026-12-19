import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, expect, spyOn, test} from 'bun:test';
import {askForConfigOption} from '../commands/add/common.js';

const temporaryHomes: string[] = [];
const homedirSpies: Array<ReturnType<typeof spyOn>> = [];

afterEach(async () => {
	for (const spy of homedirSpies.splice(0)) {
		spy.mockRestore();
	}

	for (const temporaryHome of temporaryHomes.splice(0)) {
		await fs.rm(temporaryHome, {recursive: true, force: true});
	}
});

async function mockHomeDirectory(): Promise<string> {
	const homeDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'sofic-home-'));
	temporaryHomes.push(homeDirectory);
	homedirSpies.push(spyOn(os, 'homedir').mockReturnValue(homeDirectory));
	return homeDirectory;
}

test('askForConfigOption uses default when configName is default', async () => {
	const {configFilePath, configFileName} = await askForConfigOption(
		'editorconfig',
		{configName: 'default'},
	);

	expect(configFileName).toBe('.editorconfig');
	expect(configFilePath).toContain(path.join('snippets', '.editorconfig'));
});

test('a saved ESLint config named next takes precedence over the preset', async () => {
	const homeDirectory = await mockHomeDirectory();
	const configDirectory = path.join(
		homeDirectory,
		'.sofic',
		'configs',
		'eslint',
		'abc',
	);
	await fs.mkdir(configDirectory, {recursive: true});
	await fs.writeFile(
		path.join(configDirectory, 'eslint.config.mjs'),
		'export default [];\n',
	);
	await fs.mkdir(path.join(homeDirectory, '.sofic', 'configs'), {
		recursive: true,
	});
	await fs.writeFile(
		path.join(homeDirectory, '.sofic', 'configs', 'configs.json'),
		JSON.stringify({
			version: '4.2.1',
			configs: {
				eslint: {
					next: {relative_path: 'abc/eslint.config.mjs'},
				},
				gitattributes: {},
				prettier: {},
			},
		}),
	);

	const {configFilePath, configFileName} = await askForConfigOption('eslint', {
		configName: 'next',
	});

	expect(configFileName).toBe('eslint.config.mjs');
	expect(await fs.readFile(configFilePath!, 'utf8')).toBe(
		'export default [];\n',
	);
});

test('askForConfigOption uses built-in Next.js presets for ESLint and Prettier', async () => {
	const homeDirectory = await mockHomeDirectory();
	await fs.mkdir(path.join(homeDirectory, '.sofic', 'configs'), {
		recursive: true,
	});
	await fs.writeFile(
		path.join(homeDirectory, '.sofic', 'configs', 'configs.json'),
		JSON.stringify({
			version: '4.2.1',
			configs: {
				editorconfig: {},
				eslint: {},
				gitattributes: {},
				prettier: {},
			},
		}),
	);

	for (const tool of ['eslint', 'prettier']) {
		const config = await askForConfigOption(tool, {configName: 'next'});
		expect(config.preset).toBe('next');
		expect(config.configFileName).toBe(
			tool === 'eslint' ? 'eslint.config.mjs' : 'prettier.config.ts',
		);
		expect(config.configFilePath).toContain(path.join('snippets', 'next'));
		const content = await fs.readFile(config.configFilePath!, 'utf8');
		expect(content).toContain(
			tool === 'eslint'
				? 'eslint-config-next/core-web-vitals'
				: 'prettier-plugin-tailwindcss',
		);
	}

	await expect(
		askForConfigOption('editorconfig', {configName: 'next'}),
	).rejects.toThrow("Config 'next' not found for editorconfig");
});

test('askForConfigOption throws when both --default and config name are set', async () => {
	await expect(
		askForConfigOption('eslint', {useDefault: true, configName: 'next'}),
	).rejects.toThrow('Cannot use both --default and a config name');
});
