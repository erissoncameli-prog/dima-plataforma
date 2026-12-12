// captcha.js — desafio contra robôs no login (Cloudflare Turnstile, gratuito), 12/12/2026.
//
// Por que: o login vai direto do navegador ao Supabase Auth, que só limita por IP. Com o captcha ligado
// no Supabase (Authentication › Attack Protection › Enable CAPTCHA protection, provedor Turnstile), cada
// tentativa de senha exige um desafio resolvido num navegador — milhares de tentativas por robô deixam de
// ser viáveis. As confirmações por senha dentro da plataforma não passam pelo login (são conferidas no
// banco: fn_senha_tentativa), então não são afetadas.
//
// DESLIGADO enquanto SITEKEY estiver vazio: nenhuma tela carrega nada da Cloudflare.
// Ordem para ligar (senão o login para):
//   1. Cloudflare › Turnstile › Add widget (gratuito): domínios fundobrasilonu-plataforma.vercel.app (+ os da
//      plataforma), modo "Managed". Copiar a CHAVE DO SITE (pública) para SITEKEY abaixo e publicar
//      (rodar scripts/carimbar-versao.js; o app de campo precisa de VERSAO + 1 no diagnostico-sw.js).
//   2. Depois do deploy: no Supabase, ligar o captcha com a CHAVE SECRETA (fica só no painel do Supabase).
// Desligar: o inverso (primeiro o painel do Supabase, depois SITEKEY vazio).
//
// Uso na tela de login:
//   DimaCaptcha.montar(elementoVazio)            — uma vez, ao abrir a tela (não faz nada se desligado)
//   const t = await DimaCaptcha.token([el])      — no envio; null se desligado; lança erro se o desafio falhar
//   signInWithPassword({ email, password, options: t ? { captchaToken: t } : undefined })
// O token vale uma vez só (e por 5 min): pedir um novo a cada tentativa.
;(function () {
  'use strict'
  const SITEKEY = ''
  const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

  let carregando = null, widget = null, alvo = null, usado = false, pendente = null

  function carregar () {
    if (window.turnstile) return Promise.resolve()
    if (!carregando) {
      carregando = new Promise((res, rej) => {
        const s = document.createElement('script')
        s.src = SRC; s.async = true; s.defer = true
        s.onload = () => res()
        s.onerror = () => { carregando = null; rej(new Error('captcha_carregar')) }
        document.head.appendChild(s)
      })
    }
    return carregando
  }

  function terminar (erro, token) {
    const p = pendente; pendente = null
    if (!p) return
    clearTimeout(p.relogio)
    erro ? p.rej(erro) : p.res(token)
  }

  async function montar (el) {
    if (!SITEKEY || !el) return
    if (widget !== null && el === alvo && document.contains(el)) return
    // tela redesenhada (o Pulso remonta o formulário): tira o desafio antigo e monta no elemento novo
    if (widget !== null) { try { window.turnstile.remove(widget) } catch (_) {} widget = null }
    alvo = el; usado = false
    await carregar()
    widget = window.turnstile.render(el, {
      sitekey: SITEKEY,
      execution: 'execute',             // só roda quando a pessoa clica em Entrar
      appearance: 'interaction-only',   // invisível, a não ser que a Cloudflare peça uma interação
      language: 'auto',
      callback: t => terminar(null, t),
      'error-callback': () => { terminar(new Error('captcha_falhou')); return true },
      'timeout-callback': () => terminar(new Error('captcha_tempo')),
      'expired-callback': () => { usado = true },
    })
  }

  // el (opcional): onde o desafio aparece se a Cloudflare pedir interação; sem ele, o da montagem ou o fim da página
  async function token (el) {
    if (!SITEKEY) return null
    if (el) await montar(el)
    if (widget === null || !document.contains(alvo)) {
      const d = document.createElement('div'); d.className = 'dima-captcha'; document.body.appendChild(d)
      await montar(d)
    }
    if (usado) window.turnstile.reset(widget)
    usado = true
    if (pendente) terminar(new Error('captcha_substituido'))
    return new Promise((res, rej) => {
      pendente = { res, rej, relogio: setTimeout(() => terminar(new Error('captcha_tempo')), 120000) }
      window.turnstile.execute(widget)
    })
  }

  window.DimaCaptcha = {
    ativo: () => !!SITEKEY,
    montar: el => montar(el).catch(e => console.warn('[captcha]', e.message)),
    token,
  }
})()
