#!/usr/bin/env python3
"""The institutions of the authors who used Lead-DBS, for the forum's account page.

    tools/institutions.py     data/studies.json + OpenAlex -> data/institutions.json

The names as OpenAlex writes them, the one with the most studies first. The field "Institution" suggests them and takes any other as
well, so this needs to run only now and then. Standard library only.
"""
import collections
import json
import os
import urllib.parse

from study_countries import AT_ONCE, OPENALEX, ROOT, STUDIES, doi_of, fetch


def main():
    with open(STUDIES, encoding="utf-8") as f:
        dois = [d for d in map(doi_of, json.load(f)) if d and not set(d) & set(",|")]
    count = collections.Counter()
    for i in range(0, len(dois), AT_ONCE):
        answer, _ = fetch(OPENALEX + "?" + urllib.parse.urlencode({"filter": "doi:" + "|".join(dois[i:i + AT_ONCE]), "per-page": 100, "select": "doi,authorships"}))
        for work in answer["results"]:
            count.update({one["display_name"] for author in work["authorships"] for one in author.get("institutions") or [] if one["type"] != "company"})
    names = sorted(count, key=lambda n: (-count[n], n))
    with open(os.path.join(ROOT, "data/institutions.json"), "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(n, ensure_ascii=False) for n in names) + "\n]\n")
    print(len(names), "institutions")


if __name__ == "__main__":
    main()
