'use strict';
// Builds the Windows installer and publishes it as a GitHub Release.
// Installed copies of the app pick the new release up automatically.
//
// Usage:   npm version patch     (bumps 1.0.0 -> 1.0.1, commits, tags)
//          npm run release
const { execSync } = require('child_process');
const { version } = require('../package.json');

const run = (cmd, env) => execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } });

const token = process.env.GH_TOKEN || execSync('gh auth token').toString().trim();
if (!token) throw new Error('No GitHub token: run `gh auth login` or set GH_TOKEN');

run('git push --follow-tags');
// Large uploads occasionally drop; electron-builder overwrites partial assets, so retry once.
try {
  run('npx electron-builder --win --x64 --publish always', { GH_TOKEN: token });
} catch {
  console.warn('\nPublish failed, retrying once…\n');
  run('npx electron-builder --win --x64 --publish always', { GH_TOKEN: token });
}
console.log(`\nReleased v${version}: https://github.com/keceumut/pet-overlay/releases/tag/v${version}`);
