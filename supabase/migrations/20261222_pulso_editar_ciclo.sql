-- Pulso da Equipe: editar o ciclo (título, convidados, limite, prazo) até a 1ª resposta.
-- Pedido do dono (10/12/2026): o ciclo "pré-workshop" foi criado com o limite de
-- convidados errado e a tela não tinha como corrigir.
-- Regra: o criador muda título/convidados/limite/prazo só enquanto o ciclo não tem
-- resposta (mesma trava das perguntas); depois disso só encerra/reabre.
-- super_admin continua só encerrando/reabrindo (moderação).

create or replace function public.fn_pulso_alterar(p_ciclo uuid, p_dados jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare c public.pulso_ciclos; v_admin boolean; v_config boolean; v_lim integer;
begin
  select * into c from public.pulso_ciclos where id = p_ciclo for update;
  if not found then raise exception 'pulso:ciclo_inexistente'; end if;
  v_admin := exists (select 1 from public.usuarios u where u.id = auth.uid() and u.ativo and u.perfil = 'super_admin');
  v_config := exists (select 1 from jsonb_object_keys(coalesce(p_dados, '{}'::jsonb)) k where k <> 'status');
  if not coalesce(public.fn_pulso_dono(c), false) then
    if not v_admin or v_config then raise exception 'pulso:sem_permissao'; end if;
  end if;
  if v_config and public.fn_pulso_n_respostas(c.id) > 0 then
    raise exception 'pulso:ciclo_travado';
  end if;
  if p_dados ? 'titulo' and length(btrim(coalesce(p_dados->>'titulo', ''))) < 3 then
    raise exception 'pulso:titulo_invalido';
  end if;
  if p_dados ? 'status' and coalesce(p_dados->>'status', '') not in ('aberto', 'encerrado') then
    raise exception 'pulso:status_invalido';
  end if;
  if p_dados ? 'limite_convidados' then
    v_lim := (p_dados->>'limite_convidados')::integer;
    if v_lim is not null and v_lim < 1 then raise exception 'pulso:limite_invalido'; end if;
  end if;
  update public.pulso_ciclos set
    titulo            = case when p_dados ? 'titulo' then btrim(p_dados->>'titulo') else titulo end,
    status            = case when p_dados ? 'status' then p_dados->>'status' else status end,
    aceita_convidados = case when p_dados ? 'aceita_convidados' then coalesce((p_dados->>'aceita_convidados')::boolean, true) else aceita_convidados end,
    limite_convidados = case when p_dados ? 'limite_convidados' then v_lim else limite_convidados end,
    fecha_em          = case when p_dados ? 'fecha_em' then (p_dados->>'fecha_em')::timestamptz else fecha_em end
  where id = p_ciclo;
end $$;
revoke execute on function public.fn_pulso_alterar(uuid, jsonb) from public, anon;
grant execute on function public.fn_pulso_alterar(uuid, jsonb) to authenticated;
