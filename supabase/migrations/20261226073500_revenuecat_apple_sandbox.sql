-- Math Mews App Store app in RevenueCat project fbac6be5.
-- Production grants remain off until live billing is approved.
insert into public.revenuecat_apps (app_id, store, environments, active)
values ('appfac51ced58', 'APP_STORE', array['sandbox'], true)
on conflict (app_id) do nothing;
