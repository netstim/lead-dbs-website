---
{
  "title": "Visualization",
  "linkTitle": "Visualization",
  "layout": "manual",
  "manual_group": "lead-dbs",
  "description": "Inspect electrode reconstructions, anatomical structures and stimulation results.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-dbs/step7-visualization",
  "manual_lead": "Inspect electrode reconstructions, anatomical structures and stimulation results.",
  "keywords": [
    "7. Visualization"
  ]
}
---

## Visualization options {#context}

In the final step of the electrode reconstruction process, Lead-DBS offers a wide variety of options for electrode visualization.

Lead-DBS allows you to choose the space in which you want to visualize the electrodes: the standard MNI space and the native space of the patient. If the latter is selected, the selected MNI atlas will be warped to the native patient space using an inversion of the transformation matrix that was generated during the process of normalization and which warped our patient image to the MNI space.

We can also visualize the atlas to define how and which target regions should be displayed. Here, Lead-DBS offers an impressive collection of subcortical atlases.

One atlas has been specifically created for Lead-DBS called the “Distal atlas.” This atlas precisely matched the MNI template, which other atlases usually do not. Moreover, it also offers you a parcellated STN and GPi (parcellated into sensorimotor and other functional areas through fiber tracking).

Lead-DBS also offers to visualize the volume of tissue activated (VTA) by the electric field and fibers activated by this VTA (fibers stem from a normative connectome).

## Visualize the reconstruction {#how-to}

![Image 1. UI interface depicting visualization options part.](manual/42f5314ade1aa9ab.png)

### Render 2D images

1. After a successful reconstruction, you can obtain 2D images of each contact at its location. To select this option, the box **Write out 2D** must be checked within the Lead-DBS main window.

> The 2D images are based on the localization obtained during the reconstruction and the manual correction. They help to better understand how the electrode contacts relate to the surrounding brain structures.

2. Certain features can be changed to enhance the understanding of the structures surrounding the contacts:
   * *Labels and colors*: Specific brain areas are labeled and colored for easier identification. The labels can be turned off or on by checking the **Label** box. The color of the contour can also be selected from a pop-up window.
   * *Bounding box*: Determines the final size of the 2D image.
3. Images are stored as `.png` files within the patient folder and are named according to the electrode and the plane they belong to.

![Image 2. 2D Export contact k1 on the right.](manual/8afc20ce6857f1a9.png)

### Render the 3D scene

![Image3. Lead-DBS 3D Viewer with Atlas Control and Slice Control panels on the right.](manual/12323faea420c613.png)

1. If you check **Render 3D** in the Lead-DBS main window and select **Run** (Image 1), the Lead-DBS 3D viewer pops up and renders the reconstructed electrodes and the atlas components in the main window.
2. This figure can be rotated in 3D using the built-in MATLAB 3D rotation tool and atlas components can be hidden (and shown back again) by pressing the corresponding colored checkboxes in the secondary toolbar of the viewer (press the Alt key to hide/show all atlases of the set – this only works if no other tool, such as the MATLAB 3D rotation tool is selected).
3. In the 3D viewer, there are various icons in the tool strip. You can set:

![Image 4. Menu in the 3D viewer.](manual/fc1234c5b2fe42ea.png)

* **Show Electrode**: For each electrode shown, there is a toggle button with which you can show or hide it. If no other tool is active (for example, the MATLAB 3D rotation tool), you can additionally press the Alt key to show/hide all electrodes at once. This is helpful when visualizing groups of patients in Lead Group.
* **Electrode labels**: Shows/hides the patient names at the top of each electrode displayed. This is especially helpful when visualizing groups of patients in Lead Group.
* **Add trajectory**: Adds a lead from coordinates, for example a target from the literature. Enter a target and an entry point in AC/PC, native or MNI space. The button appears only if the patient already has a reconstruction.
* **Stimulation Control Figure**: This button opens the stimulation settings window. Using this window, you can estimate VTAs.
* **Slice Control Figure**: Opens the anatomy control figure which can be used to add x-, y- and z-slices of an MR image to the scene. You can choose to visualize the MNI template, the pre-/post-op MR images of the current patient or a different image. This control figure can also be used only to show a 2D-like slice of the current scene in the x-, y- or z-axis.
* **MER Control Figure**: Perform [MER analysis](/manual/lead-dbs/step7-visualization/mer-analysis/) if you have microelectrode recordings. Helpful for instance to note the entry and exit of the subthalamic nucleus.
* **Connectivity Visualization**: To perform connectivity analysis with, for instance, a VTA seed.
* **Cortical Reconstruction Visualization**: Displays the cortex.
* Different options to set lighting, save screenshots or set the default view.
* **Save video**: Use this button to export a video of the current scene. This is done based on preferences set in `ea_prefs.m`.
* The colored squares denote atlas components or added objects. You can add objects such as ROI, and tracts either through drag and drop or **Add Objects** in the menu bar.

### LeGUI 3D visualization options {#legui-3d-visualization-options}

LeGUI includes several options for displaying SEEG reconstructions in 3D:

1. **Spheres vs. electrodes**: select the **Settings** button on the Lead-DBS main window to choose whether contacts are rendered as spheres or electrodes in the 3D view.
2. **SEEG cortex visualization**: after running **Render 3D**, select the **SEEG Cortex Visualization** button (1) to display the electrodes within a 3D cortical rendering. The accompanying settings window can be used to adjust additional features (transparency, surface color, and hemisphere visibility).

   ![SEEG cortex visualization with the SEEG Cortex Visualization (1) and Label (2) buttons](manual/20da38753740c850.png)

3. **Electrode label**: select the **Label** button (2) to display the electrode name at the distal tip of each electrode.
4. **Multi-patient visualization**: multiple SEEG reconstructions can be displayed in a single Lead-DBS MNI view using `LeG_PlotSEEGGroup`. The function can render all patients in a directory or a selected subset, with contacts shown as either spheres or electrode models. When using sphere mode, each patient is automatically assigned a different color.

   ```matlab
   LeG_PlotSEEGGroup('/path/to/dataset', [], 'sphere')
   LeG_PlotSEEGGroup('/path/to/dataset', [], 'electrode')

   patients = ["sub-72","sub-84","sub-90"];
   LeG_PlotSEEGGroup('/path/to/dataset', patients, 'sphere')
   ```

## Choose a stimulation model {#stimulation-models}

In the 3D viewer, open **Stimulation Control Figure** and choose the model that estimates the VTA. The models accept different settings:

| Model | Directional leads | Bipolar | Pulse width |
| --- | --- | --- | --- |
| OSS-DBS | Yes | Yes | Yes |
| SimBio/FieldTrip | Yes | Yes | Preset |
| FastField | Yes | No | No |
| Dembek 2017 | No | No | Yes |
| Maedler 2012 | No | No | No |
| Kuncel 2008 | No | No | No |

In SimBio/FieldTrip, choose a threshold preset for your pulse width under **Settings**. In Dembek 2017, enter the pulse width there. No model has a setting for stimulation frequency.

Only OSS-DBS and SimBio/FieldTrip can calculate in the patient's native space. Dembek, Maedler and Kuncel allow one active contact per source.

Each side has four sources. If you use more than one, Lead-DBS calculates each source separately and combines them into one VTA per side. OSS-DBS and SimBio/FieldTrip keep the stronger field at each point; FastField adds the fields.

Enter the amplitude in the unit that was programmed, volts or milliamperes.

### Find the results {#stimulation-files}

The results are in the patient's `stimulations` folder, in one folder per space and stimulation. Each side has its own files:

* `sub-patientID_sim-binary_model-…_hemi-R.nii` is the VTA: 1 inside, 0 outside.
* `sub-patientID_sim-efield_model-…_hemi-R.nii` is the strength of the electric field. Dembek, Maedler and Kuncel do not write this file.

For the volume and the overlap with atlas structures, see [Reconstruction statistics](/manual/lead-dbs/reconstruction-statistics/#stimulation-volumes). If the calculation fails, see [VTA calculation problems](/manual/appendix/troubleshooting-specific-help/vta-calculation-troubleshoot/).

## Open the results in other software {#export}

In the main window, choose **Tools** > **Export** > **Export .STL files for selected patient(s)** or **Export .PLY files for selected patient(s)**. Lead-DBS writes the leads, the selected atlas and the two combined to the patient's `export` folder, in MNI space.

VTAs are NIfTI files and open directly in 3D Slicer. Load them on an image in the same space: files from the MNI folder on the MNI template or a normalized scan, files from the `native` folder on the patient's preoperative scan.
