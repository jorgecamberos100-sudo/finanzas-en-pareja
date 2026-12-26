-- 009 (26-dic-2026): recomendaciones de seguridad del revisor de Supabase.
-- 1) Las funciones SECURITY DEFINER no se pueden llamar sin iniciar sesión
--    (rol anon). La app solo las usa con sesión abierta.
-- 2) search_path fijo en las funciones que no lo tenían.
-- No cambia datos ni lo que puede hacer un usuario con sesión.

revoke execute on function public.create_household(text, text, integer) from anon, public;
revoke execute on function public.find_household_by_code(text) from anon, public;
revoke execute on function public.increment_ai_capture(uuid) from anon, public;
revoke execute on function public.is_admin(uuid) from anon, public;
revoke execute on function public.is_member(uuid) from anon, public;

grant execute on function public.create_household(text, text, integer) to authenticated;
grant execute on function public.find_household_by_code(text) to authenticated;
grant execute on function public.increment_ai_capture(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

alter function public.is_member(uuid) set search_path = public;
alter function public.is_admin(uuid) set search_path = public;
alter function public.ai_captures_limit(text) set search_path = public;
