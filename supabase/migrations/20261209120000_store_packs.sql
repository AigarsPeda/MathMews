begin;
insert into wallet_private.store_catalog(kind,item_id,price) values
('pack','bathroom',680),
('pack','kitchen',760),
('pack','office',1240),
('pack','gameCorner',580),
('pack','japanese',510),
('pack','livingRoom',490),
('pack','bedroom',120),
('pack','plantsWindows',360),
('pack','catCorner',310),
('pack','seasonal',30)
on conflict(kind,item_id) do nothing;

create or replace function public.spend_game_coins(p_environment text,p_save_id uuid,p_kind text,p_item_id text,p_request_id uuid,p_expected_price integer)
returns public.coin_wallet_entries language plpgsql security definer set search_path = '' as $$
declare v_key text; v_payload jsonb; v_entry public.coin_wallet_entries; v_price integer;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_request_id is null then raise exception 'Request ID required'; end if;
 v_key:='spend:'||auth.uid()||':'||p_environment||':'||p_request_id;
 v_payload:=jsonb_build_object('save_id',p_save_id,'kind',p_kind,'item_id',p_item_id);
 perform pg_advisory_xact_lock(hashtextextended(v_key,0));
 select * into v_entry from public.coin_wallet_entries where request_key=v_key;
 if found then
  if v_entry.request_payload<>v_payload then raise exception 'Request ID already used'; end if;
  return v_entry;
 end if;
 if not exists(select 1 from public.game_saves where id=p_save_id and user_id=auth.uid() and environment=p_environment) then raise exception 'Save unavailable' using errcode='42501'; end if;
 select effective_price into v_price from wallet_private.current_store_catalog where kind=p_kind and item_id=p_item_id;
 if not found then raise exception 'Item unavailable'; end if;
 if p_expected_price is not null and p_expected_price<>v_price then raise exception 'Store price changed' using errcode='P0001'; end if;
 perform wallet_private.ensure_wallet(auth.uid(),p_environment);
 -- Unique unlocks cannot be charged again from an old cloud snapshot.
 if p_kind in ('room','bed','skin','pack') and exists(select 1 from public.coin_wallet_entries where user_id=auth.uid() and environment=p_environment
  and kind='store_spend' and request_payload @> v_payload) then raise exception 'Already owned' using errcode='23505'; end if;
 return wallet_private.append_entry(auth.uid(),p_environment,-v_price,'store_spend',v_key,v_payload,'Store purchase','game');
end; $$;

commit;
