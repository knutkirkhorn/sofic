import fs from 'node:fs/promises';
import path from 'node:path';
import {checkbox} from '@inquirer/prompts';
import chalk from 'chalk';
import gitRemoteOriginUrl from 'git-remote-origin-url';
import logSymbols from 'log-symbols';
import {checkJavascriptErrors, hasPackageJson} from './checkers/javascript.js';
import {add} from './commands/index.js';
import {fileExists} from './utility.js';

type FixableTool = 'eslint' | 'prettier' | 'editorconfig' | 'gitattributes';

export interface CheckOptions {
	fix?: boolean;
	useDefault?: boolean;
}

const fixableFiles: Partial<Record<string, FixableTool>> = {
	'.editorconfig': 'editorconfig',
	'.gitattributes': 'gitattributes',
};

interface DirectoryInfo {
	isDirectory: boolean;
	directoryPath: string;
}

async function getDirectoryInfo(directoryPath: string): Promise<DirectoryInfo> {
	try {
		const stats = await fs.stat(directoryPath);
		return {
			isDirectory: stats.isDirectory(),
			directoryPath,
		};
	} catch {
		return {
			isDirectory: false,
			directoryPath,
		};
	}
}

async function getSubdirectories(directoryPath: string): Promise<string[]> {
	const subPaths = await fs.readdir(directoryPath);
	const subdirectories = await Promise.all(
		subPaths.map(subPath =>
			getDirectoryInfo(path.join(directoryPath, subPath)),
		),
	);
	return subdirectories
		.filter(subdirectory => subdirectory.isDirectory)
		.map(subdirectory => subdirectory.directoryPath);
}

const defaultFilesToCheck = ['.editorconfig'];

async function isGitRepository(directoryPath: string): Promise<boolean> {
	// eslint-disable-next-line unicorn/no-await-expression-member
	return (await getDirectoryInfo(path.join(directoryPath, '.git'))).isDirectory;
}

export function parseGitHostname(remoteUrl: string): string | undefined {
	if (URL.canParse(remoteUrl)) {
		const {hostname} = new URL(remoteUrl);
		if (hostname !== '') return hostname;
	}

	// SCP-like syntax used by SSH remotes, e.g. `git@github.com:user/repo.git`
	const scpLikeMatch = /^(?:[^@/]+@)?([^:/]+):/.exec(remoteUrl);
	return scpLikeMatch?.[1];
}

async function getGitHostname(
	directoryPath: string,
): Promise<string | undefined> {
	try {
		const gitRemote = await gitRemoteOriginUrl({cwd: directoryPath});
		return parseGitHostname(gitRemote);
	} catch {
		// The repo has no `origin` remote
		return undefined;
	}
}

async function checkGithubActions(directoryPath: string): Promise<string[]> {
	const githubActionsDirectory = path.join(
		directoryPath,
		'.github',
		'workflows',
	);

	const {isDirectory: githubActionsDirectoryExists} = await getDirectoryInfo(
		githubActionsDirectory,
	);
	if (!githubActionsDirectoryExists) {
		return ['GitHub Actions: missing workflow file in `.github/workflows`'];
	}

	const files = await fs.readdir(githubActionsDirectory);

	for (const file of files) {
		const filePath = path.join(githubActionsDirectory, file);
		const stats = await fs.stat(filePath);

		if (
			!stats.isDirectory() &&
			(file.endsWith('.yaml') || file.endsWith('.yml'))
		) {
			return [];
		}
	}

	return ['GitHub Actions: missing workflow file in `.github/workflows`'];
}

async function checkGitLabCi(directoryPath: string): Promise<string[]> {
	const files = await fs.readdir(directoryPath);

	// Check all the files in the directory and see if any ends with `.gitlab-ci.yml`
	for (const file of files) {
		const filePath = path.join(directoryPath, file);
		const stats = await fs.stat(filePath);

		if (!stats.isDirectory() && file.endsWith('.gitlab-ci.yml')) {
			return [];
		}
	}

	return ['GitLab CI: missing `.gitlab-ci.yml` file'];
}

async function fixDirectory(
	directoryPath: string,
	tools: FixableTool[],
	useDefault: boolean | undefined,
): Promise<number> {
	const toolsToAdd = useDefault
		? tools
		: await checkbox({
				message: 'Select what to add',
				choices: tools.map(tool => ({name: tool, value: tool, checked: true})),
			});

	if (toolsToAdd.length === 0) return 0;

	// The add commands write to and install packages in the current working directory
	const originalCwd = process.cwd();
	process.chdir(directoryPath);

	try {
		for (const tool of toolsToAdd) {
			await add(tool, {default: useDefault});
		}
	} finally {
		process.chdir(originalCwd);
	}

	return toolsToAdd.length;
}

async function checkDirectoryFiles(
	directoryPath: string,
	options: CheckOptions,
): Promise<number> {
	const filesToCheck = [...defaultFilesToCheck];
	const regexFilesToCheck: Array<{
		regex: RegExp;
		error: string;
		tool: FixableTool;
	}> = [];
	const isJavascriptDirectory = await hasPackageJson(directoryPath);
	if (isJavascriptDirectory) {
		regexFilesToCheck.push(
			{
				regex: /^eslint\.config\.(js|mjs|ts)$/,
				error:
					'ESLint: missing config (`eslint.config.js`, `eslint.config.mjs`, or `eslint.config.ts`)',
				tool: 'eslint',
			},
			{
				regex: /^prettier\.config\.(js|mjs|ts)$/,
				error:
					'Prettier: missing config (`prettier.config.js`, `prettier.config.mjs`, or `prettier.config.ts`)',
				tool: 'prettier',
			},
		);
	}

	const isDirectoryGitRepository = await isGitRepository(directoryPath);
	if (isDirectoryGitRepository)
		filesToCheck.push('.gitignore', '.gitattributes');

	const errors: string[] = [];
	const fixableTools: FixableTool[] = [];

	for (const fileToCheck of filesToCheck) {
		const filePath = path.join(directoryPath, fileToCheck);
		const currentFileExists = await fileExists(filePath);

		if (currentFileExists) continue;

		errors.push(fileToCheck);
		const tool = fixableFiles[fileToCheck];
		if (tool) fixableTools.push(tool);
	}

	for (const regexFileToCheck of regexFilesToCheck) {
		const files = await fs.readdir(directoryPath);
		if (files.some(file => regexFileToCheck.regex.test(file))) continue;

		errors.push(regexFileToCheck.error);
		fixableTools.push(regexFileToCheck.tool);
	}

	if (isJavascriptDirectory) {
		const javascriptErrors = await checkJavascriptErrors(directoryPath);
		errors.push(...javascriptErrors);
	}

	if (isDirectoryGitRepository) {
		const gitHostname = await getGitHostname(directoryPath);

		if (gitHostname === 'github.com') {
			const githubActionsErrors = await checkGithubActions(directoryPath);
			errors.push(...githubActionsErrors);
		} else if (gitHostname === 'gitlab.com') {
			const gitlabCiErrors = await checkGitLabCi(directoryPath);
			errors.push(...gitlabCiErrors);
		}
	}

	if (errors.length > 0) {
		console.log(`\n${chalk.underline(directoryPath)}`);
	}

	for (const error of errors) {
		console.log(`${logSymbols.error} ${error}`);
	}

	if (options.fix && fixableTools.length > 0) {
		const fixedCount = await fixDirectory(
			directoryPath,
			fixableTools,
			options.useDefault,
		);
		return errors.length - fixedCount;
	}

	return errors.length;
}

export async function readIgnoredDirectories(
	directoryPath: string,
): Promise<Set<string>> {
	const ignoreFilePath = path.join(directoryPath, '.soficignore');
	if (!(await fileExists(ignoreFilePath))) return new Set();

	const ignoreFile = await fs.readFile(ignoreFilePath, 'utf8');
	const ignoredDirectories = ignoreFile
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(line => line !== '' && !line.startsWith('#'))
		// Allow `dir`, `dir/`, `/dir` and `./dir` to all mean the same directory
		.map(line => line.replace(/^\.?[/\\]+/, '').replace(/[/\\]+$/, ''));

	return new Set(ignoredDirectories);
}

async function checkRepositoryFiles(
	directoryPath: string = process.cwd(),
	options?: CheckOptions,
): Promise<number> {
	const parsedDirectoryPath = path.resolve(directoryPath);
	const {isDirectory: isPathDirectory} =
		await getDirectoryInfo(parsedDirectoryPath);

	if (!isPathDirectory) throw new Error('Input path is not a directory');

	const isDirectoryGitRepository = await isGitRepository(directoryPath);
	const isJavascriptDirectory = await hasPackageJson(directoryPath);

	if (isDirectoryGitRepository || isJavascriptDirectory) {
		return checkDirectoryFiles(directoryPath, options ?? {});
	}

	const subdirectories = await getSubdirectories(parsedDirectoryPath);
	const ignoredDirectories = await readIgnoredDirectories(parsedDirectoryPath);
	let errorCount = 0;

	for (const subdirectory of subdirectories) {
		if (ignoredDirectories.has(path.basename(subdirectory))) continue;

		errorCount += await checkDirectoryFiles(subdirectory, options ?? {});
	}

	return errorCount;
}

export {checkRepositoryFiles as checkRepoFiles};
