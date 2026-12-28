---
title: VTA calculation problems
linkTitle: VTA calculation problems
layout: manual
manual_group: getting-started
aliases:
  - /manual/appendix/troubleshooting-specific-help/vta-calculation-troubleshoot/
description: >-
  Diagnose mesh-building and electric-field calculation problems in the
  FieldTrip/SimBio workflow.
source_url: https://netstim.gitbook.io/leaddbs/appendix/troubleshooting-specific-help/vta-calculation-troubleshoot
manual_lead: >-
  Diagnose mesh-building and electric-field calculation problems in the
  FieldTrip/SimBio workflow.
---

## Use OSS-DBS v2

[OSS-DBS v2](/manual/installation/#installing-oss-dbs-v2) is an alternative to the FieldTrip/SimBio model. For a [GitHub installation](/manual/installation/#installation-via-github), check out the `develop` branch and update `templates/` with the latest [segmentation data](https://www.lead-dbs.org/release/download.php?id=data_pcloud). Windows users may need to install Git first.

Select **OSS-DBS** as the model and review the electric field threshold and other simulation parameters in **Settings**. After a repository update, Lead-DBS may reinstall OSS-DBS automatically when you run a simulation.

## Understand mesh failures

FieldTrip/SimBio calculates the stimulation volume using a tetrahedral mesh of the electrode’s conducting and insulating parts and the surrounding gray and white matter. Mesh generation uses the FieldTrip/SimBio pipeline (Vorwerk et al., 2018), Iso2Mesh (Fang and Boas, 2009) and TetGen (Si, 2015).

If triangles in the electrode and tissue surfaces intersect, the voltage or electric field calculation can fail. The FastField method (Baniasadi et al., 2020) uses an approximation to avoid this mesh-building step.

## Check the FieldTrip/SimBio setup

1. Limit additional folders on the MATLAB path to the base folders of Lead-DBS and SPM. Retry the calculation.
2. Check that the [required MATLAB toolboxes](/manual/installation/#prerequisite) are installed.
3. Check the [Fortran libraries](/manual/common-questions/fortran-dependencies/).
4. Under **Visualization**, set the VTA model to use no atlas or the DISTAL Nano atlas.

![VTA settings in the visualization panel](manual/c283889907f4b6c7.png) ![Atlas options for VTA calculation](manual/0dec33da212e79fe.png)

## Further troubleshooting

1. Delete the `headmodel.mat` files (for example, `headmodel1.mat`) under the `headmodel` directory, and re-run VTA reconstruction.
2. Retry calculating the VTAs several times, even if it failed the first time (there are some non-deterministic components in the pipeline).
3. If all fails, slightly reposition the electrodes (by sub-millimeters that still make the reconstruction accurate) using the **Reconstruction of electrode trajectories (optional)** module.
4. If none of that solves the issue, set a breakpoint on line 135 in the file `ea_genvat_horn.m`. Select the **Calculate** button again to calculate a VTA. The code will stop at that line. Select the following line, right-click it and choose **Evaluate Selection in Command Window**:

```matlab
[mesh.tet,mesh.pnt,activeidx,wmboundary,centroids,tissuetype]=ea_mesh_electrode(fv,elfv,ntissuetype,electrode,options,S,side,electrode.numel,Ymod,elspec);
```

If MATLAB returns an error, [ask for help](/helpsupport/ask/) with a short, de-identified excerpt of the error. Remove patient identifiers and local paths before posting.

## References

{{< manual-references >}}

1. Vorwerk, J., Oostenveld, R., Piastra, M.C. *et al.* The FieldTrip-SimBio pipeline for EEG forward solutions. *BioMed Eng OnLine* **17,** 37 (2018). [doi:10.1186/s12938-018-0463-y](https://doi.org/10.1186/s12938-018-0463-y)
2. Qianqian Fang and David Boas, "Tetrahedral mesh generation from volumetric binary and gray-scale images," Proceedings of IEEE International Symposium on Biomedical Imaging 2009, pp. 1142-1145, 2009
3. Hang Si. 2015. "[*TetGen, a Delaunay-Based Quality Tetrahedral Mesh Generator*](https://doi.acm.org/10.1145/2629697)". ACM Trans. on Mathematical Software. **41** (2), Article 11 (February 2015), 36 pages. [doi:10.1145/2629697](https://doi.acm.org/10.1145/2629697)
4. Baniasadi M, Proverbio D, Gonçalves J, Hertel F, Husch A. FastField: An open-source toolbox for efficient approximation of deep brain stimulation electric fields. Neuroimage. 2020 Dec;223:117330. doi: 10.1016/j.neuroimage.2020.117330. Epub 2020 Sep 2. PMID: 32890746.

{{< /manual-references >}}
