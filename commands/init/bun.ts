import fs from 'node:fs/promises';
import {execa} from 'execa';
import {detect, resolveCommand} from 'package-manager-detector';
import task from 'tasuku';
import {askForConfigOption} from '../add/common.js';
import {
	addLintScript,
	readImportsFromConfig as readEslintImports,
} from '../add/eslint.js';
import {applyPrettierConfig} from '../add/prettier.js';
import {
	ensureUserConfigDirectoriesExists,
	ensureUserConfigFileExists,
} from '../index.js';

async function installDevelopmentPackages(packages: string[]): Promise<void> {
	const packageManager = await detect({cwd: process.cwd()});
	const resolvedCommand = resolveCommand(
		packageManager?.agent || 'npm',
		'add',
		['-D', ...packages],
	);

	if (!resolvedCommand) {
		throw new Error('Failed to resolve command to install packages');
	}

	await execa(resolvedCommand.command, resolvedCommand.args);
}

export async function configureBunPackage(
	shouldSetTypescript: boolean,
): Promise<void> {
	const content = await fs.readFile('package.json', 'utf8');
	const packageJson = JSON.parse(content) as {
		packageManager?: string;
		peerDependencies?: Record<string, string>;
	};
	if (shouldSetTypescript && packageJson.peerDependencies?.typescript) {
		// Bun 1.5 generates a TypeScript 7 peer, which typescript-eslint cannot load.
		packageJson.peerDependencies.typescript = '^5.9.3';
	} else if (packageJson.packageManager) {
		return;
	}

	if (!packageJson.packageManager) {
		const {stdout: version} = await execa('bun', ['--version']);
		packageJson.packageManager = `bun@${version}`;
	}
	await fs.writeFile(
		'package.json',
		JSON.stringify(packageJson, undefined, '\t') + '\n',
	);
}

export async function initBunProject(options: {useDefaults?: boolean} = {}) {
	const existingFiles = new Set(await fs.readdir('.'));
	await execa('bun', ['init', '-y']);

	// Ensure the user config directories and file exist
	await ensureUserConfigDirectoriesExists();
	await ensureUserConfigFileExists();

	// Phase 1: Collect all user input upfront so prompts don't interleave with task output
	const configOptions = {useDefault: options.useDefaults};
	const eslintConfig = await askForConfigOption('eslint', configOptions);
	const prettierConfig = await askForConfigOption('prettier', configOptions);
	const editorConfigResult = await askForConfigOption(
		'editorconfig',
		configOptions,
	);
	const gitattributesConfig = await askForConfigOption(
		'gitattributes',
		configOptions,
	);

	await configureBunPackage(
		!existingFiles.has('package.json') && Boolean(eslintConfig.isDefault),
	);

	// Phase 2: Run all tasks (no more interactive prompts from here)
	if (eslintConfig.configFilePath && eslintConfig.configFileName) {
		const eslintConfigContent = await fs.readFile(
			eslintConfig.configFilePath,
			'utf8',
		);

		await Promise.all([
			task('Installing ESLint packages', async ({setTitle}) => {
				const packagesToInstall = await readEslintImports(eslintConfigContent);
				await installDevelopmentPackages(packagesToInstall);
				setTitle('Installed ESLint packages');
			}),
			task('Adding ESLint config', async ({setTitle, setOutput}) => {
				await fs.writeFile(eslintConfig.configFileName!, eslintConfigContent);
				setTitle('Added ESLint config');
				setOutput(eslintConfig.configFileName!);
			}),
		]);
		await task('Adding lint to scripts', async ({setTitle}) => {
			const added = await addLintScript();
			setTitle(
				added
					? 'Added lint to scripts'
					: '`lint` already exists in `scripts` or no package.json was found',
			);
		});
	}

	await applyPrettierConfig(prettierConfig, 'bun');

	if (editorConfigResult.configFilePath && editorConfigResult.configFileName) {
		await task('Adding EditorConfig', async ({setTitle, setOutput}) => {
			const content = await fs.readFile(
				editorConfigResult.configFilePath!,
				'utf8',
			);
			await fs.writeFile('.editorconfig', content);
			setTitle('Added EditorConfig');
			setOutput(editorConfigResult.configFileName!);
		});
	}

	if (
		gitattributesConfig.configFilePath &&
		gitattributesConfig.configFileName
	) {
		await task('Adding .gitattributes', async ({setTitle, setOutput}) => {
			const content = await fs.readFile(
				gitattributesConfig.configFilePath!,
				'utf8',
			);
			await fs.writeFile('.gitattributes', content);
			setTitle('Added .gitattributes');
			setOutput(gitattributesConfig.configFileName!);
		});
	}

	if (prettierConfig.isDefault) {
		// Only format starter files created by bun init, never existing user files
		const projectFiles = await fs.readdir('.');
		const starterFiles = ['index.ts', 'tsconfig.json'].filter(
			file => !existingFiles.has(file) && projectFiles.includes(file),
		);
		if (starterFiles.length > 0) {
			await execa('bun', ['fmt', '--no-script', ...starterFiles]);
		}
	}

	await createInitialCommit();
}

export async function createInitialCommit(): Promise<void> {
	const {failed, stdout: prefix} = await execa(
		'git',
		['rev-parse', '--show-prefix'],
		{
			reject: false,
		},
	);
	if (failed) {
		await execa('git', ['init']);
	} else if (prefix) {
		console.log(
			'Skipping initial commit because this directory is inside a parent Git repository.',
		);
		return;
	}

	await task('Staging files for initial git commit', async ({setTitle}) => {
		await execa('git', ['add', '.']);
		setTitle('Staged files for initial git commit');
	});

	// Inherit stdio so commit signing prompts (e.g. security key touch or PIN) are visible
	await execa('git', ['commit', '--quiet', '-m', 'Init with Sofic'], {
		stdio: 'inherit',
	});
	console.log('✔ Created initial git commit');
}
