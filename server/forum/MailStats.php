<?php
declare(strict_types=1);
namespace LeadForum;

/** Local mail handoffs and a separate optional observation from a dedicated inbox. */
final class MailStats
{
    private const ZERO = ['sent' => 0, 'failed' => 0, 'slow' => 0, 'max_ms' => 0, 'last' => 0];
    private const DELIVERY = 'inbox-check.json';

    /** @return array{status: string, at: int, ms: ?int} */
    public static function delivery(string $database): array
    {
        $path = dirname($database) . '/' . self::DELIVERY;
        $missing = ['status' => 'unconfigured', 'at' => 0, 'ms' => null];
        $invalid = ['status' => 'failed', 'at' => 0, 'ms' => null];
        if (is_link($path) || $path === $database) return $invalid;
        if (!file_exists($path)) return $missing;
        $stat = @stat($path);
        if (!$stat || !is_file($path) || ($stat['mode'] & 0077) || $stat['nlink'] !== 1 || $stat['size'] > 128) return $invalid;
        $row = json_decode((string) @file_get_contents($path, false, null, 0, 128), true, 3);
        $now = time();
        $at = $row['at'] ?? null;
        if (!is_int($at) || $at < 1 || $at > $now || !array_key_exists('ms', $row) || count($row) !== 2) return $invalid;
        $ms = $row['ms'];
        if ($ms !== null && (!is_int($ms) || $ms < 0 || $ms > 999999)) return $invalid;
        $status = match (true) {
            $at < $now - 36 * 3600 => 'stale',
            $ms === null => 'failed',
            $ms > 60000 => 'slow',
            default => 'ok',
        };
        return compact('status', 'at', 'ms');
    }

    /** CLI only. The preview's private configuration determines the destination. */
    public static function recordDelivery(string $result): void
    {
        if (PHP_SAPI !== 'cli' || !is_file(__DIR__ . '/where.php') || !preg_match('/^(failed|[0-9]{1,6})$/D', $result)) throw new \RuntimeException();
        require_once __DIR__ . '/Forum.php';
        $config = Forum::config(null, dirname(__DIR__, 2));
        if (rtrim($config['site'], '/') !== 'https://www.lead-dbs.org/dev' || $config['delivery'] !== 'mail'
            || !is_file($config['database'])) throw new \RuntimeException();
        $path = dirname($config['database']) . '/' . self::DELIVERY;
        if (is_link($path) || (file_exists($path) && (realpath($path) === realpath($config['database'])
            || realpath($path) === realpath($config['path'])))) throw new \RuntimeException();
        $data = json_encode(['at' => time(), 'ms' => $result === 'failed' ? null : (int) $result], JSON_THROW_ON_ERROR);
        $before = umask(0077);
        try {
            $tmp = $path . '.' . bin2hex(random_bytes(12));
            $file = @fopen($tmp, 'xb');
            if (!$file || fwrite($file, $data) !== strlen($data) || !fflush($file) || !rename($tmp, $path)) throw new \RuntimeException();
        } finally {
            if (!empty($file)) {
                fclose($file);
                if (is_file($tmp)) @unlink($tmp);
            }
            umask($before);
        }
    }

    public static function record(string $database, bool $sent, int $ms): void
    {
        self::hours($database, $sent, $ms);
    }

    public static function recent(string $database): array
    {
        $total = self::ZERO;
        foreach (self::hours($database) as $row) {
            foreach (['sent', 'failed', 'slow'] as $key) $total[$key] += $row[$key];
            foreach (['max_ms', 'last'] as $key) $total[$key] = max($total[$key], $row[$key]);
        }
        return $total;
    }

    /** Read and, for a handoff, update under the same lock. Never queue a sign-in behind another writer. */
    private static function hours(string $database, ?bool $sent = null, int $ms = 0): array
    {
        $before = umask(0077);
        try {
            $path = dirname($database) . '/mail-stats.json';
            if (basename($database) === 'mail-stats.json' || @is_link($path) || (@file_exists($path) && !@is_file($path))) return [];
            $file = @fopen($path, $sent === null ? 'rb' : 'c+b');
            if (!$file || !@flock($file, ($sent === null ? LOCK_SH : LOCK_EX) | LOCK_NB)) return [];
            $stat = @fstat($file);
            if (!$stat || $stat['nlink'] !== 1 || ($stat['mode'] & 0077)) return [];

            $now = time();
            $hour = intdiv($now, 3600);
            $raw = @fread($file, 8192);
            if ($raw === false) return [];
            $saved = json_decode($raw, true, 4);
            $hours = [];
            for ($h = $hour - 23; $h <= $hour; $h++) {
                $row = $saved[$h] ?? null;
                if (!is_array($row)) continue;
                foreach (self::ZERO as $key => $_) {
                    if (!is_int($row[$key] ?? null) || $row[$key] < 0) continue 2;
                }
                if (intdiv($row['last'], 3600) !== $h || $row['last'] > $now) continue;
                if (max($row['sent'], $row['failed'], $row['slow']) >= intdiv(PHP_INT_MAX, 24)) continue;
                $hours[$h] = array_intersect_key($row, self::ZERO);
            }
            if ($sent === null) return $hours;

            $hours[$hour] ??= self::ZERO;
            $hours[$hour][$sent ? 'sent' : 'failed']++;
            if ($ms >= 1000) $hours[$hour]['slow']++;
            $hours[$hour]['max_ms'] = max($hours[$hour]['max_ms'], $ms);
            $hours[$hour]['last'] = $now;
            $data = json_encode($hours, JSON_THROW_ON_ERROR);
            if (@rewind($file) && @fwrite($file, $data) === strlen($data)) @ftruncate($file, strlen($data));
            return $hours;
        } catch (\Throwable) {
            return [];
        } finally {
            umask($before);
            if (!empty($file)) @fclose($file);
        }
    }
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    // Keep filesystem paths and configuration details out of the workflow logs.
    set_error_handler(static fn() => true);
    try {
        if (($argv[1] ?? '') !== 'delivery' || $argc !== 2) throw new \RuntimeException();
        $input = stream_get_contents(STDIN, 9);
        if (!preg_match('/^([^\r\n]{1,6})(?:\r?\n)?$/D', (string) $input, $match)) throw new \RuntimeException();
        MailStats::recordDelivery($match[1]);
    } catch (\Throwable) {
        fwrite(STDERR, "Could not record the preview inbox result.\n");
        exit(1);
    }
}
