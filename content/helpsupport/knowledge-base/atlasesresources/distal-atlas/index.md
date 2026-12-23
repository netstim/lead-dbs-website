---
title: "DISTAL atlas"
description: "The DISTAL atlas (Ewert et al. 2018): a subcortical atlas in MNI space built from multimodal MRI, histology and structural connectivity."
linkTitle: "DISTAL atlas"
date: "2017-08-09T18:24:26"
lastmod: "2026-12-23"
weight: 4
# the picture shown when the page is shared (head.html)
share: "images/renders/lead-closeup.jpg"
---

DISTAL is the default subcortical atlas of Lead-DBS. It combines multimodal MRI, histology and structural connectivity in MNI space.

<div class="btn-row"><a class="btn btn--primary" href="{{< relref `/download/` >}}">Download Lead-DBS</a><a class="btn btn--secondary" href="https://doi.org/10.1016/j.neuroimage.2017.05.015">Read the paper<span class="ext-mark" aria-hidden="true">↗</span><span class="sr-only"> (another site)</span></a></div>

![The final DISTAL atlas in 3D with labeled structures and a DBS electrode](distal_fig_9-1030x501.png "Red labels: drawn on the MNI template. Black: from histology. Blue: functional zones of the STN and GPi, from connectivity.")

## How to get it {#download}

It comes with Lead-DBS. Choose *DISTAL Minimal (Ewert 2017)*, the default, or *DISTAL Nano (Ewert 2017)* from the atlas list in the 3D viewer. Presets show DBS structures or functional zones of the STN and GPi, and thalamic nuclei can be named in three nomenclatures.

The files are in `templates/space/MNI152NLin2009bAsym/atlases/` inside the Lead-DBS folder.

## How it was built

The published atlases the team compared did not align precisely with the STN on the [ICBM 2009b template](/about-the-mni-spaces/), so DISTAL was built on the template itself:

1. The STN, red nucleus and pallidum were segmented on four MRI contrasts of the template.
2. A histological atlas was warped to the template, with these nuclei as anchor points, to add the other structures.
3. The STN and GPi were divided into functional zones by their structural connectivity.

<details class="more">
<summary>Why atlas alignment matters</summary>

In 2012, the Lead-DBS team began [collecting subcortical atlases](/helpsupport/knowledge-base/atlasesresources/atlases-2/) including ATAG, which [was made freely available](https://www.nitrc.org/projects/atag) by the Forstmann group in Amsterdam.

{{% row %}}
{{% col "2/3" %}}
![Panels of the STN region on the MNI template, each overlaid with a different published STN atlas](distal_fig_1-768x1030.png)

{{% /col %}}
{{% col "1/3" %}}
*The upper left panel shows the hypointense region of the STN on the [ICBM 2009b MNI template](/about-the-mni-spaces/). The next panel enlarges it. The remaining panels overlay published STN atlases. A mismatch of a few millimeters can change the anatomical interpretation of an electrode position.*

{{% /col %}}
{{% /row %}}
When scan quality permits, part of the STN appears as a hypointense region on the patient’s MRI. Nonlinear registration with ANTs, FSL or SPM can align that region with the template.

> Even a perfect patient-to-template registration cannot correct a mismatch between the atlas and the template.

![Diagram of how a misregistered atlas leads to a wrong electrode placement model, in four steps](misplacement-1030x366.png)

</details>

<details class="more">
<summary>Three construction stages, with figures from the paper</summary>

### Stage 1: A multimodal region-growing algorithm applied to MNI templates
A region-growing algorithm combined T1, T2, PD and T2rlx contrasts to generate probability maps. These maps guided manual segmentation of the STN, red nucleus and internal and external pallidum on the template.

{{% row %}}
{{% col "1/3" %}}
*The four manually segmented structures served as anchors for aligning histology with the template.*

{{% /col %}}
{{% col "2/3" %}}
![Manual segmentations of pallidum, STN and red nucleus on the MNI template, in 3D and on T1 and T2 slices](distal_fig_3-1030x624.png)

{{% /col %}}
{{% /row %}}
### Stage 2: Precise co-registration of histology, using Stage 1 as additional anchor points
Mallar Chakravarty (Douglas Institute) and Louis Collins (MNI) provided a histological atlas for the remaining structures. The four segmentations from stage 1 served as anchors in a nonlinear warp from pseudo-MRI to the template.

{{% row %}}
{{% col "2/3" %}}
![Comparison of histology-to-template warps without and with template-based anchor structures](distal_fig_4-1030x804.png)

{{% /col %}}
{{% col "1/3" %}}
*Both warps use multiple contrasts. The warp on the right also uses binary segmentations of the STN, RN, GPi and GPe on both histology and template. These anchors improve alignment of the nuclei and neighboring structures.*

{{% /col %}}
{{% /row %}}

{{% row %}}
{{% col "1/3" %}}
*The STN from histology aligns more closely with the hypointense region of the template when the warp uses anatomical anchors (bottom) than without them (top).*

{{% /col %}}
{{% col "2/3" %}}
![STN warped from histology onto the template in three views, without (top) and with (bottom) anchor points](distal_fig_5-1023x1030.png)

{{% /col %}}
{{% /row %}}
### Stage 3: Further parcellation of core DBS targets by means of structural connectivity
Structural connectivity defines sensorimotor, associative and limbic regions of the STN. To subdivide the GPi, the team used its efferent projections to functional zones of the thalamus defined in the [Behrens 2003](https://www.ncbi.nlm.nih.gov/pubmed/12808459) study.

{{% row %}}
{{% col "2/3" %}}
![Connectivity-based parcellation of the STN into sensorimotor, associative and limbic zones](distal_fig_6-1030x728.png)

{{% /col %}}
{{% col "1/3" %}}
*Cortical connections define sensorimotor, associative prefrontal and limbic zones in the STN. Data from healthy participants and patients with Parkinson’s disease yielded similar results, consistent with work by [Accolla et al.](https://onlinelibrary.wiley.com/doi/10.1002/hbm.22533/full) and [Lambert et al.](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3315017/) in humans and [Haynes & Haber](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3755746/) in animal models.*

{{% /col %}}
{{% /row %}}

{{% row %}}
{{% col "1/3" %}}
*Using the Oxford thalamic connectivity atlas for seed regions divided the GPi into seven functional zones. The posteroventral third corresponds to its sensorimotor zone ([Cif et al.](https://www.ncbi.nlm.nih.gov/pubmed/22339165), [Tisch et al.](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC2095629/)).*

{{% /col %}}
{{% col "2/3" %}}
![Connectivity-based parcellation of the GPi into functional zones, in 3D and on a slice](distal_fig_7-1030x343.png)

{{% /col %}}
{{% /row %}}
### Summary

{{% row %}}
{{% col "2/3" %}}
![Methods summary: the three stages of building the DISTAL atlas, with axial, coronal and sagittal results](distal_fig_8-996x1030.png)

{{% /col %}}
{{% col "1/3" %}}
*Manual segmentation defined the core nuclei. These anchored the registration of histology. Structural connectivity then defined functional subdivisions of the STN and GPi.*

{{% /col %}}
{{% /row %}}

</details>

<details class="more">
<summary>DISTAL in the 3D viewer (video, 2017)</summary>

{{% row %}}
{{% col "1/3" %}}
![Lead-DBS atlas control window listing DISTAL structures and nomenclature options](Screen-Shot-2017-08-09-at-4.35.26-PM-643x1030.png)

{{% /col %}}
{{% col "3/5" %}}
*The atlas control window lists three sets of names and abbreviations for thalamic nuclei. In the 3D viewer, select “DBS relevant structures” or switch between solid structures and functional subdivisions of the STN and GPi.*

{{% /col %}}
{{% /row %}}
{{< vimeo id="228993216" title="The DISTAL atlas in the Lead-DBS 3D viewer (2017)" >}}

{{% row %}}
{{% col "2/3" %}}
*The [paper](https://doi.org/10.1016/j.neuroimage.2017.05.015) compares DISTAL, BGHAT and ATAG segmentations with manual segmentations of the STN and GPi.*

{{% /col %}}
{{% col "1/3" %}}
![Atlas-based STN and GPi segmentations from DISTAL, BGHAT and ATAG compared with manual segmentations](distal_fig_10-531x1030.png)

{{% /col %}}
{{% /row %}}

</details>

## What to cite

{{< paper ewert2018 "full" >}}

## Versions {#change-log}

- **1.1**, 5 February 2018: improved registration of left-hemispheric histology, symmetrized functional parcellations of the STN and GPi subregions.
- **1.0**, 9 September 2017: first release.

<details class="more">
<summary>How the atlas in Lead-DBS differs from the paper</summary>

- The first author repeated the core segmentations and connectivity-based parcellations with similar results.
- Histology was registered to the templates iteratively, generating new pseudo-MRIs from each warp until it
  settled, and with the PD-weighted template as a fourth spectrum.
- This was done for the left hemisphere; the right one was warped from it with the nonlinear left-to-right
  warp that Lead-DBS provides.

</details>

[Request the version described in the paper](/contact/).
