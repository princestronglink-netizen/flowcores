import { useEffect, useRef, useState } from 'react';
import { useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { Camera, FileCheck2, Upload, X } from 'lucide-react';

const MAX_BYTES = 10 * 1024 * 1024; // keep in sync with max:10240 on the server

/**
 * Upload (or replace) the signed copy of a DR that is already confirmed, or take a photo of it.
 * Stock was already deducted when the DR was confirmed. This only attaches the file.
 */
export default function UploadDrModal({ delivery, onClose }) {
    const fileRef = useRef(null);
    const cameraRef = useRef(null);
    const [notice, setNotice] = useState(null);
    const [preview, setPreview] = useState(null);
    const [hasCamera, setHasCamera] = useState(false);
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({ dr_file: null });

    const replacing = Boolean(delivery?.dr_file_url);

    // The camera button only makes sense on phones / tablets. On a desktop it would just open the file picker.
    useEffect(() => {
        setHasCamera(window.matchMedia?.('(pointer: coarse)').matches ?? false);
    }, []);

    const clearInputs = () => {
        if (fileRef.current) fileRef.current.value = '';
        if (cameraRef.current) cameraRef.current.value = '';
    };

    useEffect(() => {
        reset();
        clearErrors();
        setNotice(null);
        clearInputs();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [delivery?.id]);

    // Thumbnail for photos. Revoked when the file changes so memory is freed.
    useEffect(() => {
        if (data.dr_file && data.dr_file.type?.startsWith('image/')) {
            const url = URL.createObjectURL(data.dr_file);
            setPreview(url);
            return () => URL.revokeObjectURL(url);
        }
        setPreview(null);
    }, [data.dr_file]);

    const pick = (e) => {
        const f = e.target.files?.[0] ?? null;
        setNotice(null);

        // Only one source at a time: clear the other input.
        if (e.target === fileRef.current && cameraRef.current) cameraRef.current.value = '';
        if (e.target === cameraRef.current && fileRef.current) fileRef.current.value = '';

        if (f && f.size > MAX_BYTES) {
            clearInputs();
            setData('dr_file', null);
            setNotice('That file is larger than 10 MB. Choose a smaller PDF or image.');
            return;
        }

        setData('dr_file', f);
        clearErrors('dr_file');
    };

    const remove = () => {
        clearInputs();
        setData('dr_file', null);
        setNotice(null);
    };

    const close = () => {
        if (processing) return;
        reset();
        clearErrors();
        setNotice(null);
        clearInputs();
        onClose();
    };

    const submit = (e) => {
        e.preventDefault();
        if (!data.dr_file || processing) return;

        post(route('deliveries.upload-file', delivery.id), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                reset();
                clearInputs();
                onClose();
            },
        });
    };

    return (
        <Modal show={Boolean(delivery)} onClose={close} maxWidth="lg">
            {delivery && (
                <form onSubmit={submit} className="flex max-h-[92dvh] flex-col sm:max-h-[88vh]">
                    {/* Body: scrolls on its own so the buttons stay on screen */}
                    <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
                        <div className="flex items-start gap-3 sm:gap-4">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#eef1f5] text-[#667292]">
                                <FileCheck2 className="size-5" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-base font-semibold text-[#3a4157]">
                                    {replacing ? 'Replace' : 'Upload'} signed DR {delivery.dr_number}
                                </h2>
                                <p className="mt-1 text-sm text-[#667292]">
                                    This DR is already confirmed and its stock is deducted. Upload the DR signed by the customer
                                    {hasCamera ? ' or take a photo of it' : ''}.
                                </p>
                            </div>
                        </div>

                        <div className="mt-5">
                            <span className="block text-sm font-medium text-[#3a4157]">
                                Signed DR (PDF or image, max 10 MB) <span className="text-red-500">*</span>
                            </span>

                            {/* Hidden inputs, opened by the buttons below. */}
                            <input
                                ref={fileRef}
                                id="signed_dr"
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                                onChange={pick}
                                className="sr-only"
                                tabIndex={-1}
                            />
                            <input
                                ref={cameraRef}
                                id="signed_dr_camera"
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={pick}
                                className="sr-only"
                                tabIndex={-1}
                            />

                            {/* On phones: big side-by-side buttons (Take photo first, it's the common case there) */}
                            <div className="mt-2 grid gap-2 sm:flex sm:flex-wrap" style={{ gridTemplateColumns: hasCamera ? '1fr 1fr' : '1fr' }}>
                                {hasCamera && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => cameraRef.current?.click()}
                                        disabled={processing}
                                        className="min-h-12 justify-center gap-2 sm:order-2 sm:min-h-0"
                                    >
                                        <Camera className="h-4 w-4" /> Take photo
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => fileRef.current?.click()}
                                    disabled={processing}
                                    className="min-h-12 justify-center gap-2 sm:order-1 sm:min-h-0"
                                >
                                    <Upload className="h-4 w-4" /> Choose file
                                </Button>
                            </div>

                            {data.dr_file && (
                                <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#bccad6] bg-[#f8fafc] p-2">
                                    {preview ? (
                                        <img src={preview} alt="Signed DR preview" className="h-16 w-16 shrink-0 rounded-md object-cover" />
                                    ) : (
                                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-[#eef1f5] text-xs font-semibold text-[#667292]">
                                            PDF
                                        </span>
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-[#3a4157]">{data.dr_file.name}</p>
                                        <p className="text-xs text-slate-500">{(data.dr_file.size / 1024 / 1024).toFixed(2)} MB</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={remove}
                                        disabled={processing}
                                        aria-label="Remove file"
                                        className="shrink-0 rounded-md p-2.5 text-slate-500 hover:bg-slate-200"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            )}

                            {notice && <p className="mt-1 text-xs text-red-600">{notice}</p>}
                            {errors.dr_file && <p className="mt-1 text-xs text-red-600">{errors.dr_file}</p>}
                        </div>
                    </div>

                    {/* Footer: stacked, full-width buttons on phones (primary action on top) */}
                    <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:py-4">
                        <Button type="button" variant="outline" onClick={close} disabled={processing} className="min-h-11 w-full sm:w-auto">
                            Cancel
                        </Button>
                        <Button type="submit" variant="brand" disabled={processing || !data.dr_file} className="min-h-11 w-full sm:w-auto">
                            {processing ? 'Uploading…' : replacing ? 'Replace signed DR' : 'Upload signed DR'}
                        </Button>
                    </div>
                </form>
            )}
        </Modal>
    );
}