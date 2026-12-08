import { useEffect } from 'react';
import { useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { ArrowRightLeft, Truck } from 'lucide-react';
import { AFTER_PULL_OUT_CONDITIONS, CONDITIONS, PULL_OUT_DESTINATIONS, locationText } from './equipmentMeta';

const label = 'block text-sm font-medium text-[#3a4157]';
const input =
    'mt-1.5 block w-full rounded-md border border-[#bccad6] bg-white px-3 py-2.5 text-base text-[#3a4157] placeholder:text-[#8d9db6] focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:py-2 sm:text-sm';
const err = 'mt-1 text-xs text-red-600';

/**
 * mode 'issue'    -> send the unit to a client site
 * mode 'transfer' -> move it between warehouse / service center / other (and change its condition if needed)
 * target = { equipment, mode, condition? } | null   (condition = preset used when a card is dropped on a board column)
 *
 * A unit that was just pulled out can only go to Service (service unit) or For disposal.
 */
export default function MoveModal({ target, clients = [], onClose }) {
    const equipment = target?.equipment ?? null;
    const isIssue = target?.mode === 'issue';
    const justPulled = equipment?.pull_out_status === 'pulled_out';
    const conditionOptions = justPulled ? AFTER_PULL_OUT_CONDITIONS : CONDITIONS;

    const { data, setData, post, processing, errors, clearErrors, reset } = useForm({
        client_id: '',
        location_type: 'warehouse',
        location_detail: '',
        condition: 'new',
        note: '',
    });

    useEffect(() => {
        if (!target) return;
        clearErrors();

        const wanted = target.condition ?? equipment.condition;
        const allowed = (justPulled ? AFTER_PULL_OUT_CONDITIONS : CONDITIONS).some((c) => c.value === wanted);

        setData({
            client_id: '',
            location_type: equipment.location_type === 'client_site' ? 'warehouse' : equipment.location_type,
            location_detail: '',
            // A pulled-out unit cannot go back to "New": start from Service unit and let the user pick.
            condition: allowed ? wanted : 'service_unit',
            note: '',
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target?.equipment?.id, target?.mode, target?.condition]);

    const close = () => {
        reset();
        clearErrors();
        onClose();
    };

    const submit = (e) => {
        e.preventDefault();
        post(route(isIssue ? 'equipment.issue' : 'equipment.transfer', equipment.id), {
            preserveScroll: true,
            onSuccess: close,
        });
    };

    const Icon = isIssue ? Truck : ArrowRightLeft;

    return (
        <Modal show={Boolean(target)} onClose={close} maxWidth="lg">
            {target && (
                <form onSubmit={submit} noValidate className="flex max-h-[92dvh] flex-col">
                    <div className="flex items-center gap-3 border-b border-[#bccad6]/60 px-4 py-4 sm:px-6">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#eef1f5]">
                            <Icon className="size-5 text-[#667292]" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-base font-semibold text-[#3a4157]">{isIssue ? 'Issue to site' : 'Move equipment'}</h2>
                            <p className="truncate text-sm text-[#667292]">
                                {equipment.name}
                                {equipment.property_tag && ` · ${equipment.property_tag}`}
                            </p>
                        </div>
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
                        {errors.move && (
                            <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                                {errors.move}
                            </p>
                        )}

                        <p className="text-sm text-[#667292]">
                            Now at <b className="text-[#3a4157]">{locationText(equipment)}</b>.
                        </p>

                        {isIssue ? (
                            <div>
                                <label htmlFor="mv_client" className={label}>
                                    Client <span className="text-red-500">*</span>
                                </label>
                                <select id="mv_client" value={data.client_id} onChange={(e) => setData('client_id', e.target.value)} className={input}>
                                    <option value="">Select a client</option>
                                    {clients.map((c) => (
                                        <option key={c.id} value={c.id}>{c.client_name}</option>
                                    ))}
                                </select>
                                {errors.client_id && <p className={err}>{errors.client_id}</p>}
                            </div>
                        ) : (
                            <div>
                                <label htmlFor="mv_loc" className={label}>Move to</label>
                                <select id="mv_loc" value={data.location_type} onChange={(e) => setData('location_type', e.target.value)} className={input}>
                                    {PULL_OUT_DESTINATIONS.map((l) => (
                                        <option key={l.value} value={l.value}>{l.label}</option>
                                    ))}
                                </select>
                                {errors.location_type && <p className={err}>{errors.location_type}</p>}
                            </div>
                        )}

                        <div>
                            <label htmlFor="mv_detail" className={label}>Exact spot</label>
                            <input
                                id="mv_detail"
                                value={data.location_detail}
                                onChange={(e) => setData('location_detail', e.target.value)}
                                placeholder={isIssue ? 'e.g. 2nd floor pantry' : 'e.g. Shelf B3'}
                                className={input}
                            />
                            {errors.location_detail && <p className={err}>{errors.location_detail}</p>}
                        </div>

                        {!isIssue && (
                            <div>
                                <label htmlFor="mv_cond" className={label}>Condition</label>
                                <select id="mv_cond" value={data.condition} onChange={(e) => setData('condition', e.target.value)} className={input}>
                                    {conditionOptions.map((c) => (
                                        <option key={c.value} value={c.value}>{c.label}</option>
                                    ))}
                                </select>
                                <p className="mt-1 text-xs text-[#8d9db6]">
                                    {justPulled
                                        ? 'Pulled-out units can only go to Service unit (repair or check) or For disposal (retire).'
                                        : 'Sending it for repair? Choose Service unit. Retiring it? Choose For disposal.'}
                                </p>
                                {errors.condition && <p className={err}>{errors.condition}</p>}
                            </div>
                        )}

                        <div>
                            <label htmlFor="mv_note" className={label}>Note</label>
                            <input
                                id="mv_note"
                                value={data.note}
                                onChange={(e) => setData('note', e.target.value)}
                                placeholder="Optional, e.g. delivered with DR 1234"
                                className={input}
                            />
                        </div>
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-[#bccad6]/60 bg-[#eef1f5]/50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
                        <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={close}>Cancel</Button>
                        <Button type="submit" variant="brand" className="h-11 sm:h-auto" disabled={processing}>
                            {processing ? 'Saving…' : isIssue ? 'Issue to site' : 'Move'}
                        </Button>
                    </div>
                </form>
            )}
        </Modal>
    );
}