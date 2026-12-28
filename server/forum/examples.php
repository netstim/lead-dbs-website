<?php
declare(strict_types=1);

// Three examples for the preview (tools/forum_preview.sh), made from the manual's common questions; never for the live site.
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
$team = $person('team@example.org', 'Example team member');
$asker = $person('asker@example.org', 'Example user');
$publish = static fn(array $post) => $post['state'] === 'live' ? $post : $forum->act('approve', $post['id'], $team, Forum::seen($post));

$one = $forum->ask($asker, 'Why is the VTA not calculated after I press the button?', "I localized the electrodes and opened the stimulation window, but no VTA appears. MATLAB prints an error:\n\n```\nError using horzcat\nDimensions of arrays being concatenated are not consistent.\n```\n\nLead-DBS 3.2, MATLAB R2024b, macOS 15.");
$publish($one);
$answer = $forum->answer($team, $one['topic'], "Two things to check first:\n\n1. The path of the patient folder holds **no spaces or special characters**.\n2. The model is installed: open *Install* and look for SimBio/FieldTrip.\n\nThe [common questions](https://www.lead-dbs.org/manual/common-questions/) describe both.");
$forum->act('solve', $answer['id'], $asker, Forum::seen($answer));
$two = $forum->ask($asker, 'My DICOM images do not show up after the import', "I dropped the folder into the import window. The list stays empty and there is no error. Do the files need the ending `.dcm`?");
$publish($two);
$forum->answer($team, $two['topic'], "They don't. Is the folder still a ZIP file, or on a network drive? Copy it to your computer, unpack it and try again.");
$three = $forum->ask($asker, 'Which atlas should I use to show the subthalamic nucleus?', "I would like to show electrodes in the STN for a group of patients in MNI space. Which atlas do people use for figures?");
$publish($three);
echo "three examples\n";
