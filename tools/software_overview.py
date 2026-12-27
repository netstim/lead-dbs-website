"""One page for the team from the collector's report: who opens the Python version, and which steps fail.

  python3 tools/software_overview.py /private/lead-analytics/reports/usage.json overview.html

Reads the aggregate report of tools/analytics_ops.py and writes a single HTML file without scripts or requests.
Private: for the team, not for the website.
"""
import argparse
import html
import json
from pathlib import Path

TOP = 12   # rows of a list before the rest is summed up
SYSTEMS = {'macos': 'macOS', 'windows': 'Windows', 'linux': 'Linux', 'other': 'Other'}
STYLE = '''
:root { color-scheme: dark; }
body { margin: 0 auto; max-width: 1080px; padding: 64px 24px; background: #000; color: #f5f7f8; font: 16px/1.5 Inter, system-ui, sans-serif; }
h1 { font-size: 36px; font-weight: 500; letter-spacing: -.02em; margin: 0 0 8px; }
h2 { font-size: 22px; font-weight: 500; margin: 56px 0 12px; }
p, small, th { color: #9da5a8; font-weight: 400; font-size: 14px; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 10px 0; text-align: left; border-bottom: 1px solid #23282a; }
th + th, td + td { text-align: right; padding-left: 16px; font-variant-numeric: tabular-nums; }
@media (min-width: 640px) { th + th, td + td { width: 6em; } }
@media (max-width: 639px) { body { padding: 40px 16px; } table { font-size: 14px; } th { font-size: 12px; } th + th, td + td { padding-left: 12px; } }
svg { display: block; width: 100%; height: 160px; }
.lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px 48px; }
.high { color: #f0776c; }
'''


def table(head, rows):
    cells = lambda tag, row: ''.join(f'<{tag}>{cell}</{tag}>' for cell in row)
    return f'<table><tr>{cells("th", head)}</tr>' + ''.join(f'<tr>{cells("td", row)}</tr>' for row in rows) + '</table>'


def ranked(title, counts, name=lambda key: key):
    """The most frequent first; what does not fit is one last row."""
    rows = sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))
    shown = [(html.escape(name(key)), f'{n:,}') for key, n in rows[:TOP]]
    if rows[TOP:]:
        shown.append((f'{len(rows) - TOP} more', f'{sum(n for _, n in rows[TOP:]):,}'))
    return f'<div>{table((title, "Openings"), shown)}</div>'


def curve(days):
    """Openings per month: a day alone is too few to read."""
    months = {}
    for day, n in days.items():
        months[day[:7]] = months.get(day[:7], 0) + n
    if not months:
        return ''
    top, width = max(months.values()), 1000 / len(months)
    bars = ''.join(f'<rect x="{i * width:.1f}" y="{160 - 150 * n / top:.1f}" width="{max(width - 3, 1):.1f}" height="{150 * n / top:.1f}" fill="#6a96f5">'
                   f'<title>{month}: {n:,}</title></rect>' for i, (month, n) in enumerate(sorted(months.items())))
    return (f'<svg viewBox="0 0 1000 160" preserveAspectRatio="none" role="img" aria-label="Openings per month">{bars}</svg>'
            f'<small>{min(months)} to {max(months)}, highest month {top:,}</small>')


def steps(counts):
    rows = []
    for step, ends in sorted(counts.items(), key=lambda pair: -sum(pair[1].values())):
        done, failed, stopped = (ends.get(key, 0) for key in ('finished', 'failed', 'cancelled'))
        share = failed / (done + failed) if done + failed else 0
        rows.append((html.escape(step.replace('_', ' ')), f'{done:,}', f'{failed:,}', f'{stopped:,}',
                     f'<span{" class=high" if share >= .1 else ""}>{share:.0%}</span>'))
    return table(('Step', 'Finished', 'Failed', 'Cancelled', 'Fail rate'), rows)


def page(report):
    products = report.get('software') or {}
    parts = []
    for product, data in products.items():
        opened = sum(data['opened'].values())
        parts.append(
            f'<h1>{html.escape(product)}</h1>'
            f'<p>{opened:,} openings up to {html.escape(report["to"])}, one per network address and day, '
            'from those who said yes. Not a number of people.</p>' + curve(data['opened'])
            + '<h2>Steps</h2>' + (steps(data['steps']) if data['steps'] else '<p>None yet.</p>')
            + ('<h2>What went wrong</h2>' + table(('Step and type of error', 'Times'),
               [(html.escape(key.replace('_', ' ', key.split(' ')[0].count('_'))), f'{n:,}')
                for key, n in sorted(data['errors'].items(), key=lambda pair: -pair[1])[:TOP]]) if data['errors'] else '')
            + '<h2>Where it runs</h2><div class="lists">'
            + ranked('Version', data['versions']) + ranked('System', data['systems'], lambda key: SYSTEMS.get(key, key))
            + ranked('Country', data['countries'], lambda key: 'Unknown' if key == 'ZZ' else key) + '</div>')
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            f'<meta name="robots" content="noindex"><title>Software use</title><style>{STYLE}</style>'
            + (''.join(parts) or '<h1>Software use</h1><p>Nothing received yet.</p>') + '</html>\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('report', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.write_text(page(json.loads(args.report.read_text())), encoding='utf-8')
    print(f'{args.output} written')
