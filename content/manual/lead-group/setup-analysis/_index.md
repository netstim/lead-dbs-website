---
{
  "title": "Set up an analysis",
  "linkTitle": "Set up an analysis",
  "layout": "manual",
  "manual_group": "lead-group",
  "description": "Organize patients and variables for a group analysis.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-group/setup-analysis",
  "manual_lead": "Organize patients and variables for a group analysis."
}
---

Run `lead group` in MATLAB to open Lead Group.

![Lead Group controls for selecting the dataset, patients and variables](manual/865b867eec5380bf.png "Figure 1. Set up an analysis in Lead Group.")

1. Specify your directory by selecting **Choose Dataset Directory**. This should be the folder that contains your derivatives, source and raw folders (fig. 1).
2. Name your group analysis in the window that pops up (fig. 1). This process creates a `.mat` file inside your {{< manual-path "derivatives/leadgroup/groupanalysisID" >}} folder that will store the group information including the stimulation parameters and regressors (fig. 2).

   ![Fig. 2: Folder organization.](manual/021f4f8cbfbb868c.png "Fig. 2: Folder organization.")

{{% manual-note "info" %}}
**The name of your group analysis should contain only letters and numbers. Dashes and other characters are not supported.**
{{% /manual-note %}}

3. Select **Add** in the main Lead-DBS GUI to start adding patients (fig. 1). A window will pop up that allows patient selection (fig. 3). You can choose all or a subset of patient folders to add to your group analysis.

   ![Fig. 3: Patient selection](manual/7591d11e49b4cbfd.png "Fig. 3: Patient selection")

4. To enter stimulation parameters, choose the patient you want to work on and select the **Stimulation Parameters** button in the main GUI (fig. 4).
   1. From the dropdown menu, select the VTA model that you want to use. You can select the **Settings** button to edit the default conductivity and e-field threshold levels (fig. 4).
   2. Enter the stimulation amplitude in the yellow box. From the dropdown menu, it is possible to select voltage (V) or current (mA) (fig. 4).
   3. Select the active contacts (fig. 4).
   4. You can move between patients using the **Previous** and **Next Patient** buttons.
   5. After entering the parameters, select **Save**.

   ![Figure 4: Entering the stimulation settings](manual/e483d09f269bc3eb.png "Figure 4: Entering the stimulation settings")

5. Under **Variables**, select **+** and name the regressor. Enter one value per patient or use the menu to enter values per hemisphere, contact or contact pair. Repeat for each additional variable.
   - Use **Review/Edit** to change titles and subscores, or **x** to remove a variable.
   - In MATLAB, you can also add variables directly to `M.clinical.vars` in the Lead Group file.

   ![Figure 5: Adding variables](manual/0e21d966c7794824.png "Figure 5: Adding variables")

   ![Fig. 5.4](manual/5b3df3b6b2738a21.png "Fig. 5.4")

   ![Fig. 5.5](manual/8066028089bc9021.png "Fig. 5.5")

6. Select one or more patients. Under **Group**, use **+** and **-** to assign a group number. Select **Group Colors** to choose a color for each group.

   ![Group column and Group Colors button](manual/f9445bb18a01363b.png)

Lead Group saves the analysis in the `.mat` file in your `leadgroup` folder.
