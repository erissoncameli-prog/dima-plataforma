-- Testes da migração 20261204_viagem_prestacao_viajante.sql, rodados no banco de produção DENTRO de uma
-- transação desfeita (begin; <migração>; <este arquivo>; rollback;). Usa os protocolos reais de 29/11/2026
-- (VGM-2026-021, -025, -027, -028, -030); ao reaproveitar, troque os números e os ids.
-- Cada passo grava ok/detalhe em zz_teste_viagem (some com o rollback).
create table public.zz_teste_viagem (passo int, ok boolean, detalhe text);

-- 1. VGM-2026-021 (ninguém viajou): quem enviou o comprovante da diária fica em dia; o outro, pendente
insert into zz_teste_viagem
select 1, count(*) filter (where situacao = 'em_dia') = 1 and count(*) filter (where situacao = 'pendente') = 1,
       string_agg(situacao || ':' || coalesce(array_to_string(falta, ','), ''), ' | ')
from vw_viagem_prestacao_viajante where numero = 'VGM-2026-021';

-- 2. VGM-2026-027: quem mandou relatório + cartões fica em dia; o colega sem nada, pendente (relatório e cartões)
insert into zz_teste_viagem
select 2, count(*) filter (where situacao = 'em_dia') = 1
          and count(*) filter (where situacao = 'pendente' and falta @> array['relatorio','cartoes']) = 1,
       string_agg(situacao || ':' || coalesce(array_to_string(falta, ','), ''), ' | ')
from vw_viagem_prestacao_viajante where numero = 'VGM-2026-027';

-- 3. quem está em dia no 021 (devolveu) não fica bloqueado por causa do colega
insert into zz_teste_viagem
select 3, (fn_viagem_bloqueio_calc(w.cpf_digitos, w.email_norm, w.beneficiario_id, null)->>'n_pendentes')::int = 0,
       fn_viagem_bloqueio_calc(w.cpf_digitos, w.email_norm, w.beneficiario_id, null)::text
from vw_viagem_prestacao_viajante w where w.numero = 'VGM-2026-021' and w.situacao = 'em_dia';

-- 4. dois protocolos em aberto (028 e 030, mesma pessoa) ⇒ bloqueado por limite, mesmo dentro do prazo
insert into zz_teste_viagem
select 4, r->>'motivo' in ('limite', 'atraso') and (r->>'n_pendentes')::int >= 2, r::text
from (select fn_viagem_bloqueio_calc(w.cpf_digitos, w.email_norm, w.beneficiario_id, null) r
        from vw_viagem_prestacao_viajante w where w.numero = 'VGM-2026-028' limit 1) x;

-- 5. VGM-2026-025 (retorno 23/10, prazo 28/10): mais de 15 dias de atraso ⇒ bloqueado por atraso
insert into zz_teste_viagem
select 5, r->>'motivo' = 'atraso', r::text
from (select fn_viagem_bloqueio_calc(w.cpf_digitos, w.email_norm, w.beneficiario_id, null) r
        from vw_viagem_prestacao_viajante w where w.numero = 'VGM-2026-025' limit 1) x;

-- 6. ignorar o próprio protocolo: com um só em aberto e dentro do limite, não bloqueia
insert into zz_teste_viagem
select 6, (r->>'bloqueado')::boolean = false, r::text
from (select fn_viagem_bloqueio_calc(w.cpf_digitos, w.email_norm, w.beneficiario_id, '00000000-0000-0000-0000-000000000000') r
        from vw_viagem_prestacao_viajante w where w.numero = 'VGM-2026-027' and w.situacao = 'pendente' limit 1) x
where (select (dias_atraso) from vw_viagem_prestacao_viajante where numero = 'VGM-2026-027' limit 1) <= 15;

-- 7. incluir a pessoa do 028/030 num rascunho novo é recusado pelo banco
select set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
do $$ declare v_p uuid; w record; begin
  select * into w from vw_viagem_prestacao_viajante where numero = 'VGM-2026-028' limit 1;
  insert into viagem_protocolos (objetivo, destino_principal, dt_saida, dt_retorno, atividade_id, tdr_id, criado_por, situacao)
  values ('teste', 'Rio Branco', current_date + 10, current_date + 12, '128d8ea2-377c-442f-a56f-6954bc1c2c46',
          '4567324d-da55-4e29-a49f-84fa9636e1e1', 'ac688e9a-369e-4ec9-8c6f-2dd35348ed79', 'rascunho')
  returning id into v_p;
  begin
    insert into viagem_viajantes (protocolo_id, nome, cpf, email, tem_passagem, tem_diaria, sit_diaria)
    values (v_p, w.nome, w.cpf_digitos, w.email_norm, false, true, 'solicitado');
    insert into zz_teste_viagem values (7, false, 'viajante bloqueado entrou');
  exception when others then insert into zz_teste_viagem values (7, sqlerrm like 'VIAGEM_PRESTACAO_PENDENTE%', sqlerrm); end;
  -- 8. a pessoa em dia do 021 entra normalmente
  select * into w from vw_viagem_prestacao_viajante where numero = 'VGM-2026-021' and situacao = 'em_dia' limit 1;
  begin
    insert into viagem_viajantes (protocolo_id, nome, cpf, email, tem_passagem, tem_diaria, sit_diaria)
    values (v_p, w.nome, w.cpf_digitos, w.email_norm, false, true, 'solicitado');
    insert into zz_teste_viagem values (8, true, 'viajante em dia entrou');
  exception when others then insert into zz_teste_viagem values (8, false, sqlerrm); end;
exception when others then insert into zz_teste_viagem values (7, false, 'protocolo de teste: ' || sqlerrm); end $$;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- 9. "realizado" sem o relatório e os cartões de quem viajou é recusado (VGM-2026-027)
do $$ begin
  update viagem_protocolos set situacao = 'realizado' where numero = 'VGM-2026-027';
  insert into zz_teste_viagem values (9, false, 'realizado passou');
exception when others then insert into zz_teste_viagem values (9, sqlerrm like 'VIAGEM_PRESTACAO_INCOMPLETA%', sqlerrm); end $$;

-- 10. quem executa o quê
insert into zz_teste_viagem values (10,
  not has_function_privilege('anon', 'public.fn_viagem_bloqueio_pessoa(text,text,uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.fn_viagem_bloqueio_pessoa(text,text,uuid,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.fn_viagem_bloqueio_calc(text,text,uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.fn_viagem_bloqueio_beneficiarios()', 'execute')
  and not has_function_privilege('anon', 'public.fn_viagem_prestacao_falta(uuid)', 'execute')
  and not has_table_privilege('anon', 'public.vw_viagem_prestacao_viajante', 'select'), 'privilégios');

select * from zz_teste_viagem order by passo;
