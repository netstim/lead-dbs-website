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
# the sections (layouts/_shortcodes/method-scenes.html): the title white, "second" gray under it, and one frame with a cell per method,
# the whole cell one link to its page on this site or its manual chapter; id: the anchor other pages link to. The pictures are one set,
# rendered from real data in one light (docs/home-and-media.md).
sections:
  patients: {id: "single-patients", title: "Single-patient analysis", second: "From the scan to the connections an electrode reaches.", steps: "images/renders/methods-patient", alt: "An electrode in the subthalamic nucleus over an MRI slice, the stimulated tissue around its contacts in coral and the fibers that pass through it"}
  groups: {id: "groups-of-patients", title: "Group analysis", second: "Where and what was stimulated, related to clinical outcomes."}
  tools: {id: "tools", title: "Tools"}
patients:
  - {id: "normalization", name: "Registration and normalization", url: "/manual/lead-dbs/step3-volume-registrations/", text: "Align the scans and fit them to MNI space."}
  - {id: "localization", name: "Electrode localization", url: "/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/", text: "Find the electrode on postoperative MRI or CT."}
  - {id: "stimulation", name: "Stimulation modeling", url: "/manual/lead-group/calculate-vta-and-stats/", text: "Estimate the electric field and the tissue activated."}
  - {id: "connectivity", name: "Connectivity", url: "/manual/connectomics/connectomic-analyses/", text: "Trace the connections that the stimulation reaches."}
groups:
  - {id: "group", name: "Sweet spot mapping", url: "/manual/lead-group/sweetspot-explorer/", text: "Map the stimulation sites associated with better or worse outcomes.", img: "images/renders/methods-group-1.jpg"}
  - {id: "network-mapping", name: "Network mapping and fiber filtering", url: "/helpsupport/knowledge-base/lead-dbs-methods/connectivity-benefit-mapping/", text: "Find the connections associated with improvement and test them in other cohorts.", img: "images/renders/methods-group-2.jpg"}
tools:
  - {id: "lead-or", also: "operating-theatre", name: "Lead-OR", text: "Recordings and test stimulation in the operating room, on the patient’s images.", url: "/about/lead-or/"}
  - {id: "lead-group", name: "Lead Group", text: "Compare patients in a common space.", url: "/manual/lead-group/group-analyses-with-lead-dbs/"}
  - {id: "lead-connectome", name: "Lead Connectome", text: "Connectomes and seed-based connectivity.", url: "/manual/connectomics/lead-mapper/"}
  - {id: "visualization", name: "3D visualization", text: "Leads, atlases, tracts and stimulation volumes.", url: "/manual/lead-dbs/step7-visualization/"}
  - {id: "sem", name: "Electrophysiology mapping", text: "Recordings across patients in one 3D map.", url: "/helpsupport/knowledge-base/lead-dbs-methods/subcortical-electrophysiology-mapping-sem/"}
  - {id: "acpc", name: "AC/PC to MNI conversion", text: "Convert surgical coordinates, both ways.", url: "/helpsupport/knowledge-base/lead-dbs-methods/acpc-to-mni-conversion-2/"}
  - {id: "oss-dbs", name: "OSS-DBS", text: "Electric fields and pathway activation.", url: "https://github.com/SFB-ELAINE/OSS-DBSv2"}
  - {id: "lead-tutor", name: "Lead Tutor", text: "Practice on example patients.", url: "/manual/lead-dbs/self-tutoring-with-lead-tutor/"}
  - {id: "papers", name: "Publications", text: "The papers behind each method.", url: "/about/publications/"}
layout: "showcase"
---

{{< method-scenes key="patients" >}}

{{< method-scenes key="groups" >}}

{{< method-scenes key="tools" >}}
