#!/bin/bash
# On the server, before the first deploy: keeps what WordPress's security plugin renamed working under the new rules.
#   bash keep_wordpress_login.sh WEBROOT
# Reads the names from the web root's old .htaccess (this repository is public and doesn't hold them) and writes three things:
#   wp-content/.login-NAME, wp-content/.admin-NAME   empty files that tell server/apache/htaccess the two names
#   core/.htaccess                                   which plugin or theme each address under /core/ belongs to
# WordPress as it is now is not affected, and running it twice does no harm. After the deploy the old .htaccess is in the state folder.
set -eu
root="${1:?the web root}"; old="$root/.htaccess"
login=$(sed -nE 's#^RewriteRule \^\(\[_0-9a-zA-Z-\]\+/\)\?([A-Za-z0-9_-]+)\$ /wp-login\.php \[.*#\1#p' "$old" | head -1)
admin=$(sed -nE 's#^RewriteRule \^\(\[_0-9a-zA-Z-\]\+/\)\?([A-Za-z0-9_-]+)/\(\.\*\) /wp-admin/\$2 \[.*#\1#p' "$old" | head -1)
rules=$(sed -nE 's#^RewriteRule \^\(\[_0-9a-zA-Z-\]\+/\)\?core/(.*) (/wp-content/.*)$#RewriteRule ^\1 \2#p' "$old" | sed 's/\$2/$1/')
if [ -z "$login" ] || [ -z "$admin" ] || [ -z "$rules" ]; then echo "refused: the names are not in $old (already the new rules?)"; exit 1; fi
if [ -e "$root/core" ] && [ ! -f "$root/core/.htaccess" ]; then echo "refused: $root/core is something else"; exit 1; fi
: > "$root/wp-content/.login-$login"; : > "$root/wp-content/.admin-$admin"
mkdir -p "$root/core"
printf '# written by tools/keep_wordpress_login.sh\nRewriteEngine On\n%s\n' "$rules" > "$root/core/.htaccess"
echo "kept: the login page, the admin area and $(printf '%s\n' "$rules" | wc -l | tr -d ' ') addresses under /core/"
