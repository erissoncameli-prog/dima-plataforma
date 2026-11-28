-- TDR · Fase 4 (docs/tdr/plano-construcao.md, 29/11/2026): regras do auditor para o documento do TDR e leitura pela IA.
--
--   · fn_auditoria_tdr_documento() (só service_role), chamada pelo agente "TDR (documento)" do auditor-ia; grava no domínio
--     tdr_contrato com título "TDR (documento): …". Regra nova do documento do TDR entra aqui, não no TypeScript.
--   · analisar-tdr e sugerir-correcoes-tdr passam a ler o texto da revisão vigente (tdr_doc_revisoes) com service_role.

create or replace function public.fn_auditoria_tdr_documento()
returns table(severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
language sql stable security definer set search_path = public as $$
  -- 1. na UNESCO sem o marco do texto enviado (o envio pela plataforma sempre grava o marco)
  select 'alto', 'TDR (documento): na UNESCO sem o texto marcado — ' || t.numero,
         'O TDR ' || t.numero || ' está em revisão na UNESCO, mas o documento não tem o marco do envio (revisão e SHA-256 do texto enviado). '
           || 'A fase mudou por fora do fluxo ou antes da ferramenta, e não dá para provar qual texto foi à UNESCO.',
         'Confira com a coordenação qual versão foi enviada. Se for preciso, devolva o TDR para correção e envie de novo pelo botão do TDR.',
         'tdrs', t.id, t.numero
    from tdrs t
   where t.status::text in ('em_revisao_unesco','enviado_unesco')
     and exists (select 1 from tdr_doc_revisoes r where r.tdr_id = t.id)
     and exists (select 1 from tdr_doc_eventos e where e.tdr_id = t.id and e.tipo = 'fase')
     and not exists (select 1 from tdr_doc_eventos e where e.tdr_id = t.id and e.tipo = 'fase' and coalesce((e.detalhes->>'marco')::boolean, false)
                       and e.detalhes->>'para' in ('em_revisao_unesco','enviado_unesco'))
  union all
  -- 1b. enviados à UNESCO antes da ferramenta (sem nenhum evento de fase): só registro, numa linha
  select 'info', 'TDR (documento): ' || count(*) || ' TDR(s) na UNESCO enviados antes do registro do texto',
         'Estes TDRs foram à UNESCO antes de 29/11/2026, quando o envio passou a marcar a revisão e o SHA-256 do texto: '
           || string_agg(t.numero, ', ' order by t.numero) || '.',
         'Nada a fazer agora. No retorno da UNESCO, registre o arquivo pela aba Documento ("Registrar retorno da UNESCO").',
         'tdrs', null::uuid, 'TDRs na UNESCO'
    from tdrs t
   where t.status::text in ('em_revisao_unesco','enviado_unesco')
     and exists (select 1 from tdr_doc_revisoes r where r.tdr_id = t.id)
     and not exists (select 1 from tdr_doc_eventos e where e.tdr_id = t.id and e.tipo = 'fase')
  having count(*) > 0
  union all
  -- 2. arquivo do documento sem SHA-256 (o legado da carga não conta: o banco não lê o arquivo)
  select 'medio', 'TDR (documento): arquivo sem SHA-256 — ' || t.numero,
         count(*) || ' arquivo(s) do TDR ' || t.numero || ' foram registrados sem o SHA-256 (não dá para provar que é o mesmo arquivo depois).',
         'Envie o arquivo de novo pela plataforma (o navegador calcula o SHA-256) ou registre o motivo na aba Documento.',
         'tdrs', t.id, t.numero
    from tdr_doc_arquivos a join tdrs t on t.id = a.tdr_id
   where a.tipo in ('arquivo_tdr','upload','unesco') and coalesce(a.sha256, '') = ''
   group by t.id, t.numero
  union all
  -- 3. proposta pendente há mais de 15 dias
  select 'medio', 'TDR (documento): proposta parada há mais de 15 dias — ' || t.numero,
         count(*) || ' proposta(s) de alteração do TDR ' || t.numero || ' aguardam decisão; a mais antiga é de '
           || to_char(min(p.criado_em) at time zone 'America/Rio_Branco', 'DD/MM/YYYY') || '. Com proposta pendente o TDR não vai à UNESCO nem é aprovado.',
         'Quem decide nesta fase (elaboradora, responsável da atividade ou coordenação) aceita ou recusa na aba Documento.',
         'tdrs', t.id, t.numero
    from tdr_doc_propostas p join tdrs t on t.id = p.tdr_id
   where p.status = 'pendente' and p.criado_em < now() - interval '15 days' and t.status::text <> 'cancelado'
   group by t.id, t.numero
  union all
  -- 4. comentário em aberto há mais de 30 dias
  select 'baixo', 'TDR (documento): comentário sem resposta há mais de 30 dias — ' || t.numero,
         count(*) || ' comentário(s) do TDR ' || t.numero || ' estão em aberto desde '
           || to_char(min(c.criado_em) at time zone 'America/Rio_Branco', 'DD/MM/YYYY') || '.',
         'Responda ou marque como resolvido na aba Documento.',
         'tdrs', t.id, t.numero
    from tdr_doc_comentarios c join tdrs t on t.id = c.tdr_id
   where c.pai_id is null and c.resolvido_em is null and c.criado_em < now() - interval '30 days'
     and t.status::text not in ('cancelado','contratado')
   group by t.id, t.numero
  union all
  -- 5. depois de submetido, com pendência no modelo oficial (uma proposta aceita na avaliação pode abrir pendência)
  select 'medio', 'TDR (documento): pendência no modelo oficial — ' || t.numero,
         'O TDR ' || t.numero || ' já passou da elaboração e tem ' || jsonb_array_length(c.lista) || ' pendência(s) no modelo: '
           || (select string_agg(coalesce(x->>'numero' || ' ', '') || coalesce(x->>'titulo', '') || ' — ' || (x->>'msg'), '; ')
                 from (select x from jsonb_array_elements(c.lista) x limit 3) q) || '. Ele não vai à UNESCO nem é aprovado assim.',
         'Corrija na aba Documento (proposta aceita pela coordenação) ou devolva o TDR para correção.',
         'tdrs', t.id, t.numero
    from tdrs t, lateral (select public.fn_tdr_doc_conferir(t.id) as lista) c
   where coalesce(t.doc_modelo, 'provisorio') <> 'provisorio'
     and t.status::text in ('submetido','em_avaliacao','em_revisao_unesco','enviado_unesco')
     and jsonb_array_length(c.lista) > 0
  union all
  -- 6. em elaboração ainda no modelo provisório (uma linha)
  select 'info', 'TDR (documento): ' || count(*) || ' TDR(s) em elaboração ainda no modelo provisório',
         'Estes TDRs ainda usam os campos antigos: ' || string_agg(t.numero, ', ' order by t.numero)
           || '. No modelo oficial eles ganham as seções numeradas, os quadros e a conferência automática.',
         'Na aba Documento, quem elabora ou a coordenação clica em "Passar para o modelo oficial".',
         'tdrs', null::uuid, 'TDRs no modelo provisório'
    from tdrs t
   where coalesce(t.doc_modelo, 'provisorio') = 'provisorio' and t.status::text in ('rascunho','pendente_correcao','ajustes')
     and exists (select 1 from tdr_doc_revisoes r where r.tdr_id = t.id)
  having count(*) > 0
$$;
revoke execute on function public.fn_auditoria_tdr_documento() from public, anon, authenticated;
grant execute on function public.fn_auditoria_tdr_documento() to service_role;
