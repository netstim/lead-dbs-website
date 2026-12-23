# The home page, the gallery and the usage figures

How the renders, the hero clip, the electrode insertion, the gallery and the globe are made and swapped. Start with the [README](../README.md).

## Pictures on the home page

### The scroll story

With `story: true`, screens at least 760 px wide share a drawing that changes as
each chapter scrolls past. Phones use four inline canvases. The first swipe lowers
the lead and reveals the nuclei in one continuous drawing below the introduction.
The other drawings show the field, the fibres and the whole brain. Each drawing settles as its heading comes into
view and follows the same path in reverse. Reduced motion shows the settled views.
Short landscape screens use stills and retain the current chapter on rotation.

On phones the camera uses the small viewport height to ignore browser toolbar
changes. Only the drawing interpolates between scroll samples. Its position
can trail the gesture by up to 7% of the chapter and settles at the exact
scroll position. The renderer traces the boundaries of adjacent faces for fills
and shading on closed meshes. Where supported, a worker runs the same renderer on an
offscreen canvas. It handles one batch at a time and skips intermediate scroll
positions when busy. Browsers without worker drawing use the local renderer.

Without JavaScript or if the drawing cannot load, `layouts/_partials/home-story.html`
shows the directional lead and cohort beside the first two steps. The other three stills
come from `features.cards` in `content/_index.md`. With `story: false`, the clip and
insertion sequence below take their place. Keep their posters matched to the video.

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
- `lead-closeup.jpg` and the bilateral view at `content/about/LEAD_Scene-1030x541.jpg`
  are 2400 × 1600. Both use the SenSight B33005 geometry with a 1–3–3–1 arrangement of
  eight contacts. The matching atlas and community scenes use the same resolution.
- The pathway activation and fiber filtering figures retain their original analysis
  outputs. Keep the simulated scores attached to the filtering example.
- `stn-tracts.jpg` is 3600 × 2250. It shows a sample of bilateral STN4, STN6, STNdlPFC
  and STNdmPFC pathways from the [Maffei et al. subcortical connectome](https://pmc.ncbi.nlm.nih.gov/articles/PMC13060272/).
  The curves keep every point in each selected streamline. Colors distinguish bundles.
- `data/renders.yaml` supplies alt text, gallery captions and references. Set
  `fullResolution: true` for a detailed render when its original file is suitable for
  the lightbox. The gallery grid still loads responsive WebP thumbnails.

### The hero clip

The hero clip comes in six files in `static/media/`, each size as AV1 (taken first, by every browser
that can play it) and a fallback: `hero-lead-stn-av1.mp4` (1600×1000 AV1, 0.45 MB) for windows from
1024 px, with `hero-lead-stn-hevc.mp4` (the same in HEVC, 0.65 MB) for desktop browsers without AV1
(Safari on older Macs); `hero-lead-stn-1280-av1.mp4` (1280×800, 0.31 MB) and `hero-lead-stn-1280.mp4`
(H.264, 0.49 MB) for the other windows from 640 px; `hero-lead-stn-phone-av1.mp4` (0.23 MB) and
`hero-lead-stn-phone.mp4` (H.264, 0.49 MB), a 640×640 square crop around the render for
phones). It shows one Boston Scientific Vercise Directed lead with its
segmented contacts in the subthalamic nucleus, the red nucleus behind it, over the 7T slice. The camera sways
slowly around the lead, sinusoidally, ±18° about the best view (32 s per sway, 24 fps, at most 3.5°/s), so the
loop has no jump. It is muted and loops. Its file is fetched only after the page has loaded; on phones,
for visitors who ask for reduced motion or to save data, and on slow connections the poster shows with a
play button and the clip loads only when it is pressed (`assets/js/main/home.js`). It plays only while the hero
is on screen, and a button pauses it; the poster (`assets/images/renders/hero-lead-stn-poster.jpg`, the clip's first
frame) shows instead. The home page's hero is one rounded black panel on the white page, under the light header
(`.home-hero__panel` in `home.css`): the clip fills it and the words stand over its black left half. The
render sits on the right of a black 16:10 canvas for that reason; the canvas is true black (#000) on its left side and along every edge, so no grey
border shows where the clip meets the page. Below 1024 px the clip is a box at the panel's top (square on
phones, with the square encode) and the words follow under it on the same black (`.home-hero__media` in `home.css`).

It was rendered with BrainDeer as 385 frames of half a sway (1600×1000, 2×2 supersampled), each composed on
the canvas, and is played forward then backward. The loop is frames 192…384, 383…1, 0…191: 768 frames,
32.0 s at 24 fps, starting on the centre view; the turning points are the sinusoid's own still ends, so no
frame plays twice and the wrap is one ordinary step. On some camera poses VTK drops the back layer of the
translucent nuclei, which shows as flicker in the clip: check a new render for it, and nudge the camera of an
affected frame by a few thousandths of a degree. The encode commands, from the folder of numbered loop
frames, are below. Keep `accurate_rnd` in the smaller scales: without it the black comes out as (0, 2, 0)
instead of #000.

```bash
AV1="-c:v libsvtav1 -preset 3 -crf 36 -g 384 -svtav1-params tune=0:enable-overlays=1:scd=0 -pix_fmt yuv420p -movflags +faststart"
SCALE=flags=lanczos+accurate_rnd+full_chroma_int
ffmpeg -framerate 24 -i loop/%04d.png -an $AV1 static/media/hero-lead-stn-av1.mp4
ffmpeg -framerate 24 -i loop/%04d.png -an -vf scale=1280:800:$SCALE $AV1 static/media/hero-lead-stn-1280-av1.mp4
ffmpeg -framerate 24 -i loop/%04d.png -an -vf crop=1000:1000:520:0,scale=640:640:$SCALE $AV1 static/media/hero-lead-stn-phone-av1.mp4
ffmpeg -framerate 24 -i loop/%04d.png -an -c:v libx265 -preset slow -crf 26 -tag:v hvc1 -x265-params keyint=384 \
  -pix_fmt yuv420p -movflags +faststart static/media/hero-lead-stn-hevc.mp4
X264="aq-mode=3:aq-strength=0.9:deblock=-1,-1"
ffmpeg -framerate 24 -i loop/%04d.png -an -vf scale=1280:800:$SCALE \
  -c:v libx264 -preset veryslow -tune film -crf 29 -maxrate 360k -bufsize 720k -x264-params "$X264:bframes=8:ref=8" -g 384 -pix_fmt yuv420p -movflags +faststart static/media/hero-lead-stn-1280.mp4
ffmpeg -framerate 24 -i loop/%04d.png -an -vf crop=1000:1000:520:0,scale=640:640:$SCALE \
  -c:v libx264 -preset veryslow -tune film -crf 26 -maxrate 260k -bufsize 520k -x264-params "$X264" -g 96 -pix_fmt yuv420p -movflags +faststart static/media/hero-lead-stn-phone.mp4
```

The poster is the first loop frame saved as JPEG (quality 92). A new clip needs the same framing and size
budget (desktop at most 2.5 MB, phone at most 1 MB); check the hero at 1366×768, 1440×900, 1024×768 and on a
phone.

## The electrode insertion (the home page's one scroll moment)

In "Electrode localization from MRI and CT" the leads move into place while the section scrolls through
the window, and back out when scrolling up (`assets/js/insertion.js`). It is a sequence of WebP frames
drawn on a canvas by scroll position:

- `static/media/insertion/webp/*.webp` (1200×900) and `…/webp-small/*.webp` (720×540, used on narrow screens):
  the frames, in file-name order, first frame = leads outside, last = in place.
- `assets/images/renders/insertion-final.png`: the picture shown until the frames have loaded, under
  reduced motion and without script. It must be the same image as the last frame.
- `data/insertion.yaml`: its alt text (the clip has no caption on the home page).

The frames load only after the visitor scrolls and the section is within a quarter screen; a desktop loads
every second frame and blends between them, a phone loads every third frame of the small set, and a
visitor who asks to save data keeps the still. Without the frame folders the section shows a still
render instead. Keep it the only scroll-linked motion on the site.

## The gallery of published figures

`/gallery/` has three sections: the lab's renders (listed by file in its front matter, the first shown large; what each shows, alt text and caption, is in `data/renders.yaml`, which the Features page reads too), the figures
from open-access papers made with Lead-DBS, in the order of `data/gallery.yaml`, and the journal covers. Each figure is one block in that file, starting with `- file:`:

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

## Download figures (the globe on the home page)

The home globe replays recorded Lead-DBS download requests since November 2015,
one month every 0.3 seconds. Refresh `data/downloads.json` from private local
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

- **The globe** is drawn by `assets/js/globe.js` with d3-array, d3-geo and topojson-client
  (`assets/js/vendor/`, ISC licence) and the Natural Earth country map `assets/data/world-110m.json`
  (from the world-atlas package), with the download figures (`data/downloads.json`, published by
  `layouts/home.html` as a separate JSON file). The script, then the map and the figures, are fetched when the section comes within
  800 px of the screen (`assets/js/main/home.js` adds the script). The layout reserves a square for the globe before the map arrives, so the quote stays in place. Without
  JavaScript the section shows its words only. Its texts are `worldwide:` in `content/_index.md`.

## Usage and download figures

The homepage retains the approved month-by-month globe of **program download
requests** using `data/downloads.json`. All countries are included, without a
minimum threshold. Keep its `countries`, `months`, `total`, `from` and `to` fields
compatible with `assets/js/globe.js`. The animation represents monthly country
aggregates, not individual people or precise locations.

The `/usage/` page is taken off the site for now (it forwards to the home page; restore
`content/usage/index.md`, `layouts/usage.html` and `layouts/_partials/usage-schema.html` from git history to bring it
back). `data/usage.json` still holds schema-2 **access request aggregates**, counting each address
once per recorded clock hour, and the page showed them with a combined Every country table of
program download requests. These metrics are separate. Access data never
contains individual event timestamps or a replay.

See [analytics.md](analytics.md) for refresh instructions and definitions, and
[analytics-completion.md](analytics-completion.md) for the whole-system status.
The static charts come from `scripts/usage.mjs`; the usage template rejects an
incompatible access schema at build time. The globe uses the approved lazy
loading, month progression, pause/play and dragging controls.
