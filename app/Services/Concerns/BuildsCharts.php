<?php

namespace App\Services\Concerns;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/** Shapes data for the summary tiles and graphs (drawn by Pages/Report/Charts.jsx). */
trait BuildsCharts
{
    private function tile(string $label, float|int $value, bool $money = false, ?string $note = null): array
    {
        return compact('label', 'value', 'money', 'note');
    }

    private function unpriced(Collection $lines, string $key = 'amount'): ?string
    {
        $count = $lines->whereNull($key)->count();

        return $count ? "{$count} line(s) have no buying price and are not counted" : null;
    }

    /** Daily up to 31 days, weekly up to 6 months, otherwise monthly. */
    private function bucketSize(array $f): string
    {
        $days = CarbonImmutable::parse($f['from'])->diffInDays(CarbonImmutable::parse($f['to'])) + 1;

        return $days <= 31 ? 'day' : ($days <= 184 ? 'week' : 'month');
    }

    private function bucketKey(CarbonInterface $at, string $size): string
    {
        return match ($size) {
            'day'   => $at->format('Y-m-d'),
            'week'  => $at->copy()->startOfWeek()->format('Y-m-d'),
            default => $at->format('Y-m'),
        };
    }

    /** Every period in the range (empty ones included): key => label. */
    private function buckets(array $f): array
    {
        $size = $this->bucketSize($f);
        $end  = CarbonImmutable::parse($f['to']);
        $day  = CarbonImmutable::parse($f['from']);
        $out  = [];

        while ($day <= $end) {
            $out[$this->bucketKey($day, $size)] ??= $day->format($size === 'month' ? 'M Y' : 'M j');
            $day = $day->addDay();
        }

        return $out;
    }

    /**
     * @param array<int, array{0:string, 1:string, 2:Collection, 3:string}> $series
     *        [key, label, lines (each with an 'at' date), field to add up]
     */
    private function columnsChart(string $title, array $f, bool $money, array $series): array
    {
        $size = $this->bucketSize($f);
        $data = [];

        foreach ($this->buckets($f) as $key => $label) {
            $data[$key] = ['label' => $label];
        }

        foreach ($series as [$name, , $lines, $field]) {
            $sums = $lines->groupBy(fn ($l) => $this->bucketKey($l['at'], $size))
                ->map(fn ($g) => round($g->sum($field), 2));

            foreach ($data as $key => $row) {
                $data[$key][$name] = $sums[$key] ?? 0;
            }
        }

        return [
            'type'   => 'columns',
            'title'  => $title . ' per ' . $size,
            'money'  => $money,
            'series' => array_map(fn ($s) => ['key' => $s[0], 'label' => $s[1]], $series),
            'data'   => array_values($data),
        ];
    }

    /** @param Collection $data  rows of ['label' => string, 'value' => number] */
    private function barsChart(string $title, Collection $data, bool $money = false, string $suffix = ''): array
    {
        return [
            'type'   => 'bars',
            'title'  => $title,
            'money'  => $money,
            'suffix' => $suffix,
            'data'   => $data->values()->all(),
        ];
    }

    /** Top 10 totals of $field grouped by $group. */
    private function sumBy(Collection $lines, string $group, string $field): Collection
    {
        return $lines->groupBy($group)
            ->map(fn ($g, $label) => ['label' => (string) $label, 'value' => round($g->sum($field), 2)])
            ->filter(fn ($r) => $r['value'] != 0)
            ->sortByDesc('value')
            ->take(10)
            ->values();
    }

    private function name(array $row): string
    {
        return trim("{$row['item']} {$row['brand']} {$row['size']} {$row['unit']}");
    }
}
