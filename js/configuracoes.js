// Código da página pages/configuracoes.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
// ── Estado ───────────────────────────────────────────────────
let cfg = {
  projeto_id: 'default', projeto_nome: '', projeto_codigo: '',
  projeto_localizacao: '', projeto_data_acordo: '', projeto_data_fim: '', cor_primaria: '#1F4E2C',
  logos_topo: [], logo_projeto: { url: '', alt: '' },
  logos_parceiros: [], fotos: []
};
let tabAtual = 'identidade';
let salvando = false;
let fotoPreviewIdx = 0;
let fotoTimer;
let sujo = false; // alteração ainda não salva
const COR_PADRAO = '#1F4E2C';
const corValida = v => /^#[0-9A-Fa-f]{6}$/.test(v || '') ? v : COR_PADRAO;
function marcarSujo(v = true) {
  sujo = v;
  const el = document.getElementById('cfg-pendente'); if (el) el.hidden = !v;
}
window.addEventListener('beforeunload', e => { if (sujo) { e.preventDefault(); e.returnValue = ''; } });
// qualquer digitação ou troca no editor conta como alteração
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('.ad-cfg-ed')) marcarSujo(); });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('.ad-cfg-ed') && e.target.type !== 'file') marcarSujo(); });


// ── Init ─────────────────────────────────────────────────────
(async () => {
  const usuario = await carregarUsuario();
  if (!usuario) { window.location.href = '../index.html'; return; }
  if (appState.perfil !== 'super_admin') { window.location.href = 'dashboard.html'; return; }

  document.getElementById('app').innerHTML =
    gerarLayout('Dados do sistema', 'configuracoes') + '</div></div></div>';
  adSeletorTema();

  await carregarConfig();
  renderPagina();
  window.addEventListener('resize', ajustarPreview);
  iniciarSino();
})();

// ── Carregar config ───────────────────────────────────────────
async function carregarConfig() {
  const { data } = await db.from('configuracoes_sistema')
    .select('*').eq('projeto_id', 'default').single();
  if (data) {
    cfg = {
      projeto_id: data.projeto_id || 'default',
      projeto_nome: data.projeto_nome || '',
      projeto_codigo: data.projeto_codigo || '',
      projeto_localizacao: data.projeto_localizacao || '',
      projeto_data_acordo: data.projeto_data_acordo || '',
      projeto_data_fim: data.projeto_data_fim || '',
      cor_primaria: corValida(data.cor_primaria),
      logos_topo: data.logos_topo || [],
      logo_projeto: data.logo_projeto || { url: '', alt: '' },
      logos_parceiros: data.logos_parceiros || [],
      fotos: data.fotos || []
    };
  }
}

// ── Render página ─────────────────────────────────────────────
function renderPagina() {
  document.getElementById('page-body').innerHTML = `
  <div class="fade-in">
    <div class="ad-topo"><div><h2>Dados do sistema</h2><p>Nome, cor, fotos e logos da tela de entrada da plataforma. A prévia ao lado mostra o resultado antes de salvar.</p></div></div>
    <div class="ad-cfg">
      <div class="ad-card ad-cfg-ed">
        <div class="ad-seg" role="tablist" aria-label="Seções">
          <button type="button" role="tab" class="tab-btn" aria-pressed="true" onclick="setTab('identidade',this)">${adIc('paleta','p')} Identidade</button>
          <button type="button" role="tab" class="tab-btn" aria-pressed="false" onclick="setTab('fotos',this)">${adIc('imagem','p')} Fotos e vídeos</button>
          <button type="button" role="tab" class="tab-btn" aria-pressed="false" onclick="setTab('logos',this)">${adIc('globo','p')} Logos</button>
        </div>
        <div class="ad-cfg-corpo">
          ${renderTabIdentidade()}
          ${renderTabFotos()}
          ${renderTabLogos()}
        </div>
        <div class="ad-cfg-pe">
          <span class="ad-pendente" id="cfg-pendente" hidden>${adIc('alerta','p')}Alterações não salvas</span>
          <span class="ad-sp"></span>
          <button type="button" class="btn btn-primary" id="btn-salvar" onclick="salvarConfig()">${adIc('salvar','p')}Salvar alterações</button>
        </div>
      </div>
      <div class="ad-prev-wrap">
        <div class="ad-prev-cab"><b>Prévia</b><span>como a tela de entrada vai aparecer · igual nos dois temas</span></div>
        <div id="preview-outer">${renderPreviewHTML()}</div>
      </div>
    </div>
  </div>`;

  initDragDrop('lista-fotos', sincronizarFotosDOM);
  initDragDrop('lista-topo', sincronizarTopoDOM);
  initDragDrop('lista-parceiro', sincronizarParceirosDOM);
  iniciarTimerFotos();
  ajustarPreview();
  lgConferirContraste();
}

// ── Tab: Identidade ───────────────────────────────────────────
function renderTabIdentidade() {
  return `
  <div id="tab-identidade" class="tab-content ativo">
    <div class="form-group">
      <label class="form-label">Nome do projeto</label>
      <input class="form-control" value="${esc(cfg.projeto_nome)}"
        oninput="cfg.projeto_nome=this.value;pvTextos()"
        placeholder="Nome completo do projeto">
    </div>
    <div class="form-group">
      <label class="form-label">Código do projeto</label>
      <input class="form-control" value="${esc(cfg.projeto_codigo)}"
        oninput="cfg.projeto_codigo=this.value;pvTextos()"
        placeholder="Ex: 218BRA2001 · UNESCO/MPTF">
    </div>
    <div class="form-group">
      <label class="form-label">Localização / subtítulo</label>
      <input class="form-control" value="${esc(cfg.projeto_localizacao)}"
        oninput="cfg.projeto_localizacao=this.value;pvTextos()"
        placeholder="Ex: Rio Branco, Acre — Fundo Multipartes">
    </div>
    <div class="form-group">
      <label class="form-label" for="cfg-data-acordo">Data de assinatura do acordo</label>
      <input class="form-control" type="date" id="cfg-data-acordo" value="${esc(cfg.projeto_data_acordo)}"
        oninput="cfg.projeto_data_acordo=this.value">
      <div class="ad-dica" style="font-size:12px;color:var(--cinza-500);margin-top:4px">Marco inicial da Linha do Tempo do site público. Sem data, a linha começa no primeiro produto publicado.</div>
    </div>
    <div class="form-group">
      <label class="form-label" for="cfg-data-fim">Data prevista de encerramento do projeto</label>
      <input class="form-control" type="date" id="cfg-data-fim" value="${esc(cfg.projeto_data_fim)}"
        oninput="cfg.projeto_data_fim=this.value">
      <div class="ad-dica" style="font-size:12px;color:var(--cinza-500);margin-top:4px">Com a data do acordo, a Visão Geral desenha o ritmo planejado de execução e compara com o que já foi pago.</div>
    </div>
    <div class="form-group">
      <label class="form-label">Cor principal</label>
      <div class="color-row">
        <div class="color-swatch" id="cor-swatch" style="background:${corValida(cfg.cor_primaria)}"></div>
        <input class="form-control" id="inp-cor-hex" value="${esc(corValida(cfg.cor_primaria))}"
          maxlength="7" placeholder="#1F4E2C" aria-label="Cor principal em hexadecimal"
          oninput="onHexInput(this.value)" style="font-family:var(--font-mono);font-size:13px">
        <span class="ad-cor"><input type="color" value="${corValida(cfg.cor_primaria)}" aria-label="Escolher a cor"
          onchange="aplicarCor(this.value)"></span>
      </div>
      <p class="ad-cfg-txt" style="margin-top:6px">Fundo da área das fotos na tela de entrada enquanto elas carregam (ou se não houver foto). O botão Entrar usa sempre o verde da marca, para manter a leitura.</p>
    </div>
  </div>`;
}

function onHexInput(v) {
  if (/^#[0-9A-Fa-f]{6}$/.test(v)) aplicarCor(v);
}
function aplicarCor(v) {
  v = corValida(v); cfg.cor_primaria = v;
  const s = document.getElementById('cor-swatch');
  const h = document.getElementById('inp-cor-hex');
  if (s) s.style.background = v;
  if (h) h.value = v;
  const esq = document.getElementById('pv-esq');
  if (esq) esq.style.backgroundColor = v;
}

// ── Tab: Fotos ────────────────────────────────────────────────
function renderTabFotos() {
  const n = cfg.fotos.length;
  return `
  <div id="tab-fotos" class="tab-content">
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:14px">
      <p class="ad-cfg-txt">
        Slideshow da tela de login. Fotos e vídeos podem ser misturados e reordenados.<br>
        <strong>Foto:</strong> JPG/JPEG · máx <strong>5 MB</strong> · mín 1280×720 px, paisagem<br>
        <strong>Vídeo:</strong> MP4/WEBM · máx <strong>40 MB</strong> · recomendado até 15s
      </p>
      <span class="limit-badge ${n>=15?'warn':''}">${n}/15</span>
    </div>
    <div id="lista-fotos">
      ${cfg.fotos.map((f, i) => renderFotoItem(f, i)).join('')}
    </div>
    ${n < 15 ? `
    <button class="btn-add-item" onclick="document.getElementById('inp-foto').click()">
      ${adIc('mais','p')} Adicionar foto ou vídeo
    </button>
    <input type="file" id="inp-foto" accept=".jpg,.jpeg,.mp4,.webm" style="display:none"
      onchange="handleUploadFoto(this.files)">
    ` : `<p class="ad-cfg-txt" style="text-align:center;margin-top:8px">Limite de 15 itens atingido</p>`}
  </div>`;
}

function renderFotoItem(f, i) {
  const nomeArq = (f.url || '').split('/').pop().split('?')[0];
  const shortUrl = nomeArq.length > 36 ? '…' + nomeArq.slice(-33) : nomeArq;
  const isVideo = f.tipo === 'video';
  const thumb = isVideo
    ? `<div class="sort-thumb" style="position:relative;background:#111">
         <video src="${esc(imgUrl(f.url))}" muted preload="metadata" style="width:100%;height:100%;object-fit:cover;display:block"></video>
         <span style="position:absolute;inset:0;display:grid;place-items:center;color:#fff">${adIc('play','p')}</span>
       </div>`
    : `<img class="sort-thumb" src="${esc(imgUrl(f.url))}" alt="" onerror="this.style.opacity='.2'">`;
  return `
  <div class="sort-item" draggable="true" data-idx="${i}">
    <span class="drag-handle" title="Arrastar para reordenar" aria-hidden="true">${adIc('alca','p')}</span>
    ${thumb}
    <div class="sort-info">
      <input class="caption-input" value="${esc(f.legenda || '')}" placeholder="Legenda" aria-label="Legenda"
        oninput="cfg.fotos[${i}].legenda=this.value" onclick="event.stopPropagation()">
      <div class="alt-input" style="cursor:default">${isVideo ? 'vídeo · ' : 'foto · '}${esc(shortUrl)}</div>
    </div>
    <div class="sort-actions">
      <button type="button" class="btn-icon-sm danger" onclick="removerFoto(${i})" title="Remover" aria-label="Remover">${adIc('x','p')}</button>
    </div>
  </div>`;
}

async function handleUploadFoto(files) {
  if (!files.length) return;
  const file = files[0];
  const ext = file.name.split('.').pop().toLowerCase();
  const isVideo = ['mp4','webm'].includes(ext);
  const isFoto  = ['jpg','jpeg'].includes(ext);
  if (!isVideo && !isFoto) { toast('Apenas JPG/JPEG (foto) ou MP4/WEBM (vídeo).', 'error'); return; }
  const maxBytes = isVideo ? 40 * 1024 * 1024 : 5 * 1024 * 1024;
  const maxLabel = isVideo ? '40 MB' : '5 MB';
  if (file.size > maxBytes) { toast(`Tamanho máximo: ${maxLabel}.`, 'error'); return; }
  if (cfg.fotos.length >= 15) { toast('Limite de 15 itens atingido.', 'error'); return; }
  toast(isVideo ? 'Enviando vídeo...' : 'Enviando foto...', 'info');
  try {
    const url = await uploadArquivo(file, 'fotos');
    cfg.fotos.push({ url, legenda: '', ordem: cfg.fotos.length, tipo: isVideo ? 'video' : 'foto' });
    reRenderTab('fotos');
    initDragDrop('lista-fotos', sincronizarFotosDOM);
    pvFotos(); marcarSujo();
    toast((isVideo ? 'Vídeo adicionado' : 'Foto adicionada') + '. Salve para publicar.', 'success');
  } catch(e) { toast('Erro ao enviar: ' + e.message, 'error'); }
}

async function removerFoto(i) {
  const f = cfg.fotos[i]; if (!f) return;
  const ok = await adConfirmar({ titulo: f.tipo === 'video' ? 'Remover o vídeo?' : 'Remover a foto?', texto: 'Sai do slideshow da tela de entrada quando você salvar.', ok: 'Remover', perigo: true });
  if (!ok) return;
  cfg.fotos.splice(i, 1); marcarSujo();
  cfg.fotos.forEach((f, idx) => f.ordem = idx);
  reRenderTab('fotos');
  initDragDrop('lista-fotos', sincronizarFotosDOM);
  pvFotos();
}

function sincronizarFotosDOM() {
  const items = [...document.querySelectorAll('#lista-fotos .sort-item')];
  const nova = items.map(el => cfg.fotos[parseInt(el.dataset.idx)]).filter(Boolean);
  cfg.fotos = nova.map((f, i) => ({ ...f, ordem: i })); marcarSujo();
  reRenderTab('fotos');
  initDragDrop('lista-fotos', sincronizarFotosDOM);
  pvFotos();
}

// ── Tab: Logos ────────────────────────────────────────────────
// Cada logo tem duas versões: fundo claro (`url`, papel, faixa branca do e-mail, tema claro) e fundo
// escuro (`url_escuro`, menu verde, tela de entrada, cabeçalho do e-mail). Sem a versão do fundo, a
// plataforma põe a logo sobre uma placa (js/logos.js). A prévia mostra os dois fundos e mede o contraste.
const LG_ZONAS = {
  topo:     { lista: () => cfg.logos_topo,      max: 3, kb: 512 },
  parceiro: { lista: () => cfg.logos_parceiros, max: 8, kb: 1024 },
  projeto:  { lista: () => (cfg.logo_projeto && (cfg.logo_projeto.url || cfg.logo_projeto.url_escuro) ? [cfg.logo_projeto] : []), max: 1, kb: 512 },
};
const lgItem = (tipo, i) => LG_ZONAS[tipo].lista()[i];

function renderTabLogos() {
  const zona = (tipo, titulo, txt) => {
    const z = LG_ZONAS[tipo], ls = z.lista();
    return `<div class="ad-zona">
      <div class="section-label">${titulo} <span class="line"></span>
        ${z.max > 1 ? `<span class="limit-badge ${ls.length >= z.max ? 'warn' : ''}">${ls.length}/${z.max}</span>` : ''}</div>
      <p class="ad-cfg-txt" style="margin-bottom:10px">${txt} · <strong>PNG/SVG</strong> · máx <strong>${z.kb >= 1024 ? '1 MB' : '500 KB'}</strong></p>
      <div id="lista-${tipo}">${ls.map((l, i) => renderLogoItem(l, i, tipo)).join('')}</div>
      ${ls.length < z.max ? `<button type="button" class="btn-add-item" onclick="lgEnviar('${tipo}',-1,'claro')">${adIc('mais','p')} ${tipo === 'parceiro' ? 'Adicionar parceiro' : tipo === 'projeto' ? 'Adicionar logo do projeto' : 'Adicionar logo'} <small style="font-weight:400">(versão para fundo claro)</small></button>` : ''}
    </div>`;
  };
  return `
  <div id="tab-logos" class="tab-content">
    <div class="ad-aviso" style="margin-bottom:14px">${adIc('info','p')}<span>Estas logos valem para <b>todas</b> as telas, relatórios A4 e e-mails. Envie cada uma na versão para <b>fundo claro</b> e, se tiver, na versão para <b>fundo escuro</b> (letras brancas). Sem a versão escura, a logo aparece sobre uma placa clara nos fundos verdes.</span></div>
    ${zona('topo', 'Zona A — Topo', 'Menu lateral, tela de entrada, app do Diagnóstico, Pulso e topo dos relatórios A4')}
    ${zona('projeto', 'Zona B — Logo do projeto', 'Tela de entrada, app do Diagnóstico, cabeçalho dos e-mails e marca-d\'água dos relatórios')}
    ${zona('parceiro', 'Zona C — Parceiros', 'Realização e parceiros: tela de entrada, portal público, relatórios A4 e faixa dos e-mails')}
    <input type="file" id="inp-logo" accept=".png,.svg" style="display:none" onchange="lgArquivo(this)">
  </div>`;
}

function renderLogoItem(l, i, tipo) {
  const sizeSel = tipo !== 'projeto' ? `
    <select class="size-select" onchange="setTamanho('${tipo}',${i},this.value)" aria-label="Tamanho">
      <option value="pequeno" ${l.tamanho==='pequeno'?'selected':''}>Peq.</option>
      <option value="medio"   ${(!l.tamanho||l.tamanho==='medio')?'selected':''}>Méd.</option>
      <option value="grande"  ${l.tamanho==='grande'?'selected':''}>Gde.</option>
    </select>` : '';
  const slot = (versao) => {
    const tem = versao === 'claro' ? !!l.url : !!l.url_escuro;
    const titulo = versao === 'claro' ? 'Fundo claro' : 'Fundo escuro';
    const nota = tem ? '' : versao === 'claro' ? 'Falta esta versão: no papel ela sai sobre placa verde' : 'Sem versão própria: usa placa clara';
    return `<div class="ad-lg-slot ${versao}">
      <div class="ad-lg-amostra ${versao}">${DimaLogos.img(l, versao, { altura: 26, tamanho: false, estilo: 'max-width:150px' })}</div>
      <div class="ad-lg-slot-p"><b>${titulo}</b>
        <span class="ad-lg-nota ${tem ? '' : 'falta'}" data-contraste="${tipo}:${i}:${versao}">${esc(nota)}</span></div>
      <div class="sort-actions">
        <button type="button" class="btn-icon-sm" onclick="lgEnviar('${tipo}',${i},'${versao}')" title="${tem ? 'Trocar' : 'Enviar'} a versão para ${titulo.toLowerCase()}" aria-label="${tem ? 'Trocar' : 'Enviar'} a versão para ${titulo.toLowerCase()}">${adIc(tem ? 'trocar' : 'mais','p')}</button>
        ${versao === 'escuro' && tem ? `<button type="button" class="btn-icon-sm danger" onclick="lgTirarEscuro('${tipo}',${i})" title="Tirar a versão para fundo escuro" aria-label="Tirar a versão para fundo escuro">${adIc('x','p')}</button>` : ''}
      </div>
    </div>`;
  };
  return `
  <div class="sort-item ad-lg-item" ${tipo !== 'projeto' ? 'draggable="true"' : ''} data-idx="${i}">
    <div class="ad-lg-cab">
      ${tipo !== 'projeto' ? `<span class="drag-handle" title="Arrastar para reordenar" aria-hidden="true">${adIc('alca','p')}</span>` : ''}
      <div class="sort-info">
        <input class="alt-input ad-lg-nome" value="${esc(l.alt||'')}" placeholder="Nome (texto alternativo)" aria-label="Nome da logo"
          oninput="setAlt('${tipo}',${i},this.value)">
      </div>
      ${sizeSel}
      <button type="button" class="btn-icon-sm danger" onclick="removerLogo('${tipo}',${i})" title="Remover a logo" aria-label="Remover a logo">${adIc('lixo','p')}</button>
    </div>
    <div class="ad-lg-slots">${slot('claro')}${slot('escuro')}</div>
  </div>`;
}

// Mede o contraste de cada versão contra o próprio fundo (só aviso; não impede salvar).
async function lgConferirContraste() {
  const notas = document.querySelectorAll('#tab-logos [data-contraste]');
  for (const el of notas) {
    const [tipo, i, versao] = el.dataset.contraste.split(':');
    const l = lgItem(tipo, Number(i)); if (!l) continue;
    const src = versao === 'claro' ? l.url : l.url_escuro;
    if (!src) continue;
    const r = await DimaLogos.contraste(src, versao === 'claro' ? '#FFFFFF' : DimaLogos.PLACA.escuro);
    if (!el.isConnected) continue;
    if (r === null) { el.textContent = ''; el.className = 'ad-lg-nota'; continue; }
    const ok = r >= 0.5;
    el.className = 'ad-lg-nota ' + (ok ? 'ok' : 'falta');
    el.textContent = ok ? 'Legível neste fundo'
      : versao === 'claro' ? 'Pouco contraste no fundo claro: confira se não é a versão de letras brancas'
      : 'Pouco contraste no fundo escuro: envie a versão de letras brancas ou tire esta para usar a placa';
  }
}

function lgRedesenhar() {
  reRenderTab('logos');
  initDragDrop('lista-topo', sincronizarTopoDOM);
  initDragDrop('lista-parceiro', sincronizarParceirosDOM);
  pvLogos();
  lgConferirContraste();
}

function setAlt(tipo, i, val) {
  const l = lgItem(tipo, i); if (!l) return;
  l.alt = val; marcarSujo(); pvLogos();
}
function setTamanho(tipo, i, val) {
  const l = lgItem(tipo, i); if (!l) return;
  l.tamanho = val; marcarSujo(); lgRedesenhar();
}

let lgAlvo = null;
function lgEnviar(tipo, i, versao) {
  lgAlvo = { tipo, i, versao };
  const inp = document.getElementById('inp-logo'); inp.value = ''; inp.click();
}
async function lgArquivo(inp) {
  const file = inp.files && inp.files[0]; const alvo = lgAlvo; lgAlvo = null;
  if (!file || !alvo) return;
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['png','svg'].includes(ext)) { toast('Apenas PNG ou SVG para logos.', 'error'); return; }
  const kb = LG_ZONAS[alvo.tipo].kb;
  if (file.size > kb * 1024) { toast(`Tamanho máximo: ${kb >= 1024 ? '1 MB' : '500 KB'}.`, 'error'); return; }
  toast('Enviando logo...', 'info');
  try {
    const url = await uploadArquivo(file, 'logos');
    const campo = alvo.versao === 'escuro' ? 'url_escuro' : 'url';
    if (alvo.i < 0) {
      const novo = { url: '', url_escuro: '', alt: file.name.replace(/\.[^.]+$/, ''), tamanho: 'medio', ordem: 0, [campo]: url };
      if (alvo.tipo === 'topo') cfg.logos_topo.push({ ...novo, ordem: cfg.logos_topo.length });
      else if (alvo.tipo === 'parceiro') cfg.logos_parceiros.push({ ...novo, ordem: cfg.logos_parceiros.length });
      else cfg.logo_projeto = novo;
    } else {
      const l = lgItem(alvo.tipo, alvo.i); if (!l) return;
      l[campo] = url;
    }
    marcarSujo(); lgRedesenhar();
    toast('Logo enviada. Salve para publicar.', 'success');
  } catch(e) { toast('Erro ao enviar: ' + e.message, 'error'); }
}
async function lgTirarEscuro(tipo, i) {
  const l = lgItem(tipo, i); if (!l) return;
  if (!l.url) { toast('Envie antes a versão para fundo claro: a logo não pode ficar sem nenhuma versão.', 'warning'); return; }
  const ok = await adConfirmar({ titulo: 'Tirar a versão para fundo escuro?', texto: 'Nos fundos verdes a logo passa a aparecer sobre uma placa clara.', ok: 'Tirar' });
  if (!ok) return;
  l.url_escuro = ''; marcarSujo(); lgRedesenhar();
}
async function removerLogo(tipo, i) {
  const ok = await adConfirmar({ titulo: tipo === 'parceiro' ? 'Remover este parceiro?' : 'Remover esta logo?', texto: 'Sai de todas as telas, relatórios e e-mails quando você salvar.', ok: 'Remover', perigo: true });
  if (!ok) return;
  if (tipo === 'topo') cfg.logos_topo.splice(i, 1);
  else if (tipo === 'parceiro') cfg.logos_parceiros.splice(i, 1);
  else cfg.logo_projeto = { url: '', url_escuro: '', alt: '' };
  marcarSujo(); lgRedesenhar();
}

function sincronizarTopoDOM() {
  const items = [...document.querySelectorAll('#lista-topo .sort-item')];
  cfg.logos_topo = items.map(el => cfg.logos_topo[parseInt(el.dataset.idx)]).filter(Boolean)
    .map((l, i) => ({ ...l, ordem: i })); marcarSujo();
  reRenderTab('logos');
  initDragDrop('lista-topo', sincronizarTopoDOM);
  initDragDrop('lista-parceiro', sincronizarParceirosDOM);
  pvLogos();
}

function sincronizarParceirosDOM() {
  const items = [...document.querySelectorAll('#lista-parceiro .sort-item')];
  cfg.logos_parceiros = items.map(el => cfg.logos_parceiros[parseInt(el.dataset.idx)]).filter(Boolean)
    .map((l, i) => ({ ...l, ordem: i })); marcarSujo();
  reRenderTab('logos');
  initDragDrop('lista-topo', sincronizarTopoDOM);
  initDragDrop('lista-parceiro', sincronizarParceirosDOM);
  pvLogos();
}

// ── Tabs ──────────────────────────────────────────────────────
function setTab(nome, btn) {
  tabAtual = nome;
  document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('ativo'));
  document.getElementById('tab-' + nome)?.classList.add('ativo');
}

function reRenderTab(nome) {
  const el = document.getElementById('tab-' + nome);
  if (!el) return;
  const ativo = el.classList.contains('ativo');
  const map = { identidade: renderTabIdentidade, fotos: renderTabFotos, logos: renderTabLogos };
  el.outerHTML = map[nome]();
  if (ativo) document.getElementById('tab-' + nome)?.classList.add('ativo');
}

// ── Preview ───────────────────────────────────────────────────
function renderPreviewHTML() {
  const primeiro = cfg.fotos[0];
  const ehVideo = primeiro?.tipo === 'video';
  const pvMidia = ehVideo
    ? `<video id="pv-foto" src="${esc(imgUrl(primeiro.url))}" autoplay muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>`
    : `<div id="pv-foto" style="background-image:url('${esc(imgUrl(primeiro?.url || ''))}')"></div>`;
  return `
  <div id="preview-frame">
    <div id="pv-esq" style="background-color:${corValida(cfg.cor_primaria)}">
      ${pvMidia}
      <div id="pv-overlay"></div>
      <div id="pv-conteudo">
        <div><div id="pv-logos-topo">${pvHtmlLogosTopo()}</div></div>
        <div id="pv-logo-projeto-wrap">
          <div id="pv-logo-projeto-box">${pvHtmlLogoProjeto()}</div>
        </div>
        <div>
          <div id="pv-proj-info">
            <div id="pv-proj-badge"><div class="pv-dot"></div>${esc(cfg.projeto_codigo)}</div>
            <div id="pv-proj-nome">${esc(cfg.projeto_nome)}</div>
            <div id="pv-proj-local">${esc(cfg.projeto_localizacao)}</div>
            <div id="pv-dots" style="display:flex;gap:4px;margin-top:8px">${pvHtmlDots()}</div>
          </div>
        </div>
      </div>
      <div class="pv-foto-contador">${cfg.fotos.length ? '1 / ' + cfg.fotos.length : ''}</div>
      <div class="pv-foto-legenda">${esc(cfg.fotos[0]?.legenda || 'APAs · Rio Branco, Acre')}</div>
    </div>
    <div id="pv-dir">
      <div class="pv-barra"><div class="pv-lang-row"><div class="pv-lang-btn ativo">Claro</div><div class="pv-lang-btn">Escuro</div></div>
        <div class="pv-lang-row"><div class="pv-lang-btn ativo">PT</div><div class="pv-lang-btn">EN</div><div class="pv-lang-btn">ES</div></div></div>
      <div id="pv-login-box">
        <div class="pv-titulo">Entrar na plataforma</div>
        <div class="pv-sub">Acesse com suas credenciais institucionais</div>
        <div class="pv-label">E-mail</div><div class="pv-input"></div>
        <div class="pv-label">Senha</div><div class="pv-input"></div>
        <div class="pv-btn"></div>
      </div>
      <div class="pv-rodape">Acesso restrito a usuários autorizados<br>Projeto ${esc(cfg.projeto_codigo)}
        <div id="pv-parceiros-logos">${pvHtmlParceiros()}</div></div>
    </div>
  </div>`;
}

// Prévia da entrada: fundo escuro (foto com véu) ⇒ mesma regra da tela real (js/logos.js)
function pvHtmlLogosTopo() {
  const it = DimaLogos.lista(DimaLogos.normalizar({ logos_topo: cfg.logos_topo }).topo, 'escuro', { altura: 50 });
  if (!it.length) return '<span style="font-size:10px;color:rgba(255,255,255,.4)">Sem logos</span>';
  return it.join('<div style="width:1px;height:36px;background:rgba(255,255,255,.25);flex-shrink:0"></div>');
}

function pvHtmlLogoProjeto() {
  const p = DimaLogos.normalizar({ logo_projeto: cfg.logo_projeto }).projeto;
  return p ? DimaLogos.img(p, 'escuro', { altura: 158, tamanho: false }) : '';
}

function pvHtmlParceiros() {
  const ls = DimaLogos.normalizar({ logos_parceiros: cfg.logos_parceiros }).parceiros;
  if (!ls.length) return '<span style="font-size:9px;color:#5F6E65">Sem parceiros</span>';
  // como na tela de entrada (tema claro): parceiros no rodapé do formulário, versão para fundo claro
  return ls.map(l => DimaLogos.img(l, 'claro', { altura: l.tamanho === 'grande' ? 30 : 24, tamanho: false, estilo: 'max-width:92px' })).join('');
}

function pvHtmlDots() {
  return cfg.fotos.map((_, i) =>
    `<div style="width:${i===fotoPreviewIdx?'14':'5'}px;height:4px;border-radius:2px;
      background:${i===fotoPreviewIdx?'#F4D35E':'rgba(255,255,255,.3)'}"></div>`
  ).join('');
}

// Atualizações parciais do preview
function pvTextos() {
  const badge = document.getElementById('pv-proj-badge');
  const nome  = document.getElementById('pv-proj-nome');
  const local = document.getElementById('pv-proj-local');
  if (badge) badge.innerHTML = `<div class="pv-dot"></div>${esc(cfg.projeto_codigo)}`;
  if (nome)  nome.textContent  = cfg.projeto_nome;
  if (local) local.textContent = cfg.projeto_localizacao;
}

function pvFotos() {
  fotoPreviewIdx = Math.min(fotoPreviewIdx, Math.max(0, cfg.fotos.length - 1));
  const pvAntigo = document.getElementById('pv-foto');
  const dots     = document.getElementById('pv-dots');
  const contador = document.querySelector('.pv-foto-contador');
  const legenda  = document.querySelector('.pv-foto-legenda');
  const item     = cfg.fotos[fotoPreviewIdx];
  if (pvAntigo && item) {
    const ehVideo = item.tipo === 'video';
    const html = ehVideo
      ? `<video id="pv-foto" src="${esc(imgUrl(item.url))}" autoplay muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>`
      : `<div id="pv-foto" style="position:absolute;inset:0;background-size:cover;background-position:center;background-image:url('${esc(imgUrl(item.url))}')"></div>`;
    pvAntigo.outerHTML = html;
  }
  if (dots) dots.innerHTML = pvHtmlDots();
  if (contador) contador.textContent = cfg.fotos.length ? (fotoPreviewIdx + 1) + ' / ' + cfg.fotos.length : '';
  if (legenda)  legenda.textContent  = item?.legenda || 'APAs · Rio Branco, Acre';
  iniciarTimerFotos();
}

function pvLogos() {
  const topo = document.getElementById('pv-logos-topo');
  const proj = document.getElementById('pv-logo-projeto-box');
  const parc = document.getElementById('pv-parceiros-logos');
  if (topo) topo.innerHTML = pvHtmlLogosTopo();
  if (proj) proj.innerHTML = pvHtmlLogoProjeto();
  if (parc) parc.innerHTML = pvHtmlParceiros();
}

function iniciarTimerFotos() {
  clearTimeout(fotoTimer);
  clearInterval(fotoTimer);
  if (cfg.fotos.length <= 1) return;
  const avancar = () => { fotoPreviewIdx = (fotoPreviewIdx + 1) % cfg.fotos.length; pvFotos(); };
  const item = cfg.fotos[fotoPreviewIdx];
  if (item?.tipo === 'video') {
    const video = document.getElementById('pv-foto');
    if (video) video.addEventListener('ended', avancar, { once: true });
  } else {
    fotoTimer = setTimeout(avancar, 3000);
  }
}

function ajustarPreview() {
  const outer = document.getElementById('preview-outer');
  const frame = document.getElementById('preview-frame');
  if (!outer || !frame) return;
  const availW = outer.clientWidth - 32;
  const scale  = Math.max(0.1, Math.min(availW / 1280, 1));
  frame.style.transform = `scale(${scale})`;
  frame.style.marginBottom = (720 * scale - 720) + 'px';
  frame.style.marginInline = ((1280 * scale - 1280) / 2) + 'px';
}

// ── Upload Storage ────────────────────────────────────────────
async function uploadArquivo(file, pasta) {
  const ext  = file.name.split('.').pop().toLowerCase();
  const nome = `${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const { data, error } = await db.storage
    .from('plataforma-assets')
    .upload(`${pasta}/${nome}`, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  const { data: urlData } = db.storage.from('plataforma-assets').getPublicUrl(data.path);
  return urlData.publicUrl;
}

// ── Salvar ────────────────────────────────────────────────────
async function salvarConfig() {
  if (salvando) return;
  salvando = true;
  const btn = document.getElementById('btn-salvar');
  if (btn) btn.disabled = true;
  try {
    cfg.fotos           = cfg.fotos.map((f, i) => ({ ...f, ordem: i }));
    cfg.logos_topo      = cfg.logos_topo.map((l, i) => ({ ...l, ordem: i }));
    cfg.logos_parceiros = cfg.logos_parceiros.map((l, i) => ({ ...l, ordem: i }));

    const { error } = await db.from('configuracoes_sistema').upsert({
      projeto_id: cfg.projeto_id, projeto_nome: cfg.projeto_nome,
      projeto_codigo: cfg.projeto_codigo, projeto_localizacao: cfg.projeto_localizacao,
      projeto_data_acordo: cfg.projeto_data_acordo || null,
      projeto_data_fim: cfg.projeto_data_fim || null,
      cor_primaria: cfg.cor_primaria, logos_topo: cfg.logos_topo,
      logo_projeto: cfg.logo_projeto, logos_parceiros: cfg.logos_parceiros,
      fotos: cfg.fotos, atualizado_em: new Date().toISOString(),
      atualizado_por: appState.usuario?.id
    }, { onConflict: 'projeto_id' });

    if (error) throw error;
    marcarSujo(false);
    toast('Configurações salvas. A tela de entrada já mostra as mudanças.', 'success');
  } catch(e) {
    toast('Erro ao salvar: ' + e.message, 'error');
  } finally {
    salvando = false;
    if (btn) btn.disabled = false;
  }
}

// ── Drag and Drop ─────────────────────────────────────────────
function initDragDrop(containerId, onReorder) {
  const container = document.getElementById(containerId);
  if (!container) return;
  let dragSrc = null;

  container.addEventListener('dragstart', e => {
    const item = e.target.closest('[draggable]');
    if (!item) return;
    dragSrc = item;
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => item.classList.add('dragging'), 0);
  });
  container.addEventListener('dragend', () => {
    container.querySelectorAll('.dragging,.drag-over').forEach(el => {
      el.classList.remove('dragging', 'drag-over');
    });
    dragSrc = null;
  });
  container.addEventListener('dragover', e => {
    e.preventDefault();
    const item = e.target.closest('[draggable]');
    if (!item || item === dragSrc) return;
    container.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    item.classList.add('drag-over');
  });
  container.addEventListener('dragleave', e => {
    const item = e.target.closest('[draggable]');
    if (item) item.classList.remove('drag-over');
  });
  container.addEventListener('drop', e => {
    e.preventDefault();
    const item = e.target.closest('[draggable]');
    if (!item || !dragSrc || item === dragSrc) return;
    item.classList.remove('drag-over');
    const all = [...container.querySelectorAll('[draggable]')];
    if (all.indexOf(dragSrc) < all.indexOf(item)) item.after(dragSrc);
    else item.before(dragSrc);
    onReorder();
  });
}

// ── Util ──────────────────────────────────────────────────────
function imgUrl(url) {
  if (!url) return '';
  return url.startsWith('http') ? url : '../' + url;
}
