---
# /usage/ (the usage statistics) was taken off the site for now; it forwards here.
aliases: ["/usage/"]
# The home page. Every text and list on it is set here; the layout is layouts/home.html.
# Version, date, requirements and license come from data/release.yaml, events from data/events.yaml.
# Pictures are file names in assets/images/renders/ (replace a file there, or change a name here).
# Sections take the height of their content: a longer text simply makes its section taller.
title: "Lead-DBS"
description: "Lead-DBS is an open-source toolbox that localizes deep brain stimulation electrodes on MRI and CT and maps their effects on brain networks."
date: "2014-06-17T12:22:42"
lastmod: "2026-11-12"
# The opening and the four things Lead-DBS does, each with a scene of one drawing that moves on as the page scrolls
# (layouts/_partials/home-story.html, assets/js/story.js). Its words are `hero`, `localize` and `features` below.
hero:
  title: "Open-source DBS imaging toolbox"
  # its first words, in bold here, stand in the ink
  lead: "**Locate electrodes,** model stimulation and map brain connections."
  primary: {label: "Download Lead-DBS"}
  # the second action is for newcomers; what they need first is on its first page
  secondary: {label: "Read the manual", url: "/manual/"}

localize:
  title: "Electrode localization from MRI and CT"
  text: "Reconstruct electrode trajectories and contacts from postoperative scans. View one patient or a cohort in 2D or 3D."
  link: {label: "Walkthrough videos", url: "/helpsupport/knowledge-base/walkthrough-videos/"}

# The three things it does besides localization: each leads to its part of Methods (anchor: an id on that page),
# the last to its top ("more"). image: the still that shows where the drawing cannot run.
features:
  more: {label: "All methods", url: "/helpsupport/knowledge-base/lead-dbs-methods/"}
  cards:
    - title: "Stimulation modeling"
      text: "Estimate the electric field and which tissues and pathways a stimulation setting activates."
      anchor: "stimulation"
      image: "pathway-activation.jpg"
    - title: "Connectivity analysis"
      text: "Map connections from stimulation sites to other brain regions."
      anchor: "connectivity"
      image: "stn-tracts.jpg"
    - title: "Group analysis"
      text: "Relate electrode placement to clinical outcomes across patients."
      anchor: "groups-of-patients"
      image: "cohort-top.jpg"

# Lead-DBS around the world (the globe; figures from data/downloads.json, see docs/home-and-media.md, "Download figures").
worldwide:
  title: "Around the world"

# The next version, one of the three panels under "News and events": promise no release date.
next:
  version: "4.0"
  label: "In development"
  title: "The Python version will run without MATLAB"
  url: "/download/#lead-dbs-4"

# News and events: the next event of data/events.yaml and the latest news.
events:
  title: "News and events"
  link: {label: "All events", url: "/events/"}

news:
  link: {label: "All news", url: "/news/"}

# The shelf of journal covers: those of data/covers.yaml in order. first: the one that stands in the middle at first, counted from the newest.
research:
  title: "Made with Lead-DBS"
  label: "Journal covers made with Lead-DBS"
  first: 8
  link_label: "Open the gallery"

# The quotes beside the globe, one after the other: those of data/quotes.yaml with a place on the home page (home: 1, 2, 3, 4).
# The title is only read out by screen readers, the panel is the link.
voices:
  title: "What researchers say"
  link: {label: "All quotes", url: "/about/publications/#all-quotes"}


# Where to get help, beside how to cite Lead-DBS (cite).
help:
  title: "Support"
  links:
    - {name: "Common questions", url: "/manual/common-questions/"}
    - {name: "Ask a question", url: "/helpsupport/ask/"}
    - {name: "Report a bug", url: "https://github.com/netstim/leaddbs/issues"}

# The funders, in one row (data/funders.yaml).
funders:
  title: "Supported by"

cite:
  title: "Cite Lead-DBS"
  # the paper to cite now: its id in data/papers.yaml (the home page shows it as a reference and as BibTeX);
  # every paper to cite is on the page the link leads to
  paper: "neudorfer2023"
  link: {label: "Citation guidance", url: "/about/citing_leaddbs/"}

---
