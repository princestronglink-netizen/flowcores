import { useEffect } from 'react';
import { useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { CalendarDays } from 'lucide-react';
import { locationText } from './equipmentMeta';

const label = 'block text-sm font-medium text-[#3a4157]';
const input =
    'mt-1.5 block w-full rounded-md border border-[#bccad6] bg-white px-3 py-2.5 text-base text-[#3a4157] placeholder:text-[#8d9db6] focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:py-2 sm:text-sm';
const err = 'mt-1 text-xs text-red-600';

/** Change the reason or the "pull out by" date of a unit that is waiting to be pulled out. */
export default function EditPullOutModal({ equipment, onClose }) {
    const { data, setData, put, processing, errors, clearErrors, reset } = useForm({
        pull_out_reason: '',
        pull_out_due_date: '',
    });

    useEffect(() => {
        if (!equipment) return;
        clearErrors();
        setData({
            pull_out_reason: equipment.pull_out_reason ?? '',
            pull_out_due_date: equipment.pull_out_due_date ?? '',
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [equipment?.id]);

    const close = () => {
        reset();
        clearErrors();
        onClose();
    };

    const submit = (e) => {
        e.preventDefault();
        put(route('equipment.pullout.update', equipment.id), { preserveScroll: true, onSuccess: close });
    };

    return (
        <Modal show={Boolean(equipment)} onClose={close} maxWidth="lg">
            {equipment && (
                <form onSubmit={submit} noValidate className="flex max-h-[92dvh] flex-col">
                    <div className="flex items-center gap-3 border-b border-[#bccad6]/60 px-4 py-4 sm:px-6">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
                            <CalendarDays className="size-5 text-amber-700" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-base font-semibold text-[#3a4157]">Edit pull-out</h2>
                            <p className="truncate text-sm text-[#667292]">
                                {equipment.name} · {locationText(equipment)}
                            </p>
                        </div>
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
                        {errors.pull_out && (
                            <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                                {errors.pull_out}
                            </p>
                        )}

                        <div>
                            <label htmlFor="epo_due" className={label}>Pull out by</label>
                            <input
                                id="epo_due"
                                type="date"
                                value={data.pull_out_due_date}
                                onChange={(e) => setData('pull_out_due_date', e.target.value)}
                                className={input}
                            />
                            <p className="mt-1 text-xs text-[#8d9db6]">It shows as overdue after this date. Leave empty for no due date.</p>
                            {errors.pull_out_due_date && <p className={err}>{errors.pull_out_due_date}</p>}
                        </div>

                        <div>
                            <label htmlFor="epo_reason" className={label}>
                                Reason <span className="text-red-500">*</span>
                            </label>
                            <input
                                id="epo_reason"
                                value={data.pull_out_reason}
                                onChange={(e) => setData('pull_out_reason', e.target.value)}
                                placeholder="e.g. Contract ended, needs repair"
                                className={input}
                            />
                            {errors.pull_out_reason && <p className={err}>{errors.pull_out_reason}</p>}
                        </div>
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-[#bccad6]/60 bg-[#eef1f5]/50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
                        <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={close}>Cancel</Button>
                        <Button type="submit" variant="brand" className="h-11 sm:h-auto" disabled={processing}>
                            {processing ? 'Saving…' : 'Save changes'}
                        </Button>
                    </div>
                </form>
            )}
        </Modal>
    );
}