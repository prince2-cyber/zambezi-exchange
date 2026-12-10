'use client';

import { useActionState, useState } from 'react';
import { createDropAction } from '@/lib/actions/drops';
import type { DropState } from '@/lib/actions/drops';

type Product = { id: string; name: string; default_capacity: number; default_commission_pct: number };

const initialState: DropState = {};

export function DropForm({ products }: { products: Product[] }) {
  const [state, formAction, pending] = useActionState(createDropAction, initialState);
  const [productId, setProductId] = useState('');
  const product = products.find((p) => p.id === productId);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="product_id">
          Product
        </label>
        <select
          id="product_id"
          name="product_id"
          required
          className="input"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
        >
          <option value="" disabled>
            Choose a product
          </option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="service_date">
            Service date
          </label>
          <input id="service_date" name="service_date" type="date" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="service_time">
            Service time
          </label>
          <input id="service_time" name="service_time" type="time" required className="input" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="seats_total">
            Seats released
          </label>
          <input
            key={`seats-${productId}`}
            id="seats_total"
            name="seats_total"
            type="number"
            min="1"
            defaultValue={product?.default_capacity ?? 1}
            required
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="commission_pct">
            Commission to seller (%)
          </label>
          <input
            key={`commission-${productId}`}
            id="commission_pct"
            name="commission_pct"
            type="number"
            step="0.01"
            min="0"
            max="100"
            defaultValue={product?.default_commission_pct ?? 10}
            required
            className="input"
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="net_price_usd">
          Net price to seller (USD, optional)
        </label>
        <input
          id="net_price_usd"
          name="net_price_usd"
          type="number"
          step="0.01"
          min="0.01"
          className="input"
          placeholder="Informational only — commission is calculated from the product price"
        />
      </div>

      <div>
        <label className="label" htmlFor="expires_at">
          Stop accepting requests at
        </label>
        <input id="expires_at" name="expires_at" type="datetime-local" required className="input" />
      </div>

      <div>
        <label className="label" htmlFor="note">
          Note (optional)
        </label>
        <textarea id="note" name="note" rows={2} className="input" placeholder="Pickup point, dress code, etc." />
      </div>

      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Publishing…' : 'Publish drop'}
      </button>
    </form>
  );
}
