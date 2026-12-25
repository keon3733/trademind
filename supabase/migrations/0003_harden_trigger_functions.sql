-- Trigger functions must not be callable through the public API. (Triggers still run them.)
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.log_plan_change() from public, anon, authenticated;
