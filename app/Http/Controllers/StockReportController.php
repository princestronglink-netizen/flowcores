<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\ItemCategory;
use App\Models\StockMovement;
use App\Services\StockReport;
use App\Services\StockReportXlsx;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

/**
 * PERMISSIONS (StockReportPolicy):
 *   index         -> viewAny (report.view)
 *   export, print -> export  (report.export)
 * Buying prices and stock value are only included with amounts.view.
 */
class StockReportController extends Controller
{
    /** Rows shown on screen. Downloads and prints always contain everything. */
    private const PREVIEW_ROWS = 100;

    public function __construct(private StockReport $reports)
    {
    }

    public function index(Request $request)
    {
        Gate::authorize('viewAny', StockReport::class);

        $filters = $this->filters($request);
        $amounts = $request->user()->can('amounts.view');
        $report  = $this->reports->build($filters, $amounts);
        $count   = count($report['rows']);

        $report['rows'] = array_slice($report['rows'], 0, self::PREVIEW_ROWS);

        return Inertia::render('Report/Stock', [
            'report'     => $report + ['count' => $count],
            'filters'    => $filters,
            // Money reports are not even listed without amounts.view.
            'reports'    => $amounts
                ? StockReport::TYPES
                : array_diff_key(StockReport::TYPES, array_flip(StockReport::MONEY)),
            'types'      => StockMovement::TYPES,
            'metrics'    => $amounts
                ? StockReport::METRICS
                : array_diff_key(StockReport::METRICS, array_flip(StockReport::MONEY_METRICS)),
            'categories' => ItemCategory::orderBy('category_name')->get(['id', 'category_name']),
            // Hides the buttons; export() and print() check again on the server.
            'canExport'  => $request->user()->can('export', StockReport::class),
        ]);
    }

    /** Excel download (.xlsx): summary, charts, full table, stock on hand and stock flow breakdowns. */
    public function export(Request $request, StockReportXlsx $xlsx)
    {
        Gate::authorize('export', StockReport::class);

        $filters = $this->filters($request);
        $amounts = $request->user()->can('amounts.view');
        $report  = $this->reports->build($filters, $amounts);
        $title   = StockReport::TYPES[$filters['report']];
        $dated   = in_array($filters['report'], StockReport::DATED, true);

        $period = $dated ? "{$filters['from']}_to_{$filters['to']}" : now()->format('Y-m-d');

        // Breakdowns: current stock per size, and opening/in/out/closing per item.
        $extra = [];
        if ($filters['report'] !== 'on_hand') {
            $extra['on_hand'] = $this->reports->build([...$filters, 'report' => 'on_hand', 'status' => 'all'], $amounts);
        }
        if ($dated && $filters['report'] !== 'flow') {
            $extra['flow'] = $this->reports->build([...$filters, 'report' => 'flow', 'activity' => 'all'], $amounts);
        }

        $meta = [
            'title'   => $title,
            'key'     => $filters['report'],
            'sub'     => $dated ? "Period: {$filters['from']} to {$filters['to']}" : 'As of ' . now()->format('Y-m-d H:i'),
            'filters' => $this->describeFilters($filters),
            'by'      => $request->user()->name,
            'at'      => now()->format('Y-m-d H:i'),
        ];

        ActivityLog::record(
            'report.exported',
            "Downloaded the “{$title}” report",
            null,
            $filters,
        );

        return response()->streamDownload(function () use ($xlsx, $meta, $report, $extra) {
            $book   = $xlsx->build($meta, $report, $extra);
            $writer = new Xlsx($book);
            $writer->setIncludeCharts(true);
            $writer->save('php://output');
            $book->disconnectWorksheets();
        }, str($title)->slug() . "-{$period}.xlsx", [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    /** Printable page: use the browser's "Save as PDF". */
    public function print(Request $request)
    {
        Gate::authorize('export', StockReport::class);

        $filters = $this->filters($request);

        return Inertia::render('Report/Print', [
            'title'       => StockReport::TYPES[$filters['report']],
            'dated'       => in_array($filters['report'], StockReport::DATED, true),
            'filters'     => $filters,
            'report'      => $this->reports->build($filters, $request->user()->can('amounts.view')),
            'generatedAt' => now()->format('Y-m-d H:i'),
            'generatedBy' => $request->user()->name,
        ]);
    }

    /** One readable line of what was filtered, for the top of the workbook. */
    private function describeFilters(array $f): string
    {
        $parts = [];

        if ($f['category'] === 'none') {
            $parts[] = 'Category: Uncategorized';
        } elseif ($f['category'] !== '') {
            $parts[] = 'Category: ' . (ItemCategory::find($f['category'])?->category_name ?? $f['category']);
        }
        if ($f['search'] !== '') {
            $parts[] = "Search: “{$f['search']}”";
        }
        if ($f['report'] === 'on_hand' && $f['status'] !== 'all') {
            $parts[] = 'Status: ' . ($f['status'] === 'out' ? 'Out of stock' : 'Needs restocking');
        }
        if ($f['report'] === 'movements' && $f['type'] !== '') {
            $parts[] = 'Type: ' . (StockMovement::TYPES[$f['type']] ?? $f['type']);
        }

        return $parts ? 'Filters: ' . implode(' · ', $parts) : 'Filters: none (all items)';
    }

    /**
     * Clean the query string. Bad values fall back to defaults instead of failing,
     * because these are plain GET pages.
     */
    private function filters(Request $request): array
    {
        $pick = fn (string $key, array $allowed, string $default) =>
            in_array($value = $request->string($key)->toString(), $allowed, true) ? $value : $default;

        $date = function (string $key, CarbonImmutable $default) use ($request) {
            $value = $request->string($key)->toString();

            if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
                return $value;
            }

            return $default->format('Y-m-d');
        };

        $today = CarbonImmutable::today();
        $from  = $date('from', $today->subDays(29));
        $to    = $date('to', $today);

        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }

        // Keep graphs and queries sane: at most five years.
        $from = max($from, CarbonImmutable::parse($to)->subYears(5)->format('Y-m-d'));

        $category = $request->string('category')->toString();

        $allowed = array_keys(StockReport::TYPES);

        // PERMISSION: money reports need amounts.view; typing the URL falls back to the overview.
        if (! $request->user()->can('amounts.view')) {
            $allowed = array_values(array_diff($allowed, StockReport::MONEY));
        }

        $report  = $pick('report', $allowed, 'overview');
        $months  = (int) $pick('months', ['3', '6', '12', '24'], '6');
        $metrics = array_keys(StockReport::METRICS);

        if (! $request->user()->can('amounts.view')) {
            $metrics = array_values(array_diff($metrics, StockReport::MONEY_METRICS));
        }

        // The monthly report picks a number of months instead of two dates.
        if ($report === 'monthly') {
            $from = $today->startOfMonth()->subMonths($months - 1)->format('Y-m-d');
            $to   = $today->format('Y-m-d');
        }

        return [
            'report'   => $report,
            'months'   => (string) $months,
            'metric'   => $pick('metric', $metrics, 'delivered'),
            'group'    => $pick('group', ['size', 'item'], 'size'),
            'from'     => $from,
            'to'       => $to,
            'search'   => trim($request->string('search')->toString()),
            'category' => $category === 'none' || ctype_digit($category) ? $category : '',
            'status'   => $pick('status', ['all', 'restock', 'out'], 'all'),
            'type'     => $pick('type', array_keys(StockMovement::TYPES), ''),
            'activity' => $pick('activity', ['all', 'moved'], 'all'),
        ];
    }
}