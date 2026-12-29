# The home page, the gallery and the usage figures

How the renders, the journey on the home page, the drawings, the gallery and the globe are made and swapped. Start with the [README](../README.md).

## Pictures on the home page

### The journey

The opening and the four things Lead-DBS does, each with its picture (`layouts/_partials/home-story.html`, styles in
`assets/css/home.css`). The pictures are scenes of one technical drawing with depth, of real anatomy:

| Scene | What it shows | From |
|---|---|---|
| Opening | the brain with both electrodes of one patient | cortex of the MNI template; a Lead Tutor case |
| Electrode localization | the left electrode among STN, GPi, GPe and red nucleus, with its measures (those of a Medtronic SenSight B33005) | DISTAL Nano (Ewert 2017) |
| Stimulation modeling | the lines of a bipolar field between two contacts | computed on the page, a hypothetical setting |
| Connectivity analysis | fibers, lit from where they pass the contacts | DBS Tractography Atlas (Middlebrooks 2020) |
| Group analysis | one patient clear among eight faded ones; a contact is the redder, the better the outcome a map finds at its place | Lead Tutor; Parkinson's sweet spot map of the Human Dysfunctome Atlas (Hollunder 2024): its sweet part in coral, its sour part in blue, and the fibers that pass them |

- `assets/js/lib/journey.js` holds the scenes, the camera (`VIEWS`: where it looks, from how far, from which side) and what each
  scene shows (`draw`); `assets/js/story.js` runs them; `assets/js/lib/draft.js` is the pen. There are two ways through them:
- **In a wide window** (`lib/journey-wide.js`) the drawing is as large as the window and stands still. The captions pass over it at the
  page's own pace, one every `--gap` (`home.css`), and a scene is there when its caption is in the middle (`SCENES`). The last caption waits in the middle while the camera draws back; when the whole brain stands beside it, where it stood at the start, both leave with the page. In between the
  camera moves as much for every pixel of the scroll: it follows the way it has to come (`wayAt`, `timeAt` in `journey.js`), not the
  time. After a change of `VIEWS` keep the ways between two scenes alike, about 1.6 to the first and 1 between the others, or it
  rushes in one place and dawdles in another. The captions used to hold their place while a scene played: the page scrolled for five windows and
  the picture stood still for most of them.
- **On a phone or an upright tablet** (`lib/journey-stays.js`), as on netstim.org, the brain opens the page, brighter and paler than later (`glow`), under it the name, one small line and
  two buttons, as on vercel.com. It stays there, under the header, held by the browser (CSS sticky), not by a script. The captions come up below it at the page's own pace and fade before
  they reach it. While one is read its scene nearly rests (`DRIFT`); between two the camera goes to the next (`SCENES`, `SIZES`). After the last one the whole brain comes back with the electrodes of all
  nine patients, and Atlases and data comes up under it. `--picture` in `home.css` and `HIGH` in the script belong together. Until 26 December 2026 each picture stood in the page above
  its caption and scrolled with it: two halves of pictures were in view most of the time. Both ways work with the height the window has while the browser's bars are in view, so a bar
  that slides away changes nothing. A turned phone changes from one way to the other and keeps its place.
- It sways for a few seconds after the last scroll and then rests. With reduced motion the pictures stand still.
- Without script, without WebGL or if a file does not arrive, each step shows a still beside its words: the electrode and the
  cohort beside the first two, the others from `features.cards` in `content/_index.md`.
- `data-scene` on the section names the scene it shows; `check-interactions.mjs` uses it.

**The pen** (`assets/js/lib/draft.js`, WebGL) draws bodies and lines. A nucleus is a sketch (`drawSketch`): its outline is found anew in every picture and gone over three times by a loose hand, inside
it ragged hatching. The brain is a shell of glass (`glass`, `folds`): one looks into it. Electrodes have a dark body and contacts hatched along the axis (`hatched` in `lib/anatomy.js`, which also holds
the colours). It came about in the night of 27 December 2026, after the technical drawing of the first version (November): dots looked like a printing error on a phone, solid bodies too full, visible
meshes too technical. Lines are drawn with their place in the scene, so they never shiver while the camera moves.

`tools/line_drawings.py` packs `assets/data/story.bin` from a Lead-DBS installation, the reconstructions of the Lead Tutor cases (the first one given is the patient the journey follows) and the 7 T
brain; `tools/draft_forms.py` makes of it and of the atlases what the page loads: `draft.bin` (540 KB) and `nuclei-forms.bin`. `/about/lead-dbs-dependencies/#drawings` names what the drawings are made
from; keep the two in step.

### The drawings beside a title

Community, Download and the panel "Add your atlas or dataset" carry one drawing each, with the same pen: fiber pathways of the DBS Tractography Atlas (Middlebrooks 2020; `tracts.bin`) and the DBS
targets of DISTAL Nano (Ewert 2017; `nuclei-forms.bin`), on Download with an electrode in the STN on either side. The camera of each is set in `layouts/_partials/line-drawing.html`;
`assets/js/main/line-drawing.js` draws them, and a mouse or a finger turns them. `assets/images/drawings/<name>.png` is the still picture for browsers without WebGL or script: on black, 1200 px wide,
a screenshot of the drawing at rest. Methods and Atlases and data have none: their pictures stand right under the title.

### The atlas pictures

DISTAL and FOCUS each show the whole atlas on black, on their page and on their card under Atlases and data. FOCUS's picture is the team's. DISTAL's is drawn with the pen of the home page, see
[The pictures of the atlases](#the-pictures-of-the-atlases). A picture on black gets `whole: true` and no fade.

### The history on About

A headline per year and at most one line, the year beside a thin line as on News and Studies. The milestones are front matter of
`content/about/_index.md` (`history`): a new year needs no other change. Until December 2026 one large year rolled along with the list: a third way
to write a year on one site.

### The map of the workshops

Community shows where the workshops were (`layouts/_partials/workshop-map.html`): the past ones from the headings of
`/helpsupport/workshops/`, the next one from `data/events.yaml`. A new city needs a line in `data/places.yaml`; without it the
build warns and the workshop stands under the map. The land is `data/land.json`, written with the globe's by `tools/globe.py`.
It is an SVG, without script; the lines draw themselves with the scroll where the browser can do that.

### Showcase stills

The December 2026 scenes use BrainDeer’s Blender bridge (revision `037d351`) and
Blender 5.1 Cycles. The MRI background is an axial slice from the Edlow 7 T template.
The DISTAL atlas shows the subthalamic nuclei in orange, the red nuclei in red and the
internal pallidum in green. The atlas tile also shows the external pallidum in blue.

- The four `cohort-*.jpg` files are 3000 × 2000 views of the same 18 leads. The
  oblique, anterior and superior views include MRI. The posterior view omits it.
  The nine Lead Tutor cases include three bilateral Medtronic SenSight B33005 pairs,
  five Boston Scientific Vercise Directed pairs and one Abbott 6172 pair.
  Seven reconstructions came from the local Lead Tutor folder and two from a second
  reconstruction set with matching raw input files. These are illustrative placements.
- Build the device meshes with NeuroDevices (revision `45b1988`). Align the first
  contact center, axis and rotation to each MNI reconstruction with a rigid transform.
  Keep the original shaft diameter, spacing and directional segments. The shaft and
  contacts are opaque. The graphite insulation and studio lighting are visual choices.
  Use partial transparency on selected atlas surfaces to reveal the contacts inside.
- `lead-closeup.jpg` is 2400 × 1600. It uses the SenSight B33005 geometry with a 1–3–3–1 arrangement of
  eight contacts. The matching atlas and community scenes use the same resolution.
- The pathway activation and fiber filtering figures retain their original analysis
  outputs. Keep the simulated scores attached to the filtering example.
- `stn-tracts.jpg` is 3600 × 2250. It shows a sample of bilateral STN4, STN6, STNdlPFC
  and STNdmPFC pathways from the [Maffei et al. subcortical connectome](https://pmc.ncbi.nlm.nih.gov/articles/PMC13060272/).
  The curves keep every point in each selected streamline. Colors distinguish bundles.
- `data/renders.yaml` supplies alt text, gallery captions and references. Set
  `fullResolution: true` for a detailed render when its original file is suitable for
  the lightbox. The gallery grid still loads responsive WebP thumbnails.

## The pictures of Methods

`methods-patient-1.jpg` to `-4.jpg` (2688 × 1152 px) and `methods-group-1.jpg`, `-2.jpg` (1600 × 1000 px, all in `assets/images/renders/`) are one set, rendered in
Blender in December 2026: one light, one palette (the scan and the glass of the nuclei gray and slate, coral only for what is stimulated or helps), black around
it. The four of the patient come from one camera, so that the page can lay one over the other: the scan with STN and pallidum, the electrode, its electric field,
the fibers through the field. They show real data: the 7 T brain of Edlow et al. (2019) at 100 µm, DISTAL Nano, the electrodes of the nine Lead Tutor cases, the
field OSS-DBS computed for the right side of one of them (200 V/m), the DBS Tractography Atlas (Middlebrooks 2020), the Parkinson's sweet spot of the Human
Dysfunctome Atlas (Hollunder 2024; coral fibers run through its better, pale ones through its worse places) and the cortex of the MNI template. The objects of Tools, `tool-<name>.jpg` (1344 × 896 px), come from it too, without the scan: microelectrodes through the STN (Lead-OR), the cohort, a glass brain
with the fibers of a seed, nuclei with an electrode, sites along the electrodes with the better places of the sweet spot map in coral (a drawing of the method, not of recordings), the way from the
midcommissural point to the target, the field at 120, 200 and 400 V/m, an electrode. A new picture on that page has to come from the
same scene; one from another source, or in other colours, breaks the set. Dependencies names the data (`#drawings`).

## The pictures of the atlases

The home page and Atlases and data show the same ones, drawn with the pen of the home page's story, so that they are one hand with it (1600 × 1100 px, `assets/images/renders/`; the `share` pictures of the
three catalogues): `catalog-subcortex.jpg`, the DBS targets of DISTAL Nano, sketched; `catalog-cortex.jpg`, the brain of the story with the regions of the DKT annotation of Lead-DBS coloured in;
`catalog-fibers.jpg`, the same brain of glass with 315 streamlines of the MGH-USC HCP 32 connectome (Horn 2017; warm: those that pass within 5 mm of an STN). `atlas-distal.jpg` (front matter `hub`) and, square,
`distal-atlas.webp` show the whole left side of DISTAL (Ewert 2017), the thalamic nuclei coloured in side by side. They are screenshots of `lib/draft.js` (work folder `draft-tiles/`: `tiles.html`, `shot.mjs`). FOCUS
keeps the figure of its paper; a drawn one needs the atlas files. Sent back before: solid renders ("meaty"), contour lines, dots, glass next to drawings.

## Who uses it, and the last words

After the journey come the atlases and data, then who uses Lead-DBS: the globe, the number of published studies (counted from `data/studies.json`, a link to the list), the
download figures and a quote. One sentence says it, white and then gray, as the covers further down and
linear.app do, with a link to the studies; its figures count along with the globe over an unseen copy, so the lines hold still. In a wide window it stands beside the globe,
over a quote in a panel. A title, three figures in a row, a player with a filled button and a globe in two loud colours were five things at once. The globe is nearly without
colour: soft light from above (`shade` in `globe.js`), colour only in the fibers; on a phone its lower part goes into the dark. All three figures count along with the globe; of a study only its year is known, so
within a year they are spread evenly.
The funders' logos stand in one row in the full ink, as on netstim.org and linear.app; on a phone it goes over the window's edges and passes by slowly (`main/funders.js`), a finger holds and
pulls it, with reduced motion it stands and scrolls sideways. In two or three lines, small and gray, they never made a calm picture; as a sentence without logos they were missed.
The page ends with one sentence and the two actions of the opening (`finish` in `content/_index.md`).

## News and events

Three pictures in the order of time: the latest news (its own `image`), the next event of `data/events.yaml` and the next version
(`next` in `content/_index.md`, with the image of the post it leads to). An event on site shows the photo named under `events.photo`, not its flyer: three
posters in three styles side by side were too much, and so was a line with dots over them. `focus` says what stays in view where a picture is cut. Newsletters are left out.

## The journal covers

`data/covers.yaml` lists them, newest first; the files are in the bundle of `/about/publications/`. The gallery shows them all as a grid. The home
page shows a photograph of them, `assets/images/renders/covers-row.webp` (2560 × 1067 px), on a phone an upright one from higher up, `covers-row-tall.webp` (1200 × 1500 px), as a cut of the wide one lost most of the row: fifteen of the covers as printed magazines that stand in a row and go into the dark,
made in Blender (Cycles) in December 2026 from the files above, the covers unchanged. A new cover joins the count at once and the pictures when they are rendered again. Objects with depth and
light are what linear.app and superlogical.com/rex show; before, the flat covers stood on a turning shelf (too hectic), then one at a time beside a list (a form) and
in a frame with the journals to pick from (a scan in an empty box).

The published figures stood here until December 2026: of all shapes, with labels too small to read, they said less at a glance than a cover.

## The gallery of published figures

`/gallery/` has three sections: the journal covers (the three newest large), the figures from papers and, last, the lab's renders (listed by file in its front matter, the first shown large; what each shows, alt text and caption, is in `data/renders.yaml`, which the Features page reads too), the figures
from open-access papers made with Lead-DBS, in the order of `data/gallery.yaml`. Each figure is one block in that file, starting with `- file:`:

- **To remove a figure**, delete its whole block and its file in `static/gallery/`. Nothing else
  refers to it.
- **To add one**, put the image in `static/gallery/` and copy a block. Fill every field: `authors`, `title`,
  `journal`, `year`, `figure`, `doi`, `license`, `license_url`, `modification` and `shows`; the build stops
  with a message naming the figure and the field if one is missing. The citation and licence are printed
  under the figure because CC BY requires the attribution; `shows` is one plain sentence on what the figure
  shows (check it against the paper's legend); `modification` says how the image differs from the published
  figure (e.g. "cropped to panel a"), or `none`. A figure made with the sister tool Lead-OR gets `tool: "Lead-OR"`,
  printed as "Made with Lead-OR". Only use figures whose licence allows it (for example CC BY).
- Then open `/gallery/` and check the new figure at 1440 and on a phone.

Figures are shown whole (scaled to fit, never cropped) from resized WebP copies; the link under each
opens the original file. Keep it to about a dozen figures, each understandable without context and
really made with Lead-DBS.

## The install steps

The download page opens as every main page: the title beside a drawing, here the DISTAL nuclei with an electrode in the STN on either side, what one downloads Lead-DBS
for. (The logo in glass and a DBS lead as a macro photograph stood there for an evening: good pictures, but the only page that opened with a photograph in a frame.) Under it stand the
facts, a row each on a phone and a column each in a wide window, and three steps, as superlogical.com/rex and linear.app show what a product does: above, a small true piece of
the screen on a panel (the folder, MATLAB's own menu "Add to Path", the Command Window with the command to copy), below it one sentence with its first words in white. They are drawn in HTML
(`layouts/download.html`, `.ui` in `download.css`), so they stay sharp. The sentence says everything the picture shows, as screen readers skip the first two pictures. Gray bars
with values in them stood there for an hour: they looked like fields of a form.
Then the pieces had frames of their own inside a framed cell: on a phone that was a card in a card. A step is one panel, its words stand under it.

## Download figures (the globe on the home page)

The home globe replays recorded Lead-DBS download requests since November 2015,
in seven seconds: nobody waits longer, and only the end shows the full figures. Refresh `data/downloads.json` from private local
logs with the same offline database as the access importer:

```sh
python3 tools/downloads.py /private/logs /private/country.mmdb --cutoff YYYY-MM-DD --manifest /private/download-run-manifest.json
```

A request is one address fetching one item on one day, deduplicating retries.
The globe preserves #24's selected program/hotfix aliases and standalone names.
Its hosting-range and lifetime-frequency exclusions are imperfect heuristics;
they do not prove that the remaining requests are human or completed transfers.
The separate all-request breakdown covers all artifact categories before those
exclusions. Public output contains aggregate counts and quality information,
with no addresses, event timestamps, cities or network names. See
[download-analytics.md](download-analytics.md) for definitions and limitations.

- **The globe** (`assets/js/globe.js`) is a shell of glass drawn with the pen of the journey: coasts, those of the far side shining through, and a fiber between any two
  countries that published a study together, brighter from three and from ten studies on (`data/study-countries.json`, `tools/study_countries.py`, every night from OpenAlex); a country with a download is lit. Fibers
  from Cologne to every country looked good and meant nothing (sent back 27 December 2026); upright lines as high as the downloads point at the eye where it looks and vanish. It replays the months once, while it turns from Asia to the Atlantic, and rests (the first quote beside it changes just then); the round
  button pauses it and plays it again, the bar goes to a month, a mouse or a finger turns it, and a country under the mouse or a tap says how many downloads it had so far. The countries are
  `assets/data/globe.json` (`tools/globe.py`), the coasts `globe.bin` and which country lies where `globe-countries.png` (`tools/globe_lines.py`), all from Natural Earth's map (world-atlas package). Dots with small
  electrodes, blue areas and striped countries were sent back. The downloads are `data/downloads.json`, published by `layouts/home.html` as a file of its own. All are
  fetched when the section comes within 800 px of the screen; its place is reserved, so nothing moves. Without JavaScript or
  WebGL the section shows its words only. Its texts are `worldwide:` in `content/_index.md`.

## Usage and download figures

The homepage retains the approved month-by-month globe of **program download
requests** using `data/downloads.json`. All countries are included, without a
minimum threshold. Keep its `countries`, `months`, `total`, `from` and `to` fields
compatible with `assets/js/globe.js`. The animation represents monthly country
aggregates, not individual people or precise locations.

The button beside the globe leads to `/about/numbers/` (`content/about/numbers/index.md`, `layouts/_shortcodes/numbers.html`): every
country's downloads month by month as a raster under the line of all of them (`numbers-spread.html`), the countries that published together as a
ring (`numbers-ring.html`), a table; all drawn and counted when the site is built, `main/numbers.js` only answers the mouse. In the ring a press on a line, or on a row of the list beside it, shows the studies
of those two countries with their links; a country with a single partner shows them at once. They come from
`_partials/together-file.html`, a file of its own that is loaded once somebody points at the ring. A first version with
plain columns and lists was sent back ("could look a little cooler"). The old `/usage/`
leads there. `data/usage.json` still holds schema-2 **access request aggregates**, counting each address once per recorded clock hour; the
site does not show them (the old page is in git history). These metrics are separate. Access data never contains individual event
timestamps or a replay.

See [analytics.md](analytics.md) for refresh instructions and definitions, and
[analytics-completion.md](analytics-completion.md) for the whole-system status.
The static charts come from `scripts/usage.mjs`; the usage template rejects an
incompatible access schema at build time. The globe uses the approved lazy
loading, month progression, pause/play and dragging controls.
