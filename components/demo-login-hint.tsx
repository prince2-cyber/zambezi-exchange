// Demo helper only: these accounts exist in the FAKE seed data and are listed
// in README.md. Nothing here is a real partner.
const ACCOUNTS = [
  { role: 'Supplier', email: 'supplier.sunset@demo.example.invalid' },
  { role: 'Supplier', email: 'supplier.rafting@demo.example.invalid' },
  { role: 'Hotel / agent', email: 'seller.ilala@demo.example.invalid' },
  { role: 'Hotel / agent', email: 'seller.traveldesk@demo.example.invalid' },
  { role: 'Administrator', email: 'admin@demo.example.invalid' },
];

const PASSWORD = 'ZambeziDemo!2026r9';

export function DemoLoginHint() {
  return (
    <details className="mt-5 rounded-xl border border-silver-200 bg-silver-50 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium text-navy-800">Demo accounts</summary>
      <p className="mt-2 text-xs leading-relaxed text-navy-600">
        These accounts hold FAKE data. Use the same password for all of them.
      </p>
      <ul className="mt-2 divide-y divide-silver-200">
        {ACCOUNTS.map((account) => (
          <li key={account.email} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
            <span className="text-xs text-navy-600">{account.role}</span>
            <code className="text-xs break-all text-navy-900">{account.email}</code>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-navy-600">
        Password: <code className="font-semibold text-navy-900">{PASSWORD}</code>
      </p>
    </details>
  );
}
