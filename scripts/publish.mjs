// Puts the website demo online: npm run publish:pages
// Builds it, then replaces the gh-pages branch, which holds nothing but the built site.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const remote = git('remote', 'get-url', 'origin');
const name = git('config', 'user.name'), email = git('config', 'user.email');
const from = git('rev-parse', '--short', 'HEAD');
process.env.DEARDAY_SITE = remote.split('/').pop().replace(/\.git$/, '');

execFileSync('npm', ['run', 'build:pages'], { stdio: 'inherit', shell: true });
writeFileSync('dist-pages/.nojekyll', '');
rmSync('dist-pages/.git', { recursive: true, force: true });
const site = (...args) => execFileSync('git', ['-C', 'dist-pages', '-c', `user.name=${name}`, '-c', `user.email=${email}`, '-c', 'core.autocrlf=false', '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', ...args], { stdio: 'inherit' });
site('init', '-q', '-b', 'gh-pages');
site('add', '-A');
site('commit', '-q', '-m', `Website built from ${from}`);
site('push', '--force', remote, 'gh-pages');
rmSync('dist-pages', { recursive: true, force: true });
console.log('\nPublished. GitHub usually shows it within a few minutes.');
