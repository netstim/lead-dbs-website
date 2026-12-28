<?php
declare(strict_types=1);

// Pair or revoke an operator-approved address from a private terminal. No web enrollment or email recovery.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/Forum.php';
require_once __DIR__ . '/vendor/autoload.php';

use LeadForum\Forum;
use OTPHP\TOTP;

umask(0077);
$action = $argv[1] ?? '';
if (!in_array($action, ['pair', 'revoke'], true) || !stream_isatty(STDIN) || !stream_isatty(STDOUT)) {
    fwrite(STDERR, "Run php moderator.php pair or revoke in a private terminal.\n");
    exit(1);
}
$config = Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, '');
if ($config['demo']) exit("Demo accounts have no authenticator.\n");
$folder = dirname($config['database']);
$file = $folder . '/authenticators.json';
$lock = fopen($folder . '/pair.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) throw new RuntimeException('Another operator is pairing a device.');
$config = Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, '');
$factors = $config['factors'];
echo "Confirmed moderator email for ", $config['site'], ":\n";
$email = Forum::email(trim((string) fgets(STDIN)));
if ($action === 'pair') {
    if (!in_array($email, $config['candidates'], true)) exit("Confirm the team list in the private configuration first.\n");
    if (isset($factors[$email])) exit("Already paired. Revoke the old device before replacing it.\n");
    $totp = TOTP::generate(secretSize: 20);
    echo "Enter this setup key privately in the moderator's authenticator (time based, 6 digits, 30 seconds).\n",
         $totp->getSecret(), "\nEnter the current code from that device to confirm.\n";
    if (!$totp->verify(trim((string) fgets(STDIN)))) exit("Code did not match. Nothing saved.\n");
    $factors[$email] = $totp->getSecret();
} else {
    if (!isset($factors[$email])) exit("No device is paired.\n");
    unset($factors[$email]);
}
$tmp = tempnam($folder, 'pair-');
try {
    $data = json_encode($factors, JSON_THROW_ON_ERROR);
    if (!$tmp || dirname($tmp) !== realpath($folder) || file_put_contents($tmp, $data) !== strlen($data) || !rename($tmp, $file)) {
        throw new RuntimeException('Could not save the change.');
    }
} finally {
    if ($tmp && is_file($tmp)) unlink($tmp);
}
echo "Saved. Sign in again. Clear the private terminal scrollback.\n";
