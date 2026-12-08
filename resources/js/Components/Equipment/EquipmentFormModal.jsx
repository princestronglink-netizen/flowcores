import { useEffect } from 'react';
import { useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { Wrench } from 'lucide-react';
import { CONDITIONS, LOCATIONS } from './equipmentMeta';

const label = 'block text-sm font-medium text-[#3a4157]';
const input =
    'mt-1.5 block w-full rounded-md border border-[#bccad6] bg-white px-3 py-2.5 text-base text-[#3a4157] placeholder:text-[#8d9db6] focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:py-2 sm:text-sm';
const err = 'mt-1 text-xs text-red-600';

const blank = {
    property_tag: '',
    name: '',
    brand: '',
    model: '',
    serial_number: '',
    condition: 'new',
    location_type: 'warehouse',
    client_id: '',
    location_detail: '',
    remarks: '',
};

/**
 * Add a unit (equipment = null) or edit its details.
 * When editing, condition and location are hidden: they change through Issue / Move / Pull out,
 * so the history always records what happened.
 */
export default function EquipmentFormModal({ equipment, show, clients = [], onClose }) {
    const isEditing = Boolean(equipment);
    const { data, setData, post, put, processing, errors, reset, clearErrors, transform } = useForm(blank);

    useEffect(() => {
        if (!show) return;
        clearErrors();
        setData(
            equipment
                ? {
                      ...blank,
                      property_tag: equipment.property_tag ?? '',
                      name: equipment.name ?? '',
                      brand: equipment.brand ?? '',
                      model: equipment.model ?? '',
                      serial_number: equipment.serial_number ?? '',
                      remarks: equipment.remarks ?? '',
                  }
                : blank,
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, equipment?.id]);

    const close = () => {
        reset();
        clearErrors();
        onClose();
    };

    const submit = (e) => {
        e.preventDefault();

        if (isEditing) {
            transform((d) => ({
                property_tag: d.property_tag,
                name: d.name,
                brand: d.brand,
                model: d.model,
                serial_number: d.serial_number,
                remarks: d.remarks,
            }));
        } else {
            transform((d) => d);
        }

        const options = { preserveScroll: true, onSuccess: close };
        if (isEditing) put(route('equipment.update', equipment.id), options);
        else post(route('equipment.store'), options);
    };

    const field = (name, text, props = {}) => (
        <div>
            <label htmlFor={`eq_${name}`} className={label}>
                {text} {props.required && <span className="text-red-500">*</span>}
            </label>
            <input id={`eq_${name}`} value={data[name]} onChange={(e) => setData(name, e.target.value)} className={input} {...props} />
            {errors[name] && <p className={err}>{errors[name]}</p>}
        </div>
    );

    return (
        <Modal show={show} onClose={close} maxWidth="2xl">
            <form onSubmit={submit} noValidate className="flex max-h-[92dvh] flex-col">
                <div className="flex items-center gap-3 border-b border-[#bccad6]/60 px-4 py-4 sm:px-6">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#eef1f5]">
                        <Wrench className="size-5 text-[#667292]" />
                    </span>
                    <div>
                        <h2 className="text-base font-semibold text-[#3a4157]">{isEditing ? 'Edit details' : 'New equipment'}</h2>
                        <p className="text-sm text-[#667292]">
                            {isEditing ? 'To change where it is, use Issue, Move or Pull out.' : 'What it is, where it is, and its condition.'}
                        </p>
                    </div>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {field('name', 'Name', { required: true, placeholder: 'e.g. Water dispenser' })}
                        {field('property_tag', 'Property tag', { placeholder: 'e.g. PT-0001' })}
                        {field('brand', 'Brand')}
                        {field('model', 'Model')}
                        {field('serial_number', 'Serial number')}
                    </div>

                    {!isEditing && (
                        <>
                            <div>
                                <p className={label}>Condition</p>
                                <div className="mt-1.5 grid grid-cols-3 gap-2">
                                    {CONDITIONS.map((c) => (
                                        <button
                                            key={c.value}
                                            type="button"
                                            onClick={() => setData('condition', c.value)}
                                            aria-pressed={data.condition === c.value}
                                            className={`rounded-md border px-2 py-2.5 text-sm font-medium transition sm:py-2 ${
                                                data.condition === c.value
                                                    ? 'border-[#667292] bg-[#eef1f5] text-[#3a4157]'
                                                    : 'border-[#bccad6] text-[#667292] hover:bg-[#eef1f5]/60'
                                            }`}
                                        >
                                            {c.label}
                                        </button>
                                    ))}
                                </div>
                                {errors.condition && <p className={err}>{errors.condition}</p>}
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="eq_location_type" className={label}>Location</label>
                                    <select id="eq_location_type" value={data.location_type} onChange={(e) => setData('location_type', e.target.value)} className={input}>
                                        {LOCATIONS.map((l) => (
                                            <option key={l.value} value={l.value}>{l.label}</option>
                                        ))}
                                    </select>
                                    {errors.location_type && <p className={err}>{errors.location_type}</p>}
                                </div>

                                {data.location_type === 'client_site' && (
                                    <div>
                                        <label htmlFor="eq_client_id" className={label}>
                                            Client <span className="text-red-500">*</span>
                                        </label>
                                        <select id="eq_client_id" value={data.client_id} onChange={(e) => setData('client_id', e.target.value)} className={input}>
                                            <option value="">Select a client</option>
                                            {clients.map((c) => (
                                                <option key={c.id} value={c.id}>{c.client_name}</option>
                                            ))}
                                        </select>
                                        {errors.client_id && <p className={err}>{errors.client_id}</p>}
                                    </div>
                                )}
                            </div>

                            {field('location_detail', 'Exact spot', {
                                placeholder: data.location_type === 'client_site' ? 'e.g. 2nd floor pantry' : 'e.g. Shelf B3',
                            })}
                        </>
                    )}

                    <div>
                        <label htmlFor="eq_remarks" className={label}>Remarks</label>
                        <textarea
                            id="eq_remarks"
                            rows={2}
                            value={data.remarks}
                            onChange={(e) => setData('remarks', e.target.value)}
                            className={`${input} resize-none`}
                        />
                        {errors.remarks && <p className={err}>{errors.remarks}</p>}
                    </div>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-[#bccad6]/60 bg-[#eef1f5]/50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
                    <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={close}>Cancel</Button>
                    <Button type="submit" variant="brand" className="h-11 sm:h-auto" disabled={processing}>
                        {processing ? 'Saving…' : isEditing ? 'Save changes' : 'Add equipment'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}