import {execa} from 'execa';

export async function initNextProject(): Promise<void> {
	await execa(
		'bunx',
		[
			'create-next-app@latest',
			'-e',
			'https://github.com/knutkirkhorn/next-template/tree/main',
		],
		{stdio: 'inherit'},
	);
}
