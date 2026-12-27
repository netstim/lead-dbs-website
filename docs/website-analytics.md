# Counting visits

Off (`analytics = ""` in `hugo.toml`). Written on 27 December 2026 after the wish for more professional analytics; the lab decides
when it goes on. This is about the website. Downloads are counted from the server's logs ([download-analytics.md](download-analytics.md)),
the software's own requests are a separate matter ([analytics.md](analytics.md)).

## What it answers

- how many visits, from which countries and which sites, and which pages are read;
- how many of them end in a download, and of what;
- what people search for and do not find: the list of pages to write next;
- how many go on to ask a question.

No A/B tests: with some 16 downloads a day, telling two versions apart takes many months.

## What is sent

`assets/js/main/measure.js`, a small script of our own; no script of the service runs on the site, so nothing it changes reaches our pages.

| When | What |
| --- | --- |
| a page opens | its address without anything behind the `?`, and the site the visitor came from (its name only) |
| a download starts | what the link says ("Download Lead-DBS 3.2 …") |
| a search finds nothing | the words, up to 40 characters; not if they hold an @ or a long number |
| somebody goes on to ask | the forum's or the Slack's address |

No cookie, nothing stored in the browser. Visitors with Do Not Track or Global Privacy Control are not counted. It works in the build for
www.lead-dbs.org only, not on the previews and not under /dev. As with every request, the service sees the visitor's IP address when a
message arrives; both services say that they do not store it. That needs a line in the privacy policy, and a contract on data processing.

## Which service

| | Plausible | Umami |
| --- | --- | --- |
| Price (27 December 2026) | from $9 a month for 10,000 page views | free up to 100,000 events a month, kept for six months; $20 a month for two years |
| Data | in the EU, by a European company | in the US and the EU |
| Own server | possible | possible: Node.js and PostgreSQL, or Docker |

Recommended: Plausible, hosted by them. Nothing to look after, the figures stay, and it can count the Python version as a second site.
A server of the lab only pays off where somebody already runs Docker; whether the present server can is not known.

## Turning it on

1. The lab, and whoever looks after data protection, agree. The paragraph is in [launch/privacy-draft.md](launch/privacy-draft.md).
2. Register `lead-dbs.org` with the service, and sign its data-processing agreement.
3. `data/analytics.yaml`: Plausible is filled in; Umami needs the id of the site.
4. `analytics = "plausible"` in `hugo.toml`, then deploy. `tools/deploy.py` adds the service to the site's security rules by itself.
5. In Plausible, name the goals `Download`, `Search without result` and `Ask`, so that they show.
6. Open the live site in a private window and look for your visit.
