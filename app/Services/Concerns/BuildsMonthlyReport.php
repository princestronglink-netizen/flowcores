<?php

namespace App\Services\Concerns;

use App\Models\StockMovement;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/** One row per item (or size), one column per month, plus stock today. */
trait BuildsMonthlyReport
{
    private function monthly(array $f): array
    {
        $metric = $f['metric'];
        $money  = in_array($metric, self::MONEY_METRICS, true);
        $isEnd  = $metric === 'closing';
        $byItem = $f['group'] === 'item';

        // 'Y-m' => 'Jan 2026', oldest first.
        $months = [];
        $end    = CarbonImmutable::parse($f['to']);
        for ($m = CarbonImmutable::parse($f['from'])->startOfMonth(); $m <= $end; $m = $m->addMonth()) {
            $months[$m->format('Y-m')] = $m->format('M Y');
        }

        $variants = $this->variants($f)->get()->toBase();
        $groupOf  = $variants->mapWithKeys(fn ($v) => [$v->id => $byItem ? $v->brand->item_id : $v->id]);

        // values[variant_id][Y-m] = number
        [$values, $unpriced] = $isEnd
            ? [$this->monthEndStock($variants, $months), 0]
            : $this->monthValues($f, $metric);

        $rows = $variants->groupBy(fn ($v) => $groupOf[$v->id])->map(function (Collection $group) use ($values, $months, $byItem, $isEnd) {
            $first = $this->describe($group->first());
            $row   = $byItem
                ? ['category' => $first['category'], 'item' => $first['item']]
                : $first;

            $total = 0;
            foreach (array_keys($months) as $key) {
                $sum = round($group->sum(fn ($v) => $values[$v->id][$key] ?? 0), 2);
                $row["m_{$key}"] = $sum;
                $total += $sum;
            }

            // Month-end stock is a level, not an amount: adding months together means nothing.
            if (! $isEnd) {
                $row['total']   = round($total, 2);
                $row['average'] = round($total / count($months), 2);
            }

            $row['current'] = $group->sum(fn ($v) => (int) $v->stock);

            return $row;
        })->values();

        $rows = $rows->sortBy(
            fn ($r) => $r['item'] . ' ' . ($r['brand'] ?? '') . ' ' . ($r['size'] ?? ''),
            SORT_NATURAL | SORT_FLAG_CASE,
        );

        $columns = $byItem
            ? [$this->col('category', 'Category'), $this->col('item', 'Item')]
            : $this->itemColumns();

        $sum = [];
        foreach ($months as $key => $label) {
            $columns[] = $this->col("m_{$key}", $label, true, $money);
            $sum[]     = "m_{$key}";
        }

        if (! $isEnd) {
            $columns[] = $this->col('total', 'Total', true, $money);
            $columns[] = $this->col('average', 'Average per month', true, $money);
            array_push($sum, 'total', 'average');
        }

        $columns[] = $this->col('current', 'Stock today', true);
        $sum[]     = 'current';

        /* ----------------------------- Graphs ----------------------------- */

        $title  = self::METRICS[$metric];
        $label  = fn (array $r) => trim($r['item'] . ' ' . ($r['brand'] ?? '') . ' ' . ($r['size'] ?? '') . ' ' . ($r['unit'] ?? ''));
        $latest = array_key_last($months);
        $rank   = fn (array $r) => $isEnd ? $r["m_{$latest}"] : $r['total'];
        $top    = $rows->filter(fn ($r) => $rank($r) != 0)->sortByDesc($rank)->values();

        $points = fn (Collection $set) => collect($months)
            ->map(fn ($text, $key) => ['label' => $text, 'value' => round($set->sum("m_{$key}"), 2)])
            ->values()
            ->all();

        $monthTotals = [
            'type'   => 'columns',
            'title'  => "{$title}: all items per month",
            'money'  => $money,
            'series' => [['key' => 'value', 'label' => $title]],
            'data'   => $points($rows),
        ];

        $charts = [
            $monthTotals,
            $this->barsChart(
                $isEnd ? "Highest stock, {$months[$latest]}" : "Top items: {$title}",
                $top->take(10)->map(fn ($r) => ['label' => $label($r), 'value' => $rank($r)]),
                $money,
            ),
            $this->barsChart(
                'Current stock: top items',
                $rows->where('current', '>', 0)->sortByDesc('current')->take(10)
                    ->map(fn ($r) => ['label' => $label($r), 'value' => $r['current']]),
            ),
            // One small graph per item, for the biggest 12.
            [
                'type'  => 'trends',
                'title' => "{$title} per item, per month (top 12)",
                'money' => $money,
                'data'  => $top->take(12)->map(fn ($r) => [
                    'label'   => $label($r),
                    'current' => $r['current'],
                    'points'  => $points(collect([$r])),
                ])->all(),
            ],
        ];

        // Tile labels are looked up by name by the page headline (Stock.jsx): do not rename
        // 'Current stock (units)'.
        $tiles = [$this->tile('Current stock (units)', $rows->sum('current'))];

        if (! $isEnd) {
            $total = $rows->sum('total');
            array_push(
                $tiles,
                $this->tile("{$title}: total", $total, $money, $unpriced ? "{$unpriced} line(s) have no buying price and are not counted" : null),
                $this->tile('Average per month', round($total / count($months), 2), $money),
                $this->tile('Items with activity', $top->count()),
            );
        }

        return $this->result($columns, $rows, $sum) + ['tiles' => $tiles, 'charts' => $charts];
    }

    /** @return array{0: array<int, array<string, float>>, 1: int}  [values, lines without a price] */
    private function monthValues(array $f, string $metric): array
    {
        if (in_array($metric, ['delivered', 'received', 'units_in', 'units_out'], true)) {
            [$in, $out] = $this->unitsInOut($f);

            $lines = match ($metric) {
                'delivered' => $out->where('type', StockMovement::TYPE_DELIVERY),
                'received'  => $in->where('type', StockMovement::TYPE_STOCK_IN),
                'units_in'  => $in,
                'units_out' => $out,
            };

            $lines    = $lines->map(fn ($l) => $l + ['value' => $l['qty']]);
            $unpriced = 0;
        } else {
            $lines = match ($metric) {
                'purchases' => $this->purchaseLines($f)->map(fn ($l) => [
                    'at' => $l['at'], 'variant_id' => $l['variant']?->id, 'value' => $l['amount'],
                ]),
                'losses' => $this->lossLines($f)->map(fn ($l) => [
                    'at' => $l['at'], 'variant_id' => $l['variant']?->id, 'value' => $l['amount'],
                ]),
                'sales' => $this->saleLines($f)->map(fn ($l) => [
                    'at' => $l['at'], 'variant_id' => $l['variant_id'], 'value' => $l['sales'],
                ]),
                'profit' => $this->saleLines($f)->map(fn ($l) => [
                    'at' => $l['at'], 'variant_id' => $l['variant_id'],
                    'value' => $l['cost'] === null ? null : $l['sales'] - $l['cost'],
                ]),
            };

            $unpriced = $lines->whereNull('value')->count();
        }

        $values = [];
        foreach ($lines as $l) {
            if (! $l['variant_id'] || $l['value'] === null) {
                continue;
            }

            $month = $l['at']->format('Y-m');
            $values[$l['variant_id']][$month] = ($values[$l['variant_id']][$month] ?? 0) + $l['value'];
        }

        return [$values, $unpriced];
    }

    /** Stock at the end of each month = today's stock minus everything that moved after it. */
    private function monthEndStock(Collection $variants, array $months): array
    {
        $values = [];

        foreach (array_keys($months) as $key) {
            $end   = CarbonImmutable::parse("{$key}-01")->endOfMonth();
            $after = StockMovement::query()
                ->toBase()
                ->where('created_at', '>', $end)
                ->groupBy('item_variant_id')
                ->selectRaw('item_variant_id, SUM(quantity) as net')
                ->pluck('net', 'item_variant_id');

            foreach ($variants as $v) {
                $values[$v->id][$key] = (int) $v->stock - (int) ($after[$v->id] ?? 0);
            }
        }

        return $values;
    }
}