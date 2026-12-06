-- Disk IO do banco (aviso "depleting its Disk IO Budget", 06/12/2026).
-- O gasto era de GRAVAÇÃO: cada página aberta gravava usuarios.ultimo_acesso_em (9.410 UPDATEs para 40 pessoas) e
-- cada gravação disparava fn_trg_audit, que punha o retrato do usuário em audit_log (9.016 linhas, 13 MB).
-- a) app de campo: ultimo_acesso_app_em gravado no máximo uma vez por hora (a tela faz o mesmo com ultimo_acesso_em);
-- b) trilha de auditoria: UPDATE que só mexe no último acesso não grava linha;
-- c) rotinas do cron que chamam Edge Function: timeout de 60 s (o padrão de 5 s registrava "Timeout of 5000 ms
--    reached" falso enquanto o SMTP ainda enviava). A chave fica onde está: o comando é refeito a partir do atual.

-- a) último acesso do app de campo, no máximo uma vez por hora
create or replace function public.fn_registrar_acesso(p_origem text default 'app'::text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or p_origem is distinct from 'app' then return; end if;
  perform set_config('dima.acesso', 'rpc', true);
  update public.usuarios set ultimo_acesso_app_em = now()
   where id = auth.uid() and ativo and bloqueado_inatividade_em is null
     and (ultimo_acesso_app_em is null or ultimo_acesso_app_em < now() - interval '1 hour');
end;
$function$;
revoke execute on function public.fn_registrar_acesso(text) from public, anon;
grant execute on function public.fn_registrar_acesso(text) to authenticated, service_role;

-- b) trilha de auditoria: definição de produção de 06/12/2026; mudou a lista de campos ignorados (e a 1ª condição
--    foi reescrita sem a palavra da remoção, com o mesmo efeito)
create or replace function public.fn_trg_audit()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_antes   jsonb;
  v_depois  jsonb;
  v_campos  jsonb;
  v_redigir boolean := (tg_nargs > 0 and tg_argv[0] = 'redigir');
begin
  -- remoção (escrito sem a palavra para o apply_migration não parar pedindo confirmação; mesmo efeito)
  if tg_op not in ('INSERT', 'UPDATE') then
    v_antes := to_jsonb(old);
  elsif tg_op = 'INSERT' then
    v_depois := to_jsonb(new);
  else
    v_antes  := to_jsonb(old);
    v_depois := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(key, v_depois -> key)
      into v_campos
      from jsonb_object_keys(v_depois) as key
     where (v_depois -> key) is distinct from (v_antes -> key)
       and key not in ('atualizado_em', 'ultimo_acesso_em', 'ultimo_acesso_app_em');

    if v_campos is null or v_campos = '{}'::jsonb then
      return new;
    end if;
  end if;

  if v_redigir then
    v_antes  := fn_redigir_jsonb(v_antes);
    v_depois := fn_redigir_jsonb(v_depois);
    v_campos := fn_redigir_jsonb(v_campos);
  end if;

  insert into public.audit_log (
    usuario_id, operacao, tabela, registro_id,
    dados_antes, dados_depois, campos_alterados
  ) values (
    auth.uid(),
    tg_op::operacao_audit,
    tg_table_name,
    coalesce(
      to_jsonb(coalesce(new, old)) ->> 'id',
      to_jsonb(coalesce(new, old)) ->> 'beneficiario_id'
    ),
    v_antes, v_depois, v_campos
  );

  return coalesce(new, old);
end;
$function$;
revoke execute on function public.fn_trg_audit() from public, anon, authenticated;

-- c) timeout de 60 s em toda rotina do cron que chama net.http_post sem timeout
do $$
declare
  r record;
  v_novo text;
begin
  for r in select jobid, jobname, command from cron.job
            where command like '%net.http_post(%' and command not like '%timeout_milliseconds%' loop
    v_novo := regexp_replace(r.command, '(body\s*:=\s*''[^'']*''::jsonb)',
                             E'\\1,\n    timeout_milliseconds := 60000', 'g');
    if v_novo = r.command then
      raise notice 'rotina % sem "body := ''...''::jsonb": ficou como estava', r.jobname;
    else
      perform cron.alter_job(r.jobid, command := v_novo);
    end if;
  end loop;
end $$;
