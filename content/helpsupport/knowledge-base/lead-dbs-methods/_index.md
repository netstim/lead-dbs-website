---
title: "Methods"
description: "Electrode localization, stimulation modeling, connectivity and group analysis in Lead-DBS."
weight: 3
linkTitle: "Methods"
date: "2017-04-19T16:59:05"
lastmod: "2026-11-12"
keywords: ["what Lead-DBS does", "methods", "tools", "methods and tools", "capabilities", "overview", "Lead tools", "features", "what it does", "electrode localization", "reconstruction", "normalization", "registration", "WarpDrive", "VTA", "volume of tissue activated", "electric field", "OSS-DBS", "sweet spot", "fibre filtering", "fiber filtering", "network mapping", "Lead Group", "group analysis", "Lead Connectome", "Lead Connectome Mapper", "Lead-OR", "Lead Tutor", "SlicerNetstim", "connectome"]
# the picture shown when the page is shared (head.html)
share: "images/renders/cohort-top.jpg"
# the named tools of the Tools table, found by the site search as results of their own
# (layouts/home.searchindex.json); Lead-OR and Lead Tutor have pages of their own
searchEntries:
  - {title: "Lead Group", id: "lead-group", keywords: "Lead Group LeadGroup group analysis cohort tool", description: "Relate electrode placement, stimulation volumes, sweet spots and brain networks to clinical outcomes across patients."}
  - {title: "Lead Connectome", id: "lead-connectome", keywords: "Lead Connectome Mapper connectome tractography diffusion resting-state fMRI tool", description: "Build connectomes from diffusion MRI and resting-state fMRI. Use Lead Connectome Mapper to estimate connectivity from a seed region."}
  - {title: "OSS-DBS", id: "oss-dbs", keywords: "OSS-DBS OSSDBS stimulation modeling electric field VTA pathway activation tool", description: "OSS-DBS v2, developed with the University of Rostock, supports stimulation modeling in Lead-DBS 3.1 onwards; installs on first use."}
# the methods of each section (layouts/_shortcodes/method-scenes.html): the whole of each is one link, to the
# method's page on this site or its manual chapter. id: the anchor other pages link to. img: a render under
# assets/images/renders/ or a figure "gallery/<file>" (credited in its corner). shape: seven, five or six parts of twelve, or full.
# crop: the part of the picture that is shown.
patients:
  - {id: "normalization", name: "Registration and normalization", url: "/manual/lead-dbs/step3-volume-registrations/", img: "images/renders/head-about.jpg", crop: "1880x1440 Right", shape: "seven", text: "Align postoperative scans with preoperative MRI and refine the fit to MNI space."}
  - {id: "localization", name: "Electrode localization", url: "/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/", img: "images/renders/lead-closeup.jpg", shape: "five", text: "Locate electrodes on postoperative MRI or CT, automatically or by hand."}
  - {id: "stimulation", name: "Stimulation modeling", url: "/manual/lead-group/calculate-vta-and-stats/", img: "images/renders/head-features.jpg", crop: "2060x1440 Right, 1640x1093 TopLeft", shape: "five", text: "Estimate the electric field, the tissue activated and the pathways reached."}
  - {id: "connectivity", name: "Connectivity", url: "/manual/connectomics/connectomic-analyses/", img: "images/renders/stn-tracts.jpg", shape: "seven", text: "Map connections with the patient’s own data or a normative connectome."}
groups:
  - {id: "group", name: "Sweet spot mapping", url: "/manual/lead-group/sweetspot-explorer/", img: "images/renders/cohort-black.jpg", shape: "six", text: "Map stimulation sites associated with better or worse clinical outcomes."}
  - {id: "network-mapping", name: "Network mapping and fiber filtering", url: "/helpsupport/knowledge-base/lead-dbs-methods/connectivity-benefit-mapping/", img: "images/renders/fiber-filtering-wide.jpg", shape: "six", text: "Find connections associated with improvement and test them in other cohorts."}
surgery:
  - {id: "lead-or", name: "Lead-OR", url: "/about/lead-or/", img: "gallery/oxenford2022_fig1.jpg", shape: "full", focus: "50% 85%", text: "Show recordings on patient images and model test stimulation in real time."}
# the rows under "Tools" (layouts/_shortcodes/link-rows.html)
tools:
  - {id: "visualization", name: "3D visualization", text: "Leads, atlases, tracts and stimulation volumes", url: "/manual/lead-dbs/step7-visualization/"}
  - {id: "acpc", name: "AC/PC to MNI conversion", text: "Convert surgical coordinates, both ways", url: "/helpsupport/knowledge-base/lead-dbs-methods/acpc-to-mni-conversion-2/"}
  - {id: "sem", name: "Electrophysiology mapping", text: "Recordings across patients in one 3D map", url: "/helpsupport/knowledge-base/lead-dbs-methods/subcortical-electrophysiology-mapping-sem/"}
  - {id: "lead-group", name: "Lead Group", text: "Compare patients in a common space", url: "/manual/lead-group/group-analyses-with-lead-dbs/"}
  - {id: "lead-connectome", name: "Lead Connectome", text: "Connectomes and seed-based connectivity", url: "/manual/connectomics/lead-mapper/"}
  - {id: "oss-dbs", name: "OSS-DBS", text: "Electric fields and pathway activation", url: "https://github.com/SFB-ELAINE/OSS-DBSv2"}
  - {id: "lead-tutor", name: "Lead Tutor", text: "Practice on example patients", url: "/manual/lead-dbs/self-tutoring-with-lead-tutor/"}
layout: "showcase"
# the line under the title, its first words in the ink, and the drawing beside it (layouts/_partials/page-head.html)
lead: "**Localize electrodes, model stimulation** and compare outcomes across patients."
drawing: {name: "electrode", alt: "A DBS electrode with four contacts in its coordinate system, drawn in dots"}
---

## Single-patient analysis {#single-patients}

{{< method-scenes key="patients" >}}

## Group analysis {#groups-of-patients}

{{< method-scenes key="groups" >}}

## In the operating room {#operating-theatre}

{{< method-scenes key="surgery" >}}

## Tools {#tools}

{{< link-rows key="tools" >}}

The papers behind each method are listed under [Publications](/about/publications/).
{.fine-print}
