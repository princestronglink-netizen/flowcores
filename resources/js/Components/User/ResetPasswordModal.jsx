import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { KeyRound, Loader2 } from 'lucide-react';

export default function ResetPasswordModal({ open, onClose, onConfirm, loading, userName, userEmail }) {
    return (
        <Modal show={open} onClose={loading ? () => {} : onClose} maxWidth="md">
            <div className="max-h-[92dvh] overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center sm:p-6">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
                    <KeyRound className="h-5 w-5 text-amber-600" strokeWidth={1.75} />
                </div>
                <h2 className="text-base font-semibold text-slate-900">Reset password</h2>
                <p className="mt-2 break-words text-sm text-slate-500">
                    A new password will be generated and emailed to{' '}
                    <span className="font-medium text-slate-700">{userName}</span>
                    {userEmail && (
                        <> at <span className="break-all font-medium text-blue-600">{userEmail}</span></>
                    )}
                    . Their old password will stop working.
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
                        className="min-h-11 w-full bg-amber-500 text-white hover:bg-amber-600 sm:w-auto"
                    >
                        {loading
                            ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                            : <KeyRound className="h-4 w-4" strokeWidth={1.75} />}
                        Reset &amp; send
                    </Button>
                </div>
            </div>
        </Modal>
    );
}