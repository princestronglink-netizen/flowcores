import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { Mail, Loader2 } from 'lucide-react';

export default function SendCredentialsModal({ open, onClose, onConfirm, loading, userName, userEmail }) {
    return (
        <Modal show={open} onClose={loading ? () => {} : onClose} maxWidth="md">
            <div className="max-h-[92dvh] overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center sm:p-6">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
                    <Mail className="h-5 w-5 text-blue-600" strokeWidth={1.75} />
                </div>
                <h2 className="text-base font-semibold text-slate-900">Send credentials</h2>
                <p className="mt-2 break-words text-sm text-slate-500">
                    A new password will be generated and sent to{' '}
                    <span className="font-medium text-slate-700">{userName}</span>
                    {userEmail && (
                        <> at <span className="break-all font-medium text-blue-600">{userEmail}</span></>
                    )}
                    . Any previous password will stop working.
                </p>

                {/* Phones: stacked full-width buttons, primary on top */}
                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
                    <Button type="button" variant="ghost" onClick={onClose} disabled={loading} className="min-h-11 w-full sm:w-auto">
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading}
                        className="min-h-11 w-full bg-blue-600 text-white hover:bg-blue-700 sm:w-auto"
                    >
                        {loading
                            ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                            : <Mail className="h-4 w-4" strokeWidth={1.75} />}
                        Send credentials
                    </Button>
                </div>
            </div>
        </Modal>
    );
}