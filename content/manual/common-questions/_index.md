---
title: Common questions
linkTitle: Common questions
layout: manual
manual_group: getting-started
description: >-
  Short answers to the questions Lead-DBS users ask most, from installation to
  group analysis.
manual_lead: >-
  Short answers to the questions users ask most, with links to the full
  chapters.
aliases:
  - /faq/
  - /manual/appendix/troubleshooting-specific-help/
keywords:
  - faq
  - frequently asked questions
  - help
  - error
  - problem
  - troubleshooting
  - failed normalization
# every ### is a question that opens its answer (layouts/_partials/manual-questions.html)
questions: true
---

## Installation

### Why does Lead-DBS not start? {#lead-dbs-does-not-start}

Check that SPM12 and Lead-DBS are on the MATLAB path, then run `ea_setpath`. After an update, reset the preferences with `ea_restoreprefs(1,1)`. More fixes are under [Installation troubleshooting](/manual/installation/#troubleshooting).

### Why does macOS say “permission denied”? {#macos-says-permission-denied}

Choose **Install** &gt; **Fix permission issue on macOS**. If Lead-DBS does not open, run `ea_clear_xattr` in the MATLAB Command Window.

### What can I do if a download fails? {#a-download-fails}

The data files are on [pCloud](https://www.lead-dbs.org/release/download.php?id=data_pcloud) and on [OneDrive](https://www.lead-dbs.org/release/download.php?id=data_onedrive). If one fails, use the other and unzip the file into the Lead-DBS folder.

### Which MATLAB version and toolboxes do I need?

See the [requirements](/manual/installation/#prerequisite).

### Is there example data to practice with?

Yes. [Lead Tutor](/manual/lead-dbs/self-tutoring-with-lead-tutor/) has a dataset and a guided exercise.

## Images

### Which scans do I need?

A postoperative MRI or CT. With a CT, you also need a preoperative MRI. See [Load a patient](/manual/lead-dbs/step1-load-patient-folder/).

### Why do my images not import? {#my-images-do-not-import}

Remove spaces and special characters from folder and file names. Data from Lead-DBS 2 has to be [converted first](/manual/lead-dbs/step1-load-patient-folder/importing-a-classic-lead-dbs-dataset-to-bids-version/).

### Why do the images not line up? {#the-images-do-not-line-up}

[Check each registration step](/manual/lead-dbs/step3-volume-registrations/checking-the-coregistration/) before you continue. Try another method if a step fails, and correct what remains by hand with [WarpDrive](/manual/lead-dbs/step3-volume-registrations/).

### Why does the atlas look shifted in the patient's own space? {#the-atlas-looks-shifted-in-the-patients-own-space}

In native space, Lead-DBS warps the atlas to the patient's brain. A poor normalization therefore also shifts the atlas. [Check the normalization](/manual/lead-dbs/step3-volume-registrations/checking-the-coregistration/#checking-normalization) first.

### Can I work in the patient's own space instead of MNI space?

Yes. Choose native space under **Visualization**. Lead-DBS then warps the atlas to the patient, so you still need a good normalization. See [Visualization](/manual/lead-dbs/step7-visualization/#context).

### Can I localize leads without a scan from before surgery?

Only with a postoperative MRI. Choose **Three-step affine normalization (Schönecker 2009)**, the only method that works without a preoperative image. See [Normalization protocols](/manual/lead-dbs/step3-volume-registrations/normalization-of-images/#built-in-normalization-protocols).

### Why does the normalization stop or freeze the computer?

ANTs often runs out of memory; 32 GB or more are recommended. On a smaller computer, choose **SPM Segment**. See [Normalizing the images](/manual/lead-dbs/step3-volume-registrations/normalization-of-images/).

## Electrodes

### What if the automatic reconstruction misses the lead? {#the-automatic-reconstruction-misses-the-lead}

Choose **Manual** as the method and mark the lead yourself. See [Manual reconstruction](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/manual-reconstruction/).

### Can I move a lead or enter coordinates?

Yes. Move it with the arrow keys, or press `M` to type coordinates. See [Adjust electrode depth and contact position](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/#21-adjusting-electrode-depth-and-contact-position). To show an extra lead at given coordinates, use **Add trajectory** in the [3D viewer](/manual/lead-dbs/step7-visualization/#render-the-3d-scene).

### Where are the contact coordinates?

In the [reconstruction file](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/reconstruction-file/), in millimeters. Use `reco.mni.coords_mm` for MNI space and `reco.native.coords_mm` for the patient's own space. `{1}` is the right side and `{2}` the left; the first row is the lowest contact.

### How do I set the orientation of a directional lead?

See [Orientation of directional leads](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/).

### Can a patient have more than two leads?

Yes. Adjust the number of electrodes when you [load the patient](/manual/lead-dbs/step1-load-patient-folder/).

### Which coordinates should I use to compare patients?

The MNI coordinates, `reco.mni.coords_mm`. The `native` and `scrf` coordinates belong to one patient's own scans. See [Querying electrode placement](/manual/appendix/useful-command-line-tools/#querying-electrode-placement).

### How far is a contact from a nucleus?

The distance from every contact to every atlas structure is in the [statistics file](/manual/lead-dbs/reconstruction-statistics/#contact-distances). For a group, use **Generate Target Report** in [Lead Group](/manual/lead-group/calculate-vta-and-stats/#calculate-distance-between-vta-and-an-anatomical-atlas-structure).

## Stimulation

### Why is the VTA not calculated? {#the-vta-is-not-calculated}

With SimBio/FieldTrip, the mesh often fails. Try OSS-DBS, or follow the steps in [VTA calculation problems](/manual/common-questions/vta-calculation/). If OSS-DBS does not install, use the [manual installation](/manual/installation/#installing-oss-dbs-v2).

### Which model supports my settings?

For bipolar settings, use OSS-DBS or SimBio/FieldTrip. For directional leads, FastField also works. See [Choose a stimulation model](/manual/lead-dbs/step7-visualization/#stimulation-models).

### Where is the VTA saved?

In the patient's `stimulations` folder, as one NIfTI file per side. See [Find the results](/manual/lead-dbs/step7-visualization/#stimulation-files).

### How much of a nucleus does the VTA cover?

The volume and the overlap with each atlas structure are in the [statistics file](/manual/lead-dbs/reconstruction-statistics/#stimulation-volumes).

## Group analysis

### How do I enter outcomes for a group?

Add each one under **Variables** in Lead Group, with one value per patient or per hemisphere. See [Set up an analysis](/manual/lead-group/setup-analysis/).

### What do the cross-validation results mean?

It depends on which patients the model has already seen. See [Read the results](/manual/lead-group/sweetspot-explorer/#cross-validation-results).

### How do I show several patients in one scene?

Use Lead Group. See [Group visualization](/manual/lead-group/group-visualization/#2-3d-visualization).

## Connectivity

### How do I install a normative connectome?

Download it from [Normative connectomes](/helpsupport/knowledge-base/atlasesresources/normative-connectomes/). Put structural connectomes in `connectomes/dMRI` and functional ones in `connectomes/fMRI`, both in the Lead-DBS folder.

### Can I use my patient's own diffusion or resting-state scan?

Yes, with Lead Connectome. See [diffusion MRI](/manual/connectomics/connectomic-analyses/dmri/) and [functional MRI](/manual/connectomics/connectomic-analyses/fmri/).

## Atlases and export

### How do I add my own atlas?

See [Installing additional atlases](/manual/appendix/acquiring-and-setting-atlases/#installing-additional-atlases). For the atlases that come with Lead-DBS, see [Subcortical atlases](/helpsupport/knowledge-base/atlasesresources/atlases-2/).

### Are the nuclei in the 3D view my patient's own?

No, they come from the atlas you choose. In MNI space the atlas is the same for every patient; in native space it is warped to the patient's brain. See [Visualization](/manual/lead-dbs/step7-visualization/#context).

### Why does a new atlas take so long to open?

The first time, Lead-DBS builds an index file and a gray matter mask for it. After that it opens quickly. See [Installing additional atlases](/manual/appendix/acquiring-and-setting-atlases/#installing-additional-atlases).

### Why does an atlas stop loading with an index error? {#an-atlas-stops-loading-with-an-index-error}

If the atlas folder contains NIfTI files, rename its `atlas_index.mat`. Lead-DBS builds a new one the next time you use the atlas. Colors you set for this atlas are in the old file.

### How do I open leads and VTAs in 3D Slicer?

Export the leads as STL or PLY files. VTAs are NIfTI files and open directly. See [Open the results in other software](/manual/lead-dbs/step7-visualization/#export).

### How do I convert between AC/PC and MNI coordinates?

In Lead-DBS, choose **Tools** &gt; **Convert ACPC/MNI coordinates (Horn 2017)**. See [AC/PC to MNI conversion](/helpsupport/knowledge-base/lead-dbs-methods/acpc-to-mni-conversion-2/).

### Can I run Lead-DBS from a script?

Yes. Set the steps in the window and use **Export Code**, or run the standalone version from a terminal. See [Command line interface](/manual/appendix/command-line-interface/).
