-- Teste da migração 20261210_lic_retroativo_edital_opcional (rodar DEPOIS dela, numa transação
-- que termina com exceção: nada fica gravado). Em produção foi rodado colando a migração + este
-- bloco num único execute_sql (02/12/2026). Usa um super_admin e TDRs aprovados reais.
do $t$
declare
  v_adm uuid := 'ac688e9a-369e-4ec9-8c6f-2dd35348ed79';   -- super_admin ativo
  v_pj  uuid := '3967d049-9fbf-4d68-bd89-749dcaaa83c4';   -- 2.1.1-001 PJ US$ 58.281,90 (faixa RFP)
  v_pf  uuid := '4c20d6f6-6383-494b-840d-972c6572fa9a';   -- 1.6.1-001 PF
  v_big uuid := '696474a9-b1df-4bfa-97d6-efc9d682a301';   -- 1.5.6-001 PJ US$ 216 mil (internacional)
  j jsonb; r record; v_log text := ''; v_n int; v_ok boolean;
  emp jsonb := '[{"empresa":"Empresa Teste A"},{"empresa":"Empresa Teste B"}]';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);

  -- 1. RFP retroativa sem link: prazo e abertura no passado
  j := fn_lic_enviar(v_pj, jsonb_build_object('modalidade','RFP (Solicitação de Proposta)','dt_abertura','2026-09-01',
        'prazo_em','2026-10-01T17:00:00-05:00','edital_url','','empresas',emp));
  select * into r from tdr_licitacao_rodadas where id = (j->>'rodada_id')::uuid;
  v_log := v_log || E'\n1 RFP retroativa: retro=' || r.retroativo || ' edital=' || coalesce(r.edital_url,'(vazio)')
        || ' tarefa_res=' || coalesce(j->>'tarefa_id','—') || ' contato=' || coalesce(r.tarefa_contato_id::text,'—');
  select count(*) into v_n from notificacoes where entidade_id = v_pj and criado_em >= now();
  v_log := v_log || ' avisos=' || v_n;
  if r.retroativo is not true or v_n <> 0 or r.tarefa_contato_id is not null then raise exception 'FALHOU 1:%', v_log; end if;
  -- 1b. resultado na hora (prazo passou)
  j := fn_lic_resultado(r.id, 'com_propostas', 3, array(select id from tdr_licitacao_empresas where rodada_id = r.id and ativo limit 2), '[]', '');
  v_log := v_log || E'\n1b resultado: ' || (j->>'situacao');

  -- 2. abertura depois do encerramento → recusa
  v_ok := false;
  begin
    perform fn_lic_enviar(v_pf, jsonb_build_object('modalidade','Seleção de consultor individual','dt_abertura','2026-11-01',
        'prazo_em','2026-10-01T17:00:00-05:00','empresas','[]'::jsonb));
  exception when others then v_ok := sqlerrm like '%abertura%'; v_log := v_log || E'\n2 abertura>prazo: ' || sqlerrm; end;
  if not v_ok then raise exception 'FALHOU 2'; end if;

  -- 3. consultor individual com prazo futuro, sem link (antes obrigatório) → aceita e avisa
  j := fn_lic_enviar(v_pf, jsonb_build_object('modalidade','Seleção de consultor individual',
        'prazo_em', to_char(now() + interval '20 days','YYYY-MM-DD"T"17:00:00-05:00'),'empresas','[]'::jsonb));
  select * into r from tdr_licitacao_rodadas where id = (j->>'rodada_id')::uuid;
  select count(*) into v_n from notificacoes where entidade_id = v_pf and criado_em >= now();
  v_log := v_log || E'\n3 consultor futuro sem link: retro=' || r.retroativo || ' avisos=' || v_n;
  -- 4. internacional retroativa sem UNDB/UNGM/jornal
  j := fn_lic_enviar(v_big, jsonb_build_object('modalidade','Concorrência internacional','dt_abertura','2026-08-01',
        'prazo_em','2026-08-20T17:00:00-05:00','empresas','[]'::jsonb,'publicacoes',jsonb_build_object('jornal','','undb','','ungm','https://www.ungm.org/x')));
  select * into r from tdr_licitacao_rodadas where id = (j->>'rodada_id')::uuid;
  v_log := v_log || E'\n4 internacional retro (prazo 19 dias, sem jornal/UNDB): retro=' || r.retroativo || ' pub=' || coalesce(r.publicacoes::text,'null');
  -- 4b. prorrogar para outra data passada (depois da atual)
  perform fn_lic_prorrogar(r.id, '2026-09-05T17:00:00-05:00', 'Prorrogação publicada em agosto', null);
  select prazo_em into r.prazo_em from tdr_licitacao_rodadas where id = r.id;
  v_log := v_log || E'\n4b prorrogada (passado): ' || r.prazo_em;

  -- 5. RFP não retroativa continua com prazo mínimo de 30 dias
  update tdr_licitacao_rodadas set situacao = 'cancelada' where tdr_id = v_pj; -- só para liberar o TDR no teste
  perform set_config('dima.licitacao', 'rpc', true); perform set_config('dima.tdr_fase', 'rpc', true);
  update tdrs set status = 'aprovado' where id = v_pj;
  perform set_config('dima.licitacao', '', true); perform set_config('dima.tdr_fase', '', true);
  v_ok := false;
  begin
    perform fn_lic_enviar(v_pj, jsonb_build_object('modalidade','RFP (Solicitação de Proposta)',
        'prazo_em', to_char(now() + interval '10 days','YYYY-MM-DD"T"17:00:00-05:00'),'empresas',emp));
  exception when others then v_ok := sqlerrm like '%no mínimo 30 dias%'; v_log := v_log || E'\n5 RFP futura 10 dias: ' || sqlerrm; end;
  if not v_ok then raise exception 'FALHOU 5'; end if;

  -- 6. RFQ (abaixo da faixa) sem justificativa continua recusada
  v_ok := false;
  begin
    perform fn_lic_enviar(v_pj, jsonb_build_object('modalidade','RFQ (Solicitação de Cotação)',
        'prazo_em','2026-10-01T17:00:00-05:00','empresas',emp));
  exception when others then v_ok := sqlerrm like '%justificativa%'; v_log := v_log || E'\n6 RFQ abaixo da faixa: ' || sqlerrm; end;
  if not v_ok then raise exception 'FALHOU 6'; end if;

  -- 7. contratação direta já encerrada (sem prazo, marcada retroativa) → sem tarefa de resultado nem aviso
  j := fn_lic_enviar(v_pj, jsonb_build_object('modalidade','Contratação direta','retroativo',true,'dt_abertura','2026-07-01',
        'empresas',emp,'justificativa_faixa','Teste: contratação feita antes de a plataforma ter as modalidades.'));
  select count(*) into v_n from notificacoes where entidade_id = v_pj and criado_em >= now() and tipo in ('licitacao_edital','tarefa_prazo');
  v_log := v_log || E'\n7 direta já encerrada: retro=' || (j->>'retroativo') || ' tarefa_res=' || coalesce(j->>'tarefa_id','—') || ' avisos_edital=' || v_n;
  if (j->>'retroativo')::boolean is not true or j->>'tarefa_id' is not null then raise exception 'FALHOU 7:%', v_log; end if;

  raise exception 'RESULTADO DO TESTE (tudo desfeito):%', v_log;
end $t$;
