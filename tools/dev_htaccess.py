#!/usr/bin/env python3
"""Writes the .htaccess of the password-protected preview at https://www.lead-dbs.org/dev/.

    python3 tools/dev_htaccess.py SITE BASE_URL AUTH_USER_FILE

SITE is the output folder of a preview build (`HUGO_PARAMS_PREVIEW=true hugo --baseURL BASE_URL`), BASE_URL
its baseURL and AUTH_USER_FILE the absolute path of the htpasswd file on the server, outside the web root.
.github/workflows/deploy-dev.yml runs it before it syncs SITE to the server.

The preview's folder sits inside the live site's web root, so its .htaccess keeps the web root's rules out:
its own (empty) set of rewrite rules, so WordPress and its plugins' rules never apply below it; Apache's own
401 page, so WordPress does not answer the password prompt; and its own 404 page. Every response asks search
engines not to index it. The Content Security Policy is the one of server/apache/htaccess, filled in with
the hashes of this build's inline scripts as tools/deploy.py package does, but enforced here rather than
reported: the preview is where a violation shows before the switch. The MIME types and compression are
copied from server/apache/htaccess.
"""
import importlib.util
import os
import re
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRODUCTION = os.path.join(ROOT, "server/apache/htaccess")


def load_deploy():
    spec = importlib.util.spec_from_file_location("deploy", os.path.join(ROOT, "tools/deploy.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def block(text, module):
    """the <IfModule module> … </IfModule> block of server/apache/htaccess, as it is written there"""
    m = re.search(r"^<IfModule {}>\n.*?^</IfModule>\n".format(re.escape(module)), text, re.M | re.S)
    if not m:
        sys.exit("server/apache/htaccess has no <IfModule {}> block".format(module))
    return m.group(0)


def render(site, base_url, auth_file, production=None):
    if production is None:
        with open(PRODUCTION) as f:
            production = f.read()
    base = urllib.parse.urlparse(base_url)
    path = base.path if base.path.endswith("/") else base.path + "/"
    if base.scheme != "https" or not base.netloc or path == "/":
        sys.exit("the preview's BASE_URL must be an https address with a folder, e.g. https://www.lead-dbs.org/dev/")
    if not auth_file.startswith("/") or re.search(r'["\s]', auth_file):
        sys.exit("AUTH_USER_FILE must be an absolute path without spaces or quotes")
    deploy = load_deploy()
    policy = deploy.page_policy(deploy.render_htaccess(production, site))
    return """\
# The preview of the Hugo site at {base_url}: password-protected, not indexed, inside the
# live site's web root. Written by tools/dev_htaccess.py (.github/workflows/deploy-dev.yml); each deploy
# replaces it.
Options -Indexes -MultiViews
DirectoryIndex index.html
ErrorDocument 404 {path}404.html
# Apache's own page for the password prompt, not the web root's WordPress
ErrorDocument 401 default
AddDefaultCharset utf-8

AuthType Basic
AuthName "Lead-DBS Preview"
AuthUserFile "{auth_file}"
Require valid-user

# no dot-file (this one among them) is served
<FilesMatch "^\\.">
  Require all denied
</FilesMatch>

{mime}
<IfModule mod_rewrite.c>
  # A rule set of its own, without rules: the web root's WordPress and plugin rules do not apply here, so an
  # address that is not a file of the build gets the build's 404 page.
  RewriteEngine On
</IfModule>

<IfModule mod_headers.c>
  Header always set X-Robots-Tag "noindex, nofollow"
  # the web root sets these for WordPress; once is enough
  Header unset Content-Security-Policy
  Header unset X-Content-Type-Options
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
  Header always set Content-Security-Policy "{policy}"
  # a preview changes with every push: pages are checked each time
  <FilesMatch "\\.(html|xml|json|txt|webmanifest)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>

{deflate}""".format(base_url=base_url, path=path, auth_file=auth_file, policy=policy,
                     mime=block(production, "mod_mime.c"), deflate=block(production, "mod_deflate.c"))


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    site, base_url, auth_file = sys.argv[1:]
    text = render(site, base_url, auth_file)
    with open(os.path.join(site, ".htaccess"), "w") as f:
        f.write(text)
    print("wrote " + os.path.join(site, ".htaccess"))


if __name__ == "__main__":
    main()
