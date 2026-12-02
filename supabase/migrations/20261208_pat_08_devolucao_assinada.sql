-- ════════════════════════════════════════════════════════════════════════════
-- PATRIMÔNIO · Fase 8 — devolução assinada com senha e termo sem papel
-- (pedido do dono, 02/12/2026; docs/patrimonio/plano.md §19)
-- ════════════════════════════════════════════════════════════════════════════
-- Devolução vira documento: TERMO DE DEVOLUÇÃO TD-AAAA-NNNN (pat_devolucoes +
--   pat_devolucao_itens, só inclusão), um por pessoa que devolve, assinado com a
--   SENHA de quem recebe de volta (gestor patrimonial ou coordenação) pela Edge
--   Function `patrimonio-termo` (acao 'assinar_devolucao') → fn_pat_devolucao_assinar
--   (só service_role). Quem devolve não assina a própria devolução (PAT_SEGREGACAO).
--   O hash (SHA-256) é das cópias gravadas nos itens (número, descrição e série do
--   bem, condição antes e depois) — dá para reconferir a qualquer tempo
--   (fn_pat_devolucao_detalhe.integro).
-- A devolução encerra o termo de EMPRÉSTIMO e também o de RESPONSABILIDADE
--   (uso contínuo) quando nenhum bem dele fica com a pessoa (pat_termos.devolvido_em).
-- fn_pat_devolver (sem senha) deixa de ser executável pela tela.
-- Quem devolveu é avisado no sino (tipo 'patrimonio_devolucao' depois do
--   _sql_editor; antes, 'tarefa_concluida') e vê o comprovante em Meus bens.
-- fn_pat_termo_detalhe ganha as devoluções do termo (assinaturas na tela e no A4).
-- Auditor: devolução sem termo assinado (alto, depois da 1ª assinada; antes = info).
-- Sem a palavra que remove linhas no texto (o apply_migration ficaria esperando).
-- ════════════════════════════════════════════════════════════════════════════

create sequence if not exists public.pat_devolucoes_numero_seq;

create table if not exists public.pat_devolucoes (
  id                    uuid primary key default gen_random_uuid(),
  numero                text not null unique,                       -- TD-2026-0001
  devolvido_por         uuid not null references public.usuarios(id), -- quem estava com os bens
  recebido_por          uuid not null references public.usuarios(id), -- quem assinou com a senha
  local_id              uuid not null references public.pat_locais(id),
  dt_devolucao          date not null,
  observacao            text,
  hash                  text not null,
  assinado_em           timestamptz not null default now(),
  assinatura_ip         text,
  assinatura_user_agent text,
  check (devolvido_por <> recebido_por)
);
create index if not exists pat_devolucoes_devolvido_ix on public.pat_devolucoes (devolvido_por, assinado_em);
create index if not exists pat_devolucoes_recebido_ix on public.pat_devolucoes (recebido_por, assinado_em);

create table if not exists public.pat_devolucao_itens (
  devolucao_id   uuid not null references public.pat_devolucoes(id),
  bem_id         uuid not null references public.pat_bens(id),
  termo_id       uuid references public.pat_termos(id),   -- termo aceito que deixava o bem com a pessoa
  bem_numero     text not null,                           -- cópias: o documento não muda se a ficha for corrigida
  descricao      text not null,
  numero_serie   text,
  situacao_de    text not null,
  local_de       uuid references public.pat_locais(id),
  condicao_de    text not null,
  condicao_para  text not null,
  primary key (devolucao_id, bem_id)
);
create index if not exists pat_devolucao_itens_bem_ix on public.pat_devolucao_itens (bem_id);
create index if not exists pat_devolucao_itens_termo_ix on public.pat_devolucao_itens (termo_id);

-- só inclusão: o hash é gravado uma vez, logo depois dos itens
create or replace function public.fn_pat_trg_devolucao_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'pat_devolucoes' then
    if to_jsonb(old)->>'hash' = '-' and to_jsonb(new)->>'hash' <> '-'
       and (to_jsonb(new) - 'hash') = (to_jsonb(old) - 'hash') then
      return new;
    end if;
  end if;
  raise exception 'PAT_DEVOLUCAO_PROTEGIDA: o termo de devolução assinado não se altera';
end $$;
create or replace trigger trg_pat_devolucao_imutavel before update on public.pat_devolucoes
  for each row execute function public.fn_pat_trg_devolucao_imutavel();
create or replace trigger trg_pat_devolucao_item_imutavel before update on public.pat_devolucao_itens
  for each row execute function public.fn_pat_trg_devolucao_imutavel();
create or replace trigger trg_audit_pat_devolucoes after insert or update on public.pat_devolucoes
  for each row execute function public.fn_trg_audit();

-- ── Leitura: gestão/catálogo, quem devolveu e quem recebeu (IP e navegador ficam fora) ──
alter table public.pat_devolucoes      enable row level security;
alter table public.pat_devolucao_itens enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'pat_devolucoes' and policyname = 'pat_devolucoes_select') then
    create policy pat_devolucoes_select on public.pat_devolucoes for select to authenticated
      using (public.fn_pat_pode_ver() or devolvido_por = auth.uid() or recebido_por = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'pat_devolucao_itens' and policyname = 'pat_devolucao_itens_select') then
    create policy pat_devolucao_itens_select on public.pat_devolucao_itens for select to authenticated
      using (exists (select 1 from public.pat_devolucoes d where d.id = devolucao_id));
  end if;
end $$;
revoke all on public.pat_devolucoes, public.pat_devolucao_itens from anon, authenticated;
grant select (id, numero, devolvido_por, recebido_por, local_id, dt_devolucao, observacao, hash, assinado_em)
  on public.pat_devolucoes to authenticated;
grant select on public.pat_devolucao_itens to authenticated;
revoke all on sequence public.pat_devolucoes_numero_seq from anon, authenticated;

-- ── Quem gere, para um usuário qualquer (a Edge Function passa quem assinou) ──
-- mesma regra de fn_pat_pode_gerir() (migração 20261126_acessos_b), sem depender de auth.uid()
create or replace function public.fn_pat_pode_gerir_u(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios u
     where u.id = p_uid and u.ativo
       and (u.perfil = 'super_admin'
            or (u.perfil = 'coordenacao' and public.fn_usuario_modulo(u.id, 'patrimonio_catalogo'))
            or public.fn_usuario_modulo(u.id, 'patrimonio_gestor')))
$$;

-- ── Hash do termo de devolução (só o que está gravado nele) ─────────────────
create or replace function public.fn_pat_devolucao_hash(p_dev uuid)
returns text language sql stable security definer set search_path = public as $$
  select encode(sha256(convert_to(jsonb_build_object(
    'numero', d.numero, 'devolvido_por', d.devolvido_por, 'recebido_por', d.recebido_por, 'local', d.local_id,
    'data', d.dt_devolucao, 'observacao', d.observacao,
    'bens', (select jsonb_agg(jsonb_build_object('bem', i.bem_id, 'numero', i.bem_numero, 'descricao', i.descricao,
                                                 'serie', i.numero_serie, 'termo', i.termo_id, 'situacao_de', i.situacao_de,
                                                 'local_de', i.local_de, 'condicao_de', i.condicao_de,
                                                 'condicao_para', i.condicao_para) order by i.bem_numero)
               from pat_devolucao_itens i where i.devolucao_id = d.id)
  )::text, 'UTF8')), 'hex')
  from pat_devolucoes d where d.id = p_dev
$$;

-- ── Aviso no sino para quem devolveu (tipo próprio só depois do _sql_editor) ──
create or replace function public.fn_pat_devolucao_avisar(p_dev uuid)
returns void language plpgsql security definer set search_path = public as $$
declare d pat_devolucoes%rowtype; v_n int; v_rec text; v_tipo text;
begin
  select * into d from pat_devolucoes where id = p_dev;
  if d.id is null then return; end if;
  select count(*) into v_n from pat_devolucao_itens where devolucao_id = d.id;
  select nome_completo into v_rec from usuarios where id = d.recebido_por;
  v_tipo := case when exists (select 1 from pg_constraint where conname = 'notificacoes_tipo_check'
                               and pg_get_constraintdef(oid) like '%patrimonio_devolucao%')
                 then 'patrimonio_devolucao' else 'tarefa_concluida' end;
  begin
    insert into notificacoes (usuario_id, tipo, titulo, mensagem, link, entidade_tipo, entidade_id)
    values (d.devolvido_por, v_tipo, 'Devolução assinada — ' || d.numero,
            v_n || ' bem(ns) recebido(s) de volta por ' || coalesce(v_rec, 'gestor patrimonial') || ' em '
              || to_char(d.dt_devolucao, 'DD/MM/YYYY') || '. Os bens saíram da sua guarda; o termo de devolução fica em Patrimônio › Meus bens.',
            'patrimonio.html?devolucao=' || d.id, 'pat_devolucao', d.id);
  exception when check_violation then null;  -- o aviso nunca impede a devolução
  end;
end $$;

-- ── Devolução assinada (só service_role: Edge Function patrimonio-termo, depois da senha) ──
-- p = { local_id, data?, observacao?, itens: [{ bem_id, condicao, responsavel_id }] }
--   responsavel_id = com quem a tela mostrou o bem; mudou ⇒ DOCUMENTO_ALTERADO.
--   Um termo de devolução por pessoa que devolve.
create or replace function public.fn_pat_devolucao_assinar(p_usuario_id uuid, p jsonb,
  p_ip text default null, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_local uuid := nullif(p->>'local_id', '')::uuid;
  v_data date := coalesce(nullif(p->>'data', '')::date, current_date);
  v_obs text := nullif(btrim(coalesce(p->>'observacao', '')), '');
  it jsonb; b pat_bens%rowtype; v_cond text; v_termo uuid; v_termo_num text; v_dev uuid; v_num text; v_pessoa uuid;
  v_n int; v_tot int := 0; v_devs jsonb := '[]'::jsonb; v_termos uuid[] := '{}'; t record;
begin
  if not public.fn_pat_pode_gerir_u(p_usuario_id) then
    raise exception 'PAT_SEM_PERMISSAO: quem recebe a devolução e assina é o gestor patrimonial ou a coordenação';
  end if;
  if v_local is null or not exists (select 1 from pat_locais where id = v_local and ativo) then
    raise exception 'PAT_DADOS: escolha o local onde os bens ficam guardados';
  end if;
  if v_data > current_date then raise exception 'PAT_DADOS: data no futuro'; end if;
  if v_data < current_date - 30 then raise exception 'PAT_DADOS: a data da devolução pode ser de no máximo 30 dias atrás'; end if;
  if jsonb_typeof(p->'itens') is distinct from 'array' or jsonb_array_length(p->'itens') = 0 then
    raise exception 'PAT_DADOS: escolha os bens devolvidos';
  end if;
  if jsonb_array_length(p->'itens') > 200 then raise exception 'PAT_DADOS: no máximo 200 bens por devolução'; end if;
  if (select count(distinct x->>'bem_id') from jsonb_array_elements(p->'itens') x) <> jsonb_array_length(p->'itens') then
    raise exception 'PAT_DADOS: bem repetido na devolução';
  end if;
  if exists (select 1 from jsonb_array_elements(p->'itens') x where nullif(x->>'responsavel_id', '') is null) then
    raise exception 'PAT_DADOS: falta dizer com quem estava cada bem';
  end if;

  perform set_config('dima.pat_evento', '1', true);
  for v_pessoa in select distinct (x->>'responsavel_id')::uuid from jsonb_array_elements(p->'itens') x loop
    if v_pessoa = p_usuario_id then
      raise exception 'PAT_SEGREGACAO: quem devolve não assina a própria devolução — peça a outro gestor ou à coordenação para receber';
    end if;
    v_num := 'TD-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.pat_devolucoes_numero_seq')::text, 4, '0');
    insert into pat_devolucoes (numero, devolvido_por, recebido_por, local_id, dt_devolucao, observacao, hash,
                                assinatura_ip, assinatura_user_agent)
    values (v_num, v_pessoa, p_usuario_id, v_local, v_data, v_obs, '-', p_ip, p_user_agent)
    returning id into v_dev;
    v_n := 0;
    for it in select x from jsonb_array_elements(p->'itens') x
               where (x->>'responsavel_id')::uuid = v_pessoa order by x->>'bem_id' loop
      select * into b from pat_bens where id = nullif(it->>'bem_id', '')::uuid for update;
      if b.id is null then raise exception 'PAT_DADOS: bem não encontrado'; end if;
      if b.responsavel_id is distinct from v_pessoa or b.situacao not in ('em_uso','emprestado') then
        raise exception 'DOCUMENTO_ALTERADO: % mudou de situação ou de responsável desde que a devolução foi aberta', b.numero;
      end if;
      if public.fn_pat_bem_em_termo(b.id) is not null then
        raise exception 'PAT_TERMO_PENDENTE: % está num termo aguardando aceite', b.numero;
      end if;
      v_cond := coalesce(nullif(it->>'condicao', ''), b.condicao);
      if v_cond not in ('novo','bom','regular','ruim','inservivel') then raise exception 'PAT_DADOS: condição inválida'; end if;
      if v_cond = 'novo' and b.condicao <> 'novo' then raise exception 'PAT_DADOS: bem usado não volta a "novo"'; end if;
      select t2.id, t2.numero into v_termo, v_termo_num
        from pat_termo_itens i2 join pat_termos t2 on t2.id = i2.termo_id
       where i2.bem_id = b.id and t2.situacao = 'aceito' and t2.responsavel_id = b.responsavel_id
       order by t2.decidido_em desc limit 1;
      insert into pat_devolucao_itens (devolucao_id, bem_id, termo_id, bem_numero, descricao, numero_serie,
                                       situacao_de, local_de, condicao_de, condicao_para)
      values (v_dev, b.id, v_termo, b.numero, b.descricao, b.numero_serie, b.situacao, b.local_id, b.condicao, v_cond);
      update pat_bens set responsavel_id = null, local_id = v_local, situacao = 'em_estoque', condicao = v_cond where id = b.id;
      insert into pat_eventos (bem_id, tipo, dt_evento, local_de, local_para, responsavel_de, condicao_de, condicao_para,
                               detalhes, observacao, registrado_por)
      values (b.id, 'devolucao', v_data, b.local_id, v_local, b.responsavel_id, b.condicao, v_cond,
              jsonb_build_object('situacao_antes', b.situacao, 'devolucao_id', v_dev, 'devolucao', v_num,
                                 'termo_id', v_termo, 'termo', v_termo_num, 'assinada', true),
              v_obs, p_usuario_id);
      if v_termo is not null then v_termos := v_termos || v_termo; end if;
      v_termo := null; v_termo_num := null;
      v_n := v_n + 1;
    end loop;
    update pat_devolucoes set hash = public.fn_pat_devolucao_hash(v_dev) where id = v_dev;
    perform public.fn_pat_devolucao_avisar(v_dev);
    v_devs := v_devs || jsonb_build_object('id', v_dev, 'numero', v_num, 'bens', v_n, 'devolvido_por', v_pessoa);
    v_tot := v_tot + v_n;
  end loop;

  -- termo (empréstimo ou uso contínuo) sem nenhum bem ainda com a pessoa: encerrado pela devolução
  for t in select * from pat_termos where id = any(v_termos) and devolvido_em is null loop
    if not exists (select 1 from pat_termo_itens i join pat_bens bb on bb.id = i.bem_id
                    where i.termo_id = t.id and bb.responsavel_id = t.responsavel_id
                      and bb.situacao in ('em_uso','emprestado','em_manutencao')) then
      update pat_termos set devolvido_em = now() where id = t.id;
      if t.tarefa_devolucao_id is not null then
        perform fn_lic_fechar_tarefa(t.tarefa_devolucao_id, 'concluida', p_usuario_id,
          'Bens do termo ' || t.numero || ' devolvidos (termo de devolução assinado com senha).');
      end if;
    end if;
  end loop;
  perform set_config('dima.pat_evento', '', true);
  return jsonb_build_object('devolvidos', v_tot, 'devolucoes', v_devs);
end $$;

-- ── Leitura do termo de devolução ───────────────────────────────────────────
create or replace function public.fn_pat_devolucao_detalhe(p_dev uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', d.id, 'numero', d.numero, 'dt_devolucao', d.dt_devolucao, 'observacao', d.observacao,
    'devolvido_por', d.devolvido_por, 'devolvido_por_nome', dp.nome_completo,
    'recebido_por', d.recebido_por, 'recebido_por_nome', rp.nome_completo,
    'local_nome', l.nome, 'assinado_em', d.assinado_em, 'hash', d.hash,
    'integro', public.fn_pat_devolucao_hash(d.id) = d.hash,
    'bens', (select jsonb_agg(jsonb_build_object('bem_id', i.bem_id, 'numero', i.bem_numero, 'descricao', i.descricao,
               'numero_serie', i.numero_serie, 'termo_id', i.termo_id, 'termo', t.numero, 'termo_tipo', t.tipo,
               'situacao_de', i.situacao_de, 'local_de', ld.nome, 'condicao_de', i.condicao_de,
               'condicao_para', i.condicao_para) order by i.bem_numero)
             from pat_devolucao_itens i
             left join pat_termos t on t.id = i.termo_id
             left join pat_locais ld on ld.id = i.local_de
            where i.devolucao_id = d.id))
  from pat_devolucoes d
  join usuarios dp on dp.id = d.devolvido_por
  join usuarios rp on rp.id = d.recebido_por
  join pat_locais l on l.id = d.local_id
  where d.id = p_dev and auth.uid() is not null
    and (public.fn_pat_pode_ver() or d.devolvido_por = auth.uid() or d.recebido_por = auth.uid())
$$;

-- lista: gestão/catálogo vê todas; os demais, as que fizeram ou receberam
create or replace function public.fn_pat_devolucoes()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'numero', d.numero, 'dt_devolucao', d.dt_devolucao, 'assinado_em', d.assinado_em,
    'devolvido_por', d.devolvido_por, 'devolvido_por_nome', dp.nome_completo,
    'recebido_por', d.recebido_por, 'recebido_por_nome', rp.nome_completo, 'local_nome', l.nome,
    'bens', (select count(*) from pat_devolucao_itens i where i.devolucao_id = d.id),
    'termos', (select coalesce(jsonb_agg(distinct t.numero), '[]'::jsonb) from pat_devolucao_itens i
                 join pat_termos t on t.id = i.termo_id where i.devolucao_id = d.id)
  ) order by d.assinado_em desc), '[]'::jsonb)
  from pat_devolucoes d
  join usuarios dp on dp.id = d.devolvido_por
  join usuarios rp on rp.id = d.recebido_por
  join pat_locais l on l.id = d.local_id
  where auth.uid() is not null
    and (public.fn_pat_pode_ver() or d.devolvido_por = auth.uid() or d.recebido_por = auth.uid())
$$;

-- ── Detalhe do termo: + quem emitiu e as devoluções que o encerram ──────────
create or replace function public.fn_pat_termo_detalhe(p_termo uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'numero', t.numero, 'tipo', t.tipo, 'situacao', t.situacao, 'devolver_ate', t.devolver_ate,
    'finalidade', t.finalidade, 'responsavel_id', t.responsavel_id, 'responsavel_nome', r.nome_completo,
    'local_id', t.local_id, 'local_nome', l.nome, 'criado_por', t.criado_por, 'criado_por_nome', c.nome_completo,
    'criado_em', t.criado_em, 'decidido_em', t.decidido_em, 'motivo_decisao', t.motivo_decisao, 'hash_aceito', t.hash_aceito,
    'cancelado_em', t.cancelado_em, 'cancelado_por_nome', cp.nome_completo, 'devolvido_em', t.devolvido_em,
    'hash', case when t.situacao = 'aguardando_aceite' then public.fn_pat_termo_hash(t.id) else t.hash_aceito end,
    'bens', (select jsonb_agg(jsonb_build_object('id', b.id, 'numero', b.numero, 'descricao', b.descricao, 'marca', b.marca,
               'modelo', b.modelo, 'numero_serie', b.numero_serie, 'quantidade', b.quantidade, 'unidade', b.unidade,
               'categoria', cat.nome, 'condicao', i.condicao, 'situacao', b.situacao,
               'local_de', ld.nome, 'responsavel_de', rd.nome_completo,
               'devolucao', (select di.devolucao_id from pat_devolucao_itens di where di.termo_id = t.id and di.bem_id = b.id limit 1)
             ) order by b.numero)
             from pat_termo_itens i join pat_bens b on b.id = i.bem_id join pat_categorias cat on cat.codigo = b.categoria_codigo
             left join pat_locais ld on ld.id = i.local_de left join usuarios rd on rd.id = i.responsavel_de
            where i.termo_id = t.id),
    'devolucoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'numero', d.numero, 'dt_devolucao', d.dt_devolucao,
                     'assinado_em', d.assinado_em, 'hash', d.hash, 'recebido_por_nome', rp.nome_completo,
                     'devolvido_por_nome', dp.nome_completo,
                     'bens', (select count(*) from pat_devolucao_itens x where x.devolucao_id = d.id and x.termo_id = t.id))
                   order by d.assinado_em), '[]'::jsonb)
                   from pat_devolucoes d join usuarios rp on rp.id = d.recebido_por join usuarios dp on dp.id = d.devolvido_por
                  where exists (select 1 from pat_devolucao_itens x where x.devolucao_id = d.id and x.termo_id = t.id)))
  from pat_termos t
  join usuarios r on r.id = t.responsavel_id
  join usuarios c on c.id = t.criado_por
  join pat_locais l on l.id = t.local_id
  left join usuarios cp on cp.id = t.cancelado_por
  where t.id = p_termo and auth.uid() is not null
    and (public.fn_pat_pode_ver() or t.responsavel_id = auth.uid())
$$;

-- ── Auditor: + devolução sem termo assinado ─────────────────────────────────
create or replace function public.fn_auditoria_patrimonio()
returns table (severidade text, titulo text, descricao text, recomendacao text,
               referencia_tabela text, referencia_id uuid, referencia_label text)
language sql stable security definer set search_path = public as $$
  -- 1. produto de equipamento aprovado/pago sem bens incorporados (ou incorporado a menos)
  select case when p.situacao = 'pago' then 'alto' else 'medio' end,
         'Patrimônio: produto de equipamento ' || case when s.incorporado = 0 then 'sem bens incorporados' else 'incorporado em parte' end,
         'O produto ' || coalesce(p.numero_produto::text, '?') || ' do contrato ' || c.numero || ' (' || coalesce(f.nome, 'fornecedor') || ') está '
           || p.situacao || ' e tem R$ ' || to_char(s.restante, 'FM999G999G990D00') || ' ainda sem bem no patrimônio.',
         'O gestor patrimonial incorpora os bens em Patrimônio › Painel (tarefa "Incorporar bens ao patrimônio").',
         'contratos_produtos', p.id, 'Contrato ' || c.numero || ' · produto ' || coalesce(p.numero_produto::text, '?')
    from contratos_produtos p
    join contratos c on c.id = p.contrato_id
    left join fornecedores f on f.id = c.fornecedor_id
    cross join lateral public.fn_pat_produto_saldo(p.id) s
   where c.tipo = 'Equipamentos' and c.status <> 'cancelado'
     and p.situacao in ('aprovado','entrega_parcial','pago') and not s.concluida
     and coalesce(p.atualizado_em, p.criado_em) < now() - interval '15 days'
  union all
  -- 2. termo aguardando aceite há mais de 7 dias
  select 'medio', 'Patrimônio: termo aguardando aceite há ' || (current_date - t.criado_em::date) || ' dias',
         'O termo ' || t.numero || ' para ' || u.nome_completo || ' ainda não foi aceito; os bens continuam com quem estavam.',
         'Lembre a pessoa de aceitar com a senha (Patrimônio › Meus bens) ou cancele o termo.',
         'pat_termos', t.id, t.numero
    from pat_termos t join usuarios u on u.id = t.responsavel_id
   where t.situacao = 'aguardando_aceite' and t.criado_em < now() - interval '7 days'
  union all
  -- 3. empréstimo vencido
  select 'alto', 'Patrimônio: empréstimo vencido',
         'O termo ' || t.numero || ' (empréstimo a ' || u.nome_completo || ') venceu em ' || to_char(t.devolver_ate, 'DD/MM/YYYY') || ' sem devolução registrada.',
         'Cobre a devolução e registre-a em Patrimônio (Registrar devolução), conferindo condição e local e assinando com a senha.',
         'pat_termos', t.id, t.numero
    from pat_termos t join usuarios u on u.id = t.responsavel_id
   where t.tipo = 'emprestimo' and t.situacao = 'aceito' and t.devolvido_em is null and t.devolver_ate < current_date
  union all
  -- 4. ocorrência parada há mais de 30 dias
  select case when o.tipo in ('furto','roubo','extravio','sinistro') then 'alto' else 'medio' end,
         'Patrimônio: ocorrência sem desfecho há ' || (current_date - o.registrado_em::date) || ' dias',
         'A ocorrência ' || o.numero || ' (' || replace(o.tipo, '_', ' ') || ') do bem ' || b.numero || ' — ' || b.descricao || ' segue ' || replace(o.situacao, '_', ' ') || '.',
         'Apure e registre o desfecho (localizado, reparado, ressarcido…) ou peça a baixa.',
         'pat_ocorrencias', o.id, o.numero
    from pat_ocorrencias o join pat_bens b on b.id = o.bem_id
   where o.situacao <> 'concluida' and o.registrado_em < now() - interval '30 days'
  union all
  -- 5. pedido de baixa parado
  select 'medio', 'Patrimônio: pedido de baixa aguardando há ' || (current_date - x.pedido_em::date) || ' dias',
         'O pedido ' || x.numero || ' do bem ' || b.numero || ' aguarda a decisão da coordenação.',
         'Quem aprova é a coordenação ou o super_admin que não pediu, com a senha (Patrimônio › Ocorrências e baixas).',
         'pat_baixas', x.id, x.numero
    from pat_baixas x join pat_bens b on b.id = x.bem_id
   where x.situacao = 'aguardando' and x.pedido_em < now() - interval '10 days'
  union all
  -- 6. bem ativo sem inventário há mais de 12 meses
  select 'medio', 'Patrimônio: bem sem inventário há mais de 12 meses',
         'O bem ' || b.numero || ' — ' || b.descricao || ' não é conferido em inventário desde '
           || coalesce(to_char(b.ultimo_inventario_em, 'DD/MM/YYYY'), 'a entrada (' || to_char(b.dt_aquisicao, 'DD/MM/YYYY') || ')') || '.',
         'Abra um inventário que cubra o local do bem (Patrimônio › Inventários).',
         'pat_bens', b.id, b.numero
    from pat_bens b
   where b.situacao not in ('anulado','baixado','transferido')
     and coalesce(b.ultimo_inventario_em, b.dt_aquisicao) < current_date - interval '12 months'
     and not exists (select 1 from pat_inventario_itens i join pat_inventarios v on v.id = i.inventario_id
                      where i.bem_id = b.id and v.situacao in ('em_andamento','em_assinatura'))
  union all
  -- 7. inventário aberto há mais de 30 dias
  select 'medio', 'Patrimônio: inventário aberto há ' || (current_date - v.aberto_em::date) || ' dias',
         'O inventário ' || v.numero || ' (' || v.titulo || ') está ' || replace(v.situacao, '_', ' ') || '.',
         'Conclua a conferência e colha as assinaturas da comissão, ou cancele o inventário.',
         'pat_inventarios', v.id, v.numero
    from pat_inventarios v
   where v.situacao in ('em_andamento','em_assinatura') and v.aberto_em < now() - interval '30 days'
  union all
  -- 8. bem de compra sem nota fiscal anexada
  select 'baixo', 'Patrimônio: bem de compra sem nota fiscal anexada',
         'O bem ' || b.numero || ' — ' || b.descricao || ' entrou como compra do projeto sem o PDF da nota fiscal.',
         'Anexe a NF na ficha do bem (aba Dados).',
         'pat_bens', b.id, b.numero
    from pat_bens b join pat_incorporacoes i on i.id = b.incorporacao_id
   where b.origem = 'compra_projeto' and i.nf_url is null and b.situacao not in ('anulado','baixado','transferido')
     and b.criado_em < now() - interval '7 days'
  union all
  -- 9. em estoque há mais de 90 dias sem início de uso (não deprecia)
  select 'baixo', 'Patrimônio: bem sem início de uso há mais de 90 dias',
         'O bem ' || b.numero || ' — ' || b.descricao || ' foi adquirido em ' || to_char(b.dt_aquisicao, 'DD/MM/YYYY') || ' e ainda não tem início de uso (não deprecia).',
         'Entregue com termo ou informe o início de uso na ficha.',
         'pat_bens', b.id, b.numero
    from pat_bens b
   where b.situacao = 'em_estoque' and b.dt_inicio_uso is null and b.dt_aquisicao < current_date - 90
  union all
  -- 10. garantia vencendo em 30 dias (informativo)
  select 'info', 'Patrimônio: garantia vencendo',
         'A garantia do bem ' || b.numero || ' — ' || b.descricao || ' vence em ' || to_char(b.garantia_ate, 'DD/MM/YYYY') || '.',
         'Se houver defeito, acione a garantia antes do vencimento.',
         'pat_bens', b.id, b.numero
    from pat_bens b
   where b.garantia_ate between current_date and current_date + 30 and b.situacao not in ('anulado','baixado','transferido')
  union all
  -- 11. devolução sem termo de devolução assinado depois que a assinatura passou a valer
  select 'alto', 'Patrimônio: devolução sem termo de devolução assinado',
         'A devolução do bem ' || b.numero || ' — ' || b.descricao || ' em ' || to_char(e.dt_evento, 'DD/MM/YYYY')
           || ' foi registrada sem a assinatura com senha de quem recebeu.',
         'Devolução só pela janela "Registrar devolução", que pede a senha de quem recebe. Apure como o registro foi feito.',
         'pat_bens', b.id, b.numero
    from pat_eventos e join pat_bens b on b.id = e.bem_id
   where e.tipo = 'devolucao' and e.estorno_de is null and e.detalhes->>'devolucao_id' is null
     and e.registrado_em > (select min(assinado_em) from pat_devolucoes)
  union all
  -- 12. devoluções antigas, de antes da assinatura (informativo, uma linha)
  select 'info', 'Patrimônio: devoluções registradas antes da assinatura com senha',
         count(*) || ' devolução(ões) de bens foram registradas antes de existir o termo de devolução assinado; ficam no histórico como "sem assinatura".',
         'Nada a fazer: é o registro do jeito antigo.',
         null::text, null::uuid, null::text
    from pat_eventos e
   where e.tipo = 'devolucao' and e.estorno_de is null and e.detalhes->>'devolucao_id' is null
     and e.registrado_em <= coalesce((select min(assinado_em) from pat_devolucoes), now())
  having count(*) > 0
$$;

-- ── Permissões ──────────────────────────────────────────────────────────────
revoke execute on function public.fn_pat_trg_devolucao_imutavel() from public, anon, authenticated;
revoke execute on function public.fn_pat_pode_gerir_u(uuid), public.fn_pat_devolucao_hash(uuid),
  public.fn_pat_devolucao_avisar(uuid), public.fn_pat_devolucao_assinar(uuid, jsonb, text, text),
  public.fn_pat_devolucao_detalhe(uuid), public.fn_pat_devolucoes(), public.fn_pat_termo_detalhe(uuid),
  public.fn_auditoria_patrimonio()
  from public, anon;
revoke execute on function public.fn_pat_pode_gerir_u(uuid), public.fn_pat_devolucao_hash(uuid),
  public.fn_pat_devolucao_avisar(uuid), public.fn_pat_devolucao_assinar(uuid, jsonb, text, text),
  public.fn_auditoria_patrimonio()
  from authenticated;
grant execute on function public.fn_pat_devolucao_detalhe(uuid), public.fn_pat_devolucoes(), public.fn_pat_termo_detalhe(uuid)
  to authenticated;
grant execute on function public.fn_pat_devolucao_assinar(uuid, jsonb, text, text), public.fn_auditoria_patrimonio() to service_role;
-- devolução sem senha sai da tela
revoke execute on function public.fn_pat_devolver(jsonb) from authenticated;
