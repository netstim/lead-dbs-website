---
title: "Subcortical electrophysiology mapping"
linkTitle: "Subcortical electrophysiology mapping"
description: "Pool recordings from DBS electrodes across patients and map them onto anatomical space."
date: "2017-04-08T21:01:20"
lastmod: "2026-11-11"
# The news post of 2017 that explained the method on an example is now the section #worked-example.
weight: 2
# the picture shown when the page is shared (head.html)
share: "betaalpha3d.png"
---

Subcortical electrophysiology mapping (SEM) combines DBS recordings across patients to map signals such as beta power in the subthalamic nucleus (STN) in 3D.

![Methods summary in four panels: images in standard space, electrode localization, recordings per contact, interpolated map](fig_1.png)

*Postoperative scans are transformed to standard space (A) and electrodes localized for each patient (B). Assigning beta power to the midpoint of each contact pair (C) produces a 3D point cloud. Scattered interpolation estimates beta power across the sampled region (D).*

## Use it in Lead-DBS

Run SEM in [Lead Group](/manual/lead-group/group-analyses-with-lead-dbs/), the group analysis module.

## What to cite

The method was first applied to beta power recorded in the subthalamic nucleus:

{{< paper horn2017hbm "full" >}}

{{< paper accolla2017 "full" >}}

## Studies that used it

The main findings were reproduced and extended by two other labs, and the method was applied to the
pallidum and to recordings during movement.

<details class="more">
<summary>Show the studies</summary>

> van Wijk BCM, Pogosyan A, Hariz MI, Akram H, Foltynie T, Limousin P, Horn A, Ewert S, Brown P, Litvak V (2017). Localization of beta and high-frequency oscillations within the subthalamic nucleus region. NeuroImage: Clinical. [PubMed](https://www.ncbi.nlm.nih.gov/pubmed/28794978)

> Geng, X., Xu, X., Horn, A., Li, N., Ling, Z., Brown, P., & Wang, S. (2018). Intra-operative characterisation of subthalamic oscillations in Parkinson’s disease. *Clinical Neurophysiology*, *0*(0). [Link](https://www.clinph-journal.com/article/S1388-2457(18)30105-6/fulltext)

Neumann and colleagues mapped theta oscillations in the internal pallidum.

> Neumann, W.-J., Horn, A., Ewert, S., Huebl, J., Brücke, C., Slentz, C., et al. (2017). A localized pallidal physiomarker in cervical dystonia. *Annals of Neurology*. [doi:10.1002/ana.25095](https://doi.org/10.1002/ana.25095)

Lofredi and colleagues mapped signals recorded during movement.

> Lofredi, R., Neumann, W.-J., Bock, A., Horn, A., Huebl, J., Siegert, S., et al. (2018). Dopamine-dependent scaling of subthalamic gamma bursts with movement velocity in patients with Parkinson’s disease. eLife, 7, e31895. [eLife](https://elifesciences.org/articles/31895)

</details>

## Mapping other measures

The same mapping works for any measure known per patient, electrode or contact: behavioral or clinical
scores, task signals, demographics or the treating center. Studies have mapped clinical outcome this way,
some of them with modeled stimulation volumes.

<details class="more">
<summary>Show the studies that mapped clinical outcome</summary>

> Butson, C. R., Cooper, S. E., Henderson, J. M., Wolgamuth, B., & McIntyre, C. C. (2011). Probabilistic analysis of activation volumes generated during deep brain stimulation. *NeuroImage*, *54*(3), 2096–2104. [doi:10.1016/j.neuroimage.2010.10.059](https://doi.org/10.1016/j.neuroimage.2010.10.059)
>
> Schönecker, T., Gruber, D., Kivi, A., Müller, B., Lobsien, E., Schneider, G.-H., et al. (2015). Postoperative MRI localisation of electrodes and clinical efficacy of pallidal deep brain stimulation in cervical dystonia. *Journal of Neurology, Neurosurgery, and Psychiatry*, *86*(8), 833–839. [doi:10.1136/jnnp-2014-308159](https://doi.org/10.1136/jnnp-2014-308159)
>
> Maks, C. B., Butson, C. R., Walter, B. L., Vitek, J. L., & McIntyre, C. C. (2009). Deep brain stimulation activation volumes and their association with neurophysiological mapping and therapeutic outcomes. *Journal of Neurology, Neurosurgery, and Psychiatry*, *80*(6), 659–666. [doi:10.1136/jnnp.2007.126219](https://doi.org/10.1136/jnnp.2007.126219)
>
> Nowinski, W. L., Belov, D., Pollak, P., & Benabid, A.-L. (2005). Statistical analysis of 168 bilateral subthalamic nucleus implantations by means of the probabilistic functional atlas. *Neurosurgery*, *57*(4 Suppl), 319–30– discussion 319–30. [PubMed](https://www.ncbi.nlm.nih.gov/pubmed/16234681)
>
> Garcia-Garcia, D., Guridi, J., Toledo, J. B., Alegre, M., Obeso, J. A., & Rodríguez-Oroz, M. C. (2016). Stimulation sites in the subthalamic nucleus and clinical improvement in Parkinson’s disease: a new approach for active contact localization. *Journal of Neurosurgery*, 1–12. [PubMed](https://www.ncbi.nlm.nih.gov/pubmed/26848922)
>
> Welter, M.-L., Schüpbach, M., Czernecki, V., Karachi, C., Fernandez-Vidal, S., Golmard, J.-L., et al. (2014). Optimal target localization for subthalamic stimulation in patients with Parkinson disease. *Neurology*, *82*(15), 1352–1361. [doi:10.1212/WNL.0000000000000315](https://doi.org/10.1212/WNL.0000000000000315)
>
> Eisenstein, S. A., Koller, J. M., Black, K. D., Campbell, M. C., Lugar, H. M., Ushe, M., et al. (2014). Functional anatomy of subthalamic nucleus stimulation in Parkinson disease. *Annals of Neurology*, *76*(2), 279–295. [doi:10.1002/ana.24204](https://doi.org/10.1002/ana.24204)

</details>

## A worked example: beta and alpha power in the STN {#worked-example}

From the study [Toward an electrophysiological “sweet spot” for deep brain stimulation in the subthalamic nucleus](https://doi.org/10.1002/hbm.23594) (*Human Brain Mapping*, 2017): in recordings from 54 patients with Parkinson’s disease, beta power was highest in the dorsolateral (motor) part of the STN, alpha power in a more ventromedial part. The resulting beta atlas comes with Lead-DBS.

<details class="more more--wide">
<summary>Read the worked example: question, methods, results</summary>

In Parkinson’s disease, beta activity correlates with motor symptoms such as bradykinesia. Elevated beta activity falls with levodopa [[Geng et al., 2017](https://www.sciencedirect.com/science/article/pii/S096999611630287X); [Kühn et al., 2006a](https://www.ncbi.nlm.nih.gov/pubmed/16364953), [2006b](https://www.ncbi.nlm.nih.gov/pubmed/16623853), [2009](https://www.ncbi.nlm.nih.gov/pubmed/19070616)] and during DBS [[Eusebio et al., 2011](https://www.ncbi.nlm.nih.gov/pubmed/20935326); [Kühn et al., 2008](https://www.ncbi.nlm.nih.gov/pubmed/18550758)] in parallel with improvement of motor symptoms.

A typical four-contact electrode provides three bipolar recording channels per hemisphere. Pooling recordings across patients lets researchers sample a wider area of the subcortex.

### The question

The team at Charité Berlin tested the precision of electrode localization from MRI and CT.

> Could we record an electrophysiological signature in multiple patients, map the recording sites onto (standardized) anatomical space and map out a spatial profile of an electrophysiological signal?

The method has been applied to signals recorded at rest and during tasks. The [first study was published in 2017](https://onlinelibrary.wiley.com/doi/10.1002/hbm.23594/full).

### Methods

- Local field potentials (LFPs) were recorded from six channels in each of 54 patients with Parkinson’s disease. Alpha and beta power were calculated from each signal.
- Each of the 324 channels provided one alpha and one beta power estimate.
- Transforming electrode locations to standard space produced a 3D point cloud of these estimates.

![Many DBS electrodes among the STN, thalamic nuclei and red nucleus in 3D](electrodes-780x684.png "Fig. 2: Electrode reconstructions from 54 STN-DBS patients.")

### Two limitations

Earlier studies found higher beta power in the dorsolateral STN. This pattern offered a test of the method, with two sources of uncertainty.

> Baseline electrophysiological activity may vary across patients.
>
> Image resolution and electrode localization limit the precision of the resulting map.

### Results

![Maps of beta and alpha power in the STN, in axial, coronal and sagittal views](betavsalpha.png "Fig. 3: Main results of the study – significantly higher beta (top) activity was recorded from the dorsolateral (motor) STN; significantly higher alpha (bottom) activity was recorded from a more ventromedial part of the STN.")

> In this cohort, electrode localization and normalization were precise enough to distinguish the spatial distributions of pooled alpha and beta power.

![Beta and alpha peaks within the STN in 3D, with electrode trajectories](betaalpha3d.png "Fig. 4: 3D representation of peaks in electrophysiological activity (same data as shown in Fig. 3).")

### Connectivity of the two hot spots

To compare cortical connectivity at the two adjacent peaks, the researchers used a group-level structural connectome [[Horn 2017](https://www.sciencedirect.com/science/article/pii/S1053811917301088)] to identify fiber tracts connected to each region.

The two regions had slightly different connectivity profiles, largely consistent with [[Accolla et al.](https://academic.oup.com/brain/article-abstract/139/9/2503/1744844/Brain-networks-modulated-by-subthalamic-nucleus?redirectedFrom=fulltext)].

![Structural connectivity from alpha and beta seeds to the cortex](fibertracts-1030x841.png "Fig. 5: Contrasting fiber tract maps seeding either from the “alpha-hotspot” or “beta-hotspot”. Panel B shows a contrast map between the two seeds. Given their proximity, the overall connectivity profiles of both seeds are similar.")

### The beta atlas

Given the importance of the beta rhythm in Parkinson’s disease, the study proposed that the beta atlas could guide DBS programming (and potentially targeting), pending prospective validation in follow-up studies. The atlas is available in Lead-DBS and on [Neurovault](https://neurovault.org/collections/2418/).

![DBS electrode in the STN with the beta peak and a volume of tissue activated](fig_7.png "Fig. 6: The beta-power peak (yellow) relative to a hypothetical electrode and modeled stimulation volume.")

</details>
