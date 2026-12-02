import { Phone, Mail } from 'lucide-react';

// How many contact people show in a row before "+N more"
const VISIBLE_CONTACTS = 2;

/**
 * showAll: list every contact (used on phone cards, where there is room). Otherwise the list is cut at
 * VISIBLE_CONTACTS with a "+N more" line (used in the table).
 * Phone numbers and emails are real tel:/mailto: links, so they can be tapped on a phone.
 */
export default function ContactList({ contacts = [], showAll = false }) {
    if (contacts.length === 0) return <span className="text-slate-400">—</span>;

    const visible = showAll ? contacts : contacts.slice(0, VISIBLE_CONTACTS);
    const hidden  = contacts.length - visible.length;

    const link = 'inline-flex min-h-8 items-center gap-1 break-all hover:text-slate-900 hover:underline md:min-h-0';

    return (
        <ul className="space-y-1.5">
            {visible.map((c, i) => (
                <li key={c.id ?? i}>
                    <p className="font-medium text-slate-900">{c.contact_person}</p>
                    <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                        {c.contact_number && (
                            <a href={`tel:${String(c.contact_number).replace(/[^\d+]/g, '')}`} className={link}>
                                <Phone className="size-3 shrink-0" />{c.contact_number}
                            </a>
                        )}
                        {c.email && (
                            <a href={`mailto:${c.email}`} className={link}>
                                <Mail className="size-3 shrink-0" />{c.email}
                            </a>
                        )}
                    </div>
                </li>
            ))}
            {hidden > 0 && <li className="text-xs font-medium text-[#667292]">+{hidden} more</li>}
        </ul>
    );
}