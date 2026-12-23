---
title: "DBS network mapping"
description: "DBS network mapping: relate the connectivity of stimulation sites, estimated with normative connectomes, to clinical outcome."
date: "2018-02-09T11:48:05"
lastmod: "2026-11-11"
weight: 1
# the picture shown when the page is shared (head.html)
share: "maps-1030x440.png"
keywords: ["network mapping", "connectivity benefit mapping", "CBM", "R-map", "normative connectome", "fibre filtering", "outcome prediction"]
---

DBS network mapping compares the connections of stimulation sites with clinical outcomes. Researchers can estimate these connections using [normative connectomes](/helpsupport/knowledge-base/atlasesresources/normative-connectomes/).

## Use it in Lead-DBS

Estimate stimulation volumes in Lead-DBS, map their connections with Lead Connectome Mapper and compare the maps with outcomes in Lead Group. See [Connectomics](/manual/connectomics/connectomic-analyses/)
and [Lead Group](/manual/lead-group/group-analyses-with-lead-dbs/).

## What to cite

{{< paper horn2017ana "full" >}}

See the *Nature Reviews Neurology* editorial by [Ridler 2017, “Parkinson disease: deep brain stimulation — making the right connections”](https://www.nature.com/articles/nrneurol.2017.91).

## How it works {#the-concept}

![Steps of DBS network mapping, from postoperative imaging to connectivity maps](methods-1030x357.png "Fig. 1. Postoperative scans (A) reveal electrode positions (B), which help estimate the stimulation volume (C). Normative connectomes provide estimates of functional (D) and structural (E) connectivity.")

The resulting map identifies connections associated with clinical improvement. Researchers can test how well it predicts outcomes in a separate cohort.

<details class="more more--wide">
<summary>The method step by step, from the 2017 paper</summary>

![Functional connectivity profiles of the DBS sites of 12 patients on cortical surfaces](cbm1-1030x676.png "Fig. 2. Functional connectivity profiles in 12 patients with Parkinson’s disease. All electrodes were implanted in the STN, but the profiles vary slightly.")

![The same connectivity profiles with a voxel in M1 marked](cbm2-1030x679.png "Fig. 3. Connectivity between the marked voxel in M1 and DBS sites is negative in most patients (cool colors) and positive in others (warm colors).")

![Connectivity maps combined with clinical improvement, and the predictions they make](maps-1030x440.png "Fig. 4. Of the three maps in [Horn et al. 2017](https://doi.org/10.1002/ana.24974), the R-map relates connectivity to percentage improvement in UPDRS-III scores. Warm colors indicate a positive correlation and cool colors a negative one.")

To predict outcomes in a separate cohort, the authors measured the similarity between each patient’s connectivity profile (Figs. 2–3) and the group map using spatial correlation (Fig. 4, right).

> The three types of maps may be created using ea_Rmap, ea_Amap and ea_Cmap code included in Lead-DBS.

![Maps from the Berlin cohort predicting improvement in the Würzburg cohort, for functional and structural connectivity](crosspredict-970x1030.png "Fig. 5. A map derived from the Berlin cohort predicted outcomes in the Würzburg cohort.")

![Active contacts in the STN, a connectivity map on the cortex, and fiber tracts](figure_1-1030x350.png "Fig. 6. STN stimulation in Parkinson’s disease. Active contacts from two cohorts in MNI space (A), the resting-state fMRI R-map for percentage improvement in UPDRS-III scores (B) and fiber tracts associated with greater (red), intermediate (yellow) or lesser (blue) improvement (C).")

### Normative or individualized connectivity

Patient-specific connectomes can also supply connectivity estimates. The authors proposed studying whether these maps might inform DBS programming and surgery, pending prospective validation. Connectivity profiles may also help identify targets for noninvasive stimulation (see [Fox et al. 2014, PNAS](https://doi.org/10.1073/pnas.1405003111)).

</details>

## Related approaches

Related methods identify networks associated with symptoms caused by brain lesions, including stroke. They
have also been applied to transcranial magnetic stimulation (TMS).

<details class="more">
<summary>Show the studies</summary>

> - Darby, R. R., Horn, A., Cushman, F., & Fox, M. D. (2018). Lesion network localization of criminal behavior. *Proceedings of the National Academy of Sciences of the United States of America*, *115*(3), 601–606. [doi:10.1073/pnas.1706587115](https://doi.org/10.1073/pnas.1706587115)
> - Boes, A. D., Prasad, S., Liu, H., Liu, Q., Pascual-Leone, A., Caviness, V. S., Jr, & Fox, M. D. (2015). Network localization of neurological symptoms from focal brain lesions. *Brain : a Journal of Neurology*, *138*(10), 3061–3075. [doi:10.1093/brain/awv228](https://doi.org/10.1093/brain/awv228)
> - Darby, R., Laganiere, S., Pascual-Leone, A., Prasad, S., & Fox, M. D. (2016). Finding the imposter: brain connectivity of lesions causing delusional misidentifications. *Brain : a Journal of Neurology*, 1–11. [doi:10.1093/brain/aww288](https://doi.org/10.1093/brain/aww288)
> - Fischer, D. B., Boes, A. D., Demertzi, A., Evrard, H. C., Laureys, S., Edlow, B. L., et al. (2016). A human brain network derived from coma-causing brainstem lesions. *Neurology*, 10.1212/WNL.0000000000003404–9. [doi:10.1212/WNL.0000000000003404](https://doi.org/10.1212/WNL.0000000000003404)
> - Laganiere, S., Boes, A. D., & Fox, M. D. (2016). Network localization of hemichorea-hemiballismus. *Neurology*, *86*(23), 2187–2195. [doi:10.1212/WNL.0000000000002741](https://doi.org/10.1212/WNL.0000000000002741)
> - Fasano, A., Laganiere, S. E., Lam, S., & Fox, M. D. (2017). Lesions causing freezing of gait localize to a cerebellar functional network. *Annals of Neurology*, *81*(1), 129–141. [doi:10.1002/ana.24845](https://doi.org/10.1002/ana.24845)

Applied to TMS:

> - Weigand, A., Horn, A., Caballero, R., Cooke, D., Stern, A. P., Taylor, S. F., et al. (2017). Prospective validation that subgenual connectivity predicts antidepressant efficacy of transcranial magnetic stimulation sites. *Biological Psychiatry*. [doi:10.1016/j.biopsych.2017.10.028](https://doi.org/10.1016/j.biopsych.2017.10.028)

</details>
