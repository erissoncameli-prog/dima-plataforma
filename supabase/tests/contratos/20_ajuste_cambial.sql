-- Teste da migração 20261221_tdr_ajuste_cambial (rodar DEPOIS dela, num único execute_sql: termina com exceção, nada fica
-- gravado). Rodado em produção em 10/12/2026, antes da regularização: 9 lançados (−4.361,37), razão = painel nas 5 atividades,
-- extrato fecha, fn_conferir_orcamento sem falha, auditor sem item de variação; sem câmbio ⇒ tarefa; câmbio de volta com outro
-- valor ⇒ tarefa concluída e ajuste recalculado (revertido + novo); contrato reaberto ⇒ ajuste sai do saldo.
do $t$
declare
  r jsonb; rep text := E'\n'; x record; v_tdr uuid; v_ef uuid; v_old numeric; antes jsonb;
begin
  select jsonb_object_agg(codigo, round(saldo_livre_usd,2)) into antes from vw_saldo_atividade;
  r := fn_tdr_ajuste_cambial_regularizar('Teste da regularização em transação desfeita');
  rep := rep || '1 regularizar: lancados=' || (r->>'lancados') || ' total=' || (r->>'total_usd') || E'\n';
  for x in select s.codigo, (antes->>s.codigo)::numeric a, round(s.saldo_livre_usd,2) d, s.variacao_cambial_usd v
             from vw_saldo_atividade s where s.variacao_cambial_usd <> 0 order by 1 loop
    rep := rep || '   saldo ' || x.codigo || ' ' || x.a || ' -> ' || x.d || ' (var ' || x.v || ')' || E'\n';
  end loop;
  rep := rep || '2 conferir falhas=' || (select count(*) from fn_conferir_orcamento() c where not c.ok and c.verificacao not like 'info_%') || E'\n';
  for x in select a.codigo, (fn_orcamento_extrato(a.id)->>'fecha') f, o.saldo_usd, o.saldo_livre_painel_usd p
             from atividades a join vw_orcamento_atividade o on o.atividade_id = a.id where o.variacao_cambial_usd <> 0 loop
    rep := rep || '   extrato ' || x.codigo || ' fecha=' || x.f || ' razão=' || x.saldo_usd || ' painel=' || x.p || E'\n';
  end loop;
  rep := rep || '3 auditor variação=' || (select count(*) from fn_auditoria_orcamento() a where a.titulo like 'Orçamento: variação cambial%')
       || ' de novo=' || (fn_tdr_ajuste_cambial_regularizar('Teste da regularização em transação desfeita')->>'lancados') || E'\n';

  select ef.id, ef.valor_usd_unesco, c.tdr_id into v_ef, v_old, v_tdr
    from execucao_financeira ef join contratos c on c.id = ef.contrato_id join tdrs t on t.id = c.tdr_id
   where t.numero = '1.1.1-001' and ef.situacao = 'pago' order by ef.dt_pagamento limit 1;
  update execucao_financeira set valor_usd_unesco = null where id = v_ef;
  set constraints all immediate; set constraints all deferred;
  rep := rep || '4 sem câmbio: tarefas=' || (select count(*) from tarefas where entidade_tipo = 'tdr_ajuste_cambial' and entidade_id = v_tdr
       and status not in ('concluida','cancelada')) || E'\n';
  update execucao_financeira set valor_usd_unesco = v_old + 10 where id = v_ef;
  set constraints all immediate; set constraints all deferred;
  rep := rep || '5 câmbio +10: concluída=' || (select count(*) from tarefas where entidade_tipo = 'tdr_ajuste_cambial' and entidade_id = v_tdr and status = 'concluida')
       || ' ativo=' || (select variacao_usd from tdr_ajustes_cambiais where tdr_id = v_tdr and status = 'ativo')
       || ' revertidos=' || (select count(*) from tdr_ajustes_cambiais where tdr_id = v_tdr and status = 'revertido') || E'\n';
  begin
    update tdr_ajustes_cambiais set variacao_usd = 0 where tdr_id = v_tdr and status = 'ativo';
    rep := rep || '6 ERRO: alterou' || E'\n';
  exception when others then rep := rep || '6 imutável: ' || left(sqlerrm, 30) || E'\n'; end;
  begin
    update contratos set status = 'vigente' where tdr_id = v_tdr and status <> 'cancelado';
    set constraints all immediate; set constraints all deferred;
    rep := rep || '7 contrato reaberto: ativos=' || (select count(*) from tdr_ajustes_cambiais where tdr_id = v_tdr and status = 'ativo') || E'\n';
  exception when others then rep := rep || '7 não deu para reabrir: ' || left(sqlerrm, 80) || E'\n'; end;
  raise exception 'RELATORIO%', rep;
end $t$;
