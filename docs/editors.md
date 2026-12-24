# Editing the website in your browser

You need no GitHub account and no technical knowledge. The editor is called Pages CMS.

## Get in

1. Someone from the team invites you by email (see "Invite someone" below).
2. Open the link in the email and sign in with **the same email address**.
3. Choose **lead-dbs-website**. Next time, go straight to [app.pagescms.org](https://app.pagescms.org).

## What you can change

| You want to | Go to |
|---|---|
| Write a news post | News and events → News posts → **New post** |
| Add an event or change its date | News and events → Events |
| Change a manual chapter or add one | Manual → Manual chapters |
| Move a chapter in the sidebar | Manual → Order of chapters |
| Add a paper about Lead-DBS | Publications and figures → Publications: enter the **DOI** and pick a group. Authors, title and journal appear by themselves within a few minutes |
| Add a study that used Lead-DBS | not here: add it to the lab's [Zotero library](https://www.zotero.org/groups/5193749/lead-dbs-publications/library), and it is on the website the next day |
| Add a figure, journal cover or quote | Publications and figures |
| Change another page (Contact, Cite, FOCUS, …) | Website pages |

The home page, Download, Methods and the atlas lists are not in the editor. Ask the team for changes there.

## Write

- Type `/` in the text to insert a picture, a table, a note, a warning or a fold.
- Lines such as `{{< button … >}}` or `{{% manual-note "info" %}}` draw something special. Leave them as they are; the
  words between them can be edited.
- In the manual, put pictures and code **between** numbered steps, not inside a step. The numbers carry on.
- Describe every picture in one sentence. People who cannot see it hear that sentence.
- Never put patient data into a text, a picture or a file name.

## Save

**Save** publishes: the change is online a few minutes later. There is no separate "publish" button and no draft. A
news post with a date in the future appears on that day.

- **Something went wrong?** Open the page in the editor, choose its history and restore an earlier version.
- **Your change is not online after 15 minutes?** An open issue called "Website: an edit needs a hand" on
  [GitHub](https://github.com/netstim/lead-dbs-website/issues) says why. The site itself is safe: it stays as it was.

Your name appears in the public list of changes.

---

## For the team: who may edit

There are two kinds of people:

| | Can edit | Can invite others | How they get access |
|---|---|---|---|
| **Managers** | everything in the editor | yes | write access to `netstim/lead-dbs-website` on GitHub |
| **Editors** | everything in the editor | no | an invitation by email, no GitHub account |

**Switch it on, once** (an owner of the netstim organization, about two minutes): sign in at
[app.pagescms.org](https://app.pagescms.org) with GitHub, choose **netstim** and install the Pages CMS app for the
repository `lead-dbs-website` only.

**Invite someone:** open the project, **Collaborators** → **Invite collaborator**, enter the email address. Remove
people in the same place.

**Make someone a manager**, so they can invite others: give them the role *Write* under
[Settings → Collaborators and teams](https://github.com/netstim/lead-dbs-website/settings/access) on GitHub.

The free plan is enough. Limiting an editor to one part, such as only the manual, needs the paid plan (US$24 to 29 a
month in December 2026).
