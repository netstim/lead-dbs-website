<?php
declare(strict_types=1);

// The forum's daily care, by cron (README.md):   php care.php          a copy of the database, and an end to what has run out
// After a mistake or a damaged file:             php care.php restore /…/lead-forum/backup-2027-01-31.sqlite
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/Text.php';
require_once __DIR__ . '/Forum.php';
mb_internal_encoding('UTF-8');
// a failure ends with an error, so that cron tells
set_exception_handler(static function (Throwable $e): void { fwrite(STDERR, 'Lead forum: ' . $e->getMessage() . "\n"); exit(1); });
$config = LeadForum\Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, '');
if (($argv[1] ?? '') === 'check') {
    if (!is_file($config['database'])) throw new RuntimeException('No existing forum database.');
    $health = (new LeadForum\Forum($config, true))->health();
    echo json_encode($health, JSON_THROW_ON_ERROR), "\n";
    exit($health['issues'] ? 1 : 0);
}
if (($argv[1] ?? '') === 'restore') {
    $edited = LeadForum\Forum::restore($config, $argv[2] ?? '', ($argv[3] ?? '') === 'anyway');
    echo "put back; the file it replaced is beside it as replaced-….sqlite: delete it when all is well\n";
    if ($edited) echo "$edited edited since the copy was made: hidden, with the words from before; read and publish them on the forum's page \"Hidden\"\n";
} else (new LeadForum\Forum($config))->care(true);
