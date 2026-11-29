-- Auditor da leitura da entrega: "sem ficha" vira um aviso por contrato só quando há produto em avaliação,
-- e uma linha única (info) com a adoção das fichas. Substitui fn_auditoria_aderencia da migração 20261201_produto_aderencia.
create or replace function public.fn_auditoria_aderencia()
returns table (severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
language sql stable security definer set search_path = public as $$
  -- 1. arquivo idêntico em produtos diferentes (impressões do servidor)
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
  -- 2. aprovado com item obrigatório que o parecer apontou e ninguém discordou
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
  -- 3a. produto em avaliação sem ficha confirmada (a leitura da entrega não tem com o que comparar): uma linha por contrato
  select 'baixo', 'Aderência: entrega em avaliação sem ficha do produto',
    format('O contrato %s tem %s produto(s) em avaliação sem ficha confirmada (o que o produto deve conter); a leitura da entrega fica só com as conferências gerais.', c.numero, count(*)),
    'O responsável pela atividade monta e confirma a ficha na janela do produto (Montar com a IA) e pede a leitura de novo.',
    'contratos', c.id, 'Contrato ' || c.numero
  from contratos c join contratos_produtos cp on cp.contrato_id = c.id
  where c.status = 'vigente' and cp.situacao = 'em_analise'
    and not exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
  group by c.id, c.numero
  union all
  -- 3b. adoção: produtos ainda a entregar sem ficha (uma linha só)
  select 'info', 'Aderência: produtos ainda sem ficha confirmada',
    format('%s produto(s) ainda a entregar, em %s contrato(s) vigente(s), não têm ficha confirmada.', count(*), count(distinct c.id)),
    'Montar as fichas a partir do TDR e do contrato (a IA propõe; o responsável confirma) antes das próximas entregas.',
    'contratos_produtos', null::uuid, 'Fichas dos produtos'
  from contratos c join contratos_produtos cp on cp.contrato_id = c.id
  where c.status = 'vigente' and cp.situacao in ('pendente', 'devolvido', 'entrega_parcial')
    and not exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
  having count(*) > 0
  union all
  -- 4. avisos fortes da triagem ignorados com frequência (90 dias)
  select 'baixo', 'Aderência: avisos da triagem ignorados com frequência',
    format('%s enviou %s entregas nos últimos 90 dias apesar de avisos fortes da leitura dos arquivos (ex.: arquivo que não parece ser o produto).', u.nome_completo, count(*)),
    'Conversar com quem registra as entregas; conferir as justificativas na janela do produto.',
    'usuarios', u.id, u.nome_completo
  from entrega_triagens t join usuarios u on u.id = t.criado_por
  join contratos_produtos_entregas e on e.id = t.entrega_id
  where t.n_fortes > 0 and t.criado_em > now() - interval '90 days'
  group by u.id, u.nome_completo having count(*) >= 3
  union all
  -- 5. entrega em análise sem parecer (com ficha confirmada) há mais de 2 dias
  select 'baixo', 'Aderência: entrega em avaliação sem parecer',
    format('A entrega %s do Produto %s (contrato %s) está em avaliação há %s dias, com ficha confirmada, mas sem parecer de aderência (a leitura pode ter falhado).',
      e.numero_entrega, cp.numero_produto, c.numero, (current_date - e.criado_em::date)),
    'Abrir a entrega e pedir o parecer de novo.',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from contratos_produtos_entregas e join contratos_produtos cp on cp.id = e.produto_id join contratos c on c.id = cp.contrato_id
  where e.situacao = 'em_analise' and e.criado_em < now() - interval '2 days'
    and exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
    and not exists (select 1 from entrega_pareceres p where p.entrega_id = e.id and p.ativo and not p.calibracao and p.situacao = 'concluido')
  union all
  -- 6. propostas da IA esperando confirmação há mais de 15 dias (uma linha)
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
