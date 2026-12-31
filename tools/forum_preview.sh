#!/bin/bash
# The site with its own forum, on this computer: tools/forum_preview.sh [port] [address]
#   builds the site with forum = "own", puts server/forum/ in, fills a new forum with examples and serves it with PHP.
# No email goes out: the page shows the code, and messages land in <folder>/outbox. address: how the browser reaches it, if not
# http://127.0.0.1:<port>.
set -e
cd "$(dirname "$0")/.."
port=${1:-1378}; site=${2:-http://127.0.0.1:$port}; folder=${FORUM_PREVIEW:-/tmp/forum-preview}
rm -rf "$folder/web"; mkdir -p "$folder/outbox" "$folder/data"
HUGO_PARAMS_FORUM=own hugo --quiet --gc --minify --baseURL "$site/" -d "$folder/web"
cp -R server/forum "$folder/web/forum"
cat > "$folder/config.json" <<J
{"database": "$folder/data/forum.sqlite", "key": "only-for-the-preview-0123456789abcdef", "site": "$site", "origins": ["$site"], "from": "forum@example.org",
 "team": ["team@example.org", "admin@example.org"], "admins": ["admin@example.org"], "approve_first": true, "delivery": "outbox", "outbox": "$folder/outbox", "demo": true}
J
cat > "$folder/router.php" <<'P'
<?php
// what server/apache/htaccess and server/forum/.htaccess do on the server
$path = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/forum(/|$)#', $path)) { if ($path === '/forum') { header('Location: /forum/', true, 301); return true; } require $_SERVER['DOCUMENT_ROOT'] . '/forum/index.php'; return true; }
$file = $_SERVER['DOCUMENT_ROOT'] . $path;
if (is_file($file) || is_file(rtrim($file, '/') . '/index.html')) return false;
http_response_code(404); header('Content-Type: text/html; charset=utf-8'); readfile($_SERVER['DOCUMENT_ROOT'] . '/404.html'); return true;
P
export LEAD_FORUM_CONFIG="$folder/config.json"
[ -f "$folder/data/forum.sqlite" ] || php server/forum/examples.php
echo "$site/forum/"
exec env PHP_CLI_SERVER_WORKERS=4 php -S "127.0.0.1:$port" -t "$folder/web" "$folder/router.php"
