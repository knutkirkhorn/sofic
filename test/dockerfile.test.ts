import fs from 'node:fs/promises';
import path from 'node:path';
import {expect, test} from 'bun:test';
import {execa} from 'execa';
import {checkDockerfile} from '../checkers/dockerfile.js';
import {addDockerfile} from '../commands/add/dockerfile.js';
import {withMockedFilesystem} from './helpers.js';

test('add dockerfile creates a standalone Alpine build and preserves existing files', async () => {
	const cli = path.join(import.meta.dir, '..', 'dist', 'cli.js');
	await withMockedFilesystem({}, async () => {
		await execa('node', [cli, 'add', 'dockerfile']);
		const content = await fs.readFile('Dockerfile', 'utf8');
		expect(content).toContain('bun compile "$ENTRYPOINT"');
		expect(content).toContain('FROM alpine:');
		expect(content).toContain('USER 1000:1000');
		expect(await fs.readFile('.dockerignore', 'utf8')).toContain(
			'node_modules',
		);
		await fs.writeFile('Dockerfile', 'custom');
		await expect(addDockerfile()).rejects.toMatchObject({code: 'EEXIST'});
		expect(await fs.readFile('Dockerfile', 'utf8')).toBe('custom');
	});
});

test('keeps an existing .dockerignore', async () => {
	await withMockedFilesystem({'.dockerignore': 'custom'}, async () => {
		await addDockerfile();
		expect(await fs.readFile('.dockerignore', 'utf8')).toBe('custom');
	});
});

test('checks official Node images in each stage against the LTS schedule', async () => {
	const Dockerfile = [
		'FROM --platform=$BUILDPLATFORM node:24.12.0-alpine AS build',
		'from docker.io/library/node:25 AS test',
		'FROM node:22-slim',
		'FROM node:krypton',
		'FROM node:lts-alpine',
		'FROM node:18',
		'FROM node',
		'FROM node:${VERSION}',
		'FROM example/node:25',
		'FROM alpine:3.24',
	].join('\n');
	await withMockedFilesystem({Dockerfile}, async () => {
		const errors = await checkDockerfile('.', new Date('2026-01-01'));
		expect(errors).toHaveLength(3);
		expect(errors[0]).toContain('node:25');
		expect(errors[1]).toContain('node:18');
		expect(errors[2]).toContain('`node`');
	});
});
