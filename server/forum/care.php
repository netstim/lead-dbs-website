<?php
declare(strict_types=1);

// The forum's daily care, by cron (README.md):   php care.php          a copy of the database, and an end to what has run out
// After a mistake or a damaged file:             php care.php restore /…/lead-forum/backup-2027-01-31.sqlite
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/Text.php';
require_once __DIR__ . '/Forum.php';
mb_internal_encoding('UTF-8');
$config = LeadForum\Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, '');
if (($argv[1] ?? '') === 'restore') {
    LeadForum\Forum::restore($config, (string) realpath($argv[2] ?? ''));
    echo "put back; the file it replaced is beside it as replaced-….sqlite: delete it when all is well\n";
} else (new LeadForum\Forum($config))->care(true);
