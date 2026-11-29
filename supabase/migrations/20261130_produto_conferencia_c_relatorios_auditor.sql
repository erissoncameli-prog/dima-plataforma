-- Conferência da coordenação: dados dos relatórios de gênero (G1–G3) e regras do Auditor.
-- Relatórios: fn_rel_conferencias(ini, fim) — uma linha por entrega em conferência ou aprovada, com a conferência
--   vigente de cada parte e os indicadores confirmados. Só números e nomes de quem conferiu; nenhuma pessoa alcançada é
--   identificada (só totais por sexo). Quem lê: conferentes, super_admin/coordenação ou quem tem relatorios_produtos /
--   relatorios_matriz.
-- Auditor: fn_auditoria_conferencia() (só service_role), agente 11 do auditor-ia, domínio produtos, título "Conferência: …".

create or replace function public.fn_rel_conferencias(p_ini date default null, p_fim date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if not (fn_conf_pode_ver(v_uid) or coalesce(tem_permissao('relatorios_produtos'), false)
          or coalesce(tem_permissao('relatorios_matriz'), false)) then
    raise exception 'CONFERENCIA_SEM_PERMISSAO: sem acesso aos relatórios da conferência.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x order by x->>'contrato_numero', (x->>'numero_produto')::int nulls last, (x->>'numero_entrega')::int)
      from (
        select jsonb_build_object(
          'entrega_id', e.id, 'produto_id', e.produto_id, 'numero_entrega', e.numero_entrega, 'situacao', e.situacao,
          'tipo_decisao', e.tipo_decisao, 'pct_entregue', e.pct_entregue, 'valor_entregue', e.valor_entregue,
          'despachado_em', e.despachado_em, 'iniciada_em', e.conferencia_iniciada_em,
          'numero_produto', cp.numero_produto, 'descricao', cp.descricao, 'situacao_produto', cp.situacao,
          'contrato_numero', c.numero, 'fornecedor', f.nome,
          'atividade_id', a.id, 'atividade_codigo', a.codigo, 'resultado', r.codigo,
          'matriz', (select jsonb_build_object('por', u.nome_completo, 'em', k.conferido_em, 'retroativa', k.retroativa,
                              'sem_contribuicao', k.sem_contribuicao, 'ia_uso', k.ia_uso, 'justificativa', k.justificativa)
                       from entrega_conferencias k join usuarios u on u.id = k.conferido_por
                      where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida'
                      order by k.conferido_em desc limit 1),
          'genero', (select jsonb_build_object('por', u.nome_completo, 'em', k.conferido_em, 'retroativa', k.retroativa,
                              'marcador', k.marcador_genero, 'justificativa', k.justificativa, 'ia_uso', k.ia_uso,
                              'mulheres', k.pessoas_mulheres, 'homens', k.pessoas_homens, 'outro', k.pessoas_outro,
                              'nao_informado', k.pessoas_nao_informado)
                       from entrega_conferencias k join usuarios u on u.id = k.conferido_por
                      where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida'
                      order by k.conferido_em desc limit 1),
          'genero_revisar', exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero'
                                      and k.decisao = 'concluida' and not k.ativo and k.motivo_inativa like 'A conferência da Matriz mudou%')
                            and not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero'
                                      and k.ativo and k.decisao = 'concluida'),
          'devolucoes', (select count(*) from entrega_conferencias k where k.entrega_id = e.id and k.decisao = 'devolvida'),
          'indicadores', coalesce((select jsonb_agg(jsonb_build_object('matriz_item_id', m.matriz_item_id, 'valor', m.valor,
                              'unidade', coalesce(i.unidade, m.unidade)))
                       from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
                      where m.produto_id = e.id and m.status = 'confirmado'), '[]')
        ) as x
          from contratos_produtos_entregas e
          join contratos_produtos cp on cp.id = e.produto_id
          join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
          left join fornecedores f on f.id = c.fornecedor_id
          left join atividades a on a.id = c.atividade_id
          left join resultados r on r.id = a.resultado_id
         where e.situacao in ('em_conferencia','aprovada')
           and (p_ini is null or coalesce(e.despachado_em, e.criado_em)::date >= p_ini)
           and (p_fim is null or coalesce(e.despachado_em, e.criado_em)::date <= p_fim)
      ) q), '[]'::jsonb);
end $$;
revoke execute on function public.fn_rel_conferencias(date, date) from public, anon;
grant execute on function public.fn_rel_conferencias(date, date) to authenticated;

create or replace function public.fn_auditoria_conferencia()
returns table(severidade text, titulo text, descricao text, recomendacao text,
              referencia_tabela text, referencia_id uuid, referencia_label text)
language plpgsql stable security definer set search_path = public as $$
declare n int; v_rot text;
begin
  -- 1. Aprovada depois da conferência existir, mas sem uma das conferências concluídas (só por fora das funções)
  return query
  select 'critico'::text,
         'Conferência: produto aprovado sem a conferência da coordenação',
         'A entrega ' || e.numero_entrega || ' do produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '')
           || ') está aprovada, mas falta a conferência de ' ||
           concat_ws(' e ',
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.decisao = 'concluida') then 'Matriz' end,
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.decisao = 'concluida') then 'gênero' end)
           || '. A aprovação só deveria acontecer pela conclusão das duas conferências.',
         'Verificar quem mudou a situação da entrega (trilha) e fazer a conferência que falta em Produtos Entregues › Completar histórico.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.situacao = 'aprovada' and e.conferencia_iniciada_em is not null
     and (not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.decisao = 'concluida')
       or not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.decisao = 'concluida'));

  -- 2. Conferência parada (prazo da tarefa: 7 dias)
  return query
  select case when now() - e.conferencia_iniciada_em > interval '15 days' then 'alto' else 'medio' end,
         'Conferência: produto parado na conferência da coordenação',
         'O produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ') está em conferência há '
           || extract(day from now() - e.conferencia_iniciada_em)::int || ' dias. Falta: ' ||
           concat_ws(' e ',
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida') then 'Matriz' end,
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida') then 'gênero' end)
           || '. O pagamento só sai depois das duas.',
         'Lembrar a conferente ou passar para a reserva em Produtos Entregues › Quem confere.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.situacao = 'em_conferencia' and e.conferencia_iniciada_em < now() - interval '7 days';

  -- 3. Parte sem ninguém designado (a tarefa cai nos super_admins)
  for v_rot in select unnest(array['matriz','genero']) loop
    if not exists (select 1 from produto_conferentes p join usuarios u on u.id = p.usuario_id and u.ativo
                    where p.ativo and p.parte = v_rot) then
      return query select 'alto'::text,
        'Conferência: ninguém designado para conferir ' || case v_rot when 'matriz' then 'a Matriz' else 'gênero' end,
        'Não há titular nem reserva ativa para a conferência de ' || case v_rot when 'matriz' then 'Matriz de Resultados' else 'gênero' end
          || '. As tarefas vão para os super_admins e os produtos podem ficar parados antes do pagamento.',
        'O super_admin deve designar titular e reserva em Produtos Entregues › Quem confere.',
        'produto_conferentes', null::uuid, 'Quem confere';
    end if;
  end loop;

  -- 4. Só a titular, sem reserva (se ela avaliar o produto, ninguém confere)
  for v_rot in select unnest(array['matriz','genero']) loop
    if (select count(*) from produto_conferentes p join usuarios u on u.id = p.usuario_id and u.ativo
         where p.ativo and p.parte = v_rot) = 1 then
      return query select 'baixo'::text,
        'Conferência: sem reserva para ' || case v_rot when 'matriz' then 'a Matriz' else 'gênero' end,
        'Só uma pessoa confere ' || case v_rot when 'matriz' then 'a Matriz' else 'gênero' end
          || '. Se ela fizer a avaliação técnica de um produto, ou estiver ausente, a conferência fica com os super_admins.',
        'Designar uma reserva em Produtos Entregues › Quem confere.',
        'produto_conferentes', null::uuid, 'Quem confere';
    end if;
  end loop;

  -- 5. Gênero que precisa ser revisto (a Matriz mudou o número de pessoas depois)
  return query
  select 'medio'::text,
         'Conferência: pessoas por sexo precisam ser revistas',
         'A conferência da Matriz do produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '')
           || ') mudou o número de pessoas depois da conferência de gênero, que perdeu efeito.',
         'Refazer a conferência de gênero em Produtos Entregues › Completar histórico.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.situacao = 'aprovada'
     and exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.decisao = 'concluida'
                   and not k.ativo and k.motivo_inativa like 'A conferência da Matriz mudou%')
     and not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida');

  -- 6. Soma por sexo diferente do indicador de pessoas (vínculo mudado por fora da conferência, ex.: tela da Matriz)
  return query
  select 'medio'::text,
         'Conferência: soma por sexo diferente do indicador de pessoas',
         'No produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ') a conferência de gênero soma '
           || (coalesce(k.pessoas_mulheres,0) + coalesce(k.pessoas_homens,0) + coalesce(k.pessoas_outro,0) + coalesce(k.pessoas_nao_informado,0))
           || ' pessoa(s), mas a Matriz registra ' || array_to_string(fn_conf_valores_pessoas(e.id), ' ou ') || '.',
         'Conferir a lista de presença e refazer a conferência da Matriz ou a de gênero.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from entrega_conferencias k
    join contratos_produtos_entregas e on e.id = k.entrega_id
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where k.parte = 'genero' and k.ativo and k.decisao = 'concluida' and k.pessoas_mulheres is not null
     and coalesce(array_length(fn_conf_valores_pessoas(e.id), 1), 0) > 0
     and not ((coalesce(k.pessoas_mulheres,0) + coalesce(k.pessoas_homens,0) + coalesce(k.pessoas_outro,0)
               + coalesce(k.pessoas_nao_informado,0))::numeric = any(fn_conf_valores_pessoas(e.id)));

  -- 7. Histórico: aprovadas antes da conferência sem Matriz e gênero completos (uma linha)
  select count(*) into n from contratos_produtos_entregas e
   where e.situacao = 'aprovada'
     and (not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida')
       or not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida'));
  if n > 0 then
    return query select 'info'::text,
      'Conferência: ' || n || ' produto(s) aprovado(s) sem Matriz e gênero completos',
      n || ' entrega(s) aprovada(s) ainda não têm as duas conferências (a maioria é anterior à conferência existir). Sem elas, os relatórios de gênero e a contribuição para a Matriz ficam incompletos.',
      'Completar aos poucos em Produtos Entregues › Completar histórico (não muda situação nem pagamento).',
      'contratos_produtos_entregas', null::uuid, 'Completar histórico';
  end if;
end $$;
revoke execute on function public.fn_auditoria_conferencia() from public, anon, authenticated;
grant execute on function public.fn_auditoria_conferencia() to service_role;
