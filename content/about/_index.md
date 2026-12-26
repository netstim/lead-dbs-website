---
title: "About"
description: "The people, research and funding behind Lead-DBS, with publications and citation guidance."
linkTitle: "About"
date: "2014-06-17T15:06:49"
lastmod: "2026-11-11"
# /hallo-welt/ was the old site's "Welcome to Lead-DBS" post
aliases: ["/hallo-welt/"]
keywords: ["about", "deep brain stimulation", "DBS", "team", "history", "funding", "prize"]
# the picture shown when the page is shared (head.html)
share: "images/renders/stn-tracts.jpg"
# the history (layouts/_shortcodes/milestones.html): a short headline per year, at most one line under it
history:
  - {year: 2012, title: "Work begins at Charité Berlin", text: "[Andrea Kühn’s Movement Disorders Unit](https://neurologie.charite.de/forschung/arbeitsgruppen/bewegungsstoerungen_andrea_kuehn)"}
  - {year: 2015, title: "First paper and Max Rubner Prize", text: "[Horn & Kühn, NeuroImage 2015](https://doi.org/10.1016/j.neuroimage.2014.12.002) · prize of [Stiftung Charité](https://www.stiftung-charite.de/)"}
  - {year: 2016, title: "The project expands beyond Charité", text: "Exploratory Ventures Grant of the [Radcliffe Institute](https://www.radcliffe.harvard.edu/), Harvard"}
  - {year: 2017, title: "Robert Koch Prize of Charité", text: "Essay: [Commercial vs. academic software](/commercial-vs-academic-software/)"}
  - {year: 2019, title: "Lead-DBS v2", text: "[Horn, Li et al., NeuroImage 2019](https://doi.org/10.1016/j.neuroimage.2018.08.068)"}
  - {year: 2023, title: "Lead-DBS v3.0", text: "[Neudorfer et al., NeuroImage 2023](https://doi.org/10.1016/j.neuroimage.2023.119862)"}
  - {year: 2025, title: "Institute for Network Stimulation", text: "Founded at University Hospital Cologne"}
  - {year: "Next", title: "Lead-DBS 4.0", text: "[In development](/download/#lead-dbs-4): written in Python, to run without MATLAB"}
# the last section's rows (layouts/_shortcodes/link-rows.html)
citation:
  - {name: "Cite Lead-DBS", text: "References and a methods template", url: "/about/citing_leaddbs/"}
  - {name: "Publications", text: "Methods papers, journal covers and quotes", url: "/about/publications/"}
  - {name: "Dependencies", text: "Open-source tools and their citations", url: "/about/lead-dbs-dependencies/"}
layout: "hub"
# the line under the title, its first words in the ink (layouts/_partials/page-head.html)
lead: "**Lead-DBS is free, open-source software for deep brain stimulation research.** Work on it began in Berlin in 2012; today it is coordinated from Cologne."
---
{{< studies-chart >}}**published studies have used Lead-DBS** to locate electrodes on brain scans and relate the networks they stimulate to outcomes in Parkinson’s disease, dystonia and other disorders.{{< /studies-chart >}}

## History {#history}

{{< milestones key="history" >}}

## People {#people}

The [Institute for Network Stimulation](https://www.netstim.org) in Cologne, founded by Andreas Horn, coordinates development. Core developers past and present:

{{< people group="core" >}}

{{< button href="/about/team/" >}}All contributors{{< /button >}}

## Funding {#recognition-and-funding}

{{< funders >}}

## Citation {#citation}

{{< link-rows key="citation" >}}
