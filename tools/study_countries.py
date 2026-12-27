#!/usr/bin/env python3
"""Looks up in which countries the authors of the studies that used Lead-DBS work.

    tools/study_countries.py [--report FILE]     data/studies.json + OpenAlex -> data/study-countries.json

data/study-countries.json: the DOI of a study and the countries its authors give in their addresses, as ISO 3166 numbers (the
ids of assets/data/globe.json and data/downloads.json). The globe of the home page draws a fiber between two countries that
published a study together, /about/numbers/ counts them. A study is asked for once; one without countries, every time again,
because OpenAlex learns them later. If OpenAlex does not answer, nothing is written and the command fails.
.github/workflows/keep-current.yml runs this every night after the studies. Standard library only. Tests:
tests/test_study_countries.py.
"""
import argparse
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bibliography import ROOT, STUDIES, SourceError, bare_doi, fetch

OUT = os.path.join(ROOT, "data/study-countries.json")
OPENALEX = "https://api.openalex.org/works"
AT_ONCE = 25
ISO = """
AD020 AE784 AF004 AG028 AI660 AL008 AM051 AO024 AQ010 AR032 AS016 AT040 AU036 AW533 AX248 AZ031 BA070 BB052 BD050 BE056 BF854 BG100 BH048 BI108 BJ204
BL652 BM060 BN096 BO068 BQ535 BR076 BS044 BT064 BV074 BW072 BY112 BZ084 CA124 CC166 CD180 CF140 CG178 CH756 CI384 CK184 CL152 CM120 CN156 CO170 CR188
CU192 CV132 CW531 CX162 CY196 CZ203 DE276 DJ262 DK208 DM212 DO214 DZ012 EC218 EE233 EG818 EH732 ER232 ES724 ET231 FI246 FJ242 FK238 FM583 FO234 FR250
GA266 GB826 GD308 GE268 GF254 GG831 GH288 GI292 GL304 GM270 GN324 GP312 GQ226 GR300 GS239 GT320 GU316 GW624 GY328 HK344 HM334 HN340 HR191 HT332 HU348
ID360 IE372 IL376 IM833 IN356 IO086 IQ368 IR364 IS352 IT380 JE832 JM388 JO400 JP392 KE404 KG417 KH116 KI296 KM174 KN659 KP408 KR410 KW414 KY136 KZ398
LA418 LB422 LC662 LI438 LK144 LR430 LS426 LT440 LU442 LV428 LY434 MA504 MC492 MD498 ME499 MF663 MG450 MH584 MK807 ML466 MM104 MN496 MO446 MP580 MQ474
MR478 MS500 MT470 MU480 MV462 MW454 MX484 MY458 MZ508 NA516 NC540 NE562 NF574 NG566 NI558 NL528 NO578 NP524 NR520 NU570 NZ554 OM512 PA591 PE604 PF258
PG598 PH608 PK586 PL616 PM666 PN612 PR630 PS275 PT620 PW585 PY600 QA634 RE638 RO642 RS688 RU643 RW646 SA682 SB090 SC690 SD729 SE752 SG702 SH654 SI705
SJ744 SK703 SL694 SM674 SN686 SO706 SR740 SS728 ST678 SV222 SX534 SY760 SZ748 TC796 TD148 TF260 TG768 TH764 TJ762 TK772 TL626 TM795 TN788 TO776 TR792
TT780 TV798 TW158 TZ834 UA804 UG800 UM581 US840 UY858 UZ860 VA336 VC670 VE862 VG092 VI850 VN704 VU548 WF876 WS882 YE887 YT175 ZA710 ZM894 ZW716 XK-130
"""
NUMBER = {pair[:2]: pair[2:] for pair in ISO.split()}


def doi_of(study):
    return urllib.parse.unquote(bare_doi(study["url"])).lower()


def countries_of(work):
    """the numbers of the countries, each once, in the order of the authors"""
    codes = [code for author in work.get("authorships") or [] for code in author.get("countries") or []]
    unknown = sorted({code for code in codes if code not in NUMBER})
    if unknown:
        raise SourceError("OpenAlex names countries this list does not have: " + ", ".join(unknown))
    return list(dict.fromkeys(NUMBER[code] for code in codes))


def look_up(dois, ask=fetch):
    """{doi: countries} of the ones OpenAlex knows; a comma or a bar in a DOI would be read as part of the question"""
    found, plain = {}, [d for d in dois if not set(d) & set(",|")]
    for i in range(0, len(plain), AT_ONCE):
        page = plain[i:i + AT_ONCE]
        answer, _ = ask(OPENALEX + "?" + urllib.parse.urlencode(
            {"filter": "doi:" + "|".join(page), "per-page": 100, "select": "doi,authorships"}))
        if not answer or "results" not in answer:
            raise SourceError("OpenAlex sent no list")
        for work in answer["results"]:
            doi = bare_doi(work.get("doi")).lower()
            if doi in page:
                found[doi] = found.get(doi) or countries_of(work)
    return found


def update(studies, known, ask=fetch):
    dois = [d for d in map(doi_of, studies) if d]
    found = look_up([d for d in dois if not known.get(d)], ask)
    return {d: known.get(d) or found.get(d) for d in dois if known.get(d) or found.get(d)}


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--report", help="a file to which one line about the result is added")
    report = parser.parse_args().report
    with open(STUDIES, encoding="utf-8") as f:
        studies = json.load(f)
    try:
        with open(OUT, encoding="utf-8") as f:
            known = json.load(f)
    except FileNotFoundError:
        known = {}
    try:
        now = update(studies, known)
    except SourceError as error:
        sys.exit("study countries: {}; the file stays as it was".format(error))
    if now != known:
        with open(OUT, "w", encoding="utf-8") as f:
            f.write("{\n" + ",\n".join(json.dumps(d) + ": " + json.dumps(c) for d, c in now.items()) + "\n}\n")
    said = "Countries of the authors: {} of {} studies, {} countries, {} studies from more than one.".format(
        len(now), len(studies), len({c for one in now.values() for c in one}), sum(len(c) > 1 for c in now.values()))
    print(said)
    if report:
        with open(report, "a", encoding="utf-8") as f:
            f.write("\n" + said + "\n")


if __name__ == "__main__":
    main()
