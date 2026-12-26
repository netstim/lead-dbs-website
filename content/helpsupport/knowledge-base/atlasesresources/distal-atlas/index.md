---
title: "DISTAL atlas"
description: "DISTAL: a subcortical atlas in MNI space from MRI, histology and structural connectivity. The default atlas of Lead-DBS (Ewert et al. 2018)."
linkTitle: "DISTAL atlas"
date: "2017-08-09T18:24:26"
lastmod: "2026-12-26"
weight: 4
# the picture shown when the page is shared (head.html), on the Atlases page and beside the text: every structure of the left hemisphere but the
# cortex, the striatum and the white matter, rendered from the atlas files (docs/home-and-media.md, "The atlas pictures")
share: "distal-atlas.webp"
keywords: ["DISTAL", "atlas", "subcortex", "STN", "GPi", "thalamus", "VIM", "download DISTAL"]
layout: "showcase"
# As on the FOCUS page: what it is, where it is published, how it comes with Lead-DBS. How it was made is told in the news post.
lead: "**The default subcortical atlas of Lead-DBS.** Built from MRI, histology and structural connectivity in MNI space."
actions:
  - {text: "Download Lead-DBS", page: "/download"}
# beside: the whole text runs down the left, the picture stays beside it
art: {img: "distal-atlas.webp", whole: true, beside: true}
---

## What is DISTAL? {#what-it-is}

DISTAL is a 3D map of the structures that matter most in deep brain stimulation: the subthalamic nucleus (STN), the pallidum, the red nucleus and the nuclei of the thalamus. The STN and the internal pallidum (GPi) are also divided into functional zones.

It was built on the [MNI template](/about-the-mni-spaces/) itself, so it matches the anatomy you see there. [See how it was made](/distal-atlas-methods-summary-data-out-soon/).

## Published in NeuroImage {#publication}

Siobhán Ewert and colleagues, 2018. Please cite this paper when you use DISTAL.

{{< paper ewert2018 "full" >}}

## In Lead-DBS {#download}

DISTAL comes with Lead-DBS, so there is nothing else to install. In the 3D viewer, choose *DISTAL Minimal (Ewert 2017)*, the default, or *DISTAL Nano (Ewert 2017)*. Presets show the DBS targets or the functional zones, and the thalamic nuclei can be named in three nomenclatures.

The files are in `templates/space/MNI152NLin2009bAsym/atlases/` inside the Lead-DBS folder. The current version is 1.1; [see what changed](/distal-atlas-methods-summary-data-out-soon/#change-log).
