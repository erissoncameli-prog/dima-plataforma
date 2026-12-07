-- Testes da devolução da conferência visível na avaliação técnica (migração 20261217_conf_devolucao_visivel).
-- Rodar em produção SEMPRE dentro de transação desfeita: o bloco termina com raise exception 'TESTES_OK…',
-- que desfaz tudo. Mandar junto (mesma chamada) com a migração se ela ainda não estiver aplicada.
do $t$
declare
  v_eri uuid; v_lar uuid; v_forn uuid; v_estr uuid; v_ct uuid; v_p uuid; v_e uuid; r jsonb; d jsonb; v_log text := '';
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select id into v_lar from usuarios where nome_completo = 'Larisse Cristine Sá Costa Cruz';
  -- contrato vigente com fornecedor que tem acesso à plataforma
  select c.id, fu.usuario_id into v_ct, v_forn
    from contratos c join fornecedor_usuarios fu on fu.fornecedor_id = c.fornecedor_id and fu.ativo
    join usuarios u on u.id = fu.usuario_id and u.ativo
   where c.status = 'vigente' and c.atividade_id is not null order by c.criado_em desc limit 1;
  -- alguém sem ligação com o contrato (consultor externo que não é fornecedor nem confere)
  select u.id into v_estr from usuarios u
   where u.ativo and u.perfil = 'consultor_externo'
     and not exists (select 1 from fornecedor_usuarios fu where fu.usuario_id = u.id and fu.ativo)
     and not exists (select 1 from produto_conferentes pc where pc.usuario_id = u.id and pc.ativo)
     and not exists (select 1 from atividade_responsaveis ar join contratos c on c.atividade_id = ar.atividade_id
                      where ar.usuario_id = u.id and ar.ativo and c.id = v_ct)
   limit 1;

  -- preparação (sem login)
  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao)
    values (v_ct, 993, 'TESTE devolução da conferência', 1000, 'pendente') returning id into v_p;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, nota_tecnica_nome, dt_entrega)
    values (v_p, v_ct, 1, 100, 1000, 'em_analise', v_eri,
            'https://x/storage/v1/object/public/entregas-docs/produtos/teste/nt.pdf', 'nt.pdf', current_date)
    returning id into v_e;

  -- 1. avaliação técnica aprova e a conferência de gênero devolve
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  update contratos_produtos_entregas set situacao = 'em_conferencia', tipo_decisao = 'aprovacao_total',
         despachado_por = v_eri, despachado_em = now() - interval '1 minute', despacho_numero = 'DESP-TESTE',
         despacho_texto = 'Produto aprovado no teste.', despacho_data = current_date
   where id = v_e;
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  perform fn_conf_devolver(v_e, 'genero', 'Faltam as listas de presença por sexo das oficinas realizadas.');
  if (select situacao from contratos_produtos_entregas where id = v_e) <> 'em_analise' then raise exception 'FALHOU 1: não voltou'; end if;
  v_log := v_log || '1 ok; ';

  -- 2. a devolução guarda a cópia do despacho que ficou sem efeito
  select despacho_anterior into d from entrega_conferencias where entrega_id = v_e and decisao = 'devolvida';
  if d is null or d->>'numero' <> 'DESP-TESTE' or d->>'texto' <> 'Produto aprovado no teste.'
     or (d->>'por')::uuid <> v_eri or d->>'nota_tecnica_nome' <> 'nt.pdf' or d->>'por_nome' is null then
    raise exception 'FALHOU 2: cópia do despacho errada: %', d; end if;
  v_log := v_log || '2 ok; ';

  -- 3. a cópia não se altera, nem com a chave
  perform set_config('dima.conferencia', 'rpc', true);
  begin
    update entrega_conferencias set despacho_anterior = '{}'::jsonb where entrega_id = v_e and decisao = 'devolvida';
    raise exception 'FALHOU 3: alterou a cópia';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_IMUTAVEL%' then raise exception 'FALHOU 3: %', sqlerrm; end if;
  end;
  perform set_config('dima.conferencia', '', true);
  v_log := v_log || '3 ok; ';

  -- 4. quem avalia (super_admin) lê motivo, autora e despacho anterior
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  r := fn_conf_devolucoes(array[v_e]);
  if jsonb_array_length(r) <> 1 or r->0->>'parte' <> 'genero' or r->0->>'conferido_por' is null
     or r->0->>'justificativa' not like 'Faltam as listas%' or r->0->'despacho_anterior'->>'numero' <> 'DESP-TESTE' then
    raise exception 'FALHOU 4: %', r; end if;
  v_log := v_log || '4 ok; ';

  -- 5. quem confere também lê
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  if jsonb_array_length(fn_conf_devolucoes(array[v_e])) <> 1 then raise exception 'FALHOU 5: conferente não leu'; end if;
  v_log := v_log || '5 ok; ';

  -- 6. o fornecedor do contrato não lê
  if v_forn is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_forn, 'role', 'authenticated')::text, true);
    if jsonb_array_length(fn_conf_devolucoes(array[v_e])) <> 0 then raise exception 'FALHOU 6: fornecedor leu'; end if;
    v_log := v_log || '6 ok; ';
  else v_log := v_log || '6 pulado (sem fornecedor com acesso); ';
  end if;

  -- 7. quem não tem ligação com o contrato não lê
  if v_estr is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_estr, 'role', 'authenticated')::text, true);
    if not coalesce(tem_permissao('contratos'), false)
       and jsonb_array_length(fn_conf_devolucoes(array[v_e])) <> 0 then raise exception 'FALHOU 7: estranho leu'; end if;
    v_log := v_log || '7 ok; ';
  else v_log := v_log || '7 pulado; ';
  end if;

  -- 8. sem login: nada
  perform set_config('request.jwt.claims', '', true);
  if jsonb_array_length(fn_conf_devolucoes(array[v_e])) <> 0 then raise exception 'FALHOU 8: sem login leu'; end if;
  v_log := v_log || '8 ok; ';

  -- 9. o aviso a quem avaliou diz o que fazer
  if not exists (select 1 from notificacoes where entidade_id = v_e and usuario_id = v_eri
                  and mensagem like '%devolver ao fornecedor%aprovar de novo%') then
    raise exception 'FALHOU 9: aviso sem orientação'; end if;
  v_log := v_log || '9 ok; ';

  -- 10. nova decisão técnica grava por cima da entrega; a cópia segue na devolução
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  update contratos_produtos_entregas set situacao = 'devolvida', tipo_decisao = 'devolucao', despacho_numero = 'DESP-TESTE2',
         despacho_texto = 'Devolvo para ajustes.', despachado_em = now() where id = v_e;
  r := fn_conf_devolucoes(array[v_e]);
  if r->0->'despacho_anterior'->>'numero' <> 'DESP-TESTE' then raise exception 'FALHOU 10: perdeu a cópia'; end if;
  v_log := v_log || '10 ok; ';

  -- 11. caso real: a devolução do Produto 6 (4500558371) recebeu a cópia do DESP-2026-001 pela carga
  if (select despacho_anterior->>'numero' from entrega_conferencias where id = '4cfc542d-33d3-4c6f-a1db-ea3cfb26951c') <> 'DESP-2026-001' then
    raise exception 'FALHOU 11: carga do caso real'; end if;
  v_log := v_log || '11 ok';

  raise exception 'TESTES_OK: %', v_log;
end $t$;
