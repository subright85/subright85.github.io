#!/bin/sh
set -eu
project=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
release=$(mktemp -d)
trap 'rm -rf "$release"' EXIT
git clone --quiet --depth 1 --branch main https://github.com/subright85/subright85.github.io.git "$release/site"
cd "$release/site"
base_revision=06e38de1e848cd1bc54e759d6b781e976cb960da
if ! git cat-file -e "$base_revision^{commit}" 2>/dev/null; then
    git fetch --quiet --depth 1 origin "$base_revision"
fi

# Merge the integration into the published homepage, preserving later edits.
python3 - "$project" "$release" "$base_revision" <<'PY'
from pathlib import Path
import subprocess, sys
project, scratch = map(Path, sys.argv[1:3])
for name in ('index.template.html', 'index.html', 'places.html', 'places.js', 'places.css', 'render-utils.js'):
    page = Path(name)
    current = page.read_text()
    if name.endswith('.html'):
        for link in ('<a href="arcade.html">Air Mail Arcade ↗</a>', '<a href="arcade.html">Play Air Mail ↗</a>'):
            current = current.replace(' ' + link, '').replace(link, '')
    ours, base = scratch / 'current', scratch / 'base'
    ours.write_text(current)
    base.write_bytes(subprocess.check_output(['git', 'show', sys.argv[3] + ':' + name]))
    result = subprocess.run(['git', 'merge-file', '-p', str(ours), str(base), str(project / name)], stdout=subprocess.PIPE)
    if result.returncode:
        raise SystemExit(f'Concurrent edits in {name} need merging. Nothing has been pushed.')
    page.write_bytes(result.stdout)
PY
cp "$project"/arcade.html "$project"/arcade.css "$project"/arcade.js "$project"/arcade-board.js .
cp "$project"/air-mail-stop.css "$project"/air-mail-stop.js "$project"/air-mail-art.js .
mkdir -p leaderboard scripts
cp "$project"/leaderboard/worker.mjs "$project"/leaderboard/wrangler.toml "$project"/leaderboard/README.md leaderboard/
cp "$project"/scripts/deploy-air-mail.sh scripts/
for file in arcade.js arcade-board.js air-mail-stop.js air-mail-art.js places.js render-utils.js leaderboard/worker.mjs; do
    node --check "$file"
done
node scripts/check-rendering.cjs
node scripts/check-place-boundaries.cjs
node scripts/check-neighbor-boundaries.cjs
git add -- arcade.html arcade.css arcade.js arcade-board.js air-mail-stop.css air-mail-stop.js air-mail-art.js leaderboard/worker.mjs leaderboard/wrangler.toml leaderboard/README.md index.html index.template.html places.html places.css places.js render-utils.js scripts/deploy-air-mail.sh
git diff --cached --check
if [ "${1:-}" = "--check" ]; then exit 0; fi
if ! git diff --cached --quiet; then
    git commit -m "Open Air Mail inline and refine the illustrated globe"
    git pull --rebase origin main
    git push origin HEAD:main
fi
npx --yes wrangler@4.88.0 deploy --config leaderboard/wrangler.toml
python3 - <<'PY'
import json, time, urllib.request
from pathlib import Path
base = 'https://subright85.github.io/'
files = ['arcade.html', 'arcade.css', 'arcade.js', 'arcade-board.js', 'air-mail-art.js', 'air-mail-stop.js',
         'air-mail-stop.css', 'places.css', 'places.js', 'render-utils.js']
def read(url):
    with urllib.request.urlopen(url, timeout=8) as response:
        return response.read()
for attempt in range(36):
    try:
        suffix = '?deploy=' + str(time.time_ns())
        if (all(read(base+f+suffix) == Path(f).read_bytes() for f in files)
                and all(b'class="air-mail-stop"' in read(base+f+suffix) for f in ['index.html','places.html'])
                and isinstance(json.loads(read('https://air-mail-scores.subright.workers.dev/scores'+suffix)), list)):
            print('Live homepage, illustrated globe, Air Mail and leaderboard verified:', base)
            break
    except (OSError, ValueError):
        pass
    if attempt < 35:
        time.sleep(5)
else:
    raise SystemExit('GitHub and Worker deployment commands finished; live verification is still pending.')
PY
