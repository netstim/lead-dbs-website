<?php
declare(strict_types=1);
namespace LeadForum;

use InvalidArgumentException;
use PDO;
use RuntimeException;

require_once __DIR__ . '/Administration.php';
require_once __DIR__ . '/Updates.php';
require_once __DIR__ . '/MailStats.php';

/** What a person can put right; the message is shown to them. */
final class Problem extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 400, public readonly string $field = '', public readonly int $retryAfter = 0)
    {
        parent::__construct($message);
    }
}

/** The forum's memory: a SQLite file outside the web root. It knows people, codes, sessions, questions and answers, not HTML. */
final class Forum
{
    use Administration, Updates;

    public const TITLE = 140, BODY = 20000, NAME = 60, INSTITUTION = 120;
    public const CATEGORIES = ['start' => 'Getting started', 'imaging' => 'Imaging', 'reconstruction' => 'Reconstruction',
        'stimulation' => 'Stimulation', 'visualization' => 'Visualization', 'group' => 'Lead Group'];
    /** what somebody can choose in their account; everything is optional but a name */
    public const TITLES = ['Dr.', 'PD Dr.', 'Prof.', 'Prof. Dr.'], DEGREES = ['BSc', 'MSc', 'MD', 'MBBS', 'DO', 'PhD', 'MD, PhD', 'MBBS, PhD'],
        POSITIONS = ['Student', 'PhD student', 'Postdoc', 'Research scientist', 'Group leader', 'Assistant professor', 'Associate professor', 'Professor', 'Resident physician', 'Clinical fellow', 'Neurologist', 'Neurosurgeon', 'Psychiatrist', 'Neuroradiologist', 'Neuropsychologist', 'Medical physicist', 'Engineer', 'Nurse'],
        SHOWN = ['full', 'title', 'initial', 'first', 'own'], PROFILE = ['first' => '', 'last' => '', 'shown' => 'full', 'title' => '', 'degree' => '', 'position' => '', 'institution' => ''];
    private const DESIGN = 11, CODE_MINUTES = 20, CODE_TRIES = 6;
    public const MEMBER_MAX = 2592000, TEAM_MAX = 28800;  // 30 days and 8 hours
    private const MEMBER_IDLE = 604800, TEAM_IDLE = 1800;
    private const SESSION_SCHEMA = "CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        seen INTEGER NOT NULL, started INTEGER NOT NULL, factor TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS used_steps (factor TEXT PRIMARY KEY, step INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS audit (at INTEGER NOT NULL, actor INTEGER NOT NULL, action TEXT NOT NULL, target INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS reports (post INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE, at INTEGER NOT NULL);";
    private PDO $db;

    /** @param array $config see config() */
    public function __construct(private readonly array $config, bool $care = false)
    {
        if (is_file(dirname($config['database']) . '/maintenance') && !$care) throw new RuntimeException('maintenance');
        if (!$care && is_file(dirname($config['database']) . '/closed')) throw new RuntimeException('closed while a copy is put back');
        $before = umask(0077);
        try {
            $this->db = new PDO('sqlite:' . $config['database'], null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
            $this->db->exec('PRAGMA busy_timeout=4000; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;');
            $made = (int) $this->value('PRAGMA user_version');
            if ($made === 0) $this->build();
            // a change of the tables needs its own step here
            elseif ($made >= 5 && $made < self::DESIGN) $this->together(function () {
                $version = (int) $this->value('PRAGMA user_version');
                if ($version === self::DESIGN) return;   // somebody else was faster
                if ($version < 5 || $version > self::DESIGN) throw new RuntimeException('the database is of another version');
                if ($version < 9) {
                    if (!in_array('profile', array_column($this->run('PRAGMA table_info(people)')->fetchAll(), 'name'), true)) $this->db->exec('ALTER TABLE people ADD COLUMN profile TEXT NOT NULL DEFAULT \'{}\'');
                    // Older sessions have neither a start time nor a verified moderator factor.
                    $this->db->exec('DROP TABLE IF EXISTS sessions; ' . self::SESSION_SCHEMA . ' DROP TABLE IF EXISTS drafts');
                }
                $columns = array_column($this->run('PRAGMA table_info(topics)')->fetchAll(), 'name');
                if (!in_array('category', $columns, true)) $this->db->exec("ALTER TABLE topics ADD COLUMN category TEXT NOT NULL DEFAULT ''");
                if (!in_array('illustrations', $columns, true)) $this->db->exec('ALTER TABLE topics ADD COLUMN illustrations INTEGER NOT NULL DEFAULT 0');
                $this->db->exec(self::UPDATE_SCHEMA . ' PRAGMA user_version=' . self::DESIGN);
            });
            elseif ($made !== self::DESIGN) throw new RuntimeException('the database is of another version');
        } finally {
            umask($before);
        }
    }

    /** the private configuration (README.md): LEAD_FORUM_CONFIG, or the path that where.php in this folder returns, or lead-forum/config.json beside the web root */
    public static function config(?string $path, string $root): array
    {
        if (!$path && is_file(__DIR__ . '/where.php')) $path = require __DIR__ . '/where.php';
        if (!$path && $root === '') throw new RuntimeException('name the configuration in LEAD_FORUM_CONFIG');
        $path = $path ?: dirname((string) realpath($root)) . '/lead-forum/config.json';
        $c = json_decode((string) @file_get_contents($path), true);
        if (!is_array($c)) throw new RuntimeException('no configuration');
        foreach (['database', 'key', 'site', 'from'] as $k) if (!is_string($c[$k] ?? null) || $c[$k] === '') throw new RuntimeException("no $k");
        if (strlen($c['key']) < 32 || str_starts_with($c['key'], 'replace ')) throw new RuntimeException('the key is too short');
        if (!preg_match('~^https?://[^/]+~', $c['site'], $origin)) throw new RuntimeException('site is not an address');
        $c += ['origins' => $origin, 'team' => [], 'approve_first' => true, 'delivery' => 'mail', 'demo' => false, 'envelope_sender' => false, 'backups' => true];
        $web = $root === '' ? false : realpath($root);   // on the command line there is no web root, and realpath('') is the folder one is in
        foreach ([$path, $c['database']] as $file) {
            $real = realpath($file) ?: realpath(dirname($file));
            if ($real === false || ($web && ($real === $web || str_starts_with($real, $web . '/')))) throw new RuntimeException('private files belong outside the web root');
        }
        $local = in_array(parse_url($c['site'], PHP_URL_HOST), ['127.0.0.1', 'localhost', '::1', '[::1]'], true);
        if (!in_array($c['delivery'], ['mail', 'outbox'], true) || (!$local && !str_starts_with($c['site'], 'https://'))) throw new RuntimeException('invalid delivery or site');
        if ($c['delivery'] === 'outbox') {
            $out = realpath($c['outbox'] ?? '') ?: realpath(dirname($c['outbox'] ?? ''));
            if (empty($c['outbox']) || !$out || ($web && ($out === $web || str_starts_with($out, $web . '/')))) throw new RuntimeException('the outbox must be private');
        }
        if ($c['demo'] && ($c['delivery'] !== 'outbox' || (!$local && !str_ends_with(parse_url($c['site'], PHP_URL_HOST), '.ts.net')))) throw new RuntimeException('demo requires a private preview and a local outbox');
        if ($c['origins'] !== [$origin[0]]) throw new RuntimeException('only the configured site may submit forms');
        $c += ['review_all' => true, 'alerts' => $c['team']];
        $c['team'] = array_unique(array_map(self::email(...), $c['team']));
        $c['candidates'] = $c['team'];
        $c['from'] = self::email($c['from']);
        if (!$c['demo'] && $c['delivery'] === 'mail' && $c['review_all'] !== true) throw new RuntimeException('member content must be reviewed');
        $c['factors'] = [];
        if (!$c['demo']) {
            // Being proposed as a moderator is insufficient. Pairing is done privately by the operator.
            $file = dirname($c['database']) . '/authenticators.json';
            if (is_file($file)) {
                if (is_link($file) || (fileperms($file) & 0077)) throw new RuntimeException('authenticator file must be private');
                $c['factors'] = json_decode(file_get_contents($file), true, 16, JSON_THROW_ON_ERROR);
                if (!is_array($c['factors'])) throw new RuntimeException('invalid authenticator file');
                foreach ($c['factors'] as $secret) if (!is_string($secret) || !preg_match('/^[A-Z2-7]{32,}$/D', $secret)) throw new RuntimeException('invalid authenticator');
            }
            $c['team'] = array_keys(array_intersect_key($c['factors'], array_flip($c['team'])));
        }
        $c['alerts'] = array_intersect($c['team'], array_map(self::email(...), $c['alerts']));
        $c['path'] = $path;
        return self::staffSettings($c);
    }

    /** numbers are never given twice (AUTOINCREMENT): an old page or a bookmark must not reach something else */
    private function build(): void
    {
        $this->db->exec('PRAGMA journal_mode=WAL; BEGIN IMMEDIATE;
            CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, name TEXT NOT NULL, created INTEGER NOT NULL, blocked INTEGER NOT NULL DEFAULT 0, mail INTEGER NOT NULL DEFAULT 1, profile TEXT NOT NULL DEFAULT \'{}\');
            CREATE TABLE IF NOT EXISTS codes (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, code TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, draft TEXT);

            CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, person INTEGER REFERENCES people(id) ON DELETE SET NULL, created INTEGER NOT NULL, active INTEGER NOT NULL, answer INTEGER, closed INTEGER NOT NULL DEFAULT 0, old INTEGER UNIQUE, category TEXT NOT NULL DEFAULT \'\', illustrations INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, topic INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE, person INTEGER REFERENCES people(id) ON DELETE SET NULL, body TEXT NOT NULL, created INTEGER NOT NULL, edited INTEGER, state TEXT NOT NULL DEFAULT \'live\' CHECK (state IN (\'live\', \'held\', \'hidden\')), team INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 1);
            CREATE TABLE IF NOT EXISTS follows (person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, topic INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE, mail INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (person, topic));
            CREATE TABLE IF NOT EXISTS imported (old INTEGER PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS copy (taken INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS rates (what TEXT NOT NULL, at INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS posts_topic ON posts(topic, id); CREATE INDEX IF NOT EXISTS topics_active ON topics(active); CREATE INDEX IF NOT EXISTS rates_what ON rates(what, at);
            ' . self::SESSION_SCHEMA . self::UPDATE_SCHEMA . ' PRAGMA user_version=' . self::DESIGN . '; COMMIT;');
    }

    private function run(string $sql, array $with = []): \PDOStatement
    {
        try {
            $s = $this->db->prepare($sql);
            $s->execute($with);
            return $s;
        } catch (\PDOException $e) {
            throw self::busy($e);
        }
    }

    /** somebody else is writing for longer than we wait (SQLITE_BUSY, SQLITE_LOCKED): the form comes back with its text */
    private static function busy(\PDOException $e): \Throwable
    {
        return in_array($e->errorInfo[1] ?? 0, [5, 6], true) ? new Problem('The forum is busy. Please send it again.', 503) : $e;
    }

    private function value(string $sql, array $with = []): mixed
    {
        return $this->run($sql, $with)->fetchColumn();
    }

    private function together(callable $do): mixed
    {
        $this->run('BEGIN IMMEDIATE');
        try {
            $result = $do();
            $this->db->exec('COMMIT');
            return $result;
        } catch (\Throwable $e) {
            $this->db->exec('ROLLBACK');
            throw $e;
        }
    }

    private function keyed(string $what): string
    {
        return hash_hmac('sha256', $what, $this->config['key']);
    }

    // ---------------------------------------------------------------- what people type

    public static function email(string $text): string
    {
        $email = mb_strtolower(trim($text));
        if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) throw new Problem('Enter a valid email address.', field: 'email');
        return $email;
    }

    private static function one(string $text, int $most, string $field, string $missing): string
    {
        if (!mb_check_encoding($text, 'UTF-8')) throw new Problem($missing, field: $field);
        $text = trim(preg_replace('/[\p{C}\s]+/u', ' ', $text));
        if ($text === '') throw new Problem($missing, field: $field);
        if (mb_strlen($text) > $most) throw new Problem("At most $most characters.", field: $field);
        return $text;
    }

    public static function name(string $text, string $field = 'name'): string
    {
        $name = self::one($text, self::NAME, $field, 'Enter the name to show beside your posts.');
        if (str_contains($name, '@') || str_contains($name, '://')) throw new Problem('Enter a name, not an address: everyone can see it.', field: $field);
        // the badge says who is in the team; a name must not. "New member" is an account that has no name yet
        if (preg_match('/lead[\s_-]*dbs|\b(?:admin|moderator|administrator)\b|^(?:new|former) member$/i', $name)) throw new Problem('Enter your own name.', field: $field);
        return $name;
    }

    private static function profile(?string $kept): array
    {
        return array_intersect_key((json_decode($kept ?? '', true) ?: []) + self::PROFILE, self::PROFILE);
    }

    /** the name as somebody wants it shown: Anna Schmidt, Dr. Anna Schmidt, Anna S., Anna; "own" is not made from the others */
    public static function shown(string $how, array $p): string
    {
        return trim(match ($how) {
            'title' => "{$p['title']} {$p['first']} {$p['last']}",
            'initial' => $p['first'] . ($p['last'] === '' ? '' : ' ' . mb_strtoupper(mb_substr($p['last'], 0, 1)) . '.'),
            'first' => $p['first'],
            default => "{$p['first']} {$p['last']}",
        });
    }

    /** @return array{0: string, 1: array} the name everyone sees, and the profile, from what somebody typed in their account */
    public static function account(array $said): array
    {
        $p = array_map('trim', array_intersect_key($said, self::PROFILE)) + self::PROFILE;
        foreach (['first' => self::NAME, 'last' => self::NAME, 'institution' => self::INSTITUTION] as $k => $most) if ($p[$k] !== '') $p[$k] = self::one($p[$k], $most, $k, 'Enter this again, please.');
        foreach (['title' => self::TITLES, 'degree' => self::DEGREES, 'position' => self::POSITIONS] as $k => $all) if (!in_array($p[$k], $all, true)) $p[$k] = '';
        if (!in_array($p['shown'], self::SHOWN, true)) $p['shown'] = 'full';
        if (preg_match('~@|://|www\.|lead[\s_-]*dbs[\s_-]*team~i', $p['institution'])) throw new Problem('Enter the name of your institution only.', field: 'institution');
        return [$p['shown'] === 'own' ? self::name($said['own'] ?? '', 'own') : self::name(self::shown($p['shown'], $p), 'first'), $p];
    }

    public static function category(string $key): string
    {
        if ($key !== '' && !isset(self::CATEGORIES[$key])) throw new Problem('Choose a category from the list.', field: 'category');
        return $key;
    }

    public static function title(string $text): string
    {
        $title = self::one($text, self::TITLE, 'title', 'Enter your question in one sentence.');
        if (mb_strlen($title) < 12) throw new Problem('Say a little more, so that others find the question.', field: 'title');
        return $title;
    }

    public static function body(string $text): string
    {
        if (!mb_check_encoding($text, 'UTF-8')) throw new Problem('Write your message.', field: 'body');
        $text = trim(preg_replace('/[^\P{C}\n\t]+/u', '', Text::lines($text)));
        if ($text === '') throw new Problem('Write your message.', field: 'body');
        if (mb_strlen($text) > self::BODY) throw new Problem('This is too long. Attach only the part of the log around the error.', field: 'body');
        return $text;
    }

    /** counts something and refuses it when it comes too often; who is kept as a keyed hash, for a day at most */
    public function limit(string $what, string $who, int $most, int $seconds): void
    {
        $now = time();
        $key = $what . ':' . $this->keyed(gmdate('Ymd', $now) . $who);
        $previous = $what . ':' . $this->keyed(gmdate('Ymd', $now - $seconds) . $who);
        $this->run('DELETE FROM rates WHERE at < ?', [$now - 86400]);
        // Count across midnight without retaining long-lived identifiers.
        $added = $this->run('INSERT INTO rates SELECT ?, ? WHERE
            (SELECT COUNT(*) FROM rates WHERE what IN (?, ?) AND at > ?) < CAST(? AS INTEGER)',
            [$key, $now, $key, $previous, $now - $seconds, $most]);
        if ($added->rowCount()) return;
        $first = $this->value('SELECT MIN(at) FROM rates WHERE what IN (?, ?) AND at > ?', [$key, $previous, $now - $seconds]);
        $wait = max(1, (int) $first + $seconds - $now);
        $minutes = (int) ceil($wait / 60);
        $when = $minutes === 1 ? 'a minute' : "$minutes minutes";
        throw new Problem("Too many attempts. Try again in $when.", 429, retryAfter: $wait);
    }

    /** One admission per email. Refusals must not exhaust the rest of a shared network's allowance. */
    public function reserveCode(string $email, string $address): void
    {
        $this->together(function () use ($email, $address) {
            $this->limit('code', 'e' . $email, 5, 3600);
            $this->limit('code', 'a' . $address, 60, 3600);
            $this->limit('code', 'all', 200, 3600);
        });
    }

    // ---------------------------------------------------------------- people: a code by email, then a cookie

    /**
     * @param ?array $draft what they wrote before we knew them: it goes out with the code
     * @param string $before the code this browser had before: what was written with it comes along, to be looked at and sent (kept)
     * @return array{id: string, code: string, created: int}
     */
    public function code(string $email, string $name, ?array $draft, string $before = ''): array
    {
        $draft = $draft ? $draft + ['at' => time()] : $this->draft($before);
        $id = bin2hex(random_bytes(24));
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $created = time();
        $this->run('INSERT INTO codes (id, email, name, code, created, draft) VALUES (?, ?, ?, ?, ?, ?)',
            [hash('sha256', $id), $email, $name, $this->keyed("$id:$code"), $created, $draft ? json_encode($draft, JSON_UNESCAPED_UNICODE) : null]);
        return ['id' => $id, 'code' => $code, 'created' => $created];
    }

    /** Identify the particular email behind a form, even when two codes are sent in the same second. */
    private function challenge(array $row): string
    {
        return $this->keyed('form:' . $row['id'] . ':' . $row['code']);
    }

    /**
     * Serialize verify and resend for this browser's pending login, without locking the database
     * during mail delivery. A second tab must never spend attempts on a different email.
     */
    private function withCode(string $id, ?string $challenge, callable $work): mixed
    {
        $key = hash('sha256', $id);
        $missing = new Problem('There is no active code. Request a new one.', 410);
        if (!preg_match('/^[0-9a-f]{48}$/D', $id) || !$this->value("SELECT 1 FROM codes WHERE id = ? AND code <> ''", [$key])) throw $missing;
        $path = $this->beside("code-$key.lock");
        $busy = new Problem('This sign-in is already in progress. Wait for the other tab to finish.', 409);
        $before = umask(0077);
        try {
            $lock = @fopen($path, 'c');
            if (!$lock) throw new Problem('Sign-in is busy. Please try again.', 503);
            if (!flock($lock, LOCK_EX | LOCK_NB)) throw $busy;
            // Another request may have removed the lock between opening it and taking it.
            clearstatcache(true, $path);
            if (@fileinode($path) !== fstat($lock)['ino']) throw $busy;
            $owned = true;
            $row = $this->run("SELECT * FROM codes WHERE id = ? AND code <> ''", [$key])->fetch();
            if (!$row) throw $missing;
            if ($challenge !== null && !hash_equals($this->challenge($row), $challenge)) {
                throw new Problem('The sign-in changed in another tab. Check the email and request time shown here, then enter that code.', 409);
            }
            return $work($row);
        } finally {
            if (isset($owned)) @unlink($path);
            if ($lock ?? false) fclose($lock);
            umask($before);
        }
    }

    /** @param callable(string, string, int): void $send throws if the mail handoff fails */
    public function again(string $id, callable $send, ?string $challenge = null, string $address = ''): string
    {
        return $this->withCode($id, $challenge, function ($row) use ($id, $send, $address) {
            $this->reserveCode($row['email'], $address);
            do {
                $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
                $digest = $this->keyed("$id:$code");
            } while ($digest === $row['code']);
            // Keep the previous code and attempt count until the new message is accepted.
            $created = time();
            $send($row['email'], $code, $created);
            $changed = $this->run('UPDATE codes SET code = ?, tries = 0, created = ? WHERE id = ? AND code = ?',
                [$digest, $created, $row['id'], $row['code']]);
            if (!$changed->rowCount()) throw new Problem('The sign-in changed in another tab. Return to that tab or request a new code.', 409);
            return $code;
        });
    }

    public function drop(string $id): void
    {
        if ($id !== '') $this->run('DELETE FROM codes WHERE id = ?', [hash('sha256', $id)]);
    }

    /** @return ?array{email: string, created: int, expired: bool, exhausted: bool, challenge: string} */
    public function pending(string $id): ?array
    {
        if (!preg_match('/^[0-9a-f]{48}$/', $id)) return null;
        $row = $this->run('SELECT id, code, email, created, tries FROM codes WHERE id = ? AND code <> \'\'', [hash('sha256', $id)])->fetch();
        return $row ? ['email' => $row['email'], 'created' => $row['created'], 'expired' => $row['created'] < time() - 60 * self::CODE_MINUTES,
            'exhausted' => $row['tries'] >= self::CODE_TRIES, 'challenge' => $this->challenge($row)] : null;
    }

    /**
     * What this browser wrote before signing in, for a day (from "at", however many codes were sent since). It belongs to the browser, not to the address: anybody can type an address.
     * @return ?array{kept: bool, name: string, title?: string, topic?: int, body: string}
     */
    public function draft(string $id): ?array
    {
        $row = preg_match('/^[0-9a-f]{48}$/', $id) ? $this->run('SELECT name, draft FROM codes WHERE id = ? AND draft IS NOT NULL', [hash('sha256', $id)])->fetch() : null;
        $draft = $row ? ['kept' => true] + json_decode($row['draft'], true) + ['name' => $row['name'], 'at' => 0] : null;
        return $draft && $draft['at'] > time() - 86400 ? $draft : null;
    }

    /** @return array{person: array, session: string, draft: ?array} */
    public function enter(string $id, string $code, string $otp = '', ?string $challenge = null, ?string $address = null): array
    {
        return $this->withCode($id, $challenge, function ($row) use ($id, $code, $otp, $address) {
            if ($row['created'] < time() - 60 * self::CODE_MINUTES) throw new Problem('This code has run out. Send a new one.', 410);
            $digits = str_replace(' ', '', $code);
            if (!preg_match('/^[0-9]{6}$/D', $digits)) throw new Problem('Enter all six digits from the email.', field: 'code');
            if ($address !== null) $this->limit('enter', 'a' . $address, 120, 3600);
            return $this->verifyCode($row, $id, $digits, $otp);
        });
    }

    private function verifyCode(array $row, string $id, string $code, string $otp): array
    {
        // counted before it is compared, so that many at once don't get more tries
        $tried = $this->run('UPDATE codes SET tries = tries + 1 WHERE id = ? AND code = ? AND tries < ?', [$row['id'], $row['code'], self::CODE_TRIES])->rowCount();
        if (!$tried) throw new Problem('Too many wrong codes. Send a new one.', 410);
        if (!hash_equals($row['code'], $this->keyed("$id:$code"))) throw new Problem('Check the six digits in the email with the request time shown here.', field: 'code');
        return $this->together(function () use ($row, $otp) {
            $factor = $this->factor($row['email']);
            if ($factor !== '' && !$this->config['demo']) {
                require_once __DIR__ . '/vendor/autoload.php';
                $totp = \OTPHP\TOTP::createFromSecret($this->config['factors'][$row['email']]);
                $step = intdiv(time(), $totp->getPeriod());
                $valid = false;
                foreach ([$step, $step - 1] as $n) {
                    if ($totp->verify(trim($otp), $n * $totp->getPeriod())) {
                        $valid = $this->run('INSERT INTO used_steps VALUES (?, ?) ON CONFLICT(factor) DO UPDATE SET step = excluded.step WHERE step < excluded.step', [$factor, $n])->rowCount() === 1;
                        break;
                    }
                }
                if (!$valid) throw new Problem('Enter the email code again and the latest unused code from your authenticator app.', field: 'otp');
            }
            $draft = $row['draft'] ? json_decode($row['draft'], true) : null;
            if ($draft && ($draft['at'] ?? 0) <= time() - 86400) $draft = ['expired' => true];
            // a kept text stays a day with the browser that wrote it (draft()); the code itself is used up
            if (!$this->run(($draft['kept'] ?? false) ? 'UPDATE codes SET code = \'\' WHERE id = ? AND code = ?' : 'DELETE FROM codes WHERE id = ? AND code = ?', [$row['id'], $row['code']])->rowCount()) throw new Problem('This code has been used.', 410);
            $person = $this->run('SELECT * FROM people WHERE email = ?', [$row['email']])->fetch();
            if (!$person) {
                $this->run('INSERT INTO people (email, name, created) VALUES (?, \'New member\', ?)', [$row['email'], time()]);
                $person = $this->run('SELECT * FROM people WHERE email = ?', [$row['email']])->fetch();
            }
            if ($person['name'] === 'New member' && $row['name'] !== '') {
                $this->call($person['id'], $row['name']);
                $person = $this->run('SELECT * FROM people WHERE id = ?', [$person['id']])->fetch();
            }
            if ($person['blocked']) throw new Problem('This account can’t post here. Write to us if you think this is a mistake.', 403);
            $session = bin2hex(random_bytes(32));
            $this->run('INSERT INTO sessions VALUES (?, ?, ?, ?, ?)', [hash('sha256', $session), $person['id'], time(), time(), $this->sessionFactor($row['email'])]);
            if ($factor !== '') $this->audit($person['id'], 'sign-in', $person['id']);
            return ['person' => $this->known($person), 'session' => $session, 'draft' => $draft];
        });
    }

    private function factor(string $email): string
    {
        if (!in_array($email, $this->config['team'], true)) return '';
        return $this->keyed('moderator:' . $email . ':' . ($this->config['factors'][$email] ?? 'demo'));
    }

    private function audit(int $actor, string $action, int $target): void
    {
        $this->run('INSERT INTO audit VALUES (?, ?, ?, ?)', [time(), $actor, $action, $target]);
    }

    private function known(array $person): array
    {
        $person['profile'] = self::profile($person['profile']);
        $person['team'] = in_array($person['email'], $this->config['team'], true);
        $person['admin'] = in_array($person['email'], $this->config['admins'], true);
        return $person;
    }

    public function person(string $session, bool $touch = true): ?array
    {
        if (!preg_match('/^[0-9a-f]{64}$/', $session)) return null;
        $id = hash('sha256', $session);
        $row = $this->run('SELECT p.*, s.seen, s.started, s.factor FROM sessions s JOIN people p ON p.id = s.person WHERE s.id = ? AND NOT p.blocked', [$id])->fetch();
        if (!$row) return null;
        if (!hash_equals($this->sessionFactor($row['email']), $row['factor'])) {
            $this->leave($session);
            return null;
        }
        $staff = $row['factor'] !== '';
        if ($row['started'] <= time() - ($staff ? self::TEAM_MAX : self::MEMBER_MAX)
            || $row['seen'] <= time() - ($staff ? self::TEAM_IDLE : self::MEMBER_IDLE)) return null;
        try {
            if ($touch && $row['seen'] < time() - ($staff ? 30 : 3600)) $this->run('UPDATE sessions SET seen = ? WHERE id = ?', [time(), $id]);
        } catch (Problem) {
            // busy: tomorrow will do
        }
        return $this->known($row);
    }

    public function leaveEverywhere(array $me): void
    {
        $this->together(function () use ($me) {
            $this->run('DELETE FROM sessions WHERE person = ?', [$me['id']]);
            $this->run('DELETE FROM codes WHERE email = ?', [$me['email']]);
        });
    }

    public function leave(string $session): void
    {
        $this->run('DELETE FROM sessions WHERE id = ?', [hash('sha256', $session)]);
    }

    /** gives a new account its name, as typed in one field: the last word is the last name, until they say otherwise */
    public function call(int $person, string $name): void
    {
        $name = self::name($name);
        $at = mb_strrpos($name, ' ');
        $parts = $at === false ? ['first' => $name] : ['first' => mb_substr($name, 0, $at), 'last' => mb_substr($name, $at + 1)];
        $this->run('UPDATE people SET name = ?, profile = ? WHERE id = ?', [$name, json_encode($parts + self::PROFILE, JSON_UNESCAPED_UNICODE), $person]);
    }

    /** what stands in the fields of the account's page: those of PROFILE, "own" (another name) and "mail" */
    public static function stored(array $me): array
    {
        return ['own' => $me['profile']['shown'] === 'own' ? $me['name'] : '', 'mail' => (string) $me['mail']] + $me['profile'];
    }

    /** only what somebody changed on the page (was_…) counts: another tab may have saved the rest since */
    public static function merged(array $said, array $me): array
    {
        $said['mail'] ??= '0';
        foreach (self::stored($me) as $k => $now) if (($said[$k] ?? '') === ($said["was_$k"] ?? null)) $said[$k] = $now;
        return $said;
    }

    public function change(array $me, array $said): void
    {
        $this->together(function () use ($me, $said) {
            $me = $this->known($this->run('SELECT * FROM people WHERE id = ?', [$me['id']])->fetch() ?: throw new Problem('This account is gone.', 404));
            // the parts of a name make one name: put together from two pages it would be one nobody chose
            $of = static fn(string $is): array => array_map(static fn($k) => $said["$is$k"] ?? '', ['first', 'last', 'title', 'shown', 'own']);
            $now = array_map(static fn($k) => self::stored($me)[$k], ['first', 'last', 'title', 'shown', 'own']);
            if (isset($said['was_first']) && $of('was_') !== $now && $of('') !== $of('was_')) throw new Problem('Your name was changed in the meantime. Check it, then save again.', 409);
            $said = self::merged($said, $me);
            [[$name, $profile], $mail] = [self::account($said), $said['mail'] === '1'];
            // a copy that is put back has the name from before: it must not show it (restore)
            if ($me['name'] !== 'New member' && [$name, $profile] !== [$me['name'], $me['profile']]) $this->gone('profile', $me['id']);
            $this->run('UPDATE people SET name = ?, mail = ?, profile = ? WHERE id = ?', [$name, (int) $mail, json_encode($profile, JSON_UNESCAPED_UNICODE), $me['id']]);
            if (isset($said['was_review_mail'])) {
                $notify = ($said['review_mail'] ?? '') === '1';
                if ((int) $notify !== (int) $said['was_review_mail']) {
                    $this->run($notify ? 'INSERT OR IGNORE INTO review_mail VALUES (?)' : 'DELETE FROM review_mail WHERE person = ?', [$me['id']]);
                }
            }
            if ((bool) $me['mail'] !== $mail) $this->gone($mail ? 'unmute' : 'mute', $me['id']);
        });
    }

    /** deletes the account; the posts stay without a name, or go as well */
    public function forget(array $me, bool $posts): void
    {
        $this->together(function () use ($me, $posts) {
            if ($posts) {
                $this->run('UPDATE topics SET answer = NULL WHERE answer IN (SELECT id FROM posts WHERE person = ?)', [$me['id']]);
                // a question that others have answered keeps its place; its words go
                $this->run('UPDATE posts SET rev = rev + 1, body = ? WHERE person = ? AND id IN (SELECT MIN(id) FROM posts GROUP BY topic) AND topic IN (SELECT topic FROM posts WHERE person IS NOT ?)', ['(Deleted by the author.)', $me['id'], $me['id']]);
                $this->run('UPDATE topics SET title = ? WHERE person = ? AND id IN (SELECT topic FROM posts WHERE person IS NOT ?)', ['(Deleted by the author)', $me['id'], $me['id']]);
                $this->run('DELETE FROM topics WHERE person = ? AND id NOT IN (SELECT topic FROM posts WHERE person IS NOT ?)', [$me['id'], $me['id']]);
                $this->run('DELETE FROM posts WHERE person = ? AND id NOT IN (SELECT MIN(id) FROM posts GROUP BY topic)', [$me['id']]);
            }
            $this->run('DELETE FROM codes WHERE email = ?', [$me['email']]);
            $this->run('DELETE FROM people WHERE id = ?', [$me['id']]);
            $this->gone('person', $me['id'], (int) $posts);
        });
    }

    // ---------------------------------------------------------------- questions and answers

    /** Review all member submissions by default. Local demos can opt for first-post review. */
    private function state(array $me): string
    {
        if ($me['team']) return 'live';
        if ($this->config['review_all']) return 'held';
        if (!$this->config['approve_first']) return 'live';
        return $this->value('SELECT 1 FROM posts WHERE person = ? AND state = \'live\' LIMIT 1', [$me['id']]) ? 'live' : 'held';
    }

    /** the same words from the same person within a day are one post: a form that was sent twice, from two tabs or by two clicks */
    private function sent(array $me, string $body, string $where, array $with): ?array
    {
        $id = $this->value("SELECT q.id FROM posts q JOIN topics t ON t.id = q.topic WHERE q.person = ? AND q.body = ? AND q.created > ? AND q.state <> 'hidden' AND $where", [$me['id'], $body, time() - 86400, ...$with]);
        return $id ? $this->post((int) $id) + ['again' => true] : null;
    }

    /** @return array the new post, with its topic; or the one that is there already (again) */
    public function ask(array $me, string $title, string $body, string $category = '', bool $illustrations = false): array
    {
        [$title, $body, $category] = [self::title($title), self::body($body), self::category($category)];
        $this->limit('post', 'p' . $me['id'], 10, 3600);
        return $this->together(function () use ($me, $title, $body, $category, $illustrations) {
            if ($there = $this->sent($me, $body, 't.title = ? AND q.id = (SELECT MIN(id) FROM posts WHERE topic = t.id)', [$title])) return $there;
            $this->run('INSERT INTO topics (title, person, created, active, category, illustrations) VALUES (?, ?, ?, ?, ?, ?)', [$title, $me['id'], time(), time(), $category, (int) $illustrations]);
            return $this->add($me, (int) $this->db->lastInsertId(), $body);
        });
    }

    public function answer(array $me, int $topic, string $body): array
    {
        $body = self::body($body);
        $this->topic($topic, $me);
        $this->limit('post', 'p' . $me['id'], 10, 3600);
        return $this->together(function () use ($me, $topic, $body) {
            $t = $this->topic($topic, $me);
            if ($t['closed']) throw new Problem('This question is closed.', 403);
            if ($t['posts'][0]['state'] !== 'live') throw new Problem('This question is not public. It has to be published before somebody answers.', 409);
            return $this->sent($me, $body, 't.id = ? AND q.id <> (SELECT MIN(id) FROM posts WHERE topic = t.id)', [$topic]) ?? $this->add($me, $topic, $body);
        });
    }

    private function add(array $me, int $topic, string $body): array
    {
        $state = $this->state($me);
        $this->run('INSERT INTO posts (topic, person, body, created, state) VALUES (?, ?, ?, ?, ?)', [$topic, $me['id'], $body, time(), $state]);
        $id = (int) $this->db->lastInsertId();
        $this->run('INSERT OR IGNORE INTO follows (person, topic) VALUES (?, ?)', [$me['id'], $topic]);   // who has said no before keeps it
        if ($state === 'live') {
            $this->run('UPDATE topics SET active = ? WHERE id = ?', [time(), $topic]);
            $this->published($id, $topic);
        }
        return $this->post($id);
    }

    public function post(int $id): array
    {
        $row = $this->run('SELECT q.*, (SELECT decision FROM feedback WHERE post = q.id) AS decision, (SELECT reason FROM feedback WHERE post = q.id) AS reason, EXISTS(SELECT 1 FROM reports WHERE post=q.id) AS reported, t.title, t.category, t.illustrations, t.person AS asker, t.answer, p.blocked, (SELECT state FROM posts WHERE topic = q.topic ORDER BY id LIMIT 1) AS about, (SELECT MIN(id) FROM posts WHERE topic = q.topic) AS first, (SELECT MAX(id) || \'.\' || SUM(rev) FROM posts WHERE topic = q.topic) AS last, p.name, p.email FROM posts q JOIN topics t ON t.id = q.topic LEFT JOIN people p ON p.id = q.person WHERE q.id = ?', [$id])->fetch();
        if (!$row) throw new Problem('There is no such post.', 404);
        $row['protected'] = in_array($row['email'], $this->config['enrolled'], true);
        unset($row['email']);
        return $row + ['question' => $row['first'] === $row['id']];
    }

    /** what somebody saw when they pressed a button: the version of the text, whether it was public, and for a question its answers */
    public static function seen(array $post): string
    {
        return "{$post['rev']}-{$post['state']}" . ($post['question'] ? "-{$post['last']}" : '');
    }

    /** a question with the posts that $me may read */
    public function topic(int $id, ?array $me): array
    {
        $t = $this->run('SELECT * FROM topics WHERE id = ?', [$id])->fetch();
        $posts = $t ? $this->run('SELECT q.*, p.name, p.profile, p.email, p.blocked,
            (SELECT decision FROM feedback WHERE post = q.id) AS decision,
            (SELECT serial FROM publications WHERE post = q.id AND audience >= ?) AS serial, EXISTS(SELECT 1 FROM reports WHERE post=q.id) AS reported FROM posts q LEFT JOIN people p ON p.id = q.person WHERE q.topic = ? ORDER BY q.id', [$me['id'] ?? null, $id])->fetchAll() : [];
        $may = static fn(array $p): bool => $p['state'] === 'live' || ($me && ($me['team'] || ($p['state'] === 'held' && $p['person'] === $me['id'])));
        if (!$posts || !$may($posts[0])) throw new Problem('There is no such question. It may have been removed.', 404);
        $t['posts'] = array_map(function (array $p): array {
            // a post of the old forum has no account; what stands there is whether the team wrote it
            $p['team'] = $p['email'] === null ? (bool) $p['team'] : in_array($p['email'], $this->config['team'], true);
            $p['protected'] = in_array($p['email'], $this->config['enrolled'], true);
            unset($p['email']);
            $p['profile'] = self::profile($p['profile']);
            return $p;
        }, array_values(array_filter($posts, $may)));
        $t['serial'] = 0;
        if ($me && $posts[0]['state'] === 'live') {
            foreach ($t['posts'] as $item) {
                if ($item['state'] === 'live' && $item['person'] !== $me['id']) $t['serial'] = max($t['serial'], (int) $item['serial']);
            }
        }
        $t['last'] = end($posts)['id'] . '.' . array_sum(array_column($posts, 'rev'));
        $t['follows'] = $me && $this->value('SELECT 1 FROM follows WHERE person = ? AND topic = ? AND mail', [$me['id'], $id]);
        return $t;
    }

    private const QUESTIONS = ' FROM topics t JOIN posts q ON q.id = (SELECT MIN(id) FROM posts WHERE topic = t.id)';
    private const COLUMNS = 'SELECT t.id, t.title, t.created, t.active, t.answer, t.old, t.category, t.illustrations, q.body, q.state, p.name,
        (SELECT COUNT(*) FROM posts r WHERE r.topic = t.id AND r.state = \'live\' AND r.id <> q.id) AS answers, ';
    private const ROW = self::COLUMNS . '(SELECT COUNT(*) FROM posts w WHERE w.topic = t.id AND w.state = \'held\' AND w.id <> q.id) AS waiting'
        . self::QUESTIONS . ' LEFT JOIN people p ON p.id = t.person';

    // The discussion list never shows another member's pending activity, even for a moderator.
    private const DISCUSSION = self::COLUMNS . "q.state = 'live' AND " . self::UNREAD . ' AS unread,
        (SELECT decision FROM feedback WHERE post = q.id AND person = :viewer) AS decision,
        EXISTS(SELECT 1 FROM feedback f JOIN posts w ON w.id = f.post WHERE w.topic = t.id AND w.id <> q.id AND f.person = :viewer AND f.decision = \'revise\') AS revise_reply,
        EXISTS(SELECT 1 FROM posts w WHERE w.topic = t.id AND w.state = \'held\' AND w.id <> q.id AND w.person = :viewer
            AND NOT EXISTS (SELECT 1 FROM feedback WHERE post = w.id AND decision = \'revise\')) AS waiting,
        EXISTS(SELECT 1 FROM follows f WHERE f.topic = t.id AND f.person = :viewer AND f.mail) AS following,
        (SELECT json_group_array(name) FROM (
            SELECT a.name FROM posts r JOIN people a ON a.id = r.person
            WHERE r.topic = t.id AND r.id <> q.id AND r.state = \'live\'
            GROUP BY a.name ORDER BY MAX(r.id) DESC LIMIT 3
        )) AS participants' . self::QUESTIONS . ' LEFT JOIN people p ON p.id = t.person';

    /** @return array{rows: array, more: bool} */
    private function page(string $sql, array $with, int $page, int $size = 20): array
    {
        $rows = $this->run($sql . ' LIMIT :limit OFFSET :offset', $with + [':limit' => $size + 1, ':offset' => $size * max(0, $page - 1)])->fetchAll();
        return ['rows' => array_slice($rows, 0, $size), 'more' => count($rows) > $size];
    }

    /** @return array{rows: array, more: bool} */
    public function topics(string $which, int $page, int $size = 20): array
    {
        $where = match ($which) {
            'solved' => 'q.state = \'live\' AND t.answer IS NOT NULL',
            'open' => 'q.state = \'live\' AND t.answer IS NULL AND NOT t.closed',
            'hidden' => 'EXISTS (SELECT 1 FROM posts h WHERE h.topic = t.id AND h.state = \'hidden\')',
            'held' => 'EXISTS (SELECT 1 FROM posts h LEFT JOIN reports r ON r.post = h.id WHERE h.topic = t.id AND ((h.state = \'held\' AND NOT EXISTS (SELECT 1 FROM feedback WHERE post = h.id AND decision = \'revise\')) OR r.post IS NOT NULL))',
            default => 'q.state = \'live\'',
        };
        return $this->page(self::ROW . " WHERE $where ORDER BY t.active DESC, t.id DESC", [], $page, $size);
    }

    /** @return array{rows: array, more: bool} */
    public function discussions(string $view, string $filter, string $q, int $page, ?array $me): array
    {
        $with = [':viewer' => $me['id'] ?? null];
        $where = "(q.state = 'live' OR (q.state = 'held' AND q.person = :viewer))";
        if (isset(self::CATEGORIES[$view])) {
            $where .= ' AND t.category = :category';
            $with[':category'] = $view;
        } else {
            $where .= match ($view) {
                'all' => '',
                'mine' => ' AND t.person = :viewer',
                'following' => ' AND EXISTS(SELECT 1 FROM follows f WHERE f.topic = t.id AND f.person = :viewer AND f.mail)',
                default => throw new Problem('There is no such discussion list.', 404),
            };
        }
        $where .= match ($filter) {
            'all' => '',
            'open' => ' AND t.answer IS NULL AND NOT t.closed',
            'solved' => ' AND t.answer IS NOT NULL',
            'unanswered' => " AND NOT t.closed AND NOT EXISTS(SELECT 1 FROM posts a WHERE a.topic = t.id AND a.id <> q.id AND a.state = 'live')",
            default => throw new Problem('There is no such filter.', 404),
        };
        $result = trim($q) === ''
            ? $this->page(self::DISCUSSION . " WHERE $where ORDER BY t.active DESC, t.id DESC", $with, $page)
            : $this->rankedSearch($q, max(1, $page), 20, $where, $with, self::DISCUSSION);
        foreach ($result['rows'] as &$row) {
            $row['participants'] = json_decode($row['participants'], true, 4, JSON_THROW_ON_ERROR);
            $row['following'] = (bool) $row['following'];
        }
        return $result;
    }

    /** One row per post, sorted by how long the submission or report has waited. @return array{rows: array, more: bool} */
    public function reviewQueue(string $view, int $page, array $me): array
    {
        if (empty($me['team'])) throw new Problem('You can’t do that here.', 403);
        $where = match ($view) {
            'held' => "(q.state = 'held' AND NOT EXISTS (SELECT 1 FROM feedback WHERE post = q.id AND decision = 'revise')) OR r.post IS NOT NULL",
            'reports' => 'r.post IS NOT NULL',
            'hidden' => "q.state = 'hidden'",
            default => throw new Problem('There is no such review list.', 404),
        };
        $order = $view === 'hidden' ? 'q.created DESC, q.id DESC' : 'submitted, q.id';
        $result = $this->page("SELECT t.id, q.id AS post, t.title, p.name, COALESCE(r.at, q.edited, q.created) AS submitted,
            q.body, q.state, r.post IS NOT NULL AS reported,
            (SELECT MIN(id) FROM posts WHERE topic = t.id) AS first
            FROM posts q JOIN topics t ON t.id = q.topic LEFT JOIN people p ON p.id = q.person LEFT JOIN reports r ON r.post = q.id
            WHERE $where ORDER BY $order", [], $page);
        foreach ($result['rows'] as &$row) $row['reported'] = (bool) $row['reported'];
        return $result;
    }

    /** every public question, for search engines (a sitemap holds 50,000) */
    public function addresses(): \PDOStatement
    {
        return $this->run('SELECT id, title, active FROM topics t WHERE (SELECT state FROM posts WHERE topic = t.id ORDER BY id LIMIT 1) = \'live\' ORDER BY active DESC LIMIT 50000');
    }

    /** the questions where something of $me still waits for the team */
    public function mine(array $me): array
    {
        return $this->run(self::ROW . ' WHERE EXISTS (SELECT 1 FROM posts h WHERE h.topic = t.id AND h.state = \'held\' AND h.person = ? AND NOT EXISTS (SELECT 1 FROM feedback WHERE post = h.id AND decision = \'revise\')) AND (q.state = \'live\' OR q.person = ?) ORDER BY t.id DESC', [$me['id'], $me['id']])->fetchAll();
    }

    public function waiting(): int
    {
        return (int) $this->value('SELECT COUNT(*) FROM posts q WHERE (q.state = \'held\' AND NOT EXISTS (SELECT 1 FROM feedback WHERE post = q.id AND decision = \'revise\')) OR EXISTS(SELECT 1 FROM reports WHERE post=q.id)');
    }

    /**
     * the words of a text that say what it is about, as patterns: "calculated" also finds "calculation"; a short name (CT, T1, SPM) stands alone
     * @return array<string, string>  what to look for in SQL => the pattern
     */
    private static function words(string $text): array
    {
        preg_match_all('/[\p{L}\p{N}]+(?:[._\/-][\p{L}\p{N}]+)*/u', mb_substr($text, 0, 300), $m);
        $words = [];
        foreach ($m[0] as $word) {
            $w = mb_strtolower($word);
            $name = (bool) preg_match('/^(?=.*[A-Z])[A-Z0-9]{2,3}$|^\p{L}\p{N}$|^\p{N}\p{L}$|^(?:ct|mr|ac|pc|gm|wm)$/ui', $word) && ($word === mb_strtoupper($word) || mb_strlen($word) === 2);
            if (!$name && (mb_strlen($w) < 3 || in_array($w, ['the', 'and', 'for', 'not', 'how', 'why', 'does', 'did', 'can', 'you', 'use', 'get', 'with', 'what', 'when', 'where', 'which', 'from', 'are', 'was', 'has', 'have', 'this', 'that', 'there', 'after', 'into', 'lead-dbs', 'leaddbs', 'lead', 'dbs'], true))) continue;
            if (in_array($w, ['dbs'], true)) continue;
            if (mb_strlen($w) > 3 && preg_match('/^\p{L}+$/u', $w)) $w = mb_strlen($w) > 7 ? mb_substr($w, 0, 7) : (mb_strlen($w) > 4 ? preg_replace('/s$/', '', $w) : $w);
            $words[$w] = '/(?<![\p{L}\p{N}])' . preg_quote($w, '/') . (mb_strlen($w) <= 3 ? 's?(?![\p{L}\p{N}])' : '') . '/ui';
            if (count($words) === 8) break;
        }
        return $words;
    }

    /**
     * the common questions of the manual (written by the site's build, layouts/forum.html) that share the most words with a text
     * @return array<array{title: string, url: string, text: string}>
     */
    public static function common(string $file, string $text, int $most): array
    {
        $all = json_decode((string) @file_get_contents($file), true);
        $words = self::words($text);
        if (!is_array($all) || !$words) return [];
        $found = [];
        foreach ($all as $i => $c) {
            $in = count(array_filter($words, static fn($p) => preg_match($p, $c['title'])));
            $near = count(array_filter($words, static fn($p) => preg_match($p, $c['title'] . ' ' . $c['text'])));
            // half of the words with one of them in the question itself, or every word somewhere in the answer
            if (($in && 2 * $near >= count($words)) || $near === count($words)) $found[$i] = 2 * $in + $near;
        }
        arsort($found);
        return array_map(static fn($i) => $all[$i], array_slice(array_keys($found), 0, $most));
    }

    /**
     * the questions that share the most words with a text: a word in the title counts three times, a rare one more; then the newest
     * @return array{rows: array, more: bool}
     */
    public function search(string $text, int $page = 1, int $size = 20, string $which = 'all'): array
    {
        $filter = match ($which) {
            'open' => ' AND t.answer IS NULL AND NOT t.closed',
            'solved' => ' AND t.answer IS NOT NULL',
            default => '',
        };
        return $this->rankedSearch($text, $page, $size, "q.state = 'live'" . $filter, [], self::ROW);
    }

    /** Scope the question before ranking. Only the question itself and public replies can match. */
    private function rankedSearch(string $text, int $page, int $size, string $where, array $with, string $select): array
    {
        $words = self::words($text);
        $found = $shared = $active = [];
        foreach ($words as $word => $pattern) {
            $like = '%' . addcslashes((string) $word, '%_\\') . '%';
            $hits = [];
            // LIKE knows no case beyond A to Z and no edges of words: it narrows down, the pattern decides
            $rows = $this->run('SELECT t.id, t.title, t.active, r.body' . self::QUESTIONS . "
                JOIN posts r ON r.topic = t.id AND (r.id = q.id OR r.state = 'live')
                WHERE $where AND (:all OR t.title LIKE :like ESCAPE '\\' OR r.body LIKE :like ESCAPE '\\')",
                $with + [':all' => (int) !preg_match('/^[\x20-\x7e]+$/', (string) $word), ':like' => $like]);
            foreach ($rows as $r) {
                $head = preg_match($pattern, $r['title']);
                if ($head || preg_match($pattern, $r['body'])) [$hits[$r['id']], $active[$r['id']]] = [$head, $r['active']];
            }
            foreach ($hits as $id => $head) {
                $shared[$id] = ($shared[$id] ?? 0) + 1;
                $found[$id] = ($found[$id] ?? 0) + (1 + 2 * $head) * (1 + 1 / count($hits));
            }
        }
        // a question must share half of the words
        $ids = array_keys(array_filter($found, static fn($id) => 2 * $shared[$id] >= count($words), ARRAY_FILTER_USE_KEY));
        usort($ids, static fn($a, $b) => [$found[$b], $active[$b], $b] <=> [$found[$a], $active[$a], $a]);
        $more = count($ids) > $page * $size;
        $ids = array_slice($ids, ($page - 1) * $size, $size);
        if (!$ids) return ['rows' => [], 'more' => false];
        $rows = array_column($this->run($select . " WHERE $where AND t.id IN (" . implode(',', array_map('intval', $ids)) . ')', $with)->fetchAll(), null, 'id');
        $ranked = [];
        foreach ($ids as $id) if (isset($rows[$id])) $ranked[] = $rows[$id];
        return ['rows' => $ranked, 'more' => $more];
    }

    // ---------------------------------------------------------------- what the author and the team may do

    public function may(string $what, array $post, ?array $me): bool
    {
        if (!$me) return false;
        return match ($what) {
            'dismiss' => $me['team'] && !empty($post['reported']),
            'edit' => $me['team'] || ($post['person'] === $me['id'] && $post['state'] !== 'hidden'),
            'solve' => !$post['question'] && $post['state'] === 'live' && ($me['team'] || $post['asker'] === $me['id']),
            'unsolve' => $post['answer'] === $post['id'] && ($me['team'] || $post['asker'] === $me['id']),
            // an answer comes out under a question that is out
            'revise', 'reject' => $me['team'] && $post['state'] === 'held' && $post['person'] !== null && $post['person'] !== $me['id'] && $post['decision'] !== 'revise',
            'approve' => $me['team'] && $post['decision'] !== 'revise' && $post['state'] !== 'live' && ($post['question'] || $post['about'] === 'live'),
            'hide' => $me['team'] && $post['state'] !== 'hidden',
            'block' => $me['team'] && empty($post['protected']) && $post['person'] !== null && $post['person'] !== $me['id'] && !$post['blocked'],
            'delete' => $me['team'] || ($post['person'] === $me['id'] && $post['state'] !== 'hidden' && (!$post['question'] || !$this->value('SELECT 1 FROM posts WHERE topic = ? AND id <> ?', [$post['topic'], $post['id']]))),
            default => false,
        };
    }

    /**
     * @param string $seen what stood on the page (seen()): nobody publishes, overwrites, deletes or calls a solution what they have not seen
     * @return array the post as it was, so that the caller knows where to go and whom to write to
     */
    public function act(string $what, int $id, array $me, string $seen, array $with = []): array
    {
        $post = $this->together(function () use ($what, $id, $me, $seen, $with): array {
            $post = $this->post($id);
            if (!$this->may($what, $post, $me)) throw new Problem($what === 'approve' && $me['team'] ? 'This has been published already, or its question is not public.' : 'You can’t do that here.', $what === 'approve' && $me['team'] ? 409 : 403);
            if ($what === 'edit' ? (int) $seen !== $post['rev'] : in_array($what, ['approve', 'revise', 'reject', 'delete', 'solve', 'dismiss', 'hide', 'block'], true) && $seen !== self::seen($post)) throw new Problem('This was changed in the meantime. Read it again first.', 409);
            $reason = $with['reason'] ?? '';
            if (isset(self::REASONS[$what]) && !isset(self::REASONS[$what][$reason])) throw new Problem('Choose a reason for the author.');
            match ($what) {
                'revise' => $this->run('UPDATE posts SET rev = rev + 1 WHERE id = ?', [$id]),
                'edit' => [$this->run('UPDATE posts SET body = ?, edited = ?, rev = rev + 1 WHERE id = ?', [self::body($with['body'] ?? ''), time(), $id]),
                    $post['question'] && $this->run('UPDATE topics SET title = ?, category = ?, illustrations = ? WHERE id = ?',
                        [self::title($with['title'] ?? ''), self::category($with['category'] ?? $post['category']), (int) (bool) ($with['illustrations'] ?? $post['illustrations']), $post['topic']])],
                'dismiss' => $this->run('DELETE FROM reports WHERE post = ?', [$id]),
                'solve' => $this->run('UPDATE topics SET answer = ? WHERE id = ?', [$id, $post['topic']]),
                'unsolve' => $this->run('UPDATE topics SET answer = NULL WHERE id = ?', [$post['topic']]),
                'approve' => [$this->run('UPDATE posts SET state = \'live\' WHERE id = ?', [$id]), $post['state'] === 'held' && $this->run('UPDATE topics SET active = ? WHERE id = ?', [time(), $post['topic']])],
                'hide', 'reject' => [$this->run('UPDATE posts SET state = \'hidden\' WHERE id = ?', [$id]), $this->run('UPDATE topics SET answer = NULL WHERE answer = ?', [$id])],
                'block' => [$this->run('UPDATE people SET blocked = 1 WHERE id = ?', [$post['person']]), $this->run('DELETE FROM sessions WHERE person = ?', [$post['person']]), $this->run('UPDATE posts SET state = \'hidden\' WHERE person = ?', [$post['person']]), $this->run('UPDATE topics SET answer = NULL WHERE answer IN (SELECT id FROM posts WHERE person = ?)', [$post['person']])],
                'delete' => $post['question'] ? $this->run('DELETE FROM topics WHERE id = ?', [$post['topic']]) : [$this->run('UPDATE topics SET answer = NULL WHERE answer = ?', [$id]), $this->run('DELETE FROM posts WHERE id = ?', [$id])],
            };
            if ($what === 'edit' && !$me['team'] && $this->config['review_all'] && $post['state'] === 'live') {
                $this->run('UPDATE posts SET state = \'held\' WHERE id = ?', [$id]);
                $this->run('UPDATE topics SET answer = NULL WHERE answer = ?', [$id]);
            }
            if ($what === 'approve' && $post['state'] === 'held') $this->published($id, $post['topic']);
            if ($what === 'edit' && $post['person'] === $me['id']) $this->run('DELETE FROM feedback WHERE post = ?', [$id]);
            if (in_array($what, ['hide', 'reject', 'revise'], true)) $this->run('DELETE FROM reports WHERE post = ?', [$id]);
            if ($what === 'hide') $this->run('DELETE FROM feedback WHERE post = ?', [$id]);
            if ($what === 'block') {
                $this->run('DELETE FROM feedback WHERE person = ?', [$post['person']]);
                $this->run('DELETE FROM reports WHERE post IN (SELECT id FROM posts WHERE person = ?)', [$post['person']]);
            }
            if (in_array($what, ['approve', 'revise', 'reject'], true) && $post['person'] && $post['person'] !== $me['id']) {
                $this->run('INSERT OR REPLACE INTO feedback (post, person, decision, reason, at) VALUES (?, ?, ?, ?, ?)',
                    [$id, $post['person'], $what, $what === 'approve' ? '' : $reason, time()]);
            }
            if ($me['team']) $this->audit($me['id'], $what, $id);
            if ($what === 'delete') $this->gone($post['question'] ? 'topic' : 'post', $post['question'] ? $post['topic'] : $id);
            if (in_array($what, ['hide', 'edit', 'reject', 'revise'], true)) $this->gone($what === 'edit' ? 'edit' : 'hide', $id);
            if ($what === 'block') $this->gone('block', $post['person']);
            return $post;
        });
        return $post;
    }

    /** Aggregate monitoring only. No submitted text, addresses or credentials. */
    public function health(): array
    {
        $copies = glob($this->beside('backup-????-??-??.sqlite')) ?: [];
        $dates = array_map('filemtime', $copies);
        $last = $dates ? max($dates) : 0;
        $check = $this->beside('recovery.json');
        $result = is_file($check) ? json_decode((string) @file_get_contents($check), true) : null;
        $failed = is_file($check) && (!is_int($result['at'] ?? null) || $result['at'] <= 0 || $result['at'] > time()
            || !is_string($result['file'] ?? null) || !is_int($result['inode'] ?? null)
            || !is_int($result['size'] ?? null) || !is_int($result['backup'] ?? null));
        $recovery = null;
        foreach ($copies as $file) {
            // A new manual backup can replace today's tested file even within the same second.
            if ($result && !$failed && basename($file) === $result['file'] && !is_link($file)
                && fileinode($file) === $result['inode'] && filesize($file) === $result['size']
                && filemtime($file) === $result['backup']) {
                $recovery = ['at' => $result['at'], 'backup' => $result['backup']];
                break;
            }
        }
        $oldest = $this->value("SELECT MIN(at) FROM (SELECT COALESCE(edited, created) AS at FROM posts WHERE state = 'held' AND NOT EXISTS (SELECT 1 FROM feedback WHERE post = posts.id AND decision = 'revise') UNION ALL SELECT at FROM reports)");
        $free = disk_free_space(dirname($this->config['database']));
        $issues = [];
        if (!$this->config['demo'] && !$this->config['alerts']) $issues[] = 'no enrolled moderator receiving alerts';
        if ($last < time() - 36 * 3600 || !is_file($this->beside('gone.log')) || !is_file($this->beside('ids'))) $issues[] = 'missing or stale backup or journal';
        // The first web visit may create a copy before daily CLI care has had its first chance to test it.
        if ($failed) $issues[] = 'restore test failed';
        elseif ($this->config['backups'] && $dates && ($result['at'] ?? min($dates)) < time() - 36 * 3600) $issues[] = 'no recent restore test';
        if ($oldest && $oldest < time() - 48 * 3600) $issues[] = 'review older than 48 hours';
        if ($free === false || $free < 256 * 1024 * 1024) $issues[] = 'disk space low or unknown';
        if (is_file($this->beside('mail-failed')) && filemtime($this->beside('mail-failed')) > time() - 86400) $issues[] = 'mail handoff failed in the last day';
        if ($this->config['delivery'] === 'mail') {
            $delivery = MailStats::delivery($this->config['database']);
            if ($delivery['status'] === 'stale') $issues[] = 'inbox check overdue';
            if ($delivery['status'] === 'failed') $issues[] = 'inbox check failed';
            if ($delivery['status'] === 'slow') $issues[] = 'inbox delivery over 60 seconds';
        }
        return ['waiting' => $this->waiting(), 'oldest' => (int) $oldest, 'enrolled' => count($this->config['team']),
            'admins' => count($this->config['admins']), 'on_alerts' => count($this->config['alerts']),
            'awaiting_pairing' => count($this->config['candidates']) - count($this->config['enrolled']),
            'recovery' => $recovery, 'recovery_failed' => $failed, 'issues' => $issues];
    }

    /** the people the team has blocked, who may have no post left */
    public function blocked(): array
    {
        return $this->run('SELECT id, name, email FROM people WHERE blocked ORDER BY name')->fetchAll();
    }

    public function unblock(array $me, int $person): void
    {
        if (!$me['team']) throw new Problem('You can’t do that here.', 403);
        $this->together(function () use ($me, $person) {
            $this->run('UPDATE people SET blocked = 0 WHERE id = ?', [$person]);
            $this->audit($me['id'], 'unblock', $person);
        });
    }

    public function report(array $me, int $id): bool
    {
        $this->limit('report', 'p' . $me['id'], 5, 3600);
        return $this->together(function () use ($id) {
            $post = $this->post($id);
            if ($post['state'] !== 'live' || $post['about'] !== 'live') throw new Problem('There is no such post.', 404);
            return $this->run('INSERT OR IGNORE INTO reports VALUES (?, ?)', [$id, time()])->rowCount() === 1;
        });
    }

    public function follow(array $me, int $topic, bool $on): void
    {
        $this->topic($topic, $me);
        $this->hear($me['id'], $topic, $on);
    }

    private function hear(int $person, int $topic, bool $on): void
    {
        $this->together(function () use ($person, $topic, $on) {
            $this->run('INSERT INTO follows (person, topic, mail) VALUES (?, ?, ?) ON CONFLICT(person, topic) DO UPDATE SET mail = excluded.mail', [$person, $topic, (int) $on]);
            $this->gone($on ? 'hear' : 'quiet', $person, $topic);
        });
    }

    // ---------------------------------------------------------------- email

    /** who hears about a post that is out: all who follow its question, but not who wrote it */
    public function listeners(array $post): array
    {
        if ($post['about'] !== 'live') return [];
        return $this->run('SELECT p.id, p.email FROM follows f JOIN people p ON p.id = f.person WHERE f.topic = ? AND f.mail AND p.mail AND NOT p.blocked AND p.id IS NOT ?', [$post['topic'], $post['person']])->fetchAll();
    }

    /** the signature of a link that ends the emails about a question without signing in */
    public function pass(int $person, int $topic): string
    {
        return substr($this->keyed("quiet:$person:$topic"), 0, 32);
    }

    public function quiet(int $person, int $topic, string $pass): bool
    {
        if (!hash_equals($this->pass($person, $topic), $pass)) return false;
        if ($this->value('SELECT 1 FROM follows WHERE person = ? AND topic = ?', [$person, $topic])) $this->hear($person, $topic, false);
        return true;
    }

    // ---------------------------------------------------------------- care

    private function beside(string $name): string
    {
        return dirname($this->config['database']) . '/' . $name;
    }

    /** one at a time at gone.log: a line must not come between reading and writing it */
    private function log(callable $do): void
    {
        $before = umask(0077);
        try {
            $lock = @fopen($this->beside('gone.lock'), 'c');
            if (!$lock || !flock($lock, LOCK_EX) || !$do($this->beside('gone.log'))) {
                error_log('Lead forum: gone.log cannot be written');
                throw new Problem('This didn’t work, and nothing was changed. Try again later.', 503);
            }
        } finally {
            umask($before);
            if ($lock ?? false) fclose($lock);
        }
    }

    /**
     * What was deleted, hidden, edited, blocked, and which emails were stopped, as numbers only: a copy that is put back must not bring it back
     * (restore). Written before the change is final, inside its transaction: what cannot be noted is not done.
     */
    private function gone(string $kind, int $id, int $posts = 0): void
    {
        $this->log(static function (string $log) use ($kind, $id, $posts): bool {
            // "start" says from when on the log is complete
            $line = (is_file($log) ? '' : time() . " start 0 0\n") . time() . " $kind $id $posts\n";
            if (!$f = @fopen($log, 'a')) return false;
            $size = fstat($f)['size'];
            $done = @fwrite($f, $line) === strlen($line) && fflush($f) && fsync($f);
            if (!$done) ftruncate($f, $size);
            fclose($f);
            return $done;
        });
    }

    /** keeps the highest number given so far beside the database: should that be lost, a copy goes on above it (restore) */
    private function given(): void
    {
        $last = max((int) $this->value('SELECT MAX(seq) FROM sqlite_sequence'), (int) @file_get_contents($this->beside('ids')));
        if (@file_put_contents($this->beside('ids'), (string) $last, LOCK_EX) === false) throw new RuntimeException('the folder cannot be written');
    }

    /** @return array{0: int, 1: array<string>} from when on the log is complete, and its lines */
    private static function noted(string $log): array
    {
        $lines = is_file($log) ? file($log) : [];
        $start = array_filter($lines, static fn($l) => str_contains($l, ' start '));
        return [$start ? (int) end($start) : PHP_INT_MAX, array_filter($lines, static fn($l) => !str_contains($l, ' start '))];
    }

    /**
     * Once a day (care.php by cron, else the first request): a copy beside the database, seven at most, and an end to what has run out.
     * @return bool whether it was time
     */
    public function care(bool $now = false): bool
    {
        [$mark, $day] = [$this->beside('cared'), 86400 - 3600];
        if (!$now && is_file($mark) && filemtime($mark) > time() - $day) return false;
        $before = umask(0077);
        touch($mark);   // at once, so that not every visitor of this moment sets it off
        try {
            $cutoff = time() - 86400;
            $this->run("DELETE FROM codes WHERE created < ? OR (code = '' AND json_extract(draft, '$.at') <= CAST(? AS INTEGER))",
                [$cutoff, $cutoff]);
            // Erase the draft independently of the link to a recently resent code.
            $this->run("UPDATE codes SET draft = ? WHERE json_extract(draft, '$.at') <= CAST(? AS INTEGER)", ['{"expired":true}', $cutoff]);
            $this->run('DELETE FROM rates WHERE at < ?', [time() - 86400]);
            $this->run("DELETE FROM sessions WHERE seen <= ? OR started <= ? OR (factor <> '' AND (seen <= ? OR started <= ?))",
                [time() - self::MEMBER_IDLE, time() - self::MEMBER_MAX, time() - self::TEAM_IDLE, time() - self::TEAM_MAX]);
            $this->run('DELETE FROM publications WHERE at < ?', [time() - 30 * 86400]);
            $this->run('DELETE FROM reads WHERE NOT EXISTS (SELECT 1 FROM publications WHERE topic = reads.topic AND serial <= reads.serial)');
            $this->run("DELETE FROM feedback WHERE decision <> 'revise' AND at < ?", [time() - 30 * 86400]);
            $this->run('DELETE FROM audit WHERE at < ?', [time() - 30 * 86400]);
            $this->run('DELETE FROM used_steps WHERE step < ?', [intdiv(time(), 30) - 5]);
            foreach ([...glob($this->beside('backup-*')) ?: [], ...glob($this->beside('replaced-*')) ?: [], ...glob($this->beside('new-*')) ?: []] as $old) if (is_file($old) && filemtime($old) < time() - 6.5 * 86400) unlink($old);
            $this->log(static function (string $log): bool {
                [[$start, $lines], $cut] = [self::noted($log), time() - 8 * 86400];
                $text = max($cut, min($start, time() - 1)) . " start 0 0\n" . implode('', array_filter($lines, static fn($l) => (int) $l > $cut));
                return @file_put_contents("$log.new", $text) === strlen($text) && @rename("$log.new", $log);
            });
            $this->given();
            if ($this->config['backups']) $this->writeBackup();
        } catch (\Throwable $e) {
            touch($mark, time() - $day + 3600);   // again in an hour
            throw $e;
        } finally {
            umask($before);
        }
        return true;
    }

    /** Daily care and the admin UI both publish only complete, scrubbed copies. */
    private function writeBackup(): void
    {
        $before = umask(0077);
        try {
            $lock = fopen($this->beside('backup.lock'), 'c');
            if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) throw new Problem('A backup is already in progress.', 409);
            $copy = $this->beside('backup-' . gmdate('Y-m-d') . '.sqlite');
            $new = "$copy." . bin2hex(random_bytes(4));
            $this->together(fn() => [$this->run('DELETE FROM copy'), $this->run('INSERT INTO copy VALUES (?)', [time()])]);
            $this->run('VACUUM INTO ?', [$new]);
            // Disposable login state and unconfirmed drafts have no place in a recovery copy.
            $clean = new PDO('sqlite:' . $new, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
            $clean->exec('PRAGMA secure_delete=ON; DELETE FROM sessions; DELETE FROM codes; DELETE FROM rates; DELETE FROM reads; DELETE FROM review_mail; VACUUM');
            $clean = null;
            if (is_dir($copy) || !@rename($new, $copy)) throw new RuntimeException('the copy could not be put in its place');
        } finally {
            if (isset($new) && is_file($new)) unlink($new);
            if ($lock ?? false) fclose($lock);
            umask($before);
        }
    }

    /** CLI only. Run the operator's restore on a private scratch database, never on a visitor's request. */
    public static function verifyBackup(array $config): array
    {
        if (PHP_SAPI !== 'cli' || !$config['backups']) throw new RuntimeException('restore tests are disabled');
        $here = dirname($config['database']);
        $before = umask(0077);
        try {
            $lock = fopen("$here/backup.lock", 'c');
            if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) throw new RuntimeException('backup in progress');
            $result = ['failed' => true];
            try {
                $copies = glob("$here/backup-????-??-??.sqlite") ?: [];
                $copy = end($copies);
                if (!$copy || is_link($copy) || !is_file($copy)) throw new RuntimeException('no recovery copy');
                self::trialRestore($here, $copy);
                $result = ['at' => time(), 'file' => basename($copy), 'inode' => fileinode($copy),
                    'backup' => filemtime($copy), 'size' => filesize($copy)];
            } finally {
                // Only metadata survives the trial. A failed retry must not leave the old success in place.
                $json = json_encode($result, JSON_THROW_ON_ERROR);
                $tmp = "$here/recovery.json." . bin2hex(random_bytes(6));
                if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, "$here/recovery.json")) {
                    if (is_file($tmp)) unlink($tmp);
                    if (is_file("$here/recovery.json")) unlink("$here/recovery.json");
                    throw new RuntimeException('could not record restore test');
                }
            }
            return ['at' => $result['at'], 'backup' => $result['backup']];
        } finally {
            if ($lock ?? false) fclose($lock);
            umask($before);
        }
    }

    private static function trialRestore(string $here, string $copy): void
    {
        // The isolated input, restored database and its SQLite journal must leave space for the live forum.
        $free = disk_free_space($here);
        if ($free === false || $free < 3 * filesize($copy) + 256 * 1024 * 1024) throw new RuntimeException('insufficient space for restore test');
        $dir = "$here/verify-" . bin2hex(random_bytes(12));
        if (!mkdir($dir, 0700)) throw new RuntimeException('cannot create restore test directory');
        try {
            if (!copy($copy, "$dir/input.sqlite")) throw new RuntimeException('cannot read backup');
            // Hold the journal lock only while taking the two small copies, never during SQLite work.
            foreach (['gone.lock', 'gone.log', 'ids'] as $name) {
                if (!is_file("$here/$name") || is_link("$here/$name")) throw new RuntimeException('missing recovery journal');
            }
            $log = fopen("$here/gone.lock", 'r');
            $ids = fopen("$here/ids", 'r');
            if (!$log || !$ids || !flock($log, LOCK_SH) || !flock($ids, LOCK_SH)
                || !copy("$here/gone.log", "$dir/gone.log") || !copy("$here/ids", "$dir/ids")) {
                throw new RuntimeException('cannot read recovery journal');
            }
            fclose($ids);
            fclose($log);
            if (!ctype_digit((string) file_get_contents("$dir/ids"))) throw new RuntimeException('invalid recovery ID record');
            $entries = file("$dir/gone.log");
            if (!$entries || !preg_match('/^\d+ start 0 0\n$/D', array_shift($entries))) throw new RuntimeException('missing journal start');
            foreach ($entries as $entry) {
                if (!preg_match('/^\d+ (person|profile|topic|post|edit|hide|mute|unmute|hear|quiet|block) \d+ \d+\n$/D', $entry)) {
                    throw new RuntimeException('invalid recovery journal');
                }
            }
            $target = "$dir/restored.sqlite";
            self::restoreCopy(['database' => $target], "$dir/input.sqlite", false, true);
            $db = new PDO('sqlite:' . $target);
            $taken = (int) $db->query('SELECT taken FROM copy')->fetchColumn();
            if ($taken < time() - 36 * 3600 || $taken > time() || $db->query('PRAGMA integrity_check')->fetchColumn() !== 'ok'
                || $db->query('PRAGMA foreign_key_check')->fetch() !== false) throw new RuntimeException('restored database is stale or inconsistent');
            $db = null;
        } finally {
            foreach (new \FilesystemIterator($dir) as $file) {
                if (!unlink($file->getPathname())) throw new RuntimeException('could not remove restore test file');
            }
            if (!rmdir($dir)) throw new RuntimeException('could not remove restore test directory');
        }
    }

    /**
     * Puts a copy back (care.php). It is made ready beside the database, which it replaces only at the end: everybody signs in again, and what
     * was deleted, hidden or blocked since the copy was made is so again. Who changed their name or profile since is asked for it again. What was edited since is hidden, because the copy holds the words from
     * before. Numbers go on far above all that were ever given, so that no old page fits.
     * @param bool $anyway also when gone.log does not reach back to the copy
     * @return int how many edited posts are hidden, for the team to read and publish
     */
    public static function restore(array $config, string $copy, bool $anyway = false): int
    {
        return self::restoreCopy($config, $copy, $anyway, false);
    }

    private static function restoreCopy(array $config, string $copy, bool $anyway, bool $isolated): int
    {
        $here = dirname($config['database']);
        if (!is_file($copy) || !is_readable($copy)) throw new RuntimeException('there is no such copy');
        if (realpath($copy) === realpath($config['database'])) throw new RuntimeException('this is the forum itself, not a copy');
        $old = new PDO('sqlite:' . $copy, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        if ($old->query('PRAGMA integrity_check')->fetchColumn() !== 'ok') throw new RuntimeException('the copy is damaged');
        if ((int) $old->query('PRAGMA user_version')->fetchColumn() < 5 || !($taken = (int) $old->query('SELECT taken FROM copy')->fetchColumn())) throw new RuntimeException('this is no copy of the forum');
        $seqs = 'SELECT MAX(seq) FROM sqlite_sequence';
        $last = [(int) $old->query($seqs)->fetchColumn(), (int) @file_get_contents("$here/ids")];
        $old = null;
        if (!$anyway && self::noted("$here/gone.log")[0] >= $taken) throw new RuntimeException('gone.log does not reach back to this copy, so what was deleted since may come back; add "anyway" to do it all the same');
        $before = umask(0077);
        $new = "$here/new-" . bin2hex(random_bytes(4)) . '.sqlite';
        $replacing = false;
        $gate = fopen("$here/closed", 'x');
        if (!$gate) throw new RuntimeException('a restore is already running or needs review');
        fclose($gate);
        try {
            if (!$isolated) sleep(5);   // requests that are under way end first
            if (!copy($copy, $new)) throw new RuntimeException('the copy could not be read');
            $forum = new self(['database' => $new] + $config, true);
            try {
                if (is_file($config['database'])) $last[] = (int) (new PDO('sqlite:' . $config['database'], null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]))->query($seqs)->fetchColumn();
            } catch (\PDOException) {
                // damaged: "ids" holds what had been given at the last care, import or restore
            }
            [$last, $edits] = [max($last) + 1000, []];
            foreach (self::noted("$here/gone.log")[1] as $line) {
                [$time, $kind, $id, $posts] = [...explode(' ', trim($line)), '', '', ''];
                if ((int) $time < $taken) continue;
                if ($kind === 'edit') $edits[(int) $id] = true;
                if ($kind === 'person' && $p = $forum->run('SELECT * FROM people WHERE id = ?', [(int) $id])->fetch()) $forum->forget($p, $posts === '1');
                if ($kind === 'profile') $forum->run('UPDATE people SET name = \'New member\', profile = \'{}\' WHERE id = ?', [(int) $id]);
                if ($kind === 'topic') $forum->run('DELETE FROM topics WHERE id = ?', [(int) $id]);
                if ($kind === 'post') $forum->run('DELETE FROM posts WHERE id = ?', [(int) $id]);
                if (in_array($kind, ['hide', 'edit'], true)) $forum->run('UPDATE posts SET state = \'hidden\' WHERE id = ?', [(int) $id]);
                if (in_array($kind, ['mute', 'unmute'], true)) $forum->run('UPDATE people SET mail = ? WHERE id = ?', [(int) ($kind === 'unmute'), (int) $id]);
                if (in_array($kind, ['quiet', 'hear'], true)) $forum->run('INSERT INTO follows (person, topic, mail) SELECT p.id, t.id, ? FROM people p, topics t WHERE p.id = ? AND t.id = ?
                    ON CONFLICT(person, topic) DO UPDATE SET mail = excluded.mail', [(int) ($kind === 'hear'), (int) $id, (int) $posts]);
                if ($kind === 'block') [$forum->run('UPDATE people SET blocked = 1 WHERE id = ?', [(int) $id]), $forum->run('UPDATE posts SET state = \'hidden\' WHERE person = ?', [(int) $id])];
            }
            $edited = 0;
            foreach ($edits as $id => $_) $edited += (int) $forum->value('SELECT COUNT(*) FROM posts WHERE id = ?', [$id]);
            $forum->run('UPDATE topics SET answer = NULL WHERE answer NOT IN (SELECT id FROM posts WHERE state = \'live\')');
            $forum->run('UPDATE posts SET rev = rev + ?', [$last]);
            $forum->run("DELETE FROM feedback WHERE post IN (SELECT id FROM posts WHERE state = 'hidden') AND decision <> 'reject'");
            $forum->run('DELETE FROM publications');
            $forum->run('DELETE FROM reads');
            $forum->run('DELETE FROM review_mail');
            $forum->run('DELETE FROM sqlite_sequence');   // a table has no row there before its first one
            foreach (['people', 'topics', 'posts'] as $table) $forum->run('INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)', [$table, $last]);
            $forum->given();
            $forum->run('DELETE FROM sessions');
            $forum->run('DELETE FROM codes');
            $forum->run('PRAGMA wal_checkpoint(TRUNCATE)')->fetchAll();
            $forum->run('PRAGMA journal_mode=DELETE')->fetchAll();
            $forum = null;
            $replacing = true;
            $replaced = "$here/replaced-" . gmdate('Y-m-d-His') . '.sqlite';
            foreach (['-wal', '-shm', ''] as $end) if (is_file($config['database'] . $end) && !rename($config['database'] . $end, $replaced . $end)) throw new RuntimeException('the old file could not be moved');
            if (!rename($new, $config['database'])) throw new RuntimeException("the copy is ready as $new, but could not be moved to its place");
            (new self($config, true))->run('PRAGMA journal_mode=WAL')->fetchAll();
            $replacing = false;
            return $edited;
        } finally {
            // If moving files failed halfway through, leave both versions and the gate for the operator.
            foreach (['', '-wal', '-shm'] as $end) if (!$replacing && is_file($new . $end)) unlink($new . $end);
            if (!$replacing) unlink("$here/closed");
            umask($before);
        }
    }

    /**
     * questions of the old forum (import.php), all or none; one that has been here is left alone, whatever the team has done with it since
     * @param array<array{old: int, title: string, posts: array<array{body: string, created: int, team: bool, answer: bool}>}> $topics
     * @return int how many are new
     */
    public function import(array $topics): int
    {
        $new = $this->together(function () use ($topics) {
            $new = 0;
            foreach ($topics as $topic) {
                [$title, $posts] = [self::title($topic['title']), $topic['posts']];
                if (!$this->run('INSERT OR IGNORE INTO imported VALUES (?)', [$topic['old']])->rowCount()) continue;
                $this->run('INSERT INTO topics (title, created, active, closed, old) VALUES (?, ?, ?, 1, ?)', [$title, $posts[0]['created'], end($posts)['created'], $topic['old']]);
                $id = (int) $this->db->lastInsertId();
                foreach ($posts as $p) {
                    $this->run('INSERT INTO posts (topic, body, created, team) VALUES (?, ?, ?, ?)', [$id, self::body($p['body']), $p['created'], (int) $p['team']]);
                    if ($p['answer']) $this->run('UPDATE topics SET answer = ? WHERE id = ?', [(int) $this->db->lastInsertId(), $id]);
                }
                $new++;
            }
            return $new;
        });
        $this->given();
        return $new;
    }
}
