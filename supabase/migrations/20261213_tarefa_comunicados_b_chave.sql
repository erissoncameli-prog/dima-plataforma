-- Comunicados: a chave dima.comunicado='rpc' vale até o fim da transação (set_config local). As duas funções que a
-- ligam passam a desligá-la ao terminar, para um UPDATE direto na mesma transação continuar recusado.

create or replace function public.fn_comunicado_salvar(p_tarefa uuid, p_titulo text, p_mensagem text,
                                                       p_usuarios uuid[] default '{}', p_fornecedores uuid[] default '{}',
                                                       p_retifica uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid; u record; f record; v_emails text[]; v_email text;
begin
  if v_uid is null or not public.fn_comunicado_pode_enviar() then raise exception 'comunicado:sem_permissao'; end if;
  p_titulo := btrim(coalesce(p_titulo, ''));
  p_mensagem := nullif(btrim(coalesce(p_mensagem, '')), '');
  if length(p_titulo) < 3 then raise exception 'comunicado:titulo_curto'; end if;
  if length(p_titulo) > 200 then raise exception 'comunicado:titulo_longo'; end if;
  if length(coalesce(p_mensagem, '')) > 20000 then raise exception 'comunicado:mensagem_longa'; end if;
  if coalesce(cardinality(p_usuarios), 0) + coalesce(cardinality(p_fornecedores), 0) > 500 then
    raise exception 'comunicado:destinatarios_demais';
  end if;
  perform set_config('dima.comunicado', 'rpc', true);

  if p_tarefa is null then
    if p_retifica is not null and not exists (select 1 from tarefa_comunicados where tarefa_id = p_retifica and situacao = 'enviado') then
      raise exception 'comunicado:retifica_invalido';
    end if;
    insert into tarefas (titulo, descricao, criado_por, tipo, dados_tipo, prioridade)
    values (p_titulo, p_mensagem, v_uid, 'comunicado', '{}'::jsonb, 'media') returning id into v_id;
    insert into tarefa_comunicados (tarefa_id, retifica_id) values (v_id, p_retifica);
    insert into tarefa_historico (tarefa_id, autor_id, tipo, para) values (v_id, v_uid, 'criacao', p_titulo);
  else
    v_id := p_tarefa;
    if not public.fn_comunicado_pode_editar(v_id) then raise exception 'comunicado:nao_editavel'; end if;
    update tarefas set titulo = p_titulo, descricao = p_mensagem
     where id = v_id and (titulo is distinct from p_titulo or descricao is distinct from p_mensagem);
    update tarefa_comunicados set atualizado_em = now() where tarefa_id = v_id;
  end if;

  -- quem saiu da lista fica inativo (nada se apaga)
  update tarefa_comunicado_destinatarios d set ativo = false
   where d.tarefa_id = v_id and d.ativo
     and not coalesce(d.usuario_id = any(coalesce(p_usuarios, '{}')), false)
     and not coalesce(d.fornecedor_id = any(coalesce(p_fornecedores, '{}')), false);

  for u in select x.id, x.nome_completo, x.email, x.perfil::text as perfil from usuarios x
            where x.id = any(coalesce(p_usuarios, '{}')) and x.ativo loop
    insert into tarefa_comunicado_destinatarios (tarefa_id, tipo, usuario_id, nome, email)
    values (v_id, case when u.perfil = 'consultor_externo' then 'consultor' else 'usuario' end, u.id, u.nome_completo, nullif(btrim(u.email), ''))
    on conflict (tarefa_id, usuario_id) where usuario_id is not null
    do update set ativo = true, nome = excluded.nome, email = excluded.email, tipo = excluded.tipo;
  end loop;

  select array_agg(lower(btrim(email))) into v_emails from tarefa_comunicado_destinatarios
   where tarefa_id = v_id and ativo and usuario_id is not null and email is not null;

  for f in select x.id, x.nome, x.email from fornecedores x where x.id = any(coalesce(p_fornecedores, '{}')) and x.ativo loop
    v_email := nullif(btrim(replace(coalesce(f.email, ''), ';', ',')), '');
    if v_email is null then raise exception 'comunicado:fornecedor_sem_email:%', f.nome; end if;
    if lower(v_email) = any(coalesce(v_emails, '{}')) then
      update tarefa_comunicado_destinatarios set ativo = false where tarefa_id = v_id and fornecedor_id = f.id;
      continue;
    end if;
    insert into tarefa_comunicado_destinatarios (tarefa_id, tipo, fornecedor_id, nome, email)
    values (v_id, 'fornecedor', f.id, f.nome, v_email)
    on conflict (tarefa_id, fornecedor_id) where fornecedor_id is not null
    do update set ativo = true, nome = excluded.nome, email = excluded.email;
  end loop;
  perform set_config('dima.comunicado', '', true);
  return v_id;
end $$;

-- enviar agora (p_enviar_em vazio ou até 2 min à frente) ou agendar (até 90 dias)
create or replace function public.fn_comunicado_enviar(p_tarefa uuid, p_enviar_em timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_t tarefas; v_n int; v_soma bigint;
begin
  if not public.fn_comunicado_pode_editar(p_tarefa) then raise exception 'comunicado:nao_editavel'; end if;
  select * into v_t from tarefas where id = p_tarefa;
  if length(coalesce(v_t.descricao, '')) < 10 then raise exception 'comunicado:mensagem_curta'; end if;
  select count(*) into v_n from tarefa_comunicado_destinatarios where tarefa_id = p_tarefa and ativo;
  if v_n = 0 then raise exception 'comunicado:sem_destinatarios'; end if;
  select coalesce(sum(tamanho), 0) into v_soma from tarefa_anexos where tarefa_id = p_tarefa;
  if v_soma > 15 * 1024 * 1024 then raise exception 'comunicado:anexos_grandes'; end if;
  perform set_config('dima.comunicado', 'rpc', true);

  if p_enviar_em is not null and p_enviar_em > now() + interval '2 minutes' then
    if p_enviar_em > now() + interval '90 days' then raise exception 'comunicado:agendamento_longe'; end if;
    update tarefa_comunicados set situacao = 'agendado', enviar_em = p_enviar_em, enviado_por = v_uid, atualizado_em = now()
     where tarefa_id = p_tarefa;
    insert into tarefa_historico (tarefa_id, autor_id, tipo, para)
    values (p_tarefa, v_uid, 'comunicado_agendado', to_char(p_enviar_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI'));
    perform set_config('dima.comunicado', '', true);
    return jsonb_build_object('situacao', 'agendado', 'enviar_em', p_enviar_em, 'destinatarios', v_n);
  end if;
  update tarefa_comunicados set enviar_em = null where tarefa_id = p_tarefa;
  v_n := public.fn_comunicado_publicar(p_tarefa, v_uid);
  perform set_config('dima.comunicado', '', true);
  return jsonb_build_object('situacao', 'enviado', 'destinatarios', v_n);
end $$;

