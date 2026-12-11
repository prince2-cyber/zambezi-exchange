'use client';

import { useActionState } from 'react';
import { signUpAction } from '@/lib/actions/auth';
import type { AuthState } from '@/lib/actions/types';

const initialState: AuthState = {};

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signUpAction, initialState);

  if (state.message) {
    return (
      <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <p className="text-sm font-medium text-emerald-800">Account created</p>
        <p className="mt-1 text-sm text-emerald-700">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <fieldset>
        <legend className="label">What does your business do?</legend>
        <div className="grid grid-cols-2 gap-2">
          <label className="cursor-pointer rounded-lg border border-silver-300 bg-white p-3 text-sm has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
            <input type="radio" name="kind" value="supplier" className="sr-only" defaultChecked />
            <span className="block font-semibold text-navy-950">Supplier</span>
            <span className="mt-0.5 block text-xs text-navy-600">
              I have seats or trips to sell
            </span>
          </label>
          <label className="cursor-pointer rounded-lg border border-silver-300 bg-white p-3 text-sm has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
            <input type="radio" name="kind" value="seller" className="sr-only" />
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
          placeholder="e.g. Riverside Lodge"
        />
      </div>

      <div>
        <label className="label" htmlFor="fullName">
          Your name
        </label>
        <input id="fullName" name="fullName" required minLength={2} className="input" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="input"
          />
        </div>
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
            placeholder="+263 …"
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="city">
          Town
        </label>
        <input id="city" name="city" className="input" defaultValue="Victoria Falls" />
      </div>

      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="input"
          placeholder="At least 8 characters"
        />
        <p className="mt-1 text-xs text-navy-600">Use at least 8 characters.</p>
      </div>

      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Creating account…' : 'Create account'}
      </button>

      <p className="text-xs leading-relaxed text-navy-600">
        You can sign in straight away — no email confirmation link to wait for. New
        organisations are reviewed by an administrator before they can trade. We store your
        business details and the guest details of bookings you make — nothing else.{' '}
        <a href="/privacy" className="underline decoration-silver-400 underline-offset-2">
          Privacy notice
        </a>
      </p>
    </form>
  );
}
