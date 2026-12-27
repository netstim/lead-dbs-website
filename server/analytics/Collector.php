<?php
declare(strict_types=1);
namespace LeadAnalytics;

use Closure;
use DateTimeImmutable;
use InvalidArgumentException;

require_once __DIR__ . '/Storage.php';

/** Private state only: no raw address, user agent, path or patient field is stored. */
final class Collector
{
    private Storage $storage;
    private string $key;
    private Closure $countryLookup;

    public function __construct(Storage $storage, string $key, callable $countryLookup)
    {
        if (strlen($key) < 32) throw new InvalidArgumentException('Key must have at least 32 random bytes.');
        $this->storage = $storage;
        $this->key = $key;
        $this->countryLookup = Closure::fromCallable($countryLookup);
    }

    /** Schema 1: the website's downloads and the MATLAB version. Schema 2: the Python version. */
    public static function validate(array $event): array
    {
        if (($event['schema'] ?? null) === 2) return self::validateSoftware($event);
        $allowed = ['schema','event_id','kind','item','app_version','runtime_version','outcome','consent'];
        if (array_diff(array_keys($event), $allowed)) throw new InvalidArgumentException('Unsupported fields.');
        foreach (['schema','event_id','kind','item','outcome'] as $field) {
            if (!array_key_exists($field, $event)) throw new InvalidArgumentException('Missing required field.');
        }
        if ($event['schema'] !== 1) throw new InvalidArgumentException('Invalid schema.');
        if (($event['kind'] ?? '') === 'access' && ($event['consent'] ?? false) !== true) throw new InvalidArgumentException('App analytics requires opt-in.');
        if (!is_string($event['event_id']) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $event['event_id'])) throw new InvalidArgumentException('Invalid event ID.');
        if (!in_array($event['kind'], ['access','download'], true)) throw new InvalidArgumentException('Invalid event kind.');
        if (!is_string($event['item']) || !preg_match('/^[A-Za-z0-9_.-]{1,100}$/D', $event['item'])) throw new InvalidArgumentException('Invalid item.');
        if ($event['kind'] === 'access' && !in_array($event['item'], ['dbs','group','connectome','anatomy','other'], true)) throw new InvalidArgumentException('Invalid tool.');
        $outcomes = $event['kind'] === 'access' ? ['request'] : ['request','redirect','file_response','not_found'];
        if (!in_array($event['outcome'], $outcomes, true)) throw new InvalidArgumentException('Invalid outcome.');
        foreach (['app_version','runtime_version'] as $field) {
            $event[$field] = $event[$field] ?? 'unknown';
            if (!is_string($event[$field]) || !preg_match('/^(?:unknown|[0-9]{1,3}(?:\.[0-9]{1,4}){0,3}(?:-[a-z0-9]{1,12})?|R[0-9]{4}[ab])$/D', $event[$field])) throw new InvalidArgumentException('Invalid version.');
        }
        return $event;
    }

    /**
     * One opening of the Python version, or one step that ended. Steps and error types that are not in
     * software.json are kept as "other": a newer version is still counted, and no unknown word is stored.
     */
    private static function validateSoftware(array $event): array
    {
        $required = ['schema','event_id','product','kind','app_version','runtime_version','os','consent'];
        $kind = $event['kind'] ?? null;
        if (!in_array($kind, ['open','step'], true)) throw new InvalidArgumentException('Invalid event kind.');
        if ($kind === 'step') array_push($required, 'step', 'outcome');
        if (($event['outcome'] ?? null) === 'failed') $required[] = 'error_type';
        if (array_diff(array_keys($event), $required)) throw new InvalidArgumentException('Unsupported fields.');
        foreach ($required as $field) {
            if (!array_key_exists($field, $event)) throw new InvalidArgumentException('Missing required field.');
            if (!in_array($field, ['schema','consent'], true) && !is_string($event[$field])) throw new InvalidArgumentException('Invalid field.');
        }
        if ($event['consent'] !== true) throw new InvalidArgumentException('App analytics requires opt-in.');
        $lists = self::softwareLists()[$event['product']] ?? null;
        if ($lists === null) throw new InvalidArgumentException('Invalid product.');
        $shapes = [
            'event_id' => '/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D',
            'app_version' => '/^[0-9A-Za-z.+-]{1,32}$/D',
            'runtime_version' => '/^(?:unknown|[0-9]{1,2}\.[0-9]{1,2})$/D',
            'os' => '/^(?:macos|windows|linux|other)$/D',
            'step' => '/^[a-z][a-z0-9_]{0,39}$/D',
            'outcome' => '/^(?:finished|failed|cancelled)$/D',
            'error_type' => '/^[A-Za-z_][A-Za-z0-9_]{0,63}$/D',
        ];
        foreach ($shapes as $field => $shape) {
            if (isset($event[$field]) && !preg_match($shape, $event[$field])) throw new InvalidArgumentException('Invalid ' . $field . '.');
        }
        $step = $event['step'] ?? '';
        $error = $event['error_type'] ?? '';
        return [
            'event_id' => $event['event_id'],
            'kind' => $kind,
            'item' => $kind === 'open' ? $event['product'] : (in_array($step, $lists['steps'], true) ? $step : 'other'),
            'app_version' => $event['app_version'],
            'runtime_version' => $event['runtime_version'],
            'outcome' => $kind === 'open' ? 'request' : $event['outcome'],
            'product' => $event['product'],
            'os' => $event['os'],
            'error_type' => $error === '' || in_array($error, $lists['errors'], true) ? $error : 'Other',
        ];
    }

    private static function softwareLists(): array
    {
        static $lists = null;
        return $lists ??= json_decode((string) file_get_contents(__DIR__ . '/software.json'), true, 8, JSON_THROW_ON_ERROR);
    }

    /**
     * Returns accepted, duplicate, rate_limited or over_capacity. The two rejections that need no
     * write are decided before the country lookup and without the SQLite write lock; they are not
     * counted in the metrics table, which would otherwise grow under the load being shed.
     */
    public function record(array $event, string $address, string $agent, ?DateTimeImmutable $now = null): string
    {
        $event = self::validate($event);
        if (filter_var($address, FILTER_VALIDATE_IP) === false) throw new InvalidArgumentException('Invalid remote address.');
        if ($this->storage->overCapacity()) {
            return 'over_capacity';
        }
        $now = Storage::utc($now);
        $day = $now->format('Y-m-d');
        $subject = hash_hmac('sha256', $day . ':' . bin2hex(inet_pton($address)), $this->key);
        $bucket = hash_hmac('sha256', $now->format('Y-m-d H:i') . ':' . $subject, $this->key);
        if ($this->storage->requestsInBucket($bucket) >= Storage::RATE_LIMIT_PER_MINUTE) {
            return 'rate_limited';
        }
        // This is a user-agent declaration, not independently verified bot identity.
        $traffic = preg_match('/bot|crawler|spider|headless/i', substr($agent, 0, 512)) ? 'declared_automation' : 'unclassified';
        $country = ($this->countryLookup)($address);
        if (!is_string($country) || !preg_match('/^[A-Z]{2}$/D', $country)) $country = 'ZZ';
        return $this->storage->record([
            'event_id' => $event['event_id'],
            'day' => $day,
            'hour' => (int) $now->format('H'),
            'subject' => $subject,
            'kind' => $event['kind'],
            'item' => $event['item'],
            'app_version' => $event['app_version'],
            'runtime_version' => $event['runtime_version'],
            'country' => $country,
            'outcome' => $event['outcome'],
            'traffic' => $traffic,
            'product' => $event['product'] ?? '',
            'os' => $event['os'] ?? '',
            'error_type' => $event['error_type'] ?? '',
        ], $bucket);
    }
}
