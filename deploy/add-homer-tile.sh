#!/usr/bin/env bash
# Add a StitchCheck tile to Homer. Idempotent: exits clean if already present.
set -euo pipefail
CFG=/opt/yams/config/homer/config.yml

if grep -q "192.168.4.42:8100" "$CFG"; then
  echo "ALREADY PRESENT — no change"
  exit 0
fi

cp "$CFG" "$CFG.bak-$(date +%Y%m%d-%H%M%S)"

python3 - "$CFG" <<'PY'
import sys, re
path = sys.argv[1]
src = open(path).read()

tile = '''      - name: "StitchCheck - Check a Crochet Pattern"
        icon: "fas fa-check-double"
        subtitle: "Does the pattern add up? Paste it and see"
        tag: "useful"
        url: "http://192.168.4.42:8100"
'''

# Insert immediately before the ReelGuide tile so it sits with the custom apps.
anchor = '      - name: "ReelGuide'
i = src.index(anchor)
src = src[:i] + tile + src[i:]
open(path, 'w').write(src)
print("inserted")
PY

python3 -c "import yaml; d=yaml.safe_load(open('$CFG')); print('tiles:', len(d['services'][0]['items']))"
grep -c "192.168.4.42:8100" "$CFG"
