#!/usr/bin/env bash
# Read headers only. Never fetch log contents, follow an external redirect, or count a download.
set -euo pipefail
check_header() {
  local url="$1" expected="$2" status
  status=$(curl --silent --show-error --head --output /dev/null --write-out '%{http_code}' \
      --connect-timeout 8 --max-time 20 --retry 2 "$url")
  if ! [[ "$status" =~ ^($expected)$ ]]; then
    echo "Unexpected HTTP $status for $url" >&2
    exit 1
  fi
}
for host in lead-dbs.org www.lead-dbs.org; do
  for path in access.log logs/access.log logs/download.log logs/base.log; do
    check_header "https://$host/release/$path" '403|404'
  done
done
check_header 'https://www.lead-dbs.org/release/download.php?id=latest' '302|303|307'
check_header 'https://www.lead-dbs.org/release/version.txt' '200'
echo 'Private release logs denied on both hosts. Download redirect and version endpoint available.'
