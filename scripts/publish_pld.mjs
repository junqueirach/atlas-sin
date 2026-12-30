// For the owner of a published site: fetches the spot price and sends it to GitHub, which then publishes it.
// Sends nothing but public/data/pld.json, and stops rather than take other work along.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const FILE = 'public/data/pld.json';
const stop = text => { console.error(`\n${text}`); process.exit(1); };
const git = (...args) => { const r = spawnSync('git', args, { encoding: 'utf8' }); return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? r.error?.message ?? '').trim() }; };

if (!git('rev-parse', '--git-dir').ok) stop('This folder is not a Git repository, or Git is not installed.');
if (git('branch', '--show-current').out !== 'main') stop('The current branch is not main. Nothing was done.');
if (!git('rev-parse', '--abbrev-ref', '@{u}').ok) stop('This project is not on GitHub yet, so there is nowhere to send the price.');
const pull = git('pull', '--ff-only', '--quiet');
if (!pull.ok) stop(`Could not bring in the changes from GitHub. Nothing was sent.\n${pull.err}`);
const waiting = () => git('diff', '--name-only', '@{u}..HEAD').out.split('\n').filter(f => f && f !== FILE);
if (waiting().length) stop(`Other changes are committed here and not on GitHub yet: ${waiting().join(', ')}.\nSend them yourself first. Nothing was sent.`);

if (spawnSync(process.execPath, ['scripts/fetch_pld.ts'], { stdio: 'inherit' }).status !== 0) stop('The price could not be fetched. Nothing was sent.');
if (!git('diff', '--quiet', 'HEAD', '--', FILE).ok) {
  const commit = git('commit', '--quiet', '-m', 'Update the spot price (PLD)', '--', FILE);
  if (!commit.ok) stop(`Could not save the price.\n${commit.err}`);
}
if (git('rev-list', '--count', '@{u}..HEAD').out === '0') { console.log('The price on GitHub is already the latest.'); process.exit(0); }
const push = git('push', '--quiet');
if (!push.ok) stop(`Could not send the price to GitHub. It goes with the next run.\n${push.err}`);
console.log('Sent. The site shows it a few minutes from now.');
