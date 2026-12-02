import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { useForm } from '@inertiajs/react';
import { Tags, X } from 'lucide-react';

// 16px text on phones stops iOS from zooming into a field when it is focused.
const fieldClass =
    'mt-1.5 block min-h-11 w-full rounded-md border border-[#bccad6] px-3 py-2 text-base focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:min-h-0 sm:text-sm';

export default function CategoryModal({ category, show, onClose }) {
    const isEditing = Boolean(category);
    const { data, setData, post, put, processing, errors, reset, clearErrors } = useForm({
        category_name: category?.category_name ?? '',
        description: category?.description ?? '',
    });

    const close = () => {
        reset();
        clearErrors();
        onClose();
    };

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: close };
        if (isEditing) put(route('categories.update', category.id), options);
        else post(route('categories.store'), options);
    };

    return (
        <Modal show={show} onClose={close} maxWidth="md">
            <form onSubmit={submit} noValidate className="flex max-h-[92dvh] flex-col bg-white sm:max-h-[88vh]">
                {/* Header */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#eef1f5] text-[#667292]">
                            <Tags className="size-5" />
                        </span>
                        <h2 className="truncate text-base font-semibold text-[#3a4157]">
                            {isEditing ? 'Edit category' : 'New category'}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={close}
                        aria-label="Close"
                        className="-mr-1 shrink-0 rounded-lg p-2.5 text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40"
                    >
                        <X className="size-5" />
                    </button>
                </div>

                {/* Body scrolls if the keyboard squeezes the screen */}
                <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
                    <div>
                        <label htmlFor="category_name" className="block text-sm font-medium text-[#3a4157]">
                            Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            id="category_name"
                            type="text"
                            placeholder="e.g. Paints"
                            autoFocus={!isEditing}
                            value={data.category_name}
                            onChange={(e) => setData('category_name', e.target.value)}
                            className={fieldClass}
                        />
                        {errors.category_name && <p role="alert" className="mt-1 text-xs text-red-600">{errors.category_name}</p>}
                    </div>
                    <div>
                        <label htmlFor="category_description" className="block text-sm font-medium text-[#3a4157]">Description</label>
                        <input
                            id="category_description"
                            type="text"
                            placeholder="Optional"
                            value={data.description}
                            onChange={(e) => setData('description', e.target.value)}
                            className={fieldClass}
                        />
                        {errors.description && <p role="alert" className="mt-1 text-xs text-red-600">{errors.description}</p>}
                    </div>
                </div>

                {/* Footer: stacked full-width buttons on phones, primary on top */}
                <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
                    <Button type="button" variant="outline" onClick={close} className="min-h-11 w-full sm:w-auto">Cancel</Button>
                    <Button type="submit" variant="brand" disabled={processing} className="min-h-11 w-full sm:w-auto">
                        {processing ? 'Saving…' : isEditing ? 'Save changes' : 'Create category'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}