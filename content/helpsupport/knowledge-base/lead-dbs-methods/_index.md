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
# the named tools, as one compact row of links at the end of the page (layouts/_shortcodes/tools.html)
tools:
  - {id: "lead-group", name: "Lead Group", manual: "Lead Group|/manual/lead-group/group-analyses-with-lead-dbs/", papers: "treu2020"}
  - {id: "lead-connectome", name: "Lead Connectome", manual: "Lead Connectome Mapper|/manual/connectomics/lead-mapper/", papers: "horn2014"}
  - {id: "oss-dbs", name: "OSS-DBS", manual: "Calculate VTA and stats|/manual/lead-group/calculate-vta-and-stats/", code: "https://github.com/SFB-ELAINE/OSS-DBSv2", papers: "butenko2020 zimmermann2026"}
  - {id: "lead-tutor", name: "Lead Tutor", manual: "Practice with Lead Tutor|/manual/lead-dbs/self-tutoring-with-lead-tutor/", papers: "madan2025"}
layout: "showcase"
headRender: false
---

<div class="page-intro"><div class="page-intro__text">

Localize electrodes, model stimulation and compare outcomes across patients.

</div></div>

{{< jumps >}}

{{% chapter n="1" %}}
## Individual patients {#single-patients}

{{< capabilities >}}
{{< capability title="Registration and normalization" id="normalization" img="images/renders/cohort-top.jpg"
    manual="Volume registrations|/manual/lead-dbs/step3-volume-registrations/"
    papers="ewert2019 oxenford2024" >}}
Align postoperative scans with preoperative MRI, then refine the fit to [MNI space](/about-the-mni-spaces/) with WarpDrive.
{{< /capability >}}

{{< capability title="Electrode localization" id="localization" img="images/renders/lead-closeup.jpg"
    manual="Reconstruction of electrode trajectories|/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/"
    papers="horn2015 husch2018" >}}
Locate electrodes on postoperative MRI or CT, automatically or by hand.
{{< /capability >}}

{{< capability title="Stimulation modeling" id="stimulation" img="images/renders/pathway-activation.jpg"
    manual="Calculate VTA and stats|/manual/lead-group/calculate-vta-and-stats/"
    papers="butenko2020 zimmermann2026" >}}
Use [OSS-DBS](#oss-dbs) to estimate the electric field, volume of tissue activated and pathway activation for a given stimulation setting.
{{< /capability >}}

{{< capability title="Visualization" id="visualization" img="images/renders/cohort-hero.jpg"
    manual="Visualization|/manual/lead-dbs/step7-visualization/"
    papers="horn2015" >}}
View electrodes, atlases, fiber tracts and stimulation volumes in 2D or 3D.
{{< /capability >}}

{{< capability title="Connectivity" id="connectivity" img="images/renders/stn-tracts.jpg"
    manual="Connectomics|/manual/connectomics/connectomic-analyses/"
    papers="horn2016" >}}
Map connections from the stimulation site using the patient’s own data or a [normative connectome](/helpsupport/knowledge-base/atlasesresources/normative-connectomes/).
{{< /capability >}}

{{< capability title="AC/PC to MNI conversion" id="acpc" link="/helpsupport/knowledge-base/lead-dbs-methods/acpc-to-mni-conversion-2/"
    img="images/renders/head-docs.jpg" focus="Right"
    alt="An electrode with its tip at the origin of three coordinate axes, above a grid"
    papers="horn2017acpc" >}}
Convert surgical coordinates to MNI space or back to AC/PC coordinates.
{{< /capability >}}
{{< /capabilities >}}
{{% /chapter %}}

{{% chapter n="2" %}}
## Group analysis {#groups-of-patients}

Compare patients in a common coordinate space with [Lead Group](#lead-group).

{{< capabilities >}}
{{< capability title="Sweet spot mapping" id="group" img="images/renders/cohort-black.jpg"
    manual="Lead Group|/manual/lead-group/group-analyses-with-lead-dbs/; Sweetspot Explorer|/manual/lead-group/sweetspot-explorer/"
    papers="treu2020 neudorfer2023" >}}
Map stimulation sites associated with better or worse clinical outcomes.
{{< /capability >}}

{{< capability title="Network mapping and fiber filtering" id="network-mapping" link="/helpsupport/knowledge-base/lead-dbs-methods/connectivity-benefit-mapping/"
    img="images/renders/fiber-filtering.jpg" focus="Right"
    manual="Connectomics|/manual/connectomics/connectomic-analyses/"
    papers="horn2017ana neudorfer2023" >}}
Find connections associated with clinical improvement and test predictions in other cohorts.
{{< /capability >}}

{{< capability title="Electrophysiology mapping" id="sem" link="/helpsupport/knowledge-base/lead-dbs-methods/subcortical-electrophysiology-mapping-sem/"
    img="/helpsupport/knowledge-base/lead-dbs-methods/subcortical-electrophysiology-mapping-sem/betaalpha3d.png"
    alt="Beta and alpha peaks within the STN in 3D, with electrode trajectories"
    manual="Lead Group|/manual/lead-group/group-analyses-with-lead-dbs/"
    papers="horn2017hbm" >}}
Combine recordings across patients in a single 3D map.
{{< /capability >}}
{{< /capabilities >}}
{{% /chapter %}}

{{% chapter n="3" %}}
## Operating room {#operating-theatre}

{{< capabilities >}}
{{< capability title="Lead-OR" id="lead-or" link="/about/lead-or/" img="gallery/oxenford2022_fig1.jpg"
    manual="Lead-OR: imaging setup|/manual/lead-or/imaging-setup/"
    papers="oxenford2022" >}}
Display recordings on patient images and model test stimulation in real time with the [SlicerNetstim](https://github.com/netstim/SlicerNetstim) extension for [3D Slicer](https://www.slicer.org/).
{{< /capability >}}
{{< /capabilities >}}
{{% /chapter %}}

{{% chapter n="4" %}}
## Tools {#tools}

{{< tools >}}
{{% /chapter %}}
