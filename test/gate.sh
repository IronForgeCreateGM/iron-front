#!/bin/bash
# Nightly release gate (v7.9.33): det73/det74/spawn-det vs a base worktree (usually the live main), node suite, browser suite lazylib-test since v7.9.39 (audit 5/8 slow-connection load), csp-test since v7.9.42 (audit 8/8).
# (incl. render-stability-test since Dec 2, block-test since v7.9.33, resume-test since v7.9.34, mobile-hud-audit + path85/hostmig/recon since v7.10.1) and check:www. A node or browser test that fails
# under the parallel load is rerun ALONE once at the end (known timing flakes: mobile-play "card tap -> ready", ipad-portrait,
# contrast fade, lobby-ready "no room code");
# a test that also fails alone is a real failure. DET_F85 defaults off in det73/det74 so browser hashes still match the v7.10.0 base.
# usage: test/gate.sh <base-worktree> <out-dir> [heartbeat-file]     (run from anywhere; tests the worktree this script lives in)
# result: <out-dir>/sum.txt, last line "GATE PASS" or "GATE FAIL: ...". Needs google-chrome + playwright-core (NODE_PATH) like the tests.
set -u
[ -z "${NODE_PATH:-}" ] && [ -d /usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules ] && export NODE_PATH=/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules
d=$(cd "$(dirname "$0")/.." && pwd); base=$(cd "$1" && pwd); G=$2; HBF=${3:-}
mkdir -p "$G/det" "$G/node" "$G/br"; cd "$d"
# own server on a free port (a stale server left on 8765 by an older run would otherwise serve old code to privacy-test)
PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')
( exec python3 -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1 ) & SRV=$!; sleep 1
HB=; if [ -n "$HBF" ]; then ( while sleep 240; do date > "$HBF"; done ) & HB=$!; fi
S=$G/sum.txt; echo "GATE start $(date) sha=$(git rev-parse --short HEAD) base=$(git -C "$base" rev-parse --short HEAD)" > $S
NODE_T="units-test detmath-test relayenc-test prodgate-test appstore-meta-test appstore-shots-meta-test chatsafe-test namesafe-test net-test netsec-test lobby-ready-test replay-test f82-target-test f83-silo-test f84-powers-test showcase-maps-test hostmig-test recon-test path85-test campaign-test f85-arms-test"
BR_T="v7100-command render-stability lazylib offline csp resume block teamshape contrast motion gpuloss appfeel appweb howto setup-layout hud-short ipad-portrait report-lobby extlinks privacy chatsafe-browser mobile-play mobile replay ui7 flags fogkeys mapgate unlock apppause v7914-mobile-perf mobile-hud-audit"
PIDS=()
for x in base wt; do ( src=$([ $x = base ] && echo "$base" || echo "$d")
  for k in det73-test det74-test spawn-det; do timeout 1200 node "$d/test/$k.js" "$src" > "$G/det/$k-$x.log" 2>&1; echo "$k-$x exit=$?" >> $S; done ) & PIDS+=($!); done
( for t in $NODE_T; do timeout 900 node test/$t.js > $G/node/$t.log 2>&1; echo "$t exit=$?" >> $S; done
  for t in $BR_T; do a=; [ $t = privacy ] && a=http://localhost:$PORT/index.html; to=900; [ $t = flags ] && to=1800 # flags: ~15 min alone on this box (software GL)
    timeout $to node test/$t-test.js $a > $G/br/$t.log 2>&1; echo "br-$t exit=$?" >> $S; done
  npm run check:www > $G/www.log 2>&1; echo "www exit=$?" >> $S ) & PIDS+=($!)
wait "${PIDS[@]}"
for k in det73-test det74-test spawn-det; do cmp -s $G/det/$k-base.log $G/det/$k-wt.log && echo "$k identical=True" >> $S || echo "$k identical=False" >> $S; done
for t in $(grep -oP '^br-\K[\w-]+(?= exit=[1-9])' $S); do a=; [ $t = privacy ] && a=http://localhost:$PORT/index.html; timeout 1800 node test/$t-test.js $a > $G/br/$t-alone.log 2>&1; echo "br-$t alone exit=$?" >> $S; done
for t in $(grep -oP '^(?!det|spawn|www|br-)\K[\w-]+(?= exit=[1-9])' $S); do timeout 900 node test/$t.js > $G/node/$t-alone.log 2>&1; echo "$t alone exit=$?" >> $S; done # e.g. lobby-ready (two Chrome tabs) under load
kill $SRV ${HB:-} 2>/dev/null
bad=$(grep -E '^(det|spawn|www).* exit=[1-9]|identical=False' $S; for t in $(grep -oP '^(?!det|spawn|www)\K[\w-]+(?= exit=[1-9])' $S); do grep -q "^$t alone exit=0" $S || echo "$t"; done)
echo "GATE done $(date)" >> $S
if [ -z "$bad" ]; then echo "GATE PASS" >> $S; exit 0; else echo "GATE FAIL: $(echo $bad | tr '\n' ' ')" >> $S; exit 1; fi
