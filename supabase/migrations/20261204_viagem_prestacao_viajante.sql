-- ════════════════════════════════════════════════════════════════════════════
-- Prestação de contas por VIAJANTE e bloqueio no banco (29/11/2026)
--
-- Antes: o protocolo era um bloco só. A tela exigia o relatório de todos para enviar
-- a prestação, e o bloqueio olhava só "tem relatório?" — quem não viajou e já devolveu
-- a diária (nunca terá relatório) ficava bloqueado até o colega resolver (VGM-2026-021).
--
-- Regra (pedido do dono):
--   1. Cada viajante fica EM DIA sozinho, quando entrega a parte dele:
--        viajou (ou viajou em parte) ⇒ relatório de viagem
--                                    + cartões de embarque, se teve passagem comprada (sit_passagem = 'aprovado')
--        não viajou ou viajou em parte ⇒ comprovante de devolução das diárias ENVIADO
--                                    (status 'devolvido' basta; a confirmação do financeiro não prende o viajante)
--        O reembolso da passagem é UNESCO/agência e não prende o viajante.
--   2. Prazo da prestação = retorno + 5 dias. Bloqueia quando UM protocolo pendente
--      passa de 15 dias de atraso (além do prazo).
--   3. Bloqueia também quem já tem DOIS protocolos com prestação em aberto (aprovado ou em
--      prestação), mesmo dentro do prazo: não entra no terceiro até prestar contas de um deles.
--   4. Protocolo 'realizado'/'nao_realizado' = prestação encerrada pela coordenação.
--
-- Onde vale: vw_viagem_prestacao_viajante (situação de cada viajante) → fn_viagem_bloqueio_calc
-- (regra do bloqueio) → trava ao incluir viajante em rascunho/solicitado, ao enviar e ao aprovar
-- o protocolo, e "realizado" só com relatório e cartões de quem viajou. A tela e o e-mail
-- automático (cron-prestacao) leem as mesmas funções.
-- ════════════════════════════════════════════════════════════════════════════

-- ── o que falta a um viajante (SECURITY DEFINER: lê devoluções sem depender da RLS) ──
create or replace function public.fn_viagem_prestacao_falta(p_viajante uuid)
returns text[]
language sql
stable
security definer
set search_path to 'public'
as $$
  select array_remove(array[
    case when coalesce(v.desfecho, '') <> 'nao_realizada' and v.relatorio_url is null
         then 'relatorio' end,
    case when coalesce(v.desfecho, '') <> 'nao_realizada'
          and coalesce(v.tem_passagem, false) and v.sit_passagem = 'aprovado'
          and coalesce(cardinality(v.cartoes_embarque_urls), 0) = 0
         then 'cartoes' end,
    case when exists (select 1 from public.viagem_devolucoes d
                       where d.viajante_id = v.id and d.componente = 'diaria'
                         and d.status = 'aguardando_devolucao')
         then 'devolucao_diarias' end
  ], null)
  from public.viagem_viajantes v
  where v.id = p_viajante
$$;

revoke execute on function public.fn_viagem_prestacao_falta(uuid) from public, anon;
grant execute on function public.fn_viagem_prestacao_falta(uuid) to authenticated, service_role;

-- ── situação da prestação de cada viajante (linhas = RLS de viagem_viajantes) ──
create or replace view public.vw_viagem_prestacao_viajante
with (security_invoker = true) as
select
  v.id                                   as viajante_id,
  v.protocolo_id,
  p.numero,
  p.situacao                             as situacao_protocolo,
  p.dt_retorno,
  (p.dt_retorno + 5)                     as prazo,
  v.nome,
  v.beneficiario_id,
  nullif(regexp_replace(coalesce(v.cpf, ''), '\D', '', 'g'), '') as cpf_digitos,
  nullif(lower(btrim(coalesce(v.email, ''))), '')                as email_norm,
  v.desfecho,
  f.falta,
  case
    when p.situacao in ('realizado', 'nao_realizado') then 'encerrada'
    when p.situacao not in ('aprovado', 'em_prestacao') then 'nao_se_aplica'
    when not (coalesce(v.tem_passagem, false) or coalesce(v.tem_diaria, false)) then 'nao_se_aplica'
    when coalesce(cardinality(f.falta), 0) = 0 then 'em_dia'
    else 'pendente'
  end                                    as situacao,
  case when p.dt_retorno is not null
       then ((now() at time zone 'America/Rio_Branco')::date - (p.dt_retorno + 5)) end as dias_atraso,
  v.relatorio_data,
  v.alerta_prestacao_em,
  v.bloqueio_prestacao_em
from public.viagem_viajantes v
join public.viagem_protocolos p on p.id = v.protocolo_id
cross join lateral (select public.fn_viagem_prestacao_falta(v.id) as falta) f;

revoke all on public.vw_viagem_prestacao_viajante from public, anon;
grant select on public.vw_viagem_prestacao_viajante to authenticated, service_role;

-- ── regra do bloqueio (uso interno: triggers e funções abaixo) ──
create or replace function public.fn_viagem_bloqueio_calc(p_cpf text, p_email text, p_beneficiario uuid, p_ignorar uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  c_atraso_max constant int := 15;   -- dias além do prazo (retorno + 5)
  c_limite     constant int := 2;    -- protocolos com prestação em aberto
  v_cpf   text := nullif(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'), '');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_pend  jsonb;
  v_n     int;
  v_atr   int;
begin
  if v_cpf is not null and length(v_cpf) < 11 then v_cpf := null; end if;
  if v_cpf is null and v_email is null and p_beneficiario is null then
    return jsonb_build_object('bloqueado', false, 'motivo', null, 'n_pendentes', 0, 'pendentes', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
            'protocolo_id', x.protocolo_id, 'numero', x.numero, 'situacao', x.situacao_protocolo,
            'dt_retorno', x.dt_retorno, 'prazo', x.prazo, 'dias_atraso', x.dias_atraso, 'falta', x.falta)
          order by x.dias_atraso desc nulls last), '[]'::jsonb),
         count(*)::int,
         max(x.dias_atraso)
    into v_pend, v_n, v_atr
  from (
    select distinct on (w.protocolo_id) w.*
    from public.vw_viagem_prestacao_viajante w
    where w.situacao = 'pendente'
      and w.protocolo_id is distinct from p_ignorar
      and (   (v_cpf is not null and w.cpf_digitos = v_cpf)
           or (v_email is not null and w.email_norm = v_email)
           or (p_beneficiario is not null and w.beneficiario_id = p_beneficiario))
    order by w.protocolo_id, w.dias_atraso desc nulls last
  ) x;

  return jsonb_build_object(
    'bloqueado',   coalesce(v_atr > c_atraso_max, false) or v_n >= c_limite,
    'motivo',      case when coalesce(v_atr > c_atraso_max, false) then 'atraso'
                        when v_n >= c_limite then 'limite' end,
    'n_pendentes', v_n,
    'maior_atraso', v_atr,
    'pendentes',   v_pend,
    'atraso_max',  c_atraso_max,
    'limite',      c_limite,
    'prazo_dias',  5);
end $$;

revoke execute on function public.fn_viagem_bloqueio_calc(text, text, uuid, uuid) from public, anon, authenticated;

-- ── texto do erro (mesmo texto na tela) ──
create or replace function public.fn_viagem_bloqueio_msg(p_nome text, p_b jsonb)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select case p_b->>'motivo'
    when 'atraso' then
      coalesce(p_nome, 'O viajante') || ' está com a prestação de contas do protocolo '
      || coalesce((select e->>'numero' from jsonb_array_elements(p_b->'pendentes') e
                    order by (e->>'dias_atraso')::int desc nulls last limit 1), '—')
      || ' atrasada há ' || (p_b->>'maior_atraso') || ' dias (o limite é '
      || (p_b->>'atraso_max') || ' dias depois do prazo). Só pode entrar em outra viagem depois de prestar contas.'
    when 'limite' then
      coalesce(p_nome, 'O viajante') || ' já tem ' || (p_b->>'n_pendentes')
      || ' protocolos com prestação de contas em aberto ('
      || (select string_agg(e->>'numero', ', ') from jsonb_array_elements(p_b->'pendentes') e)
      || '). Só pode entrar em outro depois de prestar contas de um deles.'
  end
$$;

revoke execute on function public.fn_viagem_bloqueio_msg(text, jsonb) from public, anon;
grant execute on function public.fn_viagem_bloqueio_msg(text, jsonb) to authenticated, service_role;

-- ── para a tela: uma pessoa (ao escolher o beneficiário no protocolo) ──
create or replace function public.fn_viagem_bloqueio_pessoa(p_cpf text, p_email text,
  p_beneficiario uuid default null, p_protocolo uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare v_b jsonb;
begin
  if not coalesce(public.fn_modulo_liberado('viagens'), false) then
    raise exception 'VIAGEM_PERMISSAO: sem acesso ao módulo Viagens.' using errcode = '42501';
  end if;
  v_b := public.fn_viagem_bloqueio_calc(p_cpf, p_email, p_beneficiario, p_protocolo);
  return v_b || jsonb_build_object('mensagem', public.fn_viagem_bloqueio_msg(null, v_b));
end $$;

revoke execute on function public.fn_viagem_bloqueio_pessoa(text, text, uuid, uuid) from public, anon;
grant execute on function public.fn_viagem_bloqueio_pessoa(text, text, uuid, uuid) to authenticated;

-- ── para a tela: coluna "Prestação" da lista de beneficiários ──
create or replace function public.fn_viagem_bloqueio_beneficiarios()
returns table (beneficiario_id uuid, bloqueado boolean, motivo text, n_pendentes int,
               maior_atraso int, numeros text[])
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not coalesce(public.fn_modulo_liberado('viagens'), false) then
    raise exception 'VIAGEM_PERMISSAO: sem acesso ao módulo Viagens.' using errcode = '42501';
  end if;
  return query
  select b.id, (x.r->>'bloqueado')::boolean, x.r->>'motivo', (x.r->>'n_pendentes')::int,
         (x.r->>'maior_atraso')::int,
         array(select e->>'numero' from jsonb_array_elements(x.r->'pendentes') e)
  from public.beneficiarios b
  cross join lateral (select public.fn_viagem_bloqueio_calc(b.cpf, b.email, b.id, null) as r) x
  where (x.r->>'n_pendentes')::int > 0;
end $$;

revoke execute on function public.fn_viagem_bloqueio_beneficiarios() from public, anon;
grant execute on function public.fn_viagem_bloqueio_beneficiarios() to authenticated;

-- ── trava 1: incluir viajante bloqueado em protocolo novo (rascunho/solicitado) ──
create or replace function public.fn_trg_viagem_viaj_prestacao()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_sit text; v_b jsonb;
begin
  if tg_op = 'UPDATE'
     and new.cpf is not distinct from old.cpf and new.email is not distinct from old.email
     and new.beneficiario_id is not distinct from old.beneficiario_id
     and new.protocolo_id is not distinct from old.protocolo_id then
    return new;
  end if;
  select situacao into v_sit from public.viagem_protocolos where id = new.protocolo_id;
  if v_sit is null or v_sit not in ('rascunho', 'solicitado') then return new; end if;
  v_b := public.fn_viagem_bloqueio_calc(new.cpf, new.email, new.beneficiario_id, new.protocolo_id);
  if coalesce((v_b->>'bloqueado')::boolean, false) then
    raise exception 'VIAGEM_PRESTACAO_PENDENTE: %', public.fn_viagem_bloqueio_msg(new.nome, v_b)
      using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke execute on function public.fn_trg_viagem_viaj_prestacao() from public, anon, authenticated;

create or replace trigger trg_viagem_viaj_prestacao
  before insert or update on public.viagem_viajantes
  for each row execute function public.fn_trg_viagem_viaj_prestacao();

-- ── trava 2: enviar/aprovar com viajante bloqueado; "realizado" sem os documentos ──
create or replace function public.fn_trg_viagem_prestacao_protocolo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare r record; v_b jsonb; v_falta text;
begin
  if new.situacao is not distinct from old.situacao then return new; end if;

  if new.situacao in ('solicitado', 'aprovado') and old.situacao in ('rascunho', 'solicitado') then
    for r in select x.nome, x.cpf, x.email, x.beneficiario_id
               from public.viagem_viajantes x where x.protocolo_id = new.id loop
      v_b := public.fn_viagem_bloqueio_calc(r.cpf, r.email, r.beneficiario_id, new.id);
      if coalesce((v_b->>'bloqueado')::boolean, false) then
        raise exception 'VIAGEM_PRESTACAO_PENDENTE: %', public.fn_viagem_bloqueio_msg(r.nome, v_b)
          using errcode = 'P0001';
      end if;
    end loop;
  end if;

  if new.situacao = 'realizado' then
    select string_agg(x.nome || ' (' || array_to_string(array(
             select case f when 'relatorio' then 'relatório de viagem'
                           when 'cartoes' then 'cartões de embarque' end
             from unnest(public.fn_viagem_prestacao_falta(x.id)) f
             where f in ('relatorio', 'cartoes')), ' e ') || ')', '; ')
      into v_falta
    from public.viagem_viajantes x
    where x.protocolo_id = new.id
      and coalesce(x.desfecho, '') <> 'nao_realizada'
      and (coalesce(x.tem_passagem, false) or coalesce(x.tem_diaria, false))
      and public.fn_viagem_prestacao_falta(x.id) && array['relatorio', 'cartoes'];
    if v_falta is not null then
      raise exception 'VIAGEM_PRESTACAO_INCOMPLETA: falta a prestação de contas de %.', v_falta
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end $$;

revoke execute on function public.fn_trg_viagem_prestacao_protocolo() from public, anon, authenticated;

create or replace trigger trg_viagem_prestacao
  before update of situacao on public.viagem_protocolos
  for each row execute function public.fn_trg_viagem_prestacao_protocolo();
