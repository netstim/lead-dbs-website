---
{
  "title": "Diffusion MRI: patient-specific processing",
  "linkTitle": "Diffusion MRI",
  "layout": "manual",
  "manual_group": "connectomics",
  "description": "Use diffusion MRI and gradient files to track fibers in Lead Connectome.",
  "source_url": "https://netstim.gitbook.io/leaddbs/connectomics/connectomic-analyses/dmri",
  "manual_lead": "Use diffusion MRI and gradient files to track fibers in Lead Connectome."
}
---

## Patient data

Lead Connectome uses diffusion-weighted images and their gradient files for fiber tracking. In a [BIDS dataset](/manual/lead-dbs/step0-overview/#data-organization), look in the patient’s session under `rawdata`. The classic folder example below uses `dti.nii`, `dti.bvec` and `dti.bval`. The `rest_run` files in this example are for functional MRI.

![Classic patient folder with the diffusion image and its matching b-vector and b-value files](manual/821c212f47b4fb5b.png)

## Structural connectivity

In [Connectivity analysis](/manual/lead-dbs/step6-optional-perform-connectivity-analysis/), open Lead Connectome. Under **Structural connectivity**, select **Perform fibertracking** and choose a tracking method. To calculate a connectivity matrix, choose a **Parcellation scheme** and select **Compute connectivity matrix**. Select **Save and close** to return to Lead-DBS.

![Lead Connectome v2.5.3 with fiber tracking and structural connectivity matrix calculation selected](manual/8ac5209ddf7839da.png)

For an analysis with a reference dataset, see [Normative connectomes](/manual/connectomics/connectomic-analyses/using-normative-connectomes/).
