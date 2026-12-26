-- 008: una sola versión (26-dic-2026). Agrega el plan 'cortesia' y cierra
-- la activación manual de planes.
--
-- 1) Plan 'cortesia': el hogar del dueño y su pareja. Sin cobro ni pantalla
--    de pago; los mismos límites que Plus (300 capturas con IA al mes).
--    Mientras esta migración no se aplique, la app lo reconoce con la
--    variable VITE_CORTESIA de Vercel (huellas de los correos).
--
-- 2) Seguridad para vender: antes, `set_household_plan` la podía llamar
--    cualquier admin de un hogar, así que cualquiera se podía poner Plus o
--    Fundadores sin pagar llamando a la función desde fuera de la app.
--    Ahora solo la puede llamar service_role (el panel de Supabase o el
--    webhook de Stripe cuando se conecte). La app no la usa.
--
-- Cómo aplicarla: Supabase > SQL Editor > pegar todo y Run. Después, para
-- marcar tu hogar de cortesía (cambia el correo por el tuyo):
--
--   select public.set_household_plan(m.household_id, 'cortesia')
--     from public.household_members m
--     join public.users u on u.id = m.user_id
--    where u.email = 'TU_CORREO_AQUI'
--    limit 1;
--
-- No borra ni cambia datos de nadie.

alter table public.household_plan drop constraint if exists household_plan_plan_check;
alter table public.household_plan
  add constraint household_plan_plan_check check (plan in ('free', 'plus', 'fundadores', 'cortesia'));

create or replace function public.ai_captures_limit(p_plan text)
returns integer
language sql immutable as $$
  select case p_plan when 'plus' then 300 when 'fundadores' then 300 when 'cortesia' then 300 else 10 end;
$$;

create or replace function public.set_household_plan(p_household_id uuid, p_plan text)
returns table (plan text, founders_number integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_founders integer := null;
begin
  if p_plan not in ('free', 'plus', 'fundadores', 'cortesia') then
    raise exception 'Plan inválido';
  end if;
  select hp.founders_number into v_founders from public.household_plan hp
   where hp.household_id = p_household_id and hp.plan = 'fundadores';
  if p_plan = 'fundadores' and v_founders is null then
    select coalesce(max(hp.founders_number), 0) + 1 into v_founders from public.household_plan hp;
    if v_founders > 100 then
      raise exception 'Ya no quedan lugares de Fundadores (100)';
    end if;
  end if;
  insert into public.household_plan (household_id, plan, started_at, founders_number)
  values (p_household_id, p_plan, now(), v_founders)
  on conflict (household_id) do update
    set plan = excluded.plan,
        started_at = now(),
        founders_number = case when excluded.plan = 'fundadores' then v_founders else null end,
        updated_at = now();
  return query select p_plan, v_founders;
end;
$$;

revoke execute on function public.set_household_plan(uuid, text) from authenticated;
revoke execute on function public.set_household_plan(uuid, text) from anon;
revoke execute on function public.set_household_plan(uuid, text) from public;
grant execute on function public.set_household_plan(uuid, text) to service_role;

-- 3) Borrar mi cuenta (Ajustes). Borra la cuenta de quien la llama. Si era
--    la única persona del hogar, borra también el hogar y todo lo suyo. Si
--    queda su pareja, el hogar y los movimientos compartidos se quedan con
--    ella (los movimientos que pagó quien se va pasan a nombre de la pareja,
--    para que no se pierda la historia del hogar).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_hid uuid;
  v_otro uuid;
begin
  if v_uid is null then
    raise exception 'Necesitas iniciar sesión';
  end if;
  for v_hid in select household_id from public.household_members where user_id = v_uid loop
    select user_id into v_otro from public.household_members
     where household_id = v_hid and user_id <> v_uid limit 1;
    if v_otro is null then
      delete from public.households where id = v_hid;
    else
      update public.transactions set paid_by = v_otro where household_id = v_hid and paid_by = v_uid;
      update public.transactions set created_by = v_otro where household_id = v_hid and created_by = v_uid;
      update public.accounts set owner_id = v_otro where household_id = v_hid and owner_id = v_uid;
      update public.reminders set created_by = v_otro where household_id = v_hid and created_by = v_uid;
      update public.goal_contributions gc set user_id = v_otro
        from public.goals g where g.id = gc.goal_id and g.household_id = v_hid and gc.user_id = v_uid;
      update public.household_members set role = 'admin' where household_id = v_hid and user_id = v_otro;
    end if;
  end loop;
  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
