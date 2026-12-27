<?php
declare(strict_types=1);
namespace LeadForum;

/** What people write, as HTML: escaped first, then a small part of Markdown. No pictures, no HTML of their own. */
final class Text
{
    public static function e(string $s): string
    {
        return htmlspecialchars($s, ENT_QUOTES | ENT_HTML5 | ENT_SUBSTITUTE, 'UTF-8');
    }

    public static function html(string $text): string
    {
        $out = '';
        $parts = preg_split('/^```[^\n]*\n(.*?)^```[ \t]*$/ms', self::lines($text) . "\n", -1, PREG_SPLIT_DELIM_CAPTURE);
        foreach ($parts as $i => $part) {
            $out .= $i % 2 ? '<pre><code>' . self::e(rtrim($part, "\n")) . '</code></pre>' : self::blocks($part);
        }
        return $out;
    }

    /** the first words as the page shows them, without marks, for lists, emails and search engines: 2*3 > 4 stays what it is */
    public static function plain(string $text, int $length = 160): string
    {
        $words = strip_tags(preg_replace('~</?(?:p|pre|ul|ol|li|blockquote|br)\b[^>]*>~', ' ', self::html($text)));
        $text = trim(preg_replace('/\s+/u', ' ', html_entity_decode($words, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
        if (mb_strlen($text) <= $length) return $text;
        return rtrim(preg_replace('/\s+\S*$/u', '', mb_substr($text, 0, $length)), ' .,;:') . '…';
    }

    public static function lines(string $text): string
    {
        return str_replace(["\r\n", "\r"], "\n", $text);
    }

    private static function blocks(string $text): string
    {
        $out = '';
        foreach (preg_split('/\n{2,}/', trim($text, "\n")) as $block) {
            if (trim($block) === '') continue;
            $lines = explode("\n", $block);
            $all = static fn(string $re): bool => !array_filter($lines, static fn(string $l): bool => !preg_match($re, $l));
            if ($all('/^\s*[-*] \S/')) {
                $out .= '<ul>' . implode('', array_map(static fn($l) => '<li>' . self::line(preg_replace('/^\s*[-*] /', '', $l)) . '</li>', $lines)) . '</ul>';
            } elseif ($all('/^\s*\d{1,3}[.)] \S/')) {
                // the number it starts with: a list with a paragraph between its points goes on counting
                $start = (int) trim($lines[0]);
                $out .= '<ol' . ($start > 1 ? " start=\"$start\"" : '') . '>' . implode('', array_map(static fn($l) => '<li>' . self::line(preg_replace('/^\s*\d+[.)] /', '', $l)) . '</li>', $lines)) . '</ol>';
            } elseif ($all('/^>/')) {
                $out .= '<blockquote><p>' . implode('<br>', array_map(static fn($l) => self::line(preg_replace('/^> ?/', '', $l)), $lines)) . '</p></blockquote>';
            } else {
                $out .= '<p>' . implode('<br>', array_map(self::line(...), $lines)) . '</p>';
            }
        }
        return $out;
    }

    private static function line(string $line): string
    {
        // code first, and nothing inside it is read any further
        $out = '';
        foreach (preg_split('/`([^`\n]+)`/', $line, -1, PREG_SPLIT_DELIM_CAPTURE) as $i => $part) {
            if ($i % 2) { $out .= '<code>' . self::e($part) . '</code>'; continue; }
            // links next: [words](address), also to a page of this site (/manual/…), and bare addresses
            foreach (preg_split('~(\[[^\]\n]+\]\((?:https?://|/(?![/\\\\]))[^\s()<>"]*\)|https?://[^\s<>"]+[^\s<>".,;:!?)\]\'])~', $part, -1, PREG_SPLIT_DELIM_CAPTURE) as $k => $bit) {
                if ($k % 2) {
                    preg_match('~^\[([^\]]+)\]\((.+)\)$~', $bit, $m);
                    $to = $m[2] ?? $bit;
                    $out .= '<a href="' . self::e($to) . '" rel="nofollow ugc noopener">' . self::e($m[1] ?? $bit) . '</a>';
                } else {
                    $out .= preg_replace(['/\*\*(\S(?:.*?\S)?)\*\*/', '/(?<![\w*])\*(\S(?:.*?\S)?)\*(?![\w*])/'], ['<strong>$1</strong>', '<em>$1</em>'], self::e($bit));
                }
            }
        }
        return $out;
    }
}
