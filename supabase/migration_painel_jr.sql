-- ============================================================
-- Avisa o painel do JR (painel.ojralmeida.com.br) a cada demanda nova.
-- O aviso leva só o id e a chave (PAINEL_JR_TOKEN); o painel confere a demanda na API /api/painel-jr.
-- Troque COLE_O_TOKEN_AQUI pela chave antes de rodar (não versionar a chave).
-- Rode no Supabase: SQL Editor > New query > cole > Run
-- ============================================================

create extension if not exists pg_net;

create or replace function public.avisar_painel_jr()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://painel.ojralmeida.com.br/api/union/demanda',
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer COLE_O_TOKEN_AQUI'
    )
  );
  return new;
end;
$$;

-- Função de gatilho: ninguém chama pela API
revoke execute on function public.avisar_painel_jr() from public, anon, authenticated;

drop trigger if exists demands_avisar_painel_jr on public.demands;
create trigger demands_avisar_painel_jr
  after insert on public.demands
  for each row execute function public.avisar_painel_jr();
