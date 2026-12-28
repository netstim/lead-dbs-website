# Lead-DBS website

Hugo builds the website and manual from Markdown. The support forum runs on PHP and SQLite.
[www.lead-dbs.org](https://www.lead-dbs.org/) still runs WordPress. Use it for downloads and current documentation.

- [Website preview](https://netstim.github.io/lead-dbs-website/) — public, static pages only.
- [Website and forum preview](https://www.lead-dbs.org/dev/) — password required. Once inside, [sign in to the forum](https://www.lead-dbs.org/dev/forum/) with a code sent to your email.

## Run locally

Install [Hugo Extended](https://github.com/gohugoio/hugo/releases) (CI uses 0.169.0).
From the repository root, run `hugo server` and open [localhost:1313](http://localhost:1313/).
Hugo reloads the page when you save a file.

### Forum

The [forum](server/forum/) uses the [same header, navigation and styles](layouts/forum.html) as the rest of the site.
The local demo starts its own server and requires Composer and PHP 8.2+ with `mbstring` and `pdo_sqlite`.

```sh
composer install --working-dir=server/forum --no-dev --no-plugins --no-scripts
tools/forum_preview.sh
```

Open [127.0.0.1:1378/forum/](http://127.0.0.1:1378/forum/). The local demo displays sign-in codes
on the page and sends no email. Use `team@example.org` to try moderation.

## Editing

You can [edit in the browser with Pages CMS](docs/editors.md) or work directly in the repository.

| Content | Files | Guide |
| --- | --- | --- |
| Pages and news | [Markdown and images](content/) | [Editing pages](docs/editing.md) |
| Manual | [Chapters](content/manual/), [chapter order](data/manual.json) | [Manual](docs/manual.md) |
| Downloads | [Current release](data/release.yaml), [release history](data/releases.yaml) | [Release checklist](docs/editing.md#cut-a-release) |
| Events | [Events](data/events.yaml) | [Workshops and meetings](docs/editing.md#events) |
| Publications | [Papers](data/papers.yaml) | [Bibliography updates](docs/editing.md#what-keeps-itself-current) |
| Menus and settings | [hugo.toml](hugo.toml) | [Site structure](docs/structure.md) |
| Templates and styles | [Layouts](layouts/), [CSS](assets/css/) | [Design](docs/design.md) |
| Home page and gallery | [Home page](content/_index.md), [gallery](data/gallery.yaml) | [Media](docs/home-and-media.md) |

### Page types

Run `hugo new content about/my-page/index.md` to create a page. Set its title and description in the
front matter. The default `doc` layout adds a table of contents when a page has three or more `##` headings.

Use `layout` to select a [page type](layouts/_partials/page-type.html) such as `manual`, `hub`, `showcase` or `event`.
The layout controls the sidebar and table of contents. Use [`next`](layouts/_partials/next-steps.html) for up to three related links outside the current section.

## Checks

The site checker scans the Hugo build for broken links, redirects and missing metadata.

```sh
hugo --gc --minify
python3 .github/scripts/check-site.py public https://www.lead-dbs.org/
```

Pull requests also run [content, design and browser checks](.github/workflows/checks.yml)
and [backend tests](.github/workflows/backend.yml). See the [forum guide](server/forum/README.md#local-checks)
for the HTTP and browser tests.

## Deployment

Pushes to `main` rebuild both previews. [GitHub Pages](.github/workflows/pages.yml) publishes the static site.
[Hetzner](.github/workflows/deploy-dev.yml) also runs the PHP forum under `/dev/forum/`.

The [launch guide](docs/launch.md) covers the switch from WordPress, existing download and newsletter links,
and rollback. The [forum](server/forum/README.md), [forms](server/forms/README.md) and
[analytics](server/analytics/README.md) each have separate setup instructions.
See [community settings](docs/community.md) for the forum, Slack and newsletter options.
