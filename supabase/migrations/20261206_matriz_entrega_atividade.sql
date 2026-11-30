-- Contribuição à Matriz na entrega do produto: indicadores da ATIVIDADE do contrato (pedido do dono, 29/11/2026, opções B + C + D)
--
-- B  A lista de indicadores da entrega, da conferência da coordenação e do editor do super_admin passa a ser a da atividade
--    do contrato (atividade_matriz). Indicador fora da atividade continua possível, mas só com justificativa (20 letras ou
--    mais): a contribuição fica marcada fora_atividade e o auditor aponta.
-- C  Lista com meta, confirmado, aguardando confirmação e quanto falta (fn_matriz_indicadores_contrato) para a tela avisar
--    quando o valor passa da meta.
-- D  A leitura da entrega (aderencia-produto) confere o valor declarado à Matriz nos arquivos: entrega_pareceres.matriz.
--    Roda também sem ficha confirmada quando a entrega tem contribuição declarada.

-- ── 1. Marca e justificativa na contribuição ────────────────────────────────────────────────
alter table public.produto_matriz_contribuicao
  add column if not exists fora_atividade boolean not null default false,
  add column if not exists justificativa_fora text;

comment on column public.produto_matriz_contribuicao.fora_atividade is
  'Indicador não ligado à atividade do contrato (atividade_matriz). Calculado por trg_pmc_atividade; exige justificativa_fora.';
comment on column public.produto_matriz_contribuicao.justificativa_fora is
  'Por que o produto contribui para um indicador fora da atividade do contrato (20 letras ou mais).';

create or replace function public.fn_pmc_atividade_do_produto(p_entrega uuid)
returns uuid language sql stable security definer set search_path to 'public' as $$
  select c.atividade_id
    from contratos_produtos_entregas e
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
   where e.id = p_entrega;
$$;
revoke execute on function public.fn_pmc_atividade_do_produto(uuid) from public, anon, authenticated;

create or replace function public.fn_trg_pmc_atividade()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_at uuid;
begin
  v_at := fn_pmc_atividade_do_produto(new.produto_id);
  new.fora_atividade := v_at is null
    or not exists (select 1 from atividade_matriz am where am.atividade_id = v_at and am.matriz_item_id = new.matriz_item_id);
  new.justificativa_fora := nullif(btrim(coalesce(new.justificativa_fora, '')), '');
  if not new.fora_atividade then
    new.justificativa_fora := null;
  elsif new.status <> 'cancelado' and length(coalesce(new.justificativa_fora, '')) < 20 then
    raise exception 'MATRIZ_FORA_ATIVIDADE: o indicador não está ligado à atividade do contrato — explique por que o produto contribui para ele (20 letras ou mais).';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_pmc_atividade() from public, anon, authenticated;

create or replace trigger trg_pmc_atividade
  before insert or update of matriz_item_id, produto_id, justificativa_fora on public.produto_matriz_contribuicao
  for each row execute function public.fn_trg_pmc_atividade();

-- registros antigos: só a marca (sem exigir justificativa do que já existe)
update public.produto_matriz_contribuicao m
   set fora_atividade = (
     public.fn_pmc_atividade_do_produto(m.produto_id) is null
     or not exists (select 1 from public.atividade_matriz am
                     where am.atividade_id = public.fn_pmc_atividade_do_produto(m.produto_id)
                       and am.matriz_item_id = m.matriz_item_id));

-- ── 2. Lista de indicadores para o contrato (fonte única: entrega, conferência, editor e IA) ──────
create or replace function public.fn_matriz_indicadores_contrato(p_contrato uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_at uuid; v_cod text; v_nome text;
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and not exists (select 1 from usuarios where id = auth.uid() and ativo) then
    raise exception 'MATRIZ: sem acesso.' using errcode = '42501';
  end if;
  select c.atividade_id into v_at from contratos c where c.id = p_contrato;
  select a.codigo, a.nome_pt into v_cod, v_nome from atividades a where a.id = v_at;
  return jsonb_build_object(
    'atividade', case when v_cod is null then null else jsonb_build_object('id', v_at, 'codigo', v_cod, 'nome', v_nome) end,
    'indicadores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo, 'posicao', i.pos,
               'codigo', i.produto_codigo || '·' || i.pos, 'produto_titulo', i.produto_titulo,
               'indicador', i.indicador, 'unidade', i.unidade, 'meta', i.meta_numerica, 'meta_descricao', i.meta_descricao,
               'confirmado', coalesce(p.realizado_confirmado, 0), 'pendente', coalesce(p.realizado_pendente, 0),
               'falta', case when i.meta_numerica is null then null
                             else greatest(i.meta_numerica - coalesce(p.realizado_confirmado, 0) - coalesce(p.realizado_pendente, 0), 0) end,
               'ods18', '18' = any(coalesce(i.ods, '{}'::text[])),
               'da_atividade', i.da)
             order by (not i.da), i.ordem)
        from (select mi.*, row_number() over (partition by mi.produto_codigo order by mi.ordem) pos,
                     exists (select 1 from atividade_matriz am where am.atividade_id = v_at and am.matriz_item_id = mi.id) da
                from matriz_itens mi where mi.ativo) i
        left join vw_matriz_progresso p on p.id = i.id), '[]'::jsonb));
end $$;
revoke execute on function public.fn_matriz_indicadores_contrato(uuid) from public, anon;
grant execute on function public.fn_matriz_indicadores_contrato(uuid) to authenticated, service_role;

-- ── 3. Conferência da coordenação: indicador incluído fora da atividade leva a justificativa ──────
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
                                                 criado_por, confirmado_por, confirmado_em, justificativa_fora)
        values (p_entrega, v_item.id, v_valor, v_item.unidade,
                'Incluído na conferência da coordenação' || case when v_retro then ' (retroativa)' else '' end,
                'confirmado', v_uid, v_uid, now(), nullif(btrim(coalesce(it->>'justificativa_fora', '')), ''))
        returning id into v_novo;
        v_itens := v_itens || jsonb_build_object('contrib_id', v_novo, 'matriz_item_id', v_item.id, 'valor', v_valor,
                                                 'status', 'confirmado', 'status_antes', null,
                                                 'justificativa_fora', nullif(btrim(coalesce(it->>'justificativa_fora', '')), ''));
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

-- ── 4. Leitura da entrega: bloco da Matriz no parecer ──────────────────────────────────────
alter table public.entrega_pareceres add column if not exists matriz jsonb;
comment on column public.entrega_pareceres.matriz is
  'Conferência da contribuição à Matriz nos arquivos: {contribuicoes:[{contrib_id, veredito comprova|outro_valor|nao_encontrado|humano, valor_declarado, valor_comprovado, trecho…}], sugeridos:[…]}.';

create or replace function public.fn_parecer_registrar(p_entrega uuid, p_ficha uuid, p_dados jsonb, p_calibracao boolean, p_usuario uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_id uuid; v_custo numeric; pr record;
begin
  if not exists (select 1 from contratos_produtos_entregas where id = p_entrega) then raise exception 'PARECER: entrega não encontrada.'; end if;
  select * into pr from public.fn_ia_preco(coalesce(p_dados->>'modelo', ''));
  v_custo := round((coalesce((p_dados->>'tokens_entrada')::numeric, 0) * pr.entrada + coalesce((p_dados->>'tokens_saida')::numeric, 0) * pr.saida) / 1000000, 4);
  perform set_config('dima.aderencia', 'rpc', true);
  update entrega_pareceres set ativo = false, inativado_em = now() where entrega_id = p_entrega and ativo and calibracao = coalesce(p_calibracao, false);
  insert into entrega_pareceres (entrega_id, ficha_id, situacao, calibracao, itens, objeto, identificacao, resumo, pontos_atencao,
      verificacoes, lidos, nao_lidos, erro, modelo, tokens_entrada, tokens_saida, custo_usd, solicitado_por, matriz)
  values (p_entrega, p_ficha, coalesce(p_dados->>'situacao', 'concluido'), coalesce(p_calibracao, false),
      coalesce(p_dados->'itens', '[]'::jsonb), p_dados->'objeto', p_dados->'identificacao', p_dados->>'resumo',
      coalesce(p_dados->'pontos_atencao', '[]'::jsonb), coalesce(p_dados->'verificacoes', '[]'::jsonb),
      coalesce(p_dados->'lidos', '[]'::jsonb), coalesce(p_dados->'nao_lidos', '[]'::jsonb), p_dados->>'erro',
      p_dados->>'modelo', (p_dados->>'tokens_entrada')::int, (p_dados->>'tokens_saida')::int,
      case when p_dados->>'modelo' is not null then v_custo end, p_usuario, p_dados->'matriz')
  returning id into v_id;
  return v_id;
end $function$;

create or replace function public.fn_parecer_entrega(p_entrega uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_e record; v_perm jsonb; v_par public.entrega_pareceres; v_f public.produto_fichas;
begin
  select e.id, e.contrato_id, e.produto_id, e.situacao into v_e from contratos_produtos_entregas e where e.id = p_entrega;
  if v_e.id is null then raise exception 'PARECER: entrega não encontrada.'; end if;
  v_perm := public.fn_aderencia_permissoes(v_e.contrato_id);
  if not coalesce((v_perm->>'ver_parecer')::boolean, false) then raise exception 'PARECER: sem acesso ao parecer desta entrega.'; end if;
  select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and not calibracao;
  if v_par.id is null then select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and calibracao; end if;
  if v_par.ficha_id is not null then select * into v_f from produto_fichas where id = v_par.ficha_id; end if;
  return jsonb_build_object(
    'permissoes', v_perm,
    'entrega', jsonb_build_object('id', v_e.id, 'situacao', v_e.situacao),
    'ficha_vigente', (select jsonb_build_object('id', f.id, 'versao', f.versao) from produto_fichas f where f.produto_id = v_e.produto_id and f.situacao = 'confirmada'),
    'tem_matriz', exists (select 1 from produto_matriz_contribuicao m where m.produto_id = p_entrega and m.status <> 'cancelado'),
    'parecer', case when v_par.id is null then null else jsonb_build_object(
      'id', v_par.id, 'situacao', v_par.situacao, 'calibracao', v_par.calibracao, 'itens', v_par.itens, 'objeto', v_par.objeto,
      'identificacao', v_par.identificacao, 'resumo', v_par.resumo, 'pontos_atencao', v_par.pontos_atencao,
      'verificacoes', v_par.verificacoes, 'lidos', v_par.lidos, 'nao_lidos', v_par.nao_lidos, 'erro', v_par.erro,
      'modelo', v_par.modelo, 'custo_usd', v_par.custo_usd, 'criado_em', v_par.criado_em, 'matriz', v_par.matriz,
      'solicitado_por', (select nome_completo from usuarios where id = v_par.solicitado_por),
      'ficha', case when v_f.id is null then null else jsonb_build_object('id', v_f.id, 'versao', v_f.versao, 'situacao', v_f.situacao, 'titulo', v_f.titulo) end) end,
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('item_id', a.item_id, 'concorda', a.concorda, 'nota', a.nota,
         'por', (select nome_completo from usuarios where id = a.avaliado_por), 'em', a.criado_em))
       from (select distinct on (item_id) * from entrega_parecer_avaliacoes where parecer_id = v_par.id order by item_id, criado_em desc) a), '[]'::jsonb),
    'triagem', (select jsonb_build_object('avisos', t.avisos, 'justificativa', t.justificativa, 'n_fortes', t.n_fortes, 'n_avisos', t.n_avisos,
         'por', (select nome_completo from usuarios where id = t.criado_por), 'em', t.criado_em)
       from entrega_triagens t where t.entrega_id = p_entrega order by t.criado_em desc limit 1));
end $function$;

-- O que a leitura achou sobre a Matriz, para a conferente da Matriz (que pode não ver o parecer inteiro)
create or replace function public.fn_parecer_matriz(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_e record; v_par public.entrega_pareceres;
begin
  select e.id, e.contrato_id into v_e from contratos_produtos_entregas e where e.id = p_entrega;
  if v_e.id is null then raise exception 'PARECER: entrega não encontrada.'; end if;
  if not (coalesce(fn_conf_pode_ver(auth.uid()), false)
          or coalesce((public.fn_aderencia_permissoes(v_e.contrato_id)->>'ver_parecer')::boolean, false)) then
    raise exception 'PARECER: sem acesso.' using errcode = '42501';
  end if;
  select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and not calibracao and situacao = 'concluido';
  if v_par.id is null or v_par.matriz is null then return null; end if;
  return jsonb_build_object('matriz', v_par.matriz, 'criado_em', v_par.criado_em);
end $$;
revoke execute on function public.fn_parecer_matriz(uuid) from public, anon;
grant execute on function public.fn_parecer_matriz(uuid) to authenticated;

-- ── 5. Auditor: indicador fora da atividade do contrato ───────────────────────────────────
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

  -- novo: contribuição para indicador que não está ligado à atividade do contrato
  return query
  select case when m.justificativa_fora is null then 'medio' else 'baixo' end::text,
         'Conferência: indicador da Matriz fora da atividade do contrato',
         'O produto ' || coalesce(cp.numero_produto::text, '') || ' (contrato ' || coalesce(c.numero, '') || ') contribui para o indicador '
           || i.produto_codigo || ' "' || coalesce(i.indicador, '') || '", que não está ligado à atividade '
           || coalesce(a.codigo, '(contrato sem atividade)') || '. '
           || case when m.justificativa_fora is null then 'Não há justificativa (vínculo anterior à regra).'
                   else 'Justificativa: ' || m.justificativa_fora end,
         'Confirmar ou rejeitar na conferência da Matriz; se o indicador é mesmo da atividade, ligá-lo em Atividades.',
         'contratos_produtos_entregas', e.id,
         'Produto ' || coalesce(cp.numero_produto::text, '') || ' · contrato ' || coalesce(c.numero, '')
    from produto_matriz_contribuicao m
    join matriz_itens i on i.id = m.matriz_item_id
    join contratos_produtos_entregas e on e.id = m.produto_id
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = fn_contrato_da_entrega(e.produto_id, e.contrato_id)
    left join atividades a on a.id = c.atividade_id
   where m.fora_atividade and m.status in ('pendente', 'confirmado')
     -- a ligação pode ter sido feita depois: confere de novo
     and not exists (select 1 from atividade_matriz am where am.atividade_id = c.atividade_id and am.matriz_item_id = m.matriz_item_id);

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
