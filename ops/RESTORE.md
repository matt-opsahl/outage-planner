# Restoring the planner data

You need `BACKUP_PASSPHRASE` (password manager) in `/root/outage-planner/.env`.

Decrypt a backup to a plain JSON file:

```bash
cd /root/outage-planner && rclone copy onedrive:claude/outage-planner-backups/<file> backups/ && docker compose run --rm -T outage-planner node server/backup-crypto.mjs decrypt < backups/<file> | gunzip > backups/restore.json
```

`restore.json` is `{ updated, device, data }` (GitHub copy) or `{ rev, updated, device, data }` (server copy).
To load it on a device, save just the `data` part as a file and use **Settings → Import backup file**:

```bash
docker compose run --rm -T outage-planner node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.stringify(JSON.parse(s).data)))' < backups/restore.json > backups/import-me.json
```

That device then syncs it to the others. (The GitHub data repo also keeps every version in its commit history.)
