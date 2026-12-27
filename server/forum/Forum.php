<?php
declare(strict_types=1);
namespace LeadForum;

use InvalidArgumentException;
use PDO;
use RuntimeException;

/** What a person can put right; the message is shown to them. */
final class Problem extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 400, public readonly string $field = '')
    {
        parent::__construct($message);
    }
}

/** The forum's memory: a SQLite file outside the web root. It knows people, codes, sessions, questions and answers, not HTML. */
final class Forum
{
    public const TITLE = 140, BODY = 20000, NAME = 60;
    private const CODE_MINUTES = 20, CODE_TRIES = 6, SESSION_DAYS = 180;
    private PDO $db;

    /** @param array $config see config() */
    public function __construct(private readonly array $config)
    {
        $before = umask(0077);
        try {
            $this->db = new PDO('sqlite:' . $config['database'], null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
            $this->db->exec('PRAGMA busy_timeout=4000; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;');
            if ((int) $this->value('PRAGMA user_version') < 2) $this->build();
        } finally {
            umask($before);
        }
    }

    /** the private configuration (README.md): LEAD_FORUM_CONFIG, or the path that where.php in this folder returns, or lead-forum/config.json beside the web root */
    public static function config(?string $path, string $root): array
    {
        if (!$path && is_file(__DIR__ . '/where.php')) $path = require __DIR__ . '/where.php';
        $path = $path ?: dirname((string) realpath($root)) . '/lead-forum/config.json';
        $c = json_decode((string) @file_get_contents($path), true);
        if (!is_array($c)) throw new RuntimeException('no configuration');
        foreach (['database', 'key', 'site', 'from'] as $k) if (!is_string($c[$k] ?? null) || $c[$k] === '') throw new RuntimeException("no $k");
        if (strlen($c['key']) < 32 || str_starts_with($c['key'], 'replace ')) throw new RuntimeException('the key is too short');
        if (!preg_match('~^https?://[^/]+~', $c['site'], $origin)) throw new RuntimeException('site is not an address');
        $c += ['origins' => $origin, 'team' => [], 'approve_first' => true, 'delivery' => 'mail', 'demo' => false, 'envelope_sender' => false, 'backups' => true];
        $web = realpath($root);
        foreach ([$path, $c['database']] as $file) {
            $real = realpath($file) ?: realpath(dirname($file));
            if ($real === false || ($web && ($real === $web || str_starts_with($real, $web . '/')))) throw new RuntimeException('private files belong outside the web root');
        }
        if ($c['demo'] && str_contains($c['site'], 'lead-dbs.org')) throw new RuntimeException('demo is not for the live site');
        $c['team'] = array_map(self::email(...), $c['team']);
        return $c;
    }

    private function build(): void
    {
        $this->db->exec('PRAGMA journal_mode=WAL; BEGIN IMMEDIATE;
            CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, email TEXT UNIQUE, name TEXT NOT NULL, created INTEGER NOT NULL, blocked INTEGER NOT NULL DEFAULT 0, mail INTEGER NOT NULL DEFAULT 1);
            CREATE TABLE IF NOT EXISTS codes (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, code TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, draft TEXT);
            CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, seen INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY, title TEXT NOT NULL, person INTEGER REFERENCES people(id) ON DELETE SET NULL, created INTEGER NOT NULL, active INTEGER NOT NULL, answer INTEGER, closed INTEGER NOT NULL DEFAULT 0, old INTEGER UNIQUE);
            CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, topic INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE, person INTEGER REFERENCES people(id) ON DELETE SET NULL, body TEXT NOT NULL, created INTEGER NOT NULL, edited INTEGER, state TEXT NOT NULL DEFAULT \'live\' CHECK (state IN (\'live\', \'held\', \'hidden\')), team INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS follows (person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, topic INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE, PRIMARY KEY (person, topic));
            CREATE TABLE IF NOT EXISTS rates (what TEXT NOT NULL, at INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS posts_topic ON posts(topic, id); CREATE INDEX IF NOT EXISTS topics_active ON topics(active); CREATE INDEX IF NOT EXISTS rates_what ON rates(what, at);
            PRAGMA user_version=2; COMMIT;');
    }

    private function run(string $sql, array $with = []): \PDOStatement
    {
        $s = $this->db->prepare($sql);
        $s->execute($with);
        return $s;
    }

    private function value(string $sql, array $with = []): mixed
    {
        return $this->run($sql, $with)->fetchColumn();
    }

    private function together(callable $do): mixed
    {
        $this->db->exec('BEGIN IMMEDIATE');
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

    public static function name(string $text): string
    {
        $name = self::one($text, self::NAME, 'name', 'Enter the name to show beside your posts.');
        if (str_contains($name, '@') || str_contains($name, '://')) throw new Problem('Enter a name, not an address: everyone can see it.', field: 'name');
        return $name;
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
        $key = $what . ':' . $this->keyed(gmdate('Ymd') . $who);
        $this->run('DELETE FROM rates WHERE at < ?', [time() - 86400]);
        if ((int) $this->value('SELECT COUNT(*) FROM rates WHERE what = ? AND at > ?', [$key, time() - $seconds]) >= $most) throw new Problem('Too many attempts. Try again a little later.', 429);
        $this->run('INSERT INTO rates VALUES (?, ?)', [$key, time()]);
    }

    // ---------------------------------------------------------------- people: a code by email, then a cookie

    /** @return array{id: string, code: string}  the draft is what they wrote before we knew them */
    public function code(string $email, string $name, ?array $draft): array
    {
        $id = bin2hex(random_bytes(24));
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $this->run('DELETE FROM codes WHERE created < ?', [time() - 60 * self::CODE_MINUTES]);
        $this->run('INSERT INTO codes (id, email, name, code, created, draft) VALUES (?, ?, ?, ?, ?, ?)',
            [hash('sha256', $id), $email, $name, $this->keyed("$id:$code"), time(), $draft ? json_encode($draft, JSON_UNESCAPED_UNICODE) : null]);
        return ['id' => $id, 'code' => $code];
    }

    /** @return array{person: array, session: string, draft: ?array} */
    public function enter(string $id, string $code): array
    {
        $id = preg_match('/^[0-9a-f]{48}$/', $id) ? $id : '';
        $row = $this->run('SELECT * FROM codes WHERE id = ? AND created >= ?', [hash('sha256', $id), time() - 60 * self::CODE_MINUTES])->fetch();
        if (!$row) throw new Problem('This code has run out. Ask for a new one.', 410);
        // counted before it is compared, so that many at once don't get more tries
        $tried = $this->run('UPDATE codes SET tries = tries + 1 WHERE id = ? AND tries < ?', [$row['id'], self::CODE_TRIES])->rowCount();
        if (!$tried) throw new Problem('Too many wrong codes. Ask for a new one.', 410);
        if (!hash_equals($row['code'], $this->keyed($id . ':' . preg_replace('/\D/', '', $code)))) throw new Problem('That is not the code we sent. Check the newest email.', field: 'code');
        return $this->together(function () use ($row) {
            if (!$this->run('DELETE FROM codes WHERE id = ?', [$row['id']])->rowCount()) throw new Problem('This code has been used.', 410);
            $person = $this->run('SELECT * FROM people WHERE email = ?', [$row['email']])->fetch();
            if (!$person) {
                $this->run('INSERT INTO people (email, name, created) VALUES (?, ?, ?)', [$row['email'], $row['name'] !== '' ? $row['name'] : 'New member', time()]);
                $person = $this->run('SELECT * FROM people WHERE email = ?', [$row['email']])->fetch();
            }
            if ($person['blocked']) throw new Problem('This account can’t post here. Write to us if you think this is a mistake.', 403);
            $session = bin2hex(random_bytes(32));
            $this->run('INSERT INTO sessions VALUES (?, ?, ?)', [hash('sha256', $session), $person['id'], time()]);
            return ['person' => $this->known($person), 'session' => $session, 'draft' => $row['draft'] ? json_decode($row['draft'], true) : null];
        });
    }

    private function known(array $person): array
    {
        $person['team'] = in_array($person['email'], $this->config['team'], true);
        return $person;
    }

    public function person(string $session): ?array
    {
        if (!preg_match('/^[0-9a-f]{64}$/', $session)) return null;
        $id = hash('sha256', $session);
        $row = $this->run('SELECT p.*, s.seen FROM sessions s JOIN people p ON p.id = s.person WHERE s.id = ? AND s.seen > ? AND NOT p.blocked', [$id, time() - 86400 * self::SESSION_DAYS])->fetch();
        if (!$row) return null;
        if ($row['seen'] < time() - 86400) $this->run('UPDATE sessions SET seen = ? WHERE id = ?', [time(), $id]);
        return $this->known($row);
    }

    public function leave(string $session): void
    {
        $this->run('DELETE FROM sessions WHERE id = ?', [hash('sha256', $session)]);
    }

    public function change(array $me, string $name, bool $mail): void
    {
        $this->run('UPDATE people SET name = ?, mail = ? WHERE id = ?', [self::name($name), (int) $mail, $me['id']]);
    }

    /** deletes the account; the posts stay without a name, or go as well */
    public function forget(array $me, bool $posts): void
    {
        $this->together(function () use ($me, $posts) {
            if ($posts) {
                $this->run('UPDATE topics SET answer = NULL WHERE answer IN (SELECT id FROM posts WHERE person = ?)', [$me['id']]);
                // a question that others have answered keeps its place; its words go
                $this->run('UPDATE posts SET body = ? WHERE person = ? AND id IN (SELECT MIN(id) FROM posts GROUP BY topic) AND topic IN (SELECT topic FROM posts WHERE person IS NOT ?)', ['(Deleted by the author.)', $me['id'], $me['id']]);
                $this->run('UPDATE topics SET title = ? WHERE person = ? AND id IN (SELECT topic FROM posts WHERE person IS NOT ?)', ['(Deleted by the author)', $me['id'], $me['id']]);
                $this->run('DELETE FROM topics WHERE person = ? AND id NOT IN (SELECT topic FROM posts WHERE person IS NOT ?)', [$me['id'], $me['id']]);
                $this->run('DELETE FROM posts WHERE person = ? AND id NOT IN (SELECT MIN(id) FROM posts GROUP BY topic)', [$me['id']]);
            }
            $this->run('DELETE FROM codes WHERE email = ?', [$me['email']]);
            $this->run('DELETE FROM people WHERE id = ?', [$me['id']]);
        });
    }

    // ---------------------------------------------------------------- questions and answers

    /** whether what somebody writes waits for the team: until one of their posts is out */
    private function state(array $me): string
    {
        if ($me['team'] || !$this->config['approve_first']) return 'live';
        return $this->value('SELECT 1 FROM posts WHERE person = ? AND state = \'live\' LIMIT 1', [$me['id']]) ? 'live' : 'held';
    }

    /** @return array the new post, with its topic */
    public function ask(array $me, string $title, string $body): array
    {
        [$title, $body] = [self::title($title), self::body($body)];
        $this->limit('post', 'p' . $me['id'], 10, 3600);
        return $this->together(function () use ($me, $title, $body) {
            $this->run('INSERT INTO topics (title, person, created, active) VALUES (?, ?, ?, ?)', [$title, $me['id'], time(), time()]);
            return $this->add($me, (int) $this->db->lastInsertId(), $body);
        });
    }

    public function answer(array $me, int $topic, string $body): array
    {
        $body = self::body($body);
        $t = $this->topic($topic, $me);
        if ($t['closed']) throw new Problem('This question is closed.', 403);
        $this->limit('post', 'p' . $me['id'], 10, 3600);
        return $this->together(fn() => $this->add($me, $topic, $body));
    }

    private function add(array $me, int $topic, string $body): array
    {
        $state = $this->state($me);
        $this->run('INSERT INTO posts (topic, person, body, created, state) VALUES (?, ?, ?, ?, ?)', [$topic, $me['id'], $body, time(), $state]);
        $id = (int) $this->db->lastInsertId();
        $this->run('INSERT OR IGNORE INTO follows VALUES (?, ?)', [$me['id'], $topic]);
        if ($state === 'live') $this->run('UPDATE topics SET active = ? WHERE id = ?', [time(), $topic]);
        return $this->post($id);
    }

    public function post(int $id): array
    {
        $row = $this->run('SELECT q.*, t.title, t.person AS asker, t.answer, (SELECT MIN(id) FROM posts WHERE topic = q.topic) AS first, p.name FROM posts q JOIN topics t ON t.id = q.topic LEFT JOIN people p ON p.id = q.person WHERE q.id = ?', [$id])->fetch();
        if (!$row) throw new Problem('There is no such post.', 404);
        return $row + ['question' => $row['first'] === $row['id']];
    }

    /** a question with the posts that $me may read */
    public function topic(int $id, ?array $me): array
    {
        $t = $this->run('SELECT * FROM topics WHERE id = ?', [$id])->fetch();
        $posts = $t ? $this->run('SELECT q.*, p.name, p.email FROM posts q LEFT JOIN people p ON p.id = q.person WHERE q.topic = ? ORDER BY q.id', [$id])->fetchAll() : [];
        $may = static fn(array $p): bool => $p['state'] === 'live' || ($me && ($me['team'] || ($p['state'] === 'held' && $p['person'] === $me['id'])));
        if (!$posts || !$may($posts[0])) throw new Problem('There is no such question. It may have been removed.', 404);
        $t['posts'] = array_map(function (array $p): array {
            // a post of the old forum has no account; what stands there is whether the team wrote it
            $p['team'] = $p['email'] === null ? (bool) $p['team'] : in_array($p['email'], $this->config['team'], true);
            unset($p['email']);
            return $p;
        }, array_values(array_filter($posts, $may)));
        $t['follows'] = $me && $this->value('SELECT 1 FROM follows WHERE person = ? AND topic = ?', [$me['id'], $id]);
        return $t;
    }

    private const ROW = 'SELECT t.id, t.title, t.created, t.active, t.answer, t.old, q.body, q.state, p.name,
        (SELECT COUNT(*) FROM posts r WHERE r.topic = t.id AND r.state = \'live\' AND r.id <> q.id) AS answers
        FROM topics t JOIN posts q ON q.id = (SELECT MIN(id) FROM posts WHERE topic = t.id) LEFT JOIN people p ON p.id = t.person';

    /** @return array{rows: array, more: bool} */
    public function topics(string $which, int $page, int $size = 20): array
    {
        $where = match ($which) {
            'open' => 'q.state = \'live\' AND t.answer IS NULL AND NOT t.closed',
            'held' => 'EXISTS (SELECT 1 FROM posts h WHERE h.topic = t.id AND h.state = \'held\')',
            default => 'q.state = \'live\'',
        };
        $rows = $this->run(self::ROW . " WHERE $where ORDER BY t.active DESC, t.id DESC LIMIT ? OFFSET ?", [$size + 1, $size * max(0, $page - 1)])->fetchAll();
        return ['rows' => array_slice($rows, 0, $size), 'more' => count($rows) > $size];
    }

    public function waiting(): int
    {
        return (int) $this->value('SELECT COUNT(*) FROM posts WHERE state = \'held\'');
    }

    /** the words of a text that say what it is about, without their endings: "calculated" also finds "calculation" */
    private static function words(string $text): array
    {
        preg_match_all('/[\p{L}\p{N}][\p{L}\p{N}._-]*[\p{L}\p{N}]/u', mb_strtolower(mb_substr($text, 0, 300)), $m);
        $words = array_filter($m[0], static fn($w) => mb_strlen($w) > 2 && !in_array($w, ['the', 'and', 'for', 'not', 'how', 'why', 'does', 'can', 'with', 'what', 'when', 'from', 'are', 'was', 'has', 'have', 'this', 'that', 'lead-dbs', 'leaddbs', 'lead', 'dbs'], true));
        $words = array_map(static fn($w) => preg_match('/^\p{L}+$/u', $w) ? (mb_strlen($w) > 7 ? mb_substr($w, 0, 7) : (mb_strlen($w) > 4 ? preg_replace('/s$/', '', $w) : $w)) : $w, $words);
        return array_slice(array_values(array_unique($words)), 0, 8);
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
            [$head, $rest] = [mb_strtolower($c['title']), mb_strtolower($c['text'])];
            $in = count(array_filter($words, static fn($w) => str_contains($head, $w)));
            $near = count(array_filter($words, static fn($w) => str_contains($head, $w) || str_contains($rest, $w)));
            // half of the words, and one of them in the question itself
            if ($in && 2 * $near >= count($words)) $found[$i] = 2 * $in + $near;
        }
        arsort($found);
        return array_map(static fn($i) => $all[$i], array_slice(array_keys($found), 0, $most));
    }

    /** the questions that share the most words with a text: a word in the title counts three times, a rare one more */
    public function search(string $text, int $most = 20): array
    {
        $words = self::words($text);
        if (!$words) return [];
        $found = $shared = [];
        foreach ($words as $word) {
            $like = '%' . addcslashes($word, '%_\\') . '%';
            $hits = $this->run('SELECT t.id, MAX(t.title LIKE ? ESCAPE \'\\\') AS head FROM topics t JOIN posts q ON q.topic = t.id AND q.state = \'live\'
                WHERE (SELECT state FROM posts WHERE topic = t.id ORDER BY id LIMIT 1) = \'live\' AND (t.title LIKE ? ESCAPE \'\\\' OR q.body LIKE ? ESCAPE \'\\\') GROUP BY t.id LIMIT 400', [$like, $like, $like])->fetchAll();
            foreach ($hits as $h) $shared[$h['id']] = ($shared[$h['id']] ?? 0) + 1;
            foreach ($hits as $h) $found[$h['id']] = ($found[$h['id']] ?? 0) + (1 + 2 * $h['head']) * (1 + 1 / count($hits));
        }
        // a question must share half of the words
        $found = array_filter($found, static fn($id) => 2 * $shared[$id] >= count($words), ARRAY_FILTER_USE_KEY);
        arsort($found);
        $ids = array_slice(array_keys($found), 0, $most);
        if (!$ids) return [];
        $rows = array_column($this->run(self::ROW . ' WHERE t.id IN (' . implode(',', array_map('intval', $ids)) . ')')->fetchAll(), null, 'id');
        return array_map(static fn($id) => $rows[$id], $ids);
    }

    // ---------------------------------------------------------------- what the author and the team may do

    public function may(string $what, array $post, ?array $me): bool
    {
        if (!$me) return false;
        return match ($what) {
            'edit' => $me['team'] || ($post['person'] === $me['id'] && $post['state'] !== 'hidden'),
            'solve' => !$post['question'] && $post['state'] === 'live' && ($me['team'] || $post['asker'] === $me['id']),
            'approve' => $me['team'] && $post['state'] !== 'live',
            'hide' => $me['team'] && $post['state'] !== 'hidden',
            'block' => $me['team'] && $post['person'] !== null && $post['person'] !== $me['id'],
            'delete' => $me['team'] || ($post['person'] === $me['id'] && (!$post['question'] || !$this->value('SELECT 1 FROM posts WHERE topic = ? AND id <> ?', [$post['topic'], $post['id']]))),
            default => false,
        };
    }

    /** @return array the post as it was, so that the caller knows where to go and whom to write to */
    public function act(string $what, int $id, array $me, array $with = []): array
    {
        $post = $this->post($id);
        if (!$this->may($what, $post, $me)) throw new Problem('You can’t do that here.', 403);
        $this->together(fn() => match ($what) {
            'edit' => [$this->run('UPDATE posts SET body = ?, edited = ? WHERE id = ?', [self::body($with['body'] ?? ''), time(), $id]),
                $post['question'] && $this->run('UPDATE topics SET title = ? WHERE id = ?', [self::title($with['title'] ?? ''), $post['topic']])],
            'solve' => $this->run('UPDATE topics SET answer = CASE WHEN answer = ? THEN NULL ELSE ? END WHERE id = ?', [$id, $id, $post['topic']]),
            'approve' => [$this->run('UPDATE posts SET state = \'live\' WHERE id = ?', [$id]), $this->run('UPDATE topics SET active = ? WHERE id = ?', [time(), $post['topic']])],
            'hide' => [$this->run('UPDATE posts SET state = \'hidden\' WHERE id = ?', [$id]), $this->run('UPDATE topics SET answer = NULL WHERE answer = ?', [$id])],
            'block' => [$this->run('UPDATE people SET blocked = 1 WHERE id = ?', [$post['person']]), $this->run('DELETE FROM sessions WHERE person = ?', [$post['person']]), $this->run('UPDATE posts SET state = \'hidden\' WHERE person = ?', [$post['person']]), $this->run('UPDATE topics SET answer = NULL WHERE answer IN (SELECT id FROM posts WHERE person = ?)', [$post['person']])],
            'delete' => $post['question'] ? $this->run('DELETE FROM topics WHERE id = ?', [$post['topic']]) : [$this->run('UPDATE topics SET answer = NULL WHERE answer = ?', [$id]), $this->run('DELETE FROM posts WHERE id = ?', [$id])],
        });
        return $post;
    }

    public function follow(array $me, int $topic, bool $on): void
    {
        $this->topic($topic, $me);
        $this->run($on ? 'INSERT OR IGNORE INTO follows VALUES (?, ?)' : 'DELETE FROM follows WHERE person = ? AND topic = ?', [$me['id'], $topic]);
    }

    // ---------------------------------------------------------------- email

    /** who hears about a post that is out: all who follow its question, but not who wrote it */
    public function listeners(array $post): array
    {
        return $this->run('SELECT p.id, p.email FROM follows f JOIN people p ON p.id = f.person WHERE f.topic = ? AND p.mail AND NOT p.blocked AND p.id IS NOT ?', [$post['topic'], $post['person']])->fetchAll();
    }

    /** the signature of a link that ends the emails about a question without signing in */
    public function pass(int $person, int $topic): string
    {
        return substr($this->keyed("quiet:$person:$topic"), 0, 32);
    }

    public function quiet(int $person, int $topic, string $pass): bool
    {
        if (!hash_equals($this->pass($person, $topic), $pass)) return false;
        $this->run('DELETE FROM follows WHERE person = ? AND topic = ?', [$person, $topic]);
        return true;
    }

    // ---------------------------------------------------------------- care

    /** once a day a copy beside the database, one for each day of the week, so that a mistake can be undone */
    public function backup(): void
    {
        $copy = dirname($this->config['database']) . '/backup-' . gmdate('N') . '.sqlite';
        if (!$this->config['backups'] || (is_file($copy) && filemtime($copy) > time() - 2 * 86400)) return;
        $new = "$copy." . bin2hex(random_bytes(4));
        $before = umask(0077);
        try {
            $this->run('VACUUM INTO ?', [$new]);
            rename($new, $copy);
        } finally {
            umask($before);
            if (is_file($new)) unlink($new);
        }
    }

    /**
     * one question of the old forum (import.php), without names; again with the same number it is written anew
     * @param array{old: int, title: string, posts: array<array{body: string, created: int, team: bool, answer: bool}>} $topic
     */
    public function import(array $topic): void
    {
        $title = self::title($topic['title']);
        $this->together(function () use ($topic, $title) {
            $first = $topic['posts'][0]['created'];
            $id = $this->value('SELECT id FROM topics WHERE old = ?', [$topic['old']]) ?: null;
            if ($id) $this->run('DELETE FROM posts WHERE topic = ?', [$id]);
            $this->run('INSERT INTO topics (id, title, created, active, closed, old) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET title = excluded.title, answer = NULL', [$id, $title, $first, end($topic['posts'])['created'], $topic['old']]);
            $id ??= (int) $this->db->lastInsertId();
            foreach ($topic['posts'] as $p) {
                $this->run('INSERT INTO posts (topic, body, created, team) VALUES (?, ?, ?, ?)', [$id, self::body($p['body']), $p['created'], (int) $p['team']]);
                if ($p['answer']) $this->run('UPDATE topics SET answer = ? WHERE id = ?', [(int) $this->db->lastInsertId(), $id]);
            }
        });
    }
}
