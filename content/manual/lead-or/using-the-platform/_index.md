---
{
  "title": "Using the platform",
  "linkTitle": "Using the platform",
  "layout": "manual",
  "manual_group": "lead-or",
  "description": "Connect Slicer and OpenEphys using the sample planning data and recordings.",
  "source_url": "https://netstim.gitbook.io/leaddbs/lead-or/using-the-platform",
  "manual_lead": "Connect Slicer and OpenEphys using the sample planning data and recordings."
}
---

1. In Slicer, load the [sample STN planning data](/manual/lead-or/imaging-setup/).
2. In OpenEphys, [build the signal chain](/manual/lead-or/electrophysiology-setup/#building-a-processing-pipeline).
3. In Slicer, switch to the **Lead-OR** module, create a new IGTLConnector and set it to active. Select the Planning transform node.

   ![Lead-OR module in Slicer with an active IGTLConnector](manual/51ff829f224ec88d.png)

4. In OpenEphys, select **IGTLink** from the Lead-OR module and connect. Select **Start acquisition**.

   ![OpenEphys Lead-OR module connected through IGTLink](manual/3efa20b8903479ea.png)

5. Signal streaming will start and will be processed through the different plug-ins. The Lead-OR module in OpenEphys will send the distance to target, together with processed features to Slicer. In Slicer, recording channels will appear and they should be linked to their respective trajectories. This is done by first clicking the channel name and then the desired trajectory.

   ![Recording channels linked to their trajectories in Slicer](manual/eba4690e9dfc792f.png)

6. The features sent by OpenEphys also appear in Slicer, where they can be set to map to the Tube's radius and/or color.

That's all! A few more tips:

* Use the **Reslice driver** button next to the distance to target transform selector to set the view in-plane with the trajectory.
* Explore different trajectory visualizations: model, line and tip.
* When created by Lead-DBS different planning transforms will be available to select.
