// Writes the current planner data (JSON) to stdout for backups.
// Uses the private GitHub data repo when GITHUB_DATA_REPO + GITHUB_TOKEN are set
// (that's where phones sync), otherwise this server's own data/state.json.
import fs from 'node:fs';
import path from 'node:path';

const repo = process.env.GITHUB_DATA_REPO, token = process.env.GITHUB_TOKEN;
if (repo && token) {
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/state.json`, {
    headers: { Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!r.ok) { console.error(`GitHub said ${r.status} for ${repo}/state.json`); process.exit(1); }
  process.stdout.write(Buffer.from(await r.arrayBuffer()));
} else {
  const f = path.join(process.env.DATA_DIR || 'data', 'state.json');
  if (!fs.existsSync(f)) { console.error(`No ${f} yet (no device has synced to this server)`); process.exit(1); }
  process.stdout.write(fs.readFileSync(f));
}
