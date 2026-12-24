#!/usr/bin/env python3
"""Keeps the site's literature current, so that nobody has to type references.

    tools/bibliography.py studies [--report FILE]   Zotero -> data/studies.json
    tools/bibliography.py papers  [--report FILE]   fills in the papers of data/papers.yaml that have only a DOI

studies: the public Zotero library "Lead-DBS-publications" (group 5193749), in which the lab collects the studies
that used Lead-DBS, becomes the list on /about/studies/. The library is the source: add and correct studies
there, never in data/studies.json. Left out, and named in the report so that they can be put right in Zotero:
entries without an author or a real title, entries dated before 2014 (the first Lead-DBS paper), and second copies of
the same study (the same DOI or title). If Zotero does not answer, or answers with far fewer studies than last time,
nothing is written and the command fails.

papers: whoever adds a paper in the browser enters its DOI and picks a group. This looks the DOI up at Crossref (or at
doi.org, for datasets and software) and writes the short name, authors, year, title, journal and pages into that
entry. What is already there is kept, and so are the other entries, byte for byte. Until then the site leaves the
paper out (layouts/_partials/paper/data.html).

.github/workflows/keep-current.yml runs both every night, and papers after each edit of data/papers.yaml. Needs
PyYAML for papers (it is on GitHub's Ubuntu runners), otherwise the Python standard library only. Tests:
tests/test_bibliography.py.
"""
import argparse
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUDIES = os.path.join(ROOT, "data/studies.json")
PAPERS = os.path.join(ROOT, "data/papers.yaml")
ZOTERO = "https://api.zotero.org/groups/5193749/items/top"
FIRST_YEAR = 2014
# a library that suddenly holds less than this part of the last list is taken for a mistake, not for news
SHRINK = 0.9
KINDS = {"journalArticle", "preprint", "conferencePaper", "bookSection", "report", "thesis"}
FIELDS = ("id", "short", "group", "type", "authors", "year", "title", "journal", "edition", "publisher", "address",
          "volume", "issue", "pages", "note", "doi", "url", "site", "links")


class SourceError(Exception):
    """The source did not answer, or not as expected: keep what we have."""


def fetch(url, accept="application/json", tries=4):
    """(JSON, headers); None for a 404. Waits and tries again when the server is busy."""
    request = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "publications-sync/1.0"})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(request, timeout=40) as answer:
                return json.loads(answer.read()), answer.headers
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None, error.headers
            if error.code not in (429, 500, 502, 503, 504) or attempt == tries - 1:
                raise SourceError("{} answered {}".format(urllib.parse.urlsplit(url).netloc, error.code))
            wait = error.headers.get("Retry-After", "")
            time.sleep(min(int(wait), 60) if wait.isdigit() else 5 * (attempt + 1))
        except (urllib.error.URLError, OSError, ValueError) as error:
            if attempt == tries - 1:
                raise SourceError("{}: {}".format(urllib.parse.urlsplit(url).netloc, error))
            time.sleep(5 * (attempt + 1))


# ---------------------------------------------------------------- text

def clean(text):
    """a title or name as plain text: no tags, one kind of hyphen, single spaces"""
    text = html.unescape(html.unescape(text or ""))
    text = re.sub(r"</?[a-zA-Z][^<>]*>", "", text)
    text = text.replace("\u05f3", "’").replace("\u2010", "-").replace("\u2011", "-").replace("\u00ad", "")
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"([(\[]) ", r"\1", text)                                # "( GPi-DBS)"
    text = re.sub(r" (?=-\w)", "", text)                                   # "VPS16 -Related"
    return re.sub(r"(?<!\.)\.$", "", text)


def key(text):
    """letters and digits only, for comparing titles"""
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", plain)


def bare_doi(text):
    found = re.search(r"10\.\d{4,9}/\S+", text or "")
    return found[0].rstrip(".,;") if found else ""


# ---------------------------------------------------------------- the studies (Zotero)

def read_zotero():
    items, total = [], None
    while total is None or len(items) < total:
        page, headers = fetch(ZOTERO + "?" + urllib.parse.urlencode(
            {"limit": 100, "start": len(items), "sort": "dateAdded", "direction": "asc"}))
        if not page or not str(headers.get("Total-Results", "")).isdigit():
            raise SourceError("Zotero sent an incomplete list ({} studies)".format(len(items)))
        total = int(headers["Total-Results"])
        items += page
    return items


def study(item):
    """(study, "") or (None, why it is left out)"""
    d = item["data"]
    title = clean(d.get("title"))
    authors = [clean(c.get("lastName") or c.get("name")) for c in d.get("creators", [])
               if c.get("creatorType") == "author"]
    authors = [a for a in authors if a]
    date = item.get("meta", {}).get("parsedDate") or d.get("date") or ""
    year = re.search(r"\b(19|20)\d\d\b", date)
    if d.get("itemType") not in KINDS:
        return None, "not a paper"
    if not title or not authors:
        return None, "no author" if title else "no title"
    if re.match(r"(https?://|www\.)", title):
        return None, "a web address for a title"
    if year and int(year[0]) < FIRST_YEAR:
        return None, "dated {}, before Lead-DBS was published".format(year[0])
    doi = bare_doi(d.get("DOI"))
    url = "https://doi.org/" + urllib.parse.quote(doi, safe="/():;.-_") if doi else (d.get("url") or "")
    if not url.startswith(("https://", "http://")):
        return None, "no DOI and no link"
    if not year:
        return None, "no date"
    journal = clean(d.get("publicationTitle") or d.get("proceedingsTitle") or d.get("bookTitle") or "")
    if not journal:
        journal = "Preprint" if d["itemType"] == "preprint" or re.match(r"10\.(1101|21203|64898)/", doi) else ""
    out = {"title": title, "authors": authors, "journal": journal, "year": int(year[0]), "url": url}
    out["_order"] = (year[0], date if re.match(r"\d{4}-\d\d", date) else year[0], d.get("dateAdded", ""))
    out["_final"] = (d["itemType"] != "preprint" and journal != "Preprint", len(authors))
    out["_doi"] = doi.lower()
    return out, ""


def studies_from(items):
    """(the list, newest first; [(title, why, link)] of what was left out)"""
    kept, left, by = [], [], {}
    for item in items:
        one, why = study(item)
        link = item.get("links", {}).get("alternate", {}).get("href", "")
        if not one:
            left.append((clean(item["data"].get("title")) or item.get("key", "?"), why, link))
            continue
        names = [n for n in (one["_doi"], key(one["title"])) if n]
        twin = next((by[n] for n in names if n in by), None)
        if twin is None:
            kept.append(one)
        else:
            left.append((one["title"], "second copy", link))
            if one["_final"] > twin["_final"]:      # the published paper rather than its preprint
                kept[next(i for i, k in enumerate(kept) if k is twin)] = one
                for n in [n for n, k in by.items() if k is twin]:
                    by[n] = one
            else:
                one = twin
        for n in names:
            by[n] = one
    kept.sort(key=lambda s: s["_order"], reverse=True)
    return [{k: v for k, v in s.items() if not k.startswith("_")} for s in kept], left


def write_studies(studies, path=STUDIES):
    """one study per line, so that a change reads well in the history; returns whether anything changed"""
    try:
        with open(path, encoding="utf-8") as f:
            before = f.read()
    except FileNotFoundError:
        before = ""
    old = len(json.loads(before)) if before else 0
    if len(studies) < old * SHRINK or not studies:
        raise SourceError("only {} studies where there were {}: not taken over".format(len(studies), old))
    text = "[\n" + ",\n".join(json.dumps(s, ensure_ascii=False) for s in studies) + "\n]\n"
    if text == before:
        return False
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return True


# ---------------------------------------------------------------- the papers (Crossref)

def initials(given):
    """ "Wolf-Julian" -> "W.-J.", "Till A" -> "T. A." """
    parts = [p for p in re.split(r"[\s.]+", clean(given)) if p]
    return " ".join("-".join(h[0].upper() + "." for h in p.split("-") if h) for p in parts)


def author_line(authors):
    """as the other papers are written: up to six names, then "et al." """
    names = [", ".join(x for x in (clean(a.get("family") or a.get("literal") or a.get("name")), initials(a.get("given") or "")) if x)
             for a in authors]
    names = [n for n in names if n]
    if len(names) > 6:
        return ", ".join(names[:6]) + ", et al."
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + ", & " + names[-1] if names else ""


def first(value):
    return (value[0] if value else "") if isinstance(value, list) else (value or "")


def look_up(doi):
    """what is known about a DOI, in the fields of data/papers.yaml; None if it does not exist"""
    answer, _ = fetch("https://doi.org/" + urllib.parse.quote(doi, safe="/():;.-_"),
                      accept="application/vnd.citationstyles.csl+json")
    if not answer:
        return None
    m = answer
    title = clean(first(m.get("title")))
    sub = clean(first(m.get("subtitle")))
    if sub and key(sub) not in key(title):
        title += ": " + sub
    dates = [((m.get(k) or {}).get("date-parts") or [[None]])[0][0] for k in ("published-print", "issued", "published", "published-online")]
    kind = m.get("type", "")
    preprint = kind == "posted-content" or m.get("subtype") == "preprint"
    journal = clean(first(m.get("container-title")))
    place = m.get("institution") or [{}]
    if not journal and preprint:
        journal = clean((place[0] if isinstance(place, list) else place).get("name", "")) or clean(m.get("publisher"))
    out = {"authors": author_line(m.get("author") or []), "year": next((int(d) for d in dates if d), None), "title": title,
           "journal": journal, "volume": clean(m.get("volume")), "issue": clean(m.get("issue")),
           "pages": clean(m.get("page") or m.get("article-number") or "").replace("-", "–"),
           "note": "preprint" if preprint else ""}
    if kind in ("dataset", "software"):
        out.update(type="misc", publisher=clean(m.get("publisher")), journal="")
    elif kind in ("proceedings-article", "paper-conference"):
        out["type"] = "inproceedings"
    elif kind in ("book", "monograph"):
        out.update(type="book", publisher=clean(m.get("publisher")), journal="")
    families = [clean(a.get("family") or a.get("literal") or a.get("name")) for a in m.get("author") or []]
    if families and out["year"]:
        out["short"] = " & ".join(families) + " {}".format(out["year"]) if len(families) == 2 else "{} {}".format(families[0], out["year"])
        out["id"] = key(families[0]) + str(out["year"])
    return {k: v for k, v in out.items() if v}


def incomplete(paper):
    """has a DOI, but lacks what the site prints (the same rule as in layouts/_partials/paper/data.html)"""
    return bool(paper.get("doi")) and any(not paper.get(k) for k in ("id", "short", "authors", "title"))


def yaml_entry(paper):
    """an entry as the file writes it"""
    lines = []
    for k in [k for k in FIELDS if k in paper] + [k for k in paper if k not in FIELDS]:
        v = paper[k]
        if v in ("", None, []):
            continue
        plain = isinstance(v, int) or (k in ("id", "group", "type") and re.fullmatch(r"[a-z]+[a-z0-9]*", str(v)))
        lines.append("{}: {}".format(k, v if plain else json.dumps(v, ensure_ascii=False)))
    return "  - " + "\n    ".join(lines) + "\n"


def fill_papers(text, find=look_up):
    """(the file's new text, [what was filled in], [what could not be])"""
    import yaml
    head, mark, body = text.partition("\npapers:\n")
    if not mark:
        raise SourceError("data/papers.yaml has no line \"papers:\"")
    # another key of the file may follow the list
    after = re.search(r"^[^\s#-]", body, re.M)
    body, rest = (body[:after.start()], body[after.start():]) if after else (body, "")
    # an entry starts at "  - " (or at "- ", as the browser editor may write it) and ends before the next
    start = re.compile(r"^( *)- ", re.M)
    dash = start.search(body)
    if not dash:
        return text, [], []
    cut = re.compile("^" + dash[1] + "- ", re.M)
    places = [m.start() for m in cut.finditer(body)] + [len(body)]
    parts = [body[a:b] for a, b in zip(places, places[1:])]
    papers = [yaml.safe_load(p)[0] for p in parts]
    taken, dois = {p.get("id") for p in papers}, {}
    for p in papers:
        if p.get("title") and p.get("doi"):
            dois[str(p["doi"]).lower()] = p.get("id")
    done, failed = [], []
    for i, p in enumerate(papers):
        doi = bare_doi(str(p.get("doi") or ""))
        if not incomplete(p):
            continue
        if doi.lower() in dois:
            failed.append("{} is already in the list, as {}".format(doi, dois[doi.lower()]))
            continue
        found = find(doi) if doi else None
        if not found or not all(found.get(k) for k in ("id", "short", "authors", "title")):
            failed.append("{}: {}".format(p["doi"], "the DOI leads to nothing" if not found else "the record has no author, title or year"))
            continue
        if not p.get("id"):
            base, n = found["id"], 0
            while found["id"] in taken:
                n += 1
                found["id"] = base + "abcdefghijklmnopqrstuvwxyz"[n]
        new = dict(found)
        new.update({k: v for k, v in p.items() if v not in ("", None, [])})
        new["doi"] = doi
        new.setdefault("group", "cited")
        taken.add(new["id"])
        tail = re.search(r"\n*\Z", parts[i])[0]
        parts[i] = yaml_entry(new).rstrip("\n") + (tail or "\n")
        if dash[1] != "  ":
            parts[i] = re.sub(r"^  ", dash[1], parts[i], flags=re.M)
        done.append("{}: {}".format(new["short"], new["title"]))
    return head + mark + body[:places[0]] + "".join(parts) + rest, done, failed


# ---------------------------------------------------------------- the command

def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("what", choices=("studies", "papers"))
    parser.add_argument("--report", help="append what was done to this file (Markdown)")
    args = parser.parse_args()
    failed = []
    try:
        if args.what == "studies":
            studies, left = studies_from(read_zotero())
            changed = write_studies(studies)
            lines = ["**Studies:** {} in the list ({}).".format(len(studies), "updated" if changed else "no change")]
            if left:
                lines += ["", "<details><summary>{} entries of the Zotero library left out</summary>".format(len(left)), ""]
                lines += ["- {}: [{}]({})".format(why, title.replace("[", "(").replace("]", ")"), link) for title, why, link in sorted(left, key=lambda x: (x[1] == "second copy", x[1]))]
                lines += ["", "</details>"]
        else:
            with open(PAPERS, encoding="utf-8") as f:
                before = f.read()
            text, done, failed = fill_papers(before)
            if text != before:
                with open(PAPERS, "w", encoding="utf-8") as f:
                    f.write(text)
            lines = ["**Papers:** {} filled in.".format(len(done))] + ["- " + d for d in done] + ["- not possible: " + x for x in failed]
    except SourceError as error:
        lines, failed = ["**{}:** {}".format(args.what.capitalize(), error)], [str(error)]
    print("\n".join(lines))
    if args.report:
        with open(args.report, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n\n")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
