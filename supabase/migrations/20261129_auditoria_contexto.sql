-- Auditoria: contexto completo de cada achado (29/11/2026, pedido do super_admin).
-- O auditor gravava a descrição com o nome do produto/objeto cortado ("..."). A tela passa a mostrar,
-- a partir do registro apontado pelo achado: contrato (número e objeto), fornecedor, produto (número e
-- descrição completa), entrega, atividade e TDR. Só leitura; super_admin e coordenação (como a Auditoria).

create or replace function public.fn_auditoria_contexto(p_execucao uuid)
returns table (
  registro_id uuid, contrato_id uuid, contrato_numero text, contrato_objeto text, fornecedor text,
  produto_numero integer, produto_descricao text, entrega_numero integer,
  atividade_codigo text, tdr_id uuid, tdr_numero text, tdr_objeto text
)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
declare
  r      record;
  v_ct   uuid;
  v_prod uuid;
  v_ent  integer;
  v_at   uuid;
  v_tdr  uuid;
  v_forn uuid;
begin
  if not coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false) then
    raise exception 'auditoria:sem_acesso' using errcode = '42501';
  end if;

  for r in select a.id, a.referencia_tabela, a.referencia_id from public.auditoria_registros a
            where a.execucao_id = p_execucao and a.referencia_id is not null
  loop
    v_ct := null; v_prod := null; v_ent := null; v_at := null; v_tdr := null; v_forn := null;
    case r.referencia_tabela
      when 'contratos_produtos_entregas' then
        select e.contrato_id, e.produto_id, e.numero_entrega into v_ct, v_prod, v_ent
          from public.contratos_produtos_entregas e where e.id = r.referencia_id;
      when 'produto_matriz_contribuicao' then
        select e.contrato_id, e.produto_id, e.numero_entrega into v_ct, v_prod, v_ent
          from public.produto_matriz_contribuicao pmc
          join public.contratos_produtos_entregas e on e.id = pmc.produto_id
         where pmc.id = r.referencia_id;
      when 'contratos_produtos' then
        select p.contrato_id, p.id into v_ct, v_prod from public.contratos_produtos p where p.id = r.referencia_id;
      when 'contratos' then
        v_ct := r.referencia_id;
      when 'execucao_financeira' then
        select ef.contrato_id, ef.atividade_id, ef.tdr_id, ef.fornecedor_id,
               (select p.id from public.contratos_produtos p where p.contrato_id = ef.contrato_id and p.numero_produto = ef.numero_produto limit 1)
          into v_ct, v_at, v_tdr, v_forn, v_prod
          from public.execucao_financeira ef where ef.id = r.referencia_id;
      when 'tdrs' then
        select t.id, t.atividade_id into v_tdr, v_at from public.tdrs t where t.id = r.referencia_id;
      when 'atividades' then
        v_at := r.referencia_id;
      when 'viagem_protocolos' then
        select v.atividade_id, v.tdr_id into v_at, v_tdr from public.viagem_protocolos v where v.id = r.referencia_id;
      else
        null;
    end case;

    if v_ct is not null then
      select coalesce(v_at, c.atividade_id), coalesce(v_tdr, c.tdr_id), coalesce(c.fornecedor_id, v_forn)
        into v_at, v_tdr, v_forn from public.contratos c where c.id = v_ct;
    end if;
    if v_ct is null and v_prod is null and v_at is null and v_tdr is null and v_forn is null then continue; end if;

    return query
    select r.id, c.id, c.numero::text, c.objeto_pt, f.nome,
           p.numero_produto, p.descricao, v_ent,
           a.codigo::text, t.id, t.numero::text, t.objeto_pt
      from (select 1) x
      left join public.contratos c on c.id = v_ct
      left join public.fornecedores f on f.id = v_forn
      left join public.contratos_produtos p on p.id = v_prod
      left join public.atividades a on a.id = v_at
      left join public.tdrs t on t.id = v_tdr;
  end loop;
end $$;
revoke execute on function public.fn_auditoria_contexto(uuid) from public, anon;
grant execute on function public.fn_auditoria_contexto(uuid) to authenticated;
