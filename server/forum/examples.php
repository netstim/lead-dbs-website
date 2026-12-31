<?php
declare(strict_types=1);

// Synthetic conversations for the preview (tools/forum_preview.sh), never for the live site.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/Text.php';
require_once __DIR__ . '/Forum.php';

use LeadForum\Forum;

mb_internal_encoding('UTF-8');
$config = Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, '');
if (!$config['demo']) exit("only for a preview\n");
$forum = new Forum($config);
$person = static function (string $email, string $name) use ($forum): array {
    ['id' => $id, 'code' => $code] = $forum->code($email, $name, null);
    return $forum->enter($id, $code)['person'];
};
$team = $person('team@example.org', 'Jamie Doe');
if (in_array('admin@example.org', $config['admins'], true)) $person('admin@example.org', 'Noah Ellis');
$asker = $person('asker@example.org', 'Alex Lee');
$publish = static fn(array $post) => $post['state'] === 'live' ? $post : $forum->act('approve', $post['id'], $team, Forum::seen($post));

$install = $person('install@example.org', 'Sam Miller');
$start = $forum->ask($install, 'Why does Lead-DBS not start after an update?', 'MATLAB starts as usual, but I can no longer open Lead-DBS. Where should I look first?', 'start');
$publish($start);
$fix = $forum->answer($team, $start['topic'], 'Check the MATLAB path and follow the [installation troubleshooting steps](/manual/common-questions/#lead-dbs-does-not-start).');
$forum->act('solve', $fix['id'], $install, Forum::seen($fix));
$download = $forum->ask($person('files@example.org', 'Sophie Klein'), 'Where can I download the data files?', 'My download stopped partway through. Is there a second source for the data files?', 'start');
$publish($download);
$atlas = $forum->ask($person('atlas@example.org', 'Daniel Weber'), 'Which atlas should I use to show the subthalamic nucleus?', "I would like to show electrodes in the STN for a group of patients in MNI space. Which atlas do people use for figures?", 'group');
$publish($atlas);
$dicom = $forum->ask($person('import@example.org', 'Maria Chen'), 'My DICOM images do not show up after the import', "I dropped the folder into the import window. The list stays empty and there is no error. Do the files need the ending `.dcm`?", 'imaging');
$publish($dicom);
$forum->answer($team, $dicom['topic'], "They don't. Is the folder still a ZIP file, or on a network drive? Copy it to your computer, unpack it and try again.");
$vta = $forum->ask($asker, 'Why is the VTA not calculated after I press the button?', "I localized the electrodes and opened the stimulation window, but no VTA appears. MATLAB prints an error:\n\n```\nError using horzcat\nDimensions of arrays being concatenated are not consistent.\n```\n\nLead-DBS 3.2, MATLAB R2024b, macOS 15.", 'stimulation');
$publish($vta);
$answer = $forum->answer($team, $vta['topic'], "Two things to check first:\n\n1. The path of the patient folder holds **no spaces or special characters**.\n2. The model is installed: open *Install* and look for SimBio/FieldTrip.\n\nThe [common questions](https://www.lead-dbs.org/manual/common-questions/) describe both.");
$forum->act('solve', $answer['id'], $asker, Forum::seen($answer));

$mira = $person('mira@example.org', 'Mira Chen');
$camera = $forum->ask($mira, 'How do I reuse a camera angle across subjects?', 'I’m making a figure for our group meeting. Can I save these two views and reuse them for each subject?', 'visualization', true);
$publish($camera);
$publish($forum->answer($person('lena@example.org', 'Lena Park'), $camera['topic'], 'I was looking for this too. Are you exporting from the 3D viewer or taking screenshots?'));
$publish($forum->answer($mira, $camera['topic'], 'The 3D viewer. I can match the angle by eye, but I want both views to stay consistent.'));
$offer = $publish($forum->answer($install, $camera['topic'], 'I saved the camera settings with my figure. I can share a small example from the demo dataset.'));
$forum->follow($asker, $camera['topic'], true);

// Give the demo moderator both a first submission and a report on a specific reply.
$forum->ask($person('recon@example.org', 'Amira Shah'), 'Can I adjust a single contact after reconstruction?',
    'I’m working with the example dataset. Can I adjust just one contact without starting the reconstruction again?', 'reconstruction');
$forum->report($asker, $offer['id']);
echo "six published questions and two items to review\n";
