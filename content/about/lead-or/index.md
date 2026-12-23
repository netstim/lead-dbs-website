---
title: "Lead-OR"
description: "Lead-OR supports research during DBS surgery in 3D Slicer, displaying recordings and modeling test stimulation on patient images in real time."
date: "2023-07-07T18:58:13"
lastmod: "2026-12-23"
weight: 4
# the old site's page on 3D Slicer, which Lead-OR extends
aliases: ["/portfolio-item/3d-slicer/"]
# the picture shown when the page is shared (head.html)
share: "gallery/oxenford2022_fig1.jpg"
---

Lead-OR shows microelectrode recordings and local field potentials on patient images during DBS surgery, and models how test stimulation affects fiber tracts, in real time.

It is an open-source extension for [3D Slicer](https://www.slicer.org/), for research use. Lead-DBS prepares the coregistrations and segmentations it needs.

<div class="btn-row"><a class="btn btn--primary" href="{{< relref "/manual/lead-or/imaging-setup/" >}}">Set up Lead-OR</a><a class="btn btn--secondary" href="https://github.com/netstim/SlicerNetstim">SlicerNetstim on GitHub<span class="ext-mark" aria-hidden="true">↗</span><span class="sr-only"> (another site)</span></a></div>

![A 3D scene of a patient's skull in the stereotactic frame during surgery, with the planned electrode paths leading to small target structures deep in the brain](gallery/oxenford2022_fig1.jpg "The stereotactic frame, the planned trajectories and their targets. Figure 1 of Oxenford et al., eLife 2022 (CC BY 4.0).")

## Videos {#videos}

{{% video-grid %}}
{{< youtube id="lDMc-4L1tTU" title="Lead-OR in action" >}}

{{< youtube id="COd2iOWoykI" title="Lead-OR walkthrough tutorial" >}}
{{% /video-grid %}}

## What to cite

{{< paper oxenford2022 "full" >}}
