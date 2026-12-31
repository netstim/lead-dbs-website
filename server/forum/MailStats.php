<?php
declare(strict_types=1);
namespace LeadForum;

/** Best-effort handoff counts for the current UTC hour and the preceding 23 hours. */
final class MailStats
{
    private const ZERO = ['sent' => 0, 'failed' => 0, 'slow' => 0, 'max_ms' => 0, 'last' => 0];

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
