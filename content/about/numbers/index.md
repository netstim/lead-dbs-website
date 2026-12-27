---
title: "Lead-DBS in numbers"
linkTitle: "Numbers"
layout: "showcase"
description: "Download requests for Lead-DBS by year and country, and the countries whose researchers publish with it together."
date: "2026-12-27"
keywords: ["statistics", "downloads", "usage", "countries", "studies", "analytics", "numbers"]
# the picture shown when the page is shared (head.html)
share: "images/renders/stn-tracts.jpg"
# the usage statistics of the old address
aliases: ["/usage/"]
# Every figure is counted at build time (layouts/_shortcodes/numbers.html): downloads from data/downloads.json, studies from
# data/studies.json, their countries from data/study-countries.json.
---

{{< numbers "facts" >}}

## Downloads by year {#downloads}

{{< numbers "years" >}}

## Countries {#countries}

{{< numbers "countries" >}}

## Published together {#together}

{{< numbers "pairs" >}}

## How this is counted {#counting}

{{< numbers "counting" >}}
