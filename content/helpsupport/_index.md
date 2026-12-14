---
title: "Docs"
description: "The Lead-DBS documentation and where to get help: first steps, the manual, Lead Tutor, walkthrough videos, the user Slack and bug reports."
linkTitle: "Docs"
date: "2017-01-04T21:27:30"
lastmod: "2026-11-12"
weight: 1
aliases: ["/helpsupport/knowledge-base/"]
keywords: ["help", "support", "documentation", "docs", "manual", "faq", "tutorial", "tutorials", "learn", "getting started", "question", "forum", "contact"]
# the picture shown when the page is shared (head.html)
share: "images/renders/head-about.jpg"
# a hub page: its sections use the full width, no sidebar
# the cards of each section (layouts/_shortcodes/link-rows.html, style "cards"), each with one short line;
# "Start here" with a picture each (img: a file under assets/, or one of the linked page's files) and leaves out
# the manual, which has its own section.
learn:
  - {name: "First steps", text: "From download to your first electrode localization", url: "/helpsupport/first-steps/", img: "images/renders/cohort-front.jpg"}
  - {name: "Lead Tutor", text: "10 patients with expert localizations to practice on", url: "/helpsupport/learn-lead-dbs-yourself/", img: "Screenshot-2025-02-28-at-11.14.43-AM.png"}
  - {name: "Walkthrough videos", text: "A refresher course, BIDS and the explorers", url: "/helpsupport/knowledge-base/walkthrough-videos/", img: "video-xobhQDgtVfs.jpg"}
manual:
  - {name: "Installation", text: "Requirements, setup and keeping it up to date", url: "/manual/installation/"}
  - {name: "One patient, step by step", text: "Import, register, normalize, reconstruct", url: "/manual/lead-dbs/step0-overview/"}
  - {name: "Registration and normalization", text: "Align the images and bring them to MNI space", url: "/manual/lead-dbs/step3-volume-registrations/"}
  - {name: "Electrode reconstruction", text: "Find the leads on postoperative MRI or CT", url: "/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/"}
  - {name: "Group analyses", text: "Compare placement and outcomes across patients", url: "/manual/lead-group/group-analyses-with-lead-dbs/"}
  - {name: "Connectomics", text: "Structural and functional connectivity of stimulation sites", url: "/manual/connectomics/connectomic-analyses/"}
help:
  - {name: "User Slack", text: "Ask other users and the developers", url: "/helpsupport/slack-user-channel/"}
  - {name: "Troubleshooting", text: "Known problems and their fixes", url: "/manual/appendix/troubleshooting-specific-help/"}
  - {name: "Bug reports", text: "With your version, system and the full error", url: "https://github.com/netstim/leaddbs/issues"}
  - {name: "Contact", text: "Email the team about everything else", url: "/contact/"}
# "Related" at the end of the page (layouts/_partials/next-steps.html)
next:
  - {page: "/events/"}
  - {page: "/develop/"}
layout: "hub"
# the documentation entry opens with its title and the task, without the group's render
headRender: false
---

<div class="page-intro"><div class="page-intro__text">

Install Lead-DBS and follow your first analysis.

</div>
<p class="page-intro__actions"><a class="btn btn--primary" href="{{< relref "/manual/" >}}">Open the manual</a><a class="btn btn--secondary" href="{{< relref "/helpsupport/first-steps/" >}}">First steps</a></p>
</div>

{{% hub-section %}}
## Start here {#learn}

{{< link-rows key="learn" style="cards" >}}
{{% /hub-section %}}

{{% hub-section %}}
## Manual {#manual}

{{< link-rows key="manual" style="cards" >}}
{{% /hub-section %}}

{{% hub-section %}}
## Get help {#get-help}

{{< link-rows key="help" style="cards" >}}
{{% /hub-section %}}
