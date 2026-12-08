const number = new Intl.NumberFormat('en-PH');
const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function formatCell(value, column) {
    if (value === null || value === undefined || value === '') return '—';
    if (column.money) return money.format(value);
    if (column.num) return number.format(value);
    return value;
}
