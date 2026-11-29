-- Auditoria: achados que não voltaram se fecham sozinhos, e "ciente" em lote para o histórico (29/11/2026)
--
-- B. Cada auditoria cria os achados de novo. Os das execuções anteriores ficavam abertos para sempre.
--    Agora, ao concluir uma execução, fn_auditoria_fechar_ausentes fecha os achados abertos das anteriores:
--      - não apareceu de novo (mesma chave)  ⇒ resolvido  "Não apareceu na auditoria de dd/mm/aaaa…"
--      - apareceu de novo                    ⇒ ignorado   "Repetido na auditoria de dd/mm/aaaa…" (a cópia nova segue aberta)
--    Salvaguardas: só fecha achado de agente que rodou sem erro nesta execução (auditoria_execucoes.agentes_falhos,
--    gravado pelo auditor-ia v30, que também tirou os limites das consultas); execução sem esse registro (anterior à v30)
--    não fecha nada; achado ligado a tarefa aberta ou a proposta pendente fica como está.
-- C. "Marcar como ciente" (super_admin/coordenação, motivo ≥ 10) para achados informativos do histórico: vira ignorado
--    com o motivo, e a mesma linha das próximas auditorias (mesmo título e mesmo registro) já nasce ciente. Se o título
--    muda (ex.: a contagem de um achado agregado), volta a aparecer.

alter table public.auditoria_execucoes add column if not exists agentes_falhos text[];
alter table public.auditoria_registros add column if not exists ciente boolean not null default false;

comment on column public.auditoria_execucoes.agentes_falhos is
  'Agentes do auditor-ia que falharam nesta execução (erro em consulta). NULL = execução anterior à v30: não fecha achados antigos.';
comment on column public.auditoria_registros.ciente is
  'Marcado como ciente (histórico informativo) por fn_auditoria_marcar_ciente; as próximas auditorias herdam (fn_auditoria_herda_ciente).';

-- Agente que produz o achado (mesmos nomes do auditor-ia). Prefixo do título primeiro, depois o domínio.
create or replace function public.fn_auditoria_agente(p_dominio text, p_titulo text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_titulo like 'Orçamento:%'        then 'orcamento'
    when p_titulo like 'Patrimônio:%'       then 'patrimonio'
    when p_titulo like 'Acessos:%'          then 'acessos'
    when p_titulo like 'TDR (documento):%'  then 'doc_tdr'
    when p_titulo like 'Conferência:%'      then 'conferencia'
    when p_titulo like 'Aderência:%'        then 'aderencia'
    else case p_dominio
      when 'tdr_contrato'    then 'tdr'
      when 'qualidade_dados' then 'qualidade'
      else p_dominio end
  end
$$;

-- Achado preso a tratamento em andamento (tarefa aberta ou proposta esperando o ok): não se mexe.
create or replace function public.fn_auditoria_em_tratamento(p_registro uuid, p_chave text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
      select 1 from public.auditoria_tarefa_vinculos v
        join public.tarefas t on t.id = v.tarefa_id and t.ativo
       where (v.registro_id = p_registro or v.chave = p_chave)
         and t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada'))
      or exists (
      select 1 from public.ia_propostas_tarefa p
       where p.status = 'pendente'
         and p.subtarefas @> jsonb_build_array(jsonb_build_object('registro_id', p_registro::text)))
$$;
revoke execute on function public.fn_auditoria_em_tratamento(uuid, text) from public, anon, authenticated;

create or replace function public.fn_auditoria_fechar_ausentes(p_execucao uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e        public.auditoria_execucoes%rowtype;
  v_data   text;
  v_res    int := 0;
  v_rep    int := 0;
begin
  select * into e from public.auditoria_execucoes where id = p_execucao;
  if not found or e.status <> 'concluido' or e.agentes_falhos is null then
    return jsonb_build_object('resolvidos', 0, 'repetidos', 0, 'motivo', 'execução sem o registro dos agentes');
  end if;
  v_data := to_char(e.iniciado_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY');

  with alvo as (
    select r.id,
           exists (select 1 from public.auditoria_registros n
                    where n.execucao_id = e.id and n.chave = r.chave) as repetido
      from public.auditoria_registros r
      join public.auditoria_execucoes x on x.id = r.execucao_id
     where x.id <> e.id
       and x.iniciado_em < e.iniciado_em
       and r.status in ('aberto', 'em_analise')
       and not (public.fn_auditoria_agente(r.dominio, r.titulo) = any (e.agentes_falhos))
       and not public.fn_auditoria_em_tratamento(r.id, r.chave)
  ), feito as (
    update public.auditoria_registros r
       set status = case when a.repetido then 'ignorado' else 'resolvido' end,
           resolvido_em = now(),
           resolvido_por = null,
           comentario_resolucao = case when a.repetido
             then 'Repetido na auditoria de ' || v_data || ': o mesmo achado segue aberto lá.'
             else 'Não apareceu na auditoria de ' || v_data || ': o problema não foi mais encontrado.' end
      from alvo a
     where r.id = a.id
    returning a.repetido
  )
  select count(*) filter (where not repetido), count(*) filter (where repetido) into v_res, v_rep from feito;

  return jsonb_build_object('resolvidos', v_res, 'repetidos', v_rep);
end $$;
revoke execute on function public.fn_auditoria_fechar_ausentes(uuid) from public, anon, authenticated;
grant execute on function public.fn_auditoria_fechar_ausentes(uuid) to service_role;

-- C. Ciente em lote (só informativos)
create or replace function public.fn_auditoria_marcar_ciente(p_registros uuid[], p_motivo text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_n      int;
begin
  if not coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false) then
    raise exception 'Só a coordenação ou o super_admin marcam achados como ciente.';
  end if;
  if length(v_motivo) < 10 then
    raise exception 'Escreva o motivo (pelo menos 10 caracteres).';
  end if;
  if coalesce(array_length(p_registros, 1), 0) = 0 then return 0; end if;

  update public.auditoria_registros r
     set status = 'ignorado', ciente = true,
         resolvido_por = auth.uid(), resolvido_em = now(),
         comentario_resolucao = 'Ciente (histórico): ' || v_motivo
   where r.id = any (p_registros)
     and r.status in ('aberto', 'em_analise')
     and r.severidade = 'info'
     and not public.fn_auditoria_em_tratamento(r.id, r.chave);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.fn_auditoria_marcar_ciente(uuid[], text) from public, anon;
grant execute on function public.fn_auditoria_marcar_ciente(uuid[], text) to authenticated;

-- A próxima auditoria repete a linha informativa: se é a mesma (título e registro), já nasce ciente.
create or replace function public.fn_auditoria_herda_ciente()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c public.auditoria_registros%rowtype;
begin
  if new.severidade <> 'info' or new.status <> 'aberto' then return new; end if;
  select * into c from public.auditoria_registros p
   where p.ciente and p.status = 'ignorado'
     and p.titulo = new.titulo
     and p.referencia_tabela is not distinct from new.referencia_tabela
     and p.referencia_id is not distinct from new.referencia_id
   order by p.resolvido_em desc nulls last limit 1;
  if found then
    new.status := 'ignorado';
    new.ciente := true;
    new.resolvido_por := c.resolvido_por;
    new.resolvido_em := now();
    new.comentario_resolucao := c.comentario_resolucao;
  end if;
  return new;
end $$;
revoke execute on function public.fn_auditoria_herda_ciente() from public, anon, authenticated;

create or replace trigger trg_auditoria_herda_ciente
  before insert on public.auditoria_registros
  for each row execute function public.fn_auditoria_herda_ciente();
