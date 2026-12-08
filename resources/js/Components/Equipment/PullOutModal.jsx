import { useEffect } from 'react';
import { useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { PackageMinus, PackageCheck } from 'lucide-react';
import { PULL_OUT_DESTINATIONS, locationText } from './equipmentMeta';

const label = 'block text-sm font-medium text-[#3a4157]';
const input =
    'mt-1.5 block w-full rounded-md border border-[#bccad6] bg-white px-3 py-2.5 text-base text-[#3a4157] placeholder:text-[#8d9db6] focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:py-2 sm:text-sm';
const err = 'mt-1 text-xs text-red-600';

/**
 * mode 'request'  -> mark a unit at a client as "needs pull-out" (reason + due date)
 * mode 'complete' -> the unit is out: say where it is now. Its condition is NOT changed here;
 *                      it waits in "Pulled out" and is moved to Stock / Service / For disposal afterwards.
 * target = { equipment, mode } | null
 */
export default function PullOutModal({ target, onClose }) {
    const equipment = target?.equipment ?? null;
    const isRequest = target?.mode === 'request';

    const { data, setData, post, processing, errors, clearErrors, reset } = useForm({
        pull_out_reason: '',
        pull_out_due_date: '',
        location_type: 'warehouse',
        location_detail: '',
        note: '',
    });

    useEffect(() => {
        if (!target) return;
        clearErrors();
        setData({
            pull_out_reason: equipment.pull_out_reason ?? '',
            pull_out_due_date: equipment.pull_out_due_date ?? '',
            location_type: 'warehouse',
            location_detail: '',
            note: '',
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target?.equipment?.id, target?.mode]);

    const close = () => {
        reset();
        clearErrors();
        onClose();
    };

    const submit = (e) => {
        e.preventDefault();
        const url = route(isRequest ? 'equipment.pullout.request' : 'equipment.pullout.complete', equipment.id);
        post(url, { preserveScroll: true, onSuccess: close });
    };

    const Icon = isRequest ? PackageMinus : PackageCheck;

    return (
        <Modal show={Boolean(target)} onClose={close} maxWidth="lg">
            {target && (
                <form onSubmit={submit} noValidate className="flex max-h-[92dvh] flex-col">
                    <div className="flex items-center gap-3 border-b border-[#bccad6]/60 px-4 py-4 sm:px-6">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
                            <Icon className="size-5 text-amber-700" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-base font-semibold text-[#3a4157]">
                                {isRequest ? 'Mark for pull-out' : 'Mark pulled out'}
                            </h2>
                            <p className="truncate text-sm text-[#667292]">
                                {equipment.name}
                                {equipment.property_tag && ` · ${equipment.property_tag}`}
                            </p>
                        </div>
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
                        {errors.pull_out && (
                            <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                                {errors.pull_out}
                            </p>
                        )}

                        {isRequest ? (
                            <>
                                <p className="text-sm text-[#667292]">
                                    Currently at <b className="text-[#3a4157]">{locationText(equipment)}</b>.
                                </p>
                                <div>
                                    <label htmlFor="po_reason" className={label}>Reason <span className="text-red-500">*</span></label>
                                    <input
                                        id="po_reason"
                                        value={data.pull_out_reason}
                                        onChange={(e) => setData('pull_out_reason', e.target.value)}
                                        placeholder="e.g. Contract ended, needs repair"
                                        className={input}
                                    />
                                    {errors.pull_out_reason && <p className={err}>{errors.pull_out_reason}</p>}
                                </div>
                                <div>
                                    <label htmlFor="po_due" className={label}>Pull out by</label>
                                    <input
                                        id="po_due"
                                        type="date"
                                        value={data.pull_out_due_date}
                                        onChange={(e) => setData('pull_out_due_date', e.target.value)}
                                        className={input}
                                    />
                                    <p className="mt-1 text-xs text-[#8d9db6]">It shows as overdue after this date.</p>
                                    {errors.pull_out_due_date && <p className={err}>{errors.pull_out_due_date}</p>}
                                </div>
                            </>
                        ) : (
                            <>
                                <p className="text-sm text-[#667292]">
                                    Pulled out from <b className="text-[#3a4157]">{locationText(equipment)}</b>. Where is it now?
                                </p>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label htmlFor="po_loc" className={label}>Now at</label>
                                        <select
                                            id="po_loc"
                                            value={data.location_type}
                                            onChange={(e) => setData('location_type', e.target.value)}
                                            className={input}
                                        >
                                            {PULL_OUT_DESTINATIONS.map((l) => (
                                                <option key={l.value} value={l.value}>{l.label}</option>
                                            ))}
                                        </select>
                                        {errors.location_type && <p className={err}>{errors.location_type}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="po_detail" className={label}>Exact spot</label>
                                        <input
                                            id="po_detail"
                                            value={data.location_detail}
                                            onChange={(e) => setData('location_detail', e.target.value)}
                                            placeholder="e.g. Shelf B3"
                                            className={input}
                                        />
                                    </div>
                                </div>
                                <p className="text-xs text-[#8d9db6]">
                                    It will wait in "Pulled out". Then move it to In stock, Service or For disposal.
                                </p>
                                <div>
                                    <label htmlFor="po_note" className={label}>Note</label>
                                    <input
                                        id="po_note"
                                        value={data.note}
                                        onChange={(e) => setData('note', e.target.value)}
                                        placeholder="Optional, e.g. picked up by driver"
                                        className={input}
                                    />
                                </div>
                            </>
                        )}
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-[#bccad6]/60 bg-[#eef1f5]/50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
                        <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={close}>Cancel</Button>
                        <Button type="submit" variant="brand" className="h-11 sm:h-auto" disabled={processing}>
                            {processing ? 'Saving…' : isRequest ? 'Mark for pull-out' : 'Mark pulled out'}
                        </Button>
                    </div>
                </form>
            )}
        </Modal>
    );
}