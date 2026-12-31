<?php
declare(strict_types=1);
namespace LeadForum;

/** Member activity and private review results. */
trait Updates
{
    private const UPDATE_SCHEMA = "
        CREATE TABLE IF NOT EXISTS publications (
            serial INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER UNIQUE NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            topic INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE, audience INTEGER NOT NULL, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS publications_topic ON publications(topic, serial);
        CREATE TABLE IF NOT EXISTS reads (
            person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, topic INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
            serial INTEGER NOT NULL, PRIMARY KEY(person, topic));
        CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER NOT NULL UNIQUE REFERENCES posts(id) ON DELETE CASCADE,
            person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, decision TEXT NOT NULL, reason TEXT NOT NULL,
            at INTEGER NOT NULL, opened INTEGER NOT NULL DEFAULT 0);
        CREATE INDEX IF NOT EXISTS feedback_person ON feedback(person, id);
        CREATE TABLE IF NOT EXISTS review_mail (person INTEGER PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE);";

    /** A public post becomes new at publication time, even if a newer reply was approved first. */
    private function published(int $post, int $topic): void
    {
        $this->run('INSERT OR REPLACE INTO publications (post, topic, audience, at)
            SELECT ?, ?, COALESCE(MAX(id), 0), ? FROM people', [$post, $topic, time()]);
    }

    // Only public activity from other members, published since the reader joined.
    private const UNREAD = "EXISTS (SELECT 1 FROM publications a JOIN posts reply ON reply.id = a.post
        WHERE a.topic = t.id AND a.audience >= :viewer AND reply.state = 'live' AND reply.person IS NOT :viewer
        AND a.serial > COALESCE((SELECT serial FROM reads WHERE person = :viewer AND topic = t.id), 0))";

    public function unreadFollowing(array $me): bool
    {
        return (bool) $this->value("SELECT 1 FROM follows f JOIN topics t ON t.id = f.topic
            WHERE f.person = :viewer AND f.mail AND (SELECT state FROM posts WHERE topic = t.id ORDER BY id LIMIT 1) = 'live'
            AND " . self::UNREAD . ' LIMIT 1', [':viewer' => $me['id']]);
    }

    /** Only acknowledge a visible publication that the browser actually rendered, never a later one. */
    public function markRead(array $me, int $topic, int $serial): void
    {
        $this->run("INSERT INTO reads (person, topic, serial)
            SELECT :viewer, a.topic, a.serial FROM publications a JOIN posts p ON p.id = a.post
            WHERE a.topic = :topic AND a.serial = :serial AND p.state = 'live' AND a.audience >= :viewer
            AND (SELECT state FROM posts WHERE topic = a.topic ORDER BY id LIMIT 1) = 'live'
            ON CONFLICT(person, topic) DO UPDATE SET serial = excluded.serial WHERE excluded.serial > reads.serial",
            [':viewer' => $me['id'], ':topic' => $topic, ':serial' => $serial]);
    }

    public const REASONS = [
        'revise' => [
            'privacy' => 'Remove identifying details, including names, dates, IDs and file paths.',
            'details' => 'Add the Lead-DBS version, steps you took and what you expected to happen.',
            'clarify' => 'Clarify the question and include only the relevant part of any error message.',
        ],
        'reject' => [
            'off-topic' => 'This submission is outside the scope of the Lead-DBS forum.',
            'duplicate' => 'This submission duplicates an existing discussion. Please use the original thread.',
            'privacy' => 'This submission contains sensitive information and cannot be published.',
            'conduct' => 'This submission does not meet the forum’s standards for respectful discussion.',
        ],
    ];

    public function feedbackCount(array $me): int
    {
        return (int) $this->value('SELECT COUNT(*) FROM feedback WHERE person = ? AND NOT opened', [$me['id']]);
    }

    public function feedback(array $me, int $page): array
    {
        // Do not disclose a hidden question, even to someone who wrote a reply.
        return $this->page("SELECT f.*, p.topic, p.created, p.state, p.id = q.id AS question,
            CASE WHEN p.state <> 'hidden' AND (q.state = 'live' OR (q.state = 'held' AND q.person = :viewer))
                THEN t.title END AS title
            FROM feedback f JOIN posts p ON p.id = f.post JOIN topics t ON t.id = p.topic
            JOIN posts q ON q.id = (SELECT MIN(id) FROM posts WHERE topic = t.id)
            WHERE f.person = :viewer ORDER BY f.id DESC", [':viewer' => $me['id']], $page);
    }

    public function acknowledge(array $me, int $through): void
    {
        $this->run('UPDATE feedback SET opened = 1 WHERE person = ? AND id <= ?', [$me['id'], $through]);
    }

    public function wantsReviewMail(int $person): bool
    {
        return (bool) $this->value('SELECT 1 FROM review_mail WHERE person = ?', [$person]);
    }

    public function feedbackRecipient(int $post): ?string
    {
        return $this->value('SELECT p.email FROM feedback f JOIN review_mail m ON m.person = f.person
            JOIN people p ON p.id = f.person WHERE f.post = ? AND NOT p.blocked', [$post]) ?: null;
    }
}
