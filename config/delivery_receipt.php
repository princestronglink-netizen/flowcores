<?php

// DR settings. The booklet is pre-printed (BIR), so ONLY the data is printed on it.
return [
    // Must equal the red number on the next blank form you will load.
    'series_start' => (int) env('DR_SERIES_START', 16228),
    'series_end'   => 0, // last number of your booklets (0 = no limit)

    // The form has 15 lines. 2 are kept for "NOTHING TO FOLLOW" and "PARTIAL DELIVERY".
    'max_lines' => 13,

    // All measurements are in millimetres, from the top-left corner of the form.
    // The defaults were estimated from the scan. Measure your paper and adjust.
    'layout' => [
        'paper_width'  => 215.9,
        'paper_height' => 173.6,

        // Moves EVERYTHING. Positive = right / down.
        'offset_x' => (float) env('DR_OFFSET_X', 1.0),
        'offset_y' => (float) env('DR_OFFSET_Y', 4.0), // was 0: moves the print down 3 mm

        'font_size' => 11, // points

        // x = where the text starts, y = the blank line it sits on.
        'client'  => ['x' => 34.0,  'y' => 42.0, 'width' => 119],
        'tin'     => ['x' => 15.5,  'y' => 48.4, 'width' => 137],
        'address' => ['x' => 23.0,  'y' => 54.9, 'width' => 130],
        'date'    => ['x' => 167.0, 'y' => 42.0, 'width' => 42],
        'terms'   => ['x' => 170.0, 'y' => 48.4, 'width' => 39],

        'table' => [
            'top'        => 64.2, // top edge of the first empty line
            'row_height' => 5.04, // height of one line
            'lines'      => 15,
            'qty'         => ['x' => 5.5,  'width' => 23.5],
            'unit'        => ['x' => 29.2, 'width' => 15.0],
            'description' => ['x' => 46.0, 'width' => 163.0],
        ],
    ],
];