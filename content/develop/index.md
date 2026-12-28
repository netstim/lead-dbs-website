---
title: "Contribute"
date: "2026-11-10"
lastmod: "2026-12-23"
aliases: ["/manual/ways-to-contribute-to-lead-dbs/"]
description: "Set up Lead-DBS for development, submit an atlas or dataset, or report a bug on GitHub."
keywords: ["contribute", "code", "github", "developer", "pull request", "bug", "changelog", "release notes", "source", "atlas", "dataset", "method", "inclusion", "data and code inclusion philosophy", "contribute an atlas"]
# this page has its own template (layouts/contribute.html): the text below as the opening line, then
# the ways to contribute and the set-up for development
layout: "contribute"
# the buttons under the opening line (page: a site path, url: another site; the first is the black pill)
actions:
  - {text: "Lead-DBS on GitHub", url: "https://github.com/netstim/leaddbs/blob/master/README.md"}
  - {text: "Developer meeting", page: "/events/developer-meeting/"}
# The ways: a title, a sentence (Markdown) and up to two actions.
ways:
  - id: "how-to-contribute"
    title: "Submit a code change"
    text: "Open a pull request on GitHub or ask the team for push access."
    actions:
      - {text: "Development setup", page: "/develop/#setup"}
  - id: "add-your-atlas-or-dataset"
    title: "Add your atlas or dataset"
    text: "Any source is welcome: MRI, histology, connectivity, drawings or synthesized maps. Tell us the template and coordinate space; [ICBM 2009b nonlinear asymmetric](/about-the-mni-spaces/) works best. [Email the team](/contact/) to submit it."
    actions:
      - {text: "Atlas and data contributors", page: "/about/team/#atlases-and-data-contributed-by"}
  - id: "improve-the-manual"
    title: "Improve the manual"
    text: "Every chapter ends with a “Suggest an edit” link that opens the page on GitHub."
    actions:
      - {text: "Open the manual", page: "/manual/"}
  - id: "report-a-bug"
    title: "Report a bug"
    text: "Include your Lead-DBS version, operating system and a short, de-identified excerpt of the error. Not a bug? [Ask a question](/helpsupport/ask/)."
    actions:
      - {text: "Open an issue", url: "https://github.com/netstim/leaddbs/issues"}
# Working on the code: install Lead-DBS from GitHub instead of the download. A step is a line of text
# (Markdown) and either a command to copy or a link.
setup:
  - {text: "Check the requirements", link: {text: "Requirements", page: "/download/#what-you-need"}}
  - {text: "Clone the repository", command: "git clone https://github.com/netstim/leaddbs.git"}
  - {text: "Open the repository folder", command: "cd leaddbs"}
  - {text: "Switch to the develop branch", command: "git checkout develop"}
  - {text: "Download the data and unzip it into the repository", link: {text: "Download the data", url: "https://www.lead-dbs.org/release/download.php?id=data_pcloud"}}
  - {text: "Add SPM12 and Lead-DBS to the MATLAB path, then run", command: "ea_setpath"}
setup_note: "[Full installation instructions for GitHub](/manual/installation/#installation-via-github). Lead-DBS is licensed under the [GNU GPL v3](https://github.com/netstim/leaddbs/blob/master/LICENSE.md)."
# the picture shown when the page is shared (head.html)
share: "images/renders/head-community.jpg"
---

Development takes place on GitHub and at meetings open to everyone.
