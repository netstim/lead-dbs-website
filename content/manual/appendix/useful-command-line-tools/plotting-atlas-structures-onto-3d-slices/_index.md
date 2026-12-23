---
{
  "title": "Plotting atlas structures onto 3D slices",
  "linkTitle": "Atlas structures on slices",
  "layout": "manual",
  "manual_group": "appendix",
  "description": "Display anatomical atlas structures alongside three-dimensional image slices.",
  "source_url": "https://netstim.gitbook.io/leaddbs/appendix/useful-command-line-tools/plotting-atlas-structures-onto-3d-slices",
  "manual_lead": "Display anatomical atlas structures alongside three-dimensional image slices."
}
---

Use `ea_plot2datlasstruct` from the `support_scripts` folder of your Lead-DBS installation to plot atlas structures on slices in the 3D viewer (ElVis).

```matlab
path=[ea_space([],'atlases'),'DISTAL Nano (Ewert 2017)'];
load([path,filesep,'atlas_index.mat'])
atlas = atlases;
clear atlases
plane = 'x';
coord = -13;
thr = 0.5;
ea_mnifigure('DISTAL Nano (Ewert 2017)')
ea_plot2datlasstruct(path, atlas, plane, coord, thr)
```

![Atlas structures projected onto the 3D viewer in MNI space using the above code snippet.](manual/b5cb274c8ec5b394.png "Atlas structures projected onto the 3D viewer in MNI space using the above code snippet.")
