---
title: "About"
description: "Who develops Lead-DBS, its history, recognition and funding, and where to find its papers and how to cite it."
linkTitle: "About"
date: "2014-06-17T15:06:49"
lastmod: "2026-11-11"
# /hallo-welt/ was the old site's "Welcome to Lead-DBS" post
aliases: ["/hallo-welt/"]
keywords: ["about", "deep brain stimulation", "DBS", "team", "history", "funding", "prize"]
# the picture shown when the page is shared (head.html)
share: "images/renders/head-about.jpg"
# "Related" at the end of the page (layouts/_partials/next-steps.html)
next:
  - {page: "/about/citing_leaddbs/"}
  - {page: "/download/"}
  - {page: "/helpsupport/first-steps/"}
# the history rail (layouts/_shortcodes/milestones.html): a short headline per year, at most one line under it
history:
  - {year: 2012, title: "Work begins at Charité Berlin", text: "In Andrea Kühn’s Movement Disorders Unit"}
  - {year: 2015, title: "The first paper, and the Max Rubner Prize", text: "[Horn & Kühn, NeuroImage 2015](https://doi.org/10.1016/j.neuroimage.2014.12.002) · prize of [Stiftung Charité](https://www.stiftung-charite.de/)"}
  - {year: 2016, title: "Researchers from other institutions join", text: "Exploratory Ventures Grant of the [Radcliffe Institute](https://www.radcliffe.harvard.edu/), Harvard"}
  - {year: 2017, title: "Robert Koch Prize of Charité", text: "Essay: [Commercial vs. academic software](/commercial-vs-academic-software/)"}
  - {year: 2019, title: "Lead-DBS v2", text: "[Horn, Li et al., NeuroImage 2019](https://doi.org/10.1016/j.neuroimage.2018.08.068) · coordinated by Andreas Horn’s lab"}
  - {year: 2023, title: "Lead-DBS v3.0", text: "[Neudorfer et al., NeuroImage 2023](https://doi.org/10.1016/j.neuroimage.2023.119862)"}
  - {year: 2025, title: "The lab becomes the Institute for Network Stimulation", text: "University Hospital Cologne"}
layout: "hub"
---
<div class="page-intro"><div class="page-intro__text">

Lead-DBS is a free, open-source MATLAB toolbox for deep brain stimulation (DBS) imaging.

</div></div>

{{< resource-index menu="about" style="cards" >}}

## Deep brain stimulation {#deep-brain-stimulation}

{{% row %}}
{{% col "1/2" %}}
Electrodes implanted in deep brain structures deliver continuous electrical stimulation, mainly in
Parkinson’s disease, essential tremor, and dystonia, and more rarely in conditions such as depression or
Alzheimer’s disease. Lead-DBS helps researchers study how electrode placement and engagement of brain
networks relate to stimulation effects.
{{% /col %}}
{{% col "1/2" %}}
![Atlas structures and a DBS electrode in 3D over a histological section](LEAD_Scene-1030x541.jpg)
{{% /col %}}
{{% /row %}}

## History, recognition and funding {#history}

<span id="recognition-and-funding"></span>

{{% row %}}
{{% col "1/2" %}}
Lead-DBS was first developed at the [Movement Disorders Unit of Andrea Kühn](https://neurologie.charite.de/forschung/arbeitsgruppen/bewegungsstoerungen_andrea_kuehn), Department of Neurology, Charité – University Medicine, Berlin. Since 2019, the [Network Stimulation Laboratory of Andreas Horn](https://www.netstim.org) has coordinated development.

Lead-DBS has been funded by a [six-year grant of the German Research Foundation (DFG)](https://gepris.dfg.de/gepris/projekt/410169619?context=projekt&task=showDetail&id=410169619&)
and supported by the Berlin Institute of Health, KFO 247, Stiftung Charité and the Prof. Dr. Klaus
Thiemann Foundation.
{{% /col %}}
{{% col "1/2" %}}
{{< milestones key="history" >}}
{{% /col %}}
{{% /row %}}
