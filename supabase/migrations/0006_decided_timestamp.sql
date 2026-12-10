-- Zambezi Exchange :: 0006 — withdraw sets decided_at, so the constraint must allow it.
-- Before this, `decided_has_timestamp` only allowed a decision time for
-- accepted/declined, and withdraw_booking_request() failed every time.
begin;

alter table public.booking_request
  drop constraint decided_has_timestamp;

alter table public.booking_request
  add constraint decided_has_timestamp
  check ((status = 'pending') = (decided_at is null));

commit;
