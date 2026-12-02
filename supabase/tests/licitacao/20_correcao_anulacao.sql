-- Teste da migração 20261211_lic_correcao_anulacao (rodar DEPOIS dela, numa transação que termina com
-- exceção: nada fica gravado). Em produção: migração + este bloco num único execute_sql (02/12/2026).
do $t$
declare
  v_adm  uuid := 'ac688e9a-369e-4ec9-8c6f-2dd35348ed79';   -- super_admin ativo
  v_coo  uuid := '57857fd5-3ac4-40f2-ab48-5dc788369127';   -- coordenação ativa
  v_pj   uuid := '3967d049-9fbf-4d68-bd89-749dcaaa83c4';   -- 2.1.1-001 PJ US$ 58 mil (faixa RFP), aprovado
  v_ctr  uuid := '8e9bff10-6129-4ecc-9b20-faf5b578e168';   -- rodada com propostas do 1.2.1-005 (contratado)
  j jsonb; r record; v_rod uuid; v_h text; v_log text := ''; v_ok boolean; v_n int; v_emp uuid[];
  emp jsonb := '[{"empresa":"Empresa Teste A"},{"empresa":"Empresa Teste B"},{"empresa":"Empresa Teste C"}]';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);

  -- base: RFP já encerrada, resultado com 3 propostas
  j := fn_lic_enviar(v_pj, jsonb_build_object('modalidade','RFP (Solicitação de Proposta)','dt_abertura','2026-09-01',
        'prazo_em','2026-10-01T17:00:00-05:00','empresas',emp));
  v_rod := (j->>'rodada_id')::uuid;
  v_emp := array(select id from tdr_licitacao_empresas where rodada_id = v_rod and ativo order by criado_em, id);
  perform fn_lic_resultado(v_rod, 'com_propostas', 3, v_emp, '[]', '');

  -- 1. modalidade abaixo da faixa sem justificativa → recusa
  v_ok := false;
  begin perform fn_lic_corrigir(v_adm, v_rod, '{"modalidade":"RFQ (Solicitação de Cotação)"}', 'Teste: modalidade lançada errada no registro.', fn_lic_hash(v_rod));
  exception when others then v_ok := sqlerrm like '%justificativa%'; v_log := v_log || E'\n1 faixa: ' || sqlerrm; end;
  if not v_ok then raise exception 'FALHOU 1:%', v_log; end if;

  -- 2. coordenação não corrige
  v_ok := false;
  begin perform fn_lic_corrigir(v_coo, v_rod, '{"numero_processo":"X"}', 'Teste: coordenação tentando corrigir o registro.', fn_lic_hash(v_rod));
  exception when others then v_ok := sqlerrm like '%só o super_admin%'; v_log := v_log || E'\n2 coordenação: ' || sqlerrm; end;
  if not v_ok then raise exception 'FALHOU 2:%', v_log; end if;

  -- 3. hash velho → DOCUMENTO_ALTERADO
  v_ok := false;
  begin perform fn_lic_corrigir(v_adm, v_rod, '{"numero_processo":"X"}', 'Teste: correção com a tela desatualizada.', 'velho');
  exception when others then v_ok := sqlerrm like 'DOCUMENTO_ALTERADO%'; v_log := v_log || E'\n3 hash: ' || left(sqlerrm, 60); end;
  if not v_ok then raise exception 'FALHOU 3:%', v_log; end if;

  -- 4. RFP com 2 propostas sem explicação → recusa (regra das 3 propostas segue valendo)
  v_ok := false;
  begin perform fn_lic_corrigir(v_adm, v_rod, jsonb_build_object('n_propostas', 2, 'propuseram', to_jsonb(v_emp[1:2])),
          'Teste: número de propostas digitado errado.', fn_lic_hash(v_rod));
  exception when others then v_ok := sqlerrm like '%3 propostas%'; v_log := v_log || E'\n4 três propostas: ' || left(sqlerrm, 70); end;
  if not v_ok then raise exception 'FALHOU 4:%', v_log; end if;

  -- 5. correção válida: processo, prazo (passado, sem virar prorrogação), propostas com explicação
  v_h := fn_lic_hash(v_rod);
  j := fn_lic_corrigir(v_adm, v_rod, jsonb_build_object('numero_processo','UNESCO-RFP-2026-001','prazo_em','2026-10-05T17:00:00-05:00',
        'n_propostas', 2, 'propuseram', to_jsonb(v_emp[1:2]),
        'resultado_obs','Duas propostas válidas; a UNESCO autorizou seguir com a avaliação.'),
        'Teste: dados digitados errados ao lançar a licitação antiga.', v_h);
  select * into r from tdr_licitacao_rodadas where id = v_rod;
  select count(*) into v_n from tdr_licitacao_prorrogacoes where rodada_id = v_rod;
  v_log := v_log || E'\n5 corrigida: campos=' || (j->'campos')::text || ' n_correcoes=' || r.n_correcoes
        || ' prazo_original=' || r.prazo_original || ' prorrogacoes=' || v_n
        || ' tdr.processo=' || (select coalesce(numero_processo,'-') from tdrs where id = v_pj)
        || ' hash_mudou=' || (fn_lic_hash(v_rod) <> v_h)
        || ' acao=' || (select left(comentario, 90) from tdr_acoes where tdr_id = v_pj order by criado_em desc limit 1);
  if r.n_correcoes <> 1 or v_n <> 0 or r.prazo_original <> r.prazo_em then raise exception 'FALHOU 5:%', v_log; end if;

  -- 6. nada mudou → recusa
  v_ok := false;
  begin perform fn_lic_corrigir(v_adm, v_rod, '{"numero_processo":"UNESCO-RFP-2026-001"}', 'Teste: salvar a mesma coisa de novo.', fn_lic_hash(v_rod));
  exception when others then v_ok := sqlerrm like '%nada mudou%'; v_log := v_log || E'\n6 nada mudou: ok'; end;
  if not v_ok then raise exception 'FALHOU 6:%', v_log; end if;

  -- 7. resultado → fracassada cria a tarefa da medida; de volta → tarefa cancelada
  perform fn_lic_corrigir(v_adm, v_rod, jsonb_build_object('situacao','fracassada','n_propostas',2,
          'resultado_obs','As duas propostas foram desclassificadas na avaliação técnica.'),
          'Teste: resultado registrado errado, a rodada fracassou.', fn_lic_hash(v_rod));
  select * into r from tdr_licitacao_rodadas where id = v_rod;
  v_log := v_log || E'\n7 fracassada: tarefa_medida=' || coalesce((select status::text from tarefas where id = r.tarefa_medida_id), '—');
  if r.tarefa_medida_id is null then raise exception 'FALHOU 7:%', v_log; end if;
  perform fn_lic_corrigir(v_adm, v_rod, jsonb_build_object('situacao','com_propostas','n_propostas',3,'propuseram', to_jsonb(v_emp)),
          'Teste: voltando o resultado para com propostas.', fn_lic_hash(v_rod));
  v_log := v_log || ' → com propostas: tarefa_medida=' || (select status::text from tarefas where id = r.tarefa_medida_id);

  -- 8. TDR contratado: última rodada não deixa de ter propostas; e não se anula
  v_ok := false;
  begin perform fn_lic_corrigir(v_adm, v_ctr, '{"situacao":"deserta","resultado_obs":"Teste de correção indevida."}',
          'Teste: tentar tirar o resultado do TDR contratado.', fn_lic_hash(v_ctr));
  exception when others then v_ok := sqlerrm like '%contratado%'; v_log := v_log || E'\n8 contratado: ' || sqlerrm; end;
  if not v_ok then raise exception 'FALHOU 8:%', v_log; end if;
  v_ok := false;
  begin perform fn_lic_anular(v_adm, v_ctr, 'Teste: anular rodada de TDR contratado.', fn_lic_hash(v_ctr));
  exception when others then v_ok := sqlerrm like '%só se anula%'; v_log := v_log || E'\n8b anular contratado: ' || left(sqlerrm, 80); end;
  if not v_ok then raise exception 'FALHOU 8b:%', v_log; end if;

  -- 9. anular: TDR volta a aprovado, tarefa cancelada, some dos editais
  j := fn_lic_anular(v_adm, v_rod, 'Teste: licitação lançada no TDR errado por engano.', fn_lic_hash(v_rod));
  select * into r from tdr_licitacao_rodadas where id = v_rod;
  v_log := v_log || E'\n9 anulada: situacao=' || r.situacao || ' anulada=' || r.anulada
        || ' tdr=' || (select status::text from tdrs where id = v_pj)
        || ' editais=' || (select count(*) from fn_editais_licitacao() e where e.rodada_id = v_rod)
        || ' correcoes=' || (select count(*) from tdr_licitacao_correcoes where rodada_id = v_rod);
  if not r.anulada or (select status from tdrs where id = v_pj) <> 'aprovado' then raise exception 'FALHOU 9:%', v_log; end if;

  -- 10. anulada não se corrige; novo envio vira a 2ª rodada
  v_ok := false;
  begin perform fn_lic_corrigir(v_adm, v_rod, '{"numero_processo":"Y"}', 'Teste: corrigir rodada anulada.', fn_lic_hash(v_rod));
  exception when others then v_ok := sqlerrm like '%anulada%'; end;
  if not v_ok then raise exception 'FALHOU 10:%', v_log; end if;
  j := fn_lic_enviar(v_pj, jsonb_build_object('modalidade','RFP (Solicitação de Proposta)','dt_abertura','2026-09-01',
        'prazo_em','2026-10-01T17:00:00-05:00','empresas',emp));
  v_log := v_log || E'\n10 novo envio: rodada ' || (j->>'rodada');

  -- 11. permissões
  v_log := v_log || E'\n11 authenticated executa corrigir? ' || has_function_privilege('authenticated', 'public.fn_lic_corrigir(uuid,uuid,jsonb,text,text)', 'execute')
        || ' anular? ' || has_function_privilege('authenticated', 'public.fn_lic_anular(uuid,uuid,text,text)', 'execute')
        || ' anon hash? ' || has_function_privilege('anon', 'public.fn_lic_hash(uuid)', 'execute');

  raise exception 'RESULTADO DO TESTE (tudo desfeito):%', v_log;
end $t$;
