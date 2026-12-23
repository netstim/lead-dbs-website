---
{
  "title": "Using normative connectomes",
  "linkTitle": "Normative connectomes",
  "layout": "manual",
  "manual_group": "connectomics",
  "description": "Use reference connectivity datasets in Lead-DBS analyses.",
  "source_url": "https://netstim.gitbook.io/leaddbs/connectomics/connectomic-analyses/using-normative-connectomes",
  "manual_lead": "Use reference connectivity datasets in Lead-DBS analyses."
}
---

## Choosing a normative connectome {#context}

A normative connectome represents connectivity in a common template space. [Network Mapping Explorer](/manual/connectomics/connectomic-analyses/network-mapping-explorer/) and [discriminative fiber tract analysis](/manual/connectomics/connectomic-analyses/discriminative-fibertracts-analysis/) can both use these datasets.

Large reference datasets such as HCP1064 and HCP1200 use common preprocessing pipelines. A dataset from healthy participants may miss disease-related differences. In the study by Wang et al. cited below, patient-specific diffusion MRI, matched group data and normative data yielded similar optimal connectivity profiles.

## Building connectomes {#how-to}

Connectomes can be structural (tract based) or functional (fMRI based). For structural connectomes, the basic building block is a "tract file", whose data structure is specific to Lead-DBS. These tract files can be in `.trk` format and then converted to Lead-DBS specific `.mat` format using the function `ea_trk2ftr`. Briefly, a Lead-DBS specific tract file is a struct which contains the variables:

* `fibers` - n x 4 array, where column 1,2 and 3 represents the x,y,z coordinates of each point in a streamline and column 4 represents which fiber bundle the streamline belongs to.
* `idx` - number of streamlines in one fiber bundle, used to index the fiber.
* `voxmm` - `'mm'`
* `mirrored` - whether the fiber is mirrored or not
* `ea_fibformat` - string, version of the fiber format

For functional connectomes, the basic building block is a "time series" file, in `.mat` format.

All structural connectomes in Lead-DBS must be present under `leaddbs/connectomes/dMRI` and functional connectomes must be present under `leaddbs/connectomes/fMRI`. To change this location, use the prefs entry `prefs.lc.datadir` to define a different path. All paths defined in this entry must contain a file separator (`/` or `\`) at the end of the path.

### dMRI connectomes

To construct a dMRI connectome, use the following command:

```matlab
ea_atlas2conn(input_atlas,connectome_name)
```

Here, `input_atlas` is a folder containing subfolders `lh/` and `rh/` and optionally, `midline`. There should be an equal number of tracts on the left and right hemisphere else this function will error out.

The atlas2conn function aggregates the tracts in the input atlas starting from the left hemisphere and then the right hemisphere. Midline tracts can also be added.

### dMRI multitract connectomes

To construct a dMRI multitract connectome, follow these steps:

* Perform whatever actions you need on your tracts, for example flipping. You can use `ea_connectome_filter_downsample_flip.m` to perform operations such as filtering per ROI, downsampling, or flipping on your tracts.
* Both the left and right files can be placed inside one main subfolder, but each tract name should contain a suffix `_left` or `_right`, and should be contained within one folder.
* Name your tracts with the same name except the suffix `_left` or `_right`. Do not use special characters for naming tracts, including `-`. Further analysis requires that this is correctly indexed across hemispheres and therefore, they need to be matched correctly.
* Your connectome should finally have this format: `leaddbs/connectomes/dMRI_multitract<connectome_name>/{*_left.mat, *_right.mat}`
* Additional note on mirroring: fiber filtering and many further tools require the presence of boolean flag 'mirrored' for enabling mirroring functions. This flag can be added manually to each tract or can be added automatically by the script `ea_connectome_filter_downsample_flip.m` when flipping is performed.

## References

{{< manual-references >}}

1. Wang Q, Akram H, Muthuraman M, Gonzalez-Escamilla G, Sheth SA, Oxenford S, Yeh FC, Groppa S, Vanegas-Arroyave N, Zrinzo L, Li N, Kühn A, Horn A. Normative vs. patient-specific brain connectivity in deep brain stimulation. Neuroimage. 2021 Jan 1;224:117307. doi: 10.1016/j.neuroimage.2020.117307. Epub 2020 Aug 28. PMID: 32861787.

{{< /manual-references >}}
