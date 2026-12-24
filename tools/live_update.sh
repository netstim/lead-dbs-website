#!/usr/bin/env bash
# Puts a new package of the site into the live web root. Runs on the server: .github/workflows/deploy-live.yml copies
# it there with the package (tools/deploy.py package) and starts it.
#
#   live_update.sh PACKAGE.tar.gz WEBROOT HOME_FOLDER
#
# HOME_FOLDER is a folder outside the web root. state/ in it is the --state folder of tools/deploy.py, releases/ holds
# the last three packages, to go back to (docs/launch.md). The first deploy, the switch from WordPress, is never made
# here: without its record in state/ this stops and changes nothing.
set -euo pipefail
package="$1"; webroot="$2"; home="$3"
if [ ! -f "$home/state/deployed.json" ]; then
  echo "The new site was never deployed to $webroot (no $home/state/deployed.json). The switch itself is made by hand: docs/launch.md." >&2
  exit 3
fi
name="$(basename "$package" .tar.gz)"
case "$name" in lead-dbs-site-*) ;; *) echo "Not a package of the site: $package" >&2; exit 2;; esac
mkdir -p "$home/releases"
rm -rf "${home:?}/releases/$name"
tar -xzf "$package" -C "$home/releases"
touch "$home/releases/$name"
python3 "$home/releases/$name/deploy.py" deploy "$home/releases/$name/site" "$webroot" --state "$home/state"
rm -f "$package"
# keep this package and the two before it
ls -1dt "$home"/releases/lead-dbs-site-*/ | tail -n +4 | while read -r old; do rm -rf "$old"; done
