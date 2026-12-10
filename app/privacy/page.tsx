import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy notice' };

export default function PrivacyPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-navy-950">Privacy notice</h1>
      <p className="text-sm leading-relaxed text-navy-600">
        This notice describes what this application collects. It is not legal advice, and a
        deployment of this application must be registered as a data controller under Zimbabwe&apos;s
        Cyber and Data Protection Act by the operator before it is used with real businesses.
      </p>

      <section className="card">
        <h2 className="text-sm font-semibold text-navy-950">What we collect</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-navy-700">
          <li>Account details: work email, password (stored hashed by the auth provider), full name.</li>
          <li>Business details: organisation name, type, town, contact name, email and phone.</li>
          <li>
            Booking details: the guest&apos;s name and one contact number or email, the number of
            seats, and the note the seller writes.
          </li>
          <li>
            Commercial records: price, commission rate, amounts owed and the status each partner
            records against them. These are financial records and are kept.
          </li>
          <li>Operational logs: who changed what and when.</li>
        </ul>
      </section>

      <section className="card">
        <h2 className="text-sm font-semibold text-navy-950">Who can see it</h2>
        <p className="mt-2 text-sm leading-relaxed text-navy-600">
          Guest details are visible only to the supplier and the seller on that booking, plus a
          platform administrator. Database access is isolated per organisation, so one partner
          cannot read another partner&apos;s bookings. We do not use guest data for marketing, sell
          it, or send messages to guests.
        </p>
      </section>

      <section className="card">
        <h2 className="text-sm font-semibold text-navy-950">What we do not do</h2>
        <p className="mt-2 text-sm leading-relaxed text-navy-600">
          We do not hold or move customer funds, take card payments, or store identity documents.
          Commission settlement happens between the two partners, outside this application.
        </p>
      </section>

      <section className="card">
        <h2 className="text-sm font-semibold text-navy-950">Retention and requests</h2>
        <p className="mt-2 text-sm leading-relaxed text-navy-600">
          Account and business details are kept while the organisation is active. Commission and
          audit records are retained because they are the evidence behind money that changed hands
          between partners. Ask your platform administrator to correct or remove your account
          details; booking history may be retained where it is a financial record.
        </p>
      </section>
    </div>
  );
}
