-- Conferência de gênero das entregas: pessoas alcançadas por COR OU RAÇA (29/11/2026, opção A aprovada pelo super_admin)
-- Motivo: o ODS 18 (Igualdade Étnico-Racial) foi ligado aos indicadores Diversidade de participantes (ordem 90) e
-- Capacitações inclusivas (ordem 140) com a condição de a contagem trazer cor/raça (migração 20261205_matriz_ods18).
--  * entrega_conferencias ganha 6 totais (categorias do IBGE, as mesmas da lista de presença) — só números, ninguém identificado.
--  * Obrigatório quando a entrega alimenta indicador de PESSOAS ligado ao ODS 18 (fn_conf_valores_pessoas_raca);
--    a soma tem de bater com o indicador e com a soma por sexo (são as mesmas pessoas). Nos demais, opcional.
--  * A Matriz mudar o número de pessoas reabre a conferência de gênero também pela raça (como já fazia pelo sexo).
--  * Capacitações inclusivas (ordem 140) passa de "membros" para "pessoas", senão a regra da soma não vale para ela.
--  * Detalhe, relatório e auditor passam a ler a contagem por cor/raça.

alter table public.entrega_conferencias
  add column if not exists pessoas_branca            integer check (pessoas_branca >= 0),
  add column if not exists pessoas_preta             integer check (pessoas_preta >= 0),
  add column if not exists pessoas_parda             integer check (pessoas_parda >= 0),
  add column if not exists pessoas_amarela           integer check (pessoas_amarela >= 0),
  add column if not exists pessoas_indigena          integer check (pessoas_indigena >= 0),
  add column if not exists pessoas_raca_nao_informado integer check (pessoas_raca_nao_informado >= 0);

comment on column public.entrega_conferencias.pessoas_branca is
  'Pessoas alcançadas por cor ou raça (IBGE), só totais. Obrigatório se a entrega alimenta indicador de pessoas ligado ao ODS 18.';

update public.matriz_itens set unidade = 'pessoas', atualizado_em = now()
 where ativo and ordem = 140 and lower(coalesce(unidade, '')) = 'membros';

-- Valores dos indicadores de pessoas ligados ao ODS 18 nesta entrega (pendentes ou confirmados)
create or replace function public.fn_conf_valores_pessoas_raca(p_entrega uuid)
 returns numeric[]
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(array_agg(distinct m.valor), '{}')
    from produto_matriz_contribuicao m
    join matriz_itens i on i.id = m.matriz_item_id
   where m.produto_id = p_entrega and m.status in ('pendente','confirmado')
     and lower(coalesce(i.unidade, m.unidade, '')) = 'pessoas'
     and '18' = any(coalesce(i.ods, '{}'::text[]))
$function$;
revoke execute on function public.fn_conf_valores_pessoas_raca(uuid) from public, anon, authenticated;

-- Soma por cor/raça de uma conferência (null se não informada)
create or replace function public.fn_conf_total_raca(k public.entrega_conferencias)
 returns integer
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case when num_nonnulls(k.pessoas_branca, k.pessoas_preta, k.pessoas_parda, k.pessoas_amarela, k.pessoas_indigena,
                                k.pessoas_raca_nao_informado) = 0 then null
              else coalesce(k.pessoas_branca,0) + coalesce(k.pessoas_preta,0) + coalesce(k.pessoas_parda,0)
                 + coalesce(k.pessoas_amarela,0) + coalesce(k.pessoas_indigena,0) + coalesce(k.pessoas_raca_nao_informado,0) end
$function$;
revoke execute on function public.fn_conf_total_raca(public.entrega_conferencias) from public, anon, authenticated;

-- O registro da conferência não se altera (agora com as colunas de cor/raça)
create or replace function public.fn_trg_conferencia_imutavel()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if coalesce(current_setting('dima.conferencia', true), '') = '' then
    raise exception 'CONFERENCIA_IMUTAVEL: o registro da conferência não se altera.';
  end if;
  if (new.entrega_id, new.parte, new.decisao, new.retroativa, new.conferido_por, new.conferido_em,
      new.sem_contribuicao, new.itens, new.marcador_genero, new.pessoas_mulheres, new.pessoas_homens,
      new.pessoas_outro, new.pessoas_nao_informado, new.justificativa, new.observacao, new.ia_sugestao, new.ia_uso,
      new.pessoas_branca, new.pessoas_preta, new.pessoas_parda, new.pessoas_amarela, new.pessoas_indigena, new.pessoas_raca_nao_informado)
     is distinct from
     (old.entrega_id, old.parte, old.decisao, old.retroativa, old.conferido_por, old.conferido_em,
      old.sem_contribuicao, old.itens, old.marcador_genero, old.pessoas_mulheres, old.pessoas_homens,
      old.pessoas_outro, old.pessoas_nao_informado, old.justificativa, old.observacao, old.ia_sugestao, old.ia_uso,
      old.pessoas_branca, old.pessoas_preta, old.pessoas_parda, old.pessoas_amarela, old.pessoas_indigena, old.pessoas_raca_nao_informado) then
    raise exception 'CONFERENCIA_IMUTAVEL: só a marcação de ativa/inativa muda.';
  end if;
  return new;
end $function$;

create or replace function public.fn_conf_concluir(p_entrega uuid, p_parte text, p_dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_bloq text; v_retro boolean;
  it jsonb; v_c produto_matriz_contribuicao%rowtype; v_item matriz_itens%rowtype;
  v_valor numeric; v_st text; v_itens jsonb := '[]'; v_novo uuid;
  v_sem boolean; v_just text; v_conf int; v_pend int;
  v_marc int; v_pes jsonb; v_m int; v_h int; v_o int; v_n int; v_tot int; v_vals numeric[];
  v_ra jsonb; v_rb int; v_rp int; v_rd int; v_ram int; v_ri int; v_rn int; v_rtot int; v_vr numeric[]; v_gtot int;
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

    -- A Matriz mudou o número de pessoas? A conferência de gênero já feita volta a ficar pendente
    -- (pela soma por sexo ou, em indicador ligado ao ODS 18, pela soma por cor/raça).
    select * into v_gen from entrega_conferencias where entrega_id = p_entrega and parte = 'genero' and ativo and decisao = 'concluida'
      order by conferido_em desc limit 1;
    if v_gen.id is not null then
      v_vals := fn_conf_valores_pessoas(p_entrega);
      v_vr := fn_conf_valores_pessoas_raca(p_entrega);
      v_tot := coalesce(v_gen.pessoas_mulheres, 0) + coalesce(v_gen.pessoas_homens, 0) + coalesce(v_gen.pessoas_outro, 0)
               + coalesce(v_gen.pessoas_nao_informado, 0);
      v_rtot := fn_conf_total_raca(v_gen);
      if (array_length(v_vals, 1) > 0 and (v_gen.pessoas_mulheres is null or not (v_tot::numeric = any(v_vals))))
         or (array_length(v_vr, 1) > 0 and (v_rtot is null or not (v_rtot::numeric = any(v_vr)))) then
        update entrega_conferencias set ativo = false, inativada_em = now(),
               motivo_inativa = 'A conferência da Matriz mudou o número de pessoas — confira de novo as pessoas por sexo e por cor ou raça.'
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

    -- cor ou raça (IBGE): obrigatória em indicador de pessoas ligado ao ODS 18; nos demais, opcional
    v_ra := p_dados->'raca';
    if v_ra is not null and jsonb_typeof(v_ra) = 'object' then
      v_rb := coalesce(nullif(v_ra->>'branca', '')::int, 0); v_rp := coalesce(nullif(v_ra->>'preta', '')::int, 0);
      v_rd := coalesce(nullif(v_ra->>'parda', '')::int, 0); v_ram := coalesce(nullif(v_ra->>'amarela', '')::int, 0);
      v_ri := coalesce(nullif(v_ra->>'indigena', '')::int, 0); v_rn := coalesce(nullif(v_ra->>'nao_informado', '')::int, 0);
      if least(v_rb, v_rp, v_rd, v_ram, v_ri, v_rn) < 0 then
        raise exception 'CONFERENCIA_GENERO: as pessoas por cor ou raça não podem ser negativas.';
      end if;
      v_rtot := v_rb + v_rp + v_rd + v_ram + v_ri + v_rn;
    end if;
    v_vr := fn_conf_valores_pessoas_raca(p_entrega);
    if array_length(v_vr, 1) > 0 then
      if v_rtot is null then
        raise exception 'CONFERENCIA_GENERO: o produto alimenta indicador ligado ao ODS 18 (igualdade étnico-racial) — informe as pessoas alcançadas por cor ou raça.';
      end if;
      if not (v_rtot::numeric = any(v_vr)) then
        raise exception 'CONFERENCIA_GENERO: a soma por cor ou raça (%) não bate com o indicador de pessoas da Matriz (%).',
          v_rtot, array_to_string(v_vr, ', ');
      end if;
    end if;
    if v_rtot is not null and v_tot is not null and v_rtot <> v_tot then
      raise exception 'CONFERENCIA_GENERO: a soma por cor ou raça (%) é diferente da soma por sexo (%) — são as mesmas pessoas.', v_rtot, v_tot;
    end if;

    update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Conferência refeita'
     where entrega_id = p_entrega and parte = 'genero' and ativo;
    insert into entrega_conferencias (entrega_id, parte, decisao, retroativa, conferido_por, marcador_genero,
                                      pessoas_mulheres, pessoas_homens, pessoas_outro, pessoas_nao_informado,
                                      pessoas_branca, pessoas_preta, pessoas_parda, pessoas_amarela, pessoas_indigena,
                                      pessoas_raca_nao_informado,
                                      justificativa, observacao, ia_sugestao, ia_uso)
    values (p_entrega, 'genero', 'concluida', v_retro, v_uid, v_marc, v_m, v_h,
            case when v_tot is null then null else v_o end, case when v_tot is null then null else v_n end,
            v_rb, v_rp, v_rd, v_ram, v_ri, v_rn,
            v_just, nullif(btrim(coalesce(p_dados->>'observacao', '')), ''), p_dados->'ia_sugestao',
            coalesce(nullif(p_dados->>'ia_uso', ''), 'sem_ia'))
    returning id into v_id;
  end if;

  if not v_retro then
    perform fn_lic_fechar_tarefa(case p_parte when 'matriz' then e.conf_tarefa_matriz else e.conf_tarefa_genero end,
                                 'concluida', v_uid, 'Conferência concluída.');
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
end $function$;

create or replace function public.fn_conf_detalhe(p_entrega uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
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
                        'ods18', '18' = any(coalesce(i.ods, '{}'::text[])),
                        'criado_por', u.nome_completo) order by m.criado_em)
                     from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
                     left join usuarios u on u.id = m.criado_por
                    where m.produto_id = e.id and m.status <> 'cancelado'), '[]'),
    'indicadores', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo,
                        'posicao', i.pos, 'indicador', i.indicador, 'unidade', i.unidade, 'meta', i.meta_numerica,
                        'ods18', '18' = any(coalesce(i.ods, '{}'::text[])))
                        order by i.resultado, i.produto_codigo, i.pos)
                     from (select mi.*, row_number() over (partition by mi.produto_codigo order by mi.ordem) pos
                             from matriz_itens mi where mi.ativo) i), '[]'),
    'conferencias', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'parte', k.parte, 'decisao', k.decisao, 'ativo', k.ativo,
                        'retroativa', k.retroativa, 'por', u.nome_completo, 'em', k.conferido_em, 'sem_contribuicao', k.sem_contribuicao,
                        'itens', k.itens, 'marcador', k.marcador_genero, 'mulheres', k.pessoas_mulheres, 'homens', k.pessoas_homens,
                        'outro', k.pessoas_outro, 'nao_informado', k.pessoas_nao_informado,
                        'raca', case when fn_conf_total_raca(k) is null then null else jsonb_build_object(
                          'branca', k.pessoas_branca, 'preta', k.pessoas_preta, 'parda', k.pessoas_parda, 'amarela', k.pessoas_amarela,
                          'indigena', k.pessoas_indigena, 'nao_informado', k.pessoas_raca_nao_informado) end,
                        'justificativa', k.justificativa,
                        'observacao', k.observacao, 'motivo_inativa', k.motivo_inativa, 'ia_uso', k.ia_uso) order by k.conferido_em desc)
                     from entrega_conferencias k join usuarios u on u.id = k.conferido_por where k.entrega_id = e.id), '[]'),
    'valores_pessoas', to_jsonb(fn_conf_valores_pessoas(e.id)),
    'valores_pessoas_raca', to_jsonb(fn_conf_valores_pessoas_raca(e.id)),
    'bloqueio', jsonb_build_object('matriz', fn_conf_bloqueio(e.id, 'matriz', v_uid), 'genero', fn_conf_bloqueio(e.id, 'genero', v_uid))
  );
end $function$;

create or replace function public.fn_rel_conferencias(p_ini date default null::date, p_fim date default null::date)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_uid uuid := auth.uid();
begin
  if not (fn_conf_pode_ver(v_uid) or coalesce(tem_permissao('relatorios_produtos'), false)
          or coalesce(tem_permissao('relatorios_matriz'), false)) then
    raise exception 'CONFERENCIA_SEM_PERMISSAO: sem acesso aos relatórios da conferência.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x order by x->>'contrato_numero', (x->>'numero_produto')::int nulls last, (x->>'numero_entrega')::int)
      from (
        select jsonb_build_object(
          'entrega_id', e.id, 'produto_id', e.produto_id, 'numero_entrega', e.numero_entrega, 'situacao', e.situacao,
          'tipo_decisao', e.tipo_decisao, 'pct_entregue', e.pct_entregue, 'valor_entregue', e.valor_entregue,
          'despachado_em', e.despachado_em, 'iniciada_em', e.conferencia_iniciada_em,
          'numero_produto', cp.numero_produto, 'descricao', cp.descricao, 'situacao_produto', cp.situacao,
          'contrato_numero', c.numero, 'fornecedor', f.nome,
          'atividade_id', a.id, 'atividade_codigo', a.codigo, 'resultado', r.codigo,
          'matriz', (select jsonb_build_object('por', u.nome_completo, 'em', k.conferido_em, 'retroativa', k.retroativa,
                              'sem_contribuicao', k.sem_contribuicao, 'ia_uso', k.ia_uso, 'justificativa', k.justificativa)
                       from entrega_conferencias k join usuarios u on u.id = k.conferido_por
                      where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida'
                      order by k.conferido_em desc limit 1),
          'genero', (select jsonb_build_object('por', u.nome_completo, 'em', k.conferido_em, 'retroativa', k.retroativa,
                              'marcador', k.marcador_genero, 'justificativa', k.justificativa, 'ia_uso', k.ia_uso,
                              'mulheres', k.pessoas_mulheres, 'homens', k.pessoas_homens, 'outro', k.pessoas_outro,
                              'nao_informado', k.pessoas_nao_informado,
                              'raca', case when fn_conf_total_raca(k) is null then null else jsonb_build_object(
                                'branca', k.pessoas_branca, 'preta', k.pessoas_preta, 'parda', k.pessoas_parda,
                                'amarela', k.pessoas_amarela, 'indigena', k.pessoas_indigena,
                                'nao_informado', k.pessoas_raca_nao_informado) end)
                       from entrega_conferencias k join usuarios u on u.id = k.conferido_por
                      where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida'
                      order by k.conferido_em desc limit 1),
          'genero_revisar', exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero'
                                      and k.decisao = 'concluida' and not k.ativo and k.motivo_inativa like 'A conferência da Matriz mudou%')
                            and not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero'
                                      and k.ativo and k.decisao = 'concluida'),
          'devolucoes', (select count(*) from entrega_conferencias k where k.entrega_id = e.id and k.decisao = 'devolvida'),
          'indicadores', coalesce((select jsonb_agg(jsonb_build_object('matriz_item_id', m.matriz_item_id, 'valor', m.valor,
                              'unidade', coalesce(i.unidade, m.unidade), 'ods18', '18' = any(coalesce(i.ods, '{}'::text[]))))
                       from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
                      where m.produto_id = e.id and m.status = 'confirmado'), '[]')
        ) as x
          from contratos_produtos_entregas e
          join contratos_produtos cp on cp.id = e.produto_id
          join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
          left join fornecedores f on f.id = c.fornecedor_id
          left join atividades a on a.id = c.atividade_id
          left join resultados r on r.id = a.resultado_id
         where e.situacao in ('em_conferencia','aprovada')
           and (p_ini is null or coalesce(e.despachado_em, e.criado_em)::date >= p_ini)
           and (p_fim is null or coalesce(e.despachado_em, e.criado_em)::date <= p_fim)
      ) q), '[]'::jsonb);
end $function$;

-- Auditor: o que já existia + entrega com indicador ligado ao ODS 18 sem a contagem por cor/raça
create or replace function public.fn_auditoria_conferencia()
 returns table(severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare n int; v_rot text;
begin
  return query
  select 'critico'::text,
         'Conferência: produto aprovado sem a conferência da coordenação',
         'A entrega ' || e.numero_entrega || ' do produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '')
           || ') está aprovada, mas falta a conferência de ' ||
           concat_ws(' e ',
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.decisao = 'concluida') then 'Matriz' end,
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.decisao = 'concluida') then 'gênero' end)
           || '. A aprovação só deveria acontecer pela conclusão das duas conferências.',
         'Verificar quem mudou a situação da entrega (trilha) e fazer a conferência que falta em Produtos Entregues › Completar histórico.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.situacao = 'aprovada' and e.conferencia_iniciada_em is not null
     and (not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.decisao = 'concluida')
       or not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.decisao = 'concluida'));

  return query
  select case when now() - e.conferencia_iniciada_em > interval '15 days' then 'alto' else 'medio' end,
         'Conferência: produto parado na conferência da coordenação',
         'O produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ') está em conferência há '
           || extract(day from now() - e.conferencia_iniciada_em)::int || ' dias. Falta: ' ||
           concat_ws(' e ',
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida') then 'Matriz' end,
             case when not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida') then 'gênero' end)
           || '. O pagamento só sai depois das duas.',
         'Lembrar a conferente ou passar para a reserva em Produtos Entregues › Quem confere.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.situacao = 'em_conferencia' and e.conferencia_iniciada_em < now() - interval '7 days';

  for v_rot in select unnest(array['matriz','genero']) loop
    if not exists (select 1 from produto_conferentes p join usuarios u on u.id = p.usuario_id and u.ativo
                    where p.ativo and p.parte = v_rot) then
      return query select 'alto'::text,
        'Conferência: ninguém designado para conferir ' || case v_rot when 'matriz' then 'a Matriz' else 'gênero' end,
        'Não há titular nem reserva ativa para a conferência de ' || case v_rot when 'matriz' then 'Matriz de Resultados' else 'gênero' end
          || '. As tarefas vão para os super_admins e os produtos podem ficar parados antes do pagamento.',
        'O super_admin deve designar titular e reserva em Produtos Entregues › Quem confere.',
        'produto_conferentes', null::uuid, 'Quem confere';
    end if;
  end loop;

  for v_rot in select unnest(array['matriz','genero']) loop
    if (select count(*) from produto_conferentes p join usuarios u on u.id = p.usuario_id and u.ativo
         where p.ativo and p.parte = v_rot) = 1 then
      return query select 'baixo'::text,
        'Conferência: sem reserva para ' || case v_rot when 'matriz' then 'a Matriz' else 'gênero' end,
        'Só uma pessoa confere ' || case v_rot when 'matriz' then 'a Matriz' else 'gênero' end
          || '. Se ela fizer a avaliação técnica de um produto, ou estiver ausente, a conferência fica com os super_admins.',
        'Designar uma reserva em Produtos Entregues › Quem confere.',
        'produto_conferentes', null::uuid, 'Quem confere';
    end if;
  end loop;

  return query
  select 'medio'::text,
         'Conferência: pessoas por sexo precisam ser revistas',
         'A conferência da Matriz do produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '')
           || ') mudou o número de pessoas depois da conferência de gênero, que perdeu efeito.',
         'Refazer a conferência de gênero em Produtos Entregues › Completar histórico.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.situacao = 'aprovada'
     and exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.decisao = 'concluida'
                   and not k.ativo and k.motivo_inativa like 'A conferência da Matriz mudou%')
     and not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida');

  return query
  select 'medio'::text,
         'Conferência: soma por sexo diferente do indicador de pessoas',
         'No produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ') a conferência de gênero soma '
           || (coalesce(k.pessoas_mulheres,0) + coalesce(k.pessoas_homens,0) + coalesce(k.pessoas_outro,0) + coalesce(k.pessoas_nao_informado,0))
           || ' pessoa(s), mas a Matriz registra ' || array_to_string(fn_conf_valores_pessoas(e.id), ' ou ') || '.',
         'Conferir a lista de presença e refazer a conferência da Matriz ou a de gênero.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from entrega_conferencias k
    join contratos_produtos_entregas e on e.id = k.entrega_id
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where k.parte = 'genero' and k.ativo and k.decisao = 'concluida' and k.pessoas_mulheres is not null
     and coalesce(array_length(fn_conf_valores_pessoas(e.id), 1), 0) > 0
     and not ((coalesce(k.pessoas_mulheres,0) + coalesce(k.pessoas_homens,0) + coalesce(k.pessoas_outro,0)
               + coalesce(k.pessoas_nao_informado,0))::numeric = any(fn_conf_valores_pessoas(e.id)));

  -- ODS 18: indicador de pessoas ligado à igualdade étnico-racial sem a contagem por cor/raça
  -- (conferência de gênero anterior à regra, retroativa ou feita antes de a Matriz ligar o indicador)
  return query
  select 'medio'::text,
         'Conferência: falta a contagem por cor ou raça (ODS 18)',
         'O produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '')
           || ') alimenta indicador de pessoas ligado ao ODS 18 (igualdade étnico-racial), mas a conferência de gênero '
           || case when fn_conf_total_raca(k) is null then 'não traz as pessoas por cor ou raça.'
                   else 'soma ' || fn_conf_total_raca(k) || ' pessoa(s) por cor ou raça, e a Matriz registra '
                        || array_to_string(fn_conf_valores_pessoas_raca(e.id), ' ou ') || '.' end,
         'Refazer a conferência de gênero com a contagem por cor ou raça (lista de presença ou relatório da entrega).',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from entrega_conferencias k
    join contratos_produtos_entregas e on e.id = k.entrega_id
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where k.parte = 'genero' and k.ativo and k.decisao = 'concluida'
     and coalesce(array_length(fn_conf_valores_pessoas_raca(e.id), 1), 0) > 0
     and (fn_conf_total_raca(k) is null or not (fn_conf_total_raca(k)::numeric = any(fn_conf_valores_pessoas_raca(e.id))));

  select count(*) into n from contratos_produtos_entregas e
   where e.situacao = 'aprovada'
     and (not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'matriz' and k.ativo and k.decisao = 'concluida')
       or not exists (select 1 from entrega_conferencias k where k.entrega_id = e.id and k.parte = 'genero' and k.ativo and k.decisao = 'concluida'));
  if n > 0 then
    return query select 'info'::text,
      'Conferência: ' || n || ' produto(s) aprovado(s) sem Matriz e gênero completos',
      n || ' entrega(s) aprovada(s) ainda não têm as duas conferências (a maioria é anterior à conferência existir). Sem elas, os relatórios de gênero e a contribuição para a Matriz ficam incompletos.',
      'Completar aos poucos em Produtos Entregues › Completar histórico (não muda situação nem pagamento).',
      'contratos_produtos_entregas', null::uuid, 'Completar histórico';
  end if;
end $function$;
