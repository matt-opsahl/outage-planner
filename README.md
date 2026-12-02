# Outage Planner

What to do when the power goes out, and how long the batteries will last.

- **Checklist:** separate lists for winter, spring, summer and fall; opens on the current season. Edit, reorder, print.
- **Loads:** tick what you'll run. Each device has an average for every month plus an hour-of-day pattern (from Emporia exports). Save selections as scenarios.
- **Runtime:** pick month, sky conditions, start time and battery %; it simulates battery + solar (+ optional generator) in 15-minute steps and shows when the battery hits the reserve floor, plus a month-by-month table.
- **Works offline** on every device (installable app, everything stored on the device). **Syncs** between devices through the private `outage-planner-data` repo (works over cell data) or through the Docker server on the home network.

Stack: one self-contained page (`public/index.html`, no build step), Node 20 server with no dependencies.

**No personal data lives in this repo.** Devices, Emporia profiles and checklists are stored on each device and in the private data repo.

## Use it

- **Phones / tablets / any browser:** <https://matt-opsahl.github.io/outage-planner/>. Open it once and choose **Add to Home Screen**; after that it opens with no internet.
- **Windows offline copy:** save `public/index.html` anywhere (e.g. OneDrive, "Always keep on this device") and double-click it.

### Sync through GitHub (each device, once)

1. github.com → Settings → Developer settings → **Fine-grained tokens** → Generate new token.
   Repository access: **Only select repositories → outage-planner-data**. Permissions: **Contents: Read and write**. One token per device, so a lost phone can be revoked.
2. In the app: **Settings → Sync with: GitHub**, repo `matt-opsahl/outage-planner-data`, paste the token, give the device a name.

The first device to sync fills the data repo; the others pull from it. Every sync is a commit in the data repo, so the full history is there. If two devices both changed things while apart, the app asks which version to keep.

### Custom domain (optional)

No reverse proxy needed: Pages serves the domain itself with its own HTTPS certificate.

1. Verify the parent domain first (account Settings → Pages → Verified domains → Add a domain → add the TXT record it shows). This stops anyone else claiming subdomains of it on Pages.
2. DNS: add `CNAME  outage  →  matt-opsahl.github.io` (DNS only / not proxied if the DNS host is Cloudflare).
3. Repo Settings → Pages → Custom domain: `outage.<your-domain>` → Save. When the DNS check passes, tick **Enforce HTTPS**.
4. Re-install the app on each device from the new address and paste its GitHub token again (browsers keep app data per address). Its data comes back from the data repo on the first sync.

Pages is published by `.github/workflows/pages.yml` whenever `public/` changes on `main` (repo Settings → Pages → Source: **GitHub Actions**).

## Deploy (Docker server)

On the server, first time (set `GITHUB_TOKEN` and `BACKUP_PASSPHRASE` in nano):

```
cd /root && git clone https://github.com/matt-opsahl/outage-planner.git && cd /root/outage-planner && cp .env.example .env && nano .env && docker compose up -d --build
```

Updates:

```
cd /root/outage-planner && git pull && docker compose up -d --build
```

The app is on `OUTAGE_PORT` (8796). Behind the reverse proxy, point the site at that port. Phones only keep the app for offline use when it's served over HTTPS, so install it through the proxy, not the bare port.

The server can also be the sync target (**Settings → Sync with: My server**), which keeps working on the home network with the internet down. Pick one sync target for all devices.

## Backups

### Backups only (app stays on GitHub Pages)

The web server doesn't need to run; the backup uses a throwaway container. On the Docker host, set `GITHUB_TOKEN` (fine-grained, **Contents: Read** on `outage-planner-data` only) and `BACKUP_PASSPHRASE` in nano, then it builds, runs one backup to prove it works, and adds the nightly cron:

```
cd /root && git clone https://github.com/matt-opsahl/outage-planner.git && cd /root/outage-planner && cp .env.example .env && nano .env && docker compose build && chmod +x ops/state-backup.sh && ops/state-backup.sh && (crontab -l 2>/dev/null | grep -v outage-planner/ops/state-backup.sh; echo "25 4 * * * /root/outage-planner/ops/state-backup.sh >> /var/log/outage-planner-backup.log 2>&1") | crontab -
```

Updates: `cd /root/outage-planner && git pull && docker compose build`

### How it works

`ops/state-backup.sh` takes the planner data (from the GitHub data repo when `GITHUB_TOKEN` is set, otherwise the server's `data/state.json`), encrypts it with `BACKUP_PASSPHRASE` and copies it to `onedrive:claude/outage-planner-backups` (30 days kept). `GITHUB_TOKEN` here only needs **Contents: Read** on `outage-planner-data`. Add to `crontab -e`:

```
25 4 * * * /root/outage-planner/ops/state-backup.sh >> /var/log/outage-planner-backup.log 2>&1
```

Restoring: see `ops/RESTORE.md`. Any device can also **Export backup file** / **Import backup file** under Settings.

## Local development

`npm start` serves http://localhost:8796 with sync data in `./data`.

## Notes

- Monthly solar figures are estimates for Grand Forks at a 40° tilt; edit them under Settings.
- Emporia CSV exports can be imported on the Loads tab; full-year daily exports give month-by-month averages.
- After changing `public/`, bump `CACHE` in `public/sw.js` so installed apps pick up the new version.
