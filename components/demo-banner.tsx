// Shown whenever demo (is_seed_demo) records are in view. Seeded rows are fake:
// no real partner, price, commission rate or regulation is represented.
export function DemoBanner({ detail }: { detail?: string }) {
  return (
    <div
      role="status"
      className="bg-navy-950 px-4 py-2 text-center text-[11px] font-semibold tracking-[0.16em] text-emerald-400 uppercase"
    >
      Demo data
      <span className="mx-2 text-silver-400">·</span>
      <span className="font-medium normal-case tracking-normal text-silver-300">
        {detail ?? 'Names, prices and commissions are fake'}
      </span>
    </div>
  );
}
