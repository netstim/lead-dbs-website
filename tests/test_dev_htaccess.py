"""tools/dev_htaccess.py: the .htaccess of the password-protected /dev/ preview."""
import base64
import hashlib
import importlib.util
import os
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("dev_htaccess", os.path.join(ROOT, "tools/dev_htaccess.py"))
dev_htaccess = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dev_htaccess)

AUTH = "/usr/www/users/example/.auth/dev-htpasswd"
SCRIPT = "document.documentElement.classList.add('js')"


class DevHtaccess(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.site = self.tmp.name
        with open(os.path.join(self.site, "index.html"), "w") as f:
            f.write("<!doctype html><script>{}</script><p>Home</p>".format(SCRIPT))

    def tearDown(self):
        self.tmp.cleanup()

    def render(self, base="https://www.lead-dbs.org/dev/", auth=AUTH):
        return dev_htaccess.render(self.site, base, auth)

    def test_protects_and_keeps_wordpress_out(self):
        text = self.render()
        for line in ("Options -Indexes -MultiViews", "DirectoryIndex index.html", "ErrorDocument 404 /dev/404.html",
                     "ErrorDocument 401 default", "AuthType Basic", 'AuthName "Lead-DBS Preview"',
                     'AuthUserFile "{}"'.format(AUTH), "Require valid-user", '<FilesMatch "^\\.">',
                     "Require all denied", "RewriteEngine On", 'Header always set X-Robots-Tag "noindex, nofollow"'):
            self.assertIn(line + "\n", text)
        self.assertNotIn("RewriteRule", text)
        self.assertNotIn("index.php", text)

    def test_enforces_the_production_policy_with_this_builds_hashes(self):
        text = self.render()
        digest = base64.b64encode(hashlib.sha256(SCRIPT.encode()).digest()).decode()
        self.assertIn("'sha256-{}'".format(digest), text)
        self.assertIn('Header always set Content-Security-Policy "default-src \'self\'', text)
        self.assertNotIn("INLINE_SCRIPT_HASHES", text)
        self.assertNotIn("Report-Only", text)

    def test_follows_the_base_path(self):
        self.assertIn("ErrorDocument 404 /preview/404.html\n", self.render("https://www.lead-dbs.org/preview"))

    def test_refuses_bad_arguments(self):
        for base, auth in (("https://www.lead-dbs.org/", AUTH), ("http://www.lead-dbs.org/dev/", AUTH),
                           ("https://www.lead-dbs.org/dev/", "relative/htpasswd"),
                           ("https://www.lead-dbs.org/dev/", '/a"b')):
            with self.assertRaises(SystemExit):
                self.render(base, auth)


if __name__ == "__main__":
    unittest.main()
