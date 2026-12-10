-- Teste da migração 20261219_contrato_cancelado_tdr (rodar DEPOIS dela, numa transação que termina com exceção: nada fica
-- gravado). Em produção: migração + este bloco num único execute_sql (10/12/2026). Termina com "OK:" e o registro dos passos.
do $t$
declare
  v_adm   uuid := 'ac688e9a-369e-4ec9-8c6f-2dd35348ed79';   -- super_admin ativo
  -- caso 1: TDR 1.1.1-006 (R$ 30 mil) com um contrato vigente sem lançamento
  v_t1    uuid := 'ae535e56-d44e-415f-93f5-02e3152d847d';
  v_c1    uuid := '7bcfd2b3-827e-4154-a748-cb2c33ce7b77';
  -- caso 2: TDR 1.1.1-005 (R$ 30 mil) — ganha um 2º contrato no teste
  v_t2    uuid := 'e9a3de2f-0fdc-4604-8e46-68a000a06912';
  v_c2    uuid := '89fa73ce-6787-4f49-acf7-89dbab578882';
  -- caso 3: TDR 2.1.9-003 (R$ 25 mil) — o contrato é desligado do TDR
  v_t3    uuid := '1e7f019b-d763-45cb-b5ee-eeb1b4db6e81';
  v_c3    uuid := '8d79ca5e-c285-4e82-8457-cce4aba1d3de';
  v_ativ  uuid; v_forn uuid; v_novo uuid; v_enc uuid; v_can uuid;
  v_livre0 numeric; v_livre1 numeric; v_econ_usd numeric;
  t record; e record; v_n int; v_log text := ''; v_ok boolean;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);

  -- ── 1. contrato único cancelado: TDR volta a aprovado e a economia é estornada ──
  update contratos set valor_total_brl = 25000 where id = v_c1;
  v_enc := (fn_liberar_economia_tdr(v_t1, 'Teste: economia antes do cancelamento.', null)).id;
  select * into e from contrato_encerramentos where id = v_enc;
  v_econ_usd := e.valor_liberado_usd;
  select atividade_id into v_ativ from tdrs where id = v_t1;
  select saldo_livre_usd into v_livre0 from vw_saldo_atividade where id = v_ativ;
  v_log := v_log || E'\n1a economia R$ ' || e.valor_liberado_brl || ' = US$ ' || coalesce(v_econ_usd::text, 'null');
  if e.valor_liberado_brl <> 5000 then raise exception 'FALHOU 1a:%', v_log; end if;

  update contratos set status = 'cancelado' where id = v_c1;
  select * into t from tdrs where id = v_t1;
  select * into e from contrato_encerramentos where id = v_enc;
  select saldo_livre_usd into v_livre1 from vw_saldo_atividade where id = v_ativ;
  select count(*) into v_n from orcamento_fontes where encerramento_id = v_enc and estorno_de is not null;
  v_log := v_log || E'\n1b TDR=' || t.status || ' dt_contratacao=' || coalesce(t.dt_contratacao::text, 'null')
        || ' economia=' || e.status || ' estorno_razao=' || v_n
        || ' livre ' || v_livre0 || ' → ' || v_livre1
        || ' acao=' || (select left(comentario, 120) from tdr_acoes where tdr_id = v_t1 order by criado_em desc limit 1)
        || ' avisos=' || (select count(*) from notificacoes where entidade_id = v_t1 and tipo = 'tdr_aprovado' and criado_em >= now());
  if t.status::text <> 'aprovado' or t.dt_contratacao is not null or e.status <> 'revertido' or v_n <> 1
     or round(v_livre0 - v_livre1, 2) <> round(v_econ_usd, 2) then
    raise exception 'FALHOU 1b:%', v_log;
  end if;

  -- ── 2. a partir de aprovado, o pedido de cancelamento do TDR é aceito (antes: TDR_COM_CONTRATO) ──
  v_can := fn_tcan_salvar(null, jsonb_build_object('tdr_id', v_t1, 'uuid_cliente', gen_random_uuid()));
  v_log := v_log || E'\n2 pedido de cancelamento do TDR criado: ' || (v_can is not null);
  if v_can is null then raise exception 'FALHOU 2:%', v_log; end if;

  -- ── 3. TDR com dois contratos: cancelar um não mexe no TDR; economia não conta o cancelado ──
  select fornecedor_id into v_forn from contratos where id = v_c2;
  update contratos set valor_total_brl = 20000 where id = v_c2;
  insert into contratos (numero, fornecedor_id, tdr_id, atividade_id, valor_total_brl, status, dt_inicio, dt_fim)
  select 'TESTE-CANC-2', v_forn, v_t2, atividade_id, 5000, 'vigente', current_date, current_date + 30 from tdrs where id = v_t2
  returning id into v_novo;
  update contratos set status = 'cancelado' where id = v_novo;
  select * into t from tdrs where id = v_t2;
  v_log := v_log || E'\n3a TDR com outro contrato vigente segue ' || t.status;
  if t.status::text <> 'contratado' then raise exception 'FALHOU 3a:%', v_log; end if;
  v_enc := (fn_liberar_economia_tdr(v_t2, 'Teste: economia sem o contrato cancelado.', null)).id;
  select * into e from contrato_encerramentos where id = v_enc;
  v_log := v_log || E'\n3b economia R$ ' || e.valor_liberado_brl || ' (esperado 10000: 30000 − 20000; o cancelado de 5000 não conta)';
  if e.valor_liberado_brl <> 10000 then raise exception 'FALHOU 3b:%', v_log; end if;

  -- ── 4. contrato desligado do TDR: o TDR que ficou sem contrato volta a aprovado ──
  v_ok := true;
  begin
    update contratos set tdr_id = null where id = v_c3;
  exception when others then v_ok := false; v_log := v_log || E'\n4 desligar recusado por outra regra: ' || left(sqlerrm, 120); end;
  if v_ok then
    select * into t from tdrs where id = v_t3;
    v_log := v_log || E'\n4 TDR depois de desligar o contrato: ' || t.status;
    if t.status::text <> 'aprovado' then raise exception 'FALHOU 4:%', v_log; end if;
  end if;

  -- ── 5. contrato com lançamento continua sem poder ser cancelado ──
  v_ok := false;
  begin
    update contratos set status = 'cancelado' where id = 'eeb86646-8974-4ec7-a730-687397dc1037';   -- 4500573518 (rescindido, com lançamentos)
  exception when others then v_ok := true; v_log := v_log || E'\n5 recusado: ' || left(sqlerrm, 90); end;
  if not v_ok then raise exception 'FALHOU 5:%', v_log; end if;

  raise exception 'OK:%', v_log;
end $t$;
