const STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  verified: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  suspended: 'bg-red-50 text-red-700 ring-red-200',
  open: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  closed: 'bg-silver-100 text-navy-700 ring-silver-300',
  expired: 'bg-silver-100 text-navy-600 ring-silver-300',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
  accepted: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  declined: 'bg-red-50 text-red-700 ring-red-200',
  withdrawn: 'bg-silver-100 text-navy-700 ring-silver-300',
};

export function StatusChip({ status }: { status: string }) {
  return (
    <span className={`chip ring-1 ${STYLES[status] ?? 'bg-silver-100 text-navy-700 ring-silver-300'}`}>
      {status}
    </span>
  );
}
