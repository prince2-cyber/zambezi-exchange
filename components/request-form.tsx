'use client';

import { useActionState, useState } from 'react';
import { createRequestAction } from '@/lib/actions/requests';
import type { RequestState } from '@/lib/actions/requests';

const initialState: RequestState = {};

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

type Props = {
  dropId: string;
  priceUsd: number;
  commissionPct: number;
  seatsAvailable: number;
};

export function RequestForm({ dropId, priceUsd, commissionPct, seatsAvailable }: Props) {
  const [state, formAction, pending] = useActionState(createRequestAction, initialState);
  const [pax, setPax] = useState(1);

  const seats = Number.isInteger(pax) && pax > 0 ? pax : 0;
  const gross = priceUsd * seats;
  const commission = Math.round(gross * commissionPct) / 100;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="drop_id" value={dropId} />

      <div>
        <label className="label" htmlFor="guest_name">
          Guest name
        </label>
        <input
          id="guest_name"
          name="guest_name"
          required
          maxLength={120}
          className="input"
          placeholder="Name on the booking"
        />
      </div>

      <div>
        <label className="label" htmlFor="guest_contact">
          Guest contact
        </label>
        <input
          id="guest_contact"
          name="guest_contact"
          required
          minLength={3}
          maxLength={120}
          className="input"
          placeholder="Phone number or email"
        />
        <p className="mt-1 text-xs leading-relaxed text-navy-600">
          Shared with the supplier only, to run the activity.
        </p>
      </div>

      <div>
        <label className="label" htmlFor="pax">
          Seats
        </label>
        <input
          id="pax"
          name="pax"
          type="number"
          min={1}
          max={seatsAvailable}
          step={1}
          required
          defaultValue={1}
          onChange={(e) => setPax(Number(e.target.value))}
          className="input"
        />
        <p className="mt-1 text-xs text-navy-600">
          {seatsAvailable} seat{seatsAvailable === 1 ? '' : 's'} left on this drop.
        </p>
      </div>

      <div>
        <label className="label" htmlFor="note">
          Note for the supplier (optional)
        </label>
        <textarea
          id="note"
          name="note"
          rows={2}
          className="input"
          placeholder="Pickup hotel, dietary needs, arrival time"
        />
      </div>

      {gross > 0 ? (
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-silver-50 p-3 text-sm">
          <div>
            <dt className="text-xs text-navy-600">Guest total</dt>
            <dd className="font-medium text-navy-950">{money(gross)}</dd>
          </div>
          <div>
            <dt className="text-xs text-navy-600">Your commission</dt>
            <dd className="font-medium text-emerald-700">{money(commission)}</dd>
          </div>
          <div>
            <dt className="text-xs text-navy-600">Supplier keeps</dt>
            <dd className="font-medium text-navy-950">{money(gross - commission)}</dd>
          </div>
        </dl>
      ) : null}

      <p className="text-xs leading-relaxed text-navy-600">
        This sends a request. Seats are only taken when the supplier confirms, so ask early if the
        date matters.
      </p>

      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}
