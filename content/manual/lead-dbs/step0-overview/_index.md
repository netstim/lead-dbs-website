---
{
  "title": "Data and interface",
  "linkTitle": "Data and interface",
  "layout": "manual",
  "manual_group": "lead-dbs",
  "description": "Find the source images, processing outputs and controls for each step of the analysis.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-dbs/step0-overview",
  "manual_lead": "Find the source images, processing outputs and controls for each step of the analysis."
}
---

## BIDS structure

Lead-DBS v3.0 adopted elements of the [Brain Imaging Data Structure (BIDS)](https://bids.neuroimaging.io/) to organize study data.

### Data organization

Each project has one dataset directory with three folders.

- `sourcedata` holds the original scanner files, such as DICOM images.
- `rawdata` holds the converted NIfTI images. Preoperative and postoperative sessions have separate folders for anatomical, functional and diffusion MRI data.
- `derivatives` holds processed data. Lead-DBS writes its outputs to `derivatives/leaddbs`. Other pipelines, such as fMRIPrep, can have their own folders alongside it.

Each subject has a folder for each processing step, including coregistration, normalization and localization. The coregistration and normalization folders contain images (`anat`), PNG previews for registration checks (`checkreg`), configuration files (`log`) and MATLAB transformation files (`transformations`).

Check that {{< manual-path "derivatives/leaddbs/sub-xxx/prefs/sub-xxx_desc-rawimages.json" >}} identifies the correct raw images for that subject.

![BIDS folder structure containing a dataset directory (Project01Data) and its subdirectories: derivatives, rawdata and sourcedata.](manual/0ed59ca28b391bf3.png "BIDS folder structure containing a dataset directory (Project01Data) and its subdirectories: derivatives, rawdata and sourcedata.")

### Filenames

Filenames describe the subject, space, modality, acquisition, session and sometimes the processing pipeline. A hyphen separates a key from its value, as in `sess-postop`. An underscore separates pairs. Avoid both characters in project and subject identifiers.

![Example filenames in the coregistration folder. The new filenames now provide more information on subject, space, modality and acquisition type.](manual/47c90f48a8fb4006.png "Example filenames in the coregistration folder. The new filenames now provide more information on subject, space, modality and acquisition type.")

## Lead-DBS GUI

Run `lead dbs` in MATLAB. Select one patient folder to reconstruct a single patient’s electrodes or several folders to work in batches. The example shows bilateral implants in the subthalamic nucleus.

![Lead-DBS main window](manual/afd466e6511205b8.png "Lead-DBS main window")

1. [Load a patient](/manual/lead-dbs/step1-load-patient-folder/) and select the electrode type.
2. [Import images](/manual/lead-dbs/step2-image-import/) from DICOM or NIfTI into the dataset.
3. [Register the images](/manual/lead-dbs/step3-volume-registrations/), then check the results. You can normalize to MNI space, correct for brain shift and refine the atlas fit.
4. Optionally, [reconstruct anatomical surfaces](/manual/lead-dbs/step4-optional-surface-reconstruction/).
5. Optionally, [reconstruct electrode trajectories](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/). Choose a method for your postoperative images, such as PaCER for CT. Refine the position and, where applicable, the orientation of each electrode.
6. Optionally, [analyze connectivity](/manual/lead-dbs/step6-optional-perform-connectivity-analysis/) with Lead Connectome.
7. [View the reconstruction](/manual/lead-dbs/step7-visualization/) in 2D or 3D, in patient or template space, with your choice of atlas.

**Run** starts every selected process. To run a single process, clear the other process checkboxes. Bold labels identify processes. The remaining checkboxes set options for those processes. Hover over a checkbox for its description.

{{% manual-note "info" %}}
For SEEG electrodes, follow the [LeGUI reconstruction workflow](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/seeg-electrode-reconstruction-legui/).
{{% /manual-note %}}
