<?php
declare(strict_types=1);
namespace LeadForum;

use RuntimeException;

/** Administrative operations share the forum's transactions, audit log and private data directory. */
trait Administration
{
    /** Browser controls can narrow the enrolled roster. Only private configuration can expand it. */
    private static function staffSettings(array $c): array
    {
        $file = dirname($c['database']) . '/staff.json';
        $settings = [];
        if (file_exists($file) || is_link($file)) {
            if (is_link($file) || !is_file($file) || (fileperms($file) & 0077)) throw new RuntimeException('staff settings must be private');
            $settings = json_decode((string) file_get_contents($file), true, 8, JSON_THROW_ON_ERROR);
            if (!is_array($settings)) throw new RuntimeException('invalid staff settings');
            foreach ($settings as $row) {
                if (!is_bool($row['paused'] ?? null) || !is_bool($row['muted'] ?? null) || !is_int($row['revision'] ?? null)) {
                    throw new RuntimeException('invalid staff setting');
                }
            }
        }
        $c['staff'] = $settings;
        $c['enrolled'] = $c['team'];
        $c['admins'] = array_intersect($c['team'], array_map(self::email(...), $c['admins'] ?? []));
        $c['eligible'] = $c['alerts'];
        $c['team'] = array_filter($c['enrolled'], static fn($email) => in_array($email, $c['admins'], true) || empty($settings[$email]['paused']));
        $c['alerts'] = array_filter(array_intersect($c['team'], $c['eligible']), static fn($email) => empty($settings[$email]['muted']));
        return $c;
    }

    /** Keep authenticator replay protection independent of the current role. Never elevate an existing login. */
    private function sessionFactor(string $email): string
    {
        $factor = $this->factor($email);
        if ($factor === '') return '';
        $admin = in_array($email, $this->config['admins'], true);
        $revision = $this->config['staff'][$email]['revision'] ?? 0;
        if (!$admin && !$revision) return $factor; // existing moderator sessions
        return $this->keyed(($admin ? 'admin' : 'staff') . ":$revision:$factor");
    }

    public function requireAdmin(?array $me, bool $write = false): void
    {
        if (empty($me['admin']) || !in_array($me['email'], $this->config['admins'], true)) {
            throw new Problem('Only administrators can open this page.', 403);
        }
        if ($write && !$this->adminWriteReady($me)) {
            throw new Problem('Sign out and sign in again before making administrative changes.', 403);
        }
    }

    public function adminWriteReady(array $me): bool
    {
        return !empty($me['admin']) && $me['started'] > time() - 600;
    }

    public function staffRoster(array $me): array
    {
        $this->requireAdmin($me);
        $rows = [];
        foreach ($this->config['candidates'] as $email) {
            $person = $this->run('SELECT id, name FROM people WHERE email = ?', [$email])->fetch();
            $admin = in_array($email, $this->config['admins'], true);
            $paired = in_array($email, $this->config['enrolled'], true);
            $active = in_array($email, $this->config['team'], true);
            $alerts = in_array($email, $this->config['alerts'], true);
            $actions = [];
            if ($person && $paired) {
                $protected = $alerts && count($this->config['alerts']) === 1;
                if (!$admin && !$protected) $actions[] = $active ? 'pause' : 'resume';
                if ($active && !$protected && in_array($email, $this->config['eligible'], true)) $actions[] = $alerts ? 'mute' : 'notify';
                if (!$admin && $active) $actions[] = 'signout';
            }
            $id = (int) ($person['id'] ?? 0);
            $version = $this->keyed(json_encode([$id, $email, $admin, $active, $alerts, $this->config['staff'][$email] ?? null], JSON_THROW_ON_ERROR));
            $rows[] = compact('id', 'email', 'admin', 'paired', 'active', 'alerts', 'version', 'actions') + ['name' => $person['name'] ?? 'Awaiting sign-in'];
        }
        return $rows;
    }

    public function staffTarget(array $me, int $id, string $what, string $version): array
    {
        $this->requireAdmin($me, true);
        foreach ($this->staffRoster($me) as $row) {
            if (!$id || $row['id'] !== $id) continue;
            if (!hash_equals($row['version'], $version)) throw new Problem('Access has changed. Check the current staff list before continuing.', 409);
            if (in_array($what, $row['actions'], true)) return $row;
        }
        throw new Problem('That change is unavailable. Keep at least one moderator on alerts.', 403);
    }

    /** Serialize with device pairing. Keep suspensions outside recovery copies so restoring posts cannot restore access. */
    public function changeStaff(array $me, int $id, string $what, string $version): void
    {
        $this->requireAdmin($me, true);
        $before = umask(0077);
        try {
            $lock = fopen($this->beside('pair.lock'), 'c');
            if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) throw new Problem('Someone else is updating staff access. Please retry.', 409);
            $fresh = self::config($this->config['path'], '');
            if ($fresh['staff'] !== $this->config['staff'] || $fresh['admins'] !== $this->config['admins'] ||
                $fresh['enrolled'] !== $this->config['enrolled'] || $fresh['eligible'] !== $this->config['eligible'] ||
                $fresh['factors'] !== $this->config['factors']) throw new Problem('Staff settings changed. Reload the page and try again.', 409);
            $target = $this->staffTarget($me, $id, $what, $version);
            $email = $target['email'];
            $settings = $fresh['staff'];
            $row = $settings[$email] ?? ['paused' => false, 'muted' => false, 'revision' => 0];
            $access = in_array($what, ['pause', 'resume', 'signout'], true);
            if ($access) {
                $row['paused'] = $what === 'pause';
                ++$row['revision'];
            } else {
                $row['muted'] = $what === 'mute';
            }
            $settings[$email] = $row;
            $file = $this->beside('staff.json');
            $tmp = $file . '.' . bin2hex(random_bytes(6));
            $json = json_encode($settings, JSON_THROW_ON_ERROR);
            if (file_put_contents($tmp, $json) !== strlen($json)) throw new RuntimeException('could not save staff settings');
            $this->together(function () use ($me, $access, $id, $email, $what, $tmp, $file) {
                if ($access) {
                    $this->run('DELETE FROM sessions WHERE person = ?', [$id]);
                    $this->run('DELETE FROM codes WHERE email = ?', [$email]);
                }
                $this->audit($me['id'], $what, $id);
                if (!rename($tmp, $file)) throw new RuntimeException('could not apply staff settings');
            });
        } finally {
            if (isset($tmp) && is_file($tmp)) unlink($tmp);
            if ($lock ?? false) fclose($lock);
            umask($before);
        }
    }

    /** Do not expose addresses, private posts or sign-in data in the activity stream. */
    public function adminEvents(array $me, string $filter): array
    {
        $this->requireAdmin($me);
        $where = match ($filter) {
            'all' => '',
            'access' => " AND a.action IN ('pause', 'resume', 'signout', 'mute', 'notify', 'sign-in')",
            'moderation' => " AND a.action IN ('approve', 'revise', 'reject', 'hide', 'dismiss', 'block', 'unblock', 'delete', 'edit', 'solve', 'unsolve')",
            'backups' => " AND a.action = 'backup'",
            default => throw new Problem('There is no such activity filter.', 400),
        };
        return $this->run("SELECT a.at, a.actor, a.action, a.target, p.name, q.topic
            FROM audit a LEFT JOIN people p ON p.id=a.actor
            LEFT JOIN posts q ON q.id=a.target AND a.action IN ('approve','revise','reject','hide','dismiss','block','edit','solve','unsolve')
            WHERE a.at >= ? $where ORDER BY a.at DESC, a.rowid DESC LIMIT 50", [time() - 30 * 86400])->fetchAll();
    }

    public function openReports(array $me): int
    {
        $this->requireAdmin($me);
        return (int) $this->value('SELECT COUNT(*) FROM reports');
    }

    public function backupHistory(array $me): array
    {
        $this->requireAdmin($me);
        $rows = [];
        foreach (array_reverse(glob($this->beside('backup-????-??-??.sqlite')) ?: []) as $file) {
            if (is_file($file) && !is_link($file)) $rows[] = ['at' => filemtime($file), 'size' => filesize($file)];
        }
        return $rows;
    }

    public function backupNow(array $me): void
    {
        $this->requireAdmin($me, true);
        if (!$this->config['backups']) throw new Problem('Backups are disabled on this server.', 403);
        $this->limit('admin-backup', 'all', 3, 3600);
        $this->writeBackup();
        $this->audit($me['id'], 'backup', 0);
    }
}
