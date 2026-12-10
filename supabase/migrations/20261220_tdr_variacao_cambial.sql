-- Parte B1 do plano docs/contratos/plano-cancelamento-e-cambio.md: MOSTRAR a variação cambial dos TDRs com contrato.
-- Nada aqui muda saldo. O lançamento (B2) vem depois, com as decisões do dono de 10/12/2026:
-- dois sentidos, retroativo aos TDRs já fechados (depois de o Financeiro registrar o câmbio da UNESCO que falta)
-- e automático quando o TDR fecha, com aviso; sem câmbio da UNESCO não lança.
--
-- Variação = (US$ do TDR + excedente de contrato) − US$ pago (câmbio UNESCO; sem ele, o estimado do lançamento) − US$ liberado.
-- Negativo = o mesmo real custou mais dólar que o TDR previu: o saldo livre está maior do que o dinheiro que sobrou.
-- Positivo = sobra presa no TDR.

create or replace view public.vw_tdr_variacao_cambial as
with ptax as (
  select p.ptax_venda from public.cotacoes_ptax p order by p.data desc limit 1
), base as (
  select t.id as tdr_id, t.numero as tdr_numero, t.atividade_id, t.status::text as tdr_status,
         coalesce(t.valor_brl, 0) as tdr_brl, coalesce(t.valor_usd, 0) as tdr_usd
    from public.tdrs t
   where t.status::text <> 'cancelado'
     and not coalesce(t.execucao_direta, false)
     and exists (select 1 from public.contratos c where c.tdr_id = t.id and c.status::text <> 'cancelado')
), cal as (
  select b.*, a.codigo as atividade_codigo,
         k.n_contratos, k.n_em_execucao, k.contratos,
         coalesce(cob.excedente_usd, 0) as excedente_usd,
         coalesce(pg.pago_brl, 0) as pago_brl, coalesce(pg.pago_usd, 0) as pago_usd,
         coalesce(pg.n_sem_cambio_unesco, 0) as n_sem_cambio_unesco, pg.ultimo_pagamento,
         coalesce(ap.a_pagar_brl, 0) as a_pagar_brl, coalesce(ap.a_pagar_n, 0) as a_pagar_n,
         coalesce(ap.a_pagar_usd, 0) as a_pagar_usd_estimado,
         coalesce(lib.liberado_brl, 0) as liberado_brl, coalesce(lib.liberado_usd, 0) as liberado_usd
    from base b
    join public.atividades a on a.id = b.atividade_id
    cross join lateral (
      select count(*) filter (where c.status::text <> 'cancelado')::int as n_contratos,
             count(*) filter (where c.status::text in ('vigente','suspenso','aguardando_cobertura'))::int as n_em_execucao,
             string_agg(c.numero || ' (' || c.status::text || ')', ', ' order by c.numero)
               filter (where c.status::text <> 'cancelado') as contratos
        from public.contratos c where c.tdr_id = b.tdr_id
    ) k
    left join lateral (
      select sum(cc.delta_usd) as excedente_usd
        from public.contrato_coberturas cc join public.contratos c on c.id = cc.contrato_id
       where c.tdr_id = b.tdr_id
    ) cob on true
    left join lateral (
      select sum(ef.valor_brl) as pago_brl,
             sum(coalesce(ef.valor_usd_unesco, ef.valor_usd,
                          ef.valor_brl / nullif((select ptax_venda from ptax), 0))) as pago_usd,
             (count(*) filter (where ef.valor_usd_unesco is null and ef.valor_brl <> 0))::int as n_sem_cambio_unesco,
             max(ef.dt_pagamento) as ultimo_pagamento
        from public.execucao_financeira ef join public.contratos c on c.id = ef.contrato_id
       where c.tdr_id = b.tdr_id and ef.situacao = 'pago'
    ) pg on true
    left join lateral (
      select sum(ef.valor_brl) as a_pagar_brl, count(*)::int as a_pagar_n,
             sum(coalesce(ef.valor_usd, ef.valor_brl / nullif((select ptax_venda from ptax), 0))) as a_pagar_usd
        from public.execucao_financeira ef join public.contratos c on c.id = ef.contrato_id
       where c.tdr_id = b.tdr_id and ef.situacao = 'a_pagar'
    ) ap on true
    left join lateral (
      select sum(e.valor_liberado_brl) as liberado_brl, sum(e.valor_liberado_usd) as liberado_usd
        from public.contrato_encerramentos e
       where e.status = 'ativo'
         and (e.tdr_id = b.tdr_id
              or e.contrato_id in (select c.id from public.contratos c where c.tdr_id = b.tdr_id))
    ) lib on true
)
select cal.*,
       round(cal.tdr_usd + cal.excedente_usd, 2) as compromisso_usd,
       case when cal.n_em_execucao > 0 then 'em_execucao'
            when cal.a_pagar_n > 0 then 'aguardando_pagamento'
            else 'fechado' end as situacao,
       case when cal.n_em_execucao > 0 then null
            else round(cal.tdr_usd + cal.excedente_usd - cal.pago_usd - cal.liberado_usd, 2) end as variacao_usd,
       case when cal.n_em_execucao > 0 then null
            else round(cal.tdr_usd + cal.excedente_usd - cal.pago_usd - cal.liberado_usd - cal.a_pagar_usd_estimado, 2)
       end as variacao_prevista_usd,
       (cal.n_sem_cambio_unesco > 0 or cal.a_pagar_n > 0) as estimada
  from cal;

comment on view public.vw_tdr_variacao_cambial is
  'Variação cambial por TDR com contrato (B1, só leitura): compromisso US$ − pago US$ − liberado US$. Lida pela tela por fn_tdr_variacao_cambial().';

-- A view lê lançamentos e contratos: quem não enxerga o Financeiro veria "pago = 0" e uma variação errada.
-- Por isso o cliente não lê a view; lê a função, que confere a permissão.
revoke all on public.vw_tdr_variacao_cambial from public, anon, authenticated;

create or replace function public.fn_tdr_variacao_cambial()
returns setof public.vw_tdr_variacao_cambial
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (coalesce(fn_perfil_atual() = 'super_admin', false)
          or coalesce(tem_permissao('relatorios_orcamento'), false)) then
    raise exception 'VARIACAO_SEM_PERMISSAO: a variação cambial fica no grupo Orçamento dos Relatórios.' using errcode = '42501';
  end if;
  return query select * from public.vw_tdr_variacao_cambial v order by v.atividade_codigo, v.tdr_numero;
end $$;

revoke execute on function public.fn_tdr_variacao_cambial() from public, anon;
grant execute on function public.fn_tdr_variacao_cambial() to authenticated;

-- Auditor do orçamento: dois itens novos no fim (o resto da função não muda).
create or replace function public.fn_auditoria_orcamento()
 returns table(severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
 language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_ptax date;
begin
  return query
  select 'critico'::text,
         ('Orçamento: conferência do razão falhou (' || c.verificacao || ')')::text,
         ('Verificação "' || c.verificacao || '"' || coalesce(' na atividade ' || c.atividade_codigo, '')
           || ': esperado ' || coalesce(c.esperado::text, '—') || ', encontrado ' || coalesce(c.encontrado::text, '—')
           || coalesce(' (' || c.observacao || ')', '') || '.')::text,
         'Invariante do razão orçamentário violada: investigar antes de qualquer novo remanejamento. Ver fn_conferir_orcamento().'::text,
         'atividades'::text, a.id, ('Atividade ' || coalesce(c.atividade_codigo, 'global'))::text
    from public.fn_conferir_orcamento() c
    left join public.atividades a on a.codigo = c.atividade_codigo
   where not c.ok and c.verificacao not like 'info_%'
   limit 20;

  return query
  select 'critico'::text, ('Orçamento: remanejamento ' || v.numero || ' não fecha no razão')::text,
         ('Destinos US$ ' || v.destinos_usd || ', lançado a crédito US$ ' || v.recebido_usd
           || ', a débito US$ ' || v.cedido_usd || '.')::text,
         'Os três valores devem ser iguais. Conferir lançamentos do pedido em orcamento_fontes.'::text,
         'remanejamentos'::text, v.id, ('Remanejamento ' || v.numero)::text
    from public.vw_rem_conferencia v
   where v.destinos_usd <> v.recebido_usd or v.recebido_usd <> v.cedido_usd;

  return query
  select (case when now() - min(cc.criado_em) > interval '15 days' then 'alto' else 'medio' end)::text,
         ('Orçamento: contrato ' || c.numero || ' travado aguardando cobertura há '
           || extract(day from now() - min(cc.criado_em))::int || ' dia(s)')::text,
         ('O valor acima do TDR não coube no saldo livre da atividade ' || a.codigo || '. Falta cobrir US$ '
           || sum(cc.deficit_usd) || '. Sem produtos nem pagamentos até a cobertura.')::text,
         'Pedir cobertura em Remanejamento › Saldos (botão "Pedir cobertura"), reduzir o valor do contrato ou cancelá-lo.'::text,
         'contratos'::text, c.id, ('Contrato ' || c.numero)::text
    from public.contratos c
    join public.contrato_coberturas cc on cc.contrato_id = c.id and cc.situacao = 'aguardando'
    join public.atividades a on a.id = cc.atividade_id
   where c.status = 'aguardando_cobertura'
   group by c.id, c.numero, a.codigo;

  return query
  select (case when now() - h.ultimo > interval '20 days' then 'alto' else 'medio' end)::text,
         ('Orçamento: remanejamento ' || r.numero || ' parado na etapa ' || r.etapa_atual || ' há '
           || extract(day from now() - h.ultimo)::int || ' dia(s)')::text,
         ('O pedido está em aprovação e ninguém assinou, devolveu ou recusou desde '
           || to_char(h.ultimo at time zone 'America/Rio_Branco', 'DD/MM/YYYY') || '. Enquanto tramita, reserva o saldo das fontes de origem.')::text,
         'Cobrar o signatário da etapa atual (fila "Aguardando minha análise") ou cancelar o pedido se não for mais necessário.'::text,
         'remanejamentos'::text, r.id, ('Remanejamento ' || r.numero)::text
    from public.remanejamentos r
    cross join lateral (select max(x.criado_em) as ultimo from public.remanejamento_historico x
                         where x.remanejamento_id = r.id) h
   where r.status = 'em_aprovacao' and now() - h.ultimo > interval '7 days';

  return query
  select (case when exists (select 1 from public.remanejamentos where status in ('rascunho','em_aprovacao'))
               then 'alto' else 'medio' end)::text,
         ('Orçamento: cargo "' || g.nome || '" sem titular designado')::text,
         ('A cadeia de remanejamento é nominal e sem substituto: sem titular do cargo "' || g.nome
           || '", nenhum pedido passa dessa etapa.')::text,
         'Super admin designa o titular em Remanejamento › Signatários, com o ato de designação.'::text,
         'rem_cargos'::text, null::uuid, g.nome::text
    from public.rem_cargos g
   where fn_rem_titular(g.codigo) is null;

  select max(data) into v_ptax from public.cotacoes_ptax;
  if v_ptax is null or fn_hoje_acre() - v_ptax > 5 then
    return query select 'alto'::text,
      'Orçamento: cotação PTAX desatualizada'::text,
      ('Última PTAX gravada: ' || coalesce(to_char(v_ptax, 'DD/MM/YYYY'), 'nenhuma')
        || '. Com mais de 7 dias, cadastro de contrato acima do TDR passa a ser recusado (COTACAO_DESATUALIZADA).')::text,
      'Verificar o cron cotacao-ptax-diaria e a Edge Function cotacao-ptax (logs).'::text,
      'cotacoes_ptax'::text, null::uuid, 'PTAX'::text;
  end if;

  return query
  select 'medio'::text,
         ('Orçamento: ' || count(*) || ' e-mail(s) de remanejamento sem envio após 3 tentativas')::text,
         ('Último erro: ' || coalesce(max(n.ultimo_erro), '—'))::text,
         'Conferir as credenciais Gmail da Edge Function assinar-remanejamento; o sino segue avisando.'::text,
         'remanejamento_notificacoes'::text, null::uuid, 'Fila de e-mails'::text
    from public.remanejamento_notificacoes n
   where n.enviado_em is null and n.tentativas >= 3
  having count(*) > 0;

  return query
  select 'info'::text,
         ('Orçamento: atividade ' || o.codigo || ' com saldo livre negativo')::text,
         ('Débitos superam créditos em US$ ' || (o.reservado_usd - o.saldo_usd) || ' (inclui reservas de remanejamento). '
           || 'Novos TDRs são recusados e contratos acima do TDR ficam travados até cobertura.')::text,
         'Avaliar remanejamento de outra atividade ou redução de TDR.'::text,
         'atividades'::text, o.atividade_id, ('Atividade ' || o.codigo)::text
    from public.vw_orcamento_atividade o
   where o.saldo_usd - o.reservado_usd < 0;

  return query
  select 'baixo'::text, ('Orçamento: TDR ' || t.numero || ' sem valor em US$')::text,
         ('O TDR conta como zero no débito da atividade ' || a.codigo || ' e impede remanejar a partir dela.')::text,
         'Informar o valor em US$ do TDR.'::text,
         'tdrs'::text, t.id, ('TDR ' || t.numero)::text
    from public.tdrs t join public.atividades a on a.id = t.atividade_id
   where t.status <> 'cancelado' and t.valor_usd is null;

  return query
  select 'alto'::text,
         ('Orçamento: rescisão do contrato ' || r.numero || ' sem lançamento da indenização')::text,
         ('O distrato prevê indenização de R$ ' || r.indenizacao_brl || ' ao contratado, mas o lançamento no Financeiro '
           || case when r.indenizacao_lancamento_id is null then 'não existe' else 'foi cancelado' end || '.')::text,
         'Lançar (ou reativar) a indenização a pagar ligada ao contrato no Financeiro.'::text,
         'contratos'::text, r.contrato_id, ('Contrato ' || r.numero)::text
    from public.vw_contrato_rescisoes r
   where r.forma = 'distrato' and r.indenizacao_brl > 0
     and (r.indenizacao_lancamento_id is null or r.indenizacao_situacao = 'cancelado');

  return query
  select 'medio'::text,
         ('Orçamento: rescisão do contrato ' || r.numero || ' não fecha')::text,
         ('Valor do contrato R$ ' || r.valor_total_brl || ' ≠ pago R$ ' || r.pago_brl || ' + indenização R$ '
           || r.indenizacao_brl || ' + liberado à atividade R$ ' || r.liberado_brl || ' (diferença R$ ' || r.diferenca_brl || ').')::text,
         'Conferir produtos pagos, o lançamento da indenização e a liberação de saldo do contrato (vw_contrato_rescisoes).'::text,
         'contratos'::text, r.contrato_id, ('Contrato ' || r.numero)::text
    from public.vw_contrato_rescisoes r
   where abs(r.diferenca_brl) > 0.01;

  -- Novo (B1): variação cambial de TDR fechado que ainda não entrou no saldo. Médio quando, somadas as variações
  -- negativas da atividade, o saldo livre ficaria negativo.
  return query
  with v as (
    select x.*, sum(least(x.variacao_usd, 0)) over (partition by x.atividade_id) as neg_atividade
      from public.vw_tdr_variacao_cambial x
     where x.situacao = 'fechado' and abs(x.variacao_usd) >= 1
  )
  select (case when s.saldo_livre_usd + v.neg_atividade < 0 then 'medio' else 'info' end)::text,
         ('Orçamento: variação cambial do TDR ' || v.tdr_numero || ' fora do saldo')::text,
         ('O TDR reservou US$ ' || v.compromisso_usd || '; foram pagos US$ ' || round(v.pago_usd, 2)
           || ' e liberados US$ ' || round(v.liberado_usd, 2) || '. '
           || case when v.variacao_usd < 0
                   then 'O projeto gastou US$ ' || abs(v.variacao_usd) || ' a mais do que o TDR reservou, e o saldo livre da atividade '
                        || v.atividade_codigo || ' ainda conta esse dinheiro como disponível.'
                   else 'Sobram US$ ' || v.variacao_usd || ' presos no TDR, que o saldo livre da atividade '
                        || v.atividade_codigo || ' ainda não mostra.' end
           || case when v.n_sem_cambio_unesco > 0
                   then ' ' || v.n_sem_cambio_unesco || ' pagamento(s) sem o câmbio da UNESCO: a conta é aproximada.' else '' end)::text,
         'Conferir no relatório Or5 (Variação cambial dos TDRs). O ajuste no saldo será lançado pela regra da variação cambial.'::text,
         'tdrs'::text, v.tdr_id, ('TDR ' || v.tdr_numero)::text
    from v join public.vw_saldo_atividade s on s.id = v.atividade_id;

  -- Novo (B1): pagamento de contrato sem o câmbio da UNESCO (a variação do TDR fica aproximada e não pode ser lançada).
  return query
  select 'baixo'::text,
         ('Orçamento: pagamento sem câmbio da UNESCO no contrato ' || c.numero)::text,
         ('Pagamento de R$ ' || ef.valor_brl || coalesce(' em ' || to_char(ef.dt_pagamento, 'DD/MM/YYYY'), '')
           || ' sem o câmbio da UNESCO; o US$ usado é o estimado (US$ ' || coalesce(ef.valor_usd::text, '—') || ').')::text,
         'Registrar no Financeiro o câmbio da UNESCO desse pagamento (comprovante da UNESCO).'::text,
         'execucao_financeira'::text, ef.id, ('Contrato ' || c.numero)::text
    from public.execucao_financeira ef join public.contratos c on c.id = ef.contrato_id
   where ef.situacao = 'pago' and ef.valor_usd_unesco is null and ef.valor_brl <> 0;
end $function$;
