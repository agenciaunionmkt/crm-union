-- ============================================================
-- Segurança do Storage (buckets anexos e attachments)
-- - Visitante não lista mais os arquivos (as URLs públicas continuam abrindo)
-- - Admin/equipe: tudo. Cliente: só envia, vê e apaga nas pastas dele
--   (chat/<cliente_id>, solicitacoes/<cliente_id>, materiais/<cliente_id>)
-- - Limite de 50 MB por arquivo
-- Rode no Supabase: SQL Editor > New query > cole > Run
-- ============================================================

drop policy if exists "anexos_leitura_publica" on storage.objects;
drop policy if exists "anexos_insert_autenticado" on storage.objects;
drop policy if exists "anexos_update_autenticado" on storage.objects;
drop policy if exists "anexos_delete_autenticado" on storage.objects;
drop policy if exists "anexos_select" on storage.objects;
drop policy if exists "anexos_insert" on storage.objects;
drop policy if exists "anexos_update" on storage.objects;
drop policy if exists "anexos_delete" on storage.objects;

create policy "anexos_select" on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and (
    (select public.auth_user_role()) in ('admin', 'equipe')
    or ((storage.foldername(name))[1] in ('chat', 'solicitacoes', 'materiais')
        and (storage.foldername(name))[2] = (select public.auth_user_cliente_id())::text)
  ));

create policy "anexos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (
    (select public.auth_user_role()) in ('admin', 'equipe')
    or ((storage.foldername(name))[1] in ('chat', 'solicitacoes', 'materiais')
        and (storage.foldername(name))[2] = (select public.auth_user_cliente_id())::text)
  ));

create policy "anexos_update" on storage.objects for update to authenticated
  using (bucket_id = 'anexos' and (select public.auth_user_role()) in ('admin', 'equipe'))
  with check (bucket_id = 'anexos' and (select public.auth_user_role()) in ('admin', 'equipe'));

create policy "anexos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and (
    (select public.auth_user_role()) in ('admin', 'equipe')
    or ((storage.foldername(name))[1] in ('chat', 'solicitacoes', 'materiais')
        and (storage.foldername(name))[2] = (select public.auth_user_cliente_id())::text)
  ));

-- Bucket antigo: tira a listagem pública
drop policy if exists "attachments_bucket_read" on storage.objects;
drop policy if exists "attachments_select" on storage.objects;
create policy "attachments_select" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (select public.auth_user_role()) in ('admin', 'equipe'));

update storage.buckets set file_size_limit = 52428800 where id in ('anexos', 'attachments');
