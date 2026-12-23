---
title: Sweetspot Explorer
linkTitle: Sweetspot Explorer
layout: manual
manual_group: lead-group
description: Explore spatial associations between stimulation and clinical outcomes.
source_url: https://netstim.gitbook.io/leaddbs/lead-group/sweetspot-explorer
manual_lead: Explore spatial associations between stimulation and clinical outcomes.
---

## How sweetspot mapping works {#content}

- Sweetspot Explorer allows users to identify local clusters that are associated with the clinical outcome following DBS, for example % UPDRS-III improvement following STN-DBS for Parkinson's disease.
- It has been developed to map anatomical hot- and cold-spots within DBS targeted regions.
- The Sweetspot Explorer explains the outcome based on the stimulation location, which can be determined in several ways: as coordinates of active electrodes, weighted by the distance from the active electrode via a Gaussian function, as a binary VTA (thresholded here at 200V/m), or weighted by the strength of the electric field (thresholded here at 100V/m).

## Set up a sweetspot analysis {#how-to}

### User interface {#1-user-interface}

![Image 1. Sweetspot Explorer user interface.](manual/3ae1e40a0a40ebff.png "Image 1. Sweetspot Explorer user interface.")

In [Lead Group](/manual/lead-group/group-analyses-with-lead-dbs/), select **Calculate stats &amp; VTA** to [calculate VTAs and electric fields](/manual/lead-group/calculate-vta-and-stats/) for all patients. Select **Visualize 3D**, then **Add sweetspot analysis** in the viewer.

{{< manual-toolbar-icon src="manual/669b83e23e35c892.png" width="52" alt="Add sweetspot analysis toolbar button" >}}

A new window with the Sweetspot Explorer user interface pops up, offering a selection of methods for further analysis. This window can be divided into 3 subparts: **Interactive Model Setup**, **Visualization &amp; Thresholds**, and **Crossvalidation &amp; Prediction** (Image 1).

### Model setup {#2-model-setup}

![Image 2. Sweetspot Explorer Interactive Model Setup options window.](manual/e433ef760758138f.png "Image 2. Sweetspot Explorer Interactive Model Setup options window.")

- **Interactive Model Setup** (Image 1, arrow 1) allows users to define methods and parameters to generate the computational model. One can define the analysis level, subcohort selection, dependent variable selection, covariates, statistical tests, and the option to mirror VTAs/Efields (Image 2, arrows 1-8).
- **Analysis Level** - allows users to simply select whether they want to use VTAs or E-Fields for their model. VTAs are stored in binary format \[0 and 1\], where all voxels within the VTA (voxels labeled as 1) are stimulated and all the voxels outside (voxels labeled as 0) are not stimulated. E-Fields are stored in a continuous fashion and contain information on the spatial distribution of the voltage. Based on the selection here, a further selection of options in **Inspire Analysis by ...** (Image 2, arrow 1) will be determined.
- **VTA/E-Field Threshold \[V/mm\]** - determines what effect will be considered as “stimulating” (Image 2, arrow 2).
- **Voxels covered** - Allows users to define the VTA/E-Field threshold required for voxels to be included in the model (Image 2, arrow 3).
- **Variable of Interest (VOI)**, **Normalize &amp; Zero-Center VOI** &amp; **Clean VOI from the following covariates** - (Image 2, arrows 4-6)

#### Inspire analysis by {#21-inspire-analysis-by}

These options allow users to select one of the methods from previously published literature, or also create a custom model. The descriptions below were adapted from Dembek et al., 2022 and Elias et al., 2021.

{{% fold "Butson 2011" %}}

Butson et al., (2011) mapped a sweetspot in patients suffering from Parkinson’s disease using a VTA-based model. The mean-effect image was generated and thresholded to select voxels with the average clinical improvement above 50%.

{{% /fold %}}

{{% fold "Cheung 2011" %}}

Cheung et al., (2011) mapped a sweetspot of patient suffering from dystonia by looking at patients with good DBS outcome and the voxels that were covered by VTAs most often in those cases. In their cohort, 75% of patients with the best outcome were used.

{{% /fold %}}

{{% fold "Eisenstein 2014" %}}

Eisenstein et al., (2014) used voxel-wise statistics to define voxels associated with a significant improvement of patients suffering from Parkinson's disease. The outcome was weighted for each voxel dependent on its distance from the active electrode contact. Each voxel was then assigned a resulting weighted outcome, and then tested against zero. Results determined voxels leading to a significant improvement.

{{% /fold %}}

{{% fold "Reich 2019" %}}

Reich et al., (2019) used VTA based mean-image and identified voxels that had significantly higher clinical outcome compared to the average of all VTA outcomes, which did not stimulate that particular voxel.

{{% /fold %}}

{{% fold "Dembek 2019" %}}

Dembek et al., 2019 generated a mean-effect image combined with voxel-wise statistics to compare the outcomes in each voxel against average outcomes of the cohort as a whole.

{{% /fold %}}

{{% fold "Elias 2020" %}}

Elias et al., (2020) weighted each patient’s VTA by the corresponding % change from baseline and calculated mean outcome metric. Then generated an N-map (frequency map) representing the number of VTAs that overlapped a given voxel and thresholded this map at 10%. Two-tailed voxel-wise Wilcoxon-signed rank tests were performed, generating a p-map denoting the confidence about association between stimulation at each voxel and the clinical improvement. P-map was then used as a mask over an average map (Elias et al., 2020).

{{% /fold %}}

#### Statistical test {#22-statistical-test}

{{% fold "Mean-Image" %}}

Mean-Image with VTAs is calculated by the summation of multiplication of the VTA and the outcome parameter. The resulting image corresponds to the sum of clinical outcomes that are caused by the VTAs stimulating those voxels. The voxels in this sum image are then divided by how often they were stimulated – showing the average outcome.

{{% /fold %}}

{{% fold "N-Image" %}}

N-Image represents the number of times the voxel was covered by VTAs from the dataset. It is simply generated by adding up all the VTAs. It does not include information on the stimulation outcomes and only informs on the location where patients were stimulated.

{{% /fold %}}

{{% fold "T-Test" %}}

For each voxel, this test takes the outcomes of the patients whose VTA covers it and compares them with a reference value: zero, a threshold you set or the average of the cohort. The map shows the *t* values.

{{% /fold %}}

{{% fold "Wilcoxon-Test" %}}

The same comparison with a signed-rank test, which does not assume normally distributed outcomes. The map shows the *p* values on a logarithmic scale, with a negative sign where the median outcome is below the reference value.

{{% /fold %}}

{{% fold "Proportion Test (Binary Var)" %}}

For yes/no outcomes. For each voxel, it compares how often it is covered in patients with the effect and in patients without it.

{{% /fold %}}

{{% fold "Binomial Test (Binary Var)" %}}

For yes/no outcomes. Among the VTAs that cover a voxel, it compares the share of patients with the effect with their share in the whole cohort. The map shows the difference between the two shares.

{{% /fold %}}

- Subcohorts can be created by selecting patients in the bottom window. This selection can be saved by selecting **Subcohorts** (Image 2, arrow 10) and selecting one of the options: **Create Subcohort from Selection** or **Create Subcohort from Inverse Selection**.
- If the **Mirror Data** box is selected (Image 2, arrow 11), VTAs/Efields from one hemisphere will also be used for the second hemisphere (mirroring the effect).

### Visualization and thresholding {#3-visualisation--thresholding}

![Image 3. Sweetspot Explorer Visualization & Thresholds window.](manual/ee672788ce6396cb.png "Image 3. Sweetspot Explorer Visualization & Thresholds window.")

- The generated sweet and sour spots can be visualized and further adjusted during **Visualization &amp; Thresholding** (Image 1, red arrow 2). Specifically, this step allows thresholding of the generated maps based on a predefined alpha level and correction for multiple comparisons (Image 3, arrows 1&amp;2).
- Users can select to visualize voxels positively or negatively correlated with your selected dependent variable (Image 3, arrow 3) and change their color (Image 3, arrow 4).
- For more advanced post-hoc analysis, the option to export the generated maps in the form of NIfTI files is also available, by selecting **Export as NIfTI** (Image 3, arrow 5). These NIfTI images can then be visualized and processed in Slicer. For further information, consult [Sweet-sour spot](/manual/appendix/using-slicer/sweet-sour-spot/).
- After users finish the selection of all settings, selecting **Refresh View** or alternatively, ticking the **Auto-Refresh** box will refresh the view automatically (Image 3, arrow 7).

### Crossvalidation and prediction {#4-crossvalidation--prediction}

![Image 4. Network Mapping Explorer Crossvalidation & Prediction window.](manual/7ee0820a343e27ce.png "Image 4. Network Mapping Explorer Crossvalidation & Prediction window.")

- The final step across frameworks is **Crossvalidation &amp; Prediction** (Image 1, red arrow 3). Use this step to assess model validity within cohorts and generalization across cohorts. Current validation strategies include permutation (Leave-Nothing-Out) approaches, as well as Leave-One-Patient-Out, Leave-One-Cohort-Out, and k-fold (randomized) cross-validations (Image 4, arrow 1). You can also generate predictions for individual patients, predefined subcohorts, cohorts and sets (Image 4, arrow 2).
- The drop-down window allows users to select a strategy, based on which predictions will be made. The current selection uses the mean of scores, the sum of scores, the peak of scores, and the peak of 5% of scores (Image 4, arrow 3).
- If that option is selected, the results can also be post-hoc corrected for the group (Image 4, arrow 4).

#### Read the results {#cross-validation-results}

All strategies compare the outcomes you entered with the outcomes the model predicts. They differ in which patients the model has seen:

- **Leave-Nothing-Out** builds the model from all patients and tests it on the same patients. The fit looks better than it would in new patients. The permutation test repeats the analysis 1,000 times with shuffled outcomes. Its *p* value is the share of those runs with a correlation at least as strong as the real one, in either direction.
- **Leave-One-Patient-Out** predicts each patient from a model built from all others.
- **Leave-One-Cohort-Out** predicts each group from a model built from the other groups. It needs at least two groups in Lead Group.
- **k-fold** splits the patients at random into *k* parts (5 by default) and predicts each part from the others.

## Output

- Sweetspots corresponding to improvement.
- Model results.
- Cross-validation correlation plot.

## Publications

{{< manual-references kind="publication" >}}

> 1. Horn, A. *et al.* (2022) ‘Optimal deep brain stimulation sites and networks for cervical vs. generalized dystonia’, *Proceedings of the National Academy of Sciences*, 119(14), p. e2114985119. Available at: [doi:10.1073/pnas.2114985119](https://doi.org/10.1073/pnas.2114985119).
> 2. Neudorfer, C. *et al.* (2023) ‘Lead-DBS v3.0: Mapping deep brain stimulation effects to local anatomy and global networks’, *NeuroImage*, 268, p. 119862. Available at: [doi:10.1016/j.neuroimage.2023.119862](https://doi.org/10.1016/j.neuroimage.2023.119862).
> 3. Ríos, A.S. *et al.* (2022) ‘Optimal deep brain stimulation sites and networks for stimulation of the fornix in Alzheimer’s disease’, *Nature Communications*, 13, p. 7707. Available at: [doi:10.1038/s41467-022-34510-3](https://doi.org/10.1038/s41467-022-34510-3).

{{< /manual-references >}}

## References

{{< manual-references >}}

> Information on this page was taken from the book "Connectomic Deep Brain Stimulation" by Horn, 2022 and the following research publications:
>
> 1. Neudorfer C, Butenko K, Oxenford S, Rajamani N, Achtzehn J, Goede L, Hollunder B, Ríos AS, Hart L, Tasserie J, Fernando KB, Nguyen TAK, Al-Fatly B, Vissani M, Fox M, Richardson RM, van Rienen U, Kühn AA, Husch AD, Opri E, Dembek T, Li N, Horn A. Lead-DBS v3.0: Mapping deep brain stimulation effects to local anatomy and global networks. Neuroimage. 2023 Mar;268:119862. doi: 10.1016/j.neuroimage.2023.119862. Epub 2023 Jan 5. PMID: 36610682; PMCID: PMC10144063.
> 2. Elias, G.J.B., Boutet, A., Joel, S.E., Germann, J., Gwun, D., Neudorfer, C., Gramer, R.M., Algarni, M., Paramanandam, V., Prasad, S., Beyn, M.E., Horn, A., Madhavan, R., Ranjan, M., Lozano, C.S., Kühn, A.A., Ashe, J., Kucharczyk, W., Munhoz, R.P., Giacobbe, P., Kennedy, S.H., Woodside, D.B., Kalia, S.K., Fasano, A., Hodaie, M. and Lozano, A.M. (2021), Probabilistic Mapping of Deep Brain Stimulation: Insights from 15 Years of Therapy. Ann Neurol, 89: 426-443. [doi:10.1002/ana.25975](https://doi.org/10.1002/ana.25975)
> 3. Dembek TA, Baldermann JC, Petry-Schmelzer JN, Jergas H, Treuer H, Visser-Vandewalle V, Dafsari HS, Barbe MT. Sweetspot Mapping in Deep Brain Stimulation: Strengths and Limitations of Current Approaches. Neuromodulation. 2022 Aug;25(6):877-887. doi: 10.1111/ner.13356. Epub 2022 Feb 10. PMID: 33476474.

{{< /manual-references >}}
