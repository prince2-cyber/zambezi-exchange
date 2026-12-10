'use client';

import { useActionState } from 'react';
import { createProductAction } from '@/lib/actions/products';
import type { ProductState } from '@/lib/actions/products';

const initialState: ProductState = {};

export function ProductForm() {
  const [state, formAction, pending] = useActionState(createProductAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">
          Product name
        </label>
        <input
          id="name"
          name="name"
          required
          minLength={2}
          className="input"
          placeholder="e.g. Sunset cruise, 2 hours"
        />
      </div>

      <div>
        <label className="label" htmlFor="description">
          Description (optional)
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          className="input"
          placeholder="What is included, pickup point, what to bring"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="price_usd">
            Price (USD)
          </label>
          <input
            id="price_usd"
            name="price_usd"
            type="number"
            step="0.01"
            min="0.01"
            required
            className="input"
            placeholder="45.00"
          />
        </div>
        <div>
          <label className="label" htmlFor="default_capacity">
            Default seats
          </label>
          <input
            id="default_capacity"
            name="default_capacity"
            type="number"
            min="1"
            defaultValue={1}
            required
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="default_commission_pct">
            Commission to seller (%)
          </label>
          <input
            id="default_commission_pct"
            name="default_commission_pct"
            type="number"
            step="0.01"
            min="0"
            max="100"
            defaultValue={0}
            required
            className="input"
          />
        </div>
      </div>

      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Saving…' : 'Save product'}
      </button>
    </form>
  );
}
