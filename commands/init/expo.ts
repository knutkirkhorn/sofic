import {execa} from 'execa';

export async function initExpoProject(options: {useDefaults?: boolean} = {}) {
	const arguments_ = ['create', 'expo'];
	if (options.useDefaults) arguments_.push('--yes');
	await execa('bun', arguments_, {stdio: 'inherit'});
}
