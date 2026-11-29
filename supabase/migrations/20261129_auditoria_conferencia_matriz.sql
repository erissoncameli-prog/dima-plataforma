-- Auditoria × conferência da Matriz (29/11/2026, pedido do super_admin).
-- 1) fn_auditoria_conf_matriz: para cada achado "sem mapeamento na Matriz" de uma execução, a entrega,
--    se quem está vendo pode conferir (mesma trava fn_conf_bloqueio da tela de Produtos), quem confere e
--    se a conferência já foi feita. A tela da Auditoria mostra o botão "Conferir na Matriz" ou o motivo.
-- 2) trg_conferencia_resolve_achado: concluir a conferência da Matriz de uma entrega resolve os achados
--    abertos "sem mapeamento na Matriz" daquela entrega, com o registro do que foi decidido.

create or replace function public.fn_auditoria_conf_matriz(p_execucao uuid)
returns table (registro_id uuid, entrega_id uuid, pode boolean, motivo text, conferente text,
               conferida_por text, conferida_em timestamptz, sem_contribuicao boolean)
language sql stable security definer set search_path = public
as $$
  select a.id, a.referencia_id,
         public.fn_conf_bloqueio(a.referencia_id, 'matriz', auth.uid()) is null,
         public.fn_conf_bloqueio(a.referencia_id, 'matriz', auth.uid()),
         (select u.nome_completo from public.produto_conferentes c join public.usuarios u on u.id = c.usuario_id and u.ativo
           where c.ativo and c.parte = 'matriz' order by (c.papel = 'titular') desc limit 1),
         k.por, k.em, k.sem
    from public.auditoria_registros a
    left join lateral (select u.nome_completo por, ec.conferido_em em, ec.sem_contribuicao sem
                         from public.entrega_conferencias ec join public.usuarios u on u.id = ec.conferido_por
                        where ec.entrega_id = a.referencia_id and ec.parte = 'matriz' and ec.ativo and ec.decisao = 'concluida'
                        order by ec.conferido_em desc limit 1) k on true
   where a.execucao_id = p_execucao
     and a.referencia_tabela = 'contratos_produtos_entregas'
     and a.titulo like '%sem mapeamento na Matriz%'
     and coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false)
$$;
revoke execute on function public.fn_auditoria_conf_matriz(uuid) from public, anon;
grant execute on function public.fn_auditoria_conf_matriz(uuid) to authenticated;

create or replace function public.fn_trg_conferencia_resolve_achado()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_nome  text;
  v_n     integer;
  v_texto text;
begin
  if new.parte <> 'matriz' or new.decisao <> 'concluida' or not new.ativo then return null; end if;
  select u.nome_completo into v_nome from public.usuarios u where u.id = new.conferido_por;
  select count(*) into v_n from jsonb_array_elements(coalesce(new.itens, '[]'::jsonb)) i
   where coalesce(i->>'status', '') not in ('rejeitado', 'cancelado');
  v_texto := 'Conferência da Matriz registrada por ' || coalesce(v_nome, 'quem confere') || ' em '
    || to_char(new.conferido_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY') || ': '
    || case when new.sem_contribuicao or v_n = 0
            then 'não contribui para a Matriz' || coalesce(' — ' || nullif(btrim(new.justificativa), ''), '')
            else 'contribui com ' || v_n || ' indicador' || case when v_n > 1 then 'es' else '' end || ' da Matriz' end
    || case when new.retroativa then ' (conferência retroativa).' else '.' end;

  update public.auditoria_registros r
     set status = 'resolvido', resolvido_por = new.conferido_por, resolvido_em = now(),
         comentario_resolucao = left(v_texto, 2000)
   where r.referencia_tabela = 'contratos_produtos_entregas'
     and r.referencia_id = new.entrega_id
     and r.titulo like '%sem mapeamento na Matriz%'
     and r.status in ('aberto', 'em_analise');
  return null;
end $$;
revoke execute on function public.fn_trg_conferencia_resolve_achado() from public, anon, authenticated;

create or replace trigger trg_conferencia_resolve_achado
  after insert on public.entrega_conferencias
  for each row execute function public.fn_trg_conferencia_resolve_achado();
