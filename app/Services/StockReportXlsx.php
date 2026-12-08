<?php

namespace App\Services;

use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Chart\Chart;
use PhpOffice\PhpSpreadsheet\Chart\DataSeries;
use PhpOffice\PhpSpreadsheet\Chart\DataSeriesValues;
use PhpOffice\PhpSpreadsheet\Chart\Legend;
use PhpOffice\PhpSpreadsheet\Chart\PlotArea;
use PhpOffice\PhpSpreadsheet\Chart\Title;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Conditional;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Turns the array from StockReport::build() into a formatted Excel workbook:
 *
 *   Summary        key figures, stock breakdown by category, table of contents
 *   Charts         every graph as a real Excel chart + its data
 *   <Report>       the full table (all rows, totals, filters, frozen header)
 *   Stock on hand  breakdown of current stock per size (extra sheet)
 *   Stock flow     opening + in - out = closing per item (extra sheet)
 *
 * Needs: composer require phpoffice/phpspreadsheet
 */
class StockReportXlsx
{
    private const NAVY = '1F3A5F';
    private const BLUE = '2A78D6';
    private const ORANGE = 'EB6834';
    private const PALE = 'EAF1FB';
    private const LINE = 'D5DCE6';
    private const BAND = 'F5F8FC';
    private const WARN = 'B45309';
    private const MONEY = '"₱"#,##0.00;[Red]-"₱"#,##0.00';

    /**
     * @param array $meta   title, key, sub (period line), filters (text), by, at
     * @param array $report StockReport::build() result for the chosen report
     * @param array $extra  ['on_hand' => report, 'flow' => report] breakdown reports (optional)
     */
    public function build(array $meta, array $report, array $extra = []): Spreadsheet
    {
        $book = new Spreadsheet();
        $book->getProperties()->setCreator($meta['by'])->setTitle($meta['title']);

        $summary = $book->getActiveSheet()->setTitle('Summary');
        $charts  = $book->createSheet()->setTitle('Charts');
        $main    = $book->createSheet()->setTitle($this->sheetName($meta['title']));

        $onHand = $meta['key'] === 'on_hand' ? $report : ($extra['on_hand'] ?? null);
        $flow   = $meta['key'] === 'flow' ? $report : ($extra['flow'] ?? null);

        $onHandSheet = $meta['key'] === 'on_hand' ? $main : ($onHand ? $book->createSheet()->setTitle('Stock on hand') : null);
        $flowSheet   = $meta['key'] === 'flow' ? $main : ($flow ? $book->createSheet()->setTitle('Stock flow') : null);

        $summary->getTabColor()->setRGB(self::NAVY);
        $charts->getTabColor()->setRGB(self::ORANGE);
        $main->getTabColor()->setRGB(self::BLUE);

        // Main data sheet
        $this->dataSheet($main, $meta['title'], $meta['sub'], $meta['filters'], $report);

        // Breakdown sheets
        if ($onHandSheet && $onHandSheet !== $main) {
            $onHandSheet->getTabColor()->setRGB('2F9E6E');
            $this->dataSheet($onHandSheet, 'Stock on hand (breakdown)', 'As of ' . $meta['at'], $meta['filters'], $onHand);
        }
        if ($flowSheet && $flowSheet !== $main) {
            $flowSheet->getTabColor()->setRGB('7C5CC4');
            $this->dataSheet($flowSheet, 'Stock flow (breakdown)', $meta['sub'], $meta['filters'], $flow);
        }

        // Charts: this report's graphs first, then the breakdown graphs not already shown.
        $all = $report['charts'] ?? [];
        $seen = array_column($all, 'title');
        foreach ([$onHand, $flow] as $r) {
            foreach ($r['charts'] ?? [] as $c) {
                if (! in_array($c['title'], $seen, true)) {
                    $all[] = $c;
                    $seen[] = $c['title'];
                }
            }
        }
        $this->chartsSheet($charts, $meta, $all);

        $this->summarySheet($summary, $meta, $report, $onHand, [
            ['Summary', 'Key figures and stock breakdown by category'],
            ['Charts', 'All graphs, with the numbers behind them'],
            [$main->getTitle(), 'The full report: every row, with totals'],
            ...($onHandSheet && $onHandSheet !== $main ? [['Stock on hand', 'Current stock of every size, with status']] : []),
            ...($flowSheet && $flowSheet !== $main ? [['Stock flow', 'Opening, in, out and closing per item']] : []),
        ]);

        $book->setActiveSheetIndex(0);

        return $book;
    }

    /* ------------------------------- Summary ------------------------------- */

    private function summarySheet(Worksheet $ws, array $meta, array $report, ?array $onHand, array $contents): void
    {
        $ws->setShowGridlines(false);
        foreach (range('A', 'H') as $c) {
            $ws->getColumnDimension($c)->setWidth(19);
        }

        $this->banner($ws, $meta['title'], $meta['sub'] . '   ·   Generated ' . $meta['at'] . ' by ' . $meta['by'], 8);
        $ws->mergeCells('A3:H3');
        $ws->setCellValue('A3', $meta['filters']);
        $ws->getStyle('A3')->getFont()->setItalic(true)->setSize(10)->getColor()->setRGB('64748B');

        // Tiles: report tiles + breakdown tiles (no duplicates by label).
        $tiles  = $report['tiles'] ?? [];
        $labels = array_column($tiles, 'label');

        if ($onHand) {
            $rows = collect($onHand['rows']);
            $extraTiles = [
                ['label' => 'Units in stock now', 'value' => $rows->sum('stock'), 'money' => false, 'note' => null],
                ['label' => 'Sizes in list', 'value' => $rows->count(), 'money' => false, 'note' => null],
                ['label' => 'Out of stock', 'value' => $rows->where('status', 'Out of stock')->count(), 'money' => false, 'note' => null],
                ['label' => 'Low stock', 'value' => $rows->where('status', 'Low stock')->count(), 'money' => false, 'note' => null],
            ];
            foreach ($extraTiles as $t) {
                if (! in_array($t['label'], $labels, true)) {
                    $tiles[] = $t;
                }
            }
        }

        $r = 5;
        $this->section($ws, $r, 'KEY FIGURES', 8);
        $r++;

        foreach ($tiles as $i => $t) {
            $row = $r + intdiv($i, 4) * 4;
            $c1  = 1 + ($i % 4) * 2;
            $a   = Coordinate::stringFromColumnIndex($c1);
            $b   = Coordinate::stringFromColumnIndex($c1 + 1);

            foreach ([0, 1, 2] as $k) {
                $ws->mergeCells("{$a}" . ($row + $k) . ":{$b}" . ($row + $k));
            }

            $ws->setCellValue("{$a}{$row}", strtoupper($t['label']));
            $ws->setCellValueExplicit("{$a}" . ($row + 1), (float) $t['value'], DataType::TYPE_NUMERIC);
            $ws->setCellValue("{$a}" . ($row + 2), $t['note'] ?? '');

            $box = "{$a}{$row}:{$b}" . ($row + 2);
            $ws->getStyle($box)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB(self::PALE);
            $ws->getStyle($box)->getBorders()->getOutline()->setBorderStyle(Border::BORDER_THIN)->getColor()->setRGB(self::LINE);
            $ws->getStyle($box)->getBorders()->getLeft()->setBorderStyle(Border::BORDER_THICK)->getColor()->setRGB(self::BLUE);
            $ws->getStyle($box)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT)->setVertical(Alignment::VERTICAL_CENTER)->setIndent(1);

            $ws->getStyle("{$a}{$row}")->getFont()->setSize(9)->setBold(true)->getColor()->setRGB('64748B');
            $v = $ws->getStyle("{$a}" . ($row + 1));
            $v->getFont()->setSize(20)->setBold(true)->getColor()->setRGB(self::NAVY);
            $v->getNumberFormat()->setFormatCode($t['money'] ? self::MONEY : '#,##0.##;[Red]-#,##0.##');
            $n = $ws->getStyle("{$a}" . ($row + 2));
            $n->getFont()->setSize(8)->setItalic(true)->getColor()->setRGB(self::WARN);
            $n->getAlignment()->setWrapText(true);

            $ws->getRowDimension($row + 1)->setRowHeight(32);
            $ws->getRowDimension($row + 2)->setRowHeight(24);
        }

        $r += max(1, (int) ceil(count($tiles) / 4)) * 4;

        // Breakdown by category
        if ($onHand && count($onHand['rows'])) {
            $this->section($ws, $r, 'STOCK BREAKDOWN BY CATEGORY (current stock)', 8);
            $r += 2;

            $hasValue = array_key_exists('stock_value', $onHand['rows'][0]);
            $groups = collect($onHand['rows'])->groupBy('category')->map(fn ($g, $cat) => [
                'category' => (string) $cat,
                'sizes'    => $g->count(),
                'units'    => $g->sum('stock'),
                'out'      => $g->where('status', 'Out of stock')->count(),
                'low'      => $g->where('status', 'Low stock')->count(),
                'ok'       => $g->where('status', 'In stock')->count(),
                'value'    => $hasValue ? round($g->sum('stock_value'), 2) : null,
            ])->sortByDesc('units')->values()->all();

            $cols = [
                ['key' => 'category', 'label' => 'Category', 'num' => false, 'money' => false],
                ['key' => 'sizes', 'label' => 'Sizes', 'num' => true, 'money' => false],
                ['key' => 'units', 'label' => 'Units in stock', 'num' => true, 'money' => false],
                ['key' => 'out', 'label' => 'Out of stock', 'num' => true, 'money' => false],
                ['key' => 'low', 'label' => 'Low stock', 'num' => true, 'money' => false],
                ['key' => 'ok', 'label' => 'In stock', 'num' => true, 'money' => false],
            ];
            $sum = ['sizes', 'units', 'out', 'low', 'ok'];
            if ($hasValue) {
                $cols[] = ['key' => 'value', 'label' => 'Stock value', 'num' => true, 'money' => true];
                $sum[]  = 'value';
            }

            $totals = [];
            foreach ($sum as $k) {
                $totals[$k] = array_sum(array_column($groups, $k));
            }

            [, , $end] = $this->table($ws, $r, $cols, $groups, $totals, ['filter' => false, 'freeze' => false, 'widths' => false]);
            $r = $end + 2;
        }

        // Contents
        $this->section($ws, $r, 'WHAT IS IN THIS FILE', 8);
        $r++;
        foreach ($contents as [$sheet, $text]) {
            $ws->setCellValue("A{$r}", $sheet);
            $ws->getCell("A{$r}")->getHyperlink()->setUrl("sheet://'{$sheet}'!A1");
            $ws->getStyle("A{$r}")->getFont()->setBold(true)->setUnderline(true)->getColor()->setRGB(self::BLUE);
            $ws->mergeCells("B{$r}:H{$r}");
            $ws->setCellValue("B{$r}", $text);
            $ws->getStyle("B{$r}")->getFont()->getColor()->setRGB('475569');
            $r++;
        }

        $ws->getPageSetup()->setOrientation(PageSetup::ORIENTATION_LANDSCAPE)->setFitToWidth(1)->setFitToHeight(0);
        $ws->getSheetView()->setZoomScale(100);
    }

    /* ----------------------------- Data sheets ----------------------------- */

    private function dataSheet(Worksheet $ws, string $title, string $sub, string $filters, array $report): void
    {
        $cols = $report['columns'];
        $last = max(4, count($cols));

        $this->banner($ws, $title, $sub, $last);
        $ws->mergeCells('A3:' . Coordinate::stringFromColumnIndex($last) . '3');
        $ws->setCellValue('A3', $filters . '   ·   ' . count($report['rows']) . ' row(s)');
        $ws->getStyle('A3')->getFont()->setItalic(true)->setSize(10)->getColor()->setRGB('64748B');

        if (! count($report['rows'])) {
            $ws->setCellValue('A5', 'Nothing to report for this selection.');
            return;
        }

        $this->table($ws, 5, $cols, $report['rows'], $report['totals']);

        $ws->getPageSetup()->setOrientation(PageSetup::ORIENTATION_LANDSCAPE)->setPaperSize(PageSetup::PAPERSIZE_A4)
            ->setFitToWidth(1)->setFitToHeight(0);
        $ws->getPageSetup()->setRowsToRepeatAtTopByStartAndEnd(5, 5);
        $ws->getSheetView()->setZoomScale(100);
    }

    /**
     * Header, rows, banding, totals. Returns [header row, last data row, last row incl. totals].
     */
    private function table(Worksheet $ws, int $top, array $cols, array $rows, array $totals, array $opt = []): array
    {
        $opt += ['filter' => true, 'freeze' => true, 'widths' => true];
        $nCols = count($cols);
        $first = $top + 1;
        $last  = $top + count($rows);
        $lastL = Coordinate::stringFromColumnIndex($nCols);

        // Header
        foreach ($cols as $i => $c) {
            $ws->setCellValueExplicit(Coordinate::stringFromColumnIndex($i + 1) . $top, $c['label'], DataType::TYPE_STRING);
        }
        $head = $ws->getStyle("A{$top}:{$lastL}{$top}");
        $head->getFont()->setBold(true)->setSize(10)->getColor()->setRGB('FFFFFF');
        $head->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB(self::NAVY);
        $head->getAlignment()->setVertical(Alignment::VERTICAL_CENTER)->setWrapText(true);
        $ws->getRowDimension($top)->setRowHeight(30);

        // Which numeric columns hold decimals?
        $decimal = [];
        foreach ($cols as $c) {
            if (! $c['num']) {
                continue;
            }
            $vals = array_merge(array_column($rows, $c['key']), isset($totals[$c['key']]) ? [$totals[$c['key']]] : []);
            $decimal[$c['key']] = (bool) array_filter($vals, fn ($v) => is_numeric($v) && floor((float) $v) != (float) $v);
        }

        // Body
        foreach ($rows as $n => $row) {
            $r = $first + $n;
            foreach ($cols as $i => $c) {
                $this->put($ws, $i + 1, $r, $row[$c['key']] ?? null);
            }
        }

        if ($last >= $first) {
            foreach ($cols as $i => $c) {
                $L = Coordinate::stringFromColumnIndex($i + 1);
                $range = "{$L}{$first}:{$L}{$last}";
                $style = $ws->getStyle($range);

                if ($c['num']) {
                    $style->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                    $style->getNumberFormat()->setFormatCode($c['money'] ? self::MONEY : ($decimal[$c['key']] ? '#,##0.00;[Red]-#,##0.00' : '#,##0;[Red]-#,##0'));
                    $ws->getStyle("{$L}{$top}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                }

                if ($c['key'] === 'status') {
                    $conds = [];
                    foreach (['Out of stock' => ['FDE2E1', 'B42318'], 'Low stock' => ['FEF0C7', '93370D'], 'In stock' => ['DCFAE6', '067647']] as $text => [$bg, $fg]) {
                        $cd = new Conditional();
                        $cd->setConditionType(Conditional::CONDITION_CELLIS)->setOperatorType(Conditional::OPERATOR_EQUAL)->addCondition('"' . $text . '"');
                        $cd->getStyle()->getFont()->setBold(true)->getColor()->setRGB($fg);
                        $cd->getStyle()->getFill()->setFillType(Fill::FILL_SOLID)->getEndColor()->setRGB($bg);
                        $conds[] = $cd;
                    }
                    $ws->getStyle($range)->setConditionalStyles($conds);
                    $style->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                }
            }

            $body = "A{$first}:{$lastL}{$last}";
            $ws->getStyle($body)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN)->getColor()->setRGB(self::LINE);
            $ws->getStyle($body)->getAlignment()->setVertical(Alignment::VERTICAL_CENTER);

            // Zebra stripes (conditional, so it stays cheap on big sheets and survives sorting/filtering)
            $zebra = new Conditional();
            $zebra->setConditionType(Conditional::CONDITION_EXPRESSION)->addCondition('MOD(ROW(),2)=0');
            $zebra->getStyle()->getFill()->setFillType(Fill::FILL_SOLID)->getEndColor()->setRGB(self::BAND);
            $existing = $ws->getStyle($body)->getConditionalStyles();
            $ws->getStyle($body)->setConditionalStyles(array_merge($existing, [$zebra]));
        }

        $end = $last;

        // Totals
        if ($totals) {
            $end = $last + 1;
            foreach ($cols as $i => $c) {
                $L = Coordinate::stringFromColumnIndex($i + 1);
                if ($i === 0) {
                    $ws->setCellValue("{$L}{$end}", 'TOTAL');
                } elseif (array_key_exists($c['key'], $totals)) {
                    $ws->setCellValueExplicit("{$L}{$end}", (float) $totals[$c['key']], DataType::TYPE_NUMERIC);
                    $ws->getStyle("{$L}{$end}")->getNumberFormat()->setFormatCode(
                        $c['money'] ? self::MONEY : (($decimal[$c['key']] ?? false) ? '#,##0.00;[Red]-#,##0.00' : '#,##0;[Red]-#,##0')
                    );
                    $ws->getStyle("{$L}{$end}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                }
            }
            $t = $ws->getStyle("A{$end}:{$lastL}{$end}");
            $t->getFont()->setBold(true)->getColor()->setRGB(self::NAVY);
            $t->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB(self::PALE);
            $t->getBorders()->getTop()->setBorderStyle(Border::BORDER_MEDIUM)->getColor()->setRGB(self::BLUE);
            $ws->getRowDimension($end)->setRowHeight(22);
        }

        if ($opt['filter'] && $last >= $first) {
            $ws->setAutoFilter("A{$top}:{$lastL}{$last}");
        }
        if ($opt['freeze']) {
            $ws->freezePane('A' . $first);
        }
        if ($opt['widths']) {
            foreach ($cols as $i => $c) {
                $w = mb_strlen($c['label']) + 4;
                foreach (array_slice($rows, 0, 300) as $row) {
                    $v = $row[$c['key']] ?? '';
                    $len = is_numeric($v) ? strlen(number_format((float) $v, 2)) + ($c['money'] ? 2 : 0) : mb_strlen((string) $v);
                    $w = max($w, $len + 2);
                }
                $ws->getColumnDimensionByColumn($i + 1)->setWidth(max(10, min(42, $w)));
            }
        }

        return [$top, $last, $end];
    }

    /* ------------------------------- Charts ------------------------------- */

    private function chartsSheet(Worksheet $ws, array $meta, array $charts): void
    {
        $ws->setShowGridlines(false);
        $ws->getColumnDimension('A')->setWidth(36);
        foreach (['B', 'C', 'D'] as $c) {
            $ws->getColumnDimension($c)->setWidth(17);
        }
        $ws->getColumnDimension('E')->setWidth(3);

        $this->banner($ws, 'Charts · ' . $meta['title'], $meta['sub'], 14);

        $r = 4;
        $k = 0;

        foreach ($charts as $chart) {
            $k++;
            $this->section($ws, $r, strtoupper($chart['title']), 4);
            $head = $r + 1;

            if ($chart['type'] === 'trends') {
                // Small table instead of a chart: one row per item, one column per month.
                $months = $chart['data'] ? array_column($chart['data'][0]['points'], 'label') : [];
                $cols = [['key' => 'label', 'label' => 'Item', 'num' => false, 'money' => false],
                    ['key' => 'current', 'label' => 'Current stock', 'num' => true, 'money' => false]];
                foreach ($months as $i => $m) {
                    $cols[] = ['key' => "m{$i}", 'label' => $m, 'num' => true, 'money' => (bool) $chart['money']];
                }
                $rows = array_map(function ($d) {
                    $row = ['label' => $d['label'], 'current' => $d['current']];
                    foreach ($d['points'] as $i => $p) {
                        $row["m{$i}"] = $p['value'];
                    }
                    return $row;
                }, $chart['data']);

                if (! $rows) {
                    $ws->setCellValue("A{$head}", 'No data for this selection.');
                    $r += 3;
                    continue;
                }

                [, , $end] = $this->table($ws, $head, $cols, $rows, [], ['filter' => false, 'freeze' => false, 'widths' => false]);
                $r = $end + 3;
                continue;
            }

            $isBars = $chart['type'] === 'bars';
            $series = $isBars ? [['key' => 'value', 'label' => $chart['title']]] : $chart['series'];
            $data   = $chart['data'];
            $money  = (bool) ($chart['money'] ?? false);

            $has = false;
            foreach ($data as $d) {
                foreach ($series as $s) {
                    $has = $has || (float) ($d[$s['key']] ?? 0) != 0;
                }
            }

            if (! $data || ! $has) {
                $ws->setCellValue("A{$head}", 'No data for this selection.');
                $ws->getStyle("A{$head}")->getFont()->setItalic(true)->getColor()->setRGB('64748B');
                $r += 3;
                continue;
            }

            // Data block
            $ws->setCellValue("A{$head}", $isBars ? 'Label' : 'Period');
            foreach ($series as $j => $s) {
                $ws->setCellValueExplicit(Coordinate::stringFromColumnIndex($j + 2) . $head, $isBars ? 'Value' . ($chart['suffix'] ?? '' ? ' (' . $chart['suffix'] . ')' : '') : $s['label'], DataType::TYPE_STRING);
            }
            $hl = Coordinate::stringFromColumnIndex(count($series) + 1);
            $h = $ws->getStyle("A{$head}:{$hl}{$head}");
            $h->getFont()->setBold(true)->getColor()->setRGB('FFFFFF');
            $h->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB(self::NAVY);

            $d0 = $head + 1;
            foreach ($data as $n => $d) {
                $row = $d0 + $n;
                $this->put($ws, 1, $row, $d['label']);
                foreach ($series as $j => $s) {
                    $this->put($ws, $j + 2, $row, $d[$s['key']] ?? 0);
                }
            }
            $d1 = $d0 + count($data) - 1;

            $ws->getStyle("B{$d0}:{$hl}{$d1}")->getNumberFormat()->setFormatCode($money ? self::MONEY : '#,##0.##;[Red]-#,##0.##');
            $ws->getStyle("A{$d0}:{$hl}{$d1}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN)->getColor()->setRGB(self::LINE);

            // Native Excel chart
            $name  = "'" . $ws->getTitle() . "'";
            $n     = count($data);
            $cats  = new DataSeriesValues(DataSeriesValues::DATASERIES_TYPE_STRING, "{$name}!\$A\${$d0}:\$A\${$d1}", null, $n);
            $vals  = [];
            $names = [];
            foreach ($series as $j => $s) {
                $L = Coordinate::stringFromColumnIndex($j + 2);
                $names[] = new DataSeriesValues(DataSeriesValues::DATASERIES_TYPE_STRING, "{$name}!\${$L}\${$head}", null, 1);
                $v = new DataSeriesValues(DataSeriesValues::DATASERIES_TYPE_NUMBER, "{$name}!\${$L}\${$d0}:\${$L}\${$d1}", $money ? '#,##0' : '#,##0', $n);
                $v->setFillColor($j === 0 ? self::BLUE : self::ORANGE);
                $vals[] = $v;
            }

            $ds = new DataSeries(
                DataSeries::TYPE_BARCHART,
                DataSeries::GROUPING_CLUSTERED,
                range(0, count($series) - 1),
                $names,
                array_fill(0, count($series), $cats),
                $vals,
            );
            $ds->setPlotDirection($isBars ? DataSeries::DIRECTION_BAR : DataSeries::DIRECTION_COL);

            $xl = new Chart(
                'chart' . $k,
                new Title($chart['title']),
                count($series) > 1 ? new Legend(Legend::POSITION_BOTTOM, null, false) : null,
                new PlotArea(null, [$ds]),
                true,
            );

            $height = max(18, $n + 3);
            $xl->setTopLeftPosition('F' . $head);
            $xl->setBottomRightPosition('O' . ($head + 17));
            $ws->addChart($xl);

            $r = $head + max($n + 3, 20);
        }
    }

    /* ------------------------------- Helpers ------------------------------- */

    private function banner(Worksheet $ws, string $title, string $sub, int $lastCol): void
    {
        $L = Coordinate::stringFromColumnIndex($lastCol);

        $ws->mergeCells("A1:{$L}1");
        $ws->mergeCells("A2:{$L}2");
        $ws->setCellValue('A1', $title);
        $ws->setCellValue('A2', $sub);

        $ws->getStyle("A1:{$L}2")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB(self::NAVY);
        $ws->getStyle("A1:{$L}2")->getAlignment()->setVertical(Alignment::VERTICAL_CENTER)->setIndent(1);
        $ws->getStyle('A1')->getFont()->setSize(18)->setBold(true)->getColor()->setRGB('FFFFFF');
        $ws->getStyle('A2')->getFont()->setSize(10)->getColor()->setRGB('C7D7EE');
        $ws->getStyle("A2:{$L}2")->getBorders()->getBottom()->setBorderStyle(Border::BORDER_THICK)->getColor()->setRGB(self::ORANGE);
        $ws->getRowDimension(1)->setRowHeight(34);
        $ws->getRowDimension(2)->setRowHeight(20);
    }

    private function section(Worksheet $ws, int $row, string $text, int $lastCol): void
    {
        $L = Coordinate::stringFromColumnIndex($lastCol);
        $ws->setCellValue("A{$row}", $text);
        $ws->getStyle("A{$row}")->getFont()->setBold(true)->setSize(11)->getColor()->setRGB(self::NAVY);
        $ws->getStyle("A{$row}:{$L}{$row}")->getBorders()->getBottom()->setBorderStyle(Border::BORDER_MEDIUM)->getColor()->setRGB(self::BLUE);
        $ws->getRowDimension($row)->setRowHeight(22);
    }

    /** Numbers stay numbers; text is always written as text, so notes or names can never run as a formula. */
    private function put(Worksheet $ws, int $col, int $row, mixed $value): void
    {
        $addr = Coordinate::stringFromColumnIndex($col) . $row;

        if ($value === null || $value === '') {
            $ws->setCellValueExplicit($addr, '—', DataType::TYPE_STRING);
        } elseif (is_int($value) || is_float($value)) {
            $ws->setCellValueExplicit($addr, $value, DataType::TYPE_NUMERIC);
        } else {
            $ws->setCellValueExplicit($addr, (string) $value, DataType::TYPE_STRING);
        }
    }

    private function sheetName(string $title): string
    {
        return mb_substr(preg_replace('/[\\\\\/\?\*\[\]:]/', '', $title), 0, 31);
    }
}