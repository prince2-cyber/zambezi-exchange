'use client';

import { useActionState } from 'react';
import { createOrganisationAction } from '@/lib/actions/org';
import type { OrgSetupState } from '@/lib/actions/org';

const initialState: OrgSetupState = {};

export type OrgSetupDefaults = {
  orgName?: string;
  kind?: string;
  fullName?: string;
  phone?: string;
  city?: string;
};

export function OrgSetupForm({ defaults }: { defaults: OrgSetupDefaults }) {
  const [state, formAction, pending] = useActionState(createOrganisationAction, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <fieldset>
        <legend className="label">What does your business do?</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="cursor-pointer rounded-lg border border-silver-300 bg-white p-3 text-sm has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
            <input
              type="radio"
              name="kind"
              value="supplier"
              className="sr-only"
              defaultChecked={defaults.kind !== 'seller'}
            />
            <span className="block font-semibold text-navy-950">Supplier</span>
            <span className="mt-0.5 block text-xs text-navy-600">
              I have seats or trips to sell
            </span>
          </label>
          <label className="cursor-pointer rounded-lg border border-silver-300 bg-white p-3 text-sm has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
            <input
              type="radio"
              name="kind"
              value="seller"
              className="sr-only"
              defaultChecked={defaults.kind === 'seller'}
            />
            <span className="block font-semibold text-navy-950">Hotel / agent</span>
            <span className="mt-0.5 block text-xs text-navy-600">
              I book on behalf of guests
            </span>
          </label>
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="orgName">
          Business name
        </label>
        <input
          id="orgName"
          name="orgName"
          required
          minLength={2}
          autoFocus
          className="input"
          defaultValue={defaults.orgName ?? ''}
          placeholder="e.g. Riverside Lodge"
        />
      </div>

      <div>
        <label className="label" htmlFor="fullName">
          Your name
        </label>
        <input
          id="fullName"
          name="fullName"
          required
          minLength={2}
          className="input"
          defaultValue={defaults.fullName ?? ''}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="phone">
            Phone / WhatsApp
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            className="input"
            defaultValue={defaults.phone ?? ''}
            placeholder="+263 …"
          />
        </div>
        <div>
          <label className="label" htmlFor="city">
            Town
          </label>
          <input
            id="city"
            name="city"
            className="input"
            defaultValue={defaults.city ?? 'Victoria Falls'}
          />
        </div>
      </div>

      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Creating organisation…' : 'Create organisation'}
      </button>
    </form>
  );
}
