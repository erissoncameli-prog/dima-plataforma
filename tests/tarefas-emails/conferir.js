// E-mails do Painel de Tarefas com banco e SMTP falsos: quem recebe, assunto e a linha "Sua ação / Nenhuma ação sua".
// uso: ESBUILD=<pasta node_modules com esbuild> node tests/tarefas-emails/conferir.js   (HTML em saida/)
'use strict'
const path = require('node:path'), fs = require('node:fs')
const esbuild = require(process.env.ESBUILD ? path.join(process.env.ESBUILD, 'esbuild') : 'esbuild')
const RAIZ = path.resolve(__dirname, '..', '..'), SAIDA = path.join(__dirname, 'saida')
fs.mkdirSync(SAIDA, { recursive: true })
const falhas = []; let n = 0
const ok = (c, m) => { n++; if (!c) falhas.push(m) }

const U = { cri: ['Luciana Criadora', 'cri@x'], res: ['Elielton Responsavel', 'res@x'], res2: ['Marcela Segunda', 'res2@x'], obs: ['Italo Observador', 'obs@x'], sub: ['Tayna Subtarefa', 'sub@x'], sup: ['Super Admin', 'sup@x'] }
const usu = id => ({ id, nome_completo: U[id][0], email: U[id][1], ativo: true })
function banco (x = {}) {
  return {
    tarefas: { id: 't1', codigo: 'TR-900', titulo: 'Relatório de campo', status: 'a_fazer', prioridade: 'media', dt_prazo: '2026-12-30', criado_por: 'cri', tipo: 'outras', dados_tipo: {},
      criador: { ...usu('cri'), ativo: x.criadorAtivo !== false }, ...x.tarefa },
    tarefa_participantes: [['res', 'responsavel'], ['res2', 'responsavel'], ['obs', 'observador'], ...(x.parts || [])].map(([u, papel]) => ({ papel, usuario_id: u, usuario: usu(u) })),
    tarefa_checklist: x.subs || [], tarefa_convidados_sem_cadastro: [], tarefa_anexos: [], configuracoes_sistema: null,
    tarefa_comentarios: { id: 'c1', corpo: 'Entrega para revisão: segue o relatório' },
    usuarios: Object.keys(U).map(usu).map(u => ({ ...u, perfil: u.id === 'sup' ? 'super_admin' : 'tecnico' })),
    fila: x.fila, alvo: x.alvo || [], digest: x.digest || [],
  }
}
let DB, ENVIOS, handler
function consulta (tab) {
  const f = {}; let unico = false
  const q = { select: () => q, order: () => q, limit: () => q, in: () => q, update: () => q, not: () => q,
    eq: (k, v) => { f[k] = v; return q }, single: () => { unico = true; return q }, maybeSingle: () => { unico = true; return q },
    then: res => { let d = DB[tab]
      if (Array.isArray(d)) { d = d.filter(r => Object.entries(f).every(([k, v]) => r[k] === undefined || r[k] === v)); if (unico) d = d[0] || null }
      return Promise.resolve({ data: d ?? null, error: null }).then(res) } }
  return q
}
globalThis.__sb = () => ({ from: consulta, rpc: async nome => ({ error: null, data: nome === 'fn_tarefa_email_reservar' ? DB.fila : nome === 'fn_tarefa_alvo_comentario' ? DB.alvo : nome === 'fn_tarefa_digest' ? DB.digest : [] }) })
globalThis.__mail = m => { ENVIOS.push(m); return Promise.resolve({}) }
globalThis.Deno = { env: { get: () => 'x' }, serve: h => { handler = h } }
const falso = { name: 'falso', setup (b) {
  b.onResolve({ filter: /^npm:/ }, a => ({ path: a.path, namespace: 'npm' }))
  b.onLoad({ filter: /.*/, namespace: 'npm' }, a => ({ contents: /supabase/.test(a.path) ? 'export const createClient = () => globalThis.__sb()' : 'export default { createTransport: () => ({ sendMail: m => globalThis.__mail(m) }) }' }))
} }
async function carregar (f) {
  const r = await esbuild.build({ entryPoints: [path.join(RAIZ, 'supabase/functions', f, 'index.ts')], bundle: true, write: false, format: 'iife', plugins: [falso], logLevel: 'error' })
  ;(0, eval)(r.outputFiles[0].text); return handler
}
const txt = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

;(async () => {
  const h = await carregar('enviar-email-tarefa')
  const mandar = async (nome, x) => {
    DB = banco(x); ENVIOS = []
    const r = await (await h(new Request('http://x', { method: 'POST', body: JSON.stringify({ acao: 'drenar' }) }))).json()
    ok(r.ok && !r.res?.some(i => !i.ok), nome + ': envio ' + JSON.stringify(r))
    const por = {}
    for (const m of ENVIOS) { por[m.to.split('@')[0]] = { a: m.subject, t: txt(m.html) }; fs.writeFileSync(path.join(SAIDA, `${nome}-${m.to.split('@')[0]}.html`), m.html) }
    return por
  }
  const fila = (evento, dados = {}, destinatarios = null) => [{ id: 'f1', tarefa_id: 't1', evento, destinatarios, dados }]

  let p = await mandar('atribuicao', { fila: fila('atribuicao') })
  ok(/Sua ação: fazer até 30\/12\/2026 e enviar para validação de Luciana Criadora/.test(p.res.t), 'atribuição: ação do responsável')
  ok(/Responder a este e-mail entrega a tarefa/.test(p.res.t) && !/entrega a tarefa/.test(p.obs.t) && !p.cri, 'atribuição: aviso de que responder entrega')
  p = await mandar('atribuicao-sistema', { tarefa: { entidade_tipo: 'viagem_devolucao' }, fila: fila('atribuicao') })
  ok(/Ela fecha sozinha/.test(p.res.t) && !/entrega a tarefa/.test(p.res.t), 'tarefa do sistema: responder não entrega')
  p = await mandar('atribuicao-com-sub', { subs: [{ id: 's1', tarefa_id: 't1', concluida: false }], fila: fila('atribuicao') })
  ok(/só registra um comentário/.test(p.res.t), 'com subtarefa pendente: responder só comenta')

  p = await mandar('revisao', { tarefa: { status: 'em_revisao' }, fila: fila('revisao', { comentario_id: 'c1', autor_id: 'res' }) })
  ok(Object.keys(p).sort().join() === 'cri,obs,res', 'revisão: recebe quem criou, observador e quem entregou — não o outro responsável: ' + Object.keys(p))
  ok(/^Para validar/.test(p.cri.a) && /Sua ação: validar a entrega de Elielton Responsavel/.test(p.cri.t) && /segue o relatório/.test(p.cri.t) && !/Entrega para revisão:/.test(p.cri.t), 'revisão: quem criou valida')
  ok(/^Entrega registrada/.test(p.res.a) && /Nenhuma ação sua: agora é com Luciana Criadora/.test(p.res.t), 'revisão: confirmação a quem entregou')
  ok(/^Para conhecimento/.test(p.obs.a), 'revisão: observador não recebe assunto de aprovação')
  p = await mandar('revisao-criador-inativo', { criadorAtivo: false, tarefa: { status: 'em_revisao' }, fila: fila('revisao', { comentario_id: 'c1', autor_id: 'res' }) })
  ok(p.sup && !p.cri && /Sua ação: validar/.test(p.sup.t), 'quem criou inativo: vai ao super_admin')

  const s1 = { id: 's1', tarefa_id: 't1', descricao: 'Enviar fotos', concluida: false, responsavel_usuario_id: 'sub', usuario: usu('sub') }
  p = await mandar('subtarefa', { parts: [['sub', 'observador']], subs: [s1], fila: fila('subtarefa', { checklist_id: 's1' }) })
  ok(Object.keys(p).join() === 'sub' && /Sua ação: fazer a subtarefa/.test(p.sub.t) && /Responder a este e-mail conclui a subtarefa/.test(p.sub.t), 'subtarefa: ação e resposta')
  p = await mandar('subtarefa-pronta', { subs: [{ ...s1, concluida: true }], fila: fila('subtarefa_concluida', { checklist_id: 's1', autor_id: 'sub', pendentes: 0 }, ['res', 'res2']) })
  ok(Object.keys(p).sort().join() === 'res,res2' && /^Pronta para enviar/.test(p.res.a) && /envie a tarefa para validação/.test(p.res.t), 'última subtarefa: pronta para enviar')
  p = await mandar('resposta-falta-sub', { subs: [s1], fila: fila('resposta_registrada', { autor_id: 'res', resultado: 'falta_subtarefa', pendentes: 1 }, ['res']) })
  ok(Object.keys(p).join() === 'res' && /falta 1 subtarefa/.test(p.res.t), 'resposta com subtarefa pendente')
  p = await mandar('comentario-criador', { alvo: ['cri', 'res2'], fila: fila('comentario', { comentario_id: 'c1', autor_id: 'res' }, ['cri', 'res2']) })
  ok(Object.keys(p).sort().join() === 'cri,res2' && /Nenhuma ação obrigatória/.test(p.cri.t) && /Sua ação: ler o comentário/.test(p.res2.t), 'comentário: papel de cada um')

  const hc = await carregar('cron-tarefas')
  const it = (u, grupo, codigo, detalhe) => ({ usuario_id: u, nome: U[u][0], email: U[u][1], grupo, tarefa_id: 't1', codigo, titulo: 'Tarefa <b>x</b>', dt_prazo: '2026-12-01', detalhe })
  DB = banco({ digest: [it('cri', 'validar', 'TR-1', 'Entregue por Elielton há 3 dias úteis'), it('cri', 'fazer', 'TR-2', 'Faça e conclua'), it('res', 'fazer', 'TR-3', 'Faça e envie para validação')] }); ENVIOS = []
  const r = await (await hc(new Request('http://x'))).json()
  ENVIOS.forEach(m => fs.writeFileSync(path.join(SAIDA, `resumo-${m.to.split('@')[0]}.html`), m.html))
  ok(r.enviados === 2 && ENVIOS[0].subject === 'Suas tarefas: 1 para validar, 1 para fazer', 'resumo: assunto ' + ENVIOS[0]?.subject)
  ok(/Para você validar \(1\)/.test(txt(ENVIOS[0].html)) && !/<b>x<\/b>/.test(ENVIOS[0].html), 'resumo: blocos e escape')
  DB = banco({ digest: [] }); ENVIOS = []
  ok((await (await hc(new Request('http://x'))).json()).enviados === 0 && !ENVIOS.length, 'dia sem nada: nenhum e-mail')

  if (falhas.length) { console.error('FALHOU:\n- ' + falhas.join('\n- ')); process.exit(1) }
  console.log(`ok: ${n} conferências`)
})().catch(e => { console.error(e); process.exit(1) })
