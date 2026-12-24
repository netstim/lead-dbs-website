#!/usr/bin/env bash
# Says whether a run is about words only: a push that touches nothing but content, data and pictures (what the browser
# editor saves, .pages.yml), the nightly rebuild, or a build that keep-current.yml started ("words"). Then the workflows publish once the site builds: house style and
# links are reported in an issue instead of holding the edit back, and the browser tests, which are about the site's
# code, are skipped. Prints content=true or content=false for $GITHUB_OUTPUT.
#   scope.sh <event name> <commit before the push> <commit>
set -euo pipefail
event="$1"; before="$2"; after="$3"
editorial='^(content/|data/|docs/|assets/(media|manual|images/logos)/|static/gallery/)'
if [ "$event" = schedule ] || [ "$event" = words ]; then echo "content=true"; exit; fi
if [ "$event" = push ] && git cat-file -e "$before^{commit}" 2>/dev/null \
   && [ -z "$(git diff --name-only "$before" "$after" | grep -vE "$editorial" || true)" ]; then
  echo "content=true"
else
  echo "content=false"
fi
