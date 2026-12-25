-- Painel de Tarefas: só é cobrado quem precisa agir agora (pedido do dono, 25/12/2026).
--  1) fn_tarefa_digest(dia): fonte única do resumo diário (Edge Function cron-tarefas). Só dias úteis.
--  2) Resposta por e-mail do responsável ENVIA a tarefa para validação; a do responsável pela subtarefa a conclui
--     (fn_tarefa_resposta_email, chamada pela receber-email-tarefa depois de gravar os anexos).
--  3) Entrega sem validação há 10 dias úteis: super_admin também aprova ou devolve (fn_tarefa_aprovador).
--  4) Subtarefa concluída avisa por e-mail quem precisa seguir (fila tarefa_email_fila).

alter table public.tarefa_email_fila add column if not exists dados jsonb;

-- Dia útil = segunda a sexta, menos os feriados nacionais (fixos + Sexta-feira Santa).
create or replace function public.fn_dia_util(p_dia date)
returns boolean language plpgsql immutable set search_path to 'public' as $$
declare y int := extract(year from p_dia); a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; pascoa date;
begin
  if extract(isodow from p_dia) > 5 then return false; end if;
  if to_char(p_dia, 'MM-DD') in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25') then return false; end if;
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19*a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2*e + 2*i - h - k) % 7; m := (a + 11*h + 22*l) / 451;
  pascoa := make_date(y, (h + l - 7*m + 114) / 31, ((h + l - 7*m + 114) % 31) + 1);
  return p_dia <> pascoa - 2;
end $$;

-- Dias úteis depois de p_de, até p_ate (inclusive).
create or replace function public.fn_dias_uteis_desde(p_de date, p_ate date)
returns integer language sql immutable set search_path to 'public' as $$
  select count(*)::int from generate_series(p_de + 1, p_ate, interval '1 day') g where public.fn_dia_util(g::date)
$$;

-- Quando a entrega em revisão foi enviada (último envio).
create or replace function public.fn_tarefa_entregue_em(p_id uuid)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  select max(criado_em) from tarefa_historico where tarefa_id = p_id and para = 'em_revisao'
$$;

create or replace function public.fn_tarefa_validacao_vencida(p_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from tarefas t where t.id = p_id and t.status = 'em_revisao'
    and fn_dias_uteis_desde((fn_tarefa_entregue_em(t.id) at time zone 'America/Rio_Branco')::date,
                            (now() at time zone 'America/Rio_Branco')::date) >= 10)
$$;

create or replace function public.fn_tarefa_aprovador(p_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from tarefas t
    left join usuarios u on u.id = t.criado_por
    where t.id = p_id
      and ( t.criado_por = auth.uid()
         or (fn_perfil_atual() = 'super_admin'
             and (u.id is null or not coalesce(u.ativo, false) or fn_tarefa_validacao_vencida(t.id))) )
  );
$$;

-- Entregas aguardando validação que a pessoa enxerga (a tela mostra de quem é a vez).
create or replace function public.fn_tarefas_em_validacao()
returns table (tarefa_id uuid, desde timestamptz, dias_uteis integer, posso_validar boolean)
language sql stable security definer set search_path to 'public' as $$
  select t.id, x.em, fn_dias_uteis_desde((x.em at time zone 'America/Rio_Branco')::date, (now() at time zone 'America/Rio_Branco')::date),
         fn_tarefa_aprovador(t.id)
  from tarefas t cross join lateral (select fn_tarefa_entregue_em(t.id) em) x
  where t.ativo and t.status = 'em_revisao' and fn_pode_ver_tarefa(t.id)
$$;

-- Tarefa que o próprio sistema fecha (licitação, viagem, conferência…): a entrega é feita na tela do módulo.
create or replace function public.fn_tarefa_do_sistema(p_entidade text)
returns boolean language sql immutable set search_path to 'public' as $$
  select p_entidade is not null and p_entidade <> 'auditoria_proposta'
$$;

-- E-mail de subtarefa concluída: a quem toca a tarefa, só se outra pessoa entregou ou se era a última pendente.
create or replace function public.fn_subtarefa_avisar(p_checklist uuid, p_autor uuid, p_comentario uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare k tarefa_checklist%rowtype; v_dest uuid[]; v_pend int;
begin
  select * into k from tarefa_checklist where id = p_checklist;
  select count(*) into v_pend from tarefa_checklist where tarefa_id = k.tarefa_id and not concluida;
  select array_agg(usuario_id) into v_dest from tarefa_participantes
   where tarefa_id = k.tarefa_id and papel = 'responsavel' and usuario_id is distinct from p_autor;
  if v_dest is null then return; end if;
  if v_pend > 0 and (exists (select 1 from tarefa_participantes where tarefa_id = k.tarefa_id and papel = 'responsavel' and usuario_id = p_autor)
                     or exists (select 1 from tarefas where id = k.tarefa_id and criado_por = p_autor)) then return; end if;
  insert into tarefa_email_fila (tarefa_id, evento, destinatarios, dados)
  values (k.tarefa_id, 'subtarefa_concluida', v_dest,
          jsonb_build_object('checklist_id', k.id, 'autor_id', p_autor, 'comentario_id', p_comentario, 'pendentes', v_pend));
end $$;

create or replace function public.fn_subtarefa_concluir(p_checklist_id uuid, p_concluida boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_k tarefa_checklist%rowtype; v_t tarefas%rowtype; v_caller uuid := auth.uid(); v_alvo uuid[];
begin
  select * into v_k from tarefa_checklist where id = p_checklist_id;
  if v_k.id is null then raise exception 'subtarefa não encontrada'; end if;
  if not (coalesce(v_k.responsavel_usuario_id = v_caller, false) or fn_tarefa_pode_editar(v_k.tarefa_id)) then
    raise exception 'Só o responsável pela subtarefa (ou quem edita a tarefa) pode concluí-la.';
  end if;
  select * into v_t from tarefas where id = v_k.tarefa_id;
  if v_t.status in ('concluida', 'cancelada') then
    raise exception 'A tarefa já está encerrada.';
  end if;
  if v_k.concluida = coalesce(p_concluida, false) then return; end if;

  update tarefa_checklist set concluida = p_concluida,
    concluida_por = case when p_concluida then v_caller end,
    concluida_em  = case when p_concluida then now() end
  where id = p_checklist_id;

  select array_agg(distinct uid) into v_alvo from (
    select v_t.criado_por uid
    union select usuario_id from tarefa_participantes where tarefa_id = v_t.id and papel = 'responsavel'
  ) s;
  perform fn_tarefa_notificar(v_alvo, 'tarefa_subtarefa',
    (case when p_concluida then 'Subtarefa concluída: ' else 'Subtarefa reaberta: ' end) || coalesce(v_t.codigo,''),
    left(v_k.descricao, 120), v_t.id, v_caller);
  if p_concluida then perform fn_subtarefa_avisar(p_checklist_id, v_caller); end if;
end $$;

-- Resposta por e-mail já gravada como comentário: decide o que ela faz com a tarefa e enfileira os avisos.
-- Devolve: entregue | subtarefa_concluida | falta_subtarefa | pelo_sistema | comentario.
create or replace function public.fn_tarefa_resposta_email(p_comentario uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  c tarefa_comentarios%rowtype; t tarefas%rowtype; k tarefa_checklist%rowtype;
  v_resp boolean; v_pend int; v_res text := 'comentario'; v_dest uuid[]; v_dados jsonb;
begin
  select * into c from tarefa_comentarios where id = p_comentario;
  if c.id is null or c.origem <> 'email' then raise exception 'comentário de e-mail não encontrado'; end if;
  -- uma resposta só age uma vez
  if exists (select 1 from tarefa_email_fila where tarefa_id = c.tarefa_id and dados->>'comentario_id' = p_comentario::text) then return 'repetida'; end if;
  select * into t from tarefas where id = c.tarefa_id for update;
  v_dados := jsonb_build_object('comentario_id', c.id, 'autor_id', c.autor_id);

  if c.checklist_id is not null and c.autor_id is not null and t.status in ('a_fazer','em_andamento','bloqueada') then
    select * into k from tarefa_checklist where id = c.checklist_id;
    if k.responsavel_usuario_id = c.autor_id and not k.concluida and not fn_tarefa_do_sistema(t.entidade_tipo) then
      update tarefa_checklist set concluida = true, concluida_por = c.autor_id, concluida_em = now() where id = k.id;
      perform fn_subtarefa_avisar(k.id, c.autor_id, c.id);
      insert into tarefa_email_fila (tarefa_id, evento, destinatarios, dados)
      values (t.id, 'resposta_registrada', array[c.autor_id], v_dados || jsonb_build_object('checklist_id', k.id, 'resultado', 'subtarefa_concluida'));
      return 'subtarefa_concluida';
    end if;
  end if;

  v_resp := c.checklist_id is null and c.autor_id is not null and c.autor_id <> t.criado_por
    and t.status in ('a_fazer','em_andamento','bloqueada') and t.tipo <> 'reuniao'
    and exists (select 1 from tarefa_participantes where tarefa_id = t.id and usuario_id = c.autor_id and papel = 'responsavel');
  if v_resp then
    select count(*) into v_pend from tarefa_checklist where tarefa_id = t.id and not concluida;
    if fn_tarefa_do_sistema(t.entidade_tipo) then v_res := 'pelo_sistema';
    elsif v_pend > 0 then v_res := 'falta_subtarefa';
    else
      perform set_config('dima.tarefa_status_rpc', '1', true);
      update tarefas set status = 'em_revisao' where id = t.id;
      perform set_config('dima.tarefa_status_rpc', '', true);
      update tarefa_comentarios set corpo = 'Entrega para revisão: ' || c.corpo where id = c.id;
      insert into tarefa_historico (tarefa_id, autor_id, tipo, de, para, motivo)
      values (t.id, c.autor_id, 'envio_revisao', t.status::text, 'em_revisao', 'Resposta por e-mail: ' || left(c.corpo, 500));
      perform fn_tarefa_notificar(array[t.criado_por], 'tarefa_revisao',
        'Aguardando sua validação: ' || coalesce(t.codigo,''), left(c.corpo, 120), t.id, c.autor_id);
      -- vai a quem criou (validar), observadores (só acompanham) e a quem entregou (confirmação)
      insert into tarefa_email_fila (tarefa_id, evento, dados) values (t.id, 'revisao', v_dados);
      return 'entregue';
    end if;
    insert into tarefa_email_fila (tarefa_id, evento, destinatarios, dados)
    values (t.id, 'resposta_registrada', array[c.autor_id], v_dados || jsonb_build_object('resultado', v_res, 'pendentes', v_pend));
  end if;

  -- os demais casos: quem está com a tarefa sabe da resposta por e-mail (antes só no sino)
  select array_agg(u) into v_dest from unnest(fn_tarefa_alvo_comentario(t.id, c.checklist_id)) u where u is distinct from c.autor_id;
  if v_dest is not null and t.status not in ('concluida','cancelada') then
    insert into tarefa_email_fila (tarefa_id, evento, destinatarios, dados) values (t.id, 'comentario', v_dest, v_dados);
  end if;
  return v_res;
end $$;

-- Resumo do dia: uma linha por pessoa e item, só de quem precisa agir. Vazio em dia não útil.
--  fazer     responsável, tarefa a fazer/em andamento com prazo até o próximo dia útil
--  validar   quem criou, a cada 3 dias úteis depois da entrega; a partir de 10, também os super_admins
--  subtarefa responsável pela subtarefa pendente (sem responsável: os da tarefa)
--  conferir  responsáveis da tarefa: subtarefa respondida e ainda não concluída (a cada 3 dias úteis)
--  bloqueada quem criou, às segundas
-- Quem respondeu fica 3 dias úteis sem cobrança, salvo se quem criou falou depois.
create or replace function public.fn_tarefa_digest(p_dia date default (now() at time zone 'America/Rio_Branco')::date)
returns table (usuario_id uuid, nome text, email text, grupo text, tarefa_id uuid, codigo text, titulo text, dt_prazo date, detalhe text)
language plpgsql stable security definer set search_path to 'public' as $$
#variable_conflict use_column
declare v_lim date := p_dia + 1;
begin
  if not fn_dia_util(p_dia) then return; end if;
  while not fn_dia_util(v_lim) loop v_lim := v_lim + 1; end loop;
  return query
  with tar as (
    select t.*, cr.ativo as criador_ativo, cr.nome_completo as criador_nome from tarefas t left join usuarios cr on cr.id = t.criado_por
    where t.ativo and t.tipo <> 'comunicado' and t.status not in ('concluida','cancelada')
  ), resp as (
    select tp.tarefa_id tid, tp.usuario_id uid from tarefa_participantes tp where tp.papel = 'responsavel'
  ), rev as (
    select x.*, x.n >= 10 as vencida,
           (select nome_completo from usuarios where id = x.quem) as entregou
    from (select t.id tid, t.criado_por, coalesce(t.criador_ativo, false) criador_ativo, t.criador_nome, h.autor_id quem,
                 fn_dias_uteis_desde((h.criado_em at time zone 'America/Rio_Branco')::date, p_dia) n
          from tar t join lateral (select * from tarefa_historico h where h.tarefa_id = t.id and h.para = 'em_revisao'
                                   order by h.criado_em desc limit 1) h on true
          where t.status = 'em_revisao') x
  ), itens as (
    -- fazer
    select r.uid, 'fazer'::text g, t.id tid, t.titulo::text tit, t.dt_prazo prazo,
           case when fn_tarefa_do_sistema(t.entidade_tipo) then 'Faça pela plataforma; a tarefa fecha sozinha'
                when t.criado_por = r.uid then 'Faça e conclua'
                when exists (select 1 from tarefa_checklist q where q.tarefa_id = t.id)
                 and not exists (select 1 from tarefa_checklist q where q.tarefa_id = t.id and not q.concluida)
                  then 'Subtarefas concluídas: já pode enviar para validação'
                else 'Faça e envie para validação' end::text det
    from tar t join resp r on r.tid = t.id
    where t.status in ('a_fazer','em_andamento') and t.dt_prazo <= v_lim
      and (t.criado_por = r.uid or not exists (
        select 1 from tarefa_comentarios c where c.tarefa_id = t.id and c.checklist_id is null and c.autor_id = r.uid
          and fn_dias_uteis_desde((c.criado_em at time zone 'America/Rio_Branco')::date, p_dia) <= 3
          and not exists (select 1 from tarefa_comentarios d where d.tarefa_id = t.id and d.criado_em > c.criado_em
                            and (d.autor_id = t.criado_por or d.corpo like 'Devolvida:%' or d.corpo like 'Reaberta:%'))))
    union all
    -- validar: quem criou
    select v.criado_por, 'validar', t.id, t.titulo::text, t.dt_prazo,
           'Entregue por ' || coalesce(v.entregou, 'responsável') || ' há ' || v.n || ' dias úteis'
    from rev v join tar t on t.id = v.tid
    where v.criador_ativo and v.n >= 3 and case when v.vencida then (v.n - 10) % 3 = 0 else v.n % 3 = 0 end
    union all
    -- validar: super_admin (10 dias úteis sem resposta, ou quem criou não tem mais acesso)
    select u.id, 'validar', t.id, t.titulo::text, t.dt_prazo,
           'Entregue por ' || coalesce(v.entregou, 'responsável') || ' há ' || v.n || ' dias úteis; '
             || coalesce(v.criador_nome, 'quem criou') || ' não validou e você pode concluir'
    from rev v join tar t on t.id = v.tid join usuarios u on u.perfil = 'super_admin' and u.ativo and u.id is distinct from v.criado_por
    where (v.vencida and (v.n - 10) % 3 = 0) or (not v.criador_ativo and not v.vencida and v.n % 3 = 0)
    union all
    -- subtarefa pendente
    select a.uid, 'subtarefa', t.id, k.descricao || ' — ' || t.titulo, k.dt_prazo, 'Faça e conclua a subtarefa'
    from tarefa_checklist k join tar t on t.id = k.tarefa_id
    join lateral (select k.responsavel_usuario_id uid where k.responsavel_usuario_id is not null
                  union all select r.uid from resp r where r.tid = t.id and k.responsavel_usuario_id is null) a on true
    where not k.concluida and k.responsavel_fornecedor_id is null and k.dt_prazo <= v_lim
      and t.status in ('a_fazer','em_andamento')
      and not exists (select 1 from tarefa_comentarios c where c.checklist_id = k.id and c.autor_id = k.responsavel_usuario_id
          and fn_dias_uteis_desde((c.criado_em at time zone 'America/Rio_Branco')::date, p_dia) <= 3
          and not exists (select 1 from tarefa_comentarios d where d.tarefa_id = t.id and d.criado_em > c.criado_em
                            and d.autor_id is distinct from c.autor_id
                            and (d.autor_id = t.criado_por or exists (select 1 from resp r where r.tid = t.id and r.uid = d.autor_id))))
    union all
    -- subtarefa respondida e não concluída
    select r.uid, 'conferir', t.id, k.descricao || ' — ' || t.titulo, k.dt_prazo,
           coalesce(z.quem, 'O responsável') || ' respondeu: confira e conclua a subtarefa'
    from tarefa_checklist k join tar t on t.id = k.tarefa_id join resp r on r.tid = t.id
    join lateral (select coalesce(u.nome_completo, f.nome) quem, c.criado_em from tarefa_comentarios c
                    left join usuarios u on u.id = c.autor_id left join fornecedores f on f.id = c.autor_fornecedor_id
                   where c.checklist_id = k.id and (c.autor_id = k.responsavel_usuario_id or c.autor_fornecedor_id = k.responsavel_fornecedor_id)
                   order by c.criado_em desc limit 1) z on true
    where not k.concluida and t.status in ('a_fazer','em_andamento') and r.uid is distinct from k.responsavel_usuario_id
      and fn_dias_uteis_desde((z.criado_em at time zone 'America/Rio_Branco')::date, p_dia) in (3, 6, 9)
    union all
    -- bloqueada: uma vez por semana, para quem criou
    select t.criado_por, 'bloqueada', t.id, t.titulo::text, t.dt_prazo, 'Destrave, mude o prazo ou cancele'
    from tar t where t.status = 'bloqueada' and extract(isodow from p_dia) = 1
  )
  select u.id, u.nome_completo::text, u.email::text, i.g, t.id, t.codigo::text, i.tit, i.prazo, i.det
  from itens i join usuarios u on u.id = i.uid and u.ativo and u.email is not null join tar t on t.id = i.tid
  order by u.nome_completo, array_position(array['validar','fazer','subtarefa','conferir','bloqueada'], i.g), i.prazo nulls last;
end $$;

revoke execute on function public.fn_dia_util(date), public.fn_dias_uteis_desde(date, date), public.fn_tarefa_do_sistema(text),
  public.fn_tarefa_entregue_em(uuid), public.fn_tarefa_validacao_vencida(uuid), public.fn_tarefas_em_validacao(),
  public.fn_subtarefa_avisar(uuid, uuid, uuid), public.fn_tarefa_resposta_email(uuid), public.fn_tarefa_digest(date) from public, anon, authenticated;
grant execute on function public.fn_dia_util(date), public.fn_dias_uteis_desde(date, date), public.fn_tarefas_em_validacao() to authenticated;
grant execute on function public.fn_dia_util(date), public.fn_dias_uteis_desde(date, date), public.fn_tarefa_do_sistema(text),
  public.fn_tarefa_entregue_em(uuid), public.fn_tarefa_validacao_vencida(uuid), public.fn_tarefa_resposta_email(uuid), public.fn_tarefa_digest(date) to service_role;
