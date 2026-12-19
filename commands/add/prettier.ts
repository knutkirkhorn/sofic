import fs from 'node:fs/promises';
import {execa} from 'execa';
import {detect, resolveCommand, type Agent} from 'package-manager-detector';
import task from 'tasuku';
import {fileExists} from '../../utility.js';
import {
	askForConfigOption,
	type ConfigOption,
	type ConfigOptionOptions,
} from './common.js';
import defaultConfig from './snippets/prettier.config.js';

async function installPrettierPackages(
	agent: Agent,
	packages: string[],
): Promise<void> {
	const resolvedCommand = resolveCommand(agent, 'add', ['-D', ...packages]);

	if (!resolvedCommand) {
		throw new Error('Failed to resolve command to install Prettier packages');
	}

	const {command, args} = resolvedCommand;

	// Run the install packages command
	await execa(command, args);
}

interface PrettierConfig {
	default: {
		plugins: string[];
	};
}

export async function readImportsFromConfig(
	configFilePath: string,
): Promise<string[]> {
	const parsedPrettierConfig = (await import(
		`file://${configFilePath}`
	)) as PrettierConfig;
	const packageImports = parsedPrettierConfig.default.plugins
		.map(plugin => {
			// some/thing -> some
			// @ianvs/prettier-plugin-sort-imports -> @ianvs/prettier-plugin-sort-imports
			return !plugin.startsWith('@') && plugin.includes('/')
				? plugin.split('/', 1)[0]
				: plugin;
		})
		// Filter out any undefined values that may exist
		.filter(
			(packageImport): packageImport is string =>
				typeof packageImport === 'string',
		);

	// Convert to Set and back to array to remove duplicates
	return [...new Set(packageImports)];
}

export async function addFormatCheckScript(
	agent: Agent = 'npm',
): Promise<boolean> {
	const packageJsonPath = 'package.json';

	let packageJson: {scripts?: Record<string, string>; [key: string]: unknown};
	try {
		const content = await fs.readFile(packageJsonPath, 'utf8');
		packageJson = JSON.parse(content) as typeof packageJson;
	} catch {
		// No package.json found, skip adding format:check script
		return false;
	}

	// Check if a format:check script already exists
	if (packageJson.scripts?.['format:check']) {
		return false;
	}

	// Add the format:check script
	packageJson.scripts = {
		...packageJson.scripts,
		'format:check': agent === 'bun' ? 'bun fmt --check' : 'prettier . --check',
	};

	await fs.writeFile(
		packageJsonPath,
		JSON.stringify(packageJson, undefined, '\t') + '\n',
	);
	return true;
}

export async function addPrettier(
	options: ConfigOptionOptions = {},
): Promise<void> {
	const config = await askForConfigOption('prettier', options);
	const packageManager = await detect({cwd: process.cwd()});
	await applyPrettierConfig(config, packageManager?.agent ?? 'npm');
}

export async function defaultPrettierFileName(
	agent: Agent,
	hasTypeScriptSupport = Boolean(process.features.typescript),
): Promise<string> {
	if (agent === 'bun') return 'prettier.config.ts';
	if (!hasTypeScriptSupport) return 'prettier.config.mjs';

	// Node treats .ts as CommonJS in explicit CommonJS packages
	if (await fileExists('package.json')) {
		const {type} = JSON.parse(await fs.readFile('package.json', 'utf8'));
		if (type === 'commonjs') return 'prettier.config.mjs';
	}
	return 'prettier.config.ts';
}

export async function applyPrettierConfig(
	{configFilePath, configFileName, isDefault, preset}: ConfigOption,
	agent: Agent,
): Promise<void> {
	if (!configFilePath || !configFileName) return;

	const outputName = isDefault
		? await defaultPrettierFileName(agent)
		: configFileName;

	if (agent !== 'bun') {
		await task('Installing Prettier packages', async ({setTitle}) => {
			const packagesToInstall =
				isDefault && !preset
					? defaultConfig.plugins
					: await readImportsFromConfig(configFilePath);
			await installPrettierPackages(agent, ['prettier', ...packagesToInstall]);
			setTitle('Installed Prettier packages');
		});
	}

	await task('Adding Prettier config', async ({setTitle, setOutput}) => {
		await fs.copyFile(configFilePath, outputName);
		setTitle('Added Prettier config');
		setOutput(outputName);
	});
	await task('Adding format:check to scripts', async ({setTitle}) => {
		const added = await addFormatCheckScript(agent);
		setTitle(
			added
				? 'Added format:check to scripts'
				: '`format:check` already exists in `scripts` or no package.json was found',
		);
	});
}
