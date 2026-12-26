---
title: "Download Lead-DBS"
description: "Download Lead-DBS for MATLAB on Windows, macOS or Linux, with installation steps, standalone builds and the release history."
date: "2014-06-17T15:07:00"
lastmod: "2026-11-12"
weight: 7
# /download-lead-dbs/ was the page with the files; the WordPress download items
# (/sdm_downloads/…) were single download buttons. All of them end here now.
aliases:
  - "/download-lead-dbs/"
  - "/sdm_downloads/lead-dbs/"
  - "/sdm_downloads/download-via-pcloud/"
  - "/sdm_downloads/download-via-onedrive/"
  - "/sdm_downloads/download-via-sciebo/"
  - "/sdm_downloads/download-via-baidupan/"
  - "/sdm_downloads/download-via-dropbox/"
  - "/sdm_downloads/download-standalone-linux/"
  - "/sdm_downloads/download-standalone-windows/"
  - "/sdm_downloads/download-standalone-mac-x86_64/"
  - "/sdm_downloads/download-standalone-mac-arm64/"
keywords: ["download", "release history", "changelog", "release notes", "version history", "versions", "install", "installation", "setup", "requirements", "matlab", "standalone", "licence", "license", "windows", "linux", "macos", "mac os", "mac", "apple silicon", "intel", "no matlab", "without matlab", "github"]
# this page has its own template (layouts/download.html): the version with the download, then the sections
layout: "download"
# the picture under the title: a directional lead, one of its contacts on (docs/home-and-media.md, "The lead"); alt says what it shows
stage: {img: "images/renders/lead-macro.webp", alt: "Tip of a directional DBS lead: metal contacts on clear tubing with fine wires inside, one segment glowing coral"}
# the sections that template draws, for the search entries below (the build checks them against this list)
anchors: ["what-you-need", "install", "standalone-version", "lead-dbs-4", "releases"]
# the servers that hold the current release, the recommended one first
mirrors:
  - {name: "pCloud", url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_pcloud"}
  - {name: "OneDrive", url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_onedrive"}
  - {name: "Sciebo", url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_sciebo"}
  - {name: "Lead-DBS.org", url: "https://www.lead-dbs.org/release/download.php?id=latest"}
  - {name: "BaiduPan", note: "For China", url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_baidu"}
size: "12 GB"
# the standalone builds (their version: data/release.yaml, standalone)
standalone:
  - system: "Windows"
    builds:
      - {url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_standalone_windows"}
  - system: "macOS"
    builds:
      - {name: "Apple silicon", url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_standalone_mac_arm64"}
      - {name: "Intel", url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_standalone_mac_x86_64"}
  - system: "Linux"
    builds:
      - {url: "https://www.lead-dbs.org/release/download.php?id=leaddbs_standalone_linux"}
# what may be said about the next version, under the standalone builds (Markdown)
upcoming: "Lead-DBS 4.0, in development, is written in Python and will run without MATLAB. [See it at the workshop](/events/hands-on-workshop-2027/)"
# the terms of use, in the dialog the "Terms of use" button opens (text: Markdown; id: an anchor
# other pages link to)
terms:
  - label: "License"
    value: "GNU GPL v3"
    text: "By downloading Lead-DBS you accept that it and its toolboxes are free but copyrighted software under the [GNU General Public License, version 3](https://github.com/netstim/leaddbs/blob/master/LICENSE.md), as published by the Free Software Foundation, and that it comes with absolutely no warranty."
  - label: "Use"
    value: "For research only"
    id: "research-use"
    text: "Lead-DBS is research software intended for retrospective scientific analysis of neuroimaging data, electrode locations and group-level associations in research studies. It is not intended for diagnosis, treatment planning, surgical targeting, DBS programming, patient management, or any other clinical decision concerning an individual patient. Outputs must not be used as a basis for clinical care."
# the picture shown when the page is shared (head.html)
share: "images/renders/lead-macro.webp"
# found by the site search as results of their own (layouts/home.searchindex.json)
searchEntries:
  - {title: "Standalone version: Windows, macOS, Linux", id: "standalone-version", keywords: "standalone no matlab without matlab compiled windows linux macos mac os mac apple silicon intel", description: "Experimental builds of Lead-DBS that run without MATLAB, for Windows, macOS (Intel and Apple silicon) and Linux."}
  - {title: "Release history", id: "releases", keywords: "release history release notes changelog change log changes what changed versions version history older versions", description: "Lead-DBS release dates, announcements and changes."}
  - {title: "Lead-DBS 4.0", id: "lead-dbs-4", keywords: "4.0 v4 version 4 Python next version no MATLAB pre-release", description: "We’re rewriting Lead-DBS 4.0 in Python to run without MATLAB."}
# the steps to install it, as in the manual's installation chapter (text: Markdown). Under the text a bar or two: what one sees or
# chooses on the computer (bars: name, and what to choose for it) or the command to copy
steps:
  - title: "Unzip the folder"
    text: "On a path without spaces, for example here:"
    bars: [{name: "Documents/MATLAB/toolbox", code: true}]
  - title: "Add it to the MATLAB path"
    text: "Right-click [SPM12](https://www.fil.ion.ucl.ac.uk/spm/software/spm12/) and Lead-DBS, then **Add to Path**:"
    bars: [{name: "SPM12", value: "Selected Folders"}, {name: "Lead-DBS", value: "Selected Folders and Subfolders"}]
  - title: "Start it in MATLAB"
    text: "New here? [Practice with Lead Tutor](/manual/lead-dbs/self-tutoring-with-lead-tutor/) first."
    command: "lead dbs"
---
