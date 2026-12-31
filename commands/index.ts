import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileExists, getPackageRoot} from '../utility.js';
import type {ConfigOptionOptions} from './add/common.js';
import {addEditorConfig} from './add/editorconfig.js';
import {addEslint} from './add/eslint.js';
import {addGitattributes} from './add/gitattributes.js';
import {addGithubActions} from './add/github-actions.js';
import {addPrettier} from './add/prettier.js';

export async function ensureUserConfigDirectoriesExists(): Promise<void> {
	const homeDirectory = os.homedir();
	const configDirectories = [
		'eslint',
		'prettier',
		'editorconfig',
		'gitattributes',
	];

	for (const directory of configDirectories) {
		const configDirectoryPath = path.join(
			homeDirectory,
			'.sofic',
			'configs',
			directory,
		);
		await fs.mkdir(configDirectoryPath, {recursive: true});
	}
}

export async function ensureUserConfigFileExists(): Promise<void> {
	const homeDirectory = os.homedir();
	const configFile = path.join(
		homeDirectory,
		'.sofic',
		'configs',
		'configs.json',
	);

	if (await fileExists(configFile)) {
		return;
	}

	// Use version from the current package.json
	// The version will be for future potential breaking changes
	const packageRoot = await getPackageRoot();
	const soficPackageJson = JSON.parse(
		await fs.readFile(path.join(packageRoot, 'package.json'), 'utf8'),
	) as {version: string};

	const config = {
		version: soficPackageJson.version,
		configs: {
			editorconfig: {},
			eslint: {},
			gitattributes: {},
			prettier: {},
		},
	};
	// Save the config
	await fs.writeFile(configFile, JSON.stringify(config, undefined, 2));
}

export async function add(
	tool: string | undefined,
	flags: {list?: boolean; default?: boolean; configName?: string},
): Promise<void> {
	if (!tool || flags.list) {
		console.log('Available tools:');
		console.log('  - eslint');
		console.log('  - prettier');
		console.log('  - editorconfig');
		console.log('  - gitattributes');
		console.log('  - github-actions');
		return;
	}

	if (tool === 'github-actions') {
		await addGithubActions();
		return;
	}

	// Ensure the user config are setup
	await ensureUserConfigDirectoriesExists();
	await ensureUserConfigFileExists();

	// Run the add command for the tool
	const options: ConfigOptionOptions = {
		useDefault: flags.default,
		configName: flags.configName,
	};
	switch (tool) {
		case 'eslint': {
			await addEslint(options);
			break;
		}
		case 'prettier': {
			await addPrettier(options);
			break;
		}
		case 'editorconfig': {
			await addEditorConfig(options);
			break;
		}
		case 'gitattributes': {
			await addGitattributes(options);
			break;
		}
		default: {
			throw new Error(`Tool ${tool} is not supported`);
		}
	}
}

export async function init(
	tool: string | undefined,
	flags: {list?: boolean; default?: boolean},
) {
	if (!tool || flags.list) {
		console.log('Available tools:');
		console.log('  - bun');
		console.log('  - expo');
		console.log('  - next');
		return;
	}

	switch (tool) {
		case 'next': {
			const {initNextProject} = await import('./init/next.js');
			await initNextProject();
			break;
		}
		case 'expo': {
			const {initExpoProject} = await import('./init/expo.js');
			await initExpoProject({useDefaults: flags.default});
			break;
		}
		case 'bun': {
			const {initBunProject} = await import('./init/bun.js');
			await initBunProject({useDefaults: flags.default});
			break;
		}
		default: {
			throw new Error(`Tool ${tool} is not supported`);
		}
	}
}
