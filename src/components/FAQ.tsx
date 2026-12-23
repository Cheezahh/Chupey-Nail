import { faqs } from "@/data/faq";

export function FAQ() {
  return (
    <div className="divide-y divide-navy-800/10 rounded-3xl bg-white shadow-soft ring-1 ring-navy-800/8">
      {faqs.map((f, i) => (
        <details key={f.q} name="faq" open={i === 0} className="group">
          <summary className="flex w-full list-none items-center justify-between gap-4 px-5 py-5 text-left sm:px-6 [&::-webkit-details-marker]:hidden">
            <span className="font-display text-xl font-medium text-navy-800">{f.q}</span>
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-navy-800 transition-transform duration-300 group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="px-5 pb-6 text-base leading-relaxed text-navy-700 sm:px-6 sm:text-sm">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
