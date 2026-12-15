-- The first product of the AI heroes is offered personally after the free review (founder decision 2026-12-15), not listed on
-- the Market. Cancels the two public listings made by 20261215130000 if they exist; personal offers are created by the app.
update public.marketplace_listings
set status = 'cancelled', updated_at = now()
where metadata ? 'hero_product'
  and not (metadata ? 'private_for')
  and status in ('draft', 'active', 'reserved');
