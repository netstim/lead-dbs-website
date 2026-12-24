#!/usr/bin/env python3
"""Finds what has gone out of date on the site by itself, although nobody changed anything.

    tools/weekly_check.py [--report FILE] [--no-links]

- a version of Lead-DBS is tagged on GitHub (netstim/leaddbs) that data/release.yaml does not know yet;
- a paper on the site was retracted, or a preprint has been published since (Crossref), or a paper added with its DOI
  alone could not be filled in (tools/bibliography.py);
- an event that repeats has no next date, or an event within four weeks has no registration page (data/events.yaml);
- a link to another site leads nowhere: the page is gone (404, 410) or its server's name no longer exists. Only that
  counts: many sites turn programs away (403) or are slow, and are fine in a browser. Each is asked twice.

Changes nothing. Prints Markdown, writes it to the report file if there is something to do, and ends with 0 either
way; .github/workflows/weekly-check.yml shows it. A source that does not answer is named as not checked. Needs PyYAML,
otherwise the standard library only. Tests: tests/test_weekly_check.py.
"""
import argparse
import collections
import concurrent.futures
import datetime
import os
import re
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request

import yaml

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bibliography  # noqa: E402

ROOT = bibliography.ROOT
VERSION = re.compile(r"refs/tags/v?(\d+(?:\.\d+){1,3})$")
# hosts that belong to this site (check-site.py looks after those links) or are only examples
OWN = re.compile(r"(^|\.)(lead-dbs\.org|localhost|example\.(com|org))$|^netstim\.github\.io$|^127\.")
BROWSER = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"


def load(name):
    with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
        return yaml.safe_load(f)


def number(version):
    parts = [int(x) for x in str(version).split(".")]
    while parts and parts[-1] == 0:
        parts.pop()
    return parts


def release(refs, current):
    """refs: the tags as GitHub's API lists them"""
    versions = [m[1] for m in (VERSION.search(r["ref"]) for r in refs) if m]
    newest = max(versions, key=number, default=None)
    if newest and number(newest) > number(current):
        return ["Lead-DBS **{}** is tagged on GitHub, but the site still says {}. What to change: docs/editing.md, \"Cut a release\".".format(newest, current)]
    return []


def papers(entries, records):
    """records: Crossref's record for each DOI, in lower case"""
    out = []
    for p in entries:
        doi = str(p.get("doi") or "")
        if bibliography.incomplete(p):
            out.append("The paper {} (Publications) is not on the site: nothing complete was found for its DOI. Check it, or type the reference.".format(doi))
            continue
        record = records.get(doi.lower())
        if not record:
            continue
        link = "[{}](https://doi.org/{})".format(p["short"], doi)
        for update in record.get("updated-by") or []:
            if "retract" in update.get("type", "") or update.get("type") == "withdrawal":
                out.append("{} was retracted: https://doi.org/{}".format(link, update.get("DOI")))
        for final in (record.get("relation") or {}).get("is-preprint-of") or []:
            out.append("{} is a preprint; it has been published: https://doi.org/{}".format(link, final["id"]))
    return out


def crossref(dois, size=40):
    records = {}
    for i in range(0, len(dois), size):
        query = urllib.parse.urlencode({"rows": 100, "select": "DOI,relation,updated-by", "filter": ",".join("doi:" + d for d in dois[i:i + size])})
        answer, _ = bibliography.fetch("https://api.crossref.org/works?" + query)
        for record in (answer or {}).get("message", {}).get("items", []):
            records[record["DOI"].lower()] = record
    return records


def events(entries, today):
    out = []
    for e in entries:
        start = datetime.date.fromisoformat(str(e["start"])[:10])
        end = datetime.date.fromisoformat(str(e.get("end") or e["start"])[:10])
        repeats = re.search(r"\b(monthly|weekly|every (month|week)|quarterly)\b", str(e.get("text") or ""), re.I)
        if end < today and repeats:
            out.append("**{}** has no next date: the last one was on {}.".format(e["title"], start.isoformat()))
        elif today <= start <= today + datetime.timedelta(days=28) and not e.get("register_url"):
            out.append("**{}** is on {}, and has no registration page yet.".format(e["title"], start.isoformat()))
    return out


# ---------------------------------------------------------------- links

def links():
    """{address: {the files it is in}}, from the texts and data people write"""
    found = collections.defaultdict(set)
    for top in ("content", "data"):
        for folder, _, names in os.walk(os.path.join(ROOT, top)):
            for name in names:
                # forums.yaml: the choices for a forum, most of them switched off
                if not name.endswith((".md", ".yaml", ".html")) or name == "forums.yaml" or "moved" in folder.split(os.sep):
                    continue
                path = os.path.join(folder, name)
                with open(path, encoding="utf-8") as f:
                    text = re.sub(r"(?m)^\s*#[^#].*$" if name.endswith(".yaml") else r"(?s)```.*?```", "", f.read())
                for m in re.finditer(r"https?://[^\s\"'<>`\]}|\\]+", text):
                    url = m[0].rstrip(".,;:*")
                    while url.endswith(")") and url.count(")") > url.count("("):
                        url = url[:-1].rstrip(".,;:*")
                    if ")" in url and url.count(")") > url.count("("):
                        url = url[:url.index(")")]
                    url = url.replace("&amp;", "&").split("#")[0]
                    host = urllib.parse.urlsplit(url).hostname or ""
                    if "." in host and not OWN.search(host) and "{" not in url:
                        found[url].add(os.path.relpath(path, ROOT))
    return found


def gone(url):
    """why the link leads nowhere, or "" """
    target = url
    doi = re.match(r"https?://(?:dx\.)?doi\.org/(10\..+)", url)
    if doi:                                   # publishers turn programs away; doi.org itself knows whether it exists
        target = "https://doi.org/api/handles/" + urllib.parse.quote(urllib.parse.unquote(doi[1]), safe="/")
    target = urllib.parse.quote(target, safe="%/:=&?~#+!$,;'@()*[]")
    request = urllib.request.Request(target, headers={"User-Agent": BROWSER, "Accept": "text/html,*/*"})
    why = ""
    for _ in range(2):
        try:
            with urllib.request.urlopen(request, timeout=25):
                return ""
        except urllib.error.HTTPError as error:
            why = "page not found" if error.code in (404, 410) else ""
        except urllib.error.URLError as error:
            why = "the server no longer exists" if isinstance(error.reason, socket.gaierror) else ""
        except Exception:                     # a timeout, a broken answer: no proof that the page is gone
            why = ""
        if not why:
            return ""
    return why


def dead_links(found, check=gone):
    """one server at a time per host, several hosts side by side"""
    hosts = collections.defaultdict(list)
    for url in sorted(found):
        hosts[urllib.parse.urlsplit(url).hostname].append(url)
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        results = pool.map(lambda urls: [(u, check(u)) for u in urls], hosts.values())
        bad = [(u, why) for part in results for u, why in part if why]
    if len(bad) > 0.3 * max(len(found), 20):
        raise bibliography.SourceError("{} of {} links failed at once: the connection, not the links".format(len(bad), len(found)))
    return ["{}: <{}> ({})".format(why, u, ", ".join(sorted(found[u]))) for u, why in sorted(bad)]


# ---------------------------------------------------------------- all of it

def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--report", help="write the findings to this file, if there are any (Markdown)")
    parser.add_argument("--no-links", action="store_true")
    args = parser.parse_args()
    entries = load("papers.yaml")["papers"]
    tags = "https://api.github.com/repos/netstim/leaddbs/git/matching-refs/tags/"
    checks = [
        ("Release", lambda: release(bibliography.fetch(tags)[0] or [], load("release.yaml")["version"])),
        ("Papers", lambda: papers(entries, crossref([p["doi"] for p in entries if p.get("doi")]))),
        ("Events", lambda: events(load("events.yaml")["events"], datetime.date.today())),
    ]
    if not args.no_links:
        checks.append(("Links to other sites", lambda: dead_links(links())))
    out, missed = [], []
    for title, run in checks:
        try:
            lines = run()
        except bibliography.SourceError as error:
            missed.append("{} ({})".format(title, error))
            continue
        if lines:
            out += ["### " + title, ""] + ["- [ ] " + line for line in lines] + [""]
    if args.report and out:
        with open(args.report, "w", encoding="utf-8") as f:
            f.write("\n".join(out))
    print("\n".join(out) if out else "Nothing has gone out of date.")
    if missed:
        print("Not checked this time: " + "; ".join(missed))
    return 0


if __name__ == "__main__":
    sys.exit(main())
