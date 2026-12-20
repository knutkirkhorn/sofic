import fs from 'node:fs/promises';
import path from 'node:path';
import {fileExists} from '../utility.js';
import {checkDockerfile} from './dockerfile.js';

export async function hasPackageJson(directoryPath: string): Promise<boolean> {
	return fileExists(path.join(directoryPath, 'package.json'));
}

interface PackageJson {
	devDependencies?: Record<string, string>;
	private?: boolean;
	scripts?: Record<string, string>;
}

export async function checkEslintConfig(
	directoryPath: string,
): Promise<string[]> {
	const packageJson: PackageJson = JSON.parse(
		await fs.readFile(path.join(directoryPath, 'package.json'), 'utf8'),
	);

	const dependencies = Object.keys(packageJson.devDependencies ?? {});
	if (!dependencies.includes('eslint')) {
		return ['package.json: missing `eslint` in `devDependencies`'];
	}

	const plugins = ['eslint-plugin-unicorn'];
	if (dependencies.includes('ava')) plugins.unshift('eslint-plugin-ava');
	return checkDevelopmentDependencies(packageJson, plugins);
}

export async function checkNpmPackage(
	directoryPath: string,
): Promise<string[]> {
	const packageJson: PackageJson = JSON.parse(
		await fs.readFile(path.join(directoryPath, 'package.json'), 'utf8'),
	);
	const isNotPrivate = packageJson.private !== true;

	if (!isNotPrivate) return [];

	const npmPackageErrors: string[] = [];

	const hasLockFile = await fileExists(
		path.join(directoryPath, 'package-lock.json'),
	);
	if (hasLockFile) {
		npmPackageErrors.push(
			'npm package: should not have a lockfile (`package-lock.json`)',
		);
	}

	const hasNpmrc = await fileExists(path.join(directoryPath, '.npmrc'));
	if (!hasNpmrc) {
		npmPackageErrors.push('npm package: should have a `.npmrc` file');
	}

	const isTypeScriptPackage =
		packageJson.devDependencies &&
		packageJson.devDependencies['typescript'] !== undefined;
	const hasIndexFile = await fileExists(path.join(directoryPath, 'index.js'));

	if (!isTypeScriptPackage && hasIndexFile) {
		const hasTypeDefinitions = await fileExists(
			path.join(directoryPath, 'index.d.ts'),
		);
		if (!hasTypeDefinitions) {
			npmPackageErrors.push(
				'npm package: should have type definitions (`index.d.ts`)',
			);
		}

		const hasTypeDefinitionTests = await fileExists(
			path.join(directoryPath, 'index.test-d.ts'),
		);
		if (!hasTypeDefinitionTests) {
			npmPackageErrors.push(
				'npm package: should have type definition tests (`index.test-d.ts`)',
			);
		}
	}

	return npmPackageErrors;
}

function checkDevelopmentDependencies(
	packageJson: PackageJson,
	dependencies: string[],
): string[] {
	if (packageJson.devDependencies === undefined) {
		return dependencies.map(
			dependency =>
				`package.json: missing \`${dependency}\` in \`devDependencies\``,
		);
	}

	const errors: string[] = [];

	for (const dependency of dependencies) {
		if (!Object.keys(packageJson.devDependencies).includes(dependency)) {
			errors.push(
				`package.json: missing \`${dependency}\` in \`devDependencies\``,
			);
		}
	}

	return errors;
}

export async function checkPrettierConfig(
	directoryPath: string,
): Promise<string[]> {
	const packageJson: PackageJson = JSON.parse(
		await fs.readFile(path.join(directoryPath, 'package.json'), 'utf8'),
	);

	if (/^bun\s+fmt(?:\s|$)/.test(packageJson.scripts?.['format:check'] ?? '')) {
		return checkDevelopmentDependencies(packageJson, [
			'eslint-config-prettier',
		]);
	}

	const hasInstalledTailwind = Object.keys(
		packageJson.devDependencies ?? {},
	).includes('tailwindcss');
	const developmentDependenciesToCheck = [
		'prettier',
		'eslint-config-prettier',
		'@ianvs/prettier-plugin-sort-imports',
	];
	if (hasInstalledTailwind) {
		developmentDependenciesToCheck.push('prettier-plugin-tailwindcss');
	}
	return checkDevelopmentDependencies(
		packageJson,
		developmentDependenciesToCheck,
	);
}

export async function checkJavascriptErrors(
	directoryPath: string,
): Promise<string[]> {
	const errors: string[] = [];

	const npmPackageErrors = await checkNpmPackage(directoryPath);
	errors.push(...npmPackageErrors);

	const eslintErrors = await checkEslintConfig(directoryPath);
	errors.push(...eslintErrors);

	const prettierErrors = await checkPrettierConfig(directoryPath);
	const dockerfileErrors = await checkDockerfile(directoryPath);
	errors.push(...prettierErrors, ...dockerfileErrors);

	return errors;
}
