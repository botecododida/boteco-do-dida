-- Sistema Boteco do Dida: estrutura do banco no Supabase (projeto sistema-boteco, São Paulo).
-- Já aplicada no projeto em 14/12/2026 (migrações estrutura_inicial, fotos_leitura e funcoes_privadas).
-- Guardada aqui como registro. Para um projeto novo, rode este arquivo inteiro no SQL Editor.

-- Documentos do app (mesmo formato do banco anterior: coleção / id / dados)
create table public.docs (
  col text not null check (col ~ '^[a-z_]{1,40}$'),
  id text not null check (length(id) between 1 and 200 and position('/' in id) = 0),
  data jsonb not null default '{}'::jsonb,
  v bigint not null default 1,
  atualizado timestamptz not null default now(),
  primary key (col, id)
);

-- Quem é master (dono). Preenchido à mão: insert into public.donos (uid) values ('<id do usuário>');
create table public.donos (uid uuid primary key references auth.users(id) on delete cascade);

-- Regras por coleção. Níveis: 0 = conta criada sem acesso, 1 = equipe (garçom, cozinha e bar),
-- 2 = gerente, 3 = master. Coleção fora da lista: nível 2 para ler e escrever.
create table public.regras (col text primary key, ler smallint not null, escrever smallint not null);
insert into public.regras (col, ler, escrever) values
  ('menu',1,2), ('estoque',1,1), ('contagem',1,1), ('config',1,3), ('garcons',1,3),
  ('vendas',1,2), ('saldos',1,2), ('repasses',1,3), ('tx',3,3), ('ifood',3,3),
  ('comandas',1,1), ('itens',1,1), ('clientes',1,1), ('pedidos_acesso',2,2),
  ('cupons',2,2), ('baixas',2,2);

alter table public.docs enable row level security;
alter table public.donos enable row level security;
alter table public.regras enable row level security;

-- Funções de permissão ficam fora da API (esquema privado)
create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

-- Nível de quem está usando: master pela tabela donos; os demais pelo documento garcons/{id}
-- (papel 'gerente' = 2, outros = 1, ativo = false = 0). Sem documento = 0.
create function privado.nivel() returns smallint
language sql stable security definer set search_path = '' as $$
  select (case
    when auth.uid() is null then -1
    when exists (select 1 from public.donos where uid = auth.uid()) then 3
    else coalesce((
      select case
        when d.data->'ativo' = 'false'::jsonb then 0
        when d.data->>'papel' = 'gerente' then 2
        else 1 end
      from public.docs d where d.col = 'garcons' and d.id = auth.uid()::text), 0)
  end)::smallint
$$;

create function privado.regra(p_col text, p_escrever boolean) returns smallint
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when p_escrever then r.escrever else r.ler end
                   from public.regras r where r.col = p_col), 2)::smallint
$$;

-- Cada um lê o próprio pedido de acesso e o próprio cadastro, mesmo sem acesso liberado.
create policy docs_ler on public.docs for select to authenticated using (
  (select privado.nivel()) >= privado.regra(col, false)
  or (col in ('pedidos_acesso','garcons') and id = (select auth.uid())::text)
);
create policy docs_criar on public.docs for insert to authenticated with check (
  (select privado.nivel()) >= privado.regra(col, true)
  or (col = 'pedidos_acesso' and id = (select auth.uid())::text)
);
create policy docs_mudar on public.docs for update to authenticated
  using ((select privado.nivel()) >= privado.regra(col, true)
         or (col = 'pedidos_acesso' and id = (select auth.uid())::text))
  with check ((select privado.nivel()) >= privado.regra(col, true)
         or (col = 'pedidos_acesso' and id = (select auth.uid())::text));
create policy docs_apagar on public.docs for delete to authenticated using (
  (select privado.nivel()) >= privado.regra(col, true)
  or (col = 'pedidos_acesso' and id = (select auth.uid())::text)
);

-- Operações usadas pelo app (rodam com as permissões de quem chama)
create function public.doc_set(p_col text, p_id text, p_data jsonb) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare nv bigint;
begin
  insert into public.docs (col, id, data) values (p_col, p_id, coalesce(p_data, '{}'::jsonb))
  on conflict (col, id) do update set data = excluded.data, v = public.docs.v + 1, atualizado = now()
  returning v into nv;
  return nv;
end $$;

create function public.doc_merge(p_col text, p_id text, p_patch jsonb) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare nv bigint;
begin
  update public.docs set data = data || coalesce(p_patch, '{}'::jsonb), v = v + 1, atualizado = now()
  where col = p_col and id = p_id returning v into nv;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  return nv;
end $$;

create function public.doc_del(p_col text, p_id text) returns void
language sql security invoker set search_path = '' as $$
  delete from public.docs where col = p_col and id = p_id;
$$;

create function public.meu_nivel() returns smallint
language sql stable security invoker set search_path = '' as $$ select privado.nivel() $$;

revoke all on public.docs, public.donos, public.regras from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
revoke execute on function privado.nivel(), privado.regra(text, boolean), public.doc_set(text, text, jsonb),
  public.doc_merge(text, text, jsonb), public.doc_del(text, text), public.meu_nivel() from public, anon;
grant execute on function privado.nivel(), privado.regra(text, boolean), public.doc_set(text, text, jsonb),
  public.doc_merge(text, text, jsonb), public.doc_del(text, text), public.meu_nivel() to authenticated;

-- Tempo real
alter publication supabase_realtime add table public.docs;

-- Fotos do cardápio (leitura pública, envio só gerente ou master)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy fotos_ler on storage.objects for select to authenticated using (bucket_id = 'fotos');
create policy fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (select privado.nivel()) >= 2);
create policy fotos_mudar on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (select privado.nivel()) >= 2);
create policy fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (select privado.nivel()) >= 2);

-- Notas de entrada (migração notas_de_entrada, 25/12/2026): só o master lê e grava
insert into public.regras (col, ler, escrever) values ('notas', 3, 3)
on conflict (col) do update set ler = excluded.ler, escrever = excluded.escrever;

-- Fotos das notas: arquivo privado (sem link público), só o master
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notas', 'notas', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy notas_ler on storage.objects for select to authenticated
  using (bucket_id = 'notas' and (select privado.nivel()) >= 3);
create policy notas_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'notas' and (select privado.nivel()) >= 3);
create policy notas_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'notas' and (select privado.nivel()) >= 3);

-- Backup diário (migração backup_diario, 30/12/2026): cópia de todos os docs às 3h de Brasília,
-- guardada 30 dias em privado.backups (schema que a API não expõe).
create extension if not exists pg_cron;
create table if not exists privado.backups (
  dia date primary key,
  feito timestamptz not null default now(),
  docs int not null,
  dados jsonb not null
);
alter table privado.backups enable row level security;
revoke all on privado.backups from public, anon, authenticated;
create or replace function privado.fazer_backup() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into privado.backups (dia, docs, dados)
  select (now() at time zone 'America/Sao_Paulo')::date, count(*),
         coalesce(jsonb_agg(jsonb_build_object('col', d.col, 'id', d.id, 'v', d.v, 'data', d.data) order by d.col, d.id), '[]'::jsonb)
  from public.docs d
  on conflict (dia) do update set feito = now(), docs = excluded.docs, dados = excluded.dados
  returning docs into n;
  delete from privado.backups where dia < (now() at time zone 'America/Sao_Paulo')::date - 30;
  return n;
end $$;
revoke all on function privado.fazer_backup() from public, anon, authenticated;
select cron.schedule('backup-diario', '0 6 * * *', 'select privado.fazer_backup()');

-- Notas: aceita também o PDF da nota, até 10 MB (migração notas_aceita_pdf, 31/12/2026)
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'],
    file_size_limit = 10485760
where id = 'notas';
