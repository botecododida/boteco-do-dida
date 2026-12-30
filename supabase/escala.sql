-- Escala do Boteco do Dida: estrutura do banco no Supabase (projeto escala-boteco, São Paulo).
-- Já aplicada no projeto em 14/12/2026 (migração estrutura_escala). Guardada aqui como registro.
-- Para liberar uma conta (depois que ela for criada pelo app):
--   insert into public.acesso (uid) select id from auth.users where email = 'email@exemplo.com';

-- Um registro por linha (coleção / id / dados), como era no Firebase.
create table public.docs (
  col text not null check (col in ('people','entries','discounts','sends','confirms','config')),
  id text not null check (length(id) between 1 and 200 and position('/' in id) = 0),
  data jsonb not null default '{}'::jsonb,
  atualizado timestamptz not null default now(),
  primary key (col, id)
);

-- Contas liberadas (preenchida à mão)
create table public.acesso (uid uuid primary key references auth.users(id) on delete cascade);

alter table public.docs enable row level security;
alter table public.acesso enable row level security;

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create function privado.pode() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (select 1 from public.acesso where uid = auth.uid())
$$;

create policy docs_ler on public.docs for select to authenticated using ((select privado.pode()));
create policy docs_criar on public.docs for insert to authenticated with check ((select privado.pode()));
create policy docs_mudar on public.docs for update to authenticated
  using ((select privado.pode())) with check ((select privado.pode()));
create policy docs_apagar on public.docs for delete to authenticated using ((select privado.pode()));

-- Aplica, em ordem e de uma vez, as alterações da fila de um celular.
-- set = cria ou junta campos; upd = junta campos se existir; del = apaga.
create function public.aplicar(p_ops jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare op jsonb; n integer := 0;
begin
  if not privado.pode() then raise exception 'sem_acesso' using errcode = '42501'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then
    raise exception 'lote_invalido' using errcode = '22023';
  end if;
  for op in select value from jsonb_array_elements(p_ops) loop
    if op->>'t' = 'del' then
      delete from public.docs where col = op->>'c' and id = op->>'id';
    elsif op->>'t' = 'upd' then
      update public.docs set data = data || coalesce(op->'d', '{}'::jsonb), atualizado = now()
        where col = op->>'c' and id = op->>'id';
    elsif op->>'t' = 'set' then
      insert into public.docs (col, id, data) values (op->>'c', op->>'id', coalesce(op->'d', '{}'::jsonb))
      on conflict (col, id) do update set data = public.docs.data || excluded.data, atualizado = now();
    else
      raise exception 'operacao_invalida' using errcode = '22023';
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.tem_acesso() returns boolean
language sql stable security invoker set search_path = '' as $$ select privado.pode() $$;

-- OK do funcionário, sem login: só para escala enviada de verdade (token em sends) e só o campo "at".
-- (O aviso do Supabase sobre esta função ser pública é esperado: é de propósito.)
create function public.confirmar_escala(p_token text, p_at text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_token !~ '^[0-9a-f]{32}$' or p_at is null or length(p_at) > 30 then return false; end if;
  if not exists (select 1 from public.docs where col = 'sends' and id = p_token) then return false; end if;
  insert into public.docs (col, id, data) values ('confirms', p_token, jsonb_build_object('at', p_at))
  on conflict (col, id) do nothing;
  return true;
end $$;

revoke all on public.docs, public.acesso from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
revoke execute on function privado.pode(), public.aplicar(jsonb), public.tem_acesso(),
  public.confirmar_escala(text, text) from public, anon, authenticated;
grant execute on function privado.pode(), public.aplicar(jsonb), public.tem_acesso() to authenticated;
grant execute on function public.confirmar_escala(text, text) to anon, authenticated;

alter publication supabase_realtime add table public.docs;

-- Backup diário (migração backup_diario, 30/12/2026): cópia de todos os docs às 3h de Brasília,
-- guardada 30 dias em privado.backups (a API não expõe o schema privado).
-- Ver:  select dia, feito, docs from privado.backups order by dia desc;
-- Fazer na hora:  select privado.fazer_backup();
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
         coalesce(jsonb_agg(jsonb_build_object('col', d.col, 'id', d.id, 'atualizado', d.atualizado, 'data', d.data) order by d.col, d.id), '[]'::jsonb)
  from public.docs d
  on conflict (dia) do update set feito = now(), docs = excluded.docs, dados = excluded.dados
  returning docs into n;
  delete from privado.backups where dia < (now() at time zone 'America/Sao_Paulo')::date - 30;
  return n;
end $$;
revoke all on function privado.fazer_backup() from public, anon, authenticated;
select cron.schedule('backup-diario', '0 6 * * *', 'select privado.fazer_backup()');
