-- Devolução da conferência visível na avaliação técnica (pedido do dono 07/12/2026).
-- Caso: Produto 6 do contrato 4500558371 — a conferência de gênero devolveu à avaliação técnica (04/12) e quem
-- avaliou abriu o produto sem ver o motivo, com o despacho de aprovação anterior ainda na tela.
--  1. entrega_conferencias.despacho_anterior: cópia do despacho da avaliação técnica que a devolução deixou sem
--     efeito (a próxima decisão grava por cima dos campos da entrega). Imutável como o resto do registro.
--  2. fn_conf_devolver guarda essa cópia.
--  3. fn_conf_devolucoes(entregas): o motivo e a cópia para quem vê o contrato (avaliação técnica, coordenação,
--     quem confere); nunca para o fornecedor do contrato — ele recebe o despacho de quem avalia.

alter table public.entrega_conferencias add column if not exists despacho_anterior jsonb;
comment on column public.entrega_conferencias.despacho_anterior is
  'Só na devolução: o despacho da avaliação técnica que a devolução deixou sem efeito (número, texto, data, quem, nota técnica).';

-- retrato do despacho atual da entrega (uso interno)
create or replace function public.fn_conf_despacho_json(e public.contratos_produtos_entregas)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when e.despachado_em is null and e.despacho_numero is null then null else jsonb_build_object(
    'numero', e.despacho_numero, 'texto', e.despacho_texto, 'data', e.despacho_data, 'tipo_decisao', e.tipo_decisao,
    'por', e.despachado_por, 'por_nome', (select u.nome_completo from usuarios u where u.id = e.despachado_por),
    'em', e.despachado_em, 'pct_entregue', e.pct_entregue, 'valor_entregue', e.valor_entregue,
    'nota_tecnica_nome', e.nota_tecnica_nome, 'nota_tecnica_url', e.nota_tecnica_url) end
$$;
revoke execute on function public.fn_conf_despacho_json(public.contratos_produtos_entregas) from public, anon, authenticated;

-- carga: devoluções já feitas cujo despacho ainda está na entrega (não foi substituído por decisão nova)
do $$
begin
  perform set_config('dima.conferencia', 'rpc', true);
  update public.entrega_conferencias c
     set despacho_anterior = public.fn_conf_despacho_json(e)
    from public.contratos_produtos_entregas e
   where e.id = c.entrega_id and c.decisao = 'devolvida' and c.despacho_anterior is null
     and e.despachado_em is not null and e.despachado_em <= c.conferido_em;
  perform set_config('dima.conferencia', '', true);
end $$;

-- a cópia do despacho também não se altera
create or replace function public.fn_trg_conferencia_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('dima.conferencia', true), '') = '' then
    raise exception 'CONFERENCIA_IMUTAVEL: o registro da conferência não se altera.';
  end if;
  if (new.entrega_id, new.parte, new.decisao, new.retroativa, new.conferido_por, new.conferido_em,
      new.sem_contribuicao, new.itens, new.marcador_genero, new.pessoas_mulheres, new.pessoas_homens,
      new.pessoas_outro, new.pessoas_nao_informado, new.justificativa, new.observacao, new.ia_sugestao, new.ia_uso,
      new.pessoas_branca, new.pessoas_preta, new.pessoas_parda, new.pessoas_amarela, new.pessoas_indigena, new.pessoas_raca_nao_informado,
      new.despacho_anterior)
     is distinct from
     (old.entrega_id, old.parte, old.decisao, old.retroativa, old.conferido_por, old.conferido_em,
      old.sem_contribuicao, old.itens, old.marcador_genero, old.pessoas_mulheres, old.pessoas_homens,
      old.pessoas_outro, old.pessoas_nao_informado, old.justificativa, old.observacao, old.ia_sugestao, old.ia_uso,
      old.pessoas_branca, old.pessoas_preta, old.pessoas_parda, old.pessoas_amarela, old.pessoas_indigena, old.pessoas_raca_nao_informado,
      old.despacho_anterior) then
    raise exception 'CONFERENCIA_IMUTAVEL: só a marcação de ativa/inativa muda.';
  end if;
  return new;
end $$;

create or replace function public.fn_conf_devolver(p_entrega uuid, p_parte text, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_bloq text; v_ct uuid; v_ativ uuid;
        v_ref text; v_nome text; r record;
begin
  if p_parte not in ('matriz','genero') then raise exception 'CONFERENCIA: parte inválida.'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega for update;
  if e.id is null or e.situacao <> 'em_conferencia' then
    raise exception 'CONFERENCIA_FORA: só entrega em conferência pode ser devolvida à avaliação técnica.';
  end if;
  v_bloq := fn_conf_bloqueio(p_entrega, p_parte, v_uid);
  if v_bloq is not null then raise exception 'CONFERENCIA_SEM_PERMISSAO: %', v_bloq using errcode = '42501'; end if;
  if length(btrim(coalesce(p_motivo, ''))) < 20 then
    raise exception 'CONFERENCIA_MOTIVO: explique o motivo da devolução (20 letras ou mais).';
  end if;
  v_nome := case p_parte when 'matriz' then 'Matriz' else 'gênero' end;
  perform set_config('dima.conferencia', 'rpc', true);
  update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Devolvida à avaliação técnica'
   where entrega_id = p_entrega and ativo;
  insert into entrega_conferencias (entrega_id, parte, decisao, conferido_por, ativo, inativada_em, motivo_inativa, justificativa,
                                    despacho_anterior)
  values (p_entrega, p_parte, 'devolvida', v_uid, false, now(), 'Devolução', btrim(p_motivo), fn_conf_despacho_json(e));
  perform fn_lic_fechar_tarefa(e.conf_tarefa_matriz, 'cancelada', v_uid, 'Devolvida à avaliação técnica (conferência de ' || v_nome || '): ' || btrim(p_motivo));
  perform fn_lic_fechar_tarefa(e.conf_tarefa_genero, 'cancelada', v_uid, 'Devolvida à avaliação técnica (conferência de ' || v_nome || '): ' || btrim(p_motivo));
  perform set_config('dima.conferencia', 'devolver', true);
  update contratos_produtos_entregas
     set situacao = 'em_analise', conf_tarefa_matriz = null, conf_tarefa_genero = null, conferencia_iniciada_em = null,
         atualizado_em = now()
   where id = p_entrega;
  perform set_config('dima.conferencia', '', true);

  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  select c.atividade_id, 'Produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ')'
    into v_ativ, v_ref from contratos c join contratos_produtos cp on cp.id = e.produto_id where c.id = v_ct;
  for r in
    select distinct x.uid from (
      select e.despachado_por as uid
      union all
      select ar.usuario_id from atividade_responsaveis ar
       where ar.atividade_id = v_ativ and ar.ativo and ar.papel in ('responsavel','substituto')) x
    join usuarios u on u.id = x.uid and u.ativo
    where x.uid is not null and x.uid <> v_uid
  loop
    insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
    values (r.uid, 'produto_para_avaliar', 'Conferência devolveu o produto à avaliação — ' || v_ref,
            'A conferência de ' || v_nome || ' devolveu ' || v_ref || ' à avaliação técnica. Abra o produto para ler o motivo inteiro '
            || 'e decidir: devolver ao fornecedor com esses pontos ou aprovar de novo. Motivo: ' || left(btrim(p_motivo), 300),
            false, 'produtos.html?entrega=' || p_entrega, 'contratos_produtos_entregas', p_entrega);
  end loop;
  return jsonb_build_object('entrega_id', p_entrega, 'situacao', 'em_analise');
end $$;

-- leitura das devoluções da conferência (motivo + despacho que ficou sem efeito)
create or replace function public.fn_conf_devolucoes(p_entregas uuid[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or p_entregas is null then return '[]'::jsonb; end if;
  if cardinality(p_entregas) > 100 then raise exception 'CONFERENCIA: entregas demais numa consulta.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', c.id, 'entrega_id', c.entrega_id, 'parte', c.parte, 'justificativa', c.justificativa,
             'conferido_em', c.conferido_em, 'conferido_por', u.nome_completo, 'despacho_anterior', c.despacho_anterior)
           order by c.conferido_em)
      from entrega_conferencias c
      join contratos_produtos_entregas e on e.id = c.entrega_id
      join contratos ct on ct.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
      left join usuarios u on u.id = c.conferido_por
     where c.entrega_id = any(p_entregas) and c.decisao = 'devolvida'
       and not fn_eh_fornecedor_do_contrato(ct.id)
       and (fn_conf_pode_ver(v_uid)
            or coalesce(fn_perfil_atual() = 'super_admin', false)
            or coalesce(tem_permissao('contratos'), false)
            or exists (select 1 from atividade_responsaveis ar
                        where ar.atividade_id = ct.atividade_id and ar.usuario_id = v_uid and ar.ativo))
  ), '[]'::jsonb);
end $$;
revoke execute on function public.fn_conf_devolucoes(uuid[]) from public, anon;
grant execute on function public.fn_conf_devolucoes(uuid[]) to authenticated;
revoke execute on function public.fn_conf_devolver(uuid, text, text) from public, anon;
grant execute on function public.fn_conf_devolver(uuid, text, text) to authenticated;
