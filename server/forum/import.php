<?php
declare(strict_types=1);

// Brings questions of the old forum in, without names, from a file prepared by hand (Forum::import says what it holds).
// Run again, it adds only what has never been here. On the server:
//   LEAD_FORUM_CONFIG=/…/lead-forum/config.json php import.php old-forum.json
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/Text.php';
require_once __DIR__ . '/Forum.php';
mb_internal_encoding('UTF-8');
$forum = new LeadForum\Forum(LeadForum\Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, ''));
$topics = json_decode((string) file_get_contents($argv[1] ?? ''), true, 16, JSON_THROW_ON_ERROR);
echo $forum->import($topics), ' of ', count($topics), " questions are new\n";
