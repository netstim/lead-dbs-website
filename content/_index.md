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
  title: "Electrode localization"
  text: "Reconstruct electrode trajectories and contacts from postoperative MRI or CT. View one patient or a cohort in 2D or 3D."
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
  title: "Used around the world."
  second: "%s download requests from %s countries since %s."   # the gray sentence; its figures count along with the globe
  studies: "%s published studies"   # the link; the number comes from data/studies.json

# The next version, the last of three under "News and events": promise no release date.
next:
  version: "4.0"
  label: "In development"
  title: "Lead-DBS is moving to Python"
  url: "/news/lead-dbs-in-python/"   # the picture is this post's
  focus: "50% 66%"                   # what stays in view where the picture is cut

# News and events: the next event of data/events.yaml and the latest news.
events:
  title: "News and events"
  # beside an event on site: a photo of an earlier workshop, a file of the page named
  photo: {page: "/helpsupport/workshops", file: "foto_postcard-1030x728.png", crop: "1030x656 Top", focus: "50% 45%"}
  link: {label: "All events", url: "/events/"}

news:
  link: {label: "All news", url: "/news/"}

# The journal covers, as a photograph of the magazines in a row. second: the gray line after the title, with the number of all covers
# (data/covers.yaml).
research:
  title: "Made with Lead-DBS."
  second: "%d journal covers since 2015."
  # the photograph; a new cover needs a new one (docs/home-and-media.md, "The journal covers")
  image: "images/renders/covers-row.webp"
  image_tall: "images/renders/covers-row-tall.webp"
  alt: "Journals with cover art made with Lead-DBS, standing in a row: NeuroImage, Epilepsia, Annals of Neurology, Brain, Neuromodulation and others"
  link_label: "See all covers"

# The quotes beside the globe, one after the other: those of data/quotes.yaml with a place on the home page (home: 1, 2, 3 …).
# The title is only read out by screen readers, the panel is the link.
voices:
  title: "What researchers say"
  link: {label: "All quotes", url: "/about/publications/#all-quotes"}


# Where to get help, beside how to cite Lead-DBS (cite).
# The last words of the page; under them the buttons of the opening (hero).
finish:
  title: "Free and open source."
  second: "Ready for your next study."

# The funders in one sentence (data/funders.yaml); their logos are on About.
funders:
  title: "Supported by"
  link: {label: "Funding", url: "/about/#recognition-and-funding"}

cite:
  title: "Cite Lead-DBS."
  second: "One paper, in every study that uses it."
  # the paper to cite now: its id in data/papers.yaml (the home page shows it as a reference and as BibTeX);
  # every paper to cite is on the page the link leads to
  paper: "neudorfer2023"
  link: {label: "Citation guidance", url: "/about/citing_leaddbs/"}

---
