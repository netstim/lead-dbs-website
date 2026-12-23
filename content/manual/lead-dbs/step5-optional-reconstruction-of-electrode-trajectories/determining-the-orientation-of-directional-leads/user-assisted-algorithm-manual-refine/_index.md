---
{
  "title": "User-assisted algorithm (manual refine)",
  "linkTitle": "Manual refinement",
  "layout": "manual",
  "manual_group": "lead-dbs",
  "description": "Review the marker direction, CT slices and artifact centers in Manual Refine.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/user-assisted-algorithm-manual-refine",
  "manual_lead": "Review the marker direction, CT slices and artifact centers in Manual Refine."
}
---

After running the [automatic algorithm](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/automatic-algorithm/), compare the estimated orientation with the CT artifacts and any independent orientation information. Select **Manual Refine** to review the following sources of error.

## Marker direction

The marker can produce two nearly identical patterns 180° apart. If the estimate points in the opposite direction to the marker, select the other solution. See the [example of both orientations](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/possible-problems-with-the-automatic-algorithm/#1-wrong-direction-of-the-marker-artifact).

## Slice and center selection {#slice-and-centre-selection}

Check the slices selected for the marker and the segmented contacts. If the selected slices miss the artifacts or the centers are misplaced, adjust the slices and centers in **Manual Refine**.

Review the result against the available images. The [orientation prerequisites](/manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/prerequisites/) describe how slice thickness and lead angle affect the estimate.
