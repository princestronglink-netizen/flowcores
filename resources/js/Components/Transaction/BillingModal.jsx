import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { useForm } from '@inertiajs/react';
import { ReceiptText, X } from 'lucide-react';
import { Banner, Field, currency, input, textareaCls } from '@/Components/ui/kit';

// Today in the user's own timezone, as YYYY-MM-DD.
const today = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// 16px text on phones stops iOS from zooming into the field when it is focused.
const mobileText = ' !text-base sm:!text-sm';

function BillingForm({ transaction, canViewAmounts, onClose }) {
    const isBilled = Boolean(transaction.billed_on);

    const form = useForm({
        billed_on: transaction.billed_on ?? today(),
        billing_reference: transaction.billing_reference ?? '',
        billing_note: transaction.billing_note ?? '',
    });
    const { data, setData, errors, processing } = form;

    const options = { preserveScroll: true, onSuccess: onClose };

    const submit = (e) => {
        e.preventDefault();
        form.put(route('transactions.billing.update', transaction.id), options);
    };

    const undo = () => {
        if (!window.confirm('Mark this transaction as NOT billed? The invoice number and note will be cleared.')) return;
        form.delete(route('transactions.billing.destroy', transaction.id), options);
    };

    return (
        <form onSubmit={submit} noValidate className="flex max-h-[92dvh] flex-col bg-[#fbfcfe] sm:max-h-[88vh]">
            <div className="flex items-start justify-between gap-3 border-b border-[#dbe4ef] bg-white px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
                <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eef3fa] text-[#1b4a7d] sm:size-11">
                        <ReceiptText className="size-5" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-base font-bold text-[#12306b] sm:text-lg">{isBilled ? 'Edit billing' : 'Mark as billed'}</h2>
                        <p className="truncate text-sm text-[#6b84a8]">
                            {transaction.name}
                            {transaction.client?.client_name && ` · ${transaction.client.client_name}`}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="-mr-1 shrink-0 rounded-lg p-2.5 text-[#6b84a8] transition hover:bg-[#eef3fa] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4a7d]/40"
                >
                    <X className="size-5" />
                </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
                {errors.billing && <Banner tone="error">{errors.billing}</Banner>}

                {canViewAmounts && (
                    <div className="flex items-baseline justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <span className="text-sm text-slate-500">Amount</span>
                        <span className="text-lg font-semibold tabular-nums text-slate-900 sm:text-xl">{currency(transaction.amount)}</span>
                    </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Billing date" required htmlFor="billed_on" error={errors.billed_on}>
                        <input
                            id="billed_on"
                            type="date"
                            max={today()}
                            value={data.billed_on}
                            onChange={(e) => setData('billed_on', e.target.value)}
                            className={input(errors.billed_on) + mobileText + ' min-h-11'}
                        />
                    </Field>
                    <Field label="Invoice no." required htmlFor="billing_reference" error={errors.billing_reference}>
                        <input
                            id="billing_reference"
                            type="text"
                            maxLength={100}
                            placeholder="e.g. SI-000123"
                            autoCapitalize="characters"
                            value={data.billing_reference}
                            onChange={(e) => setData('billing_reference', e.target.value)}
                            className={input(errors.billing_reference) + mobileText + ' min-h-11'}
                        />
                    </Field>
                </div>

                <Field label="Note" htmlFor="billing_note" error={errors.billing_note}>
                    <textarea
                        id="billing_note"
                        rows={3}
                        maxLength={1000}
                        placeholder="Optional"
                        value={data.billing_note}
                        onChange={(e) => setData('billing_note', e.target.value)}
                        className={textareaCls(errors.billing_note) + mobileText}
                    />
                </Field>

                {isBilled && transaction.biller && (
                    <p className="text-xs text-slate-500">Marked as billed by {transaction.biller.name}.</p>
                )}
            </div>

            {/* Footer: stacked, full-width buttons on phones (primary action on top) */}
            <div className="flex flex-col-reverse gap-2 border-t border-[#dbe4ef] bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="sm:order-1">
                    {isBilled && (
                        <Button type="button" variant="ghost" onClick={undo} disabled={processing} className="min-h-11 w-full sm:w-auto">
                            Mark as not billed
                        </Button>
                    )}
                </div>
                <div className="flex flex-col-reverse gap-2 sm:order-2 sm:flex-row">
                    <Button type="button" variant="outline" onClick={onClose} className="min-h-11 w-full sm:w-auto">Cancel</Button>
                    <Button type="submit" variant="brand" disabled={processing} className="min-h-11 w-full sm:w-auto">
                        {processing ? 'Saving…' : isBilled ? 'Save changes' : 'Mark as billed'}
                    </Button>
                </div>
            </div>
        </form>
    );
}

/** transaction = a won row of the transactions list, or null. */
export default function BillingModal({ transaction, canViewAmounts, onClose }) {
    return (
        <Modal show={Boolean(transaction)} onClose={onClose} maxWidth="lg">
            {transaction && (
                <BillingForm key={transaction.id} transaction={transaction} canViewAmounts={canViewAmounts} onClose={onClose} />
            )}
        </Modal>
    );
}