-- Leitura da entrega: sempre da versão entregue e, na reentrega, contra a devolução (pedido do dono, 08/12/2026)
-- Caso que motivou: Produto 2 do contrato 4500571726 (2ª entrega depois de devolvida). A leitura saiu, mas dependia do
-- navegador de quem enviou, reaproveitava leitura velha se o arquivo mudasse e não sabia o que a devolução tinha pedido.
--
-- 1. Cada leitura guarda a CHAVE dos arquivos que leu (fn_entrega_arquivos_chave = md5 dos endereços da entrega).
--    Arquivo novo, trocado ou retirado ⇒ a leitura deixa de estar "em dia" (fn_parecer_em_dia).
-- 2. Rotina do banco (cron aderencia-leituras, a cada minuto): entrega em avaliação, com ficha confirmada ou contribuição
--    à Matriz, arquivos parados há 90 s e sem leitura em dia ⇒ pedido na fila (aderencia_calibracao_fila, calibracao=false,
--    opcoes.auto). Até 3 tentativas automáticas para os mesmos arquivos, 10 min depois de um erro. A Edge Function lê
--    um item por chamada. O pedido do navegador depois do envio continua (é só mais rápido).
-- 3. Reentrega: a leitura recebe o despacho da devolução anterior, os itens que a leitura anterior apontou e a justificativa
--    do envio; grava em entrega_pareceres.devolucao (pontos corrigido|parcial|nao_corrigido|humano, justificativa conferida,
--    mudanças por página). paginas_assinatura = MinHash curto de cada página, para a próxima reentrega comparar.
-- 4. Quem vê: fn_parecer_entrega (ver_parecer) — o fornecedor não vê a leitura nem o quadro da devolução.

alter table public.entrega_pareceres add column if not exists arquivos_chave text;
alter table public.entrega_pareceres add column if not exists devolucao jsonb;
alter table public.entrega_pareceres add column if not exists paginas_assinatura jsonb;
comment on column public.entrega_pareceres.arquivos_chave is 'md5 dos endereços dos arquivos lidos (fn_entrega_arquivos_chave no início da leitura). Diferente da atual = leitura desatualizada.';
comment on column public.entrega_pareceres.devolucao is 'Reentrega: pontos da devolução anterior conferidos no arquivo novo, justificativa conferida e mudanças por página.';
comment on column public.entrega_pareceres.paginas_assinatura is 'MinHash curto (32) por página de cada arquivo lido, para comparar com a próxima reentrega. Não guarda texto.';

-- ── Chave dos arquivos da entrega (mesma lista que a Edge Function lê) ────────────────────────────────────
create or replace function public.fn_entrega_arquivos_chave(p_entrega uuid)
returns text language sql stable security definer set search_path = public as $$
  select md5(string_agg(u, '|' order by u))
    from (select e.arquivo_url u from contratos_produtos_entregas e where e.id = p_entrega and coalesce(e.arquivo_url, '') <> ''
          union
          select d.arquivo_url from entrega_documentos d where d.entrega_id = p_entrega and coalesce(d.arquivo_url, '') <> '') x
$$;
revoke execute on function public.fn_entrega_arquivos_chave(uuid) from public, anon, authenticated;
grant execute on function public.fn_entrega_arquivos_chave(uuid) to service_role;

-- ── A leitura é dos arquivos que a entrega tem hoje? ──────────────────────────────────────────────────────
-- Leitura antiga (sem chave): em dia se todo arquivo atual aparece entre os lidos ou não lidos (pelo nome).
create or replace function public.fn_parecer_em_dia(p_parecer uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare p record; v_nomes text[];
begin
  select x.entrega_id, x.arquivos_chave, x.lidos, x.nao_lidos into p from entrega_pareceres x where x.id = p_parecer;
  if p.entrega_id is null then return false; end if;
  if p.arquivos_chave is not null then
    return p.arquivos_chave is not distinct from public.fn_entrega_arquivos_chave(p.entrega_id);
  end if;
  select coalesce(array_agg(j->>'nome'), '{}') into v_nomes
    from jsonb_array_elements(coalesce(p.lidos, '[]'::jsonb) || coalesce(p.nao_lidos, '[]'::jsonb)) j;
  return not exists (
    select 1 from (
      select coalesce(e.arquivo_nome, 'Arquivo da entrega') n from contratos_produtos_entregas e
       where e.id = p.entrega_id and coalesce(e.arquivo_url, '') <> ''
      union all
      select coalesce(d.arquivo_nome, d.tipo_documento, 'Documento') from entrega_documentos d
       where d.entrega_id = p.entrega_id and coalesce(d.arquivo_url, '') <> '') a
     where not (a.n = any (v_nomes)));
end $$;
revoke execute on function public.fn_parecer_em_dia(uuid) from public, anon, authenticated;
grant execute on function public.fn_parecer_em_dia(uuid) to service_role;

-- ── Gravar a leitura (agora com a chave, a devolução e a assinatura das páginas) ─────────────────────────
create or replace function public.fn_parecer_registrar(p_entrega uuid, p_ficha uuid, p_dados jsonb, p_calibracao boolean, p_usuario uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_custo numeric; pr record;
begin
  if not exists (select 1 from contratos_produtos_entregas where id = p_entrega) then raise exception 'PARECER: entrega não encontrada.'; end if;
  select * into pr from public.fn_ia_preco(coalesce(p_dados->>'modelo', ''));
  v_custo := round((coalesce((p_dados->>'tokens_entrada')::numeric, 0) * pr.entrada + coalesce((p_dados->>'tokens_saida')::numeric, 0) * pr.saida) / 1000000, 4);
  perform set_config('dima.aderencia', 'rpc', true);
  update entrega_pareceres set ativo = false, inativado_em = now() where entrega_id = p_entrega and ativo and calibracao = coalesce(p_calibracao, false);
  insert into entrega_pareceres (entrega_id, ficha_id, situacao, calibracao, itens, objeto, identificacao, resumo, pontos_atencao,
      verificacoes, lidos, nao_lidos, erro, modelo, tokens_entrada, tokens_saida, custo_usd, solicitado_por, matriz,
      arquivos_chave, devolucao, paginas_assinatura)
  values (p_entrega, p_ficha, coalesce(p_dados->>'situacao', 'concluido'), coalesce(p_calibracao, false),
      coalesce(p_dados->'itens', '[]'::jsonb), p_dados->'objeto', p_dados->'identificacao', p_dados->>'resumo',
      coalesce(p_dados->'pontos_atencao', '[]'::jsonb), coalesce(p_dados->'verificacoes', '[]'::jsonb),
      coalesce(p_dados->'lidos', '[]'::jsonb), coalesce(p_dados->'nao_lidos', '[]'::jsonb), p_dados->>'erro',
      p_dados->>'modelo', (p_dados->>'tokens_entrada')::int, (p_dados->>'tokens_saida')::int,
      case when p_dados->>'modelo' is not null then v_custo end, p_usuario, p_dados->'matriz',
      nullif(p_dados->>'arquivos_chave', ''), p_dados->'devolucao', p_dados->'paginas_assinatura')
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.fn_parecer_registrar(uuid, uuid, jsonb, boolean, uuid) from public, anon, authenticated;
grant execute on function public.fn_parecer_registrar(uuid, uuid, jsonb, boolean, uuid) to service_role;

-- ── Rotina: põe na fila a leitura que falta (chamada pelo cron; devolve quantas chamadas fazer, até 3) ──────
create or replace function public.fn_aderencia_rotina()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  -- leitura que parou no meio (limite de processamento da função) vira erro e pode ser tentada de novo
  update aderencia_calibracao_fila set situacao = 'erro', processado_em = now(),
         resultado = jsonb_build_object('erro', 'a leitura parou no meio (limite de processamento da função)')
   where situacao = 'processando' and iniciado_em < now() - interval '5 minutes';
  insert into aderencia_calibracao_fila (tipo, alvo_id, produto_id, calibracao, solicitado_por, opcoes)
  select 'parecer', e.id, e.produto_id, false, null, jsonb_build_object('auto', true, 'chave', ch.chave)
    from contratos_produtos_entregas e
    cross join lateral (select public.fn_entrega_arquivos_chave(e.id) chave) ch
   where e.situacao = 'em_analise' and ch.chave is not null
     and (exists (select 1 from produto_fichas f where f.produto_id = e.produto_id and f.situacao = 'confirmada')
          or exists (select 1 from produto_matriz_contribuicao m where m.produto_id = e.id and m.status <> 'cancelado'))
     -- arquivos parados há 90 s (a entrega e os documentos são gravados um a um pela tela)
     and greatest(e.criado_em, coalesce((select max(d.inserido_em) from entrega_documentos d where d.entrega_id = e.id), e.criado_em))
         < now() - interval '90 seconds'
     and not exists (select 1 from entrega_pareceres p where p.entrega_id = e.id and p.ativo and not p.calibracao
                      and p.situacao = 'concluido' and public.fn_parecer_em_dia(p.id))
     and not exists (select 1 from aderencia_calibracao_fila q where q.alvo_id = e.id and q.tipo = 'parecer' and not q.calibracao
                      and q.situacao in ('pendente', 'processando'))
     and not exists (select 1 from aderencia_calibracao_fila q where q.alvo_id = e.id and q.tipo = 'parecer' and not q.calibracao
                      and q.situacao = 'erro' and q.processado_em > now() - interval '10 minutes')
     and (select count(*) from aderencia_calibracao_fila q where q.alvo_id = e.id and q.tipo = 'parecer' and not q.calibracao
           and q.opcoes->>'chave' = ch.chave) < 3;
  select count(*) into n from aderencia_calibracao_fila where situacao = 'pendente' and not calibracao;
  return least(n, 3);
end $$;
revoke execute on function public.fn_aderencia_rotina() from public, anon, authenticated;

-- ── Fila: não pega pedido de uma entrega que já está sendo lida (evita duas leituras iguais ao mesmo tempo) ──
create or replace function public.fn_aderencia_fila_pegar()
returns setof public.aderencia_calibracao_fila
language plpgsql security definer set search_path = public as $$
begin
  update aderencia_calibracao_fila set situacao = 'erro', processado_em = now(),
         resultado = jsonb_build_object('erro', 'a leitura parou no meio (limite de processamento da função)')
   where situacao = 'processando' and iniciado_em < now() - interval '5 minutes';
  return query
  update aderencia_calibracao_fila f set situacao = 'processando', iniciado_em = now()
   where f.id = (select q.id from aderencia_calibracao_fila q where q.situacao = 'pendente'
                    and (q.calibracao or not exists (select 1 from aderencia_calibracao_fila o where o.alvo_id = q.alvo_id
                          and o.tipo = q.tipo and not o.calibracao and o.situacao = 'processando'))
                  order by case when q.calibracao then 1 else 0 end, case q.tipo when 'impressoes' then 0 when 'ficha' then 1 else 2 end, q.criado_em
                  limit 1 for update skip locked)
  returning f.*;
end $$;
revoke execute on function public.fn_aderencia_fila_pegar() from public, anon, authenticated;
grant execute on function public.fn_aderencia_fila_pegar() to service_role;

-- ── Acompanhar uma leitura: a própria pessoa, ou a automática (sem quem pediu) para quem pode pedir leitura ──
create or replace function public.fn_aderencia_tarefa(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('situacao', f.situacao, 'tipo', f.tipo, 'resultado', f.resultado, 'criado_em', f.criado_em, 'processado_em', f.processado_em)
    from aderencia_calibracao_fila f
   where f.id = p_id and auth.uid() is not null
     and (f.solicitado_por = auth.uid()
          or (f.tipo = 'parecer' and not f.calibracao and coalesce((public.fn_aderencia_permissoes(
                (select e.contrato_id from contratos_produtos_entregas e where e.id = f.alvo_id))->>'gerar_parecer')::boolean, false)))
$$;
revoke execute on function public.fn_aderencia_tarefa(uuid) from public, anon;
grant execute on function public.fn_aderencia_tarefa(uuid) to authenticated;

-- ── Leitura para a tela: + em dia, leitura na fila e o quadro da devolução (fornecedor continua sem acesso) ──
create or replace function public.fn_parecer_entrega(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_e record; v_perm jsonb; v_par public.entrega_pareceres; v_f public.produto_fichas; v_fila record;
begin
  select e.id, e.contrato_id, e.produto_id, e.situacao into v_e from contratos_produtos_entregas e where e.id = p_entrega;
  if v_e.id is null then raise exception 'PARECER: entrega não encontrada.'; end if;
  v_perm := public.fn_aderencia_permissoes(v_e.contrato_id);
  if not coalesce((v_perm->>'ver_parecer')::boolean, false) then raise exception 'PARECER: sem acesso ao parecer desta entrega.'; end if;
  select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and not calibracao;
  if v_par.id is null then select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and calibracao; end if;
  if v_par.ficha_id is not null then select * into v_f from produto_fichas where id = v_par.ficha_id; end if;
  select q.id, q.situacao, q.criado_em, coalesce((q.opcoes->>'auto')::boolean, false) auto into v_fila
    from aderencia_calibracao_fila q where q.alvo_id = p_entrega and q.tipo = 'parecer' and not q.calibracao
     and q.situacao in ('pendente', 'processando') order by q.criado_em desc limit 1;
  return jsonb_build_object(
    'permissoes', v_perm,
    'entrega', jsonb_build_object('id', v_e.id, 'situacao', v_e.situacao),
    'ficha_vigente', (select jsonb_build_object('id', f.id, 'versao', f.versao) from produto_fichas f where f.produto_id = v_e.produto_id and f.situacao = 'confirmada'),
    'tem_matriz', exists (select 1 from produto_matriz_contribuicao m where m.produto_id = p_entrega and m.status <> 'cancelado'),
    'leitura_fila', case when v_fila.id is null then null else jsonb_build_object('id', v_fila.id, 'situacao', v_fila.situacao, 'criado_em', v_fila.criado_em, 'auto', v_fila.auto) end,
    'parecer', case when v_par.id is null then null else jsonb_build_object(
      'id', v_par.id, 'situacao', v_par.situacao, 'calibracao', v_par.calibracao, 'itens', v_par.itens, 'objeto', v_par.objeto,
      'identificacao', v_par.identificacao, 'resumo', v_par.resumo, 'pontos_atencao', v_par.pontos_atencao,
      'verificacoes', v_par.verificacoes, 'lidos', v_par.lidos, 'nao_lidos', v_par.nao_lidos, 'erro', v_par.erro,
      'modelo', v_par.modelo, 'custo_usd', v_par.custo_usd, 'criado_em', v_par.criado_em, 'matriz', v_par.matriz,
      'devolucao', v_par.devolucao, 'em_dia', public.fn_parecer_em_dia(v_par.id),
      'solicitado_por', (select nome_completo from usuarios where id = v_par.solicitado_por),
      'ficha', case when v_f.id is null then null else jsonb_build_object('id', v_f.id, 'versao', v_f.versao, 'situacao', v_f.situacao, 'titulo', v_f.titulo) end) end,
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('item_id', a.item_id, 'concorda', a.concorda, 'nota', a.nota,
         'por', (select nome_completo from usuarios where id = a.avaliado_por), 'em', a.criado_em))
       from (select distinct on (item_id) * from entrega_parecer_avaliacoes where parecer_id = v_par.id order by item_id, criado_em desc) a), '[]'::jsonb),
    'triagem', (select jsonb_build_object('avisos', t.avisos, 'justificativa', t.justificativa, 'n_fortes', t.n_fortes, 'n_avisos', t.n_avisos,
         'por', (select nome_completo from usuarios where id = t.criado_por), 'em', t.criado_em)
       from entrega_triagens t where t.entrega_id = p_entrega order by t.criado_em desc limit 1));
end $$;
revoke execute on function public.fn_parecer_entrega(uuid) from public, anon;
grant execute on function public.fn_parecer_entrega(uuid) to authenticated;

-- ── Auditor: entrega em avaliação sem leitura em dia há mais de 1 hora (antes: 2 dias, sem olhar os arquivos) ──
create or replace function public.fn_auditoria_aderencia()
returns table(severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
language sql stable security definer set search_path = public as $$
  select 'alto', 'Aderência: arquivo idêntico em produtos diferentes',
    format('O arquivo "%s" do Produto %s (contrato %s, entrega %s) é idêntico ao do Produto %s (entrega %s).',
      i.arquivo_nome, cp.numero_produto, c.numero, e.numero_entrega, cp2.numero_produto, e2.numero_entrega),
    'Conferir se o mesmo relatório foi entregue duas vezes; se sim, devolver a entrega mais nova.',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from entrega_impressoes i
  join entrega_impressoes j on j.sha256 = i.sha256 and j.entrega_id <> i.entrega_id
  join contratos_produtos_entregas e on e.id = i.entrega_id
  join contratos_produtos_entregas e2 on e2.id = j.entrega_id
  join contratos_produtos cp on cp.id = e.produto_id
  join contratos_produtos cp2 on cp2.id = e2.produto_id
  join contratos c on c.id = cp.contrato_id
  where i.origem = 'servidor' and j.origem = 'servidor' and e.produto_id <> e2.produto_id
    and e.situacao not in ('devolvida', 'pendente') and e2.situacao not in ('devolvida', 'pendente')
    and (e.criado_em, e.id) > (e2.criado_em, e2.id)
  union all
  select 'medio', 'Aderência: aprovado com item apontado pelo parecer',
    format('A entrega %s do Produto %s (contrato %s) foi aprovada com %s item(ns) obrigatório(s) que o parecer apontou como não atendido(s) ou não encontrado(s), sem nota de discordância de quem avaliou.',
      e.numero_entrega, cp.numero_produto, c.numero, x.n),
    'Quem avaliou registra, no parecer, por que o item está atendido (ou a entrega é revista).',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from contratos_produtos_entregas e
  join entrega_pareceres p on p.entrega_id = e.id and p.ativo and not p.calibracao and p.situacao = 'concluido'
  join contratos_produtos cp on cp.id = e.produto_id
  join contratos c on c.id = cp.contrato_id
  cross join lateral (
    select count(*) n from jsonb_array_elements(p.itens) it
     where it->>'veredito' in ('nao_atende', 'nao_encontrado') and coalesce((it->>'obrigatorio')::boolean, true)
       and not exists (select 1 from entrega_parecer_avaliacoes a where a.parecer_id = p.id and a.item_id = it->>'item_id' and not a.concorda)) x
  where e.situacao in ('em_conferencia', 'aprovada') and x.n > 0
  union all
  select 'baixo', 'Aderência: entrega em avaliação sem ficha do produto',
    format('O contrato %s tem %s produto(s) em avaliação sem ficha confirmada (o que o produto deve conter); a leitura da entrega fica só com as conferências gerais.', c.numero, count(*)),
    'O responsável pela atividade monta e confirma a ficha na janela do produto (Montar com a IA) e pede a leitura de novo.',
    'contratos', c.id, 'Contrato ' || c.numero
  from contratos c join contratos_produtos cp on cp.contrato_id = c.id
  where c.status = 'vigente' and cp.situacao = 'em_analise'
    and not exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
  group by c.id, c.numero
  union all
  select 'info', 'Aderência: produtos ainda sem ficha confirmada',
    format('%s produto(s) ainda a entregar, em %s contrato(s) vigente(s), não têm ficha confirmada.', count(*), count(distinct c.id)),
    'Montar as fichas a partir do TDR e do contrato (a IA propõe; o responsável confirma) antes das próximas entregas.',
    'contratos_produtos', null::uuid, 'Fichas dos produtos'
  from contratos c join contratos_produtos cp on cp.contrato_id = c.id
  where c.status = 'vigente' and cp.situacao in ('pendente', 'devolvido', 'entrega_parcial')
    and not exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
  having count(*) > 0
  union all
  select 'baixo', 'Aderência: avisos da triagem ignorados com frequência',
    format('%s enviou %s entregas nos últimos 90 dias apesar de avisos fortes da leitura dos arquivos (ex.: arquivo que não parece ser o produto).', u.nome_completo, count(*)),
    'Conversar com quem registra as entregas; conferir as justificativas na janela do produto.',
    'usuarios', u.id, u.nome_completo
  from entrega_triagens t join usuarios u on u.id = t.criado_por
  join contratos_produtos_entregas e on e.id = t.entrega_id
  where t.n_fortes > 0 and t.criado_em > now() - interval '90 days'
  group by u.id, u.nome_completo having count(*) >= 3
  union all
  select 'medio', 'Aderência: entrega em avaliação sem parecer',
    case when p.id is null
      then format('A entrega %s do Produto %s (contrato %s) está em avaliação há %s, com ficha confirmada, mas sem leitura concluída (a leitura automática pode ter falhado três vezes).',
        e.numero_entrega, cp.numero_produto, c.numero, to_char(now() - e.criado_em, 'FMDD "dia(s)" FMHH24 "h"'))
      else format('A leitura da entrega %s do Produto %s (contrato %s) é de arquivos que mudaram depois dela, e a nova leitura não terminou.',
        e.numero_entrega, cp.numero_produto, c.numero) end,
    'Abrir a entrega em Produtos e usar "Ler de novo"; se der erro, conferir se o arquivo abre e tem texto.',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from contratos_produtos_entregas e join contratos_produtos cp on cp.id = e.produto_id join contratos c on c.id = cp.contrato_id
  left join entrega_pareceres p on p.entrega_id = e.id and p.ativo and not p.calibracao and p.situacao = 'concluido'
  where e.situacao = 'em_analise'
    and greatest(e.criado_em, coalesce((select max(d.inserido_em) from entrega_documentos d where d.entrega_id = e.id), e.criado_em)) < now() - interval '1 hour'
    and (exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
         or exists (select 1 from produto_matriz_contribuicao m where m.produto_id = e.id and m.status <> 'cancelado'))
    and (p.id is null or not public.fn_parecer_em_dia(p.id))
  union all
  select 'info', 'Aderência: fichas propostas aguardando confirmação',
    format('%s ficha(s) proposta(s) pela IA aguardam confirmação há mais de 15 dias.', count(*)),
    'O responsável pela atividade revisa e confirma (ou corrige) cada ficha.',
    'produto_fichas', null::uuid, 'Fichas dos produtos'
  from produto_fichas f
  where f.situacao = 'proposta' and f.origem in ('ia', 'modelo_tdr', 'calibracao') and f.criado_em < now() - interval '15 days'
    and not exists (select 1 from produto_fichas g where g.produto_id = f.produto_id and g.situacao = 'confirmada')
  having count(*) > 0
$$;
revoke execute on function public.fn_auditoria_aderencia() from public, anon, authenticated;
grant execute on function public.fn_auditoria_aderencia() to service_role;
-- O cron (aderencia-leituras) está em 20261226_aderencia_reentrega_b_cron.sql: ligado depois de publicar a Edge Function nova.
