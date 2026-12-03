-- Visão Geral › Minhas tarefas: "Avaliações pendentes", "Vencimentos próximos" e "Produtos devolvidos" vazios.
-- As três funções que alimentam os quadros davam erro em toda chamada (a tela trocava o erro por lista vazia):
--   • get_minhas_tarefas e get_minhas_entregas_devolvidas: atividades.codigo é varchar(20) e a função promete text
--     ("structure of query does not match function result type").
--   • get_produtos_vencendo (reescrita em 20261130_produto_conferencia): extract(day from date - date) — data menos
--     data já é inteiro, e extract não aceita inteiro. Usava ainda o campo antigo atividades.responsavel_id.
-- As três passam a ficar no repositório, com search_path fixo e sem EXECUTE para o anon. Mesmas colunas de retorno.

-- Entregas em avaliação técnica que a pessoa pode avaliar (regra única: fn_pode_avaliar_contrato —
-- super_admin, responsável ou substituto ativo da atividade; nunca o fornecedor do contrato).
create or replace function public.get_minhas_tarefas()
returns table(entrega_id uuid, produto_id uuid, produto_desc text, produto_num integer, contrato_id uuid,
              contrato_numero text, atividade_id uuid, atividade_cod text, atividade_nome text,
              fornecedor_nome text, dt_entrega date, arquivo_nome text, dias_aguardando integer)
language plpgsql stable security definer set search_path = public as $function$
begin
  if auth.uid() is null then return; end if;
  return query
  select e.id, cp.id, cp.descricao::text, cp.numero_produto, c.id, c.numero::text,
         a.id, a.codigo::text, a.nome_pt::text, f.nome::text,
         coalesce(e.dt_entrega, cp.dt_entrega),
         e.arquivo_nome::text,
         greatest(0, extract(day from now() - coalesce(e.criado_em, cp.atualizado_em))::integer)
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
    left join atividades a on a.id = c.atividade_id
    left join fornecedores f on f.id = c.fornecedor_id
   where e.situacao = 'em_analise'
     and fn_pode_avaliar_contrato(c.id)
   order by coalesce(e.criado_em, cp.atualizado_em) asc;
end $function$;

-- Produtos com prazo nos próximos N dias ou vencidos há até 90 dias, ainda sem entrega aceita.
-- Vê: super_admin e coordenação ativos, ou responsável/substituto ativo da atividade do contrato.
create or replace function public.get_produtos_vencendo(dias_limite integer default 30)
returns table(produto_id uuid, produto_desc text, produto_num integer, contrato_numero text, atividade_cod text,
              dt_vencimento date, dias_restantes integer, situacao text)
language plpgsql stable security definer set search_path = public as $function$
declare v_uid uuid := auth.uid(); v_perfil text;
begin
  if v_uid is null then return; end if;
  select u.perfil::text into v_perfil from usuarios u where u.id = v_uid and u.ativo;
  if v_perfil is null then return; end if;
  return query
  select cp.id, cp.descricao::text, cp.numero_produto, c.numero::text, a.codigo::text, cp.dt_vencimento,
         (cp.dt_vencimento - current_date)::integer, cp.situacao::text
    from contratos_produtos cp
    join contratos c on c.id = cp.contrato_id
    left join atividades a on a.id = c.atividade_id
   where cp.dt_vencimento is not null
     and cp.dt_vencimento <= current_date + greatest(coalesce(dias_limite, 30), 0)
     and cp.dt_vencimento >= current_date - 90
     and cp.situacao not in ('pago', 'cancelado', 'aprovado', 'em_conferencia')
     and c.status::text not in ('cancelado', 'rescindido', 'encerrado')
     and (v_perfil in ('super_admin', 'coordenacao')
          or exists (select 1 from atividade_responsaveis ar
                      where ar.atividade_id = c.atividade_id and ar.usuario_id = v_uid
                        and ar.ativo and ar.papel in ('responsavel', 'substituto')))
   order by cp.dt_vencimento asc, cp.numero_produto;
end $function$;

-- Entregas que a própria pessoa registrou e foram devolvidas para correção (só o código ganhou ::text).
create or replace function public.get_minhas_entregas_devolvidas()
returns table(produto_id uuid, produto_desc text, produto_num integer, contrato_id uuid, contrato_numero text,
              atividade_id uuid, atividade_cod text, atividade_nome text, dt_vencimento date,
              despacho_texto text, despachado_em timestamptz, entrega_id uuid)
language plpgsql stable security definer set search_path = public as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  return query
  select cp.id, cp.descricao::text, cp.numero_produto, c.id, c.numero::text, a.id, a.codigo::text, a.nome_pt::text,
         cp.dt_vencimento, cpe.despacho_texto::text, cpe.despachado_em, cpe.id
    from contratos_produtos cp
    join contratos c on c.id = cp.contrato_id
    left join atividades a on a.id = c.atividade_id
    join lateral (
      select x.id, x.despacho_texto, x.despachado_em
        from contratos_produtos_entregas x
       where x.produto_id = cp.id and x.situacao = 'devolvida' and x.criado_por = v_uid
       order by x.numero_entrega desc limit 1
    ) cpe on true
   where cp.situacao = 'devolvido'
   order by cpe.despachado_em desc nulls last;
end $function$;

revoke execute on function public.get_minhas_tarefas() from public, anon;
revoke execute on function public.get_produtos_vencendo(integer) from public, anon;
revoke execute on function public.get_minhas_entregas_devolvidas() from public, anon;
grant execute on function public.get_minhas_tarefas() to authenticated;
grant execute on function public.get_produtos_vencendo(integer) to authenticated;
grant execute on function public.get_minhas_entregas_devolvidas() to authenticated;
