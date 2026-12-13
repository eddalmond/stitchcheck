#!/usr/bin/env bash
# Install StitchCheck on .42 as a systemd-served static site.
# Runs as root (invoked via remote-sudo.py). Idempotent.
set -euo pipefail

STAGE=/home/edd/stitchcheck
PORT=8100
UNIT=/etc/systemd/system/stitchcheck.service

# Fail loudly if the files aren't there — a unit pointing at nothing is a
# crash loop that looks like a systemd problem.
for f in index.html core.js render.js; do
  if [ ! -f "$STAGE/$f" ]; then
    echo "MISSING: $STAGE/$f" >&2
    exit 1
  fi
done

# The service user needs read access. scp landed them 600.
chmod 644 "$STAGE"/*.js "$STAGE"/*.html
chmod 755 "$STAGE"

cat > "$UNIT" <<'EOF'
[Unit]
Description=StitchCheck - crochet pattern checker
Documentation=https://github.com/eddalmond/stitchcheck
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=edd
Group=edd
WorkingDirectory=/home/edd/stitchcheck
ExecStart=/usr/bin/python3 -m http.server 8100 --bind 0.0.0.0 --directory /home/edd/stitchcheck
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal
SyslogIdentifier=stitchcheck

# hardening — static files only, no writes needed
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=/home/edd/stitchcheck
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictSUIDSGID=true
EOF

systemctl daemon-reload
systemctl enable stitchcheck.service
systemctl restart stitchcheck.service

sleep 3
echo "--- status ---"
systemctl is-active stitchcheck.service
systemctl is-enabled stitchcheck.service
systemctl show stitchcheck.service -p MainPID -p NRestarts --value
echo "--- listening ---"
ss -tulpn | grep ":8100" || echo "NOT LISTENING"
