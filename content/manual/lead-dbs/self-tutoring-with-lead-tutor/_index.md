---
{
  "title": "Practice with Lead Tutor",
  "linkTitle": "Practice with Lead Tutor",
  "layout": "manual",
  "manual_group": "lead-dbs",
  "description": "Localize DBS electrodes on scans from ten patients and compare your results with those of two experts.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-dbs/self-tutoring-with-lead-tutor",
  "manual_lead": "Localize DBS electrodes on scans from ten patients and compare your results with those of two experts.",
  "aliases": [
    "/helpsupport/learn-lead-dbs-yourself/"
  ],
  "keywords": [
    "Lead Tutor",
    "Lead-Tutor",
    "tutorial",
    "training",
    "training dataset",
    "practise",
    "practice",
    "dataset",
    "exercise",
    "OSF",
    "ground truth",
    "expert localizations",
    "learn"
  ]
}
---

Lead Tutor is a set of scans from ten patients with bilateral electrodes. Two experts localized the electrodes. Localize them yourself, then see how close you got.

## Localize the electrodes

1. [Download the dataset](https://osf.io/jxecg/?view_only=f2765a6aa3604dea8afa14365b70381c) from OSF.
2. Load it in Lead-DBS and localize the electrodes. The cases run from easiest to hardest.
3. Select **Submit Results...** in the top right. The button appears once the Lead Tutor dataset is loaded.

![Lead-DBS main window with the Submit Results button in the top right](manual/7e57b49f211c9da6.png)

## Compare your results

The report shows the position and rotation error of each electrode against the experts. The colors show the range reached by ten trained non-experts.

![Lead Tutor result page comparing your localizations with expert localizations](manual/174dfb091eb32c37.png)

Repeat as often as you like, from scratch or by refining your localizations.

## What the dataset contains

- **Patients:** eight with Parkinson’s disease, one with dystonia, one with epilepsy
- **Images:** preoperative T1 and T2 MRI, FLAIR for some patients, and postoperative CT, as defaced NIfTI files in BIDS format
- **Electrodes:** Boston Scientific Vercise Cartesia (6 patients), Medtronic SenSight (2) and 3387 (1), Abbott Infinity (1)

The institutional review board at Brigham and Women’s Hospital in Boston, where the scans were acquired, approved sharing the dataset.

If you use it in a publication, cite [Madan et al. 2025](https://doi.org/10.52294/001c.129658).

{{% manual-note "info" %}}
To practice SEEG reconstruction with LeGUI, use a public dataset such as the [Numbers dataset](https://openneuro.org/datasets/ds005415/versions/1.0.0) (Rockhill et al.) on OpenNeuro.
{{% /manual-note %}}
