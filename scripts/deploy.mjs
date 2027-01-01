// node scripts/deploy.mjs: puts dist/ on the server named by MOD_SITE_SSH (an ssh destination), with the key file
// MOD_SITE_KEY names when it is not one of ssh's own.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { MOD_SITE_SSH: to, MOD_SITE_KEY: key } = process.env, dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (!to) throw new Error('set MOD_SITE_SSH to the ssh destination of the server');
if (!existsSync(`${dist}index.html`)) throw new Error('dist/ is not built');

const site = '/srv/pqp/mod';
// The new folder is complete before it takes the name, and the one before it stays for going back.
const swap = [
  'set -eu',
  `sudo rm -rf ${site}.next`,
  `sudo mkdir ${site}.next`,
  `sudo tar -xf - -C ${site}.next --no-same-owner --no-same-permissions`,
  `sudo test -f ${site}.next/index.html`,
  `sudo chmod -R u=rwX,go=rX ${site}.next`,
  `if [ -d ${site} ]; then sudo rm -rf ${site}.previous; sudo mv ${site} ${site}.previous; fi`,
  `sudo mv ${site}.next ${site}`,
].join('; ');

const files = execFileSync('tar', ['-cf', '-', '-C', dist, '.'], { maxBuffer: 1 << 30 });
execFileSync('ssh', [...(key ? ['-i', key] : []), '-o', 'BatchMode=yes', to, swap], { input: files, stdio: ['pipe', 'inherit', 'inherit'] });
console.log(`${files.length} bytes are at ${site}`);
