---
{
  "title": "Load a patient",
  "linkTitle": "Load a patient",
  "layout": "manual",
  "manual_group": "lead-dbs",
  "description": "Load your dataset, select patients and configure electrode information.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-dbs/step1-load-patient-folder",
  "manual_lead": "Load your dataset, select patients and configure electrode information.",
  "keywords": [
    "1. Load Patient Folder"
  ]
}
---

![1. Load Patient Folder — screenshot](manual/629516e0e009eed7.png)

Select **Choose Dataset Directory**. Choose an existing BIDS dataset or an empty project folder. In an empty folder, Lead-DBS creates `derivatives`, `rawdata`, `sourcedata` and `dataset_description.json`.

{{% manual-note "info" %}}
Use only letters and numbers in the dataset directory name. Avoid reserved names such as `leaddbs`, `lead_group` and `derivatives`.
{{% /manual-note %}}

![An example folder in BIDS format.](manual/31d46ac3a2399369.png "An example folder in BIDS format.")

Select **Add patient to dataset** and choose a patient folder. Hold **Shift** to select several patients. Each folder should contain preoperative and postoperative brain images in DICOM, NIfTI or BIDS format.

![Add patients](manual/e91e679960bfa492.png "Add patients")

![Patient selection - it is possible to select multiple patients to import.](manual/a48021a69580bc28.png "Patient selection - it is possible to select multiple patients to import.")

The other buttons let you rename or remove patients and add more NIfTI or DICOM images. A red folder indicates that the files need [conversion to BIDS](/manual/lead-dbs/step2-image-import/) under **0. Import**.

![1. Load Patient Folder — screenshot](manual/47b32dc1a044a662.png)

Choose the electrode model and number of electrodes. By default, **R** and **L** are selected for bilateral implantation. To work with more electrodes, adjust the count.

{{% manual-note "info" %}}
For LeGUI, select **SEEG**. Set the electrode model and count in LeGUI later.
{{% /manual-note %}}

The minimum set of images depends on the postoperative scan.

- **MRI** requires a postoperative image with at least a transverse view.
- **CT** requires a postoperative CT and a preoperative MRI.

Include any additional views and sequences in the patient folder. [Import images](/manual/lead-dbs/step2-image-import/) converts DICOM files to NIfTI. The indicator at the bottom of the window shows whether Lead-DBS detected a postoperative MRI or CT. You can change this after importing and renaming images.

Use the up and down arrows to switch between patient folders, or choose a folder from **Recent patients**.
