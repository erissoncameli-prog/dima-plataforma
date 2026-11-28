-- ════════════════════════════════════════════════════════════════════════════
-- Conferência da coordenação antes do pagamento (Produtos Entregues)
--
-- Fluxo novo:  em_analise ─(avaliação técnica: nota técnica + senha)→ em_conferencia
--              em_conferencia ─(Matriz E gênero conferidos)→ aprovada  ⇒ lançamento a pagar + e-mail UNESCO
--              em_conferencia ─(conferente devolve, motivo)→ em_analise
-- Duas conferências independentes, em qualquer ordem:
--   matriz — vínculos com a Matriz de Resultados (confirmar, ajustar, rejeitar, incluir, ou "não contribui")
--   genero — marcador de gênero 0–3 + justificativa + pessoas alcançadas por sexo
-- Quem confere: pessoa designada (titular ou reserva) em produto_conferentes, NUNCA quem fez a
-- avaliação técnica (despachado_por) nem o fornecedor do contrato.
-- Entregas já aprovadas: conferência retroativa opcional (não muda situação nem pagamento).
-- Antes desta: colar 20261130_produto_conferencia_sql_editor.sql (situação 'em_conferencia').
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. Quem confere ─────────────────────────────────────────────────────────
create table if not exists public.produto_conferentes (
  id             uuid primary key default gen_random_uuid(),
  parte          text not null check (parte in ('matriz','genero')),
  usuario_id     uuid not null references public.usuarios(id),
  papel          text not null check (papel in ('titular','reserva')),
  ativo          boolean not null default true,
  designado_por  uuid references public.usuarios(id),
  designado_em   timestamptz not null default now(),
  desativado_por uuid references public.usuarios(id),
  desativado_em  timestamptz
);
create unique index if not exists produto_conferentes_titular_uk on public.produto_conferentes (parte) where ativo and papel = 'titular';
create unique index if not exists produto_conferentes_pessoa_uk  on public.produto_conferentes (parte, usuario_id) where ativo;
alter table public.produto_conferentes enable row level security;
revoke all on public.produto_conferentes from anon;
grant select on public.produto_conferentes to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'produto_conferentes' and policyname = 'pconf_select') then
    create policy pconf_select on public.produto_conferentes for select to authenticated using (true);
  end if;
end $$;
create or replace trigger trg_audit_produto_conferentes
  after insert or update on public.produto_conferentes
  for each row execute function public.fn_trg_audit();

-- ── 2. Registro das conferências (só inclusão; refazer = linha nova, a anterior fica inativa) ──
create table if not exists public.entrega_conferencias (
  id                    uuid primary key default gen_random_uuid(),
  entrega_id            uuid not null references public.contratos_produtos_entregas(id),
  parte                 text not null check (parte in ('matriz','genero')),
  decisao               text not null check (decisao in ('concluida','devolvida')),
  retroativa            boolean not null default false,
  conferido_por         uuid not null references public.usuarios(id),
  conferido_em          timestamptz not null default now(),
  ativo                 boolean not null default true,
  inativada_em          timestamptz,
  motivo_inativa        text,
  -- Matriz
  sem_contribuicao      boolean,
  itens                 jsonb,          -- retrato do que foi decidido: [{contrib_id, matriz_item_id, valor, status}]
  -- Gênero
  marcador_genero       smallint check (marcador_genero between 0 and 3),
  pessoas_mulheres      integer check (pessoas_mulheres >= 0),
  pessoas_homens        integer check (pessoas_homens >= 0),
  pessoas_outro         integer check (pessoas_outro >= 0),
  pessoas_nao_informado integer check (pessoas_nao_informado >= 0),
  -- Comum
  justificativa         text,
  observacao            text,
  ia_sugestao           jsonb,
  ia_uso                text check (ia_uso in ('aceita','alterada','descartada','sem_ia'))
);
create index if not exists entrega_conferencias_entrega_ix on public.entrega_conferencias (entrega_id, parte) where ativo;
alter table public.entrega_conferencias enable row level security;
revoke all on public.entrega_conferencias from anon, authenticated;
-- leitura só pelas funções abaixo (fn_conf_fila / fn_conf_detalhe)

create or replace function public.fn_trg_conferencia_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('dima.conferencia', true), '') = '' then
    raise exception 'CONFERENCIA_IMUTAVEL: o registro da conferência não se altera.';
  end if;
  if (new.entrega_id, new.parte, new.decisao, new.retroativa, new.conferido_por, new.conferido_em,
      new.sem_contribuicao, new.itens, new.marcador_genero, new.pessoas_mulheres, new.pessoas_homens,
      new.pessoas_outro, new.pessoas_nao_informado, new.justificativa, new.observacao, new.ia_sugestao, new.ia_uso)
     is distinct from
     (old.entrega_id, old.parte, old.decisao, old.retroativa, old.conferido_por, old.conferido_em,
      old.sem_contribuicao, old.itens, old.marcador_genero, old.pessoas_mulheres, old.pessoas_homens,
      old.pessoas_outro, old.pessoas_nao_informado, old.justificativa, old.observacao, old.ia_sugestao, old.ia_uso) then
    raise exception 'CONFERENCIA_IMUTAVEL: só a marcação de ativa/inativa muda.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_conferencia_imutavel() from public, anon, authenticated;
create or replace trigger trg_conferencia_imutavel
  before update on public.entrega_conferencias
  for each row execute function public.fn_trg_conferencia_imutavel();

-- Tarefas abertas para as conferentes
alter table public.contratos_produtos_entregas
  add column if not exists conferencia_iniciada_em timestamptz,
  add column if not exists conf_tarefa_matriz uuid references public.tarefas(id),
  add column if not exists conf_tarefa_genero uuid references public.tarefas(id);

-- ── 3. Regras de quem pode ──────────────────────────────────────────────────
create or replace function public.fn_conf_designados(p_parte text)
returns setof uuid language sql stable security definer set search_path = public as $$
  select c.usuario_id from produto_conferentes c join usuarios u on u.id = c.usuario_id and u.ativo
   where c.ativo and c.parte = p_parte
   order by (c.papel = 'titular') desc, c.designado_em
$$;

-- Motivo pelo qual a pessoa NÃO pode conferir (null = pode)
create or replace function public.fn_conf_bloqueio(p_entrega uuid, p_parte text, p_uid uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare e contratos_produtos_entregas%rowtype; v_ct uuid;
begin
  if p_uid is null then return 'Entre na plataforma.'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega;
  if e.id is null then return 'Entrega não encontrada.'; end if;
  if not exists (select 1 from produto_conferentes c join usuarios u on u.id = c.usuario_id and u.ativo
                  where c.ativo and c.parte = p_parte and c.usuario_id = p_uid) then
    return case p_parte when 'matriz' then 'Você não está designada(o) para conferir a Matriz.'
                        else 'Você não está designada(o) para conferir gênero.' end;
  end if;
  if e.despachado_por = p_uid then
    return 'Você fez a avaliação técnica deste produto: a conferência fica com outra pessoa.';
  end if;
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  if exists (select 1 from fornecedor_usuarios fu join contratos c on c.fornecedor_id = fu.fornecedor_id
              where c.id = v_ct and fu.usuario_id = p_uid and fu.ativo) then
    return 'O fornecedor do contrato não confere o próprio produto.';
  end if;
  return null;
end $$;

-- Para quem vai a tarefa: titular livre → reserva livre → (nenhuma) super_admins
create or replace function public.fn_conf_alvos(p_entrega uuid, p_parte text)
returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare v uuid; e contratos_produtos_entregas%rowtype;
begin
  select * into e from contratos_produtos_entregas where id = p_entrega;
  for v in select fn_conf_designados(p_parte) loop
    if fn_conf_bloqueio(p_entrega, p_parte, v) is null then return array[v]; end if;
  end loop;
  return coalesce((select array_agg(u.id) from usuarios u
                    where u.perfil = 'super_admin' and u.ativo and u.id is distinct from e.despachado_por), '{}');
end $$;

create or replace function public.fn_conf_criar_tarefa(p_entrega uuid, p_parte text)
returns uuid language plpgsql security definer set search_path = public as $$
declare e contratos_produtos_entregas%rowtype; p contratos_produtos%rowtype; c contratos%rowtype;
        v_alvos uuid[]; v_sem boolean; v_id uuid; v_nome text; u uuid;
begin
  select * into e from contratos_produtos_entregas where id = p_entrega;
  select * into p from contratos_produtos where id = e.produto_id;
  select * into c from contratos where id = fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  v_alvos := fn_conf_alvos(p_entrega, p_parte);
  if coalesce(array_length(v_alvos, 1), 0) = 0 then return null; end if;
  v_sem := not exists (select 1 from fn_conf_designados(p_parte) d where fn_conf_bloqueio(p_entrega, p_parte, d) is null);
  v_nome := case p_parte when 'matriz' then 'Matriz de Resultados' else 'gênero' end;
  insert into tarefas (titulo, descricao, prioridade, dt_inicio, dt_prazo, entidade_tipo, entidade_id,
                       atividade_id, criado_por, tipo)
  values ('Conferir ' || v_nome || ' — Produto ' || coalesce(p.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, ''),
          'O produto ' || coalesce(p.numero_produto::text, '') || ' (' || left(coalesce(p.descricao, ''), 120) || ') do contrato '
            || coalesce(c.numero, '') || ' foi aprovado tecnicamente e só vai para pagamento depois da conferência da coordenação. '
            || case p_parte when 'matriz'
                 then 'Confira os vínculos com a Matriz de Resultados em Produtos Entregues › Em conferência.'
                 else 'Registre o marcador de gênero e as pessoas alcançadas por sexo em Produtos Entregues › Em conferência.' end
            || case when v_sem then ' Nenhuma conferente designada pode conferir este produto (ou fez a avaliação técnica): '
                                  || 'designe uma pessoa em Produtos Entregues › Quem confere.' else '' end,
          'alta', current_date, current_date + 7, 'entrega_conferencia', p_entrega, c.atividade_id, v_alvos[1], 'outras')
  returning id into v_id;
  foreach u in array v_alvos loop
    insert into tarefa_participantes (tarefa_id, usuario_id, papel) values (v_id, u, 'responsavel')
      on conflict (tarefa_id, usuario_id) do nothing;
  end loop;
  if c.tdr_id is not null and c.atividade_id is not null
     and exists (select 1 from tdrs where id = c.tdr_id and atividade_id = c.atividade_id) then
    insert into tarefa_tdrs (tarefa_id, tdr_id) values (v_id, c.tdr_id) on conflict do nothing;
  end if;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, para)
    values (v_id, v_alvos[1], 'criacao', 'Criada pelo sistema: conferência de ' || v_nome || ' do produto aprovado tecnicamente');
  perform fn_tarefa_notificar(v_alvos, 'tarefa_atribuida', 'Nova tarefa: conferir ' || v_nome,
                              'Produto ' || coalesce(p.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, ''), v_id, null);
  perform fn_tarefa_email_enfileirar(v_id, 'atribuicao', v_alvos);
  return v_id;
end $$;

-- ── 4. Travas na entrega ────────────────────────────────────────────────────
-- Nome começa por "trg_entrega_conf" para rodar antes de trg_entrega_exige_nota (ordem alfabética).
create or replace function public.fn_trg_entrega_conferencia_guarda()
returns trigger language plpgsql set search_path = public as $$
declare v_chave text := coalesce(current_setting('dima.conferencia', true), '');
        v_old text := case when tg_op = 'UPDATE' then old.situacao end;
begin
  -- manutenção pelo SQL Editor (sem login) passa
  if auth.uid() is null then return new; end if;

  -- aprovada só sai da conferência, pela função
  if new.situacao = 'aprovada' and v_old is distinct from 'aprovada' then
    if v_old is distinct from 'em_conferencia' or v_chave <> 'concluir' then
      raise exception 'CONFERENCIA_OBRIGATORIA: a aprovação técnica leva o produto à conferência da coordenação; ele só fica aprovado depois das conferências de Matriz e gênero. Recarregue a página.'
        using errcode = '42501';
    end if;
  end if;

  -- em conferência só nasce da avaliação técnica
  if new.situacao = 'em_conferencia' and v_old is distinct from 'em_conferencia' and v_old is distinct from 'em_analise' then
    raise exception 'CONFERENCIA_FORA: só entrega em avaliação vai para a conferência.';
  end if;

  -- saída da conferência: aprovada (acima) ou devolvida à avaliação técnica pela função
  if v_old = 'em_conferencia' and new.situacao <> 'em_conferencia' and new.situacao <> 'aprovada' then
    if new.situacao <> 'em_analise' or v_chave <> 'devolver' then
      raise exception 'CONFERENCIA_PENDENTE: o produto está em conferência — só a conferente devolve à avaliação técnica.'
        using errcode = '42501';
    end if;
  end if;

  -- durante a conferência a decisão técnica não muda
  if v_old = 'em_conferencia' and new.situacao = 'em_conferencia' and v_chave = ''
     and (new.pct_entregue, new.valor_entregue, new.tipo_decisao, new.nota_tecnica_url, new.despachado_por, new.despacho_numero)
         is distinct from
         (old.pct_entregue, old.valor_entregue, old.tipo_decisao, old.nota_tecnica_url, old.despachado_por, old.despacho_numero) then
    raise exception 'CONFERENCIA_PENDENTE: a decisão técnica não muda durante a conferência — peça à conferente para devolver.'
      using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_entrega_conferencia_guarda() from public, anon, authenticated;
create or replace trigger trg_entrega_conf_guarda
  before insert or update on public.contratos_produtos_entregas
  for each row execute function public.fn_trg_entrega_conferencia_guarda();

-- Ao entrar na conferência: abre as duas tarefas. Nome com "zz" para rodar depois das outras travas
-- (se a nota técnica ou a senha recusarem, a transação inteira volta, tarefas inclusive).
create or replace function public.fn_trg_entrega_conferencia_tarefas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.situacao = 'em_conferencia' and (tg_op = 'INSERT' or old.situacao is distinct from 'em_conferencia') then
    new.conferencia_iniciada_em := now();
    new.conf_tarefa_matriz := fn_conf_criar_tarefa(new.id, 'matriz');
    new.conf_tarefa_genero := fn_conf_criar_tarefa(new.id, 'genero');
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_entrega_conferencia_tarefas() from public, anon, authenticated;
create or replace trigger trg_zz_entrega_conf_tarefas
  before update on public.contratos_produtos_entregas
  for each row execute function public.fn_trg_entrega_conferencia_tarefas();

-- Nota técnica e senha: exigidas na AVALIAÇÃO TÉCNICA (→ em_conferencia). A passagem
-- em_conferencia → aprovada não pede de novo (a nota não muda durante a conferência).
create or replace function public.fn_trg_entrega_exige_nota()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_cam text; v_ult record; v_senha uuid;
begin
  if new.situacao not in ('aprovada','em_conferencia') then return new; end if;
  if tg_op = 'UPDATE' and old.situacao in ('aprovada','em_conferencia')
     and new.nota_tecnica_url is not distinct from old.nota_tecnica_url then
    return new;
  end if;
  if current_setting('dima.nota_tecnica', true) = 'dispensar' then return new; end if;

  v_cam := public.fn_nt_caminho(new.nota_tecnica_url);
  if v_cam is null then
    raise exception 'NOTA_TECNICA_OBRIGATORIA: anexe a nota técnica (PDF do SEI) para aprovar o produto.';
  end if;
  select caminho, aprovada, conferido_em, retirada_em into v_ult
    from public.nota_tecnica_conferencias
   where entrega_id = new.id and origem = 'tela'
   order by conferido_em desc limit 1;
  if found and v_ult.retirada_em is not null then
    raise exception 'NOTA_TECNICA_RETIRADA: a nota técnica desta entrega foi retirada — anexe a nova nota para aprovar.';
  end if;
  if not found or not v_ult.aprovada or v_ult.caminho is distinct from v_cam
     or v_ult.conferido_em <= now() - interval '2 days' then
    raise exception 'NOTA_TECNICA_NAO_CONFERIDA: a nota técnica anexada não é a última conferida e aprovada desta entrega — anexe a nota corrigida.';
  end if;

  if tg_op = 'INSERT' or old.situacao not in ('aprovada','em_conferencia') then
    select id into v_senha from public.entrega_aprovacao_senhas
     where entrega_id = new.id and usuario_id = auth.uid() and usado_em is null
       and tipo_decisao = coalesce(new.tipo_decisao, 'aprovacao_total')
       and confirmado_em > now() - interval '10 minutes'
     order by confirmado_em desc limit 1;
    if v_senha is null then
      raise exception 'SENHA_NAO_CONFIRMADA: confirme a aprovação com a sua senha de login.';
    end if;
    update public.entrega_aprovacao_senhas set usado_em = now() where id = v_senha;
  end if;
  return new;
end $function$;

-- Avaliação técnica (→ em_conferencia ou devolvida): só responsável/substituto ou super_admin, nunca o fornecedor.
-- 'aprovada' saiu desta lista: agora nasce só pela conclusão da conferência (trg_entrega_conf_guarda).
create or replace function public.fn_trg_entrega_guarda_avaliacao()
returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if new.situacao in ('em_conferencia','devolvida')
     and (tg_op = 'INSERT' or old.situacao is distinct from new.situacao)
     and pg_trigger_depth() = 1
     and auth.uid() is not null
     and not public.fn_pode_avaliar_contrato(public.fn_contrato_da_entrega(new.produto_id, new.contrato_id)) then
    if public.fn_eh_fornecedor_do_contrato(public.fn_contrato_da_entrega(new.produto_id, new.contrato_id)) then
      raise exception 'PRODUTO_FORNECEDOR_NAO_AVALIA: o fornecedor do contrato não aprova nem devolve o próprio produto.'
        using errcode = '42501';
    end if;
    raise exception 'PRODUTO_SO_RESPONSAVEL: só o responsável ou substituto da atividade (ou super_admin) avalia o produto.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- Situação do produto derivada das entregas: em_conferencia entra entre em_analise e entrega_parcial
create or replace function public.fn_atualizar_situacao_produto()
returns trigger language plpgsql security definer as $function$
declare
  v_produto_id   uuid;
  v_pct_aprovado numeric(14,4);
  v_valor_brl    numeric(14,2);
  v_valor_aprov  numeric(14,2);
  v_nova_sit     text;
  v_tem_analise  boolean;
  v_tem_conf     boolean;
begin
  v_produto_id := coalesce(new.produto_id, old.produto_id);

  select coalesce(sum(pct_entregue), 0) into v_pct_aprovado
    from public.contratos_produtos_entregas
   where produto_id = v_produto_id and situacao = 'aprovada';

  select exists (select 1 from public.contratos_produtos_entregas
                  where produto_id = v_produto_id and situacao = 'em_analise') into v_tem_analise;
  select exists (select 1 from public.contratos_produtos_entregas
                  where produto_id = v_produto_id and situacao = 'em_conferencia') into v_tem_conf;

  select coalesce(valor_brl, 0) into v_valor_brl from public.contratos_produtos where id = v_produto_id;
  v_valor_aprov := round(v_valor_brl * v_pct_aprovado / 100, 2);

  if v_pct_aprovado >= 100 then v_nova_sit := 'aprovado';
  elsif v_tem_analise then v_nova_sit := 'em_analise';
  elsif v_tem_conf then v_nova_sit := 'em_conferencia';
  elsif v_pct_aprovado > 0 then v_nova_sit := 'entrega_parcial';
  else v_nova_sit := 'pendente';
  end if;

  update public.contratos_produtos
     set situacao = v_nova_sit, pct_aprovado = v_pct_aprovado, valor_aprovado = v_valor_aprov, atualizado_em = now()
   where id = v_produto_id and situacao != 'pago';
  return new;
end;
$function$;

-- Produto: aprovado / entrega parcial / em conferência só pelo sistema (derivado das entregas)
create or replace function public.fn_trg_cp_guarda_situacao()
returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if new.situacao is distinct from coalesce(old.situacao, '')
     and pg_trigger_depth() = 1
     and auth.uid() is not null then
    if new.situacao = 'em_analise' and not public.fn_pode_registrar_entrega(new.contrato_id) then
      raise exception 'PRODUTO_SO_RESPONSAVEL: só o fornecedor do contrato, o responsável ou substituto da atividade (ou super_admin) registra entrega.'
        using errcode = '42501';
    end if;
    if new.situacao in ('aprovado','entrega_parcial','em_conferencia') then
      raise exception 'PRODUTO_SITUACAO_SISTEMA: a situação aprovado/parcial/em conferência vem da entrega — recarregue a página.'
        using errcode = '42501';
    end if;
    if new.situacao = 'devolvido' and not public.fn_pode_avaliar_contrato(new.contrato_id) then
      raise exception 'PRODUTO_SO_RESPONSAVEL: só o responsável ou substituto da atividade (ou super_admin) avalia o produto — nunca o fornecedor do contrato.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;

-- Avisos da decisão: técnica (→ em_conferencia / devolvida) e final (em_conferencia → aprovada)
create or replace function public.fn_notificar_despacho_produto()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_produto_desc text; v_produto_num integer; v_cont_numero text; v_ativ_codigo text;
  v_uid record; v_ref text;
begin
  if not ((old.situacao = 'em_analise' and new.situacao in ('em_conferencia','devolvida'))
       or (old.situacao = 'em_conferencia' and new.situacao = 'aprovada')) then
    return new;
  end if;

  select cp.descricao, cp.numero_produto, c.numero, a.codigo
    into v_produto_desc, v_produto_num, v_cont_numero, v_ativ_codigo
    from contratos_produtos cp
    join contratos c on c.id = cp.contrato_id
    left join atividades a on a.id = c.atividade_id
   where cp.id = new.produto_id;
  v_ref := 'Produto ' || coalesce(v_produto_num::text,'') || ' — ' || coalesce(substring(v_produto_desc for 80),'')
           || ' (Contrato ' || coalesce(v_cont_numero,'') || ')';

  if old.situacao = 'em_analise' then
    update notificacoes set lida = true, lida_em = now()
     where entidade_id = new.id and tipo = 'produto_para_avaliar' and lida = false;
  end if;

  if new.criado_por is not null then
    if new.situacao = 'em_conferencia' then
      insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
      values (new.criado_por, 'produto_aprovado', 'Produto aprovado tecnicamente — ' || coalesce(v_ativ_codigo,''),
              v_ref || ' foi aprovado tecnicamente e segue para a conferência da coordenação antes do pagamento.',
              false, 'produtos.html', 'contratos_produtos_entregas', new.id);
    elsif new.situacao = 'aprovada' then
      insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
      values (new.criado_por, 'produto_aprovado', 'Produto aprovado — ' || coalesce(v_ativ_codigo,''),
              v_ref || ' foi aprovado e conferido pela coordenação. Segue para pagamento.',
              false, 'produtos.html', 'contratos_produtos_entregas', new.id);
    else
      insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
      values (new.criado_por, 'produto_devolvido', 'Produto devolvido — ' || coalesce(v_ativ_codigo,''),
              v_ref || ' foi devolvido para correção'
                || case when new.despacho_texto is not null then '. Motivo: ' || substring(new.despacho_texto for 200) else '.' end,
              false, 'produtos.html', 'contratos_produtos_entregas', new.id);
    end if;
  end if;

  if new.situacao = 'aprovada' then
    for v_uid in select id from usuarios where perfil in ('financeiro','super_admin') and ativo = true loop
      if v_uid.id <> coalesce(new.criado_por, '00000000-0000-0000-0000-000000000000'::uuid) then
        insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
        values (v_uid.id, 'produto_aguarda_pagamento', 'Produto aguarda pagamento — ' || coalesce(v_ativ_codigo,''),
                v_ref || ' foi aprovado, conferido pela coordenação e aguarda pagamento.',
                false, 'financeiro.html', 'contratos_produtos_entregas', new.id);
      end if;
    end loop;
  end if;
  return new;
end;
$function$;

-- Devolução pela conferência volta a 'em_analise': o aviso próprio sai de fn_conf_devolver
create or replace function public.fn_notificar_avaliacao_produto()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_atividade_id uuid; v_ativ_codigo text; v_produto_desc text; v_produto_num integer; v_cont_numero text;
  v_forn_id uuid; v_forn_nome text; v_pelo_forn boolean := false;
  v_titulo text; v_mensagem text; v_link text; v_uid record; v_notificados uuid[] := '{}';
begin
  if not (
    (tg_op = 'INSERT' and new.situacao = 'em_analise')
    or (tg_op = 'UPDATE' and new.situacao = 'em_analise' and old.situacao is distinct from 'em_analise'
        and old.situacao is distinct from 'em_conferencia')
  ) then
    return new;
  end if;
  select cp.descricao, cp.numero_produto, c.numero, c.atividade_id, a.codigo, c.fornecedor_id, f.nome
    into v_produto_desc, v_produto_num, v_cont_numero, v_atividade_id, v_ativ_codigo, v_forn_id, v_forn_nome
    from public.contratos_produtos cp
    join public.contratos c on c.id = cp.contrato_id
    left join public.atividades a on a.id = c.atividade_id
    left join public.fornecedores f on f.id = c.fornecedor_id
   where cp.id = new.produto_id;
  if new.criado_por is not null then
    select exists (select 1 from public.fornecedor_usuarios fu
                    where fu.fornecedor_id = v_forn_id and fu.usuario_id = new.criado_por and fu.ativo)
      into v_pelo_forn;
    if v_pelo_forn then v_notificados := v_notificados || new.criado_por; end if;
  end if;
  v_titulo   := 'Produto aguardando avaliação — ' || coalesce(v_ativ_codigo,'');
  v_mensagem := 'Produto ' || coalesce(v_produto_num::text,'') || ' — ' || coalesce(v_produto_desc,'') ||
                ' (Contrato ' || coalesce(v_cont_numero,'') || ') foi entregue' ||
                case when v_pelo_forn then ' pelo fornecedor ' || coalesce(v_forn_nome,'') else '' end ||
                ' e aguarda seu parecer.';
  v_link     := 'produtos.html?entrega=' || new.id;
  if v_atividade_id is not null then
    for v_uid in
      select ar.usuario_id from public.atividade_responsaveis ar
        join public.usuarios u on u.id = ar.usuario_id and u.ativo
       where ar.atividade_id = v_atividade_id and ar.ativo = true
         and ar.papel in ('responsavel','substituto') and ar.usuario_id <> all(v_notificados)
    loop
      insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
      values (v_uid.usuario_id, 'produto_para_avaliar', v_titulo, v_mensagem, false, v_link, 'contratos_produtos_entregas', new.id);
      v_notificados := v_notificados || v_uid.usuario_id;
    end loop;
  end if;
  for v_uid in
    select u.id from public.usuarios u where u.perfil = 'super_admin' and u.ativo = true and u.id <> all(v_notificados)
  loop
    insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
    values (v_uid.id, 'produto_para_avaliar', v_titulo, v_mensagem, false, v_link, 'contratos_produtos_entregas', new.id);
  end loop;
  if new.criado_por is not null then
    update public.notificacoes set lida = true, lida_em = now()
     where usuario_id = new.criado_por and tipo = 'produto_devolvido' and lida = false
       and entidade_id in (select e.id from public.contratos_produtos_entregas e
                            where e.produto_id = new.produto_id and e.situacao = 'devolvida' and e.criado_por = new.criado_por);
  end if;
  return new;
end;
$function$;

-- Contrato com produto em conferência não encerra (nem pela aprovação do pedido)
create or replace function public.fn_trg_contrato_guarda_encerramento()
returns trigger language plpgsql set search_path to 'public' as $function$
declare v_efetivar boolean := coalesce(current_setting('dima.encerramento', true), '') = 'efetivar';
begin
  if new.status in ('encerrado','rescindido') and old.status is distinct from new.status
     and exists (select 1 from public.contratos_produtos cp where cp.contrato_id = new.id and cp.situacao = 'em_conferencia') then
    raise exception 'CONFERENCIA_PENDENTE: o contrato % tem produto em conferência da coordenação — conclua ou devolva a conferência antes de encerrar.', new.numero;
  end if;
  if new.status in ('encerrado','rescindido') and old.status is distinct from new.status
     and not v_efetivar
     and exists (select 1 from public.contratos_produtos cp where cp.contrato_id = new.id
                  and cp.situacao in ('pendente','em_analise','entrega_parcial','devolvido')) then
    raise exception 'ENCERRAMENTO_PEDIDO: o contrato % tem produto em aberto — o encerramento precisa ser pedido e aprovado pelo responsável da atividade.', new.numero;
  end if;
  if new.status = 'rescindido' and old.status is distinct from 'rescindido' and not v_efetivar then
    raise exception 'RESCISAO: o contrato % só fica rescindido pela aprovação do pedido de encerramento com termo de distrato.', new.numero;
  end if;
  if old.status = 'rescindido' and new.status is distinct from 'rescindido' and not v_efetivar then
    raise exception 'RESCISAO: o contrato % foi rescindido (distrato) e não muda mais de situação.', new.numero;
  end if;
  if old.status is distinct from new.status and new.status not in ('encerrado','rescindido')
     and not v_efetivar
     and exists (select 1 from public.contrato_encerramento_pedidos p where p.contrato_id = new.id and p.status = 'aguardando')
     and new.status <> 'aguardando_cobertura' then
    raise exception 'ENCERRAMENTO_PEDIDO: o contrato % tem pedido de encerramento aguardando o responsável — cancele o pedido antes de mudar a situação.', new.numero;
  end if;
  return new;
end $function$;

-- Produto em conferência não aparece como "vencendo"
create or replace function public.get_produtos_vencendo(dias_limite integer default 30)
returns table(produto_id uuid, produto_desc text, produto_num integer, contrato_numero text, atividade_cod text,
              dt_vencimento date, dias_restantes integer, situacao text)
language plpgsql security definer as $function$
declare v_perfil text; v_uid uuid := auth.uid();
begin
  select perfil::text into v_perfil from usuarios where id = v_uid;
  return query
  select cp.id, cp.descricao, cp.numero_produto, c.numero::text, a.codigo, cp.dt_vencimento,
         extract(day from cp.dt_vencimento - current_date)::integer, cp.situacao
    from contratos_produtos cp
    join contratos c on c.id = cp.contrato_id
    left join atividades a on a.id = c.atividade_id
   where cp.dt_vencimento is not null
     and cp.dt_vencimento <= current_date + dias_limite
     and cp.situacao not in ('pago', 'cancelado', 'aprovado', 'em_conferencia')
     and (v_perfil = 'super_admin' or v_perfil = 'coordenacao' or a.responsavel_id = v_uid)
   order by cp.dt_vencimento asc;
end;
$function$;

-- ── 5. Conferir ─────────────────────────────────────────────────────────────
-- Valores dos indicadores de pessoas ligados à entrega (pendentes ou confirmados)
create or replace function public.fn_conf_valores_pessoas(p_entrega uuid)
returns numeric[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct m.valor), '{}')
    from produto_matriz_contribuicao m
    join matriz_itens i on i.id = m.matriz_item_id
   where m.produto_id = p_entrega and m.status in ('pendente','confirmado')
     and lower(coalesce(i.unidade, m.unidade, '')) = 'pessoas'
$$;

-- p_dados (matriz):  {itens:[{contrib_id?, matriz_item_id, valor, status:'confirmado'|'rejeitado'}],
--                     sem_contribuicao, justificativa, observacao, ia_sugestao, ia_uso}
-- p_dados (genero):  {marcador, justificativa, pessoas:{mulheres,homens,outro,nao_informado}|null,
--                     observacao, ia_sugestao, ia_uso}
create or replace function public.fn_conf_concluir(p_entrega uuid, p_parte text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_bloq text; v_retro boolean;
  it jsonb; v_c produto_matriz_contribuicao%rowtype; v_item matriz_itens%rowtype;
  v_valor numeric; v_st text; v_itens jsonb := '[]'; v_vistos uuid[] := '{}'; v_novo uuid;
  v_sem boolean; v_just text; v_conf int; v_pend int;
  v_marc int; v_pes jsonb; v_m int; v_h int; v_o int; v_n int; v_tot int; v_vals numeric[];
  v_gen entrega_conferencias%rowtype; v_aprovada boolean := false; v_tarefa uuid; v_id uuid;
begin
  if p_parte not in ('matriz','genero') then raise exception 'CONFERENCIA: parte inválida.'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega for update;
  if e.id is null then raise exception 'CONFERENCIA: entrega não encontrada.'; end if;
  if e.situacao not in ('em_conferencia','aprovada') then
    raise exception 'CONFERENCIA_FORA: esta entrega não está em conferência (situação %).', e.situacao;
  end if;
  v_retro := e.situacao = 'aprovada';
  v_bloq := fn_conf_bloqueio(p_entrega, p_parte, v_uid);
  if v_bloq is not null then raise exception 'CONFERENCIA_SEM_PERMISSAO: %', v_bloq using errcode = '42501'; end if;
  perform set_config('dima.conferencia', 'rpc', true);

  v_just := nullif(btrim(coalesce(p_dados->>'justificativa', '')), '');

  if p_parte = 'matriz' then
    v_sem := coalesce((p_dados->>'sem_contribuicao')::boolean, false);
    for it in select * from jsonb_array_elements(coalesce(p_dados->'itens', '[]'::jsonb)) loop
      v_st := it->>'status';
      if v_st not in ('confirmado','rejeitado') then
        raise exception 'CONFERENCIA_MATRIZ: decida cada indicador (confirmar ou rejeitar).';
      end if;
      v_valor := nullif(it->>'valor', '')::numeric;
      if v_st = 'confirmado' and coalesce(v_valor, 0) <= 0 then
        raise exception 'CONFERENCIA_MATRIZ: informe um valor maior que zero para cada indicador confirmado.';
      end if;
      if nullif(it->>'contrib_id', '') is not null then
        select * into v_c from produto_matriz_contribuicao where id = (it->>'contrib_id')::uuid and produto_id = p_entrega;
        if v_c.id is null or v_c.status = 'cancelado' then
          raise exception 'CONFERENCIA_MATRIZ: um dos vínculos não pertence a esta entrega.';
        end if;
        update produto_matriz_contribuicao
           set status = v_st, valor = case when v_st = 'confirmado' then v_valor else valor end,
               confirmado_por = v_uid, confirmado_em = now()
         where id = v_c.id;
        v_itens := v_itens || jsonb_build_object('contrib_id', v_c.id, 'matriz_item_id', v_c.matriz_item_id,
                     'valor', case when v_st = 'confirmado' then v_valor else v_c.valor end,
                     'valor_antes', v_c.valor, 'status', v_st, 'status_antes', v_c.status);
      else
        if v_st <> 'confirmado' then continue; end if;
        select * into v_item from matriz_itens where id = nullif(it->>'matriz_item_id', '')::uuid and ativo;
        if v_item.id is null then raise exception 'CONFERENCIA_MATRIZ: indicador da Matriz inválido.'; end if;
        insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, observacao, status,
                                                 criado_por, confirmado_por, confirmado_em)
        values (p_entrega, v_item.id, v_valor, v_item.unidade,
                'Incluído na conferência da coordenação' || case when v_retro then ' (retroativa)' else '' end,
                'confirmado', v_uid, v_uid, now())
        returning id into v_novo;
        v_itens := v_itens || jsonb_build_object('contrib_id', v_novo, 'matriz_item_id', v_item.id, 'valor', v_valor,
                                                 'status', 'confirmado', 'status_antes', null);
      end if;
    end loop;

    if exists (select 1 from produto_matriz_contribuicao where produto_id = p_entrega and status = 'confirmado'
                group by matriz_item_id having count(*) > 1) then
      raise exception 'CONFERENCIA_MATRIZ: o mesmo indicador aparece duas vezes — rejeite um deles.';
    end if;

    select count(*) filter (where status = 'pendente'), count(*) filter (where status = 'confirmado')
      into v_pend, v_conf from produto_matriz_contribuicao where produto_id = p_entrega;
    if v_pend > 0 then
      raise exception 'CONFERENCIA_MATRIZ: ainda há % indicador(es) sem decisão.', v_pend;
    end if;
    if v_sem and v_conf > 0 then
      raise exception 'CONFERENCIA_MATRIZ: há indicador confirmado — desmarque "não contribui" ou rejeite os indicadores.';
    end if;
    if not v_sem and v_conf = 0 then
      raise exception 'CONFERENCIA_MATRIZ: confirme ao menos um indicador ou marque que o produto não contribui para a Matriz.';
    end if;
    if v_sem and length(coalesce(v_just, '')) < 10 then
      raise exception 'CONFERENCIA_MATRIZ: explique por que o produto não contribui para a Matriz (10 letras ou mais).';
    end if;

    update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Conferência refeita'
     where entrega_id = p_entrega and parte = 'matriz' and ativo;
    insert into entrega_conferencias (entrega_id, parte, decisao, retroativa, conferido_por, sem_contribuicao, itens,
                                      justificativa, observacao, ia_sugestao, ia_uso)
    values (p_entrega, 'matriz', 'concluida', v_retro, v_uid, v_sem, v_itens, v_just,
            nullif(btrim(coalesce(p_dados->>'observacao', '')), ''), p_dados->'ia_sugestao',
            coalesce(nullif(p_dados->>'ia_uso', ''), 'sem_ia'))
    returning id into v_id;

    -- A Matriz mudou o número de pessoas? A conferência de gênero já feita volta a ficar pendente.
    select * into v_gen from entrega_conferencias where entrega_id = p_entrega and parte = 'genero' and ativo and decisao = 'concluida'
      order by conferido_em desc limit 1;
    if v_gen.id is not null then
      v_vals := fn_conf_valores_pessoas(p_entrega);
      v_tot := coalesce(v_gen.pessoas_mulheres, 0) + coalesce(v_gen.pessoas_homens, 0) + coalesce(v_gen.pessoas_outro, 0)
               + coalesce(v_gen.pessoas_nao_informado, 0);
      if array_length(v_vals, 1) > 0 and (v_gen.pessoas_mulheres is null or not (v_tot::numeric = any(v_vals))) then
        update entrega_conferencias set ativo = false, inativada_em = now(),
               motivo_inativa = 'A conferência da Matriz mudou o número de pessoas — confira de novo as pessoas por sexo.'
         where id = v_gen.id;
        if not v_retro then
          v_tarefa := fn_conf_criar_tarefa(p_entrega, 'genero');
          update contratos_produtos_entregas set conf_tarefa_genero = v_tarefa where id = p_entrega;
        end if;
      end if;
    end if;
  else
    v_marc := nullif(p_dados->>'marcador', '')::int;
    if v_marc is null or v_marc not between 0 and 3 then
      raise exception 'CONFERENCIA_GENERO: escolha o marcador de gênero (0 a 3).';
    end if;
    if length(coalesce(v_just, '')) < 10 then
      raise exception 'CONFERENCIA_GENERO: escreva a justificativa do marcador (10 letras ou mais).';
    end if;
    v_pes := p_dados->'pessoas';
    if v_pes is not null and jsonb_typeof(v_pes) = 'object' then
      v_m := nullif(v_pes->>'mulheres', '')::int; v_h := nullif(v_pes->>'homens', '')::int;
      v_o := coalesce(nullif(v_pes->>'outro', '')::int, 0); v_n := coalesce(nullif(v_pes->>'nao_informado', '')::int, 0);
      if v_m is null or v_h is null or least(v_m, v_h, v_o, v_n) < 0 then
        raise exception 'CONFERENCIA_GENERO: informe quantas mulheres e quantos homens (0 se ninguém).';
      end if;
      v_tot := v_m + v_h + v_o + v_n;
    end if;
    v_vals := fn_conf_valores_pessoas(p_entrega);
    if array_length(v_vals, 1) > 0 then
      if v_tot is null then
        raise exception 'CONFERENCIA_GENERO: o produto tem indicador de pessoas na Matriz — informe as pessoas alcançadas por sexo.';
      end if;
      if not (v_tot::numeric = any(v_vals)) then
        raise exception 'CONFERENCIA_GENERO: a soma por sexo (%) não bate com o indicador de pessoas da Matriz (%).',
          v_tot, array_to_string(v_vals, ', ');
      end if;
    end if;

    update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Conferência refeita'
     where entrega_id = p_entrega and parte = 'genero' and ativo;
    insert into entrega_conferencias (entrega_id, parte, decisao, retroativa, conferido_por, marcador_genero,
                                      pessoas_mulheres, pessoas_homens, pessoas_outro, pessoas_nao_informado,
                                      justificativa, observacao, ia_sugestao, ia_uso)
    values (p_entrega, 'genero', 'concluida', v_retro, v_uid, v_marc, v_m, v_h,
            case when v_tot is null then null else v_o end, case when v_tot is null then null else v_n end,
            v_just, nullif(btrim(coalesce(p_dados->>'observacao', '')), ''), p_dados->'ia_sugestao',
            coalesce(nullif(p_dados->>'ia_uso', ''), 'sem_ia'))
    returning id into v_id;
  end if;

  if not v_retro then
    perform fn_lic_fechar_tarefa(case p_parte when 'matriz' then e.conf_tarefa_matriz else e.conf_tarefa_genero end,
                                 'concluida', v_uid, 'Conferência concluída.');
    -- as duas partes concluídas ⇒ aprovada (gera o lançamento a pagar pelo gatilho de sempre)
    if exists (select 1 from entrega_conferencias where entrega_id = p_entrega and parte = 'matriz' and ativo and decisao = 'concluida')
       and exists (select 1 from entrega_conferencias where entrega_id = p_entrega and parte = 'genero' and ativo and decisao = 'concluida') then
      perform set_config('dima.conferencia', 'concluir', true);
      update contratos_produtos_entregas set situacao = 'aprovada', atualizado_em = now() where id = p_entrega;
      perform set_config('dima.conferencia', 'rpc', true);
      v_aprovada := true;
    end if;
  end if;
  perform set_config('dima.conferencia', '', true);

  return jsonb_build_object('conferencia_id', v_id, 'parte', p_parte, 'retroativa', v_retro, 'aprovada', v_aprovada,
    'produto_id', e.produto_id, 'entrega_id', e.id,
    'evento', case when coalesce(e.tipo_decisao, 'aprovacao_total') = 'aprovacao_parcial' then 'aprovado_parcial' else 'aprovado' end);
end $$;

create or replace function public.fn_conf_devolver(p_entrega uuid, p_parte text, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_bloq text; v_ct uuid; v_ativ uuid;
        v_ref text; v_nome text; r record;
begin
  if p_parte not in ('matriz','genero') then raise exception 'CONFERENCIA: parte inválida.'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega for update;
  if e.id is null or e.situacao <> 'em_conferencia' then
    raise exception 'CONFERENCIA_FORA: só entrega em conferência pode ser devolvida à avaliação técnica.';
  end if;
  v_bloq := fn_conf_bloqueio(p_entrega, p_parte, v_uid);
  if v_bloq is not null then raise exception 'CONFERENCIA_SEM_PERMISSAO: %', v_bloq using errcode = '42501'; end if;
  if length(btrim(coalesce(p_motivo, ''))) < 20 then
    raise exception 'CONFERENCIA_MOTIVO: explique o motivo da devolução (20 letras ou mais).';
  end if;
  v_nome := case p_parte when 'matriz' then 'Matriz' else 'gênero' end;
  perform set_config('dima.conferencia', 'rpc', true);
  update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Devolvida à avaliação técnica'
   where entrega_id = p_entrega and ativo;
  insert into entrega_conferencias (entrega_id, parte, decisao, conferido_por, ativo, inativada_em, motivo_inativa, justificativa)
  values (p_entrega, p_parte, 'devolvida', v_uid, false, now(), 'Devolução', btrim(p_motivo));
  perform fn_lic_fechar_tarefa(e.conf_tarefa_matriz, 'cancelada', v_uid, 'Devolvida à avaliação técnica (conferência de ' || v_nome || '): ' || btrim(p_motivo));
  perform fn_lic_fechar_tarefa(e.conf_tarefa_genero, 'cancelada', v_uid, 'Devolvida à avaliação técnica (conferência de ' || v_nome || '): ' || btrim(p_motivo));
  perform set_config('dima.conferencia', 'devolver', true);
  update contratos_produtos_entregas
     set situacao = 'em_analise', conf_tarefa_matriz = null, conf_tarefa_genero = null, conferencia_iniciada_em = null,
         atualizado_em = now()
   where id = p_entrega;
  perform set_config('dima.conferencia', '', true);

  -- aviso a quem avaliou e aos responsáveis/substitutos da atividade
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  select c.atividade_id, 'Produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ')'
    into v_ativ, v_ref from contratos c join contratos_produtos cp on cp.id = e.produto_id where c.id = v_ct;
  for r in
    select distinct x.uid from (
      select e.despachado_por as uid
      union all
      select ar.usuario_id from atividade_responsaveis ar
       where ar.atividade_id = v_ativ and ar.ativo and ar.papel in ('responsavel','substituto')) x
    join usuarios u on u.id = x.uid and u.ativo
    where x.uid is not null and x.uid <> v_uid
  loop
    insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
    values (r.uid, 'produto_para_avaliar', 'Conferência devolveu o produto à avaliação — ' || v_ref,
            'A conferência de ' || v_nome || ' devolveu ' || v_ref || ' à avaliação técnica. Motivo: ' || left(btrim(p_motivo), 300),
            false, 'produtos.html?entrega=' || p_entrega, 'contratos_produtos_entregas', p_entrega);
  end loop;
  return jsonb_build_object('entrega_id', p_entrega, 'situacao', 'em_analise');
end $$;

-- ── 6. Designação (super_admin) ─────────────────────────────────────────────
create or replace function public.fn_conf_designar(p_parte text, p_usuario uuid, p_papel text, p_ativo boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ant uuid;
begin
  if not exists (select 1 from usuarios where id = v_uid and perfil = 'super_admin' and ativo) then
    raise exception 'CONFERENCIA_SEM_PERMISSAO: só o super_admin designa quem confere.' using errcode = '42501';
  end if;
  if p_parte not in ('matriz','genero') or coalesce(p_papel, '') not in ('titular','reserva') then
    raise exception 'CONFERENCIA: parte ou papel inválido.';
  end if;
  if not exists (select 1 from usuarios where id = p_usuario and ativo) then
    raise exception 'CONFERENCIA: escolha uma pessoa ativa.';
  end if;
  if exists (select 1 from fornecedor_usuarios where usuario_id = p_usuario and ativo) then
    raise exception 'CONFERENCIA: pessoa ligada a fornecedor não confere produtos.';
  end if;
  -- a pessoa sai da parte (ou muda de papel): a designação anterior fica inativa
  update produto_conferentes set ativo = false, desativado_por = v_uid, desativado_em = now()
   where parte = p_parte and usuario_id = p_usuario and ativo;
  if p_ativo then
    if p_papel = 'titular' then
      -- o titular anterior passa a reserva
      select usuario_id into v_ant from produto_conferentes where parte = p_parte and papel = 'titular' and ativo;
      if v_ant is not null then
        update produto_conferentes set ativo = false, desativado_por = v_uid, desativado_em = now()
         where parte = p_parte and papel = 'titular' and ativo;
        insert into produto_conferentes (parte, usuario_id, papel, designado_por) values (p_parte, v_ant, 'reserva', v_uid);
      end if;
    end if;
    insert into produto_conferentes (parte, usuario_id, papel, designado_por) values (p_parte, p_usuario, p_papel, v_uid);
  end if;
  return public.fn_conf_conferentes();
end $$;

create or replace function public.fn_conf_conferentes()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'parte', c.parte, 'papel', c.papel, 'usuario_id', c.usuario_id,
           'nome', u.nome_completo, 'ativo_usuario', u.ativo, 'designado_em', c.designado_em)
           order by c.parte, (c.papel = 'titular') desc, c.designado_em), '[]')
    from produto_conferentes c join usuarios u on u.id = c.usuario_id
   where c.ativo and auth.uid() is not null
$$;

-- ── 7. Leitura para a tela ──────────────────────────────────────────────────
create or replace function public.fn_conf_pode_ver(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where id = p_uid and ativo and perfil in ('super_admin','coordenacao'))
      or exists (select 1 from produto_conferentes c where c.usuario_id = p_uid and c.ativo)
$$;

-- p_modo: 'atual' = em conferência; 'historico' = já aprovadas com alguma parte sem conferência
create or replace function public.fn_conf_fila(p_modo text default 'atual')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if not fn_conf_pode_ver(v_uid) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'ordem')
      from (
        select jsonb_build_object(
          'ordem', coalesce(to_char(e.conferencia_iniciada_em, 'YYYYMMDDHH24MISS'), to_char(e.despachado_em, 'YYYYMMDDHH24MISS'), ''),
          'entrega_id', e.id, 'produto_id', e.produto_id, 'numero_entrega', e.numero_entrega,
          'situacao', e.situacao, 'tipo_decisao', e.tipo_decisao, 'pct_entregue', e.pct_entregue,
          'valor_entregue', e.valor_entregue, 'despacho_numero', e.despacho_numero,
          'despachado_em', e.despachado_em, 'despachado_por', ud.nome_completo,
          'iniciada_em', e.conferencia_iniciada_em,
          'numero_produto', cp.numero_produto, 'descricao', cp.descricao,
          'contrato_id', c.id, 'contrato_numero', c.numero, 'atividade_codigo', a.codigo, 'fornecedor', f.nome,
          'partes', jsonb_build_object(
            'matriz', (select jsonb_build_object('feita', true, 'por', u.nome_completo, 'em', k.conferido_em, 'sem_contribuicao', k.sem_contribuicao)
                         from entrega_conferencias k join usuarios u on u.id = k.conferido_por
                        where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida' limit 1),
            'genero', (select jsonb_build_object('feita', true, 'por', u.nome_completo, 'em', k.conferido_em, 'marcador', k.marcador_genero)
                         from entrega_conferencias k join usuarios u on u.id = k.conferido_por
                        where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida' limit 1)),
          'bloqueio', jsonb_build_object('matriz', fn_conf_bloqueio(e.id, 'matriz', v_uid),
                                         'genero', fn_conf_bloqueio(e.id, 'genero', v_uid)),
          'pendentes_matriz', (select count(*) from produto_matriz_contribuicao m where m.produto_id = e.id and m.status = 'pendente')
        ) as x
          from contratos_produtos_entregas e
          join contratos_produtos cp on cp.id = e.produto_id
          join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
          left join atividades a on a.id = c.atividade_id
          left join fornecedores f on f.id = c.fornecedor_id
          left join usuarios ud on ud.id = e.despachado_por
         where (p_modo = 'atual' and e.situacao = 'em_conferencia')
            or (p_modo = 'historico' and e.situacao = 'aprovada'
                and (not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida')
                  or not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida')))
      ) q), '[]'::jsonb);
end $$;

-- Resumo para os números do topo e o andamento do histórico
create or replace function public.fn_conf_resumo()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not fn_conf_pode_ver(auth.uid()) then '{}'::jsonb else jsonb_build_object(
    'em_conferencia', (select count(*) from contratos_produtos_entregas where situacao = 'em_conferencia'),
    'aprovadas', (select count(*) from contratos_produtos_entregas where situacao = 'aprovada'),
    'aprovadas_completas', (select count(*) from contratos_produtos_entregas e where e.situacao = 'aprovada'
        and exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida')
        and exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida')),
    'eu_conferente', exists (select 1 from produto_conferentes c where c.usuario_id = auth.uid() and c.ativo),
    'minhas_partes', coalesce((select jsonb_agg(distinct c.parte) from produto_conferentes c where c.usuario_id = auth.uid() and c.ativo), '[]')
  ) end
$$;

create or replace function public.fn_conf_detalhe(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_ct uuid;
begin
  if not fn_conf_pode_ver(v_uid) then raise exception 'CONFERENCIA_SEM_PERMISSAO: sem acesso à conferência.' using errcode = '42501'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega;
  if e.id is null then raise exception 'CONFERENCIA: entrega não encontrada.'; end if;
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  return jsonb_build_object(
    'entrega', jsonb_build_object('id', e.id, 'produto_id', e.produto_id, 'numero_entrega', e.numero_entrega, 'situacao', e.situacao,
       'tipo_decisao', e.tipo_decisao, 'pct_entregue', e.pct_entregue, 'valor_entregue', e.valor_entregue,
       'despacho_numero', e.despacho_numero, 'despacho_texto', e.despacho_texto, 'despachado_em', e.despachado_em,
       'despachado_por', (select nome_completo from usuarios where id = e.despachado_por),
       'arquivo_url', e.arquivo_url, 'arquivo_nome', e.arquivo_nome,
       'nota_tecnica_url', e.nota_tecnica_url, 'nota_tecnica_nome', e.nota_tecnica_nome,
       'iniciada_em', e.conferencia_iniciada_em),
    'produto', (select jsonb_build_object('numero_produto', cp.numero_produto, 'descricao', cp.descricao, 'valor_brl', cp.valor_brl)
                  from contratos_produtos cp where cp.id = e.produto_id),
    'contrato', (select jsonb_build_object('id', c.id, 'numero', c.numero, 'objeto', c.objeto_pt, 'atividade', a.codigo,
                        'atividade_nome', a.nome_pt, 'fornecedor', f.nome)
                   from contratos c left join atividades a on a.id = c.atividade_id left join fornecedores f on f.id = c.fornecedor_id
                  where c.id = v_ct),
    'documentos', coalesce((select jsonb_agg(jsonb_build_object('url', d.arquivo_url, 'nome', d.arquivo_nome, 'tipo', d.tipo_documento) order by d.inserido_em)
                              from entrega_documentos d where d.entrega_id = e.id), '[]'),
    'contribuicoes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'matriz_item_id', m.matriz_item_id, 'valor', m.valor,
                        'status', m.status, 'observacao', m.observacao, 'unidade', coalesce(i.unidade, m.unidade),
                        'indicador', i.indicador, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo,
                        'criado_por', u.nome_completo) order by m.criado_em)
                     from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
                     left join usuarios u on u.id = m.criado_por
                    where m.produto_id = e.id and m.status <> 'cancelado'), '[]'),
    'indicadores', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo,
                        'posicao', i.pos, 'indicador', i.indicador, 'unidade', i.unidade, 'meta', i.meta_numerica)
                        order by i.resultado, i.produto_codigo, i.pos)
                     from (select mi.*, row_number() over (partition by mi.produto_codigo order by mi.ordem) pos
                             from matriz_itens mi where mi.ativo) i), '[]'),
    'conferencias', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'parte', k.parte, 'decisao', k.decisao, 'ativo', k.ativo,
                        'retroativa', k.retroativa, 'por', u.nome_completo, 'em', k.conferido_em, 'sem_contribuicao', k.sem_contribuicao,
                        'itens', k.itens, 'marcador', k.marcador_genero, 'mulheres', k.pessoas_mulheres, 'homens', k.pessoas_homens,
                        'outro', k.pessoas_outro, 'nao_informado', k.pessoas_nao_informado, 'justificativa', k.justificativa,
                        'observacao', k.observacao, 'motivo_inativa', k.motivo_inativa, 'ia_uso', k.ia_uso) order by k.conferido_em desc)
                     from entrega_conferencias k join usuarios u on u.id = k.conferido_por where k.entrega_id = e.id), '[]'),
    'valores_pessoas', to_jsonb(fn_conf_valores_pessoas(e.id)),
    'bloqueio', jsonb_build_object('matriz', fn_conf_bloqueio(e.id, 'matriz', v_uid), 'genero', fn_conf_bloqueio(e.id, 'genero', v_uid))
  );
end $$;

-- ── 8. Permissões das funções ───────────────────────────────────────────────
revoke execute on function public.fn_conf_designados(text) from public, anon, authenticated;
revoke execute on function public.fn_conf_alvos(uuid, text) from public, anon, authenticated;
revoke execute on function public.fn_conf_criar_tarefa(uuid, text) from public, anon, authenticated;
revoke execute on function public.fn_conf_valores_pessoas(uuid) from public, anon, authenticated;
revoke execute on function public.fn_conf_bloqueio(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.fn_conf_pode_ver(uuid) from public, anon, authenticated;
revoke execute on function public.fn_conf_concluir(uuid, text, jsonb) from public, anon;
revoke execute on function public.fn_conf_devolver(uuid, text, text) from public, anon;
revoke execute on function public.fn_conf_designar(text, uuid, text, boolean) from public, anon;
revoke execute on function public.fn_conf_conferentes() from public, anon;
revoke execute on function public.fn_conf_fila(text) from public, anon;
revoke execute on function public.fn_conf_resumo() from public, anon;
revoke execute on function public.fn_conf_detalhe(uuid) from public, anon;
grant execute on function public.fn_conf_concluir(uuid, text, jsonb) to authenticated;
grant execute on function public.fn_conf_devolver(uuid, text, text) to authenticated;
grant execute on function public.fn_conf_designar(text, uuid, text, boolean) to authenticated;
grant execute on function public.fn_conf_conferentes() to authenticated;
grant execute on function public.fn_conf_fila(text) to authenticated;
grant execute on function public.fn_conf_resumo() to authenticated;
grant execute on function public.fn_conf_detalhe(uuid) to authenticated;

-- ── 9. Designação inicial (decisão do dono, 28/11/2026): Luciana = Matriz, Larisse = gênero ──
insert into public.produto_conferentes (parte, usuario_id, papel)
select 'matriz', u.id, 'titular' from public.usuarios u
 where u.nome_completo = 'Luciana Cristina Rôla de Souza' and u.ativo
   and not exists (select 1 from public.produto_conferentes c where c.parte = 'matriz' and c.papel = 'titular' and c.ativo);
insert into public.produto_conferentes (parte, usuario_id, papel)
select 'genero', u.id, 'titular' from public.usuarios u
 where u.nome_completo = 'Larisse Cristine Sá Costa Cruz' and u.ativo
   and not exists (select 1 from public.produto_conferentes c where c.parte = 'genero' and c.papel = 'titular' and c.ativo);
