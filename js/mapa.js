// Código da página pages/mapa.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
// ── Basemap Gallery ────────────────────────────────────────────────────────
const BASEMAP_GROUPS = [
  {
    grupo: 'Imagens',
    itens: [
      {
        id: 'satelite',
        label: 'Satélite',
        emoji: '🛰',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/4/6/5',
        url: 'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
        opts: { maxZoom:22, subdomains:['mt0','mt1','mt2','mt3'] },
      },
      {
        id: 'hibrido',
        label: 'Híbrido',
        emoji: '🗺',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/4/6/5',
        url: 'https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
        opts: { maxZoom:22, subdomains:['mt0','mt1','mt2','mt3'] },
      },
      {
        id: 'ruas',
        label: 'Ruas',
        emoji: '🏙',
        thumb: 'https://tile.openstreetmap.org/4/6/6.png',
        url: 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
        opts: { maxZoom:22, subdomains:['mt0','mt1','mt2','mt3'] },
      },
    ]
  },
  {
    grupo: 'Terreno',
    itens: [
      {
        id: 'topo',
        label: 'Topografia',
        emoji: '⛰',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/4/6/5',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom:22, maxNativeZoom:19, attribution:'ESRI World Topo' },
      },
      {
        id: 'relevo',
        label: 'Relevo',
        emoji: '🏔',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/4/6/5',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom:22, maxNativeZoom:13, attribution:'ESRI World Shaded Relief' },
      },
      {
        id: 'osm',
        label: 'OpenStreet',
        emoji: '🗾',
        thumb: 'https://tile.openstreetmap.org/4/5/6.png',
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        opts: { maxZoom:22, maxNativeZoom:19, attribution:'© OpenStreetMap', subdomains:['a','b','c'] },
      },
    ]
  },
  {
    grupo: 'Especial',
    itens: [
      {
        id: 'claro',
        label: 'Claro',
        emoji: '⬜',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/4/6/5',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom:22, maxNativeZoom:16, attribution:'ESRI Light Gray' },
      },
      {
        id: 'escuro',
        label: 'Escuro',
        emoji: '⬛',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/4/6/5',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom:22, maxNativeZoom:16, attribution:'ESRI Dark Gray' },
      },
      {
        id: 'natgeo',
        label: 'Nat. Geo.',
        emoji: '🌿',
        thumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/4/6/5',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom:22, maxNativeZoom:16, attribution:'ESRI NatGeo' },
      },
    ]
  },
];

// mapa plano id→config para lookup rápido
const MODOS_MAPA = {};
BASEMAP_GROUPS.forEach(g => g.itens.forEach(b => { MODOS_MAPA[b.id] = b; }));

let googleLayer = null;
let modoMapaAtual = 'satelite';

function _reaplicarTiles(){
  if(googleLayer){ mapaL.removeLayer(googleLayer); googleLayer = null; }
  const bm = MODOS_MAPA[modoMapaAtual];
  googleLayer = L.tileLayer(bm.url, bm.opts);
  googleLayer.addTo(mapaL);
}

// ── Cálculos geoespaciais (Turf.js) ───────────────────────────────────────
function _calcularArea(latlngs){
  if(latlngs.length < 3) return 0;
  try{
    const coords = latlngs.map(([lat,lng]) => [lng,lat]);
    coords.push(coords[0]);
    return turf.area(turf.polygon([coords]));
  }catch(e){ return 0; }
}

function _calcularDistancia(latlngs){
  if(latlngs.length < 2) return 0;
  try{
    const coords = latlngs.map(([lat,lng]) => [lng,lat]);
    return turf.length(turf.lineString(coords), {units:'kilometers'}) * 1000;
  }catch(e){ return 0; }
}

function _formatarArea(m2){
  if(m2 <= 0) return '—';
  if(m2 >= 10000) return `${(m2/10000).toFixed(2)} ha`;
  return `${Math.round(m2).toLocaleString('pt-BR')} m²`;
}

function _formatarDistancia(m){
  if(m <= 0) return '—';
  if(m >= 1000) return `${(m/1000).toFixed(2)} km`;
  return `${Math.round(m).toLocaleString('pt-BR')} m`;
}

// ── Constantes ────────────────────────────────────────────────────────────
const APA_CONFIG = {
  'Igarapé São Francisco': { cor:'#16a34a' },
  'Lago do Amapá':          { cor:'#2563eb' },
  'Outra':                  { cor:'#9ca3af' },
};
const TIPO_CORES = ['#7c3aed','#d97706','#0891b2','#dc2626','#059669','#d946ef','#f59e0b','#3b82f6'];

// Cada keyword é um radical individual (sem acento) que aparece como substring do tipo_atividade normalizado
const ICONE_MAP = [
  // Tipos da matriz de resultados — verificados contra os tipos reais
  { kw:['sustentav','extrativ','pfnm','cadeia valor'],            emoji:'🌿', cor:'#15803d' },
  { kw:['vulnerab','mitigac','resilienc'],                        emoji:'🛡', cor:'#0891b2' },
  { kw:['fortalec','organiz'],                                    emoji:'🤝', cor:'#f97316' },
  { kw:['monitor','adaptac','gestao','fiscaliz'],                 emoji:'📡', cor:'#6366f1' },
  // Saneamento e infraestrutura
  { kw:['fossa','sanitari','saneamento','esgoto'],                emoji:'🚽', cor:'#7c3aed' },
  { kw:['energia','solar','biodigest','eletric'],                 emoji:'⚡', cor:'#ca8a04' },
  { kw:['infraestrut','construc','obra','ponte','estrada'],       emoji:'🏗', cor:'#78716c' },
  // Recursos hídricos
  { kw:['nascente'],                                              emoji:'✱',  cor:'#38bdf8' },
  { kw:['igarape','hidric','hidrol','agua','lago'],              emoji:'💧', cor:'#0284c7' },
  { kw:['meteorol','pluviometr','clima','chuva'],                 emoji:'🌤', cor:'#64748b' },
  // Produção agroflorestal
  { kw:['reflorest','plantio','arboriz'],                         emoji:'🌱', cor:'#16a34a' },
  { kw:['viveiro','sement'],                                      emoji:'🪴', cor:'#166534' },
  { kw:['pesca','aquicultur','piscicultur'],                      emoji:'🐟', cor:'#0369a1' },
  { kw:['apicultur','mel','abelha'],                              emoji:'🍯', cor:'#d97706' },
  { kw:['agricultur','roca','cultiv','horta','agroflorest'],      emoji:'🌾', cor:'#65a30d' },
  // Social e educação
  { kw:['educac','ensino','capacitac','escola','curso','formac'], emoji:'📚', cor:'#f59e0b' },
  { kw:['saude','medico','hospital','farmacia'],                  emoji:'🏥', cor:'#ef4444' },
  { kw:['comunidad','aldeia','assentament','social'],             emoji:'🏘', cor:'#ea580c' },
  // Meio ambiente
  { kw:['fauna','biodiversid','armadilha','especie'],             emoji:'📷', cor:'#8b5cf6' },
  { kw:['residuo','lixo','reciclagem'],                           emoji:'♻', cor:'#0d9488' },
  { kw:['incendio','queimada','fogo'],                            emoji:'🔥', cor:'#dc2626' },
];
// Pontos especiais de trilha
const PONTOS_ESPECIAIS = {
  'descanso': { emoji:'🪑', label:'Área de descanso',  cor:'#f59e0b' },
  'igarape':  { emoji:'💧', label:'Igarapé / Córrego', cor:'#0284c7' },
  'lago':     { emoji:'🌊', label:'Lago / Lagoa',       cor:'#0891b2' },
  'arvore':   { emoji:'🌳', label:'Árvore histórica',   cor:'#166534' },
  'mirante':  { emoji:'🏔', label:'Mirante / Vista',    cor:'#6366f1' },
  'outro':    { emoji:'⭐', label:'Ponto de interesse', cor:'#d97706' },
};

// Emojis disponíveis para escolha do admin
const EMOJIS_EDITAVEIS = [
  '🌿','🌱','🌾','🪴','🌳','🌲','🌴','🍃','🍀','🎋',
  '🐟','🐠','🦜','🦋','🐝','🐞','🐾','🦅',
  '💧','🌊','🏞','🏔','⛰','🌤','🌧','❄',
  '🌽','🥕','🧅','🍎','🍌','🫘','🥑','🌰',
  '🚜','🏗','🛖','🏘','🏥','🏫','⚡','☀',
  '🚽','♻','🪣','🔥','📡','📷','🔭','🗺',
  '🤝','📚','🛡','🎯','⭐','🏆','❤','🙌',
  '🚶','🏕','🌅','🪑','🌉','🛤','🚣','🏄',
];

const filtroProdutoId = new URLSearchParams(window.location.search).get('produto') || null;

// ── Estado ────────────────────────────────────────────────────────────────
let mapaL = null, clusters = null;
let pontos = [], pontosLayer = [];
let matrizItens = [];
let matrizVisiveis = [];
let filtrosAPA  = new Set(Object.keys(APA_CONFIG));
let filtrosTipo = new Set();
let camadas = [];
let tipoCores = {};
let tipoIcones = {};       // emoji por produto_titulo (definido pelo admin no DB)
let trilhaMetadata = {};   // video_url por geometry_group
let geometriaFotos = {};   // "tipo:group" → [url, ...]
let _geoCarAtual   = { fotos: [], idx: 0 };
let _geoCarTimer   = null;
let matrizByTipo = {};

// Verifica se o usuário pode adicionar/editar/excluir pontos
function _ehEditor(){ return appState.perfil === 'super_admin' || appState.perfil === 'coordenacao'; }

// Agrega ODS e metas_km por produto_titulo (vários itens podem ter o mesmo título)
function _buildMatrizByTipo(itens){
  const map = {};
  itens.forEach(i => {
    if(!i.produto_titulo) return;
    if(!map[i.produto_titulo]) map[i.produto_titulo] = { ods:[], metas_km:[] };
    const entry = map[i.produto_titulo];
    if(Array.isArray(i.ods)) i.ods.forEach(n => { if(!entry.ods.includes(n)) entry.ods.push(n); });
    if(Array.isArray(i.metas_km)) i.metas_km.forEach(n => { if(!entry.metas_km.includes(n)) entry.metas_km.push(n); });
  });
  return map;
}

// Gera HTML com logos ODS e badges KM para o popup
function _htmlOdsKm(tipo_atividade){
  const dados = matrizByTipo[tipo_atividade];
  if(!dados) return '';
  const ods = (dados.ods||[]).slice().sort((a,b)=>a-b);
  const km  = (dados.metas_km||[]).slice().sort((a,b)=>a-b);
  if(!ods.length && !km.length) return '';
  let html = '<div style="margin-top:8px;border-top:1px solid var(--borda);padding-top:8px">';
  if(ods.length){
    html += '<div style="font-size:9px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px">ODS Atendidos</div>';
    html += '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:7px">';
    ods.forEach(n => {
      html += `<img src="${odsImgSrc(n)}" title="ODS ${n}" alt="ODS ${n}" `
            + `style="width:38px;height:38px;border-radius:5px;object-fit:cover;border:1px solid var(--borda)" `
            + `onerror="this.outerHTML='<span style=\\'font-size:10px;font-weight:700;padding:3px 7px;border-radius:5px;background:#dcfce7;color:#166534;border:1px solid #bbf7d0\\'>ODS&nbsp;${n}</span>'">`;
    });
    html += '</div>';
  }
  if(km.length){
    html += '<div style="font-size:9px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px">Metas Kunming-Montreal</div>';
    html += '<div style="display:flex;flex-wrap:wrap;gap:4px">';
    km.forEach(n => {
      html += `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--ia-bg);color:var(--ia);border:1px solid color-mix(in srgb,var(--ia) 45%,transparent);white-space:nowrap">Meta ${n}</span>`;
    });
    html += '</div>';
  }
  html += '</div>';
  return html;
}

// ── Init ──────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  const u = await carregarUsuario();
  if (!u) { window.location.href = '../index.html'; return; }

  // Preferências do mapa guardadas na conta (etapa 6): chegam antes de o mapa montar
  if (typeof mapaPrefCarregar === 'function' && await mapaPrefCarregar()) {
    try { _ucCoresLS = JSON.parse(localStorage.getItem('dima_uc_cores') || '{}'); } catch (e) {}
    try { if (typeof _paEstado !== 'undefined') _paEstado = { ...PA_ESTILO_PADRAO, ...(JSON.parse(localStorage.getItem('dima_pa_estilo') || 'null') || {}) }; } catch (e) {}
  }

  const matrizData = await db.from('matriz_itens')
    .select('id,resultado,produto_codigo,produto_titulo,indicador,meta_numerica,unidade,visivel_no_mapa,ods,metas_km,cor,emoji')
    .eq('ativo', true)
    .order('produto_codigo');

  matrizItens = matrizData.data || [];
  matrizVisiveis = matrizItens.filter(i => i.visivel_no_mapa);
  matrizByTipo = _buildMatrizByTipo(matrizItens);

  // Cores e ícones por tipo — prioriza valores do DB, senão rotação automática
  _recalcularTipoCoresIcones();

  document.getElementById('app').innerHTML =
    gerarLayout('Mapa Interativo','mapa') + renderPagina() + fecharLayout();
  seletorTema();
  mpVigiarJanelas();

  setTimeout(async () => {
    iniciarMapa();
    await carregarCamadas();
    await carregarPontos();
    vincularEventos();
    // Vistas (etapa C): lista salva e o link aberto com #v=…
    if (typeof wvMontar === 'function') wvMontar();
    if (typeof wvAplicarDoEndereco === 'function') wvAplicarDoEndereco();
  }, 0);
});

// ── Ícones da moldura (SVG, sem emoji) ─────────────────────────────────
const MP_IC = {
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  catalogo: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h6M8 11h6"/>',
  ferramenta: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.4-.4-2.4z"/>',
  alvo: '<circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  regua: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  poligono: '<path d="M12 3 21 9l-3.5 11h-11L3 9z"/>',
  comparar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M8 10l-2 2 2 2M16 10l2 2-2 2"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  montanha: '<path d="m3 20 6-10 4 6 3-4 5 8z"/><path d="m8.2 11.4 1.8 1.6 1.3-1.2"/>',
  tabela: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  grafico: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  folha: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>',
  casa: '<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  escudo: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  pena: '<path d="M20.2 3.8a6 6 0 0 0-8.5 0L5 10.5V19h8.5l6.7-6.7a6 6 0 0 0 0-8.5z"/><path d="M16 8 2 22M17.5 15H9"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  pasta: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
  lixo: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  video: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  expandir: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  reduzir: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
  assent: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6"/>',
  camadas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  grade: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  fogo: '<path d="M12 22c4.4 0 7-2.9 7-6.6 0-3.1-2.1-5.6-3.6-7.4-.3 1.8-1.3 3-2.4 3.6.2-2.6-.8-5.6-3.5-7.6-.2 3-1.6 4.7-3 6.3C5.1 11.9 5 13.3 5 15.4 5 19.1 7.6 22 12 22z"/>',
  alfinete: '<path d="M12 17v5"/><path d="M9 3h6l-1 6 3 3H7l3-3z"/>',
  impressora: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  limites: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  lua: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  externo: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
function mpIc(n) { return '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true">' + (MP_IC[n] || '') + '</svg>'; }

// Tema claro/escuro: mesmo 'diag_tema' das demais guias (componente .dgm-tema). Só a moldura muda;
// o mapa e o Relatório Ambiental ficam claros (css/mapa.css).
function seletorTema() {
  const tb = document.querySelector('.topbar'); if (!tb || tb.querySelector('.dgm-tema') || typeof DiagTema === 'undefined') return;
  const d = document.createElement('div');
  d.className = 'dgm-tema'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Tema');
  d.innerHTML = [['claro','sol','Claro'],['escuro','lua','Escuro']].map(x =>
    `<button type="button" data-tema="${x[0]}" aria-pressed="${DiagTema.atual() === x[0]}">${mpIc(x[1])}${x[2]}</button>`).join('');
  const bc = tb.querySelector('.topbar-breadcrumb');
  if (bc) bc.parentNode.insertBefore(d, bc); else tb.appendChild(d);
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tema]'); if (!b) return;
    DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });
}

// ── Tela cheia ─────────────────────────────────────────────────────────
// Põe a PÁGINA inteira em tela cheia do navegador (não só o mapa) e expande o bloco do mapa
// por CSS (body.mapa-cheio, css/mapa.css). Assim janelas, avisos, painel do CAR, filtros do
// celular, ajuda e foto/vídeo — que vivem fora do bloco do mapa — continuam por cima.
// Sem a API (iPhone), vale só a expansão por CSS. Esc sai (se não houver janela aberta).
let mpCheio = false;
function alternarTelaCheia(forcar) {
  const ligar = typeof forcar === 'boolean' ? forcar : !mpCheio;
  if (ligar === mpCheio) return;
  mpCheio = ligar;
  document.body.classList.toggle('mapa-cheio', ligar);
  // O bloco do mapa em tela cheia forma uma camada própria (z 150); trilho, gaveta, busca e
  // status moram dentro dele e vêm junto.
  const b = document.getElementById('btn-tela-cheia');
  if (b) {
    b.innerHTML = ligar ? mpIc('reduzir') + '<span>Sair da tela cheia</span>' : mpIc('expandir') + '<span>Tela cheia</span>';
    b.setAttribute('aria-pressed', String(ligar));
    b.title = ligar ? 'Voltar ao tamanho normal (Esc ou F)' : 'Mostrar o mapa em tela cheia (tecla F; Esc sai)';
  }
  const de = document.documentElement;
  try {
    if (ligar && de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().catch(() => {});
    else if (!ligar && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  } catch (e) { /* navegador sem tela cheia: fica só a expansão */ }
  // o Leaflet precisa remedir depois que o bloco muda de tamanho
  [60, 250].forEach(t => setTimeout(() => { try { if (typeof mapaL !== 'undefined' && mapaL) mapaL.invalidateSize(); } catch (e) {} }, t));
}
// Saiu da tela cheia pelo navegador (Esc, F11, gesto) ⇒ desfaz a expansão também
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && mpCheio) alternarTelaCheia(false); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !mpCheio || mpPilha.length) return;
  // foto, vídeo e painel de camadas aberto fecham primeiro (cada um tem o seu Esc/fechar)
  if (document.getElementById('modal-foto')?.classList.contains('aberto')) return;
  if (document.getElementById('modal-video')?.classList.contains('aberto')) return;
  alternarTelaCheia(false);
});

// ── Janelas: as .modal-overlay abrem por style.display. Um observador mantém a pilha:
// Esc fecha a de cima (pelo seu botão de fechar), Tab fica preso, foco volta ao sair.
const mpPilha = [];
const MP_FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function mpVigiarJanelas() {
  const aberta = el => el.style.display && el.style.display !== 'none';
  const obs = new MutationObserver(ms => ms.forEach(m => {
    const el = m.target, k = mpPilha.findIndex(x => x.el === el);
    if (aberta(el) && k < 0) {
      mpPilha.push({ el, volta: document.activeElement });
      requestAnimationFrame(() => { const f = el.querySelector('input:not([type=hidden]),select,textarea') || el.querySelector('.btn-close'); if (f) f.focus({ preventScroll: true }); });
    } else if (!aberta(el) && k >= 0) {
      const { volta } = mpPilha.splice(k, 1)[0];
      if (volta && document.contains(volta)) volta.focus({ preventScroll: true });
    }
  }));
  document.querySelectorAll('.modal-overlay').forEach(el => {
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    obs.observe(el, { attributes: true, attributeFilter: ['style'] });
  });
}
document.addEventListener('keydown', e => {
  const topo = mpPilha[mpPilha.length - 1]; if (!topo) return;
  if (e.key === 'Escape') {
    const fechar = topo.el.querySelector('.btn-close, [onclick*="cancelar" i]');
    if (fechar) { e.preventDefault(); fechar.click(); }
  } else if (e.key === 'Tab') {
    const f = [...topo.el.querySelectorAll(MP_FOCAVEIS)].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const pri = f[0], ult = f[f.length - 1];
    if (!topo.el.contains(document.activeElement)) { e.preventDefault(); pri.focus(); }
    else if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
    else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
  }
});

// ── Render ────────────────────────────────────────────────────────────────
function renderPagina(){
  const ehAdmin  = appState.perfil === 'super_admin';
  const ehEditor = ehAdmin || appState.perfil === 'coordenacao';

  // Tipos visíveis no mapa — exibir cada item individualmente (igual ao modal de configuração)
  const tiposHtml = _renderTiposHtml();

  const ctx = { ehAdmin, ehEditor, tiposHtml };
  return `
  <div class="mapa-wrapper">
    ${filtroProdutoId ? `
    <div style="display:flex;align-items:center;gap:10px;background:var(--azul-bg);border:1px solid color-mix(in srgb,var(--azul-medio) 35%,transparent);border-radius:var(--raio);padding:9px 14px;flex-shrink:0">
      ${mpIc('busca')}
      <div style="flex:1;font-size:12px;color:var(--azul-medio)"><strong>Filtrando por entrega específica.</strong> Exibindo apenas os pontos vinculados a esta entrega.</div>
      <a href="mapa.html" style="font-size:11px;color:var(--azul-medio);border:1px solid color-mix(in srgb,var(--azul-medio) 35%,transparent);border-radius:var(--raio);padding:3px 10px;text-decoration:none;white-space:nowrap">Ver todos</a>
    </div>` : ''}

    <!-- Moldura WebGIS (js/mapa-moldura.js): mapa na área toda; trilho, gaveta, busca e status por cima -->
    <div class="mapa-container wg" id="wg">
${_mpHtmlMapa(ctx)}
${_mpHtmlTrilho(ctx)}
      <aside class="wg-gaveta" id="wg-gaveta" aria-labelledby="wg-gav-tit" hidden>
        <div class="wg-gav-cab">
          <h2 id="wg-gav-tit">Catálogo de camadas</h2>
          <button type="button" class="wg-btn-ic" onclick="wgFechar()" title="Fechar o painel" aria-label="Fechar o painel">${mpIc('x')}</button>
        </div>
        <div class="wg-gav-corpo">
          <section class="wg-vista" data-vista="catalogo">
            <div class="wg-cat-filtro"><input type="search" id="wg-cat-filtro" placeholder="Procurar tema…" aria-label="Procurar tema no catálogo" autocomplete="off"></div>
            <!-- Temas do catálogo: a lista e, ao abrir um, o painel dele -->
            <div class="mapa-layerbar" id="mapa-layerbar">
${_mpHtmlAbas(ctx)}

${_mpHtmlPaineisModulos(ctx)}

${_mpHtmlPainelVegetacao(ctx)}

${_mpHtmlPainelCAR(ctx)}

${_mpHtmlPainelUC(ctx)}

${_mpHtmlPainelTI(ctx)}

            </div>
          </section>
          <section class="wg-vista" data-vista="ativas" hidden>
            <p class="wg-ajuda">A de cima desenha por cima. Arraste para mudar a ordem; as imagens ficam sempre por baixo dos desenhos.</p>
            <p class="wg-vazio" id="wg-ativas-vazio" hidden>Nenhuma camada ligada. Abra o <button type="button" class="wg-link" onclick="wgAbrir('catalogo')">Catálogo</button> para escolher.</p>
            <ul class="wg-ativas" id="wg-ativas" aria-label="Camadas ativas"></ul>
            <button type="button" class="wg-link" id="wg-ordem-original" onclick="wgOrdemOriginal()" hidden>Voltar à ordem original</button>
          </section>
          <section class="wg-vista" data-vista="analise" hidden>
            <p class="wg-ajuda">Escolha uma área e veja o que há dentro: áreas protegidas, terras indígenas, assentamentos, municípios, ZEE, desmatamento, alertas, focos de calor e imóveis do CAR. A análise é feita na hora e não fica guardada.</p>
            <div class="wan-origem">
              <button type="button" class="btn btn-outline" data-wan="desenhar">${mpIc('poligono')}Desenhar no mapa</button>
              <label class="btn btn-outline wan-arquivo">${mpIc('upload')}Enviar arquivo<input type="file" id="wan-arquivo" accept=".kml,.kmz,.geojson,.json,.zip"></label>
            </div>
            <p class="wd-vazio">Arquivo: KML, KMZ, GeoJSON ou shapefile (.zip). Também dá para clicar numa área do mapa e usar "Analisar esta área".</p>
            <div class="wan-area" id="wan-area" hidden></div>
            <label class="wan-opc">Somar uma faixa em volta <select id="wan-faixa"><option value="0">Sem faixa</option><option value="0.5">500 m</option><option value="1">1 km</option><option value="3">3 km</option><option value="10">10 km</option></select></label>
            <label class="wan-opc"><input type="checkbox" id="wan-car" checked> Incluir os imóveis do CAR (busca no SICAR)</label>
            <button type="button" class="btn btn-primary wan-ir" data-wan="analisar" disabled>Analisar</button>
            <div class="wan-res" id="wan-res" aria-live="polite"></div>
          </section>
          <section class="wg-vista" data-vista="projeto" hidden>
${_mpHtmlProjeto(ctx)}
          </section>
          <section class="wg-vista" data-vista="ferramentas" hidden>
${_mpHtmlFerramentas(ctx)}
          </section>
        </div>
      </aside>
${_mpHtmlTopoMapa(ctx)}
      <div class="wg-status" id="wg-status">
        <span class="wg-st-item" id="wg-st-graus" title="Coordenada do cursor (graus decimais, SIRGAS 2000)"></span>
        <span class="wg-st-item" id="wg-st-utm" title="Coordenada do cursor em UTM (SIRGAS 2000)"></span>
        <label class="wg-st-item wg-st-escala" title="Digite a escala e aperte Enter">Escala 1:<input type="text" id="wg-escala" inputmode="numeric" aria-label="Escala do mapa (1 para N)"></label>
        <span class="wg-st-sp"></span>
        <span class="wg-st-item" id="wg-st-img"></span>
        <span class="wg-st-item">SIRGAS 2000</span>
      </div>
    </div>
  </div><!-- /wrapper -->

${_mpHtmlJanelasEdicao(ctx)}

${_mpHtmlJanelasMidia(ctx)}

${_mpHtmlJanelasRelatorioSenha(ctx)}
  `;
}

// ── Mapa ──────────────────────────────────────────────────────────────────
// ── Regiões da página (partes de renderPagina) ──
// Busca e ações da vista (no alto do mapa)
function _mpHtmlTopoMapa({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <div class="wg-topo">
        <div class="wg-busca" role="search">
          ${mpIc('busca')}
          <input type="search" id="wg-busca" autocomplete="off" spellcheck="false"
            placeholder="Buscar UC, assentamento, município, CAR ou coordenada"
            aria-label="Buscar no mapa" role="combobox" aria-autocomplete="list" aria-controls="wg-busca-res" aria-expanded="false">
          <kbd title="Atalho: tecla /">/</kbd>
          <ul class="wg-busca-res" id="wg-busca-res" role="listbox" aria-label="Resultados da busca" hidden></ul>
        </div>
        <div class="wg-acoes" role="toolbar" aria-label="Ações do mapa">
          <button type="button" id="btn-3d" onclick="w3dAbrir()" title="Ver o relevo em 3D (terreno com a imagem de satélite)">${mpIc('montanha')}<span>3D</span></button>
          <button type="button" id="btn-link-vista" onclick="wvCopiarLink()" title="Copiar o link desta vista (enquadramento e camadas ligadas)">${mpIc('link')}<span>Copiar link</span></button>
          <button type="button" id="btn-imprimir-mapa" onclick="mapaImprimirAbrir()" title="Imprimir o mapa da tela numa folha A4 com legenda, grade, escala e norte">${mpIc('impressora')}<span>Imprimir</span></button>
          <button type="button" onclick="abrirRelatorioAmbiental()" title="Relatório analítico ambiental da área">${mpIc('grafico')}<span>Relatório</span></button>
          <button type="button" id="btn-tela-cheia" onclick="alternarTelaCheia()" aria-pressed="false" title="Mostrar o mapa em tela cheia (tecla F; Esc sai)">${mpIc('expandir')}<span>Tela cheia</span></button>
        </div>
      </div>
`;
}

// Trilho de vistas da gaveta (à esquerda; no celular, embaixo)
function _mpHtmlTrilho({ ehAdmin, ehEditor, tiposHtml }){
  const b = (alvo, ic, rot, extra = '', tit = rot) => `<button type="button" data-wg="${alvo}" aria-pressed="false" title="${tit}">${mpIc(ic)}<span>${rot}</span>${extra}</button>`;
  return `
      <nav class="wg-trilho" aria-label="Painéis do mapa">
        ${b('catalogo', 'catalogo', 'Catálogo')}
        ${b('ativas', 'camadas', 'Camadas ativas', '<span class="wg-n" id="wg-n-ativas" hidden>0</span>')}
        ${b('tema:mon', 'fogo', 'Alertas', '', 'Monitoramento: alertas de desmatamento, focos de calor e linha do tempo')}
        ${b('analise', 'poligono', 'Analisar', '', 'Analisar uma área: o que há dentro (UCs, ZEE, PRODES, alertas, CAR…)')}
        ${b('projeto', 'pin', 'Projeto')}
        ${b('ferramentas', 'ferramenta', 'Ferramentas')}
      </nav>
`;
}

// Ferramentas (as mesmas do mapa, num lugar só; no celular é o único acesso a imprimir e relatório)
function _mpHtmlFerramentas({ ehAdmin, ehEditor, tiposHtml }){
  const f = (acao, ic, rot, sub) => `<button type="button" class="wg-ferr" onclick="${acao}">${mpIc(ic)}<span><strong>${rot}</strong><small>${sub}</small></span></button>`;
  return `
            <div class="wg-ferr-grupo">
              <h3>Medir</h3>
              ${f("wgFerramenta('coord')", 'alvo', 'Coordenada de um ponto', 'Graus e UTM, para copiar')}
              ${f("wgFerramenta('dist')", 'regua', 'Distância', 'Clique ponto a ponto; duplo clique termina')}
              ${f("wgFerramenta('area')", 'poligono', 'Área e perímetro', 'Desenhe o contorno; Enter termina')}
              ${f("wgFerramenta('gps')", 'pin', 'Minha localização', 'Mostra onde você está (nada é gravado)')}
            </div>
            <div class="wg-ferr-grupo">
              <h3>Imagens no tempo</h3>
              ${f("wgFerramenta('comparar')", 'comparar', 'Comparar imagens', 'Cortina entre duas datas ou fontes')}
              ${f("wgFerramenta('tempo')", 'relogio', 'Linha do tempo', 'Desmatamento e focos ano a ano')}
              ${f('w3dAbrir()', 'montanha', 'Relevo em 3D', 'Terreno inclinável com a imagem de satélite')}
            </div>
            <div class="wg-ferr-grupo">
              <h3>Dados</h3>
              ${f('wdTabelaAbrir()', 'tabela', 'Tabela de atributos', 'As feições de uma camada ligada; procurar, selecionar, exportar')}
            </div>
            <div class="wg-ferr-grupo wv-box" id="wv-box">
              <h3>Vistas</h3>
              ${f('wvCopiarLink()', 'link', 'Copiar link desta vista', 'Enquadramento e camadas ligadas')}
              <div class="wv-nova"><input type="text" id="wv-nome" maxlength="60" placeholder="Nome da vista (ex.: APA São Francisco 2025)" aria-label="Nome da vista"><button type="button" class="btn btn-outline" data-wv="salvar">Salvar</button></div>
              <ul class="wv-lista" id="wv-lista" aria-label="Vistas salvas"></ul>
            </div>
            <div class="wg-ferr-grupo">
              <h3>Documentos</h3>
              ${f('mapaImprimirAbrir()', 'impressora', 'Imprimir o mapa', 'Folha A4 com legenda, grade UTM e escala')}
              ${f('abrirRelatorioAmbiental()', 'grafico', 'Relatório ambiental', 'Resumo da área do projeto')}
              ${f('alternarTelaCheia()', 'expandir', 'Tela cheia', 'Tecla F; Esc sai')}
            </div>
`;
}

function _mpHtmlAbas({ ehAdmin, ehEditor, tiposHtml }){
  const g = t => `<div class="wg-cat-grupo">${t}</div>`;
  const tab = (id, ic, rot, desc, badge = true) => `
        <button class="mlb-tab" id="mlb-btn-${id}" onclick="toggleLayerBar('${id}')" data-busca="${esc(desc)}">
          ${mpIc(ic)}<span class="mlb-tab-txt"><span class="mlb-tab-nome">${rot}</span><small>${desc}</small></span>
          ${badge ? `<span class="mlb-badge" id="${id}-count-badge" style="display:none">0</span>` : ''}
        </button>`;
  return `
      <div class="mlb-tabs">
        ${g('Imagens e cobertura vegetal')}
        ${tab('veg', 'folha', 'Cobertura Vegetal', 'PRODES, MapBiomas, Sentinel-2, imagem do dia, rios', false)}
        ${g('Território')}
        ${tab('uc', 'escudo', 'Unidades de Conservação', 'UCs do Acre e zonas de manejo')}
        ${tab('ti', 'pena', 'Terras Indígenas', 'Por fase de regularização')}
        ${tab('pa', 'assent', 'Assentamentos', 'Projetos do INCRA')}
        ${g('CAR')}
        ${tab('car', 'casa', 'CAR — Imóveis Rurais', 'Por UC, município ou assentamento')}
        ${g('Monitoramento')}
        ${tab('mon', 'fogo', 'Monitoramento', 'Alertas DETER, focos de calor, linha do tempo')}
        ${g('Planejamento e meio físico')}
        ${tab('zee', 'grade', 'ZEE', 'Zoneamento Ecológico-Econômico, fases II e III')}
        ${tab('mf', 'camadas', 'Meio Físico', 'Geologia, solos, relevo, vegetação, clima, bacias')}
      </div>
`;
}

function _mpHtmlPaineisModulos({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <!-- Painel: Monitoramento (js/mapa-monitoramento.js) — dados lidos do SIGUC, montado na 1ª abertura -->
      <div class="mlb-dropdown" id="mlb-panel-mon" style="display:none;min-width:400px;max-width:480px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('fogo')}Monitoramento — alertas e focos</span>
          <button class="mlb-close" onclick="fecharLayerBar('mon')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body mlb-rolavel" id="mon-corpo" style="gap:8px"></div>
      </div>

      <!-- Painel: Assentamentos (js/mapa-assentamentos.js) -->
      <div class="mlb-dropdown" id="mlb-panel-pa" style="display:none;min-width:380px;max-width:460px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('assent')}Projetos de Assentamento — INCRA</span>
          <button class="mlb-close" onclick="fecharLayerBar('pa')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body" style="gap:10px">${typeof paSecaoHTML === 'function' ? paSecaoHTML() : ''}</div>
      </div>

      <!-- Painel: Meio Físico (js/mapa-meio-fisico.js) — montado na abertura -->
      <div class="mlb-dropdown" id="mlb-panel-mf" style="display:none;min-width:400px;max-width:480px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('camadas')}Meio Físico do Acre</span>
          <button class="mlb-close" onclick="fecharLayerBar('mf')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body mlb-rolavel" id="mf-corpo" style="gap:8px"></div>
      </div>

      <!-- Painel: ZEE (js/mapa-zee.js) — montado na abertura -->
      <div class="mlb-dropdown" id="mlb-panel-zee" style="display:none;min-width:420px;max-width:520px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('grade')}Zoneamento Ecológico-Econômico do Acre</span>
          <button class="mlb-close" onclick="fecharLayerBar('zee')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body mlb-rolavel" id="zee-corpo" style="gap:8px"></div>
      </div>
`;
}

function _mpHtmlPainelVegetacao({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <!-- Painel: Cobertura Vegetal -->
      <div class="mlb-dropdown" id="mlb-panel-veg" style="display:none">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('folha')}Cobertura Vegetal</span>
          <button class="mlb-close" onclick="fecharLayerBar('veg')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body">
          <div class="mlb-veg-grid">

            <!-- PRODES Anual -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--cinza-50);border-bottom:1px solid color-mix(in srgb,var(--erro) 35%,transparent)">
                <input type="checkbox" id="veg-prodes-toggle" style="accent-color:var(--erro);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('prodes',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">PRODES Anual</span>
                <span style="font-size:9px;background:var(--erro-bg);color:var(--erro);border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:99px;padding:1px 5px;font-weight:600">INPE</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <div style="font-size:9px;color:var(--cinza-500);line-height:1.3">Desmatamento 2008–hoje via satélite.</div>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Opac.</span>
                  <input type="range" min="10" max="100" value="75" class="camada-slider" id="veg-prodes-opacity" oninput="setOpacidadeVeg('prodes',this.value)" style="flex:1">
                  <span id="veg-prodes-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:24px;text-align:right">75%</span>
                </div>
                <div id="veg-prodes-legenda" style="display:none">
                  <div style="display:flex;align-items:center;gap:4px;font-size:9px;color:var(--cinza-700)"><div style="width:8px;height:8px;background:#e53e3e;border-radius:2px;flex-shrink:0"></div>Recente</div>
                  <div style="display:flex;align-items:center;gap:4px;font-size:9px;color:var(--cinza-700);margin-top:1px"><div style="width:8px;height:8px;background:#f6ad55;border-radius:2px;flex-shrink:0"></div>Anterior</div>
                </div>
              </div>
            </div>

            <!-- PRODES Pré-2008 -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--treino-bg);border-bottom:1px solid color-mix(in srgb,var(--treino) 35%,transparent)">
                <input type="checkbox" id="veg-prodes-hist-toggle" style="accent-color:#c2410c;width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('prodes_hist',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">PRODES Pré-2008</span>
                <span style="font-size:9px;background:var(--treino-bg);color:var(--treino);border:1px solid color-mix(in srgb,var(--treino) 35%,transparent);border-radius:99px;padding:1px 5px;font-weight:600">INPE</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <div style="font-size:9px;color:var(--cinza-500);line-height:1.3">Acumulado histórico até 2007.</div>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Opac.</span>
                  <input type="range" min="10" max="100" value="75" class="camada-slider" id="veg-prodes-hist-opacity" oninput="setOpacidadeVeg('prodes_hist',this.value)" style="flex:1">
                  <span id="veg-prodes-hist-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:24px;text-align:right">75%</span>
                </div>
                <div id="veg-prodes-hist-legenda" style="display:none">
                  <div style="display:flex;align-items:center;gap:4px;font-size:9px;color:var(--cinza-700)"><div style="width:8px;height:8px;background:var(--treino);border-radius:2px;flex-shrink:0"></div>Acumulado ≤ 2007</div>
                </div>
              </div>
            </div>

            <!-- MapBiomas -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--cinza-50);border-bottom:1px solid var(--borda)">
                <input type="checkbox" id="veg-mapbiomas-toggle" style="accent-color:var(--sucesso);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('mapbiomas',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">MapBiomas</span>
                <span style="font-size:9px;color:var(--azul-medio);font-weight:700">BR</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <div style="font-size:9px;color:var(--cinza-500);line-height:1.3">Uso e cobertura do solo de cada ano desde 1985. Resolução 30 m (classificação, não foto).</div>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Ano</span>
                  <select id="mb-ano" onchange="mbAlterarAno()" aria-label="Ano do MapBiomas" style="font-size:11px;padding:2px 4px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;flex:1;min-width:0"><option value="">mais recente</option></select>
                </div>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Opac.</span>
                  <input type="range" min="10" max="100" value="70" class="camada-slider" id="veg-mapbiomas-opacity" oninput="setOpacidadeVeg('mapbiomas',this.value)" style="flex:1">
                  <span id="veg-mapbiomas-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:24px;text-align:right">70%</span>
                </div>
                <div id="mb-status" style="font-size:9px;line-height:1.3"></div>
                <div id="veg-mapbiomas-legenda" style="display:none;margin-top:2px"><div id="mb-legenda-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:2px"></div></div>
              </div>
            </div>

            <!-- Sentinel-2 -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--cinza-50);border-bottom:1px solid var(--borda)">
                <input type="checkbox" id="veg-sentinel-toggle" style="accent-color:var(--azul-medio);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('sentinel',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">Sentinel-2</span>
                <span style="font-size:9px;color:var(--azul-medio);font-weight:700">ESA</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <div style="font-size:9px;color:var(--cinza-500);line-height:1.3">Foto de satélite de 10 m. Por ano: a época seca (mai–out) com menos nuvem.</div>
                <select id="s2-valor" onchange="s2Alterar()" aria-label="Imagem do Sentinel-2" style="font-size:11px;padding:3px 5px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;width:100%"></select>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Opac.</span>
                  <input type="range" min="10" max="100" value="100" class="camada-slider" id="veg-sentinel-opacity" oninput="setOpacidadeVeg('sentinel',this.value)" style="flex:1">
                  <span id="veg-sentinel-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:24px;text-align:right">100%</span>
                </div>
                <div id="s2-status" style="font-size:9px;line-height:1.3"></div>
              </div>
            </div>

            <!-- Planet -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--cinza-50);border-bottom:1px solid var(--borda)">
                <input type="checkbox" id="veg-planet-toggle" disabled style="accent-color:var(--azul-medio);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('planet',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">Planet (mensal)</span>
                <span style="font-size:9px;color:var(--cinza-500);font-weight:700">Planet</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <select id="planet-mosaico" onchange="planetAlterar()" aria-label="Mês do mosaico Planet" disabled style="font-size:11px;padding:3px 5px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;width:100%"><option>—</option></select>
                <div id="planet-status" style="font-size:9px;color:var(--cinza-500);line-height:1.3">Conferindo…</div>
              </div>
            </div>

            <!-- Hidrografia IBGE -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--cinza-50);border-bottom:1px solid var(--borda)">
                <input type="checkbox" id="veg-hidro_ibge-toggle" style="accent-color:var(--azul-medio);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('hidro_ibge',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">Rios e lagos (IBGE)</span>
                <span style="font-size:9px;color:var(--azul-medio);font-weight:700">IBGE</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <div style="font-size:9px;color:var(--cinza-500);line-height:1.3">Base cartográfica do Acre, escala 1:100 mil (2023).</div>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Opac.</span>
                  <input type="range" min="10" max="100" value="90" class="camada-slider" id="veg-hidro_ibge-opacity" oninput="setOpacidadeVeg('hidro_ibge',this.value)" style="flex:1">
                  <span id="veg-hidro_ibge-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:24px;text-align:right">90%</span>
                </div>
              </div>
            </div>

            <!-- NASA GIBS (imagem diária) -->
            <div class="mlb-veg-card">
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--cinza-50);border-bottom:1px solid var(--borda)">
                <input type="checkbox" id="veg-gibs-toggle" style="accent-color:var(--azul-medio);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaVeg('gibs',this.checked)">
                <span style="font-size:11px;font-weight:600;color:var(--cinza-800);flex:1">Imagem do dia (NASA)</span>
                <span style="font-size:9px;color:var(--azul-medio);font-weight:700">NASA</span>
              </div>
              <div style="padding:7px 8px;display:flex;flex-direction:column;gap:5px">
                <select id="gibs-produto" onchange="gibsAlterar()" aria-label="Produto da NASA" style="font-size:11px;padding:3px 5px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;width:100%">
                  ${GIBS_CAMADAS.map(p => `<option value="${p.id}">${p.rotulo}</option>`).join('')}
                </select>
                <div id="gibs-desc" style="font-size:9px;color:var(--cinza-500);line-height:1.3">${GIBS_CAMADAS[0].desc}</div>
                <div style="display:flex;align-items:center;gap:5px">
                  <input type="date" id="gibs-data" value="${_gibsDataPadrao()}" max="${new Date().toISOString().slice(0,10)}" min="2000-03-01" onchange="gibsAlterar()" aria-label="Data da imagem" style="font-size:11px;padding:2px 4px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;flex:1;min-width:0">
                  <button type="button" onclick="gibsRecente()" style="font-size:10px;padding:3px 7px;border:1px solid var(--borda);border-radius:var(--raio);background:var(--branco);color:var(--cinza-700);cursor:pointer">Recente</button>
                </div>
                <div style="display:flex;align-items:center;gap:5px">
                  <span style="font-size:9px;color:var(--cinza-500)">Opac.</span>
                  <input type="range" min="10" max="100" value="85" class="camada-slider" id="veg-gibs-opacity" oninput="setOpacidadeVeg('gibs',this.value)" style="flex:1">
                  <span id="veg-gibs-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:24px;text-align:right">85%</span>
                </div>
                <div style="font-size:9px;color:var(--cinza-500);line-height:1.3">Baixa resolução, mas diária: serve para ver fumaça e nuvem do dia. Com zoom alto a imagem fica borrada.</div>
              </div>
            </div>

          </div>
        </div>
      </div>
`;
}

function _mpHtmlPainelCAR({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <!-- Painel: CAR -->
      <div class="mlb-dropdown" id="mlb-panel-car" style="display:none;left:auto;min-width:480px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('casa')}CAR — Imóveis Rurais</span>
          <button class="mlb-close" onclick="fecharLayerBar('car')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body">
          ${typeof cpjPainelHtml === 'function' ? cpjPainelHtml() : ''}
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--cinza-700)">
            <input type="checkbox" id="car-toggle" style="accent-color:var(--verde-escuro);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaCAR(this)">
            <strong>Exibir imóveis CAR</strong>
          </label>
          <div id="car-loading" style="display:none;font-size:11px;color:var(--cinza-400);align-items:center;gap:6px;padding:4px 0">
            <div style="width:12px;height:12px;border:2px solid var(--borda);border-top-color:var(--verde-medio);border-radius:50%;animation:spin .7s linear infinite;flex-shrink:0"></div>
            Carregando imóveis…
          </div>
          <div id="car-filtros-wrap" style="display:none;flex-direction:column;gap:8px">
            <div class="car-area">
              <div class="car-area-modos" role="group" aria-label="Buscar imóveis por">
                <span class="car-area-lbl">Buscar em</span>
                <button type="button" data-car-modo="uc" aria-pressed="true" onclick="carMudarModo('uc')">UC</button>
                <button type="button" data-car-modo="municipio" aria-pressed="false" onclick="carMudarModo('municipio')">Município</button>
                <button type="button" data-car-modo="pa" aria-pressed="false" onclick="carMudarModo('pa')">Assentamento</button>
              </div>
              <select id="car-sel-area" aria-label="Área" onchange="carEscolherArea(this.value)"><option value="">Escolha uma UC…</option></select>
              <label class="car-entorno"><input type="checkbox" id="car-entorno" onchange="carMudarEntorno(this.checked)"> <span id="car-entorno-txt">Incluir o entorno (retângulo inteiro da área, não só o que toca o limite)</span></label>
              <div id="car-status-txt" class="car-status" role="status" style="display:none"></div>
              <div id="car-tipos" class="car-tipos" style="display:none"></div>
            </div>
            <div class="mlb-car-row">
              <div class="mlb-car-col">
                <label style="font-size:10px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:3px">Filtrar por Sub-bacia</label>
                <select id="car-sel-sub" style="font-size:12px;padding:5px 8px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;width:100%" onchange="aplicarFiltrosCAR()">
                  <option value="todas">Todas as sub-bacias</option>
                </select>
              </div>
              <div class="mlb-car-col" style="min-width:120px;max-width:160px">
                <div style="font-size:10px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px">Situação</div>
                <label style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--cinza-700);cursor:pointer;padding:1px 0"><input type="checkbox" checked data-car-status="ativo" style="accent-color:var(--sucesso);cursor:pointer" onchange="aplicarFiltrosCAR()"> Ativo</label>
                <label style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--cinza-700);cursor:pointer;padding:1px 0"><input type="checkbox" checked data-car-status="aguardando" style="accent-color:var(--aviso);cursor:pointer" onchange="aplicarFiltrosCAR()"> Aguardando</label>
                <label style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--cinza-700);cursor:pointer;padding:1px 0"><input type="checkbox" checked data-car-status="analise" style="accent-color:var(--azul-medio);cursor:pointer" onchange="aplicarFiltrosCAR()"> Em análise</label>
                <label style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--cinza-700);cursor:pointer;padding:1px 0"><input type="checkbox" checked data-car-status="outro" style="accent-color:var(--cinza-400);cursor:pointer" onchange="aplicarFiltrosCAR()"> Outros</label>
              </div>
              <div class="mlb-car-col" style="min-width:120px">
                <div style="font-size:10px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px">Legenda</div>
                <div class="car-legenda-item"><div class="car-legenda-cor" style="background:#16a34a33;border-color:var(--sucesso)"></div>Ativo</div>
                <div class="car-legenda-item"><div class="car-legenda-cor" style="background:#d9770633;border-color:var(--aviso)"></div>Aguardando</div>
                <div class="car-legenda-item"><div class="car-legenda-cor" style="background:#2563eb22;border-color:var(--azul-medio)"></div>Em análise</div>
                <div class="car-legenda-item"><div class="car-legenda-cor" style="background:#9ca3af22;border-color:var(--cinza-400)"></div>Outros</div>
              </div>
            </div>
            <div id="car-stats-bloco" style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:8px 10px;font-size:11px"></div>
            <button type="button" id="car-analisar-todos" class="btn btn-outline car-analisar" onclick="carAnalisarMarcarTodos()" disabled
              title="Roda o diagnóstico e o PRODES de cada imóvel visível e marca todos, para o relatório">${mpIc('busca')}<span>Analisar e marcar os visíveis</span></button>
          </div>
        </div>
      </div>
`;
}

function _mpHtmlPainelUC({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <!-- Painel: Unidades de Conservação -->
      <div class="mlb-dropdown" id="mlb-panel-uc" style="display:none;min-width:400px;max-width:500px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('escudo')}Unidades de Conservação — Acre</span>
          <button class="mlb-close" onclick="fecharLayerBar('uc')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body" style="gap:10px">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--cinza-700)">
            <input type="checkbox" id="uc-toggle" style="accent-color:var(--verde-escuro);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaUC(this.checked)">
            <strong>Exibir Unidades de Conservação</strong>
          </label>
          <div id="uc-loading" class="uc-loading" style="display:none">
            <div style="width:12px;height:12px;border:2px solid var(--borda);border-top-color:var(--verde-medio);border-radius:50%;animation:spin .7s linear infinite;flex-shrink:0"></div>
            Carregando dados do ICMBio…
          </div>
          <div id="uc-controles" style="display:none;flex-direction:column;gap:10px">
            <!-- Opacidade -->
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:10px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;width:52px;flex-shrink:0">Opac.</span>
              <input type="range" min="10" max="100" value="40" class="camada-slider" id="uc-opacity" oninput="setOpacidadeUC(this.value)">
              <span id="uc-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:26px;text-align:right">40%</span>
            </div>
            <!-- Esfera -->
            <div>
              <div class="uc-secao-titulo">Esfera</div>
              <div class="uc-filtro-grupo" style="flex-direction:row;gap:10px;flex-wrap:wrap;padding-top:4px">
                <label class="uc-filtro-label">
                  <input type="checkbox" id="uc-esfera-federal" checked onchange="filtrarUC()">
                  <span class="uc-esfera-badge" style="background:var(--azul-bg);color:var(--azul-medio);border-color:color-mix(in srgb,var(--azul-medio) 35%,transparent)">Federal</span>
                </label>
                <label class="uc-filtro-label">
                  <input type="checkbox" id="uc-esfera-estadual" checked onchange="filtrarUC()">
                  <span class="uc-esfera-badge" style="background:var(--aviso-bg);color:var(--aviso);border-color:color-mix(in srgb,var(--aviso) 40%,transparent)">Estadual</span>
                </label>
                <label class="uc-filtro-label">
                  <input type="checkbox" id="uc-esfera-municipal" checked onchange="filtrarUC()">
                  <span class="uc-esfera-badge" style="background:var(--sucesso-bg);color:var(--sucesso);border-color:color-mix(in srgb,var(--sucesso) 40%,transparent)">Municipal</span>
                </label>
              </div>
            </div>
            <!-- Tipo / Categoria -->
            <div>
              <div class="uc-secao-titulo" style="display:flex;align-items:center;gap:4px">
                Tipo de UC
                <button class="uc-select-all" onclick="ucSelecionarTodos(true)">todos</button>
                <span style="color:var(--cinza-300)">·</span>
                <button class="uc-select-all" onclick="ucSelecionarTodos(false)">nenhum</button>
              </div>
              <!-- Proteção Integral -->
              <div style="margin-top:6px">
                <div class="uc-grupo-header" onclick="ucToggleGrupo('pi')">
                  <div style="width:12px;height:12px;border-radius:2px;background:var(--erro);flex-shrink:0;border:1px solid rgba(0,0,0,.12)"></div>
                  <span class="uc-grupo-header-lbl">Proteção Integral</span>
                  <span id="uc-chevron-pi" class="uc-grupo-toggle">▾</span>
                </div>
                <div id="uc-grupo-pi" class="uc-grupo-body">
                  <div id="uc-tipos-pi" class="uc-filtro-grupo">
                    <span style="font-size:10px;color:var(--cinza-400)">Carregando...</span>
                  </div>
                </div>
              </div>
              <!-- Uso Sustentável -->
              <div style="margin-top:4px">
                <div class="uc-grupo-header" onclick="ucToggleGrupo('us')">
                  <div style="width:12px;height:12px;border-radius:2px;background:var(--azul-medio);flex-shrink:0;border:1px solid rgba(0,0,0,.12)"></div>
                  <span class="uc-grupo-header-lbl">Uso Sustentável</span>
                  <span id="uc-chevron-us" class="uc-grupo-toggle">▾</span>
                </div>
                <div id="uc-grupo-us" class="uc-grupo-body">
                  <div id="uc-tipos-us" class="uc-filtro-grupo">
                    <span style="font-size:10px;color:var(--cinza-400)">Carregando...</span>
                  </div>
                </div>
              </div>
            </div>
            <div id="uc-stat" class="uc-stat"></div>
          </div>
          <!-- Zonas de manejo (js/mapa-zonas.js) -->
          <div style="border-top:1px solid var(--borda);padding-top:10px;display:flex;flex-direction:column;gap:8px">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--cinza-700)">
              <input type="checkbox" id="zonas-toggle" style="accent-color:var(--verde-escuro);width:13px;height:13px;cursor:pointer" onchange="toggleZonas(this.checked)">
              <strong>Exibir zonas de manejo</strong>
              <span class="mlb-badge" id="zonas-count-badge" style="display:none;margin-left:auto">0</span>
            </label>
            <div id="zonas-controles" style="display:none;flex-direction:column;gap:8px">
              <select id="zonas-sel-uc" onchange="zonasFiltrarUC(this.value)" aria-label="UC das zonas" style="font-size:12px;padding:5px 8px;border:1px solid var(--borda);border-radius:var(--raio);font-family:inherit;width:100%"></select>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-size:10px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;width:52px;flex-shrink:0">Opac.</span>
                <input type="range" min="5" max="100" value="35" class="camada-slider" oninput="zonasAlterarOpacidade(this.value)">
                <span id="zonas-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:26px;text-align:right">35%</span>
              </div>
              <div><div class="uc-secao-titulo">Tipo de zona</div><div id="zonas-tipos-lista" class="uc-filtro-grupo" style="padding-top:4px;max-height:180px;overflow-y:auto"></div></div>
            </div>
            <div id="zonas-stat" class="uc-stat"></div>
          </div>
        </div>
      </div>
`;
}

function _mpHtmlPainelTI({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <!-- Painel: Terras Indígenas -->
      <div class="mlb-dropdown" id="mlb-panel-ti" style="display:none;min-width:340px">
        <div class="mlb-dropdown-header">
          <span class="mlb-dropdown-title">${mpIc('pena')}Terras Indígenas — Acre</span>
          <button class="mlb-close" onclick="fecharLayerBar('ti')" aria-label="Fechar">${mpIc('x')}</button>
        </div>
        <div class="mlb-dropdown-body" style="gap:10px">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--cinza-700)">
            <input type="checkbox" id="ti-toggle" style="accent-color:var(--aviso);width:13px;height:13px;cursor:pointer" onchange="toggleCamadaTI(this.checked)">
            <strong>Exibir Terras Indígenas</strong>
          </label>
          <div id="ti-loading" class="uc-loading" style="display:none">
            <div style="width:12px;height:12px;border:2px solid var(--borda);border-top-color:var(--aviso);border-radius:50%;animation:spin .7s linear infinite;flex-shrink:0"></div>
            Carregando dados da FUNAI…
          </div>
          <div id="ti-controles" style="display:none;flex-direction:column;gap:10px">
            <!-- Opacidade -->
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:10px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;width:52px;flex-shrink:0">Opac.</span>
              <input type="range" min="10" max="100" value="40" class="camada-slider" id="ti-opacity" oninput="setOpacidadeTI(this.value)" style="accent-color:var(--aviso)">
              <span id="ti-opacity-val" style="font-size:9px;font-weight:700;color:var(--cinza-700);width:26px;text-align:right">40%</span>
            </div>
            <!-- Filtro por fase -->
            <div>
              <div class="uc-secao-titulo">Fase de regularização</div>
              <div id="ti-fases" class="uc-filtro-grupo" style="padding-top:4px">
                <span style="font-size:10px;color:var(--cinza-400)">Carregando...</span>
              </div>
            </div>
            <div id="ti-stat" class="uc-stat"></div>
          </div>
        </div>
      </div>
`;
}

function _mpHtmlMapa({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <div id="mapa">
        <!-- Card flutuante de estatísticas das UCs -->
        <div id="uc-stats-card">
          <div class="usc-header" id="usc-drag-handle">
            <div class="usc-header-txt">
              <div class="usc-header-titulo">${mpIc('escudo')}Unidades de Conservação</div>
              <div class="usc-header-sub" id="usc-header-sub">Acre</div>
            </div>
            <button class="usc-collapse-btn" id="usc-collapse-btn" onclick="ucStatsToggleCollapse()" title="Recolher/Expandir">▾</button>
            <button class="usc-collapse-btn" onclick="ucStatsFechar()" title="Fechar" style="margin-left:2px" aria-label="Fechar">${mpIc('x')}</button>
          </div>
          <div id="usc-body" class="usc-body">
            <div class="usc-totais" id="usc-totais"></div>
            <div>
              <div class="usc-secao-titulo">Por Tipo</div>
              <div id="usc-tipos"></div>
            </div>
            <div>
              <div class="usc-secao-titulo">Por Gestão</div>
              <div id="usc-gestao"></div>
            </div>
          </div>
        </div>
      </div>
`;
}

// Vista Projeto da gaveta: ações do editor, filtro por APA, camadas de delimitação, tipos de entrega e pontos
function _mpHtmlProjeto({ ehAdmin, ehEditor, tiposHtml }){
  return `
      <div class="mapa-painel" id="mapa-painel">
        ${ehEditor ? `<div class="wg-proj-acoes">
          <button type="button" class="btn btn-primary" onclick="abrirModalNovo()">${mpIc('mais')}Adicionar ponto</button>
          <button type="button" class="btn btn-outline" onclick="abrirModalCSV()">${mpIc('upload')}Importar .xlsx</button>
          <button type="button" class="btn btn-outline" onclick="wdsNovaGeometria('poligono')">${mpIc('poligono')}Desenhar área</button>
          <button type="button" class="btn btn-outline" onclick="wdsNovaGeometria('trilha')">${mpIc('regua')}Desenhar trilha</button>
        </div>` : ''}

        <!-- Filtrar por APA -->
        <div class="filtro-bloco">
          <div class="filtro-bloco-header" onclick="toggleBloco('bloco-apa')">
            <h4>Filtrar por APA</h4>
            <span id="chevron-bloco-apa" style="font-size:10px;color:var(--cinza-400)">▾</span>
          </div>
          <div class="filtro-bloco-body" id="bloco-apa">
            ${Object.entries(APA_CONFIG).filter(([k])=>k!=='Outra').map(([nome, cfg])=>`
            <div class="apa-row">
              <input type="checkbox" checked data-apa="${esc(nome)}" onchange="toggleFiltroAPA(this)">
              <span class="filtro-dot" style="background:${cfg.cor}"></span>
              <span style="font-size:12px;color:var(--cinza-700);flex:1">${esc(nome)}</span>
            </div>`).join('')}
          </div>
        </div>

        <!-- Camadas de delimitação -->
        <div class="filtro-bloco" style="overflow:visible">
          <div class="filtro-bloco-header" onclick="toggleBloco('bloco-camadas')" style="border-radius:var(--raio-lg) var(--raio-lg) 0 0">
            <h4>Camadas de delimitação</h4>
            ${ehAdmin ? `<button class="btn-admin-filtros" onclick="event.stopPropagation();abrirModalNovaCamada()" title="Adicionar nova camada" style="font-size:15px;font-weight:700;line-height:1">${mpIc('mais')}</button>` : ''}
            <span id="chevron-bloco-camadas" style="font-size:10px;color:var(--cinza-400)">▾</span>
          </div>
          <div id="bloco-camadas" style="padding:8px 12px 10px;max-height:200px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--verde-medio) var(--cinza-100)">
            <div id="bloco-camadas-lista">
              <div style="font-size:11px;color:var(--cinza-400);padding:4px 0">Carregando…</div>
            </div>
          </div>
        </div>

        <!-- Tipos de entrega -->
        <div class="filtro-bloco">
          <div class="filtro-bloco-header" onclick="toggleBloco('bloco-tipos')">
            <h4>Tipos de entrega</h4>
            ${ehAdmin ? `<button class="btn-admin-filtros" onclick="event.stopPropagation();abrirModalAdminFiltros()" title="Configurar quais tipos aparecem aqui">${mpIc('engrenagem')}</button>` : ''}
            <span id="chevron-bloco-tipos" style="font-size:10px;color:var(--cinza-400)">▾</span>
          </div>
          <div class="filtro-bloco-body" id="bloco-tipos">
            ${tiposHtml}
          </div>
        </div>


        <!-- Lista de pontos -->
        <div class="pontos-lista">
          <div class="pontos-lista-header">
            <h4>Pontos visíveis</h4>
            <span id="lista-count" style="font-size:10px;color:var(--cinza-400)">0</span>
          </div>
          <div class="pontos-scroll" id="lista-pontos">
            <div style="padding:14px;text-align:center;font-size:12px;color:var(--cinza-400)">Carregando...</div>
          </div>
        </div>

      </div>
`;
}

function _mpHtmlJanelasEdicao({ ehAdmin, ehEditor, tiposHtml }){
  return `
  <!-- Modal: Novo/Editar ponto -->
  <div class="modal-overlay" id="modal-ponto" style="display:none">
    <div class="modal-box">
      <div class="modal-header">
        <h3 id="modal-ponto-titulo">Adicionar ponto</h3>
        <button class="btn-close" onclick="fecharModalPonto()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div class="modal-body" id="modal-ponto-body"></div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="fecharModalPonto()">Cancelar</button>
        <button class="btn btn-primary" id="btn-salvar-ponto" onclick="salvarPonto()">Salvar</button>
      </div>
    </div>
  </div>

  <!-- Modal: Importar Geolocalização -->
  <div class="modal-overlay" id="modal-csv" style="display:none">
    <div class="modal-box" style="max-width:660px">
      <div class="modal-header">
        <div>
          <div style="font-size:15px;font-weight:600;color:var(--cinza-900)">${mpIc('pin')}Importar geolocalização</div>
          <div style="font-size:11px;color:var(--cinza-500);margin-top:2px">Importe pontos, polígonos de área ou trilhas</div>
        </div>
        <button class="btn-close" onclick="fecharModalCSV()">&#x2715;</button>
      </div>
      <div class="modal-body" id="imp-body" style="max-height:68vh;overflow-y:auto"></div>
      <div class="modal-footer" id="imp-footer"></div>
    </div>
  </div>

  <!-- Modal: Admin — configurar tipos visíveis -->
  <div class="modal-overlay" id="modal-admin-filtros" style="display:none">
    <div class="modal-box lg">
      <div class="modal-header">
        <h3>${mpIc('engrenagem')}Configurar tipos de entrega no mapa</h3>
        <button class="btn-close" onclick="fecharModalAdminFiltros()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div class="modal-body" style="padding:0">
        <div style="padding:14px 20px 10px;border-bottom:1px solid var(--borda)">
          <p style="margin:0;font-size:12px;color:var(--cinza-600)">
            Marque os itens da Matriz de Resultados que devem aparecer como camada de filtro no mapa. Apenas itens com produtos que possuem geolocalização devem ser marcados.
          </p>
        </div>
        <div id="admin-filtros-lista" style="overflow-y:auto;max-height:420px">
          <div style="padding:20px;text-align:center;font-size:12px;color:var(--cinza-400)">Carregando...</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="fecharModalAdminFiltros()">Cancelar</button>
        <button class="btn btn-primary" id="btn-salvar-admin-filtros" onclick="salvarAdminFiltros()">Salvar configuração</button>
      </div>
    </div>
  </div>

  <!-- Modal: Editar polígono / trilha -->
  <div class="modal-overlay" id="modal-geometria" style="display:none">
    <div class="modal-box lg">
      <div class="modal-header">
        <h3 id="modal-geo-titulo">Editar polígono</h3>
        <button class="btn-close" onclick="fecharModalGeometria()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div style="display:flex;border-bottom:1px solid var(--borda);flex-shrink:0">
        <button class="geo-tab ativo" data-aba="dados" onclick="abaGeometria('dados')">Dados</button>
        <button class="geo-tab" data-aba="fotos" onclick="abaGeometria('fotos')">Fotos</button>
        <button class="geo-tab" data-aba="vertices" onclick="abaGeometria('vertices')">Vértices e medidas</button>
      </div>
      <div class="modal-body" id="modal-geo-body"></div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="excluirGeometria(_geoEditando?.group,_geoEditando?.tipo)" style="color:var(--erro);border-color:color-mix(in srgb,var(--erro) 40%,transparent);margin-right:auto">${mpIc('lixo')}Excluir</button>
        <button class="btn btn-outline" onclick="fecharModalGeometria()">Cancelar</button>
        <button class="btn btn-primary" id="btn-salvar-geo" onclick="salvarGeometria()">Salvar</button>
      </div>
    </div>
  </div>

  <!-- Modal: Nova camada de delimitação -->
  <div class="modal-overlay" id="modal-nova-camada" style="display:none">
    <div class="modal-box">
      <div class="modal-header">
        <h3>Nova camada de delimitação</h3>
        <button class="btn-close" onclick="fecharModalNovaCamada()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div class="modal-body">
        <div class="form-row">
          <div class="form-group full">
            <label>Nome da camada *</label>
            <input id="nc-nome" type="text" placeholder="Ex: ISF — Polígono Original 2023">
          </div>
          <div class="form-group">
            <label>APA</label>
            <select id="nc-apa">
              <option value="isf">Igarapé São Francisco</option>
              <option value="la">Lago do Amapá</option>
              <option value="outra">Outra</option>
            </select>
          </div>
          <div class="form-group">
            <label>Cor</label>
            <input id="nc-cor" type="color" value="#16a34a" style="height:36px;padding:2px 4px;cursor:pointer;width:100%">
          </div>
          <div class="form-group full">
            <label>Arquivo (GeoJSON, Shapefile .zip, KML ou KMZ) *</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <button class="btn btn-outline" style="font-size:12px;flex-shrink:0" onclick="document.getElementById('nc-arquivo').click()">${mpIc('pasta')}Selecionar arquivo</button>
              <span id="nc-arquivo-status" style="font-size:12px;color:var(--cinza-400)">Nenhum arquivo selecionado</span>
            </div>
            <input type="file" id="nc-arquivo" accept=".geojson,.json,.zip,.kml,.kmz" style="display:none" onchange="onNovaCamadaArquivo(this.files[0])">
            <div style="font-size:11px;color:var(--cinza-500);margin-top:6px;line-height:1.4">CPF, CNPJ, nome de ocupante, proprietário ou titular, telefone e e-mail que vierem no arquivo são guardados à parte pelo banco e não aparecem no mapa.</div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="fecharModalNovaCamada()">Cancelar</button>
        <button class="btn btn-primary" id="btn-salvar-nova-camada" onclick="salvarNovaCamada()">Salvar camada</button>
      </div>
    </div>
  </div>
`;
}

function _mpHtmlJanelasMidia({ ehAdmin, ehEditor, tiposHtml }){
  return `
  <!-- Modal: Confirmação por senha -->
  <!-- Lightbox de foto -->
  <div id="modal-foto" onclick="fecharFotoModal()">
    <button onclick="fecharFotoModal()" style="position:absolute;top:14px;right:18px;background:none;border:none;color:#fff;font-size:30px;cursor:pointer;line-height:1;z-index:2" aria-label="Fechar">${mpIc('x')}</button>
    <button id="modal-foto-prev" onclick="event.stopPropagation();_fotoModalNav(-1)"
      style="position:absolute;left:16px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,.15);backdrop-filter:blur(4px);color:#fff;border:none;border-radius:50%;width:48px;height:48px;font-size:26px;cursor:pointer;display:none;align-items:center;justify-content:center;z-index:2;transition:background .15s"
      onmouseover="this.style.background='rgba(255,255,255,.28)'" onmouseout="this.style.background='rgba(255,255,255,.15)'">‹</button>
    <img id="modal-foto-img" src="" alt="foto" onclick="event.stopPropagation()">
    <button id="modal-foto-next" onclick="event.stopPropagation();_fotoModalNav(1)"
      style="position:absolute;right:16px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,.15);backdrop-filter:blur(4px);color:#fff;border:none;border-radius:50%;width:48px;height:48px;font-size:26px;cursor:pointer;display:none;align-items:center;justify-content:center;z-index:2;transition:background .15s"
      onmouseover="this.style.background='rgba(255,255,255,.28)'" onmouseout="this.style.background='rgba(255,255,255,.15)'">›</button>
    <div id="modal-foto-counter" style="position:absolute;bottom:20px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.5);color:#fff;font-size:13px;font-weight:600;padding:4px 16px;border-radius:99px;display:none"></div>
  </div>

  <!-- Modal: Vídeo em tela cheia -->
  <div id="modal-video">
    <button onclick="fecharVideoModal()" style="position:absolute;top:14px;right:18px;background:none;border:none;color:#fff;font-size:30px;cursor:pointer;line-height:1;z-index:1" aria-label="Fechar">${mpIc('x')}</button>
    <iframe id="modal-video-iframe" src="" allowfullscreen allow="autoplay; fullscreen"></iframe>
    <a id="modal-video-link" href="#" target="_blank" rel="noopener" style="color:#93c5fd;font-size:12px;margin-top:12px;display:none;text-decoration:underline">Abrir no serviço original ↗</a>
  </div>

  <!-- Modal: Detalhes do ponto especial (foto + vídeo) -->
  <div class="modal-overlay" id="modal-pe-detalhes" style="display:none">
    <div class="modal-box" style="max-width:440px">
      <div class="modal-header">
        <h3 id="modal-pe-titulo">Detalhes do ponto</h3>
        <button class="btn-close" onclick="fecharModalPeDetalhes()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div class="modal-body" style="gap:12px">
        <div class="form-group full">
          <label>Foto do local</label>
          <div id="pe-foto-preview-wrap" style="display:none;margin-bottom:8px">
            <img id="pe-foto-preview-img" src="" style="width:100%;height:150px;object-fit:cover;border-radius:var(--raio);border:1px solid var(--borda)">
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <input id="pe-foto-url" type="url" placeholder="URL da foto ou faça upload →" style="flex:1" oninput="atualizarPreviaPe()">
            <label for="pe-foto-file" style="display:flex;align-items:center;gap:4px;padding:6px 10px;border:1px dashed var(--verde-escuro);border-radius:var(--raio);cursor:pointer;font-size:11px;color:var(--verde-escuro);white-space:nowrap;flex-shrink:0">${mpIc('camera')}Upload</label>
            <input type="file" id="pe-foto-file" accept="image/*" style="display:none" onchange="uploadFotoPe(this)">
          </div>
          <div id="pe-foto-status" style="font-size:10px;color:var(--cinza-400);margin-top:3px"></div>
        </div>
        <div class="form-group full">
          <label>${mpIc('video')}Vídeo do local (YouTube, Vimeo…)</label>
          <input id="pe-video-url" type="url" placeholder="https://www.youtube.com/watch?v=...">
        </div>
        <div class="form-group full">
          <label>Observação / descrição</label>
          <textarea id="pe-observacao" style="min-height:64px"></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="fecharModalPeDetalhes()">Cancelar</button>
        <button class="btn btn-primary" onclick="salvarPeDetalhes()">OK</button>
      </div>
    </div>
  </div>

  <!-- Modal: Editar ícone e cor do tipo de entrega -->
  <div class="modal-overlay" id="modal-editar-tipo" style="display:none">
    <div class="modal-box" style="max-width:460px">
      <div class="modal-header">
        <h3 id="modal-tipo-titulo">Editar tipo de entrega</h3>
        <button class="btn-close" onclick="fecharModalEditarTipo()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div class="modal-body" style="gap:12px">
        <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio)">
          <div id="tipo-preview-icone" style="width:40px;height:40px;border-radius:50%;border:2px solid var(--branco);box-shadow:0 1px 6px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0"></div>
          <div style="flex:1;min-width:0">
            <div id="tipo-preview-nome" style="font-size:12px;font-weight:600;color:var(--cinza-800);white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
            <div style="font-size:10px;color:var(--cinza-400);margin-top:2px">Prévia do marcador no mapa</div>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Cor do marcador</label>
            <div style="display:flex;align-items:center;gap:6px">
              <input type="color" id="tipo-cor-picker" style="width:40px;height:34px;padding:2px;border:1px solid var(--borda);border-radius:var(--raio);cursor:pointer;flex-shrink:0" oninput="atualizarPreviewTipo()">
              <input type="text" id="tipo-cor-texto" style="flex:1;font-family:monospace" placeholder="#16a34a" oninput="sincronizarCorTipo(this.value)">
            </div>
          </div>
          <div class="form-group">
            <label>Ícone selecionado</label>
            <input type="text" id="tipo-emoji-atual" readonly style="font-size:20px;text-align:center;cursor:default;background:var(--cinza-50)" placeholder="—">
          </div>
        </div>
        <div class="form-group">
          <label>Escolher ícone</label>
          <div style="border:1px solid var(--borda);border-radius:var(--raio);max-height:190px;overflow-y:auto">
            <div class="emoji-grid" id="emoji-grid-container"></div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="fecharModalEditarTipo()">Cancelar</button>
        <button class="btn btn-primary" id="btn-salvar-tipo" onclick="salvarIconeTipo()">Salvar</button>
      </div>
    </div>
  </div>
`;
}

function _mpHtmlJanelasRelatorioSenha({ ehAdmin, ehEditor, tiposHtml }){
  return `
  <!-- Modal cores-camada removido: controles integrados no painel lateral -->

  <!-- Modal: Relatório Analítico Ambiental -->
  <div class="modal-overlay" id="modal-relatorio" style="display:none;z-index:9998;padding:12px">
    <div style="display:flex;flex-direction:column;width:100%;max-width:1200px;margin:0 auto;background:var(--branco);border-radius:16px;height:100%;max-height:calc(100vh - 24px);overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)">
      <!-- Header -->
      <div style="display:flex;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid var(--borda);flex-shrink:0" class="rel-header-btns">
        <div style="flex:1;min-width:0">
          <h2 style="margin:0;font-size:16px;font-weight:700;color:var(--cinza-900)">📊 Relatório Analítico Ambiental</h2>
          <p style="margin:2px 0 0;font-size:11px;color:var(--cinza-500)">APA Igarapé São Francisco · Gerado automaticamente a partir das camadas de delimitação</p>
        </div>
        <button onclick="exportarRelCSV()" class="btn btn-outline" style="font-size:12px;display:flex;align-items:center;gap:5px;flex-shrink:0">⬇ CSV</button>
        <button onclick="exportarRelPDF()" class="btn btn-outline" style="font-size:12px;display:flex;align-items:center;gap:5px;flex-shrink:0">🖨 PDF</button>
        <button onclick="fecharRelatorioAmbiental()" class="btn-close" style="flex-shrink:0">✕</button>
      </div>
      <!-- Abas -->
      <div style="display:flex;border-bottom:1px solid var(--borda);flex-shrink:0;background:var(--cinza-50);overflow-x:auto">
        <button class="rel-tab ativo" data-aba="visao-geral"  onclick="_abaRelatorio('visao-geral')">📊 Visão Geral</button>
        <button class="rel-tab"       data-aba="subbacias"    onclick="_abaRelatorio('subbacias')">🗺 Sub-bacias</button>
        <button class="rel-tab"       data-aba="hidrografia"  onclick="_abaRelatorio('hidrografia')">💧 Hidrografia</button>
        <button class="rel-tab"       data-aba="relatorio"    onclick="_abaRelatorio('relatorio')">📝 Relatório Textual</button>
        <button class="rel-tab"       data-aba="car"          onclick="_abaRelatorio('car')">🏡 CAR</button>
        <button class="rel-tab"       data-aba="diagnostico-sessao" onclick="_abaRelatorio('diagnostico-sessao')">🔬 Diagnóstico</button>
      </div>
      <!-- Corpo -->
      <div id="rel-body" style="flex:1;overflow-y:auto;padding:20px;background:var(--cinza-50);">
        <div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--cinza-400);font-size:14px">Carregando análise…</div>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="modal-senha-confirm" style="display:none;z-index:10000">
    <div class="modal-box" style="max-width:400px">
      <div class="modal-header">
        <h3 id="modal-senha-titulo">Confirmar alteração</h3>
        <button class="btn-close" onclick="_cancelarSenha()" aria-label="Fechar">${mpIc('x')}</button>
      </div>
      <div class="modal-body" style="gap:10px">
        <div id="modal-senha-desc" style="font-size:13px;color:var(--cinza-700);line-height:1.5;padding:10px 12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio)"></div>
        <div class="form-group">
          <label>Sua senha *</label>
          <input id="modal-senha-input" type="password" placeholder="Digite sua senha para confirmar" onkeydown="if(event.key==='Enter')_submitSenha()">
        </div>
        <div id="modal-senha-erro" style="display:none;font-size:12px;color:var(--erro);background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:8px 10px">
          Senha incorreta. Tente novamente.
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="_cancelarSenha()">Cancelar</button>
        <button class="btn btn-primary" id="btn-confirmar-senha" onclick="_submitSenha()">Confirmar</button>
      </div>
    </div>
  </div>
`;
}

function iniciarMapa(){
  mapaL = L.map('mapa', { center:[-9.965,-67.81], zoom:12 });
  let _base = 'satelite';
  try { const b = localStorage.getItem('dima_mapa_base'); if (b && MODOS_MAPA[b]) _base = b; } catch (e) {}
  _aplicarModoMapa(_base);
  if (typeof mapaPrefVigiar === 'function') mapaPrefVigiar();
  _adicionarControleModoMapa();
  _adicionarRosaDosVentos();
  clusters = L.markerClusterGroup({ maxClusterRadius:40, disableClusteringAtZoom:17 });
  mapaL.addLayer(clusters);

  // Pane dedicado ao CAR — z-index 450 (acima do overlayPane 400, abaixo de markers/popups)
  mapaL.createPane('carPane');
  mapaL.getPane('carPane').style.zIndex = 450;

  // Pane dedicado ao PRODES (captura do relatório) — z-index 460 (acima do CAR)
  mapaL.createPane('prodesPane');
  mapaL.getPane('prodesPane').style.zIndex = 460;

  // Ferramentas vindas do SIGUC (etapa 1, docs/mapa/inventario-siguc.md): escala,
  // legenda única e rótulo da imagem; medir; minha localização.
  if (typeof CART !== 'undefined') CART.init(mapaL);
  if (typeof medMontar === 'function') medMontar(mapaL);
  if (typeof gpsMontar === 'function') gpsMontar(mapaL, { ucEm: _ucNomeEm });
  // Comparar imagens (etapa 2): avisa quais imagens do painel ficaram por baixo, sem mexer nelas
  if (typeof cmpMontar === 'function') cmpMontar(mapaL, {
    camadasPorBaixo: () => [['prodes','PRODES anual'],['prodes_hist','PRODES até 2007'],['mapbiomas','MapBiomas'],['sentinel','Sentinel-2'],['planet','Planet'],['gibs','Imagem do dia (NASA)']]
      .filter(([k]) => VEG_LAYERS[k]?.layer && mapaL.hasLayer(VEG_LAYERS[k].layer)).map(([, n]) => n),
  });
  if (typeof ccfEstilos === 'function') ccfEstilos();
  // Áreas territoriais (etapa 3): assentamentos, zonas de manejo, meio físico e ZEE
  if (typeof paEstilos === 'function') paEstilos();
  if (typeof zonasEstilos === 'function') zonasEstilos();
  const _aoMudarTerr = () => { _atualizarLegendaMapa(); _badgesTerritoriais(); };
  if (typeof mfMontar === 'function') { mfEstilos(); mfMontar(mapaL, { aoMudar: _aoMudarTerr }); }
  if (typeof zeeMontar === 'function') { zeeEstilos(); zeeMontar(mapaL, { aoMudar: _aoMudarTerr }); }
  if (typeof ccfInstalarDadosPessoais === 'function') ccfInstalarDadosPessoais(() => db);
  // Catálogo único de camadas (WebGIS, etapa A): legenda e, depois, o painel de camadas ativas leem dele
  if (typeof mapaCatalogoRegistrar === 'function') mapaCatalogoRegistrar(mapaL);
  // Moldura WebGIS (etapa B): trilho, gaveta, camadas ativas, busca e barra de status
  if (typeof wgMontar === 'function') wgMontar(mapaL);
  // A legenda acompanha o que entra e sai do mapa (inclusive camadas e filtros)
  let _legT = null;
  const _legAgendar = () => { clearTimeout(_legT); _legT = setTimeout(() => { _atualizarLegendaMapa(); _atualizarRotuloImagem(); }, 150); };
  mapaL.on('layeradd layerremove', _legAgendar);
  _atualizarRotuloImagem();

  requestAnimationFrame(() => mapaL.invalidateSize());
}

// Selos das abas Meio Físico e ZEE (temas ligados)
function _badgesTerritoriais(){
  const mf = document.getElementById('mf-count-badge'), zb = document.getElementById('zee-count-badge');
  const nMf = typeof mfAtivos === 'function' ? mfAtivos().length : 0;
  if (mf) { mf.textContent = nMf; mf.style.display = nMf ? '' : 'none'; }
  const nZ = (typeof zeeAtiva === 'function' && zeeAtiva() ? 1 : 0) + (typeof zeeComplementaresAtivas === 'function' ? zeeComplementaresAtivas().length : 0);
  if (zb) { zb.textContent = nZ; zb.style.display = nZ ? '' : 'none'; }
}

// Ferramenta de medição ligada ⇒ o clique é da medição (não abre CAR nem camadas)
function _medindo(){ return typeof medFerramentaAtiva === 'function' && !!medFerramentaAtiva(); }

// "Em qual UC estou" para a Minha localização: usa as UCs do arquivo; se ainda não
// foram baixadas, baixa em segundo plano e responde na próxima leitura.
// Cache PRÓPRIO: gravar em _ucGeojson fazia a aba de UCs achar que já tinha carregado e pular
// a montagem do painel e dos detalhes (achado na conferência da etapa 3).
let _ucNomeEmCarga = null, _ucGeoGps = null;
function _ucNomeEm(lat, lng){
  const gj = (typeof _ucGeojson !== 'undefined' && _ucGeojson) || _ucGeoGps;
  if (!gj) {
    if (!_ucNomeEmCarga) _ucNomeEmCarga = fetch('../data/uc_acre.geojson').then(r => r.ok ? r.json() : null)
      .then(j => { if (j) _ucGeoGps = j; }).catch(() => {});
    return undefined;
  }
  const pt = turf.point([lng, lat]);
  const f = (gj.features || []).find(x => { try { return turf.booleanPointInPolygon(pt, x); } catch(_) { return false; } });
  return f ? ((f.properties.sigla ? f.properties.sigla + ' — ' : '') + (f.properties.nome || '')) : null;
}

// ── Legenda única (CART) ───────────────────────────────────────────────
function _simboloGeom(gj){
  const t = (gj?.features || []).find(f => f?.geometry)?.geometry?.type || '';
  if (/Point/.test(t)) return 'circle';
  if (/LineString/.test(t)) return 'line';
  return 'rect';
}
function _atualizarLegendaMapa(){
  if (typeof CART === 'undefined' || !mapaL) return;
  if (typeof _cmp !== 'undefined' && _cmp.ativo) { CART.legendaAtualizar([]); return; }   // a comparação tem legenda própria
  // O que está ligado e a legenda de cada camada vêm do catálogo único (js/mapa-catalogo-camadas.js)
  CART.legendaAtualizar(typeof MapaCatalogo !== 'undefined' ? MapaCatalogo.legenda() : []);
}

// Rótulo da imagem exibida: a NASA informa a data; Google e Esri são mosaicos sem data única.
function _atualizarRotuloImagem(){
  if (typeof CART === 'undefined') return;
  if (typeof _cmp !== 'undefined' && _cmp.ativo) { CART.imagemDataAtualizar(null); return; }   // a comparação tem os próprios rótulos
  const s2 = VEG_LAYERS.sentinel, pl = VEG_LAYERS.planet;
  if (s2 && s2.layer && mapaL && mapaL.hasLayer(s2.layer)) {
    const v = document.getElementById('s2-valor')?.value || '';
    CART.imagemDataAtualizar(v.startsWith('data:') ? `Imagem Sentinel-2 · ${v.slice(5).split('-').reverse().join('/')}` : `Imagem Sentinel-2 · época seca ${v.slice(4)} (mosaico mai–out)`);
    return;
  }
  if (pl && pl.layer && mapaL && mapaL.hasLayer(pl.layer)) {
    const s = document.getElementById('planet-mosaico');
    CART.imagemDataAtualizar('Imagem Planet · ' + (s && s.selectedOptions[0] ? s.selectedOptions[0].textContent : ''));
    return;
  }
  const g = VEG_LAYERS.gibs;
  if (g && g.layer && mapaL && mapaL.hasLayer(g.layer)) {
    const prod = GIBS_CAMADAS.find(x => x.id === g.produto) || GIBS_CAMADAS[0];
    CART.imagemDataAtualizar(`Imagem NASA ${prod.rotulo} · ${g.data.split('-').reverse().join('/')}`);
    return;
  }
  if (modoMapaAtual === 'satelite' || modoMapaAtual === 'hibrido') CART.imagemDataAtualizar('Imagem Google: mosaico de várias datas (sem data única)');
  else CART.imagemDataAtualizar(null);
}

function _adicionarRosaDosVentos(){
  const Ctrl = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd(){
      const div = L.DomUtil.create('div', 'rosa-norte');
      div.title = 'Norte';
      div.innerHTML = `
        <svg viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg">
          <!-- sombra fundo -->
          <circle cx="22" cy="22" r="20" fill="none" stroke="#e5e7eb" stroke-width="1"/>
          <!-- ponta norte (vermelha) -->
          <polygon points="22,3 26,22 22,19 18,22" fill="#dc2626"/>
          <!-- ponta sul (cinza) -->
          <polygon points="22,41 18,22 22,25 26,22" fill="#9ca3af"/>
          <!-- círculo central -->
          <circle cx="22" cy="22" r="3" fill="#1f2937"/>
          <!-- letra N -->
          <text x="22" y="14" text-anchor="middle" font-size="6" font-weight="700"
                font-family="DM Sans,sans-serif" fill="#dc2626" letter-spacing="0">N</text>
          <!-- letra S -->
          <text x="22" y="43" text-anchor="middle" font-size="5.5" font-weight="600"
                font-family="DM Sans,sans-serif" fill="#6b7280">S</text>
          <!-- letra L (Leste) -->
          <text x="41" y="23.5" text-anchor="middle" font-size="5.5" font-weight="600"
                font-family="DM Sans,sans-serif" fill="#6b7280">L</text>
          <!-- letra O (Oeste) -->
          <text x="3" y="23.5" text-anchor="middle" font-size="5.5" font-weight="600"
                font-family="DM Sans,sans-serif" fill="#6b7280">O</text>
        </svg>`;
      L.DomEvent.disableClickPropagation(div);
      return div;
    }
  });
  new Ctrl().addTo(mapaL);
}


function _aplicarModoMapa(modo){
  modoMapaAtual = modo;
  try { localStorage.setItem('dima_mapa_base', modo); } catch (e) {}
  _reaplicarTiles();
  document.querySelectorAll('.bmg-tile').forEach(t =>
    t.classList.toggle('ativo', t.dataset.modo === modo)
  );
  const atual = document.getElementById('bmg-atual'); if (atual) atual.textContent = MODOS_MAPA[modo]?.label || '';
  if (typeof _atualizarRotuloImagem === 'function' && typeof CART !== 'undefined') _atualizarRotuloImagem();
}

let _bmgOpen = false;   // o mapa de fundo abre fechado (só o nome do atual); clicar mostra as opções

function _adicionarControleModoMapa(){
  const Ctrl = L.Control.extend({
    options: { position:'topright' },
    onAdd(){
      const div = L.DomUtil.create('div','mapa-modo-ctrl');

      const gruposHtml = BASEMAP_GROUPS.map(g => `
        <div class="bmg-group-title">${g.grupo}</div>
        <div class="bmg-grid">
          ${g.itens.map(bm => `
            <div class="bmg-tile${bm.id===modoMapaAtual?' ativo':''}" data-modo="${bm.id}" onclick="_aplicarModoMapa('${bm.id}')">
              <div class="bmg-thumb">
                <img src="${bm.thumb}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                <div class="bmg-thumb-fallback" style="display:none">${bm.emoji}</div>
                <div class="bmg-check"></div>
              </div>
              <span class="bmg-label">${bm.label}</span>
            </div>
          `).join('')}
        </div>
      `).join('');

      div.innerHTML = `
        <div class="bmg-header" onclick="_bmgToggle(this)">
          <span class="bmg-header-title">${mpIc('camadas')}<span>Mapa de fundo</span><b id="bmg-atual">${esc(MODOS_MAPA[modoMapaAtual]?.label || '')}</b></span>
          <span class="bmg-toggle-icon">▼</span>
        </div>
        <div class="bmg-body" id="bmg-body" style="display:none">${gruposHtml}</div>
      `;

      L.DomEvent.disableClickPropagation(div);
      L.DomEvent.disableScrollPropagation(div);
      return div;
    }
  });
  new Ctrl().addTo(mapaL);
}

function _bmgToggle(header){
  _bmgOpen = !_bmgOpen;
  const body = document.getElementById('bmg-body');
  const icon = header.querySelector('.bmg-toggle-icon');
  if(body){ body.style.display = _bmgOpen ? '' : 'none'; }
  if(icon){ icon.textContent = _bmgOpen ? '▲' : '▼'; }
}

// ── Cobertura Vegetal — WMS overlays ──────────────────────────────────────
const VEG_LAYERS = {
  // MapBiomas por ano, pela API da plataforma MapBiomas (js/mapa-camadas.js). O endereço
  // antigo (bucket mapbiomas-public, Coleção 8) responde 403 desde que o bucket foi fechado.
  mapbiomas: {
    layer: null,
    make(opacity){
      const ano = Number(document.getElementById('mb-ano')?.value) || null;
      const lay = mapaMapbiomasLayer(L, { ano, opacidade: opacity });
      const st = document.getElementById('mb-status');
      if(st){ st.style.color = 'var(--cinza-500)'; st.textContent = 'Buscando o mapa do ano…'; }
      lay.on('mbpronto', () => { if(st) st.textContent = ''; });
      lay.on('mberro', () => { if(st){ st.style.color = 'var(--erro)'; st.textContent = 'O MapBiomas não respondeu agora (' + lay.mbEstado + '). Tente de novo em instantes.'; } });
      return lay;
    }
  },
  // Sentinel-2 pelo servidor /api/sentinel (credencial do Copernicus na Vercel)
  sentinel: {
    layer: null,
    make(opacity){
      const v = document.getElementById('s2-valor')?.value || ('ano:' + (new Date().getFullYear() - 1));
      return v.startsWith('data:')
        ? mapaSentinelLayer(L, { data: v.slice(5), nuvem: 100, opacidade: opacity })
        : mapaSentinelLayer(L, { ano: Number(v.slice(4)), opacidade: opacity });
    }
  },
  // Planet pelo servidor /api/planet (só com assinatura; o NICFI gratuito acabou em 01/2025)
  planet: {
    layer: null,
    make(opacity){
      const m = document.getElementById('planet-mosaico')?.value;
      return m ? mapaPlanetLayer(L, m, opacity) : null;
    }
  },
  prodes: {
    layer: null,
    make(opacity){
      return L.tileLayer.wms('https://terrabrasilis.dpi.inpe.br/geoserver/prodes-amazon-nb/wms', {
        layers: 'prodes-amazon-nb:yearly_deforestation_biome',
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        attribution: 'PRODES/INPE — TerraBrasilis',
        opacity: opacity / 100,
        maxZoom: 22,
        maxNativeZoom: 15,
      });
    }
  },
  prodes_hist: {
    layer: null,
    make(opacity){
      return L.tileLayer.wms('https://terrabrasilis.dpi.inpe.br/geoserver/prodes-amazon-nb/wms', {
        layers: 'prodes-amazon-nb:accumulated_deforestation_2007_biome',
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        attribution: 'PRODES/INPE — Acumulado pré-2008',
        opacity: opacity / 100,
        maxZoom: 22,
        maxNativeZoom: 15,
      });
    }
  },
  // Rios e massas d'água do IBGE (etapa 1 da migração do SIGUC). O SIGUC usa a BC250
  // (CCAR:BC250_*), que o IBGE renomeou — conferido em 28/11/2026: "LayerNotDefined".
  // Para o Acre existe a BC100 de 2023 (1:100 mil), mais detalhada.
  hidro_ibge: {
    layer: null,
    make(opacity){
      return L.tileLayer.wms('https://geoservicos.ibge.gov.br/geoserver/ows', {
        layers: 'CCAR:BC100_AC_2023_Massa_Dagua_A,CCAR:BC100_AC_2023_Trecho_Drenagem_L',
        format: 'image/png', transparent: true, version: '1.1.1',
        attribution: 'Hidrografia · IBGE (BC100 Acre, 2023)',
        opacity: opacity / 100, maxZoom: 22, maxNativeZoom: 17,
        errorTileUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
      });
    }
  },
  // Imagem diária da NASA (GIBS). A matriz de tiles muda por produto (GoogleMapsCompatible_LevelN):
  // o endereço sem o nível, usado no SIGUC, responde 400 "TILEMATRIXSET is invalid" (conferido 28/11/2026).
  gibs: {
    layer: null,
    produto: 'MODIS_Terra_CorrectedReflectance_TrueColor',
    data: _gibsDataPadrao(),
    make(opacity){
      const p = GIBS_CAMADAS.find(x => x.id === this.produto) || GIBS_CAMADAS[0];
      return L.tileLayer(
        `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${p.id}/default/${this.data}/GoogleMapsCompatible_Level${p.nivel}/{z}/{y}/{x}.${p.ext}`,
        { attribution: 'NASA GIBS / Earthdata', opacity: opacity / 100, maxZoom: 22, maxNativeZoom: p.nivel,
          errorTileUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' }
      );
    }
  },
};

// Produtos da NASA GIBS que respondem em Web Mercator (testados em 28/11/2026)
const GIBS_CAMADAS = [
  { id: 'MODIS_Terra_CorrectedReflectance_TrueColor', ext: 'jpg', nivel: 9, rotulo: 'MODIS Terra (cor real)', desc: '250 m · passa de manhã' },
  { id: 'MODIS_Aqua_CorrectedReflectance_TrueColor',  ext: 'jpg', nivel: 9, rotulo: 'MODIS Aqua (cor real)',  desc: '250 m · passa à tarde' },
  { id: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor', ext: 'jpg', nivel: 9, rotulo: 'VIIRS NOAA-20 (cor real)', desc: '375 m' },
  { id: 'MODIS_Terra_Land_Surface_Temp_Day',          ext: 'png', nivel: 7, rotulo: 'Temperatura da superfície (dia)', desc: '1 km · MODIS Terra' },
];
// A NASA publica com ~1–2 dias de atraso: o padrão é anteontem.
function _gibsDataPadrao(){
  const d = new Date(Date.now() - 2 * 86400000);
  return d.toISOString().slice(0, 10);
}
function gibsAlterar(){
  const g = VEG_LAYERS.gibs;
  const sel = document.getElementById('gibs-produto'), dt = document.getElementById('gibs-data');
  if (sel) g.produto = sel.value;
  if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt.value)) g.data = dt.value;
  const desc = document.getElementById('gibs-desc');
  if (desc) desc.textContent = (GIBS_CAMADAS.find(x => x.id === g.produto) || GIBS_CAMADAS[0]).desc;
  if (g.layer) { toggleCamadaVeg('gibs', false); toggleCamadaVeg('gibs', true); }
  _atualizarRotuloImagem();
}
function gibsRecente(){
  const dt = document.getElementById('gibs-data');
  if (dt) dt.value = _gibsDataPadrao();
  gibsAlterar();
}

function toggleCamadaVeg(id, ativo){
  const cfg = VEG_LAYERS[id];
  if(!cfg) return;
  if(ativo){
    const opacityEl = document.getElementById(_vegId(id, 'opacity'));
    const opacity = opacityEl ? parseInt(opacityEl.value) : 70;
    if(cfg.layer){ mapaL.removeLayer(cfg.layer); cfg.layer = null; }
    cfg.layer = cfg.make(opacity);
    if(!cfg.layer){ const t = document.getElementById(_vegId(id, 'toggle')); if(t) t.checked = false; return; }
    cfg.layer.addTo(mapaL);
    // garante que fica abaixo dos pontos/camadas
    cfg.layer.setZIndex(150);
    const leg = document.getElementById(_vegId(id, 'legenda'));
    if(leg) leg.style.display = '';
  } else {
    if(cfg.layer){ mapaL.removeLayer(cfg.layer); cfg.layer = null; }
    const leg = document.getElementById(_vegId(id, 'legenda'));
    if(leg) leg.style.display = 'none';
  }
  if(['gibs','sentinel','planet'].includes(id)) _atualizarRotuloImagem();
}

// ── Painel Cobertura Vegetal: listas do MapBiomas, Sentinel-2 e Planet ──
// Preenchidas na 1ª abertura do painel (nada é pedido a quem não abre a aba).
let _vegListasPedidas = false;
async function _vegPrepararListas(){
  if(_vegListasPedidas) return;
  _vegListasPedidas = true;
  // MapBiomas: anos e legenda vêm da API
  mapaMapbiomasInfo().then(info => {
    const sel = document.getElementById('mb-ano'), st = document.getElementById('mb-status');
    if(info.erro){ if(st){ st.style.color = 'var(--erro)'; st.textContent = 'O MapBiomas não respondeu agora (' + info.erro + ').'; } _vegListasPedidas = false; return; }
    if(sel) sel.innerHTML = info.anos.map(a => `<option value="${a}">${a}</option>`).join('');
    const leg = document.getElementById('mb-legenda-grid');
    if(leg) leg.innerHTML = info.grupos.map(g => `<div style="display:flex;align-items:center;gap:4px;font-size:9px;color:var(--cinza-700)"><div style="width:8px;height:8px;background:${esc(g.cor)};border-radius:2px;flex-shrink:0"></div>${esc(g.nome)}</div>`).join('');
  });
  // Sentinel-2: anos da época seca já; o servidor diz se a credencial está ok e quais cenas recentes há
  const s2 = document.getElementById('s2-valor');
  const atual = new Date().getFullYear(), parcial = new Date() < new Date(atual, 10, 1);
  let h = '<optgroup label="Época seca (mai–out), menos nuvem">';
  for(let a = atual; a >= 2017; a--) h += `<option value="ano:${a}"${a === atual - 1 ? ' selected' : ''}>Época seca ${a}${a === atual && parcial ? ' (parcial)' : ''}</option>`;
  if(s2) s2.innerHTML = h + '</optgroup>';
  const b = mapaL.getBounds();
  mapaSentinelCenas([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]).then(c => {
    const st = document.getElementById('s2-status');
    if(!c.disponivel){
      if(st){ st.style.color = c.motivo ? 'var(--erro)' : 'var(--cinza-500)'; st.textContent = c.motivo ? mapaSentinelMotivoTexto(c.motivo) : 'Nenhuma cena recente na área visível.'; }
      return;
    }
    if(s2 && c.datas.length) s2.insertAdjacentHTML('beforeend', '<optgroup label="Cenas recentes na área visível">' +
      c.datas.map(d => `<option value="data:${d.data}">${d.data.split('-').reverse().join('/')} — nuvens ${Math.round(d.nuvem)}%</option>`).join('') + '</optgroup>');
    if(st){ st.style.color = 'var(--cinza-500)'; st.textContent = `${c.datas.length} cena(s) nos últimos ${c.dias || 60} dias nesta área.`; }
  });
  // Planet: só com assinatura
  mapaPlanetMosaicos().then(p => {
    const sel = document.getElementById('planet-mosaico'), st = document.getElementById('planet-status'), cb = document.getElementById('veg-planet-toggle');
    if(!p.disponivel){ if(st) st.textContent = mapaPlanetMotivoTexto(p.motivo) || 'Planet indisponível.'; return; }
    if(sel){ sel.innerHTML = p.mosaicos.map(m => `<option value="${esc(m.name)}">${esc(m.label)}</option>`).join(''); sel.disabled = false; }
    if(cb) cb.disabled = false;
    if(st) st.textContent = `${p.mosaicos.length} mosaico(s) mensais disponíveis.`;
  });
}
function mbAlterarAno(){ if(VEG_LAYERS.mapbiomas.layer) toggleCamadaVeg('mapbiomas', true); }
function s2Alterar(){ if(VEG_LAYERS.sentinel.layer) toggleCamadaVeg('sentinel', true); _atualizarRotuloImagem(); }
function planetAlterar(){ if(VEG_LAYERS.planet.layer) toggleCamadaVeg('planet', true); _atualizarRotuloImagem(); }

function setOpacidadeVeg(id, val){
  const cfg = VEG_LAYERS[id];
  const valEl = document.getElementById(_vegId(id, 'opacity-val'));
  if(valEl) valEl.textContent = val + '%';
  if(cfg?.layer) cfg.layer.setOpacity(val / 100);
}

// ── Camadas de delimitação (Supabase) ─────────────────────────────────────

async function carregarCamadas(){
  const { data, error } = await db.from('apa_demarcacoes')
    .select('id, nome, apa_key, cor, geojson, visivel, feature_colors, style_config')
    .order('created_at');
  if(error){ console.error('Erro ao carregar camadas:', error); renderCamadasHtml(); return; }
  const visPref = JSON.parse(localStorage.getItem('dima_camadas_vis')||'{}');
  camadas = (data||[]).map(c => ({
    ...c,
    visivel: visPref.hasOwnProperty(c.id) ? visPref[c.id] : c.visivel,
    layer: null
  }));
  camadas.forEach(c => { if(c.visivel) _renderizarCamada(c); });
  renderCamadasHtml();
}

const SUBBACIA_PALETTE = [
  '#16a34a','#2563eb','#d97706','#7c3aed','#0891b2',
  '#dc2626','#65a30d','#db2777','#ea580c'
];

function _renderizarCamada(c){
  if(c.layer){ mapaL.removeLayer(c.layer); c.layer = null; }
  if(!c.geojson) return;

  const sc          = c.style_config || {};
  const fillOpacity = sc.fillOpacity  != null ? sc.fillOpacity  : 0.22;
  const strokeWidth = sc.strokeWidth  != null ? sc.strokeWidth  : 2;
  const globalStroke= sc.strokeColor  || null;
  const hidden      = new Set(sc.hiddenFeatures || []);
  const featStroke  = sc.featureStrokeColors || {};
  const featFill    = c.feature_colors || {};

  const allFeatures = c.geojson.features || [];
  const hasNames = allFeatures.some(f => f.properties &&
    (f.properties.name || f.properties.Name || f.properties.NAME));
  const usePalette = hasNames && allFeatures.length > 1;

  // Pré-computa a cor da paleta por nome usando o índice ORIGINAL (antes de qualquer filtro)
  // Assim ocultar/mostrar sub-bacias não muda a cor das demais
  const paletaFixa = {};
  allFeatures.forEach((f, i) => {
    const n = f.properties?.name || f.properties?.Name || f.properties?.NAME || '';
    if(n && !paletaFixa[n]) paletaFixa[n] = SUBBACIA_PALETTE[i % SUBBACIA_PALETTE.length];
  });

  // Filtra features ocultas individualmente
  const visibleFeatures = hidden.size > 0
    ? allFeatures.filter(f => {
        const n = f.properties?.name || f.properties?.Name || f.properties?.NAME || '';
        return !hidden.has(n);
      })
    : allFeatures;

  const geoJsonVis = { ...c.geojson, features: visibleFeatures };
  // Cor por atributo (js/mapa-camadas-config.js): quando configurada, vence a paleta
  const coresAttr = typeof ccfCoresClasses === 'function' ? ccfCoresClasses(c) : null;

  c.layer = L.geoJSON(geoJsonVis, {
    pointToLayer: (feature, latlng) => {
      const sz = _tamanhoIcone();
      const corPt = (coresAttr && ccfCorDaFeicao(c, feature.properties, coresAttr)) || '#38bdf8';
      return L.marker(latlng, { icon: L.divIcon({
        className: '',
        html: `<div style="width:${sz}px;height:${sz}px;border-radius:50%;background:${corPt};box-shadow:0 1px 4px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-size:${Math.round(sz*.65)}px;color:#fff;font-weight:900;font-family:sans-serif;line-height:1">✱</div>`,
        iconSize:[sz,sz], iconAnchor:[sz/2,sz/2], popupAnchor:[0,-sz/2]
      })});
    },
    style: coresAttr
      ? (feature) => {
          const fill = ccfCorDaFeicao(c, feature.properties, coresAttr) || c.cor;
          return { color: globalStroke || fill, weight: strokeWidth, opacity: .9, fillColor: fill, fillOpacity, dashArray: '5 4' };
        }
      : usePalette
      ? (feature) => {
          const p    = feature.properties || {};
          const nome = p.name || p.Name || p.NAME || '';
          // usa cor salva pelo usuário (featFill) ou a cor fixa da paleta original
          const fill   = featFill[nome]   || paletaFixa[nome] || '#9ca3af';
          const stroke = featStroke[nome] || globalStroke      || fill;
          return { color:stroke, weight:strokeWidth, opacity:.9, fillColor:fill, fillOpacity, dashArray:'5 4' };
        }
      : { color: globalStroke||c.cor, weight:strokeWidth, opacity:.9, fillColor:c.cor, fillOpacity, dashArray:'5 4' },
    onEachFeature: hasNames ? (feature, layer) => {
      const p    = feature.properties || {};
      const nome = p.name || p.Name || p.NAME || '';
      if(nome){
        layer.bindTooltip(nome, { permanent:true, direction:'center', className:'subbacia-label' });
        layer.on('add', () => layer.openTooltip());
      }
    } : undefined
  });
  c.layer.addTo(mapaL);
  // Garante que o CAR fique sempre acima das camadas de delimitação
  if(_carLayer) setTimeout(() => { try{ _carLayer.bringToFront(); }catch(_){} }, 0);
}

function renderCamadasHtml(){
  const ehAdmin = appState.perfil === 'super_admin';
  const el = document.getElementById('bloco-camadas-lista');
  if(!el) return;
  el.style.maxHeight = '400px';
  el.style.overflowY = 'auto';
  el.style.overflowX = 'hidden';
  el.style.scrollbarWidth = 'thin';
  el.style.scrollbarColor = '#2D6A4F #f3f4f6';

  if(!camadas.length){
    el.innerHTML = `<div style="font-size:11px;color:var(--cinza-400);padding:4px 0">${ehAdmin?'Nenhuma camada. Clique em ＋ para adicionar.':'Nenhuma camada disponível.'}</div>`;
    return;
  }

  el.innerHTML = camadas.map(c => {
    const sc  = c.style_config || {};
    const fo  = sc.fillOpacity  != null ? sc.fillOpacity  : 0.22;
    const sw  = sc.strokeWidth  != null ? sc.strokeWidth  : 2;
    const sco = sc.strokeColor  || c.cor;
    const hidden     = new Set(sc.hiddenFeatures || []);
    const featStroke = sc.featureStrokeColors || {};
    const featFill   = c.feature_colors || {};

    const allFeats = c.geojson?.features || [];
    const hasNames = allFeats.some(f => f.properties &&
      (f.properties.name || f.properties.Name || f.properties.NAME));
    // Paleta fixa por índice original — igual ao _renderizarCamada
    const namedFeats = hasNames ? allFeats.map((f, i) => {
      const nome = f.properties?.name || f.properties?.Name || f.properties?.NAME || `Feature ${i+1}`;
      const paletaCor = SUBBACIA_PALETTE[i % SUBBACIA_PALETTE.length];
      return {
        nome,
        fill:   featFill[nome]   || paletaCor,
        stroke: featStroke[nome] || sco
      };
    }) : [];

    const featRowsHtml = namedFeats.length > 1 ? `
      <div class="camada-expand-section">
        <div class="camada-expand-section-title">
          Sub-camadas
          <button class="camada-link-btn" onclick="_toggleAllFeats('${c.id}',true)">Todas</button>
          <button class="camada-link-btn" onclick="_toggleAllFeats('${c.id}',false)">Nenhuma</button>
        </div>
        ${namedFeats.map(({ nome, fill, stroke }) => `
          <div class="camada-feat-row">
            <input type="checkbox" ${!hidden.has(nome)?'checked':''} style="accent-color:var(--verde-escuro);width:12px;height:12px;cursor:pointer;flex-shrink:0"
              onchange="_onFeatVis('${c.id}','${nome.replace(/'/g,"\\'")}',this.checked)">
            <input type="color" value="${fill}" class="camada-color-mini" title="Cor de preenchimento"
              oninput="_onFeatFillColor('${c.id}','${nome.replace(/'/g,"\\'")}',this.value)">
            <input type="color" value="${stroke}" class="camada-color-mini" title="Cor da borda"
              style="outline:2px solid rgba(0,0,0,.18);outline-offset:-1px"
              oninput="_onFeatStrokeColor('${c.id}','${nome.replace(/'/g,"\\'")}',this.value)">
            <span class="camada-feat-nome" title="${esc(nome)}">${esc(nome)}</span>
          </div>`).join('')}
      </div>` : '';

    const styleHtml = ehAdmin ? `
      <div class="camada-expand-section">
        <div class="camada-expand-section-title">Estilo da camada</div>

        ${!hasNames ? `
        <div class="camada-style-row">
          <span class="camada-style-lbl">Cor preench.</span>
          <input type="color" value="${c.cor}" class="camada-color-mini"
            oninput="_onCamadaFillColor('${c.id}',this.value)">
        </div>` : ''}

        <div class="camada-style-row">
          <span class="camada-style-lbl">Opacidade</span>
          <input type="range" min="0" max="100" step="5" value="${Math.round(fo*100)}" class="camada-slider"
            oninput="_onCamadaStyle('${c.id}','fillOpacity',this.value/100);this.nextElementSibling.textContent=this.value+'%'">
          <span class="camada-style-val">${Math.round(fo*100)}%</span>
        </div>

        <div class="camada-style-row">
          <span class="camada-style-lbl">Cor da borda</span>
          <input type="color" value="${sco}" class="camada-color-mini"
            oninput="_onCamadaStyle('${c.id}','strokeColor',this.value)">
        </div>

        <div class="camada-style-row">
          <span class="camada-style-lbl">Espessura</span>
          <input type="range" min="0.5" max="6" step="0.5" value="${sw}" class="camada-slider"
            oninput="_onCamadaStyle('${c.id}','strokeWidth',parseFloat(this.value));this.nextElementSibling.textContent=this.value+'px'">
          <span class="camada-style-val">${sw}px</span>
        </div>

      </div>
      ${typeof ccfEditorHTML === 'function' ? ccfEditorHTML(c) : ''}
      <div class="camada-expand-section">
        <button id="btn-ssc-${c.id}" onclick="salvarStyleCamada('${c.id}')"
          class="btn btn-primary" style="font-size:11px;padding:5px 0;width:100%">
          Salvar estilo e janela
        </button>
      </div>` : '';

    return `
    <div class="camada-row-outer">
      <div class="camada-row">
        <input type="checkbox" ${c.visivel?'checked':''} style="accent-color:var(--verde-escuro);width:13px;height:13px;cursor:pointer;flex-shrink:0"
          onchange="toggleCamadaVisivel('${c.id}',this.checked)">
        <span class="filtro-dot" style="background:${c.cor}"></span>
        <span style="font-size:12px;color:var(--cinza-700);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
          title="${esc(c.nome)}">${esc(c.nome)}</span>
        ${ehAdmin?`<button id="btn-exp-${c.id}" class="btn-camada-exp" title="Configurar estilo"
          onclick="toggleExpandirCamada('${c.id}')">⚙</button>`:''}
        ${ehAdmin?`<button onclick="removerCamada('${c.id}')" title="Remover"
          style="font-size:11px;padding:2px 6px;border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:4px;background:var(--erro-bg);color:var(--erro);cursor:pointer;flex-shrink:0">✕</button>`:''}
      </div>
      ${ehAdmin?`<div id="camada-expand-${c.id}" class="camada-expand-body" style="display:none">
        ${featRowsHtml}${styleHtml}
      </div>`:''}
    </div>`;
  }).join('');
}

function toggleCamadaVisivel(id, visivel){
  const c = camadas.find(x=>x.id===id);
  if(!c) return;
  c.visivel = visivel;
  if(visivel){ _renderizarCamada(c); }
  else if(c.layer){ mapaL.removeLayer(c.layer); c.layer = null; }
  const visPref = JSON.parse(localStorage.getItem('dima_camadas_vis')||'{}');
  visPref[id] = visivel;
  localStorage.setItem('dima_camadas_vis', JSON.stringify(visPref));
}

// ── Camadas: expandir painel de estilo ────────────────────────────────────
function toggleExpandirCamada(id){
  const body = document.getElementById(`camada-expand-${id}`);
  const btn  = document.getElementById(`btn-exp-${id}`);
  if(!body) return;
  const aberto = body.style.display !== 'none';
  body.style.display = aberto ? 'none' : 'block';
  if(btn) btn.classList.toggle('ativo', !aberto);
}

// ── Visibilidade individual de feature ────────────────────────────────────
function _onFeatVis(id, nome, visivel){
  const c = camadas.find(x => x.id === id); if(!c) return;
  if(!c.style_config) c.style_config = {};
  const h = new Set(c.style_config.hiddenFeatures || []);
  visivel ? h.delete(nome) : h.add(nome);
  c.style_config.hiddenFeatures = [...h];
  _renderizarCamada(c);
}

function _toggleAllFeats(id, mostrar){
  const c = camadas.find(x => x.id === id); if(!c) return;
  if(!c.style_config) c.style_config = {};
  if(mostrar){
    c.style_config.hiddenFeatures = [];
  } else {
    c.style_config.hiddenFeatures = (c.geojson?.features || [])
      .map(f => f.properties?.name || f.properties?.Name || f.properties?.NAME || '')
      .filter(Boolean);
  }
  _renderizarCamada(c);
  renderCamadasHtml();
}

// ── Cor de preenchimento por feature ─────────────────────────────────────
function _onFeatFillColor(id, nome, cor){
  const c = camadas.find(x => x.id === id); if(!c) return;
  if(!c.feature_colors) c.feature_colors = {};
  c.feature_colors[nome] = cor;
  _renderizarCamada(c);
}

// ── Cor de borda por feature ──────────────────────────────────────────────
function _onFeatStrokeColor(id, nome, cor){
  const c = camadas.find(x => x.id === id); if(!c) return;
  if(!c.style_config) c.style_config = {};
  if(!c.style_config.featureStrokeColors) c.style_config.featureStrokeColors = {};
  c.style_config.featureStrokeColors[nome] = cor;
  _renderizarCamada(c);
}

// ── Cor fill da camada inteira (só para camadas sem palette) ──────────────
function _onCamadaFillColor(id, cor){
  const c = camadas.find(x => x.id === id); if(!c) return;
  c.cor = cor;
  _renderizarCamada(c);
}

// ── Estilo global (opacidade, cor borda, espessura) ───────────────────────
function _onCamadaStyle(id, prop, valor){
  const c = camadas.find(x => x.id === id); if(!c) return;
  if(!c.style_config) c.style_config = {};
  c.style_config[prop] = valor;
  _renderizarCamada(c);
}

// ── Salvar estilo no banco ────────────────────────────────────────────────
async function salvarStyleCamada(id){
  const c = camadas.find(x => x.id === id); if(!c) return;
  const btn = document.getElementById(`btn-ssc-${id}`);
  if(btn){ btn.disabled = true; btn.textContent = 'Salvando…'; }
  const { error } = await db.from('apa_demarcacoes').update({
    cor:            c.cor,
    feature_colors: c.feature_colors || {},
    style_config:   c.style_config   || {},
  }).eq('id', id);
  if(btn){ btn.disabled = false; btn.textContent = 'Salvar estilo e janela'; }
  if(error){ toast('Erro ao salvar: ' + error.message, 'error'); return; }
  toast('Estilo e janela salvos.', 'success');
}

// Editor "Janela ao clicar" e "Colorir por atributo" (js/mapa-camadas-config.js):
// muda o style_config em memória e redesenha; gravar é o botão "Salvar estilo e janela".
// Texto (rótulo, sufixo, casas) não redesenha o editor, para não perder o foco.
function _ccfEditorEvento(ev){
  const el = ev.target.closest && ev.target.closest('[data-ccf-acao]'); if(!el) return;
  const box = el.closest('[data-ccf-editor]'); if(!box || typeof ccfEditar !== 'function') return;
  const c = camadas.find(x => x.id === box.dataset.ccfEditor); if(!c) return;
  const acao = el.dataset.ccfAcao;
  if(ev.type === 'input' && !['rotulo','sufixo','casas','cor'].includes(acao)) return;
  ccfEditar(c, acao, el);
  if(c.visivel) _renderizarCamada(c);
  if(['colorir','modo','inverter','mostrar'].includes(acao)){
    const tmp = document.createElement('div'); tmp.innerHTML = ccfEditorHTML(c);
    if(tmp.firstElementChild) box.replaceWith(tmp.firstElementChild);
  }
}
document.addEventListener('change', _ccfEditorEvento);
document.addEventListener('input', _ccfEditorEvento);

async function removerCamada(id){
  if(!confirm('Remover esta camada permanentemente?')) return;
  const c = camadas.find(x=>x.id===id);
  if(c?.layer){ mapaL.removeLayer(c.layer); }
  camadas = camadas.filter(x=>x.id!==id);
  renderCamadasHtml();
  await db.from('apa_demarcacoes').delete().eq('id', id);
}

let _novaCamadaGeoJson = null;

function abrirModalNovaCamada(){
  _novaCamadaGeoJson = null;
  document.getElementById('nc-nome').value = '';
  document.getElementById('nc-cor').value = '#16a34a';
  document.getElementById('nc-apa').value = 'isf';
  document.getElementById('nc-arquivo-status').textContent = 'Nenhum arquivo selecionado';
  document.getElementById('nc-arquivo-status').style.color = 'var(--cinza-400)';
  document.getElementById('nc-arquivo').value = '';
  document.getElementById('modal-nova-camada').style.display = 'flex';
}

function fecharModalNovaCamada(){
  document.getElementById('modal-nova-camada').style.display = 'none';
  _novaCamadaGeoJson = null;
}

function onNovaCamadaArquivo(file){
  if(!file) return;
  const statusEl = document.getElementById('nc-arquivo-status');
  statusEl.textContent = 'Processando…';
  statusEl.style.color = 'var(--cinza-500)';
  const nomeArq = file.name.toLowerCase();
  // KML/KMZ (Google Earth, QGIS, ArcGIS): js/mapa-kml.js converte para GeoJSON
  if(nomeArq.endsWith('.kml') || nomeArq.endsWith('.kmz')){
    kmlLerArquivo(file).then(res => {
      const n = res.geojson.features.length;
      if(!n){ statusEl.textContent = 'Nenhuma geometria encontrada.' + (kmlTextoIgnorados(res.ignorados) ? ' (' + kmlTextoIgnorados(res.ignorados) + ')' : ''); statusEl.style.color = 'var(--erro)'; return; }
      _novaCamadaGeoJson = res.geojson;
      const nomeEl = document.getElementById('nc-nome');
      if(nomeEl && !nomeEl.value.trim() && res.nomeDocumento) nomeEl.value = res.nomeDocumento;
      const fora = kmlTextoIgnorados(res.ignorados);
      statusEl.textContent = `${n} feição${n>1?'ões':''} lida${n>1?'s':''} do ${nomeArq.endsWith('.kmz')?'KMZ':'KML'}` + (fora ? ` · ${fora}` : '');
      statusEl.style.color = 'var(--sucesso)';
    }).catch(err => { statusEl.textContent = 'Não foi possível ler: ' + err.message; statusEl.style.color = 'var(--erro)'; });
    return;
  }
  const isZip = nomeArq.endsWith('.zip');
  if(isZip){
    const reader = new FileReader();
    reader.onload = async e => {
      try{
        // leitores de .zip e de shapefile só agora, no 1º uso
        await dimaLib('jszip'); await dimaLib('shp');
        const zip = await JSZip.loadAsync(e.target.result);
        const allFiles = Object.keys(zip.files).filter(f => !zip.files[f].dir);
        const shpFiles = allFiles.filter(f => f.toLowerCase().endsWith('.shp'));
        if(!shpFiles.length){ statusEl.textContent='Nenhum .shp encontrado.'; statusEl.style.color='#dc2626'; return; }

        // Processar todos os .shp e combinar em um único FeatureCollection
        const allFeatures = [];
        for(const shpPath of shpFiles){
          const baseLower = shpPath.toLowerCase().replace(/\.shp$/,'');
          const dbfPath = allFiles.find(f=>f.toLowerCase().replace(/\.dbf$/,'')===baseLower&&f.toLowerCase().endsWith('.dbf'));
          const prjPath = allFiles.find(f=>f.toLowerCase().replace(/\.prj$/,'')===baseLower&&f.toLowerCase().endsWith('.prj'));
          if(!dbfPath) continue;
          const fileName = shpPath.split('/').pop().replace(/\.shp$/i,'');
          const flatZip = new JSZip();
          flatZip.file(fileName+'.shp', await zip.files[shpPath].async('arraybuffer'));
          flatZip.file(fileName+'.dbf', await zip.files[dbfPath].async('arraybuffer'));
          if(prjPath) flatZip.file(fileName+'.prj', await zip.files[prjPath].async('arraybuffer'));
          const flatBuf = await flatZip.generateAsync({type:'arraybuffer'});
          const result = await shp(flatBuf);
          const feats = Array.isArray(result)
            ? result.flatMap(g=>g.features||[])
            : (result.features||[]);
          allFeatures.push(...feats);
        }
        if(!allFeatures.length){ statusEl.textContent='Nenhuma geometria encontrada.'; statusEl.style.color='#dc2626'; return; }
        _novaCamadaGeoJson = { type:'FeatureCollection', features:allFeatures };
        const count = allFeatures.length;
        statusEl.textContent = `✓ ${count} polígono${count>1?'s':''} processado${count>1?'s':''} com sucesso`;
        statusEl.style.color = '#16a34a';
      }catch(err){ statusEl.textContent='Erro: '+err.message; statusEl.style.color='#dc2626'; }
    };
    reader.readAsArrayBuffer(file);
  } else {
    const reader = new FileReader();
    reader.onload = e => {
      try{
        _novaCamadaGeoJson = JSON.parse(e.target.result);
        statusEl.textContent = '✓ GeoJSON carregado com sucesso';
        statusEl.style.color = '#16a34a';
      }catch(err){ statusEl.textContent='GeoJSON inválido: '+err.message; statusEl.style.color='#dc2626'; }
    };
    reader.readAsText(file,'utf-8');
  }
}

async function salvarNovaCamada(){
  const nome = document.getElementById('nc-nome').value.trim();
  const apa_key = document.getElementById('nc-apa').value;
  const cor = document.getElementById('nc-cor').value;
  if(!nome){ alert('Informe um nome para a camada.'); return; }
  if(!_novaCamadaGeoJson){ alert('Selecione um arquivo GeoJSON, Shapefile .zip, KML ou KMZ.'); return; }
  const btn = document.getElementById('btn-salvar-nova-camada');
  btn.disabled = true; btn.textContent = 'Salvando…';
  const { data, error } = await db.from('apa_demarcacoes').insert({
    nome, apa_key, cor, geojson: _novaCamadaGeoJson, visivel: true,
    uploaded_by: appState.usuario?.id||null
  }).select().single();
  btn.disabled = false; btn.textContent = 'Salvar camada';
  if(error){ alert('Erro ao salvar: '+error.message); return; }
  fecharModalNovaCamada();
  const novaCamada = {...data, layer:null};
  camadas.push(novaCamada);
  _renderizarCamada(novaCamada);
  if(novaCamada.layer) mapaL.fitBounds(novaCamada.layer.getBounds(), {padding:[20,20]});
  renderCamadasHtml();
}

// ── Barra de camadas superior ─────────────────────────────────────────────
function toggleLayerBar(id){
  const panel = document.getElementById('mlb-panel-' + id);
  const btn   = document.getElementById('mlb-btn-' + id);
  if(!panel) return;
  const abrindo = panel.style.display === 'none';
  // Fecha todos os outros painéis (inclusive os acrescentados depois: municípios, assentamentos…)
  document.querySelectorAll('#mapa-layerbar .mlb-dropdown').forEach(p => {
    p.style.display = 'none';
    document.getElementById(p.id.replace('mlb-panel-', 'mlb-btn-'))?.classList.remove('ativo');
  });
  if(abrindo){
    panel.style.display = '';
    btn?.classList.add('ativo');
    if(id === 'veg') _vegPrepararListas();
    if(id === 'pa' && typeof paAtualizarPainel === 'function') paAtualizarPainel();
    if(id === 'mf' && typeof mfPainelHTML === 'function'){
      const el = document.getElementById('mf-corpo');
      el.innerHTML = mfPainelHTML(); mfLigarPainel(el);
    }
    if(id === 'mon' && typeof monPainelHTML === 'function'){
      const el = document.getElementById('mon-corpo');
      if(!el.childElementCount) el.innerHTML = monPainelHTML();   // uma vez: os filtros ficam na tela
      monLigarPainel();
    }
    if(id === 'zee' && typeof zeePainelHTML === 'function'){
      const el = document.getElementById('zee-corpo');
      el.innerHTML = zeePainelHTML(); zeeLigarPainel(el);
    }
  }
  if (typeof wgTemaMudou === 'function') wgTemaMudou();
}
function fecharLayerBar(id){
  const p = document.getElementById('mlb-panel-' + id); if (p) p.style.display = 'none';
  document.getElementById('mlb-btn-' + id)?.classList.remove('ativo');
  if (typeof wgTemaMudou === 'function') wgTemaMudou();
}

function toggleBloco(id){
  const el=document.getElementById(id), ch=document.getElementById('chevron-'+id);
  if(!el) return;
  const aberto = el.style.display !== 'none';
  el.style.display = aberto ? 'none' : '';
  if(ch) ch.textContent = aberto ? '▸' : '▾';
}

// ── Marcadores ────────────────────────────────────────────────────────────
function _recalcularTipoCoresIcones(){
  tipoCores = {}; tipoIcones = {}; filtrosTipo = new Set();
  const tiposUnicos = [...new Set(matrizVisiveis.map(i => i.produto_titulo).filter(Boolean))];
  tiposUnicos.forEach((t, idx) => {
    const item = matrizVisiveis.find(i => i.produto_titulo === t);
    tipoCores[t] = item?.cor || TIPO_CORES[idx % TIPO_CORES.length];
    if(item?.emoji) tipoIcones[t] = item.emoji;
    filtrosTipo.add(t);
  });
}

function corIcone(p){
  if(p.tipo_atividade && tipoCores[p.tipo_atividade]) return tipoCores[p.tipo_atividade];
  return APA_CONFIG[p.apa]?.cor || '#9ca3af';
}

function _emojiTipo(tipo){
  if(!tipo) return null;
  // Preferir \u00edcone definido pelo admin no DB
  if(tipoIcones[tipo]) return { emoji: tipoIcones[tipo], cor: tipoCores[tipo] || '#9ca3af' };
  const t = tipo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  for(const entry of ICONE_MAP){
    if(entry.kw.some(k => t.includes(k.normalize('NFD').replace(/[\u0300-\u036f]/g,'')))) return entry;
  }
  return null;
}

function _tamanhoIcone(){
  const z = mapaL?.getZoom() || 12;
  if(z >= 18) return 32;
  if(z >= 16) return 26;
  if(z >= 14) return 20;
  return 16;
}

function criarIcone(p){
  const match = _emojiTipo(p.tipo_atividade);
  const cor = match ? match.cor : corIcone(p);
  const sz = _tamanhoIcone();
  const conteudo = match
    ? `<span style="font-size:${Math.round(sz*.55)}px;line-height:1">${match.emoji}</span>`
    : `<span style="font-size:${Math.round(sz*.5)}px;font-weight:700;color:#fff;font-family:sans-serif">${(p.tipo_atividade||'?')[0].toUpperCase()}</span>`;
  return L.divIcon({
    className:'',
    html:`<div style="width:${sz}px;height:${sz}px;border-radius:50%;background:${cor};border:2px solid var(--branco);box-shadow:0 1px 6px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;transition:all .2s">${conteudo}</div>`,
    iconSize:[sz,sz], iconAnchor:[sz/2,sz/2], popupAnchor:[0,-sz/2]
  });
}

function _atualizarTamanhoIcones(){
  pontosLayer.forEach(m => {
    const p = pontos.find(x => x.id === m.pontoId);
    if(p) m.setIcon(criarIcone(p));
  });
}

async function carregarPontos(){
  let q = db.from('produto_pontos_mapa').select('*').order('criado_em',{ascending:false});
  if(filtroProdutoId) q = q.eq('produto_id', filtroProdutoId);
  const [{ data, error }, metaRes, fotosRes] = await Promise.all([
    q,
    db.from('trilha_metadata').select('geometry_group,video_url'),
    db.from('geometria_fotos').select('geometry_group,geometry_type,foto_url,ordem').order('ordem')
  ]);
  if(error){ console.error(error); return; }
  pontos = data || [];
  trilhaMetadata = {};
  (metaRes.data||[]).forEach(m => { trilhaMetadata[m.geometry_group] = m; });
  geometriaFotos = {};
  (fotosRes.data||[]).forEach(f => {
    const key = f.geometry_type + ':' + f.geometry_group;
    if(!geometriaFotos[key]) geometriaFotos[key] = [];
    geometriaFotos[key].push(f.foto_url);
  });
  renderizarMarcadores();
  renderizarLista();
}

function pontoVisivel(p){
  if(!filtrosAPA.has(p.apa)) return false;
  // Pontos cujo tipo não existe na matriz (órfãos) sempre aparecem — apenas filtra os que têm tipo reconhecido
  if(p.tipo_atividade && filtrosTipo.size > 0 && tipoCores[p.tipo_atividade] && !filtrosTipo.has(p.tipo_atividade)) return false;
  return true;
}

// Camadas de polígonos e trilhas (fora do cluster)
let geometryLayers = [];

function renderizarMarcadores(){
  clusters.clearLayers(); pontosLayer = [];
  // Limpar geometrias anteriores
  geometryLayers.forEach(l => mapaL.removeLayer(l));
  geometryLayers = [];

  // Filtrar coordenadas inválidas para não travar o Leaflet
  const coordOk = p => !isNaN(p.lat)&&!isNaN(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
  const visiveis = pontos.filter(pontoVisivel).filter(coordOk);

  // Pontos individuais → cluster
  visiveis.filter(p => (p.geometry_type||'ponto') === 'ponto').forEach(p => {
    const m = L.marker([p.lat, p.lng], { icon: criarIcone(p) });
    m.bindPopup(renderPopup(p), { maxWidth:280 });
    m.pontoId = p.id;
    clusters.addLayer(m); pontosLayer.push(m);
  });

  // Polígonos → agrupar por geometry_group
  const grupos = {};
  visiveis.filter(p => p.geometry_type === 'poligono').forEach(p => {
    if(!grupos[p.geometry_group]) grupos[p.geometry_group] = [];
    grupos[p.geometry_group].push(p);
  });
  Object.entries(grupos).forEach(([nome, pts]) => {
    pts.sort((a,b) => (a.geometry_order||0)-(b.geometry_order||0));
    const latlngs = pts.map(p => [p.lat, p.lng]);
    const cor = corIcone(pts[0]);
    const poly = L.polygon(latlngs, {color:cor, fillColor:cor, fillOpacity:0.15, weight:2});
    poly.bindPopup(() => _popupGeometria(nome, pts, 'poligono'), {maxWidth:290});
    poly.addTo(mapaL);
    geometryLayers.push(poly);
  });

  // Trilhas → agrupar por geometry_group
  const trilhaGrupos = {};
  visiveis.filter(p => p.geometry_type === 'trilha').forEach(p => {
    if(!trilhaGrupos[p.geometry_group]) trilhaGrupos[p.geometry_group] = [];
    trilhaGrupos[p.geometry_group].push(p);
  });
  Object.entries(trilhaGrupos).forEach(([nome, pts]) => {
    pts.sort((a,b) => (a.geometry_order||0)-(b.geometry_order||0));
    const latlngs = pts.map(p => [p.lat, p.lng]);
    const cor = corIcone(pts[0]);

    // Linha tracejada
    const line = L.polyline(latlngs, {color:cor, weight:3, dashArray:'6,4'});
    line.bindPopup(() => _popupGeometria(nome, pts, 'trilha'), {maxWidth:300});

    // Marcador de início — 🚶 verde
    const _divIcone = (emoji, bg, sz) => L.divIcon({
      className:'',
      html:`<div style="width:${sz}px;height:${sz}px;border-radius:50%;background:${bg};border:2px solid var(--branco);box-shadow:0 1px 6px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-size:${Math.round(sz*.55)}px">${emoji}</div>`,
      iconSize:[sz,sz], iconAnchor:[sz/2,sz/2], popupAnchor:[0,-sz/2]
    });
    const mIni = L.marker(latlngs[0], { icon: _divIcone('🚶','#16a34a',28) });
    mIni.bindPopup(`<div style="font-size:12px;font-weight:600;color:var(--sucesso)">▶ Início: ${esc(nome)}</div>`, {maxWidth:200});

    // Marcador de fim — 🏁 vermelho
    const mFim = L.marker(latlngs[latlngs.length-1], { icon: _divIcone('🏁','#dc2626',24) });
    mFim.bindPopup(`<div style="font-size:12px;font-weight:600;color:var(--erro)">🏁 Fim: ${esc(nome)}</div>`, {maxWidth:200});

    [line, mIni, mFim].forEach(l => { l.addTo(mapaL); geometryLayers.push(l); });

    // Badge de vídeo no ponto médio da trilha
    const meta = trilhaMetadata[nome];
    let mBadge = null;
    if(meta?.video_url){
      const midPt = latlngs[Math.floor(latlngs.length / 2)];
      const videoUrl = meta.video_url;

      const _badgeIconNormal = () => L.divIcon({
        className:'',
        html:`<div style="width:30px;height:30px;border-radius:50%;background:rgba(30,58,95,.55);border:2px solid rgba(255,255,255,.65);box-shadow:0 2px 7px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-size:15px;cursor:pointer;transition:all .25s">🎬</div>`,
        iconSize:[30,30], iconAnchor:[15,15], popupAnchor:[0,-18]
      });

      const _badgeIconHover = () => L.divIcon({
        className:'',
        html:`<div style="height:32px;padding:0 14px;border-radius:99px;background:rgba(30,58,95,.96);border:2px solid var(--branco);box-shadow:0 2px 12px rgba(0,0,0,.5);display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#fff;cursor:pointer;white-space:nowrap;animation:trilhaPulse 1.6s ease-in-out infinite">🎬 <span>Assistir vídeo</span></div>`,
        iconSize:[140,32], iconAnchor:[70,16], popupAnchor:[0,-20]
      });

      mBadge = L.marker(midPt, { icon: _badgeIconNormal(), zIndexOffset:400, interactive:true });
      mBadge.on('click', () => abrirVideoModal(videoUrl));
      mBadge.addTo(mapaL);
      geometryLayers.push(mBadge);

      // Hover na linha ou no badge: engrossar linha + expandir badge
      let _hoverTimer = null;
      const _ativar = () => {
        clearTimeout(_hoverTimer);
        line.setStyle({ weight:5, dashArray:null, opacity:1 });
        if(mBadge) mBadge.setIcon(_badgeIconHover());
      };
      const _desativar = () => {
        _hoverTimer = setTimeout(() => {
          line.setStyle({ weight:3, dashArray:'6,4' });
          if(mBadge) mBadge.setIcon(_badgeIconNormal());
        }, 180);
      };
      line.on('mouseover', _ativar).on('mouseout', _desativar);
      mBadge.on('mouseover', _ativar).on('mouseout', _desativar);
    } else {
      // Sem vídeo: hover simples só engrossa a linha
      line.on('mouseover', () => line.setStyle({weight:5, dashArray:null}))
          .on('mouseout',  () => line.setStyle({weight:3, dashArray:'6,4'}));
    }

    // Pontos especiais ao longo da trilha
    pts.filter(p => p.ponto_especial && PONTOS_ESPECIAIS[p.ponto_especial]).forEach(p => {
      const pe = PONTOS_ESPECIAIS[p.ponto_especial];
      const mPe = L.marker([p.lat, p.lng], { icon: _divIcone(pe.emoji, pe.cor, 26) });
      let popHtml = '<div class="mapa-popup" style="min-width:180px">';
      if(p.foto_url)
        popHtml += `<img src="${esc(p.foto_url)}" alt="foto" class="pe-foto-click" onclick="abrirFotoModal('${esc(p.foto_url)}')" style="width:100%;height:110px;object-fit:cover;border-radius:6px;margin-bottom:7px;display:block">`;
      popHtml += `<div style="font-size:12px;font-weight:700;color:var(--verde)">${pe.emoji} ${pe.label}</div>`;
      if(p.observacao)
        popHtml += `<div style="font-size:11px;color:#555;margin-top:4px;line-height:1.4">${esc(p.observacao)}</div>`;
      if(p.video_url)
        popHtml += `<button onclick="abrirVideoModal('${esc(p.video_url)}')"
          style="margin-top:8px;width:100%;padding:5px 10px;background:#1e3a5f;color:#fff;border:none;border-radius:5px;font-size:11px;font-weight:600;cursor:pointer">
          ▶ Assistir vídeo</button>`;
      popHtml += '</div>';
      mPe.bindPopup(popHtml, { maxWidth: 230 });
      mPe.addTo(mapaL);
      geometryLayers.push(mPe);
    });
  });
}

function renderPopup(p){
  const dt = p.data_implantacao ? new Date(p.data_implantacao+'T12:00').toLocaleDateString('pt-BR') : '—';
  const cor = corIcone(p);
  return `<div class="mapa-popup">
    ${p.foto_url?`<img class="pp-foto pp-foto-click" src="${esc(p.foto_url)}" alt="foto" onclick="abrirFotoModal('${esc(p.foto_url)}')">`:''}
    <h4>${esc(p.nome_local)}</h4>
    ${p.tipo_atividade?`<div style="margin-bottom:7px"><span style="background:${cor}22;color:${cor};font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid ${cor}55">${esc(p.tipo_atividade)}</span></div>`:''}
    <div class="pp-linha"><strong>APA:</strong>${esc(p.apa)}</div>
    ${p.responsavel?`<div class="pp-linha"><strong>Responsável:</strong>${esc(p.responsavel)}</div>`:''}
    <div class="pp-linha"><strong>Implantação:</strong>${dt}</div>
    ${p.observacao?`<div class="pp-linha"><strong>Obs.:</strong>${esc(p.observacao)}</div>`:''}
    ${_htmlOdsKm(p.tipo_atividade)}
    ${_ehEditor() ? `<div style="margin-top:8px;display:flex;gap:6px">
      <button onclick="abrirModalEditar('${p.id}')" style="font-size:11px;padding:3px 10px;border:1px solid var(--borda-forte);border-radius:6px;cursor:pointer;background:var(--branco)">✏ Editar</button>
      <button onclick="excluirPonto('${p.id}')" style="font-size:11px;padding:3px 10px;border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:6px;cursor:pointer;background:var(--branco);color:var(--erro)">🗑</button>
    </div>` : ''}
  </div>`;
}

function _videoEmbedUrl(url){
  if(!url) return null;
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if(yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vi = url.match(/vimeo\.com\/(\d+)/);
  if(vi) return `https://player.vimeo.com/video/${vi[1]}`;
  return null;
}

function _pararCarTimer(){
  if(_geoCarTimer){ clearInterval(_geoCarTimer); _geoCarTimer = null; }
}
function _iniciarCarTimer(){
  _pararCarTimer();
  if(_geoCarAtual.fotos.length <= 1) return;
  _geoCarTimer = setInterval(() => _geoCarNav(1, true), 2000);
}

function _htmlCarrosselPopup(fotos){
  if(!fotos || !fotos.length) return '';
  const multi = fotos.length > 1;
  return `<div style="position:relative;margin-bottom:8px;border-radius:6px;overflow:hidden;background:#000;height:130px"
    onmouseenter="_pararCarTimer()" onmouseleave="_iniciarCarTimer()">
    <img id="geo-car-img" src="${esc(fotos[0])}"
         style="width:100%;height:130px;object-fit:cover;display:block;cursor:zoom-in;transition:opacity .3s"
         onclick="abrirFotoModal(document.getElementById('geo-car-img').src)" title="Ver em tela cheia">
    ${multi ? `
    <button onclick="_geoCarNav(-1)" style="position:absolute;left:4px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,.55);color:#fff;border:none;border-radius:50%;width:24px;height:24px;font-size:15px;line-height:1;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center">‹</button>
    <button onclick="_geoCarNav(1)"  style="position:absolute;right:4px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,.55);color:#fff;border:none;border-radius:50%;width:24px;height:24px;font-size:15px;line-height:1;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center">›</button>
    <div id="geo-car-counter" style="position:absolute;bottom:5px;right:7px;background:rgba(0,0,0,.5);color:#fff;font-size:10px;font-weight:600;padding:2px 7px;border-radius:99px">1/${fotos.length}</div>
    ` : ''}
  </div>`;
}

function _geoCarNav(dir, auto = false){
  const n = _geoCarAtual.fotos.length;
  if(!n) return;
  _geoCarAtual.idx = (_geoCarAtual.idx + dir + n) % n;
  const url     = _geoCarAtual.fotos[_geoCarAtual.idx];
  const img     = document.getElementById('geo-car-img');
  const counter = document.getElementById('geo-car-counter');
  if(img)     img.src = url;
  if(counter) counter.textContent = `${_geoCarAtual.idx + 1}/${n}`;
  // Navegação manual reinicia o timer; automática não (evita sobreposição)
  if(!auto) _iniciarCarTimer();
}

function _popupGeometria(nome, pts, tipo){
  const p0 = pts[0];
  const cor = corIcone(p0);
  const dt = p0.data_implantacao ? new Date(p0.data_implantacao+'T12:00').toLocaleDateString('pt-BR') : '—';
  const latlngs = pts.map(p => [p.lat, p.lng]);
  const medida = tipo === 'poligono'
    ? `<div class="pp-linha"><strong>Área:</strong>${_formatarArea(_calcularArea(latlngs))}</div>`
    : `<div class="pp-linha"><strong>Distância:</strong>${_formatarDistancia(_calcularDistancia(latlngs))}</div>`;

  // Vídeo e pontos de interesse (trilha)
  let btnVideo = '', badgesPE = '';
  if(tipo === 'trilha'){
    const meta = trilhaMetadata[nome];
    if(meta?.video_url){
      btnVideo = `<button onclick="abrirVideoModal('${esc(meta.video_url)}')"
        style="width:100%;margin:6px 0 4px;padding:7px 12px;background:#1e3a5f;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px">
        ▶ Assistir vídeo da trilha
      </button>`;
    }
    const especiais = pts.filter(p => p.ponto_especial && PONTOS_ESPECIAIS[p.ponto_especial]);
    if(especiais.length){
      badgesPE = `<div style="margin-top:8px;border-top:1px solid var(--borda);padding-top:7px">
        <div style="font-size:9px;font-weight:700;color:var(--cinza-500);text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px">Pontos de interesse</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px">`;
      especiais.forEach(p => {
        const pe = PONTOS_ESPECIAIS[p.ponto_especial];
        badgesPE += `<span class="pe-badge" style="background:${pe.cor}22;border:1px solid ${pe.cor}55;color:${pe.cor}">${pe.emoji} ${pe.label}</span>`;
      });
      badgesPE += `</div></div>`;
    }
  }

  const fotos = geometriaFotos[tipo + ':' + nome] || [];
  _geoCarAtual = { fotos, idx: 0 };
  setTimeout(_iniciarCarTimer, 80);

  return `<div class="mapa-popup">
    ${_htmlCarrosselPopup(fotos)}
    <h4>${esc(nome)}</h4>
    ${p0.tipo_atividade?`<div style="margin-bottom:5px"><span style="background:${cor}22;color:${cor};font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid ${cor}55">${esc(p0.tipo_atividade)}</span></div>`:''}
    ${btnVideo}
    <div class="pp-linha"><strong>APA:</strong>${esc(p0.apa)}</div>
    ${p0.responsavel?`<div class="pp-linha"><strong>Responsável:</strong>${esc(p0.responsavel)}</div>`:''}
    <div class="pp-linha"><strong>Implantação:</strong>${dt}</div>
    ${medida}
    <div class="pp-linha"><strong>${tipo==='poligono'?'Vértices':'Pontos'}:</strong>${pts.length}</div>
    ${p0.observacao?`<div class="pp-linha"><strong>Obs.:</strong>${esc(p0.observacao)}</div>`:''}
    ${_htmlOdsKm(p0.tipo_atividade)}
    ${badgesPE}
    ${_ehEditor() ? `<div style="margin-top:8px;display:flex;gap:6px">
      <button onclick="abrirModalEditarGeometria('${esc(nome)}','${tipo}')" style="font-size:11px;padding:3px 10px;border:1px solid var(--borda-forte);border-radius:6px;cursor:pointer;background:var(--branco)">✏ Editar</button>
      <button onclick="excluirGeometria('${esc(nome)}','${tipo}')" style="font-size:11px;padding:3px 10px;border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:6px;cursor:pointer;background:var(--branco);color:var(--erro)">🗑</button>
    </div>` : ''}
  </div>`;
}

function renderizarLista(){
  const el=document.getElementById('lista-pontos'), ct=document.getElementById('lista-count');
  if(!el) return;
  const vis = pontos.filter(pontoVisivel);

  // Deduplicar: pontos individuais + um item por geometry_group
  const itens = [];
  const gruposVistos = new Set();
  vis.forEach(p => {
    const tipo = p.geometry_type || 'ponto';
    if(tipo === 'ponto'){
      itens.push({ tipo, p, id: p.id });
    } else {
      const key = tipo + ':' + p.geometry_group;
      if(!gruposVistos.has(key)){ gruposVistos.add(key); itens.push({ tipo, p, group: p.geometry_group }); }
    }
  });

  if(ct) ct.textContent = itens.length;
  if(!itens.length){ el.innerHTML=`<div style="padding:14px;text-align:center;font-size:12px;color:var(--cinza-400)">Nenhum ponto visível.</div>`; return; }

  el.innerHTML = itens.map(item => {
    const { p, tipo } = item;
    const cor = corIcone(p);
    const dt = p.data_implantacao ? new Date(p.data_implantacao+'T12:00').toLocaleDateString('pt-BR') : '';
    const tipoLabel = tipo === 'poligono' ? 'Polígono' : tipo === 'trilha' ? 'Trilha' : null;
    const onclick = tipo === 'ponto'
      ? `focarPonto('${p.id}')`
      : `focarGeometria('${esc(item.group)}','${tipo}')`;
    return `<div class="ponto-item" onclick="${onclick}">
      <span class="ponto-dot" style="background:${cor}"></span>
      <div style="flex:1;min-width:0">
        <div class="ponto-nome">${esc(p.nome_local)}</div>
        <div class="ponto-sub">${tipoLabel?tipoLabel+' · ':''}${esc(p.tipo_atividade||p.apa)}${dt?' · '+dt:''}</div>
      </div>
    </div>`;
  }).join('');
}

function focarGeometria(group, tipo){
  const pts = pontos.filter(p => p.geometry_group === group && p.geometry_type === tipo);
  if(!pts.length) return;
  const bounds = L.latLngBounds(pts.map(p => [p.lat, p.lng]));
  mapaL.fitBounds(bounds, {padding:[40,40], maxZoom:17});
}

function focarPonto(id){
  const p=pontos.find(x=>x.id===id); if(!p) return;
  mapaL.setView([p.lat,p.lng],17);
  const layer=pontosLayer.find(m=>m.pontoId===id);
  if(layer) clusters.zoomToShowLayer(layer,()=>layer.openPopup());
}

function _renderTiposHtml(){
  const ehAdmin = appState.perfil === 'super_admin';
  if(matrizVisiveis.length === 0)
    return `<div style="font-size:11px;color:var(--cinza-400);padding:4px 0">${ehAdmin?'Nenhum tipo configurado. Clique em ⚙ para configurar.':'Nenhum tipo configurado.'}</div>`;
  const todosMarcados = [...Object.keys(tipoCores)].every(t => filtrosTipo.has(t));
  return `<div style="display:flex;justify-content:flex-end;margin-bottom:4px">
    <button onclick="toggleTodosTipos()" id="btn-todos-tipos" style="font-size:10px;color:var(--cinza-500);background:none;border:none;cursor:pointer;padding:0;text-decoration:underline;text-underline-offset:2px">${todosMarcados?'Desmarcar todos':'Marcar todos'}</button>
  </div>`
  + matrizVisiveis.map(item => {
      const tipo = item.produto_titulo||'';
      const cor = item.cor || '#9ca3af';
      const emoji = item.emoji || '';
      const marcado = filtrosTipo.has(tipo);
      const meta = item.meta_numerica?`meta ${item.meta_numerica} ${item.unidade||''}`.trim():'';
      const sub = [item.produto_codigo, tipo, meta].filter(Boolean).join(' · ');
      const dot = emoji
        ? `<span style="width:18px;height:18px;border-radius:50%;background:${cor};display:inline-flex;align-items:center;justify-content:center;font-size:11px;flex-shrink:0;margin-top:1px">${emoji}</span>`
        : `<span class="filtro-dot" style="background:${cor}"></span>`;
      return `<div class="filtro-item">
        <input type="checkbox" ${marcado?'checked':''} data-tipo="${esc(tipo)}" onchange="toggleFiltroTipo(this)">
        ${dot}
        <span style="flex:1;line-height:1.3">${esc(item.indicador||tipo)}<span style="display:block;font-size:9px;color:var(--cinza-400)">${esc(sub)}</span></span>
        ${ehAdmin?`<button onclick="event.stopPropagation();abrirModalEditarTipo('${item.id}')" title="Editar ícone e cor" style="font-size:11px;padding:1px 5px;border:1px solid var(--borda);border-radius:4px;background:var(--branco);cursor:pointer;flex-shrink:0;color:var(--cinza-500);margin-top:1px">✏</button>`:''}
      </div>`;
    }).join('');
}

function toggleTodosTipos(){
  const tipos = Object.keys(tipoCores);
  const todosMarcados = tipos.every(t => filtrosTipo.has(t));
  if(todosMarcados){ tipos.forEach(t => filtrosTipo.delete(t)); }
  else { tipos.forEach(t => filtrosTipo.add(t)); }
  const bloco = document.getElementById('bloco-tipos');
  if(bloco) bloco.innerHTML = _renderTiposHtml();
  renderizarMarcadores(); renderizarLista();
}

function toggleFiltroAPA(el){
  const apa = el.dataset.apa;
  if(el.checked) filtrosAPA.add(apa); else filtrosAPA.delete(apa);
  renderizarMarcadores(); renderizarLista();
}

function toggleFiltroTipo(el){
  const tipo = el.dataset.tipo;
  if(el.checked) filtrosTipo.add(tipo); else filtrosTipo.delete(tipo);
  renderizarMarcadores(); renderizarLista();
}

// ── Lightbox de foto ──────────────────────────────────────────────────────
function _syncFotoModalNav(){
  const n     = _geoCarAtual.fotos.length;
  const multi = n > 1;
  const prev    = document.getElementById('modal-foto-prev');
  const next    = document.getElementById('modal-foto-next');
  const counter = document.getElementById('modal-foto-counter');
  if(prev)    prev.style.display    = multi ? 'flex' : 'none';
  if(next)    next.style.display    = multi ? 'flex' : 'none';
  if(counter){ counter.style.display = multi ? 'block' : 'none';
               counter.textContent   = `${_geoCarAtual.idx + 1} / ${n}`; }
}

function abrirFotoModal(url){
  const idx = _geoCarAtual.fotos.indexOf(url);
  if(idx >= 0) _geoCarAtual.idx = idx;
  document.getElementById('modal-foto-img').src = url;
  _syncFotoModalNav();
  _pararCarTimer();
  document.getElementById('modal-foto').classList.add('aberto');
}

function fecharFotoModal(){
  document.getElementById('modal-foto').classList.remove('aberto');
  document.getElementById('modal-foto-img').src = '';
  if(document.getElementById('geo-car-img')) _iniciarCarTimer();
}

function _fotoModalNav(dir){
  const n = _geoCarAtual.fotos.length;
  if(!n) return;
  _geoCarAtual.idx = (_geoCarAtual.idx + dir + n) % n;
  const url = _geoCarAtual.fotos[_geoCarAtual.idx];
  document.getElementById('modal-foto-img').src = url;
  // sincroniza o mini-carrossel do popup se estiver visível
  const carImg     = document.getElementById('geo-car-img');
  const carCounter = document.getElementById('geo-car-counter');
  if(carImg)     carImg.src = url;
  if(carCounter) carCounter.textContent = `${_geoCarAtual.idx + 1}/${n}`;
  _syncFotoModalNav();
}

// Teclado: ← → Esc no lightbox
document.addEventListener('keydown', e => {
  if(!document.getElementById('modal-foto')?.classList.contains('aberto')) return;
  if(e.key === 'ArrowLeft')  { e.preventDefault(); _fotoModalNav(-1); }
  if(e.key === 'ArrowRight') { e.preventDefault(); _fotoModalNav(1);  }
  if(e.key === 'Escape')     { fecharFotoModal(); }
});

// ── Modal: Vídeo em tela cheia ────────────────────────────────────────────
function abrirVideoModal(url){
  const embed = _videoEmbedUrl(url);
  const iframe = document.getElementById('modal-video-iframe');
  const link   = document.getElementById('modal-video-link');
  if(embed){
    iframe.src = embed + (embed.includes('?') ? '&' : '?') + 'autoplay=1';
    iframe.style.display = 'block';
  } else {
    iframe.src = '';
    iframe.style.display = 'none';
  }
  link.href = url;
  link.style.display = 'block';
  document.getElementById('modal-video').classList.add('aberto');
}

function fecharVideoModal(){
  document.getElementById('modal-video-iframe').src = '';
  document.getElementById('modal-video').classList.remove('aberto');
}

// Fechar ao clicar no fundo escuro
document.addEventListener('click', e => {
  const mv = document.getElementById('modal-video');
  if(mv && e.target === mv) fecharVideoModal();
});

// ── Modal: Detalhes do ponto especial (foto + vídeo) ─────────────────────
let _peEditandoIdx = null;
let _peFotoArquivo = null;

function abrirModalPeDetalhes(idx){
  _peEditandoIdx = idx;
  _peFotoArquivo = null;
  const p = _geoEditando.pts[idx];
  const pe = PONTOS_ESPECIAIS[p.ponto_especial] || {};

  document.getElementById('modal-pe-titulo').textContent =
    (pe.emoji ? pe.emoji + ' ' : '') + (pe.label || 'Detalhes do ponto');
  document.getElementById('pe-foto-url').value   = p.foto_url   || '';
  document.getElementById('pe-video-url').value  = p.video_url  || '';
  document.getElementById('pe-observacao').value = p.observacao || '';
  document.getElementById('pe-foto-status').textContent = '';
  atualizarPreviaPe();
  document.getElementById('modal-pe-detalhes').style.display = 'flex';
}

function fecharModalPeDetalhes(){
  document.getElementById('modal-pe-detalhes').style.display = 'none';
  _peEditandoIdx = null; _peFotoArquivo = null;
}

function atualizarPreviaPe(){
  const url = document.getElementById('pe-foto-url').value.trim();
  const wrap = document.getElementById('pe-foto-preview-wrap');
  const img  = document.getElementById('pe-foto-preview-img');
  if(url){ img.src = url; wrap.style.display = 'block'; }
  else    { wrap.style.display = 'none'; }
}

function uploadFotoPe(input){
  const file = input.files[0];
  if(!file) return;
  _peFotoArquivo = file;
  const url = URL.createObjectURL(file);
  document.getElementById('pe-foto-url').value = '';
  const wrap = document.getElementById('pe-foto-preview-wrap');
  const img  = document.getElementById('pe-foto-preview-img');
  img.src = url; wrap.style.display = 'block';
  document.getElementById('pe-foto-status').textContent = `📎 ${file.name} — será enviado ao salvar`;
}

async function salvarPeDetalhes(){
  if(_peEditandoIdx === null) return;
  const btn = document.querySelector('#modal-pe-detalhes .btn-primary');
  btn.disabled = true; btn.textContent = 'Salvando…';

  let foto_url = document.getElementById('pe-foto-url').value.trim() || null;

  if(_peFotoArquivo){
    const ext  = _peFotoArquivo.name.split('.').pop();
    const path = `pontos/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { error: upErr } = await db.storage.from('pontos-mapa').upload(path, _peFotoArquivo, { upsert: true });
    if(upErr){ alert('Erro no upload da foto: ' + upErr.message); btn.disabled=false; btn.textContent='OK'; return; }
    const { data: urlData } = db.storage.from('pontos-mapa').getPublicUrl(path);
    foto_url = urlData.publicUrl;
  }

  const pt = _geoEditando.pts[_peEditandoIdx];
  pt.foto_url   = foto_url;
  pt.video_url  = document.getElementById('pe-video-url').value.trim()  || null;
  pt.observacao = document.getElementById('pe-observacao').value.trim()  || null;

  btn.disabled = false; btn.textContent = 'OK';
  fecharModalPeDetalhes();
  abaGeometria('vertices'); // re-render para refletir que o ponto tem foto/vídeo
}

// ── Modal: Editar ícone e cor do tipo de entrega ──────────────────────────
let _tipoEditando = null;
let _tipoEmojiSel = null;

function abrirModalEditarTipo(id){
  const item = matrizItens.find(i => i.id === id);
  if(!item) return;
  _tipoEditando = id;
  const corAtual = item.cor || '#16a34a';
  _tipoEmojiSel = item.emoji || null;

  const nome = item.indicador || item.produto_titulo || '';
  document.getElementById('modal-tipo-titulo').textContent = 'Editar: ' + nome;
  document.getElementById('tipo-preview-nome').textContent = nome;
  document.getElementById('tipo-cor-picker').value = corAtual;
  document.getElementById('tipo-cor-texto').value = corAtual;
  document.getElementById('tipo-emoji-atual').value = _tipoEmojiSel || '';

  // Grade de emojis
  document.getElementById('emoji-grid-container').innerHTML = EMOJIS_EDITAVEIS.map(e =>
    `<button class="emoji-btn${_tipoEmojiSel===e?' sel':''}" onclick="selecionarEmoji('${e}')">${e}</button>`
  ).join('');

  atualizarPreviewTipo();
  document.getElementById('modal-editar-tipo').style.display = 'flex';
}

function fecharModalEditarTipo(){
  document.getElementById('modal-editar-tipo').style.display = 'none';
  _tipoEditando = null; _tipoEmojiSel = null;
}

function selecionarEmoji(e){
  _tipoEmojiSel = e;
  document.getElementById('tipo-emoji-atual').value = e;
  document.querySelectorAll('#emoji-grid-container .emoji-btn').forEach(b =>
    b.classList.toggle('sel', b.textContent.trim() === e)
  );
  atualizarPreviewTipo();
}

function sincronizarCorTipo(val){
  if(/^#[0-9a-fA-F]{6}$/.test(val)){
    document.getElementById('tipo-cor-picker').value = val;
    atualizarPreviewTipo();
  }
}

function atualizarPreviewTipo(){
  const cor = document.getElementById('tipo-cor-picker').value;
  document.getElementById('tipo-cor-texto').value = cor;
  const prev = document.getElementById('tipo-preview-icone');
  prev.style.background = cor;
  prev.textContent = _tipoEmojiSel || '?';
}

async function salvarIconeTipo(){
  if(!_tipoEditando) return;
  const cor   = document.getElementById('tipo-cor-picker').value;
  const emoji = _tipoEmojiSel || null;
  const btn   = document.getElementById('btn-salvar-tipo');
  btn.disabled = true; btn.textContent = 'Salvando…';

  const { error } = await db.from('matriz_itens').update({ cor, emoji }).eq('id', _tipoEditando);
  if(error){ alert('Erro: '+error.message); btn.disabled=false; btn.textContent='Salvar'; return; }

  // Atualizar estado local apenas do indicador editado
  const itemLocal = matrizItens.find(i => i.id === _tipoEditando);
  if(itemLocal){ itemLocal.cor = cor; itemLocal.emoji = emoji; }
  matrizVisiveis = matrizItens.filter(i => i.visivel_no_mapa);
  _recalcularTipoCoresIcones();

  btn.disabled = false; btn.textContent = 'Salvar';
  fecharModalEditarTipo();

  const bloco = document.getElementById('bloco-tipos');
  if(bloco) bloco.innerHTML = _renderTiposHtml();
  renderizarMarcadores();
}

// ── Modal Admin: configurar tipos visíveis ────────────────────────────────
function abrirModalAdminFiltros(){
  document.getElementById('modal-admin-filtros').style.display='flex';
  renderAdminFiltrosList();
}
function fecharModalAdminFiltros(){ document.getElementById('modal-admin-filtros').style.display='none'; }

function renderAdminFiltrosList(){
  const el = document.getElementById('admin-filtros-lista');
  if(!el) return;
  if(!matrizItens.length){ el.innerHTML='<div style="padding:20px;text-align:center;font-size:12px;color:var(--cinza-400)">Nenhum item na matriz.</div>'; return; }

  // Agrupar por resultado
  const porResultado = {};
  matrizItens.forEach(i => {
    const key = 'Resultado '+i.resultado;
    if(!porResultado[key]) porResultado[key] = [];
    porResultado[key].push(i);
  });

  let html = '';
  Object.entries(porResultado).forEach(([res, itens]) => {
    html += `<div class="admin-resultado-label">${esc(res)}</div>`;
    itens.forEach(i => {
      const meta = i.meta_numerica ? `meta ${i.meta_numerica} ${i.unidade||''}`.trim() : '';
      html += `<div class="admin-item">
        <input type="checkbox" id="adm-${i.id}" data-id="${i.id}" ${i.visivel_no_mapa?'checked':''}>
        <div style="flex:1;min-width:0">
          <div class="admin-item-nome">${esc(i.indicador||i.produto_titulo||'Sem título')}</div>
          <div class="admin-item-sub">${esc([i.produto_codigo, i.produto_titulo].filter(Boolean).join(' · '))}${meta?' · '+meta:''}</div>
        </div>
      </div>`;
    });
  });
  el.innerHTML = html;
}

async function salvarAdminFiltros(){
  const checkboxes = document.querySelectorAll('#admin-filtros-lista input[type=checkbox][data-id]');
  const btn = document.getElementById('btn-salvar-admin-filtros');
  btn.disabled = true; btn.textContent = 'Salvando…';

  // Atualizar em batch: separar marcados e desmarcados
  const marcados = [], desmarcados = [];
  checkboxes.forEach(cb => {
    if(cb.checked) marcados.push(cb.dataset.id); else desmarcados.push(cb.dataset.id);
  });

  let erro = null;
  if(marcados.length){
    const r = await db.from('matriz_itens').update({visivel_no_mapa:true}).in('id', marcados);
    if(r.error) erro = r.error;
  }
  if(!erro && desmarcados.length){
    const r = await db.from('matriz_itens').update({visivel_no_mapa:false}).in('id', desmarcados);
    if(r.error) erro = r.error;
  }

  btn.disabled = false; btn.textContent = 'Salvar configuração';
  if(erro){ alert('Erro ao salvar: '+erro.message); return; }

  // Recarregar dados locais e remontar filtros
  const matrizData = await db.from('matriz_itens')
    .select('id,resultado,produto_codigo,produto_titulo,indicador,meta_numerica,unidade,visivel_no_mapa,ods,metas_km,cor,emoji')
    .eq('ativo', true).order('produto_codigo');
  matrizItens = matrizData.data || [];
  matrizVisiveis = matrizItens.filter(i => i.visivel_no_mapa);
  matrizByTipo = _buildMatrizByTipo(matrizItens);
  _recalcularTipoCoresIcones();

  fecharModalAdminFiltros();

  // Re-renderizar o bloco de tipos sem recarregar a página
  const bloco = document.getElementById('bloco-tipos');
  if(bloco) bloco.innerHTML = _renderTiposHtml();

  renderizarMarcadores(); renderizarLista();
}

// ── Modal: Novo/Editar ponto ──────────────────────────────────────────────
let editandoId = null;

function htmlFormPonto(p={}){
  // Agrupar itens visíveis por produto_titulo (igual ao modal de configuração)
  const porTipo = {};
  matrizVisiveis.forEach(i => {
    if(!i.produto_titulo) return;
    if(!porTipo[i.produto_titulo]) porTipo[i.produto_titulo] = [];
    porTipo[i.produto_titulo].push(i);
  });
  const tipoOptions = Object.keys(porTipo).length
    ? Object.entries(porTipo).map(([titulo, itens]) => {
        const opts = itens.map(i =>
          `<option value="${esc(titulo)}" ${p.tipo_atividade===titulo?'selected':''}>${esc(i.indicador||titulo)}</option>`
        ).join('');
        return `<optgroup label="${esc(titulo)}">${opts}</optgroup>`;
      }).join('')
    : '';
  const temTipoConhecido = p.tipo_atividade && porTipo[p.tipo_atividade];

  return `
  <div class="form-row">
    <div class="form-group full">
      <label>Nome do local *</label>
      <input id="f-nome" type="text" value="${esc(p.nome_local||'')}" placeholder="Ex: Unidade Produtiva — Comunidade Boa Vista">
    </div>
    <div class="form-group">
      <label>APA *</label>
      <select id="f-apa">
        <option value="">Selecione…</option>
        ${Object.keys(APA_CONFIG).map(a=>`<option value="${esc(a)}" ${p.apa===a?'selected':''}>${esc(a)}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Tipo de entrega</label>
      <select id="f-tipo" onchange="onChangeTipo(this)">
        <option value="">Selecione…</option>
        ${tipoOptions}
        <option value="__outro" ${!temTipoConhecido?'selected':''}>Outro (digitar)</option>
      </select>
    </div>
    <div class="form-group" id="g-tipo-livre" style="${temTipoConhecido?'display:none':''}">
      <label>Tipo (livre)</label>
      <input id="f-tipo-livre" type="text" value="${temTipoConhecido?'':(esc(p.tipo_atividade||''))}" placeholder="Descreva o tipo">
    </div>
    <div class="form-group">
      <label>Responsável</label>
      <input id="f-resp" type="text" value="${esc(p.responsavel||'')}" placeholder="Nome">
    </div>
    <div class="form-group">
      <label>Data de implantação</label>
      <input id="f-data" type="date" value="${p.data_implantacao||''}">
    </div>
  </div>
  <div>
    <label style="font-size:11px;font-weight:600;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:6px">Localização *</label>
    <div class="geo-row">
      <div class="form-group"><label>Latitude</label><input id="f-lat" type="number" step="any" value="${p.lat||''}" placeholder="-9.9748"></div>
      <div class="form-group"><label>Longitude</label><input id="f-lng" type="number" step="any" value="${p.lng||''}" placeholder="-67.8072"></div>
      <button class="btn-geo" onclick="usarGeolocalizacao()">${mpIc('pin')}GPS</button>
    </div>
  </div>
  <div class="form-group">
    <label>Foto</label>
    <div class="foto-upload-area" id="foto-area"
      onclick="document.getElementById('f-foto').click()"
      ondragover="event.preventDefault();this.classList.add('drag')"
      ondragleave="this.classList.remove('drag')"
      ondrop="onFotoDrop(event)">
      <div class="ico">${mpIc('camera')}</div>
      <p>${p.foto_url?'Substituir foto':'Clique ou arraste para adicionar foto'}</p>
      ${p.foto_url?`<img id="foto-preview" class="foto-preview" src="${esc(p.foto_url)}" style="display:block">`:`<img id="foto-preview" class="foto-preview">`}
    </div>
    <input type="file" id="f-foto" accept="image/*" style="display:none" onchange="previewFoto(this)">
  </div>
  <div class="form-group">
    <label>Observação</label>
    <textarea id="f-obs" placeholder="Informações adicionais…">${esc(p.observacao||'')}</textarea>
  </div>`;
}

function abrirModalNovo(){ editandoId=null; document.getElementById('modal-ponto-titulo').textContent='Adicionar ponto'; document.getElementById('modal-ponto-body').innerHTML=htmlFormPonto(); document.getElementById('modal-ponto').style.display='flex'; }
function abrirModalEditar(id){ const p=pontos.find(x=>x.id===id); if(!p) return; editandoId=id; document.getElementById('modal-ponto-titulo').textContent='Editar ponto'; document.getElementById('modal-ponto-body').innerHTML=htmlFormPonto(p); document.getElementById('modal-ponto').style.display='flex'; }
function fecharModalPonto(){ document.getElementById('modal-ponto').style.display='none'; editandoId=null; fotoArquivo=null; }
function onChangeTipo(sel){ const livre=document.getElementById('g-tipo-livre'); if(livre) livre.style.display=sel.value==='__outro'?'':'none'; }
function usarGeolocalizacao(){ if(!navigator.geolocation){alert('Não suportado.');return;} navigator.geolocation.getCurrentPosition(pos=>{document.getElementById('f-lat').value=pos.coords.latitude.toFixed(6);document.getElementById('f-lng').value=pos.coords.longitude.toFixed(6);},()=>alert('Sem permissão.')); }

let fotoArquivo=null;
function previewFoto(input){ const f=input.files[0];if(!f)return;fotoArquivo=f;const img=document.getElementById('foto-preview');img.src=URL.createObjectURL(f);img.style.display='block'; }
function onFotoDrop(e){ e.preventDefault();document.getElementById('foto-area').classList.remove('drag');const f=e.dataTransfer.files[0];if(!f||!f.type.startsWith('image/'))return;fotoArquivo=f;const img=document.getElementById('foto-preview');img.src=URL.createObjectURL(f);img.style.display='block'; }

async function salvarPonto(){
  const nome = document.getElementById('f-nome').value.trim();
  const apa  = document.getElementById('f-apa').value;
  const lat  = parseFloat(document.getElementById('f-lat').value);
  const lng  = parseFloat(document.getElementById('f-lng').value);
  const tipoSel = document.getElementById('f-tipo').value;
  const tipo = tipoSel==='__outro' ? (document.getElementById('f-tipo-livre')?.value.trim()||null) : (tipoSel||null);
  if(!nome||!apa||isNaN(lat)||isNaN(lng)){ alert('Preencha Nome, APA, Latitude e Longitude.'); return; }

  const acao = editandoId ? 'editar' : 'criar';
  const desc = acao==='editar'
    ? `<strong>Editar ponto</strong><br><span style="color:var(--cinza-600)">${esc(nome)}</span>`
    : `<strong>Criar ponto</strong><br><span style="color:var(--cinza-600)">${esc(nome)}</span>`;

  _confirmarComSenha(desc, async (confirmacao) => {
    const btn = document.getElementById('btn-salvar-ponto');
    if(btn){ btn.disabled=true; btn.textContent='Salvando…'; }
    let foto_url  = editandoId ? (pontos.find(p=>p.id===editandoId)?.foto_url ||null) : null;
    let foto_nome = editandoId ? (pontos.find(p=>p.id===editandoId)?.foto_nome||null) : null;
    if(fotoArquivo){
      const ext  = fotoArquivo.name.split('.').pop();
      const path = `pontos/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const {error:upErr} = await db.storage.from('pontos-mapa').upload(path, fotoArquivo, {upsert:true});
      if(upErr){ alert('Erro foto: '+upErr.message); if(btn){btn.disabled=false;btn.textContent='Salvar';} return; }
      const {data:urlData} = db.storage.from('pontos-mapa').getPublicUrl(path);
      foto_url = urlData.publicUrl; foto_nome = fotoArquivo.name;
    }
    const payload = {
      nome_local: nome, apa, tipo_atividade: tipo,
      responsavel:      document.getElementById('f-resp').value.trim()||null,
      data_implantacao: document.getElementById('f-data').value||null,
      lat, lng, foto_url, foto_nome,
      observacao: document.getElementById('f-obs').value.trim()||null,
    };
    // Grava e registra no banco, numa transação (fn_mapa_ponto_salvar consome a confirmação da senha)
    const { error: err } = await db.rpc('fn_mapa_ponto_salvar', { p_conf: confirmacao, p_id: editandoId || null, p_dados: payload });
    if(btn){ btn.disabled=false; btn.textContent='Salvar'; }
    if(err){ alert('Erro: ' + _mapaErroTexto(err)); return; }
    fecharModalPonto();
    await carregarPontos();
  }, acao);
}

async function excluirPonto(id){
  const ponto = pontos.find(p=>p.id===id) || { id };
  const desc = `<strong>Excluir ponto</strong><br><span style="color:var(--cinza-600)">${esc(ponto.nome_local||id)}</span>`;
  _confirmarComSenha(desc, async (confirmacao) => {
    const { error: e1 } = await db.rpc('fn_mapa_ponto_excluir', { p_conf: confirmacao, p_id: id });
    if(e1 && !_semFuncao(e1)){ alert('Erro: ' + _mapaErroTexto(e1)); return; }
    if(e1){ // caminho antigo, até a parte B da migração ser colada no SQL Editor
      const {error} = await db.from('produto_pontos_mapa').delete().eq('id', id);
      if(error){ alert('Erro: '+error.message); return; }
      await _gravarLog('excluir', { ...ponto, geometry_type: 'ponto' }, null);
    }
    await carregarPontos();
  }, 'excluir');
}

// ── Edição de polígonos e trilhas ─────────────────────────────────────────
let _geoEditando = null;
let _geoFotos = []; // [{url, file}] — fotos existentes ou novas aguardando upload

async function abrirModalEditarGeometria(group, tipo){
  const pts = pontos
    .filter(p => p.geometry_group === group && p.geometry_type === tipo)
    .sort((a,b) => (a.geometry_order||0)-(b.geometry_order||0));
  if(!pts.length) return;
  _geoEditando = { group, tipo, pts: pts.map(p=>({...p})), abaAtiva:'dados' };
  _geoFotos = [];
  const { data: fotosData } = await db.from('geometria_fotos')
    .select('foto_url, ordem')
    .eq('geometry_group', group)
    .eq('geometry_type', tipo)
    .order('ordem');
  if(fotosData) _geoFotos = fotosData.map(f => ({ url: f.foto_url, file: null }));
  document.getElementById('modal-geo-titulo').textContent = tipo === 'poligono' ? 'Editar polígono' : 'Editar trilha / caminho';
  abaGeometria('dados');
  document.getElementById('modal-geometria').style.display = 'flex';
}

function fecharModalGeometria(){
  document.getElementById('modal-geometria').style.display = 'none';
  _geoEditando = null;
  _geoFotos = [];
}

function abaGeometria(aba){
  if(!_geoEditando) return;
  _geoEditando.abaAtiva = aba;
  document.querySelectorAll('.geo-tab').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
  document.getElementById('modal-geo-body').innerHTML =
    aba === 'dados'    ? _htmlGeoFormDados(_geoEditando.pts[0]) :
    aba === 'fotos'    ? _htmlGeoFotos() :
    _htmlGeoVertices();
}

function _htmlGeoFormDados(p){
  const porTipo = {};
  matrizVisiveis.forEach(i => {
    if(!i.produto_titulo) return;
    if(!porTipo[i.produto_titulo]) porTipo[i.produto_titulo] = [];
    porTipo[i.produto_titulo].push(i);
  });
  const tipoOptions = Object.keys(porTipo).length
    ? Object.entries(porTipo).map(([titulo, itens]) =>
        `<optgroup label="${esc(titulo)}">${itens.map(i =>
          `<option value="${esc(titulo)}" ${p.tipo_atividade===titulo?'selected':''}>${esc(i.indicador||titulo)}</option>`
        ).join('')}</optgroup>`).join('')
    : '';
  const temTipoConhecido = p.tipo_atividade && porTipo[p.tipo_atividade];
  return `<div class="form-row">
    <div class="form-group full"><label>Nome *</label>
      <input id="fg-nome" type="text" value="${esc(p.nome_local||'')}"></div>
    <div class="form-group"><label>APA *</label>
      <select id="fg-apa">${Object.keys(APA_CONFIG).map(a=>`<option value="${esc(a)}" ${p.apa===a?'selected':''}>${esc(a)}</option>`).join('')}</select></div>
    <div class="form-group"><label>Tipo de entrega</label>
      <select id="fg-tipo" onchange="onChangeTipo(this)">
        <option value="">Selecione…</option>${tipoOptions}
        <option value="__outro" ${!temTipoConhecido?'selected':''}>Outro (digitar)</option>
      </select></div>
    <div class="form-group" id="g-tipo-livre" style="${temTipoConhecido?'display:none':''}">
      <label>Tipo (livre)</label>
      <input id="fg-tipo-livre" type="text" value="${temTipoConhecido?'':(esc(p.tipo_atividade||''))}" placeholder="Descreva o tipo"></div>
    <div class="form-group"><label>Responsável</label>
      <input id="fg-resp" type="text" value="${esc(p.responsavel||'')}"></div>
    <div class="form-group"><label>Data de implantação</label>
      <input id="fg-data" type="date" value="${p.data_implantacao||''}"></div>
    <div class="form-group full"><label>Observação</label>
      <textarea id="fg-obs">${esc(p.observacao||'')}</textarea></div>
    ${_geoEditando?.tipo === 'trilha' ? `
    <div class="form-group full" style="border-top:1px solid var(--borda);padding-top:10px;margin-top:2px">
      <label>🎬 Vídeo da trilha (YouTube, Vimeo…)</label>
      <input id="fg-video" type="url" value="${esc(trilhaMetadata[_geoEditando?.group||'']?.video_url||'')}" placeholder="https://www.youtube.com/watch?v=...">
      <div style="font-size:10px;color:var(--cinza-400);margin-top:3px">Cole o link do YouTube, Vimeo ou outro serviço de vídeo. Ficará visível no popup da trilha.</div>
    </div>` : ''}
  </div>`;
}

function _htmlGeoFotos(){
  const MAX = 10;
  const items = _geoFotos.map((f, i) => {
    const src = f.file ? esc(URL.createObjectURL(f.file)) : esc(f.url);
    const clickUrl = f.file ? src : esc(f.url);
    return `<div class="geo-foto-item">
      <img src="${src}" onclick="abrirFotoModal('${clickUrl}')" title="Ver foto em tamanho maior">
      <button class="geo-foto-rm" onclick="_geoRemoverFoto(${i})" title="Remover foto">✕</button>
    </div>`;
  }).join('');
  const podAdicionar = _geoFotos.length < MAX;
  const addBtn = podAdicionar ? `
    <label class="geo-foto-add" for="geo-foto-input" title="Adicionar fotos (até ${MAX - _geoFotos.length} restantes)">
      <span style="font-size:22px">${mpIc('camera')}</span>
      <span>Adicionar</span>
    </label>
    <input type="file" id="geo-foto-input" accept="image/*" multiple style="display:none" onchange="_geoAdicionarFotos(this)">
  ` : '';
  const vazio = _geoFotos.length === 0
    ? `<p style="font-size:12px;color:var(--cinza-400);text-align:center;margin:24px 0 8px">Nenhuma foto adicionada ainda.</p>` : '';
  return `
    <div style="font-size:12px;color:var(--cinza-500);margin-bottom:8px">${_geoFotos.length} / ${MAX} fotos • JPG, PNG, WEBP</div>
    ${vazio}
    <div class="geo-foto-grid">${items}${addBtn}</div>
    <p style="font-size:11px;color:var(--cinza-400);margin-top:10px">As fotos são salvas ao clicar em <strong>Salvar</strong>.</p>
  `;
}

function _geoAdicionarFotos(input){
  const MAX = 10;
  Array.from(input.files || []).forEach(f => {
    if(_geoFotos.length >= MAX) return;
    if(!f.type.startsWith('image/')) return;
    _geoFotos.push({ url: null, file: f });
  });
  input.value = '';
  abaGeometria('fotos');
}

function _geoRemoverFoto(idx){
  _geoFotos.splice(idx, 1);
  abaGeometria('fotos');
}

function _htmlGeoVertices(){
  const { pts, tipo } = _geoEditando;
  const latlngs = pts.map(p => [p.lat, p.lng]);
  const minPts = tipo === 'poligono' ? 3 : 2;
  const ehTrilha = tipo === 'trilha';
  const medida = tipo === 'poligono'
    ? `Área: <strong>${_formatarArea(_calcularArea(latlngs))}</strong>`
    : `Distância: <strong>${_formatarDistancia(_calcularDistancia(latlngs))}</strong>`;
  const peOptions = Object.entries(PONTOS_ESPECIAIS)
    .map(([k,v]) => `<option value="${k}">${v.emoji} ${v.label}</option>`).join('');
  return `
  <div class="wds-geo-acoes"><button type="button" class="btn btn-outline" onclick="wdsEditarGeometria()">${mpIc('poligono')}Editar no mapa</button><span>Arraste os vértices no mapa, com encaixe nos desenhos vizinhos.</span></div>
  <div id="geo-medida" style="font-size:12px;color:var(--cinza-600);background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:7px 12px;margin-bottom:8px">${medida}</div>
  <div style="overflow-x:auto">
    <table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="background:var(--cinza-100)">
        <th style="padding:5px 8px;text-align:center;border-bottom:1px solid var(--borda);width:28px">#</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Latitude</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Longitude</th>
        ${ehTrilha?`<th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda);min-width:140px">Ponto especial</th>`:''}
        <th style="padding:5px 8px;border-bottom:1px solid var(--borda);width:84px"></th>
      </tr></thead>
      <tbody>${pts.map((p,i) => `<tr>
        <td style="padding:4px 8px;text-align:center;color:var(--cinza-400);font-size:11px">${i+1}</td>
        <td style="padding:3px 4px"><input type="number" step="any" value="${p.lat}" data-idx="${i}" data-campo="lat" onchange="_onVertexChange(this)" style="width:100%;font-size:12px;padding:3px 6px;border:1px solid var(--borda);border-radius:4px;font-family:monospace"></td>
        <td style="padding:3px 4px"><input type="number" step="any" value="${p.lng}" data-idx="${i}" data-campo="lng" onchange="_onVertexChange(this)" style="width:100%;font-size:12px;padding:3px 6px;border:1px solid var(--borda);border-radius:4px;font-family:monospace"></td>
        ${ehTrilha?`<td style="padding:3px 4px">
          <div style="display:flex;gap:3px;align-items:center">
            <select class="pe-select" data-idx="${i}" onchange="_onPontoEspecialChange(this)" style="flex:1">
              <option value="">— regular —</option>
              ${peOptions.replace(`value="${p.ponto_especial||''}"`,`value="${p.ponto_especial||''}" selected`)}
            </select>
            ${p.ponto_especial ? `<button onclick="abrirModalPeDetalhes(${i})" title="Foto e vídeo deste ponto"
              style="font-size:11px;padding:2px 5px;border:1px solid var(--verde-escuro);border-radius:3px;background:var(--sucesso-bg);color:var(--verde-escuro);cursor:pointer;flex-shrink:0;white-space:nowrap">
              ${p.foto_url||p.video_url ? mpIc('camera')+'✓' : mpIc('camera')}
            </button>` : ''}
          </div>
        </td>`:''}
        <td style="padding:3px 4px;white-space:nowrap;text-align:center">
          ${i>0?`<button onclick="_moverVertex(${i},-1)" title="Subir" style="font-size:10px;padding:2px 5px;border:1px solid var(--borda);border-radius:3px;background:var(--branco);cursor:pointer">↑</button>`:'<span style="display:inline-block;width:24px"></span>'}
          ${i<pts.length-1?`<button onclick="_moverVertex(${i},1)" title="Descer" style="font-size:10px;padding:2px 5px;border:1px solid var(--borda);border-radius:3px;background:var(--branco);cursor:pointer">↓</button>`:'<span style="display:inline-block;width:24px"></span>'}
          ${pts.length>minPts?`<button onclick="_removerVertex(${i})" title="Remover" style="font-size:10px;padding:2px 5px;border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:3px;background:var(--branco);color:var(--erro);cursor:pointer">✕</button>`:''}
        </td>
      </tr>`).join('')}</tbody>
    </table>
  </div>
  <button onclick="_adicionarVertex()" class="btn btn-outline" style="margin-top:8px;font-size:12px;width:100%">＋ Adicionar vértice</button>`;
}

function _onVertexChange(input){
  const idx = parseInt(input.dataset.idx);
  _geoEditando.pts[idx][input.dataset.campo] = parseFloat(input.value)||0;
  const latlngs = _geoEditando.pts.map(p=>[p.lat,p.lng]);
  const el = document.getElementById('geo-medida');
  if(el) el.innerHTML = _geoEditando.tipo === 'poligono'
    ? `Área: <strong>${_formatarArea(_calcularArea(latlngs))}</strong>`
    : `Distância: <strong>${_formatarDistancia(_calcularDistancia(latlngs))}</strong>`;
}

function _moverVertex(idx, dir){
  const pts = _geoEditando.pts;
  [pts[idx], pts[idx+dir]] = [pts[idx+dir], pts[idx]];
  abaGeometria('vertices');
}

function _removerVertex(idx){
  _geoEditando.pts.splice(idx,1);
  abaGeometria('vertices');
}

function _onPontoEspecialChange(sel){
  const idx = parseInt(sel.dataset.idx);
  _geoEditando.pts[idx].ponto_especial = sel.value || null;
}

function _adicionarVertex(){
  const pts = _geoEditando.pts;
  const ult = pts[pts.length-1];
  pts.push({...ult, lat:+(ult.lat+0.001).toFixed(6), lng:+(ult.lng+0.001).toFixed(6), id:null, ponto_especial:null});
  abaGeometria('vertices');
}

async function salvarGeometria(){
  if(!_geoEditando) return;
  const fNome = document.getElementById('fg-nome');
  let nome, apa, tipo_atividade, responsavel, data_implantacao, observacao;
  if(fNome){
    nome = fNome.value.trim();
    apa = document.getElementById('fg-apa').value;
    const ts = document.getElementById('fg-tipo').value;
    tipo_atividade = ts==='__outro' ? (document.getElementById('fg-tipo-livre')?.value.trim()||null) : (ts||null);
    responsavel = document.getElementById('fg-resp').value.trim()||null;
    data_implantacao = document.getElementById('fg-data').value||null;
    observacao = document.getElementById('fg-obs').value.trim()||null;
  } else {
    const p0 = _geoEditando.pts[0];
    ({nome_local:nome, apa, tipo_atividade, responsavel, data_implantacao, observacao} = p0);
  }
  if(!nome){ alert('Nome é obrigatório.'); return; }

  const { group, tipo:geoTipo } = _geoEditando;
  // Desenho novo (js/mapa-desenho.js): o nome não pode repetir o de outro desenho do mesmo tipo
  if(_geoEditando.novo && pontos.some(p => p.geometry_type === geoTipo && p.geometry_group === nome)){
    toast('Já existe ' + (geoTipo==='poligono' ? 'uma área' : 'uma trilha') + ' com este nome. Escolha outro.', 'warning'); return;
  }
  const tipLabel = geoTipo==='poligono' ? 'polígono' : 'trilha/caminho';
  const dadosAntes = {
    geometry_type: geoTipo, geometry_group: group,
    nome_local:       _geoEditando.pts[0]?.nome_local      || group,
    apa:              _geoEditando.pts[0]?.apa              || null,
    tipo_atividade:   _geoEditando.pts[0]?.tipo_atividade   || null,
    responsavel:      _geoEditando.pts[0]?.responsavel      || null,
    data_implantacao: _geoEditando.pts[0]?.data_implantacao || null,
    observacao:       _geoEditando.pts[0]?.observacao       || null,
    vertices: _geoEditando.pts.map(p=>({lat:p.lat, lng:p.lng}))
  };
  const desc = `<strong>${_geoEditando.novo ? 'Criar' : 'Editar'} ${tipLabel}</strong><br><span style="color:var(--cinza-600)">${esc(nome)}</span>`;

  _confirmarComSenha(desc, async (confirmacao) => {
    const btn = document.getElementById('btn-salvar-geo');
    if(btn){ btn.disabled=true; btn.textContent='Salvando…'; }
    // 1. Fotos novas vão antes para o bucket (a função recebe só os endereços)
    const fotosUrls = [];
    for(let fi = 0; fi < _geoFotos.length; fi++){
      const f = _geoFotos[fi];
      let fotoUrl = f.url;
      if(f.file){
        const ext = f.file.name.split('.').pop();
        const nomeSlug = nome.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-zA-Z0-9_-]/g,'_');
        const path = `geometria/${nomeSlug}/${Date.now()}_${fi}.${ext}`;
        const { error: upErr } = await db.storage.from('pontos-mapa').upload(path, f.file, { upsert: true });
        if(upErr){ alert('Erro no envio da foto: ' + upErr.message); continue; }
        fotoUrl = db.storage.from('pontos-mapa').getPublicUrl(path).data.publicUrl;
        f.url = fotoUrl; f.file = null;   // não reenvia se a gravação falhar e a pessoa tentar de novo
      }
      if(fotoUrl) fotosUrls.push(fotoUrl);
    }
    const videoEl = document.getElementById('fg-video');
    const videoUrl = geoTipo === 'trilha'
      ? (videoEl ? (videoEl.value.trim() || null) : (trilhaMetadata[group]?.video_url || null))
      : null;
    // 2. Tudo numa transação: vértices, vídeo, fotos e registro (fn_mapa_geometria_salvar)
    // Desenho novo: fn_mapa_geometria_criar (migração 20261129_mapa_geometria_criar, registra 'criar' no histórico).
    // Sem a função no banco, cai no caminho de inclusão direta abaixo (o mesmo da importação .xlsx).
    const vertices = _geoEditando.pts.map(p => ({ lat: p.lat, lng: p.lng, ponto_especial: p.ponto_especial || null,
        observacao: p.observacao ?? null, foto_url: p.foto_url || null, video_url: p.video_url || null }));
    const { error: rpcErr } = _geoEditando.novo ? await db.rpc('fn_mapa_geometria_criar', {
      p_conf: confirmacao, p_tipo: geoTipo,
      p_dados: { nome_local: nome, apa, tipo_atividade, responsavel, data_implantacao, observacao },
      p_vertices: vertices, p_video: videoUrl, p_fotos: fotosUrls,
    }) : await db.rpc('fn_mapa_geometria_salvar', {
      p_conf: confirmacao, p_grupo: group, p_tipo: geoTipo,
      p_dados: { nome_local: nome, apa, tipo_atividade, responsavel, data_implantacao, observacao },
      p_vertices: _geoEditando.pts.map(p => ({ lat: p.lat, lng: p.lng, ponto_especial: p.ponto_especial || null,
        observacao: p.observacao ?? null, foto_url: p.foto_url || null, video_url: p.video_url || null })),
      p_video: videoUrl, p_fotos: fotosUrls,
    });
    if(!rpcErr){
      if(btn){ btn.disabled=false; btn.textContent='Salvar'; }
      fecharModalGeometria();
      await carregarPontos();
      return;
    }
    if(!_semFuncao(rpcErr)){
      if(btn){ btn.disabled=false; btn.textContent='Salvar'; }
      alert('Erro: ' + _mapaErroTexto(rpcErr));
      return;
    }
    // Caminho antigo (até a parte B da migração ser colada no SQL Editor)
    const {error:delErr} = await db.from('produto_pontos_mapa')
      .delete().eq('geometry_group', group).eq('geometry_type', geoTipo);
    if(delErr){ alert('Erro: '+delErr.message); if(btn){btn.disabled=false;btn.textContent='Salvar';} return; }
    const inserts = _geoEditando.pts.map((p,i) => ({
      nome_local: nome, apa, tipo_atividade, responsavel, data_implantacao,
      // Pontos especiais têm observacao, foto e vídeo próprios; demais usam o campo do formulário
      observacao: (geoTipo === 'trilha' && p.ponto_especial) ? (p.observacao ?? observacao) : observacao,
      lat: p.lat, lng: p.lng, geometry_type: geoTipo, geometry_group: nome,
      geometry_order: i, status: 'ativo', criado_por: appState.usuario?.id||null,
      ponto_especial: geoTipo === 'trilha' ? (p.ponto_especial || null) : null,
      foto_url:  p.foto_url  || null,
      video_url: p.video_url || null,
    }));
    const {error:insErr} = await db.from('produto_pontos_mapa').insert(inserts);
    if(btn){ btn.disabled=false; btn.textContent='Salvar'; }
    if(insErr){ alert('Erro: '+insErr.message); return; }

    // Salvar vídeo da trilha
    if(geoTipo === 'trilha'){
      await db.from('trilha_metadata').upsert(
        { geometry_group: nome, video_url: videoUrl, updated_at: new Date().toISOString() },
        { onConflict: 'geometry_group' }
      );
      trilhaMetadata[nome] = { geometry_group: nome, video_url: videoUrl };
      // Se a trilha foi renomeada, remove o registro antigo para não deixar órfão
      if(nome !== group){
        await db.from('trilha_metadata').delete().eq('geometry_group', group);
        delete trilhaMetadata[group];
      }
    }
    // Salvar fotos do polígono/trilha
    await db.from('geometria_fotos').delete()
      .eq('geometry_group', group).eq('geometry_type', geoTipo);
    if(nome !== group){
      await db.from('geometria_fotos').delete()
        .eq('geometry_group', nome).eq('geometry_type', geoTipo);
    }
    const fotoInserts = fotosUrls.map((url, fi) => ({ geometry_group: nome, geometry_type: geoTipo, foto_url: url, ordem: fi }));
    if(fotoInserts.length > 0) await db.from('geometria_fotos').insert(fotoInserts);

    const dadosDepois = {
      geometry_type: geoTipo, geometry_group: nome,
      nome_local: nome, apa, tipo_atividade, responsavel, data_implantacao, observacao,
      vertices: _geoEditando.pts.map(p=>({lat:p.lat, lng:p.lng}))
    };
    await _gravarLog(_geoEditando.novo ? 'criar' : 'editar', _geoEditando.novo ? null : dadosAntes, dadosDepois);
    fecharModalGeometria();
    await carregarPontos();
  }, _geoEditando.novo ? 'criar' : 'editar');
}

async function excluirGeometria(group, tipo){
  const pts = pontos
    .filter(p=>p.geometry_group===group&&p.geometry_type===tipo)
    .sort((a,b)=>(a.geometry_order||0)-(b.geometry_order||0));
  const p0 = pts[0] || {};
  const tipLabel = tipo==='poligono' ? 'polígono' : 'trilha/caminho';
  const dadosAntes = {
    geometry_type: tipo, geometry_group: group,
    nome_local: p0.nome_local||group, apa: p0.apa||null,
    tipo_atividade: p0.tipo_atividade||null,
    responsavel: p0.responsavel||null, data_implantacao: p0.data_implantacao||null,
    observacao: p0.observacao||null,
    vertices: pts.map(p=>({lat:p.lat, lng:p.lng}))
  };
  const desc = `<strong>Excluir ${tipLabel}</strong><br><span style="color:var(--cinza-600)">${esc(p0.nome_local||group)}</span>`;
  _confirmarComSenha(desc, async (confirmacao) => {
    const { error: e1 } = await db.rpc('fn_mapa_geometria_excluir', { p_conf: confirmacao, p_grupo: group, p_tipo: tipo });
    if(e1 && !_semFuncao(e1)){ alert('Erro: ' + _mapaErroTexto(e1)); return; }
    if(e1){ // caminho antigo, até a parte B da migração ser colada no SQL Editor
      await db.from('produto_pontos_mapa').delete().eq('geometry_group',group).eq('geometry_type',tipo);
      await _gravarLog('excluir', dadosAntes, null);
    }
    fecharModalGeometria();
    await carregarPontos();
  }, 'excluir');
}

// ── Importar Geolocalização (3 etapas — igual a produtos) ─────────────────
let _impLinhas = { pontos:[], poligonos:[], trilhas:[] };

function abrirModalCSV(){
  _impLinhas = { pontos:[], poligonos:[], trilhas:[] };
  document.getElementById('modal-csv').style.display='flex';
  _impEtapa1();
}
function fecharModalCSV(){ document.getElementById('modal-csv').style.display='none'; }

function _impEtapa1(){
  document.getElementById('imp-body').innerHTML=''
    +'<div style="background:var(--azul-bg);border:1px solid color-mix(in srgb,var(--azul-medio) 35%,transparent);border-radius:var(--raio);padding:12px 14px">'
    +'<div style="font-size:12px;font-weight:600;color:var(--azul-medio);margin-bottom:4px">📋 Como usar</div>'
    +'<ol style="margin:0;padding-left:18px;font-size:12px;color:var(--azul-medio);line-height:1.8">'
    +'<li>Baixe o template Excel com as 3 abas: <strong>Pontos</strong>, <strong>Polígono</strong> e <strong>Trilha</strong>.</li>'
    +'<li>Preencha as abas desejadas. As colunas <strong>lat</strong> e <strong>lng</strong> aceitam <strong>vírgula ou ponto</strong> como decimal (ex: <code>-9,972</code> ou <code>-9.972</code>).</li>'
    +'<li><strong>Importe o próprio arquivo .xlsx</strong> — não é necessário converter para CSV.</li>'
    +'</ol>'
    +'</div>'
    +'<button class="btn btn-secondary btn-sm" style="margin-top:4px" onclick="_impBaixarTemplate()">&#x1F4E5; Baixar template Excel (.xlsx)</button>'
    +'<div class="imp-drop" id="imp-drop"'
    +' onclick="document.getElementById(\'imp-input\').click()"'
    +' ondragover="event.preventDefault();this.classList.add(\'drag\')"'
    +' ondragleave="this.classList.remove(\'drag\')"'
    +' ondrop="event.preventDefault();this.classList.remove(\'drag\');_impLerArquivo(event.dataTransfer.files[0])">'
    +'<div style="font-size:32px;margin-bottom:8px">📂</div>'
    +'<div style="font-size:13px;font-weight:500;color:var(--cinza-700)">Arraste o arquivo .xlsx ou clique para selecionar</div>'
    +'<div style="font-size:11px;color:var(--cinza-400);margin-top:4px">Apenas .xlsx (Excel)</div>'
    +'</div>'
    +'<input type="file" id="imp-input" accept=".xlsx" style="display:none" onchange="_impLerArquivo(this.files[0]);this.value=\'\'">';
  document.getElementById('imp-footer').innerHTML=
    '<button class="btn btn-secondary" onclick="fecharModalCSV()">Cancelar</button>';
}

// Planilha do modelo de importação: ExcelJS vendorizado (igual às outras telas), carregado no 1º uso.
let _impExcelJS = null;
function _impCarregarExcel(){
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (_impExcelJS) return _impExcelJS;
  _impExcelJS = new Promise((ok, falha) => {
    const sc = document.createElement('script');
    sc.src = '../js/vendor/exceljs-4.4.0.bare.min.js';
    sc.onload = () => window.ExcelJS ? ok(window.ExcelJS) : falha(new Error('ExcelJS não carregou'));
    sc.onerror = () => { _impExcelJS = null; falha(new Error('ExcelJS não carregou')); };
    document.head.appendChild(sc);
  });
  return _impExcelJS;
}

async function _impBaixarTemplate(){
  let ExcelJS;
  try { ExcelJS = await _impCarregarExcel(); } catch (e) { toast('Não foi possível preparar a planilha. Tente de novo.', 'error'); return; }
  const wb = new ExcelJS.Workbook();
  // lat e lng em formato Texto (@): o Excel brasileiro lê o ponto decimal como milhar (-67.83 → -6783)
  const aba = (nome, larguras, linhas, colLat, colLng) => {
    const ws = wb.addWorksheet(nome);
    ws.columns = larguras.map(w => ({ width: w }));
    [colLat, colLng].forEach(c => { ws.getColumn(c).numFmt = '@'; });
    linhas.forEach(l => ws.addRow(l));
    ws.getRow(1).font = { bold: true };
  };
  aba('Pontos', [35,28,38,18,20,14,14,30], [
    ['nome_local','apa','tipo_atividade','responsavel','data_implantacao','lat','lng','observacao'],
    ['Ex: Unidade Produtiva 01','Igarapé São Francisco','Desenvolvimento de Produtos Sustentáveis','João Silva','2025-04-10','-9.972000','-67.805000','Próximo ao igarapé']
  ], 6, 7);
  aba('Polígono', [35,28,38,18,20,8,14,14,30], [
    ['nome_area','apa','tipo_atividade','responsavel','data_implantacao','ordem','lat','lng','observacao'],
    ['Ex: Área de Reflorestamento A','Lago do Amapá','Mitigação da Vulnerabilidade das APAs','Maria Silva','2025-04-10','1','-9.950000','-67.820000','Vértice 1'],
    ['Ex: Área de Reflorestamento A','Lago do Amapá','Mitigação da Vulnerabilidade das APAs','Maria Silva','2025-04-10','2','-9.952000','-67.818000','Vértice 2'],
    ['Ex: Área de Reflorestamento A','Lago do Amapá','Mitigação da Vulnerabilidade das APAs','Maria Silva','2025-04-10','3','-9.951000','-67.815000','Vértice 3']
  ], 7, 8);
  aba('Trilha', [35,28,38,18,20,8,14,14,30], [
    ['nome_trilha','apa','tipo_atividade','responsavel','data_implantacao','ordem','lat','lng','observacao'],
    ['Ex: Trilha Ecológica Norte','Igarapé São Francisco','Monitoramento e Adaptação','Carlos Souza','2025-04-10','1','-9.960000','-67.810000','Início da trilha'],
    ['Ex: Trilha Ecológica Norte','Igarapé São Francisco','Monitoramento e Adaptação','Carlos Souza','2025-04-10','2','-9.962000','-67.812000','Ponto intermediário'],
    ['Ex: Trilha Ecológica Norte','Igarapé São Francisco','Monitoramento e Adaptação','Carlos Souza','2025-04-10','3','-9.965000','-67.814000','Final da trilha']
  ], 7, 8);
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = 'template_geo_mapa.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Texto de uma célula como a pessoa vê (data vira AAAA-MM-DD; fórmula vale o resultado)
function _impTextoCelula(v){
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map(t => t.text).join('');
    if ('result' in v) return _impTextoCelula(v.result);
    if (v.text != null) return String(v.text);
    return '';
  }
  return String(v);
}

// Lê o .xlsx: cada aba vira { nome, linhas }, com a 1ª linha dando os nomes das colunas
async function _impLerArquivo(file){
  if(!file) return;
  if(!file.name.toLowerCase().endsWith('.xlsx')){ toast('Selecione um arquivo .xlsx (Excel).', 'warning'); return; }
  try {
    const ExcelJS = await _impCarregarExcel();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const abas = wb.worksheets.map(ws => {
      const cab = [], linhas = [];
      ws.eachRow({ includeEmpty: false }, (row, n) => {
        const vals = [];
        row.eachCell({ includeEmpty: true }, (cell, c) => { vals[c] = _impTextoCelula(cell.value).trim(); });
        if (n === 1) { vals.forEach((v, c) => { cab[c] = v; }); return; }
        const r = {};
        cab.forEach((k, c) => { if (k) r[k] = vals[c] ?? ''; });
        if (Object.values(r).some(v => v !== '')) linhas.push(r);
      });
      return { nome: ws.name, linhas };
    });
    _impProcessarWorkbook(abas);
  } catch (e) {
    console.warn('[mapa] importar xlsx', e);
    toast('Não foi possível ler a planilha. Confira se é um .xlsx do Excel.', 'error');
  }
}

function _impProcessarWorkbook(abas){
  const pontos=[], poligonos=[], trilhas=[], erros=[];
  // Suporta 3 formatos de coordenada:
  //   1) colunas separadas com ponto:        lat=-10.042  lng=-67.852
  //   2) colunas separadas com vírgula BR:   lat=-10,042  lng=-67,852
  //   3) par colado do Google Maps na célula lat: "-10.042, -67.852" (lng vazia)
  const extrairCoords = (latRaw, lngRaw) => {
    const latStr = String(latRaw||'').trim();
    const lngStr = String(lngRaw||'').trim();
    if(latStr.includes(',') && lngStr === ''){
      const partes = latStr.split(',');
      if(partes.length >= 2){
        const a = parseFloat(partes[0].trim()), b = parseFloat(partes[1].trim());
        if(!isNaN(a)&&!isNaN(b)&&Math.abs(a)<=90&&Math.abs(b)<=180) return {lat:a, lng:b};
      }
    }
    return {lat:parseFloat(latStr.replace(',','.')), lng:parseFloat(lngStr.replace(',','.'))};
  };
  abas.forEach(({ nome, linhas: rows }) => {
    const nomeLower = nome.toLowerCase();
    const coordOk = (lat,lng) => !isNaN(lat)&&!isNaN(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;
    if(nomeLower.includes('pont')){
      rows.forEach((r,i) => {
        const {lat,lng} = extrairCoords(r.lat||r.LAT, r.lng||r.LNG);
        if(!r.nome_local||!coordOk(lat,lng)){ erros.push(`${nome} linha ${i+2}: coordenadas inválidas (lat=${r.lat} lng=${r.lng})`); return; }
        pontos.push({nome_local:String(r.nome_local),apa:r.apa||'Outra',tipo_atividade:r.tipo_atividade||null,responsavel:r.responsavel||null,data_implantacao:r.data_implantacao||null,lat,lng,observacao:r.observacao||null,geometry_type:'ponto'});
      });
    } else if(nomeLower.includes('pol')){
      rows.forEach((r,i) => {
        const {lat,lng} = extrairCoords(r.lat||r.LAT, r.lng||r.LNG);
        if(!r.nome_area||!coordOk(lat,lng)){ erros.push(`${nome} linha ${i+2}: coordenadas inválidas`); return; }
        poligonos.push({nome_local:String(r.nome_area),apa:r.apa||'Outra',tipo_atividade:r.tipo_atividade||null,responsavel:r.responsavel||null,data_implantacao:r.data_implantacao||null,lat,lng,observacao:r.observacao||null,geometry_type:'poligono',geometry_group:String(r.nome_area),geometry_order:parseInt(r.ordem)||0});
      });
    } else if(nomeLower.includes('trilh')){
      rows.forEach((r,i) => {
        const {lat,lng} = extrairCoords(r.lat||r.LAT, r.lng||r.LNG);
        if(!r.nome_trilha||!coordOk(lat,lng)){ erros.push(`${nome} linha ${i+2}: coordenadas inválidas`); return; }
        trilhas.push({nome_local:String(r.nome_trilha),apa:r.apa||'Outra',tipo_atividade:r.tipo_atividade||null,responsavel:r.responsavel||null,data_implantacao:r.data_implantacao||null,lat,lng,observacao:r.observacao||null,geometry_type:'trilha',geometry_group:String(r.nome_trilha),geometry_order:parseInt(r.ordem)||0});
      });
    }
  });
  _impLinhas = {pontos, poligonos, trilhas};
  _impEtapa2(erros);
}

function _impEtapa2(erros){
  const total = _impLinhas.pontos.length + _impLinhas.poligonos.length + _impLinhas.trilhas.length;
  const body = document.getElementById('imp-body');

  const statsHtml = `
    <div class="imp-stats">
      <div class="imp-stat ok"><div class="imp-stat-val">${_impLinhas.pontos.length}</div><div class="imp-stat-lbl">pontos</div></div>
      <div class="imp-stat ok"><div class="imp-stat-val">${[...new Set(_impLinhas.poligonos.map(r=>r.geometry_group))].length}</div><div class="imp-stat-lbl">polígonos (${_impLinhas.poligonos.length} vértices)</div></div>
      <div class="imp-stat ok"><div class="imp-stat-val">${[...new Set(_impLinhas.trilhas.map(r=>r.geometry_group))].length}</div><div class="imp-stat-lbl">trilhas (${_impLinhas.trilhas.length} pontos)</div></div>
      ${erros.length?`<div class="imp-stat err"><div class="imp-stat-val">${erros.length}</div><div class="imp-stat-lbl">erros ignorados</div></div>`:''}
    </div>`;

  // Seletor de tipo de atividade — opções da matriz + "manter da planilha"
  const tiposUnicos = [...new Set(matrizVisiveis.map(i=>i.produto_titulo).filter(Boolean))];
  const tipoOpts = tiposUnicos.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('');
  const seletorHtml = `
    <div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:12px 14px;margin-bottom:10px">
      <div style="font-size:11px;font-weight:600;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px">Tipo de atividade</div>
      <select id="imp-tipo-sel" style="font-family:inherit;font-size:13px;padding:7px 10px;border:1px solid var(--borda);border-radius:var(--raio);color:var(--cinza-900);background:var(--branco);width:100%;box-sizing:border-box">
        <option value="">— Manter da planilha (cada linha usa seu próprio tipo) —</option>
        ${tipoOpts}
      </select>
      <div style="font-size:11px;color:var(--cinza-500);margin-top:5px">
        Selecione um tipo para aplicar a <strong>todos</strong> os registros importados, sobrescrevendo o campo da planilha.
      </div>
    </div>
    <div style="display:flex;align-items:flex-start;gap:8px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:10px 12px;margin-bottom:10px">
      <span style="font-size:15px;flex-shrink:0">⚠️</span>
      <span style="font-size:11px;color:var(--aviso);line-height:1.5">Esta importação é um registro administrativo direto — <strong>não gera vínculo com entrega de produto</strong>. Para vincular pontos a uma entrega, use a planilha de geolocalização dentro do modal de <em>Produto Entregue</em>.</span>
    </div>`;

  const tabelaRows = [..._impLinhas.pontos, ..._impLinhas.poligonos, ..._impLinhas.trilhas].slice(0,100);
  const tabelaHtml = `<div style="overflow-x:auto;max-height:240px;overflow-y:auto;border:1px solid var(--borda);border-radius:var(--raio)">
    <table style="border-collapse:collapse;width:100%;font-size:11px">
      <thead><tr style="background:var(--cinza-100);position:sticky;top:0">
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Tipo</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Nome</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">APA</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Tipo de entrega</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Lat</th>
        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda)">Lng</th>
      </tr></thead>
      <tbody>${tabelaRows.map((r,i)=>`<tr style="border-bottom:1px solid var(--cinza-100)${i%2?';background:var(--cinza-50)':''}">
        <td style="padding:4px 8px"><span style="font-size:10px;padding:1px 6px;border-radius:99px;background:${r.geometry_type==='ponto'?'#EFF6FF':r.geometry_type==='poligono'?'#F0FDF4':'#FFF7ED'};color:${r.geometry_type==='ponto'?'#1E40AF':r.geometry_type==='poligono'?'#166534':'#92400E'}">${r.geometry_type}</span></td>
        <td style="padding:4px 8px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.nome_local)}</td>
        <td style="padding:4px 8px;white-space:nowrap">${esc(r.apa)}</td>
        <td style="padding:4px 8px;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.tipo_atividade||'—')}</td>
        <td style="padding:4px 8px;font-family:monospace">${r.lat}</td>
        <td style="padding:4px 8px;font-family:monospace">${r.lng}</td>
      </tr>`).join('')}
      ${tabelaRows.length<total?`<tr><td colspan="6" style="padding:6px 8px;text-align:center;color:var(--cinza-400);font-style:italic">…e mais ${total-tabelaRows.length} registros</td></tr>`:''}
      </tbody>
    </table></div>`;

  body.innerHTML = statsHtml
    + (erros.length?`<div style="font-size:11px;color:var(--erro);background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:8px 10px;margin-bottom:10px">⚠ Linhas ignoradas: ${erros.slice(0,5).join(' · ')}${erros.length>5?` …e mais ${erros.length-5}`:''}</div>`:'')
    + seletorHtml
    + tabelaHtml;

  document.getElementById('imp-footer').innerHTML=
    '<button class="btn btn-secondary" onclick="_impEtapa1()">&#x2190; Voltar</button>'
    +(total>0?`<button class="btn btn-primary" onclick="_impConfirmar()">&#x2714; Importar ${total} registro(s)</button>`:'<span style="font-size:12px;color:var(--cinza-500)">Nenhum registro válido.</span>');
}

async function _impConfirmar(){
  const total = _impLinhas.pontos.length + _impLinhas.poligonos.length + _impLinhas.trilhas.length;
  if(!total) return;
  const btn = document.getElementById('imp-footer').querySelector('.btn-primary');
  btn.disabled=true; btn.textContent='Importando…';
  const uid = appState.usuario?.id||null;
  // Tipo selecionado no seletor — vazio = manter da planilha
  const tipoSel = (document.getElementById('imp-tipo-sel')?.value||'').trim() || null;
  const normalizar = r => ({
    ...r,
    apa: Object.keys(APA_CONFIG).includes(r.apa)?r.apa:'Outra',
    tipo_atividade: tipoSel || r.tipo_atividade || null,
    status:'ativo',
    criado_por:uid
  });
  const inserts = [
    ..._impLinhas.pontos.map(normalizar),
    ..._impLinhas.poligonos.map(normalizar),
    ..._impLinhas.trilhas.map(normalizar)
  ];
  const {error} = await db.from('produto_pontos_mapa').insert(inserts);
  btn.disabled=false;
  if(error){alert('Erro ao importar: '+error.message);btn.textContent=`Importar ${total} registro(s)`;return;}
  fecharModalCSV();
  await carregarPontos();
}

// ── Confirmação por senha + log de alterações ─────────────────────────────
let _senhaCallback = null;

// A senha é conferida NO SERVIDOR (Edge Function mapa-confirmar, migração 20261128_mapa_etapa1_a):
// bloqueio por tentativas igual ao das assinaturas, e a resposta é uma confirmação de uso único
// (5 min) que a função de gravação consome. O callback recebe essa confirmação.
let _senhaAcao = 'editar';
function _confirmarComSenha(descricao, callback, acao = 'editar'){
  _senhaCallback = callback;
  _senhaAcao = acao;
  document.getElementById('modal-senha-desc').innerHTML = descricao;
  document.getElementById('modal-senha-input').value = '';
  document.getElementById('modal-senha-erro').style.display = 'none';
  document.getElementById('modal-senha-confirm').style.display = 'flex';
  setTimeout(() => document.getElementById('modal-senha-input').focus(), 120);
}

function _cancelarSenha(){
  document.getElementById('modal-senha-confirm').style.display = 'none';
  _senhaCallback = null;
}

function _senhaErro(texto){
  const el = document.getElementById('modal-senha-erro');
  el.textContent = texto;
  el.style.display = 'block';
  const inp = document.getElementById('modal-senha-input');
  inp.value = ''; inp.focus();
}

async function _submitSenha(){
  const senha = document.getElementById('modal-senha-input').value;
  if(!senha) return;
  const btn = document.getElementById('btn-confirmar-senha');
  btn.disabled = true; btn.textContent = 'Verificando…';
  let j = {}, status = 0;
  try {
    const { data: { session } } = await db.auth.getSession();
    const res = await fetch(SUPABASE_URL + '/functions/v1/mapa-confirmar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (session?.access_token || ''), 'apikey': SUPABASE_ANON_KEY },
      body: JSON.stringify({ acao: _senhaAcao, senha }),
    });
    status = res.status;
    j = await res.json().catch(() => ({}));
  } catch (e) { j = { erro: 'Sem conexão com o servidor. Tente de novo.' }; }
  btn.disabled = false; btn.textContent = 'Confirmar';
  if(!j.ok || !j.confirmacao){
    if(j.erro === 'SENHA_INVALIDA') return _senhaErro('Senha incorreta. Tente novamente.');
    if(j.erro === 'SENHA_BLOQUEADA'){
      const ate = j.bloqueado_ate ? new Date(j.bloqueado_ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      return _senhaErro('Muitas tentativas erradas. Tente de novo' + (ate ? ' depois das ' + ate : ' mais tarde') + '.');
    }
    return _senhaErro(j.erro || ('Não foi possível confirmar (erro ' + status + ').'));
  }
  document.getElementById('modal-senha-confirm').style.display = 'none';
  const cb = _senhaCallback; _senhaCallback = null;
  if(cb) await cb(j.confirmacao);
}

// Erro das funções do mapa em texto para a pessoa
function _mapaErroTexto(error){
  const m = String(error?.message || error || '');
  if(/MAPA_SENHA_NAO_CONFIRMADA/.test(m)) return 'A confirmação da senha venceu (vale 5 minutos). Salve de novo.';
  if(/MAPA_SEM_PERMISSAO/.test(m)) return 'Você não tem permissão para alterar este item do mapa.';
  if(/MAPA_DADOS_INCOMPLETOS/.test(m)) return 'Preencha o nome e a APA.';
  if(/MAPA_COORDENADA_INVALIDA/.test(m)) return 'Coordenada inválida.';
  if(/MAPA_NOME_EM_USO/.test(m)) return 'Já existe outro desenho com este nome.';
  if(/MAPA_VERTICES_INSUFICIENTES/.test(m)) return 'Faltam vértices: o polígono precisa de 3 e a trilha de 2.';
  if(/MAPA_VERTICES_DEMAIS/.test(m)) return 'O desenho tem vértices demais (máximo 5.000).';
  if(/MAPA_DATA_INVALIDA/.test(m)) return 'Data de implantação inválida.';
  return m;
}
// A parte B da migração (SQL Editor) ainda não foi colada ⇒ função não existe: cai no caminho antigo.
function _semFuncao(error){ return error && (error.code === 'PGRST202' || /Could not find the function/i.test(error.message || '')); }

async function _gravarLog(acao, dadosAntes, dadosDepois){
  try {
    const u = appState.usuario || {};
    const ref = dadosDepois || dadosAntes || {};
    await db.from('mapa_pontos_log').insert({
      usuario_id:    u.id    || null,
      usuario_nome:  u.nome  || u.email || null,
      usuario_email: u.email || null,
      acao,
      ponto_id:       ref.id             || null,
      ponto_nome:     ref.nome_local     || ref.geometry_group || null,
      geometry_type:  ref.geometry_type  || 'ponto',
      geometry_group: ref.geometry_group || null,
      apa:            ref.apa            || null,
      tipo_atividade: ref.tipo_atividade || null,
      dados_antes:  dadosAntes  || null,
      dados_depois: dadosDepois || null
    });
  } catch(e){ console.warn('Erro ao gravar log:', e); }
}

// ── Scrollbar customizada do painel de filtros ────────────────────────────

// ── Click popup: camadas de delimitação ───────────────────────────────────
let _skipCamadaClick = false;

/**
 * Para Polygon: retorna a área do feature inteiro.
 * Para MultiPolygon: encontra o sub-polígono que contém o ponto clicado
 * e retorna só a área daquele componente (evita somar todos os fragmentos).
 * Retorna { clicada, total } — 'total' é sempre a soma de todos os componentes
 * e é usado para: (a) ordenação e (b) cálculo do badge de %.
 */
function _areaFeature(pt, feature){
  const gt = (feature.geometry && feature.geometry.type) || '';
  let total = 0, clicada = 0;
  try{ total = turf.area(feature); }catch(e){}
  if(gt === 'Polygon'){
    clicada = total;
  } else if(gt === 'MultiPolygon'){
    for(const ring of (feature.geometry.coordinates || [])){
      try{
        const sub = turf.polygon(ring);
        if(turf.booleanPointInPolygon(pt, sub)){
          clicada = turf.area(sub);
          break;
        }
      }catch(e){}
    }
    if(!clicada) clicada = total; // fallback se nenhum componente bateu
  }
  return { clicada, total };
}

function _buildCamadaHit(camada, feature, arr, pt){
  const props = feature.properties || {};
  // Janela configurada pelo editor ou feição com dado pessoal separado: js/mapa-camadas-config.js
  if (typeof ccfCorpoHTML === 'function' && (camada.style_config?.popup || props._dima_pid)) {
    const gt = feature.geometry?.type || '';
    const area = /Polygon/.test(gt) ? _areaFeature(pt, feature).clicada : Infinity;
    const podeVer = ['super_admin','coordenacao'].includes(appState.perfil);
    return { area, bodyHtml: ccfCorpoHTML(camada, feature, { podeVerPessoais: podeVer }), camadaNome: camada.nome, propKey: camada.id + JSON.stringify(props) };
  }
  const isHidro = 'LENGTH' in props || 'REGIME' in props;
  const isAPA   = 'DECRETO' in props || 'ANO_CRIACA' in props || 'AREA_UC' in props;
  const isAPP   = 'name_4' in props;
  let bodyHtml = '', area = 0;

  if(isHidro){
    area = Infinity;
    const nome   = props.NOME_1||props.Nome_1||props.NOME||props.nome||'';
    const regime = props.REGIME||'';
    const len    = props.LENGTH != null ? parseFloat(props.LENGTH) : null;
    const lenStr = len != null ? (len >= 1000 ? (len/1000).toFixed(2)+' km' : Math.round(len)+' m') : '';
    if(nome)   bodyHtml += `<div class="cp-row"><strong>Nome:</strong><span>${esc(nome)}</span></div>`;
    if(regime) bodyHtml += `<div class="cp-row"><strong>Regime:</strong><span>${esc(regime)}</span></div>`;
    if(lenStr) bodyHtml += `<div class="cp-row"><strong>Comprimento:</strong><span>${esc(lenStr)}</span></div>`;
  } else if(isAPA){
    const av = _areaFeature(pt, feature);
    area = av.clicada;
    [['Nome', props.NOME_UC||props.NOME||props.nome||''],
     ['Decreto', props.DECRETO||''],
     ['Criação', props.ANO_CRIACA||''],
     ['Área', props.AREA_UC ? Number(props.AREA_UC).toLocaleString('pt-BR',{maximumFractionDigits:2})+' ha' : ''],
     ['Municípios', props.MUNICIPIO_||''],
     ['Gestão', 'SEMA'],
     ['Pl. Manejo', props.PLANO_MANE||''],
    ].forEach(([label, val]) => {
      if(val) bodyHtml += `<div class="cp-row"><strong>${esc(label)}:</strong><span>${esc(String(val))}</span></div>`;
    });
  } else if(isAPP){
    const av = _areaFeature(pt, feature);
    area = av.clicada; // apenas o fragmento clicado
    const nome = props.name_4 || '';
    if(nome) bodyHtml += `<div class="cp-row"><strong>Sub-bacia:</strong><span>${esc(nome)}</span></div>`;
    if(area) bodyHtml += `<div class="cp-row"><strong>Área (fragmento):</strong><span>${(area/10000).toFixed(2)} ha</span></div>`;
    // badge %: usa área TOTAL do feature (todos os fragmentos APP da sub-bacia) / área da sub-bacia
    if(arr && nome && av.total > 0){
      const sb = arr.find(x => x.visivel && x.geojson && x.geojson.features &&
        x.geojson.features.some(f => { const p=f.properties||{}; return p.name||p.Name||p.NAME; }));
      if(sb){
        const rf = sb.geojson.features.find(f => {
          const p = f.properties||{};
          return (p.name||p.Name||p.NAME||'') === nome;
        });
        if(rf){ let ra=0; try{ra=turf.area(rf);}catch(e){}
          if(ra>0) bodyHtml += `<div class="cp-badge">🌿 APP total: ${Math.min(100,(av.total/ra)*100).toFixed(1)}% da sub-bacia</div>`; }
      }
    }
  } else {
    const av = _areaFeature(pt, feature);
    area = av.clicada;
    const nome = props.name||props.Name||props.NAME||'';
    if(nome) bodyHtml += `<div class="cp-row"><strong>Nome:</strong><span>${esc(nome)}</span></div>`;
    if(area) bodyHtml += `<div class="cp-row"><strong>Área:</strong><span>${(area/10000).toFixed(2)} ha</span></div>`;
    ['CLASSE','Classe','tipo','Tipo'].forEach(k=>{
      if(props[k] && props[k]!==nome) bodyHtml += `<div class="cp-row"><strong>${esc(k)}:</strong><span>${esc(String(props[k]))}</span></div>`;
    });
  }
  if(!bodyHtml){
    let cnt=0;
    for(const [k,v] of Object.entries(props)){
      if(v!=null && v!=='' && cnt<4){ bodyHtml+=`<div class="cp-row"><strong>${esc(k)}:</strong><span>${esc(String(v))}</span></div>`; cnt++; }
    }
  }
  return { area, bodyHtml, camadaNome: camada.nome, propKey: JSON.stringify(props) };
}

function _buildCamadaPopupHtml(hits){
  let html = `<div class="camada-popup">`;
  if(hits.length > 1) html += `<div class="cp-header">📍 ${hits.length} camadas neste ponto</div>`;
  hits.forEach((h, i) => {
    if(i > 0) html += `<div class="cp-divider"></div>`;
    html += `<div class="cp-layer"><div class="cp-layer-nome">${esc(h.camadaNome)}</div>${h.bodyHtml}</div>`;
  });
  return html + `</div>`;
}

function _iniciarClickCamadas(getCamadas){
  mapaL.on('popupopen', ev => {
    if(ev.popup._source){ _skipCamadaClick=true; setTimeout(()=>{ _skipCamadaClick=false; },80); }
  });

  mapaL.on('click', e => {
    if(_skipCamadaClick || _medindo()) return;
    const pt = turf.point([e.latlng.lng, e.latlng.lat]);

    // ── 1. CAR tem prioridade: verifica primeiro ───────────────────────────
    // Se CAR não está ativo mas painel está aberto, fecha
    if(!_carCarregado || !_carLayer){
      const panel = document.getElementById('car-det-panel');
      if(panel?.classList.contains('aberto')) fecharDetalhesCAR();
    }
    if(_carCarregado && _carLayer){
      let carHit = null;
      _carLayer.eachLayer(l => {
        if(carHit || !l.feature?.geometry) return;
        try{
          // pré-filtro rápido por bounding box antes do turf completo
          const b = l.getBounds ? l.getBounds() : null;
          if(b && !b.contains(e.latlng)) return;
          if(turf.booleanPointInPolygon(pt, l.feature))
            carHit = { f: l.feature, layer: l };
        }catch(_){}
      });
      if(carHit){
        _selecionarCAR(carHit.f, carHit.layer);
        return; // não abre popup de delimitação
      } else {
        // Clicou fora de qualquer CAR — fecha o painel se estiver aberto
        fecharDetalhesCAR();
      }
    }

    // ── 2. Camadas de delimitação ──────────────────────────────────────────
    const lineTol = 40 * Math.pow(2, Math.max(0, 12 - mapaL.getZoom()));
    const hits = [], seen = new Set();
    getCamadas().filter(c => c.visivel && c.geojson).forEach(camada => {
      (camada.geojson.features||[]).forEach(feature => {
        if(!feature.geometry) return;
        const gt = feature.geometry.type;
        let hit = false;
        try{
          if(gt==='Polygon'||gt==='MultiPolygon') hit = turf.booleanPointInPolygon(pt, feature);
          else if(gt==='LineString'||gt==='MultiLineString') hit = turf.pointToLineDistance(pt, feature, {units:'meters'}) <= lineTol;
        }catch(er){}
        if(hit){
          const h = _buildCamadaHit(camada, feature, getCamadas(), pt);
          if(!seen.has(h.propKey)){ seen.add(h.propKey); hits.push(h); }
        }
      });
    });
    if(!hits.length) return;
    hits.sort((a,b) => a.area - b.area);
    L.popup({ maxWidth:310, className:'camada-popup-wrap' })
      .setLatLng(e.latlng)
      .setContent(_buildCamadaPopupHtml(hits))
      .openOn(mapaL);
  });
}

// ── Clique no mapa ────────────────────────────────────────────────────────
function vincularEventos(){
  mapaL.on('click', e => {
    if(_medindo()) return;
    const fLat=document.getElementById('f-lat'), fLng=document.getElementById('f-lng');
    if(fLat&&fLng&&document.getElementById('modal-ponto').style.display!=='none'){
      fLat.value=e.latlng.lat.toFixed(6);fLng.value=e.latlng.lng.toFixed(6);
    }
  });
  mapaL.on('zoomend', _atualizarTamanhoIcones);
  mapaL.on('zoomend', () => {
    camadas.filter(c => c.visivel && c.geojson && (c.geojson.features||[]).some(
      f => f.geometry && (f.geometry.type==='Point'||f.geometry.type==='MultiPoint')
    )).forEach(_renderizarCamada);
  });
  mapaL.on('popupclose', _pararCarTimer);
  _iniciarClickCamadas(() => camadas);
}

// ── Resize do painel CAR ──────────────────────────────────────────────────
(function(){
  const CAR_WIDTH_KEY = 'dima_car_panel_width';
  const MIN_W = 280, MAX_W = 680;

  function _aplicarLargura(w){
    const panel = document.getElementById('car-det-panel');
    if(!panel) return;
    const clamped = Math.min(MAX_W, Math.max(MIN_W, w));
    panel.style.width = clamped + 'px';
    // mantém o "right: -largura" quando fechado
    if(!panel.classList.contains('aberto')){
      panel.style.transition = 'none';
      panel.style.right = `-${clamped + 10}px`;
      requestAnimationFrame(() => { panel.style.transition = ''; });
    }
  }

  // Restaura largura salva
  const saved = parseInt(localStorage.getItem(CAR_WIDTH_KEY));
  if(saved) _aplicarLargura(saved);

  document.addEventListener('DOMContentLoaded', () => {
    const handle = document.getElementById('car-resize-handle');
    const panel  = document.getElementById('car-det-panel');
    if(!handle || !panel) return;

    let startX = 0, startW = 0, dragging = false;

    handle.addEventListener('mousedown', e => {
      e.preventDefault();
      dragging = true;
      startX = e.clientX;
      startW = panel.offsetWidth;
      handle.classList.add('dragging');
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', e => {
      if(!dragging) return;
      // painel está à direita: mover mouse para esquerda aumenta largura
      const delta = startX - e.clientX;
      const newW  = Math.min(MAX_W, Math.max(MIN_W, startW + delta));
      panel.style.transition = 'none';
      panel.style.width = newW + 'px';
    });

    document.addEventListener('mouseup', e => {
      if(!dragging) return;
      dragging = false;
      handle.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      panel.style.transition = '';
      const finalW = panel.offsetWidth;
      localStorage.setItem(CAR_WIDTH_KEY, finalW);
    });

    // Touch support
    handle.addEventListener('touchstart', e => {
      const t = e.touches[0];
      startX = t.clientX; startW = panel.offsetWidth; dragging = true;
      handle.classList.add('dragging');
    }, { passive: true });

    document.addEventListener('touchmove', e => {
      if(!dragging) return;
      const t = e.touches[0];
      const delta = startX - t.clientX;
      const newW  = Math.min(MAX_W, Math.max(MIN_W, startW + delta));
      panel.style.transition = 'none';
      panel.style.width = newW + 'px';
    }, { passive: true });

    document.addEventListener('touchend', () => {
      if(!dragging) return;
      dragging = false;
      handle.classList.remove('dragging');
      panel.style.transition = '';
      localStorage.setItem(CAR_WIDTH_KEY, panel.offsetWidth);
    });
  });
})();

// ── CAR — Cadastro Ambiental Rural ────────────────────────────────────────
const CAR_WFS_BASE = 'https://geoserver.car.gov.br/geoserver/sicar/wfs';
const CAR_BBOX     = '-68.3,-10.15,-67.4,-9.65,EPSG:4326';
const CAR_PAGE     = 1000;

let _carFeatures   = [];     // all loaded features (with computed _apa, _subbacia)
let _carVisiveis   = [];     // filtered subset
let _carLayer      = null;   // Leaflet GeoJSON layer
let _carRenderer   = null;   // Canvas renderer
let _carCarregado  = false;
let _carCarregando = false;
let _carSelecionado= null;   // selected Leaflet layer ref
let _carSubbaciaOpts = [];   // distinct sub-bacia names
let _carUCOpts       = [];   // distinct UC names (from _ucGeojson)

// ── Estado global CAR ─────────────────────────────────────────────────────
let _carDadosLocais = new Map(); // cache cod_imovel → row de car_dados_locais
let _carMarcados    = new Map(); // cod_imovel → row da tabela car_marcados
let _carAbertoCod   = null;     // cod_imovel com painel aberto
let _carAbertoFeat  = null;     // feature do CAR aberto
let _carDetAba      = 'atributos';
let _carUltimoEstilo= null;     // último estilo salvo { fill_color, fill_opacity, stroke_color, stroke_width, cod_imovel }

// ── CPF/CNPJ do CAR ──────────────────────────────────────────────────────
// O banco já armazena apenas a versão mascarada e irreversível
// (car_dados_locais.cpf_cnpj_mascara). Não há mascaramento no cliente:
// o dado bruto não trafega mais até o navegador. Ver migração
// 20260727_lgpd_c0_03_car_mascara_cpf.sql.

// ── Badge de classificação ambiental ─────────────────────────────────────
function _badgeClass(nome_class){
  if(!nome_class) return '<span style="font-size:10px;color:var(--cinza-400)">—</span>';
  const cfg = {
    'Verde':           { bg:'#f0fdf4', cor:'#16a34a', brd:'#86efac', ico:'🟢' },
    'Amarelo':         { bg:'#fffbeb', cor:'#d97706', brd:'#fde68a', ico:'🟡' },
    'Vermelho':        { bg:'#fef2f2', cor:'#dc2626', brd:'#fca5a5', ico:'🔴' },
    'Não Classificado':{ bg:'#f3f4f6', cor:'#6b7280', brd:'#d1d5db', ico:'⚪' },
  };
  const c = cfg[nome_class] || { bg:'#f3f4f6', cor:'#6b7280', brd:'#d1d5db', ico:'○' };
  return `<span style="display:inline-flex;align-items:center;gap:4px;background:${c.bg};color:${c.cor};border:1px solid ${c.brd};border-radius:99px;padding:2px 9px;font-size:11px;font-weight:700">${c.ico} ${esc(nome_class)}</span>`;
}

// ── Busca dados locais (Supabase) por cod_imovel ─────────────────────────
async function _buscarDadosLocais(cod){
  if(!cod) return null;
  if(_carDadosLocais.has(cod)) return _carDadosLocais.get(cod);
  // Nome do titular só pela função do banco, que registra a consulta (migração 20261128_mapa_etapa1_a)
  const { data, error } = await db.rpc('fn_car_dados_imovel', { p_cod: cod });
  if(error){ console.warn('CAR — dados locais:', error.message); return null; }
  _carDadosLocais.set(cod, data || null);
  return data || null;
}

// ── Status helpers ─────────────────────────────────────────────────────────
function _carStatusKey(condicao){
  const c = (condicao||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  if(c.includes('ativo'))      return 'ativo';
  if(c.includes('aguardando')) return 'aguardando';
  if(c.includes('em anal'))    return 'analise';
  if(c.includes('analise'))    return 'analise';
  return 'outro';
}
function _carCor(key){
  return { ativo:'#16a34a', aguardando:'#d97706', analise:'#2563eb', outro:'#9ca3af' }[key] || '#9ca3af';
}

function _estiloCAR(f, hover, sel){
  const cod     = f.properties?.cod_imovel;
  const marcado = _carMarcados.has(cod);
  const custom  = _carMarcados.get(cod);
  const corBase = _carCor(_carStatusKey(f.properties?.condicao));

  if(sel){
    return { color:'#7c3aed', weight:3, opacity:1,
             fillColor: custom?.fill_color || '#7c3aed', fillOpacity:0.35, dashArray:null };
  }
  const fillColor   = custom?.fill_color   || corBase;
  const fillOpacity = hover
    ? Math.min(0.8, (custom?.fill_opacity ?? 0.18) + 0.15)
    : (custom?.fill_opacity ?? (marcado ? 0.22 : 0.18));
  const strokeColor = marcado ? '#7c3aed' : (custom?.stroke_color || corBase);
  const strokeWidth = hover ? 2.5 : (custom?.stroke_width ?? (marcado ? 2.5 : 1.5));
  return { color:strokeColor, weight:strokeWidth, opacity:1,
           fillColor, fillOpacity, dashArray: marcado ? '6 4' : null };
}

let _carUCAtual = null; // UC da carga atual (só no modo UC); a carga por área está em js/mapa-car-carga.js

// ── Toggle da camada ───────────────────────────────────────────────────────
async function toggleCamadaCAR(el){
  if(!el.checked){
    if(_carLayer) mapaL.removeLayer(_carLayer);
    fecharDetalhesCAR();
    document.getElementById('car-filtros-wrap').style.display = 'none';
    document.getElementById('car-count-badge').style.display  = 'none';
    return;
  }
  document.getElementById('car-filtros-wrap').style.display = 'flex';
  await carPopularSeletor();
  if(_carArea) carCarregarArea(_carArea.modo, _carArea.chave);
}

// Compatibilidade: chamadas antigas por nome de UC
async function carregarDadosCAR(ucNome){
  if(!ucNome) return;
  if(_carModo !== 'uc') carMudarModo('uc');
  return carCarregarArea('uc', ucNome);
}


// ── Pré-computa UC e sub-bacia de cada feature ────────────────────────────
function _computarAtributosCAR(){
  const fonte = camadas.filter(c => c.geojson && c.geojson.features);
  const findLayer = (...terms) => fonte.find(c =>
    terms.some(t => c.nome && c.nome.toLowerCase().includes(t.toLowerCase()))
  );
  const sbFeats  = findLayer('subbacias','Subbacias')?.geojson?.features || [];
  const ucFeats  = ((typeof carUcsCarregadas === 'function' ? carUcsCarregadas() : _ucGeojson)?.features || []).filter(f => f.geometry);

  const sbNomes = new Set();
  const ucNomes = new Set();
  _carFeatures.forEach(f => {
    if(!f.geometry) return;
    let centroid;
    try { centroid = turf.centroid(f); } catch(e) { return; }
    const pt = centroid;

    // UC — encontra primeira UC que contém o centroide
    f.properties._uc = null;
    for(const uc of ucFeats){
      try{
        if(turf.booleanPointInPolygon(pt, uc)){
          f.properties._uc = uc.properties?.nome || uc.properties?.name || uc.properties?.NOME || null;
          if(f.properties._uc) ucNomes.add(f.properties._uc);
          break;
        }
      } catch(e){}
    }

    // Sub-bacia
    f.properties._subbacia = null;
    for(const sb of sbFeats){
      try{
        if(turf.booleanPointInPolygon(pt, sb)){
          f.properties._subbacia = sb.properties?.name || sb.properties?.Name || sb.properties?.NAME || null;
          if(f.properties._subbacia) sbNomes.add(f.properties._subbacia);
          break;
        }
      } catch(e) {}
    }

    // Interseção com desmatamento (marca flag)
    f.properties._desmat = false;
  });
  _carSubbaciaOpts = [...sbNomes].sort();
  _carUCOpts = [...ucNomes].sort();
}

// ── Popular select de sub-bacias ──────────────────────────────────────────
function _popularFiltroSubbacia(){
  const sel = document.getElementById('car-sel-sub');
  if(!sel) return;
  sel.innerHTML = '<option value="todas">Todas as sub-bacias</option>'
    + _carSubbaciaOpts.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
}

// ── Renderiza camada no mapa ──────────────────────────────────────────────
function _aplicarCamadaCAR(){
  if(_carLayer) mapaL.removeLayer(_carLayer);
  // Canvas dentro do carPane (z-index 450 > overlayPane 400)
  if(!_carRenderer) _carRenderer = L.canvas({ pane: 'carPane', padding: 0.5 });

  aplicarFiltrosCAR(false); // computa _carVisiveis sem redesenhar

  _carLayer = L.geoJSON({ type:'FeatureCollection', features: _carVisiveis }, {
    pane:     'carPane',
    renderer: _carRenderer,
    style: f => _estiloCAR(f, false, false),
    onEachFeature: (f, layer) => {
      layer.on('mouseover', () => {
        if(layer !== _carSelecionado)
          layer.setStyle(_estiloCAR(f, true, false));
        mapaL.getContainer().style.cursor = 'pointer';
      });
      layer.on('mouseout', () => {
        if(layer !== _carSelecionado)
          layer.setStyle(_estiloCAR(f, false, false));
        mapaL.getContainer().style.cursor = '';
      });
      layer.on('click', e => {
        L.DomEvent.stopPropagation(e); // impede popup de delimitação
        _selecionarCAR(f, layer);
      });
    }
  }).addTo(mapaL);

  _atualizarBadgeCAR();
  document.getElementById('car-filtros-wrap').style.display = 'flex';
}

// ── Filtros ───────────────────────────────────────────────────────────────
function aplicarFiltrosCAR(redesenhar = true){
  const sub    = document.getElementById('car-sel-sub')?.value  || 'todas';
  const checks = document.querySelectorAll('[data-car-status]');
  const ativos = new Set([...checks].filter(c => c.checked).map(c => c.dataset.carStatus));

  _carVisiveis = _carFeatures.filter(f => {
    const p = f.properties || {};
    if(sub !== 'todas' && p._subbacia !== sub) return false;
    const key = _carStatusKey(p.condicao);
    if(!ativos.has(key)) return false;
    return true;
  });

  if(redesenhar) _aplicarCamadaCAR();
  else _atualizarBadgeCAR();
  if(typeof carAtualizarBotaoAnalise === 'function') carAtualizarBotaoAnalise();
}

function _atualizarBadgeCAR(){
  const badge = document.getElementById('car-count-badge');
  if(badge){
    badge.textContent = _carVisiveis.length.toLocaleString('pt-BR');
    badge.style.display = 'inline-flex';
  }
  // Stats block
  const sb = document.getElementById('car-stats-bloco');
  if(!sb) return;
  const areaTot = _carVisiveis.reduce((s,f) => s + (parseFloat(f.properties?.area)||0), 0);
  const porStatus = {};
  _carVisiveis.forEach(f => {
    const k = _carStatusKey(f.properties?.condicao);
    porStatus[k] = (porStatus[k]||0) + 1;
  });
  sb.innerHTML = `
    <div class="car-stat-row"><span>Imóveis visíveis</span><span class="car-stat-val">${_carVisiveis.length.toLocaleString('pt-BR')}</span></div>
    <div class="car-stat-row"><span>Área total declarada</span><span class="car-stat-val">${areaTot.toLocaleString('pt-BR',{maximumFractionDigits:0})} ha</span></div>
    ${porStatus.ativo     ? `<div class="car-stat-row"><span style="color:var(--sucesso)">● Ativo</span><span class="car-stat-val">${porStatus.ativo}</span></div>` : ''}
    ${porStatus.aguardando? `<div class="car-stat-row"><span style="color:var(--aviso)">● Aguardando</span><span class="car-stat-val">${porStatus.aguardando}</span></div>` : ''}
    ${porStatus.analise   ? `<div class="car-stat-row"><span style="color:var(--azul-medio)">● Em análise</span><span class="car-stat-val">${porStatus.analise}</span></div>` : ''}`;
}

// ── Seleção de imóvel ─────────────────────────────────────────────────────
function _selecionarCAR(f, layer){
  // Resetar anterior
  if(_carSelecionado) _carSelecionado.setStyle(_estiloCAR(_carSelecionado.feature || f, false, false));
  _carSelecionado = layer;
  layer.setStyle(_estiloCAR(f, false, true));
  layer.bringToFront();
  abrirDetalhesCAR(f);
}

// ── Carregar marcados/estilos do banco ────────────────────────────────────
async function _carregarMarcados(){
  const { data } = await db.from('car_marcados').select('*');
  _carMarcados = new Map((data||[]).map(r => [r.cod_imovel, r]));
  _atualizarContadorPins();
}

function _atualizarContadorPins(){
  const n = _carMarcados.size;
  ['car-pin-count-tab'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.textContent = n;
  });
}

// ── Abas do painel de detalhe ─────────────────────────────────────────────
function abaCarDet(aba){
  _carDetAba = aba;
  _atualizarAbas();
  _renderCarDetBody();
}

function _renderCarDetBody(){
  const bod = document.getElementById('car-det-body');
  if(!bod) return;
  if(_carDetAba === 'atributos')          bod.innerHTML = _htmlCarAtributos(_carAbertoFeat);
  else if(_carDetAba === 'diagnostico') { bod.innerHTML = _htmlCarDiagLoading(); _iniciarDiagnosticoCAR(_carAbertoFeat); }
  else if(_carDetAba === 'prodes')      { bod.innerHTML = _htmlProdesLoading(); _iniciarProdesCAR(_carAbertoFeat); }
  else if(_carDetAba === 'projeto')     { bod.innerHTML = cpjHtmlAbaCarregando(); cpjRenderAba(_carAbertoFeat); }
  else if(_carDetAba === 'estilo')        bod.innerHTML = _htmlCarEstilo(_carAbertoFeat);
  else if(_carDetAba === 'marcados')      bod.innerHTML = _htmlCarMarcados();
}

// ── Aba Atributos ─────────────────────────────────────────────────────────
function _htmlCarAtributos(f){
  if(!f) return '<div class="cd-vazio">Nenhum imóvel selecionado.</div>';
  const p   = f.properties || {};
  const cod = p.cod_imovel;
  const key = _carStatusKey(p.condicao);
  const labels = { ativo:'Ativo', aguardando:'Aguardando análise', analise:'Em análise', outro: p.condicao || 'Outra situação' };
  const f2  = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f4  = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:4});
  const fDt = d => d ? new Date(d).toLocaleDateString('pt-BR') : '—';
  const ln  = (r, v) => `<div class="cd-ln"><span>${r}</span><span>${v}</span></div>`;

  // Nome do titular e documento: só quando a pessoa pede (cada consulta fica registrada)
  const local      = _carDadosLocais.get(cod);
  const consultado = _carDadosLocais.has(cod);
  const area   = local?.num_area_i ? f4(local.num_area_i) : f2(p.area);
  const modulo = local?.num_modulo ? f4(local.num_modulo) : f2(p.m_fiscal);
  const sicar  = { AT:'Ativo', PE:'Pendente', SU:'Suspenso', CA:'Cancelado' }[p.status_imovel] || p.status_imovel || '';
  const classe = local?.nome_class;
  const clsClasse = { 'Verde':'cd-bom', 'Amarelo':'cd-aviso', 'Vermelho':'cd-ruim' }[classe] || 'cd-sec2';

  const cadastro = _carDadosCarregando === cod
    ? `<div class="cd-nota"><span class="cd-giro" style="width:14px;height:14px;border-width:2px"></span><span>Consultando os dados cadastrais…</span></div>`
    : !consultado
    ? `<div class="cd-nota">${mpIc('info')}<span>O nome do titular e o documento ficam guardados à parte; cada consulta fica registrada.</span></div>
       <div class="cd-acoes"><button type="button" class="btn btn-outline" onclick="carVerDadosCadastrais()">${mpIc('olho')}<span>Ver titular e documento</span></button></div>`
    : !local
    ? `<div class="cd-nota">${mpIc('info')}<span>Este imóvel não está na base cadastral do SICAR importada na plataforma.</span></div>`
    : [
        local.nom_imovel       ? ln('Nome do imóvel', esc(local.nom_imovel)) : '',
        local.nome_compl       ? ln('Titular', esc(local.nome_compl)) : '',
        local.cpf_cnpj_mascara ? ln('CPF/CNPJ', `<span class="cd-mono">${esc(local.cpf_cnpj_mascara)}</span>`) : '',
        local.tipo_docum       ? ln('Relação jurídica', esc(local.tipo_docum)) : '',
        local.nome_docum       ? ln('Documento', esc(local.nome_docum)) : '',
        local.condicao_i       ? ln('Situação no cadastro', esc(local.condicao_i)) : '',
        classe                 ? ln('Classificação ambiental', `<span class="${clsClasse}"><i class="cd-bola"></i>${esc(classe)}</span>`) : '',
      ].join('');

  return `
  <div class="cd-g2">
    <div class="cd-num"><div class="cd-rot">Área declarada</div><div class="cd-val">${area} ha</div><div class="cd-sub">${modulo} módulo(s) fiscal(is)</div></div>
    <div class="cd-num"><div class="cd-rot">Situação</div><div style="margin-top:7px"><span class="cd-selo cd-${key}">${esc(labels[key])}</span></div>
      ${sicar ? `<div class="cd-sub" style="margin-top:6px">${esc(sicar)} no SICAR</div>` : ''}</div>
  </div>
  <div class="cd-bloco"><div class="cd-rot">Cadastro</div>${cadastro}</div>
  <div class="cd-bloco"><div class="cd-rot">Localização</div>
    ${ln('Município', esc((local?.nom_munici || p.municipio || '—') + ' · ' + (p.uf || 'AC')))}
    ${ln('Unidade de Conservação', p._uc ? esc(p._uc) : (_carUCAtual ? esc(_carUCAtual) : 'Fora de UC'))}
    ${ln('Sub-bacia', esc(p._subbacia || 'Não identificada'))}
    ${ln('Tipo de imóvel', esc(p.tipo_imovel || '—'))}
  </div>
  <div class="cd-bloco"><div class="cd-rot">Datas</div>
    ${ln('Cadastro', fDt(p.dat_criacao))}
    ${ln('Última atualização', fDt(p.data_atualizacao))}
  </div>
  <div class="cd-bloco"><a class="cd-link" href="https://consultapublica.car.gov.br/publico/imoveis/index?idImovel=${encodeURIComponent(cod || '')}" target="_blank" rel="noopener">Ver na consulta pública do SICAR ${mpIc('externo')}</a></div>`;
}

// Nome do titular e documento sob pedido (fn_car_dados_imovel registra cada consulta)
let _carDadosCarregando = null;
async function carVerDadosCadastrais(){
  const cod = _carAbertoCod;
  if(!cod) return;
  _carDadosCarregando = cod;
  if(_carDetAba === 'atributos') _renderCarDetBody();
  const r = await _buscarDadosLocais(cod);
  _carDadosCarregando = null;
  if(r === null && !_carDadosLocais.has(cod)) toast('Não foi possível consultar os dados cadastrais.', 'error');
  if(_carAbertoCod !== cod) return;
  _carAtualizarTitulo();
  if(_carDetAba === 'atributos') _renderCarDetBody();
}

// Título do painel: nome do imóvel (se já consultado) ou o tipo e o município
function _carAtualizarTitulo(){
  const el = document.getElementById('car-det-titulo');
  if(!el || !_carAbertoFeat) return;
  const p = _carAbertoFeat.properties || {};
  const local = _carDadosLocais.get(p.cod_imovel);
  const tipos = { IRU:'Imóvel rural', AST:'Assentamento (área coletiva)', PCT:'Território de povo tradicional' };
  el.textContent = local?.nom_imovel || ((tipos[p.tipo_imovel] || 'Imóvel rural') + (p.municipio ? ' em ' + p.municipio : ''));
}

// ── Aba Estilo individual ─────────────────────────────────────────────────
function _htmlCarEstilo(f){
  if(!f) return '<div class="cd-vazio">Selecione um imóvel primeiro.</div>';
  const cod    = f.properties?.cod_imovel;
  const custom = _carMarcados.get(cod) || {};
  const corBase= _carCor(_carStatusKey(f.properties?.condicao));
  const fill   = custom.fill_color   || corBase;
  const fo     = custom.fill_opacity  != null ? Math.round(custom.fill_opacity * 100) : 18;
  const stroke = custom.stroke_color || corBase;
  const sw     = custom.stroke_width  != null ? custom.stroke_width : 1.5;
  // "Repetir estilo" — aparece quando há um estilo anterior de outro CAR
  const u = _carUltimoEstilo;
  const btnRepetir = u && u.cod_imovel !== cod ? `
    <div class="cd-cartao" style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
      <div style="flex:1;min-width:0">
        <div style="font-size:12px;font-weight:700;color:var(--txt)">Repetir o estilo anterior</div>
        <div class="cd-sub" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span class="cd-amostra" style="background:${esc(u.fill_color||'#9ca3af')};border:2px solid ${esc(u.stroke_color||'#9ca3af')}"></span>
          ${Math.round((u.fill_opacity ?? 0.18)*100)}% · borda ${u.stroke_width ?? 1.5} px
        </div>
      </div>
      <button type="button" onclick="_aplicarUltimoEstilo()" class="btn btn-outline" style="font-size:12px;flex-shrink:0">Aplicar</button>
    </div>` : '';

  return `
  ${btnRepetir}
  <div class="cd-nota" style="margin-bottom:12px">${mpIc('info')}<span>Muda a aparência deste imóvel no mapa. Vale para todos os usuários.</span></div>
  <div class="cd-rot" style="margin-bottom:4px">Preenchimento</div>
  <div class="car-style-row">
    <span class="car-style-lbl">Cor</span>
    <input type="color" value="${esc(fill)}" id="cs-fill" class="camada-color-mini" oninput="_previewCarEstilo()">
  </div>
  <div class="car-style-row">
    <span class="car-style-lbl">Opacidade</span>
    <input type="range" min="0" max="100" step="5" value="${fo}" id="cs-fo" class="car-style-slider"
      oninput="_previewCarEstilo();this.nextElementSibling.textContent=this.value+'%'">
    <span class="car-style-val">${fo}%</span>
  </div>
  <div class="cd-rot" style="margin:14px 0 4px">Borda</div>
  <div class="car-style-row">
    <span class="car-style-lbl">Cor</span>
    <input type="color" value="${esc(stroke)}" id="cs-stroke" class="camada-color-mini" oninput="_previewCarEstilo()">
  </div>
  <div class="car-style-row">
    <span class="car-style-lbl">Espessura</span>
    <input type="range" min="0.5" max="6" step="0.5" value="${sw}" id="cs-sw" class="car-style-slider"
      oninput="_previewCarEstilo();this.nextElementSibling.textContent=this.value+' px'">
    <span class="car-style-val">${sw} px</span>
  </div>
  <div class="cd-acoes" style="margin-top:16px">
    <button type="button" onclick="salvarCarEstilo()" class="btn btn-primary">Salvar estilo</button>
    <button type="button" onclick="restaurarCarEstilo()" class="btn btn-outline">Voltar ao padrão</button>
  </div>`;
}

// Aplica o último estilo salvo nos campos do formulário e faz preview ao vivo
function _aplicarUltimoEstilo(){
  if(!_carUltimoEstilo) return;
  const u = _carUltimoEstilo;
  const fo  = Math.round((u.fill_opacity ?? 0.18) * 100);
  const sw  = u.stroke_width ?? 1.5;
  const fillEl   = document.getElementById('cs-fill');
  const foEl     = document.getElementById('cs-fo');
  const foValEl  = foEl?.nextElementSibling;
  const strokeEl = document.getElementById('cs-stroke');
  const swEl     = document.getElementById('cs-sw');
  const swValEl  = swEl?.nextElementSibling;
  if(fillEl   && u.fill_color)   fillEl.value   = u.fill_color;
  if(foEl)                        foEl.value     = fo;
  if(foValEl)                     foValEl.textContent = fo + '%';
  if(strokeEl && u.stroke_color) strokeEl.value = u.stroke_color;
  if(swEl)                        swEl.value     = sw;
  if(swValEl)                     swValEl.textContent = sw + 'px';
  _previewCarEstilo(); // aplica visualmente no mapa
}

function _previewCarEstilo(){
  if(!_carAbertoFeat) return;
  const cod  = _carAbertoFeat.properties?.cod_imovel;
  const cur  = _carMarcados.get(cod) || {};
  const prev = {
    ...cur,
    fill_color:   document.getElementById('cs-fill')?.value   || cur.fill_color,
    fill_opacity: (document.getElementById('cs-fo')?.value    || 18) / 100,
    stroke_color: document.getElementById('cs-stroke')?.value || cur.stroke_color,
    stroke_width: parseFloat(document.getElementById('cs-sw')?.value || 1.5),
  };
  // Atualiza somente o layer deste CAR (preview ao vivo)
  _carLayer?.eachLayer(l => {
    if(l.feature?.properties?.cod_imovel !== cod) return;
    const isSel = _carSelecionado === l;
    _carMarcados.set(cod, prev); // temporário para o _estiloCAR funcionar
    l.setStyle(_estiloCAR(l.feature, false, isSel));
  });
}

async function salvarCarEstilo(){
  if(!_carAbertoFeat) return;
  const cod = _carAbertoFeat.properties?.cod_imovel;
  const p   = _carAbertoFeat.properties || {};
  const payload = {
    cod_imovel:   cod,
    fill_color:   document.getElementById('cs-fill')?.value   || null,
    fill_opacity: (document.getElementById('cs-fo')?.value    || 18) / 100,
    stroke_color: document.getElementById('cs-stroke')?.value || null,
    stroke_width: parseFloat(document.getElementById('cs-sw')?.value || 1.5),
    area:      parseFloat(p.area)    || null,
    municipio: p.municipio           || null,
    condicao:  p.condicao            || null,
    atualizado_em: new Date().toISOString(),
  };
  // Inclui fill_color/stroke_color mesmo que null (upsert limpa campos anteriores)
  const { error } = await db.from('car_marcados').upsert(payload, { onConflict:'cod_imovel' });
  if(error){ toast('Erro ao salvar: ' + error.message, 'error'); return; }
  _carMarcados.set(cod, payload);
  // Guarda como último estilo para o botão "Repetir"
  _carUltimoEstilo = {
    fill_color:   payload.fill_color,
    fill_opacity: payload.fill_opacity,
    stroke_color: payload.stroke_color,
    stroke_width: payload.stroke_width,
    cod_imovel:   cod,
  };
  _atualizarLayerCAR(cod);
  _atualizarBtnMarcar();
  _atualizarContadorPins();
  _renderCarDetBody(); // re-renderiza para mostrar o botão Repetir no próximo CAR
  toast('Estilo salvo!', 'success');
}

async function restaurarCarEstilo(){
  if(!_carAbertoFeat) return;
  const cod = _carAbertoFeat.properties?.cod_imovel;
  _carMarcados.delete(cod);
  await db.from('car_marcados').delete().eq('cod_imovel', cod);
  _atualizarLayerCAR(cod);
  _renderCarDetBody(); // re-render aba estilo com valores padrão
  _atualizarBtnMarcar();
  _atualizarContadorPins();
  toast('Estilo restaurado ao padrão', 'info');
}

// ── Aba Diagnóstico ───────────────────────────────────────────────────────
let _carDiagCache = new Map(); // cod_imovel → dados calculados

function _htmlCarDiagLoading(){
  return `<div class="cd-carregando"><div class="cd-giro"></div>Calculando o diagnóstico…<small>Cruzando o imóvel com ${camadas.filter(c=>c.geojson).length} camada(s) de delimitação</small></div>`;
}

async function _iniciarDiagnosticoCAR(f){
  if(!f) return;
  const cod = f.properties?.cod_imovel;
  if(!cod) return;

  // Usa cache se disponível
  if(_carDiagCache.has(cod)){
    if(_carAbertoCod === cod && _carDetAba === 'diagnostico')
      document.getElementById('car-det-body').innerHTML = _htmlCarDiagnostico(_carDiagCache.get(cod), f);
    return;
  }

  const dados = await _calcularDiagnosticoCAR(f);
  _carDiagCache.set(cod, dados);

  if(_carAbertoCod === cod && _carDetAba === 'diagnostico'){
    const bod = document.getElementById('car-det-body');
    if(bod) bod.innerHTML = _htmlCarDiagnostico(dados, f);
  }
}

async function _calcularDiagnosticoCAR(f){
  const p = f.properties || {};

  // Garante geometria válida
  let carPoly;
  try { carPoly = turf.feature(f.geometry); }
  catch(e){ return { erro: 'Geometria inválida para este imóvel.' }; }

  const carBbox = turf.bbox(carPoly);

  // Localiza camadas no array global
  const fonte = camadas.filter(c => c.geojson?.features);
  const findL = (...ts) => fonte.find(c => ts.some(t => c.nome?.toLowerCase().includes(t.toLowerCase())));
  const lDesm  = findL('desmatamento');
  const lFlor  = findL('florestal');
  const lAppA  = findL('antropizada');
  const lAppV  = findL('app vegetação','APP Vegetação');
  const lRest  = findL('restauração');
  const lNasc  = findL('nascentes');
  const lHidro = findL('hidrografia');
  const lSub   = findL('subbacias','Subbacias');

  // Helper: calcula área da interseção entre o CAR e features de uma camada (em ha)
  function intersectArea(layer){
    if(!layer) return 0;
    let total = 0;
    for(const feat of (layer.geojson.features || [])){
      // Pré-filtro por bbox para performance
      try{
        const fb = turf.bbox(feat);
        if(fb[2] < carBbox[0] || fb[0] > carBbox[2] || fb[3] < carBbox[1] || fb[1] > carBbox[3]) continue;
        const inter = turf.intersect(carPoly, turf.feature(feat.geometry));
        if(inter) total += turf.area(inter);
      }catch(_){}
    }
    return total / 10000; // m² → ha
  }

  // Helper: conta features de ponto/polígono dentro ou que intersectam o CAR
  function countIntersect(layer){
    if(!layer) return 0;
    let n = 0;
    for(const feat of (layer.geojson.features || [])){
      try{
        const fb = turf.bbox(feat);
        if(fb[2] < carBbox[0] || fb[0] > carBbox[2] || fb[3] < carBbox[1] || fb[1] > carBbox[3]) continue;
        if(turf.booleanIntersects(carPoly, turf.feature(feat.geometry))) n++;
      }catch(_){}
    }
    return n;
  }

  // Sub-bacia (centroide do CAR)
  let subbacia = p._subbacia || null;
  if(!subbacia && lSub){
    try{
      const cent = turf.centroid(carPoly);
      for(const sb of (lSub.geojson.features || [])){
        if(turf.booleanPointInPolygon(cent, turf.feature(sb.geometry))){
          subbacia = sb.properties?.name || sb.properties?.Name || null;
          break;
        }
      }
    }catch(_){}
  }

  // Hidrografia: filtra segmentos que intersectam o CAR
  const hidroSegmentos = [];
  if(lHidro){
    for(const feat of (lHidro.geojson.features || [])){
      try{
        const fb = turf.bbox(feat);
        if(fb[2] < carBbox[0] || fb[0] > carBbox[2] || fb[3] < carBbox[1] || fb[1] > carBbox[3]) continue;
        if(turf.booleanIntersects(carPoly, turf.feature(feat.geometry))){
          hidroSegmentos.push(feat);
        }
      }catch(_){}
    }
  }
  const hidroComp   = hidroSegmentos.reduce((s,f) => s + (parseFloat(f.properties?.LENGTH)||0), 0) / 1000; // km
  const hidroInterm = hidroSegmentos.filter(f => /intermit/i.test(f.properties?.REGIME||'')).length;
  const hidroPerene = hidroSegmentos.filter(f => /peren/i.test(f.properties?.REGIME||'')).length;
  const hidroNomes  = [...new Set(hidroSegmentos.map(f=>(f.properties?.NOME_1||'').trim()).filter(Boolean))];

  // Métricas de área
  const areaCAR  = parseFloat(p.area) || turf.area(carPoly) / 10000;
  const desmat   = intersectArea(lDesm);
  const floresta = intersectArea(lFlor);
  const appA     = intersectArea(lAppA);
  const appV     = intersectArea(lAppV);
  const restaur  = intersectArea(lRest);
  const nascentes= countIntersect(lNasc);

  // Percentuais
  const pctDesmat  = areaCAR > 0 ? desmat   / areaCAR * 100 : 0;
  const pctFloresta= areaCAR > 0 ? floresta / areaCAR * 100 : 0;
  const appTotal   = appA + appV;
  const pctAppDeg  = appTotal > 0 ? appA / appTotal * 100 : 0;
  const deficit    = desmat - restaur;

  // Classificação de risco
  const risco = pctDesmat > 30 || pctAppDeg > 60 ? 'Alto' :
                pctDesmat > 15 || pctAppDeg > 35 ? 'Médio' : 'Baixo';
  const prioridade = deficit > 5 || pctDesmat > 20 ? 'Alta' :
                     deficit > 0 || pctDesmat > 8  ? 'Média' : 'Baixa';

  // ── Camadas adicionais: todas as demais camadas ativas ─────────────────
  const camadasConhecidas = new Set([lDesm,lFlor,lAppA,lAppV,lRest,lNasc,lHidro,lSub].filter(Boolean));
  const camadasAdicionais = [];

  for(const cam of fonte.filter(c => !camadasConhecidas.has(c) && (c.geojson?.features?.length||0) > 0)){
    const feats   = cam.geojson.features;
    const tipoGeo = feats[0]?.geometry?.type || '';
    const ehPoly  = /Polygon/i.test(tipoGeo);
    const ehLinha = /Line/i.test(tipoGeo);
    const ehPonto = /Point/i.test(tipoGeo);

    let areaHa = 0, contagem = 0, comprKm = 0;
    const fDentro = [];

    for(const feat of feats){
      if(!feat.geometry) continue;
      try{
        const fb = turf.bbox(feat);
        if(fb[2]<carBbox[0]||fb[0]>carBbox[2]||fb[3]<carBbox[1]||fb[1]>carBbox[3]) continue;
        if(ehPoly){
          const inter = turf.intersect(carPoly, turf.feature(feat.geometry));
          if(inter){ const ha = turf.area(inter)/10000; if(ha>0.01){ areaHa+=ha; contagem++; fDentro.push(feat); } }
        } else if(ehLinha){
          if(turf.booleanIntersects(carPoly, turf.feature(feat.geometry))){
            comprKm += (parseFloat(feat.properties?.LENGTH||feat.properties?.COMPRIMENTO||feat.properties?.comp_km||0));
            contagem++; fDentro.push(feat);
          }
        } else if(ehPonto){
          if(turf.booleanPointInPolygon(turf.centroid(turf.feature(feat.geometry)), carPoly)){
            contagem++; fDentro.push(feat);
          }
        }
      }catch(_){}
    }
    if(contagem === 0) continue;

    const pctCam = areaHa>0 && areaCAR>0 ? areaHa/areaCAR*100 : 0;

    // Extrai propriedade mais representativa para agrupar por tipo/classe
    const propKeys = ['tipo','classe','category','type','nome','name','NOME','TIPO','CLASSE','uso','USO','descricao','DESCRICAO'];
    const propKey  = propKeys.find(k => fDentro.some(ft => ft.properties?.[k]));
    const valores  = propKey
      ? [...new Set(fDentro.map(ft => ft.properties?.[propKey]).filter(Boolean))].slice(0,5)
      : [];

    camadasAdicionais.push({
      nome: cam.nome, cor: cam.cor||'#6b7280',
      tipo: ehPoly?'poligono':ehLinha?'linha':'ponto',
      areaHa, pctCam, comprKm, contagem, valores, propKey,
    });
  }

  return {
    subbacia, areaCAR, desmat, floresta, appA, appV, restaur, nascentes,
    pctDesmat, pctFloresta, appTotal, pctAppDeg, deficit, risco, prioridade,
    hidro: { total: hidroSegmentos.length, comprimento: hidroComp,
             intermitentes: hidroInterm, perenes: hidroPerene, nomes: hidroNomes },
    camadasAdicionais,
  };
}

function _htmlCarDiagnostico(d, f){
  if(!d || d.erro) return `<div class="cd-vazio">${mpIc('info')}<strong>${esc(d?.erro || 'Não foi possível calcular o diagnóstico.')}</strong>Confira se as camadas de delimitação estão ligadas no mapa.</div>`;

  const p  = f?.properties || {};
  const local = _carDadosLocais.get(p.cod_imovel) || {};
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const ln = (r, v) => `<div class="cd-ln"><span>${r}</span><span>${v}</span></div>`;

  // PRODES como fonte principal de desmatamento
  const prodes = _carProdesCache.get(p.cod_imovel);
  const temProdes = prodes && !prodes.erro;
  const desmatPrincipal = temProdes ? prodes.totalGeral : d.desmat;
  const pctD = d.areaCAR > 0 ? desmatPrincipal / d.areaCAR * 100 : d.pctDesmat;
  const fonteDesmat = temProdes ? 'PRODES (INPE)' : 'camadas da plataforma';

  // Risco e prioridade recalculados com base na fonte principal
  const altoRisco = pctD > 30 || d.pctAppDeg > 60, medioRisco = pctD > 15 || d.pctAppDeg > 35;
  const riscoFinal = altoRisco ? 'Alto' : medioRisco ? 'Médio' : 'Baixo';
  const clsRisco   = altoRisco ? 'cd-ruim' : medioRisco ? 'cd-aviso' : 'cd-bom';
  const deficitFinal = desmatPrincipal - d.restaur;
  const priorFinal = deficitFinal > 5 || pctD > 20 ? 'Alta' : deficitFinal > 0 || pctD > 8 ? 'Média' : 'Baixa';
  const clsPrior   = priorFinal === 'Alta' ? 'cd-ruim' : priorFinal === 'Média' ? 'cd-aviso' : 'cd-bom';
  const clsDesmat  = pctD > 25 ? 'cd-ruim' : pctD > 10 ? 'cd-aviso' : 'cd-bom';
  const clsApp     = d.pctAppDeg > 50 ? 'cd-ruim' : d.pctAppDeg > 30 ? 'cd-aviso' : 'cd-bom';
  const pctAppV    = d.appTotal > 0 ? d.appV / d.appTotal * 100 : 0;
  const texto      = _gerarTextoCarDiag(d, p, local);

  const num = (rot, val, sub, cls, pct) => `
    <div class="cd-num cd-fino"><div class="cd-rot">${rot}</div>
      <div class="cd-val cd-m ${cls}">${val}</div><div class="cd-sub">${sub}</div>
      <div class="cd-trilho ${cls}"><i style="width:${Math.min(100, Math.max(0, pct || 0)).toFixed(1)}%"></i></div></div>`;

  const camadasAd = d.camadasAdicionais?.length ? `
  <div class="cd-bloco"><div class="cd-rot">Outras camadas no imóvel (${d.camadasAdicionais.length})</div>
    ${d.camadasAdicionais.map(c => {
      const val = c.tipo === 'poligono' ? `${f2(c.areaHa)} ha · ${f1(c.pctCam)}%`
                : c.tipo === 'linha'    ? `${c.contagem} trecho(s) · ${f2(c.comprKm)} km`
                : `${c.contagem} ponto(s)`;
      return `<div class="cd-ln"><span><i class="cd-bola" style="color:${esc(c.cor || '#9ca3af')}"></i>${esc(c.nome)}</span><span>${val}</span></div>
        ${c.valores.length ? `<div class="cd-sub" style="padding:0 0 6px 13px">${c.valores.map(v => esc(v)).join(' · ')}</div>` : ''}`;
    }).join('')}
  </div>` : '';

  return `
  <div class="cd-g2">
    ${num('Desmatado', f2(desmatPrincipal) + ' ha', f1(pctD) + '% da área · ' + fonteDesmat, clsDesmat, pctD)}
    ${num('Floresta', f2(d.floresta) + ' ha', f1(d.pctFloresta) + '% da área', 'cd-bom', d.pctFloresta)}
    ${num('APP degradada', f2(d.appA) + ' ha', f1(d.pctAppDeg) + '% da APP', clsApp, d.pctAppDeg)}
    ${num('APP preservada', f2(d.appV) + ' ha', f1(pctAppV) + '% da APP', 'cd-bom', pctAppV)}
  </div>
  ${temProdes && prodes.historico.totalHa > 0 ? `<div class="cd-sub" style="margin-top:8px">${f2(prodes.historico.totalHa)} ha do desmatamento são de antes de 2008.</div>` : ''}

  <div class="cd-bloco"><div class="cd-rot">Leitura</div>
    ${ln('Risco ambiental', `<strong class="${clsRisco}">${riscoFinal}</strong>`)}
    ${ln('Prioridade de restauração', `<strong class="${clsPrior}">${priorFinal}</strong>`)}
    ${ln('Restauração mapeada', f2(d.restaur) + ' ha')}
    ${ln('Desmatado menos restauração', `<strong class="${deficitFinal > 0 ? 'cd-ruim' : 'cd-bom'}">${f2(Math.abs(deficitFinal))} ha ${deficitFinal > 0 ? 'sem restauração' : 'de sobra'}</strong>`)}
  </div>

  <div class="cd-bloco"><div class="cd-rot">Água no imóvel</div>
    ${ln('Trechos de rio e igarapé', d.hidro.total)}
    ${ln('Comprimento', d.hidro.comprimento.toFixed(2).replace('.', ',') + ' km')}
    ${ln('Perenes · intermitentes', `${d.hidro.perenes} · ${d.hidro.intermitentes}`)}
    ${d.hidro.nomes.length ? ln('Cursos com nome', esc(d.hidro.nomes.join(', '))) : ''}
    ${ln('Nascentes', d.nascentes)}
  </div>

  ${texto ? `<div class="cd-bloco cd-texto"><div class="cd-rot" style="margin-bottom:6px">Diagnóstico</div>${texto}</div>` : ''}
  ${camadasAd}
  <div class="cd-bloco cd-nota">${mpIc('info')}<span>${temProdes
      ? 'Desmatamento pelo PRODES (INPE), a fonte oficial; as demais medidas são cálculos da plataforma sobre as camadas do mapa.'
      : 'Desmatamento pelas camadas da plataforma. Abra a aba PRODES para usar o dado oficial do INPE.'}${d.subbacia ? ' Sub-bacia: ' + esc(d.subbacia) + '.' : ''}</span></div>`;
}

// ── PRODES/INPE — Desmatamento por CAR ────────────────────────────────────
const PRODES_WFS  = 'https://terrabrasilis.dpi.inpe.br/geoserver/prodes-amazonia-nb/wfs';
const PRODES_TYPE = 'prodes-amazonia-nb:yearly_deforestation_biome';
let _carProdesCache = new Map(); // cod_imovel → dados

function _htmlProdesLoading(){
  return `<div class="cd-carregando"><div class="cd-giro"></div>Consultando o PRODES (INPE)…<small>Buscando o desmatamento dentro do imóvel</small></div>`;
}

async function _iniciarProdesCAR(f){
  if(!f) return;
  const cod = f.properties?.cod_imovel;
  if(!cod) return;

  if(_carProdesCache.has(cod)){
    if(_carAbertoCod === cod && _carDetAba === 'prodes')
      document.getElementById('car-det-body').innerHTML = _htmlProdes(_carProdesCache.get(cod), f);
    return;
  }

  const dados = await _fetchProdesCAR(f);
  _carProdesCache.set(cod, dados);

  if(_carAbertoCod === cod && _carDetAba === 'prodes'){
    const bod = document.getElementById('car-det-body');
    if(bod) { bod.innerHTML = _htmlProdes(dados, f); _sincProdesTabToggles(); }
  }
}

function _sincProdesTabToggles(){
  const ca = document.getElementById('prodes-tab-toggle-anual');
  const ch = document.getElementById('prodes-tab-toggle-hist');
  if(ca) ca.checked = !!_prodesCarLayers.anual;
  if(ch) ch.checked = !!_prodesCarLayers.hist;
}

// ── Camadas GeoJSON PRODES recortadas no(s) CAR(s) ───────────────────────
const _prodesCarLayers = { anual: null, hist: null };

function _toggleProdesCarLayer(tipo, ativo){
  // Remove camada existente
  if(_prodesCarLayers[tipo]){
    mapaL.removeLayer(_prodesCarLayers[tipo]);
    _prodesCarLayers[tipo] = null;
  }
  if(!ativo) return;

  // Coleta geometrias de todos os CARs com cache PRODES
  const allFeatures = [];
  _carProdesCache.forEach((dados, cod) => {
    if(dados.erro) return;
    const src = tipo === 'anual' ? dados.anual : dados.historico;
    (src.geojsonFeatures || []).forEach(f => allFeatures.push(f));
  });

  if(!allFeatures.length){
    toast('Nenhum polígono PRODES disponível. Abra a aba 🌳 PRODES em um imóvel CAR primeiro.', 'warning');
    // desmarca o checkbox
    const el = document.getElementById(`prodes-tab-toggle-${tipo === 'anual' ? 'anual' : 'hist'}`);
    if(el) el.checked = false;
    return;
  }

  const corFill   = tipo === 'anual' ? '#dc2626' : '#c2410c';
  const corStroke = tipo === 'anual' ? '#991b1b' : '#7c2d12';

  _prodesCarLayers[tipo] = L.geoJSON(
    { type: 'FeatureCollection', features: allFeatures },
    {
      style: {
        fillColor:   corFill,
        fillOpacity: 0.55,
        color:       corStroke,
        weight:      1,
        opacity:     0.9,
      },
      onEachFeature(feat, layer){
        const p   = feat.properties || {};
        const ha  = Number(p.ha_calc||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
        const ano = p.ano || p.year || '—';
        layer.bindTooltip(
          `<strong>PRODES ${tipo === 'anual' ? 'Anual' : 'Pré-2008'}</strong><br>Ano: ${ano}<br>Área: ${ha} ha`,
          { sticky: true, className: 'leaflet-tooltip' }
        );
      },
    }
  ).addTo(mapaL);

  // Traz para frente mas abaixo dos marcadores
  _prodesCarLayers[tipo].setZIndex ? _prodesCarLayers[tipo].setZIndex(200) : null;
}

// Remove camadas PRODES do CAR quando o painel fecha
function _limparProdesCarLayers(){
  ['anual','hist'].forEach(t => {
    if(_prodesCarLayers[t]){ mapaL.removeLayer(_prodesCarLayers[t]); _prodesCarLayers[t] = null; }
  });
}

async function _fetchProdesCAR(f){
  let carPoly;
  try { carPoly = turf.feature(f.geometry); }
  catch(e){ return { erro: 'Geometria inválida para este imóvel.' }; }

  const bb = turf.bbox(carPoly); // [minLon, minLat, maxLon, maxLat]
  // Margem de 0.01° (~1km) para capturar polígonos limítrofes
  const bbox = [bb[0]-0.01, bb[1]-0.01, bb[2]+0.01, bb[3]+0.01];

  // Chama via Edge Function (sem restrição CORS)
  const { data: { session } } = await db.auth.getSession();
  let data;
  try {
    const res = await fetch(SUPABASE_URL + '/functions/v1/prodes-proxy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (session?.access_token || ''),
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ bbox }),
      signal: AbortSignal.timeout(30000),
    });
    const json = await res.json();
    if(!res.ok || json.error) throw new Error(json.error || `HTTP ${res.status}`);
    data = json;
  } catch(e) {
    const msg = e.name === 'TimeoutError'
      ? 'Tempo limite atingido. O servidor INPE pode estar lento — tente novamente.'
      : (e.message || 'Erro desconhecido ao consultar o proxy PRODES.');
    return { erro: msg, link: 'https://terrabrasilis.dpi.inpe.br' };
  }

  const areaCAR = parseFloat(f.properties?.area) || turf.area(carPoly) / 10000;

  function calcIntersect(features){
    const porAno = {}; let totalHa = 0; let nIntersect = 0;
    const geojsonFeatures = []; // guarda geometrias intersectadas para renderização
    for(const feat of (features || [])){
      if(!feat.geometry) continue;
      try{
        const inter = turf.intersect(carPoly, turf.feature(feat.geometry));
        if(!inter) continue;
        const ha = turf.area(inter) / 10000;
        if(ha < 0.01) continue;
        const ano = String(feat.properties?.year || feat.properties?.ano
                 || feat.properties?.data_detec?.slice(0,4) || 'N/D');
        porAno[ano] = (porAno[ano] || 0) + ha;
        totalHa += ha;
        nIntersect++;
        geojsonFeatures.push({ ...inter, properties: { ...feat.properties, ha_calc: ha, ano } });
      }catch(_){}
    }
    return { porAno, totalHa, nIntersect, geojsonFeatures };
  }

  const anual     = calcIntersect(data.anual?.features);
  const historico = calcIntersect(data.historico?.features);
  const totalGeral = anual.totalHa + historico.totalHa;
  const anosAnual  = Object.keys(anual.porAno).sort();

  return {
    anual, historico, totalGeral, anosAnual, areaCAR,
    nFeaturesAnual:     data.anual?.features?.length || 0,
    nFeaturesHistorico: data.historico?.features?.length || 0,
  };
}

function _htmlProdes(d, f){
  if(d?.erro) return `
    <div class="cd-vazio" style="padding-bottom:14px">${mpIc('info')}<strong class="cd-ruim">Não foi possível obter os dados</strong>${esc(d.erro)}
      ${d.detalhe ? `<div class="cd-sub" style="margin-top:6px">${esc(d.detalhe)}</div>` : ''}</div>
    ${d.link ? `<div style="text-align:center"><a class="cd-link" href="${esc(d.link)}" target="_blank" rel="noopener">Abrir o TerraBrasilis ${mpIc('externo')}</a></div>` : ''}`;

  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const ln = (r, v) => `<div class="cd-ln"><span>${r}</span><span>${v}</span></div>`;

  const pctGeral = d.areaCAR > 0 ? d.totalGeral / d.areaCAR * 100 : 0;
  const pctAnual = d.areaCAR > 0 ? d.anual.totalHa / d.areaCAR * 100 : 0;
  const pctHist  = d.areaCAR > 0 ? d.historico.totalHa / d.areaCAR * 100 : 0;
  const semDados = d.totalGeral === 0;
  const clsGeral = semDados ? 'cd-bom' : pctGeral > 10 ? 'cd-ruim' : 'cd-aviso';

  const maxAnualHa = Math.max(...Object.values(d.anual.porAno), 0.01);
  const anos = d.anosAnual.map(ano => {
    const ha = d.anual.porAno[ano];
    return `<div class="cd-ano"><span>${ano}</span><div class="cd-trilho cd-ruim"><i style="width:${(ha / maxAnualHa * 100).toFixed(1)}%"></i></div><span>${f2(ha)} ha</span></div>`;
  }).join('');

  return `
  <div class="cd-num"><div class="cd-rot">Desmatado no imóvel (PRODES)</div>
    <div class="cd-val ${clsGeral}">${f2(d.totalGeral)} ha</div>
    <div class="cd-sub">${f1(pctGeral)}% da área declarada (${f2(d.areaCAR)} ha)</div>
    <div class="cd-trilho ${clsGeral}"><i style="width:${Math.min(100, pctGeral).toFixed(1)}%"></i></div>
  </div>

  ${semDados ? `<div class="cd-bloco cd-nota cd-bom">${mpIc('info')}<span>Nenhum polígono de desmatamento do PRODES dentro deste imóvel.</span></div>` : `
  <div class="cd-bloco cd-g2">
    <div class="cd-num cd-fino"><div class="cd-rot">Até 2007</div><div class="cd-val cd-m">${f2(d.historico.totalHa)} ha</div>
      <div class="cd-sub">${f1(pctHist)}% da área · antes do monitoramento anual</div></div>
    <div class="cd-num cd-fino"><div class="cd-rot">De 2008 até hoje</div><div class="cd-val cd-m cd-ruim">${f2(d.anual.totalHa)} ha</div>
      <div class="cd-sub">${f1(pctAnual)}% da área · ${d.anosAnual.length} ano(s) com registro</div></div>
  </div>
  ${d.anosAnual.length ? `<div class="cd-bloco"><div class="cd-rot" style="margin-bottom:8px">Por ano</div><div class="cd-anos">${anos}</div></div>` : ''}`}

  <div class="cd-bloco"><div class="cd-rot">Polígonos do PRODES</div>
    ${ln('Até 2007 que tocam o imóvel', `${d.historico.nIntersect} de ${d.nFeaturesHistorico}`)}
    ${ln('Anuais que tocam o imóvel', `${d.anual.nIntersect} de ${d.nFeaturesAnual}`)}
  </div>

  <div class="cd-bloco"><div class="cd-rot" style="margin-bottom:2px">Mostrar no mapa</div>
    <div class="cd-sub" style="margin-bottom:4px">Só a parte dentro deste imóvel.</div>
    <label class="cd-chk"><input type="checkbox" id="prodes-tab-toggle-anual" onchange="_toggleProdesCarLayer('anual',this.checked)">
      <span class="cd-amostra" style="background:#dc2626"></span>Desmatamento anual (2008 até hoje)</label>
    <label class="cd-chk"><input type="checkbox" id="prodes-tab-toggle-hist" onchange="_toggleProdesCarLayer('hist',this.checked)">
      <span class="cd-amostra" style="background:#c2410c"></span>Acumulado até 2007</label>
  </div>

  <div class="cd-bloco cd-nota">${mpIc('info')}<span>O PRODES tem resolução de 30 m (Landsat e Sentinel-2); margem de erro de 5 a 15%. Para uso oficial, consulte o INPE.
    <a class="cd-link" style="font-size:11px" href="https://terrabrasilis.dpi.inpe.br/app/dashboard/deforestation/biomes/amazon/increments" target="_blank" rel="noopener">Painel do PRODES ${mpIc('externo')}</a></span></div>`;
}

function _gerarTextoCarDiag(d, p, local){
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});
  let t = [];

  // Situação do desmatamento — usa PRODES como fonte principal quando disponível
  const prodesD = _carProdesCache.get(p.cod_imovel);
  const temProdesD = prodesD && !prodesD.erro;
  const desmatRef  = temProdesD ? prodesD.totalGeral : d.desmat;
  const areaRef    = d.areaCAR || parseFloat(p.area) || 1;
  const pctRef     = desmatRef / areaRef * 100;
  const fonteLabel = temProdesD ? 'PRODES/INPE' : 'camadas locais';

  if(pctRef > 30)
    t.push(`⚠️ <strong>Desmatamento crítico</strong>: ${f2(desmatRef)} ha (${f1(pctRef)}% da área) registrados pelo ${fonteLabel} — situação crítica que demanda intervenção imediata.`);
  else if(pctRef > 10)
    t.push(`🟡 <strong>Desmatamento moderado</strong>: ${f2(desmatRef)} ha (${f1(pctRef)}%) segundo o ${fonteLabel}, com pressão antrópica significativa.`);
  else if(desmatRef > 0)
    t.push(`✅ <strong>Desmatamento baixo</strong>: apenas ${f2(desmatRef)} ha (${f1(pctRef)}%) registrados pelo ${fonteLabel}.`);

  if(temProdesD && prodesD.historico.totalHa > 0 && prodesD.anual.totalHa > 0){
    t.push(`📡 <strong>Detalhamento PRODES</strong>: ${f2(prodesD.historico.totalHa)} ha acumulados antes de 2008 (passivo histórico) + ${f2(prodesD.anual.totalHa)} ha detectados entre 2008 e ${prodesD.anosAnual[prodesD.anosAnual.length-1] || 'hoje'} (monitoramento anual por satélite).`);
  }

  // Vegetação remanescente
  if(d.floresta > 0)
    t.push(`🌿 <strong>Floresta remanescente</strong>: ${f2(d.floresta)} ha (${f1(d.pctFloresta)}% da propriedade) ainda com cobertura florestal${d.pctFloresta < 20 ? ' — fragmento isolado com risco de perda de conectividade ecológica' : ''}.`);

  // APP
  if(d.appTotal > 0){
    if(d.pctAppDeg > 50)
      t.push(`🔴 <strong>APP em situação crítica</strong>: ${f2(d.appA)} ha (${f1(d.pctAppDeg)}%) degradados — exposição dos cursos d'água à erosão e assoreamento.`);
    else if(d.pctAppDeg > 25)
      t.push(`🟡 <strong>APP parcialmente degradada</strong>: ${f2(d.appA)} ha (${f1(d.pctAppDeg)}%) sem cobertura vegetal — recomenda-se restauração da vegetação ciliar.`);
    else
      t.push(`✅ <strong>APP relativamente preservada</strong>: apenas ${f2(d.appA)} ha (${f1(d.pctAppDeg)}%) degradados.`);
  }

  // Nascentes
  if(d.nascentes > 0)
    t.push(`💧 <strong>${d.nascentes} nascente(s)</strong> identificada(s) na propriedade ou adjacência imediata${d.appA > 0 ? ' — presença de APP degradada próxima configura risco hídrico' : ''}.`);

  // Hidrografia
  if(d.hidro.total > 0){
    const msg = `💧 <strong>${d.hidro.total} segmento(s) hídrico(s)</strong> (${d.hidro.comprimento.toFixed(1)} km) cortam a propriedade`;
    if(d.hidro.intermitentes > 0 && d.pctAppDeg > 30)
      t.push(msg + ` — ${d.hidro.intermitentes} intermitente(s), indicando vulnerabilidade sazonal agravada pela APP degradada.`);
    else
      t.push(msg + '.');
  }

  // Restauração
  if(d.deficit > 5)
    t.push(`🌱 <strong>Déficit de restauração</strong>: ${f2(d.deficit)} ha desmatados além do mapeamento de restauração proposta — necessário ampliar ações de recuperação.`);
  else if(d.restaur > 0)
    t.push(`🌱 <strong>Área de restauração proposta</strong>: ${f2(d.restaur)} ha mapeados para recuperação.`);

  // Classificação SICAR
  if(local.nome_class){
    const classMsgs = {
      'Verde': '✅ Classificado como <strong>Verde</strong> no SICAR — imóvel em conformidade com o Código Florestal.',
      'Amarelo': '🟡 Classificado como <strong>Amarelo</strong> no SICAR — pendências de regularização ambiental a resolver.',
      'Vermelho': '🔴 Classificado como <strong>Vermelho</strong> no SICAR — imóvel em <strong>não conformidade</strong> com o Código Florestal.',
      'Não Classificado': '⚪ <strong>Não classificado</strong> no SICAR — análise técnica pendente.',
    };
    if(classMsgs[local.nome_class]) t.push(classMsgs[local.nome_class]);
  }

  // Camadas adicionais detectadas
  if(d.camadasAdicionais?.length){
    d.camadasAdicionais.forEach(c => {
      const f2c = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
      const vStr = c.valores.length ? ` — classes identificadas: <em>${c.valores.map(v => esc(v)).join(', ')}</em>` : '';
      if(c.tipo === 'poligono' && c.areaHa > 0)
        t.push(`🗂 <strong>${esc(c.nome)}</strong>: ${f2c(c.areaHa)} ha (${Number(c.pctCam).toFixed(1)}% do imóvel) intersectam esta camada${vStr}.`);
      else if(c.tipo === 'linha' && c.contagem > 0)
        t.push(`🗂 <strong>${esc(c.nome)}</strong>: ${c.contagem} segmento(s) cortam o imóvel${c.comprKm>0?` — ${f2c(c.comprKm)} km total`:''}${vStr}.`);
      else if(c.tipo === 'ponto' && c.contagem > 0)
        t.push(`🗂 <strong>${esc(c.nome)}</strong>: ${c.contagem} ponto(s) dentro do imóvel${vStr}.`);
    });
  }

  // sem emoji: tira o símbolo do começo de cada frase e o da aba PRODES
  return t.map(s => `<p>${s.replace(/^[^\p{L}<]+/u, '').replace(/🌳\s?/gu, '')}</p>`).join('');
}

// ── Bloco PRODES embutido no Diagnóstico ──────────────────────────────────
function _htmlDiagProdes(cod, areaCAR){
  const prodes = _carProdesCache.get(cod);

  if(!prodes){
    return `<div style="padding:8px 12px;background:var(--cinza-50);border:1px dashed var(--borda-forte);border-radius:var(--raio);font-size:11px;color:var(--cinza-400);margin-bottom:8px;display:flex;align-items:center;gap:8px">
      <span>🌳</span>
      <span>Dados PRODES/INPE não carregados. Acesse a aba <strong>🌳 PRODES</strong> para carregar os dados oficiais de desmatamento.</span>
    </div>`;
  }

  if(prodes.erro){
    return `<div style="padding:8px 12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);font-size:11px;color:var(--erro);margin-bottom:8px">
      ⚠️ Dados PRODES indisponíveis: ${prodes.erro}
    </div>`;
  }

  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const area = areaCAR || 1;
  const pctHist  = f1(prodes.historico.totalHa / area * 100);
  const pctAnual = f1(prodes.anual.totalHa / area * 100);
  const pctTotal = f1(prodes.totalGeral / area * 100);
  const corTotal = prodes.totalGeral / area > 0.30 ? '#dc2626' : prodes.totalGeral / area > 0.10 ? '#d97706' : '#16a34a';

  return `
  <div style="border:1px solid var(--borda);border-radius:var(--raio);overflow:hidden;margin-bottom:8px">
    <div style="display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--cinza-50);border-bottom:1px solid var(--borda)">
      <span style="font-size:13px">🌳</span>
      <span style="font-size:10px;font-weight:700;color:var(--cinza-700);text-transform:uppercase;letter-spacing:.05em;flex:1">Monitoramento PRODES/INPE</span>
      <span style="font-size:9px;background:var(--erro-bg);color:var(--erro);border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:99px;padding:1px 6px;font-weight:600">Oficial</span>
    </div>
    <div style="padding:10px 12px;display:flex;flex-direction:column;gap:6px">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
        <div style="text-align:center;padding:6px;background:var(--treino-bg);border:1px solid color-mix(in srgb,var(--treino) 35%,transparent);border-radius:5px">
          <div style="font-size:13px;font-weight:700;color:var(--treino)">${f2(prodes.historico.totalHa)} ha</div>
          <div style="font-size:9px;color:var(--treino)">Pré-2008 (${pctHist}%)</div>
        </div>
        <div style="text-align:center;padding:6px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:5px">
          <div style="font-size:13px;font-weight:700;color:var(--erro)">${f2(prodes.anual.totalHa)} ha</div>
          <div style="font-size:9px;color:var(--erro)">Pós-2008 (${pctAnual}%)</div>
        </div>
        <div style="text-align:center;padding:6px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:5px">
          <div style="font-size:13px;font-weight:700;color:${corTotal}">${f2(prodes.totalGeral)} ha</div>
          <div style="font-size:9px;color:var(--cinza-500)">Total (${pctTotal}%)</div>
        </div>
      </div>
      ${prodes.anosAnual.length > 0 ? `
      <div style="font-size:10px;color:var(--cinza-500)">
        Anos com detecção: <strong style="color:var(--cinza-700)">${prodes.anosAnual.join(', ')}</strong>
      </div>` : ''}
      <div style="font-size:9px;color:var(--cinza-400);line-height:1.4">
        Fonte: PRODES/INPE via TerraBrasilis · Resolução 30m · Interseção geométrica com polígono CAR
      </div>
    </div>
  </div>`;
}

// ── Aba Marcados ──────────────────────────────────────────────────────────
function _htmlCarMarcados(){
  const lista = [..._carMarcados.entries()];
  if(!lista.length) return `<div class="cd-vazio">${mpIc('alfinete')}<strong>Nenhum imóvel marcado</strong>Abra um imóvel e clique em Marcar.</div>`;
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const areaTot = lista.reduce((s,[,r]) => s + (parseFloat(r.area)||0), 0);
  return `
  <div class="cd-num"><div class="cd-rot">Imóveis marcados</div><div class="cd-val cd-m">${lista.length}</div><div class="cd-sub">${f2(areaTot)} ha somados</div></div>
  <div class="cd-acoes">
    <button type="button" onclick="carRelatorioAbrir('marcados')" class="btn btn-outline">${mpIc('doc')}<span>Relatório</span></button>
    <button type="button" onclick="limparTodosMarcados()" class="btn btn-outline cd-perigo">${mpIc('lixo')}<span>Desmarcar todos</span></button>
  </div>
  <div class="cd-bloco">
  ${lista.map(([cod, r]) => `
    <div class="car-pin-item" onclick="irParaCAR('${esc(cod)}')" title="${esc(cod)}">
      ${mpIc('alfinete')}
      <div style="flex:1;min-width:0">
        <div class="cd-mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">…${esc(cod.slice(-12))}</div>
        <div class="cd-sub">${esc(r.municipio||'—')} · ${f2(r.area)} ha</div>
      </div>
      <button type="button" class="cd-ib" title="Desmarcar" aria-label="Desmarcar" onclick="event.stopPropagation();desmarcarCAR('${esc(cod)}')">${mpIc('x')}</button>
    </div>`).join('')}
  </div>
  <div class="cd-bloco cd-nota">${mpIc('info')}<span>Clique num imóvel para centralizar no mapa.</span></div>`;
}

// ── Marcar / desmarcar ────────────────────────────────────────────────────
async function toggleMarcarCAR(){
  if(!_carAbertoFeat) return;
  const cod = _carAbertoFeat.properties?.cod_imovel;
  if(_carMarcados.has(cod)){
    await desmarcarCAR(cod);
  } else {
    const p = _carAbertoFeat.properties || {};
    const payload = {
      cod_imovel: cod, area: parseFloat(p.area)||null,
      municipio: p.municipio||null, condicao: p.condicao||null,
      atualizado_em: new Date().toISOString(),
    };
    const { error } = await db.from('car_marcados').upsert(payload, { onConflict:'cod_imovel' });
    if(error){ toast('Erro: '+error.message,'error'); return; }
    _carMarcados.set(cod, payload);
    _atualizarLayerCAR(cod);
    _atualizarBtnMarcar();
    _atualizarContadorPins();
    if(_carDetAba==='marcados') _renderCarDetBody();
    toast('Imóvel marcado!','success');
  }
}

async function desmarcarCAR(cod){
  const { error } = await db.from('car_marcados').delete().eq('cod_imovel', cod);
  if(error){ toast('Erro: '+error.message,'error'); return; }
  _carMarcados.delete(cod);
  _atualizarLayerCAR(cod);
  if(cod === _carAbertoCod) _atualizarBtnMarcar();
  _atualizarContadorPins();
  if(_carDetAba==='marcados') _renderCarDetBody();
  toast('Marcação removida','info');
}

async function limparTodosMarcados(){
  if(!confirm(`Remover todos os ${_carMarcados.size} imóveis marcados?`)) return;
  const { error } = await db.from('car_marcados').delete().neq('cod_imovel','__nenhum__');
  if(error){ toast('Erro: '+error.message,'error'); return; }
  const cods = [..._carMarcados.keys()];
  _carMarcados.clear();
  cods.forEach(cod => _atualizarLayerCAR(cod));
  _atualizarBtnMarcar();
  _atualizarContadorPins();
  _renderCarDetBody();
  toast('Todos os marcados foram removidos','info');
}

// ── Navegar para CAR na lista ─────────────────────────────────────────────
function irParaCAR(cod){
  if(!_carLayer) return;
  let found = null;
  _carLayer.eachLayer(l => {
    if(!found && l.feature?.properties?.cod_imovel === cod) found = l;
  });
  if(!found){
    toast('Este imóvel está fora do filtro atual','warning'); return;
  }
  try{ mapaL.fitBounds(found.getBounds(), { maxZoom:17, padding:[30,30] }); } catch(_){}
  _selecionarCAR(found.feature, found);
}

// ── Atualizar style de um layer específico (sem re-render total) ──────────
function _atualizarLayerCAR(cod){
  if(!_carLayer) return;
  _carLayer.eachLayer(l => {
    if(l.feature?.properties?.cod_imovel !== cod) return;
    l.setStyle(_estiloCAR(l.feature, false, _carSelecionado === l));
  });
}

// ── Botões de marcação ────────────────────────────────────────────────────
function _atualizarBtnMarcar(){
  const cod     = _carAbertoFeat?.properties?.cod_imovel;
  const marcado = !!(cod && _carMarcados.has(cod));
  const btnFoot = document.getElementById('btn-car-marcar');
  const btnHdr  = document.getElementById('btn-car-pin-hdr');
  if(btnFoot){
    btnFoot.classList.toggle('cd-marcado', marcado);
    const s = btnFoot.querySelector('span');
    if(s) s.textContent = marcado ? 'Desmarcar' : 'Marcar';
  }
  if(btnHdr){
    btnHdr.classList.toggle('cd-marcado', marcado);
    const t = marcado ? 'Desmarcar este imóvel' : 'Marcar este imóvel';
    btnHdr.title = t; btnHdr.setAttribute('aria-label', t);
  }
}

// ── Abrir / fechar painel ─────────────────────────────────────────────────
async function abrirDetalhesCAR(f){
  // Limpa camadas PRODES do CAR anterior ao abrir um novo
  _limparProdesCarLayers();
  _carAbertoFeat = f;
  _carAbertoCod  = f.properties?.cod_imovel;
  const det = document.getElementById('car-det-panel');
  const cod = document.getElementById('car-det-codigo');
  const lnk = document.getElementById('car-det-link-sicar');
  if(!det) return;
  if(cod) cod.textContent = _carAbertoCod || '—';
  _carAtualizarTitulo();
  if(_carDetAba === 'marcados') _carDetAba = 'atributos';
  _atualizarAbas();
  _renderCarDetBody(); // render imediato com dados do WFS
  _atualizarBtnMarcar();
  if(typeof cpjAoAbrirImovel === 'function') cpjAoAbrirImovel(f); // marca a aba Projeto se o projeto trabalhou no imóvel
  if(lnk && _carAbertoCod)
    lnk.href = `https://consultapublica.car.gov.br/publico/imoveis/index?idImovel=${encodeURIComponent(_carAbertoCod)}`;
  det.classList.add('aberto');
  // O nome do titular não é buscado sozinho: a aba Dados oferece "Ver titular e documento"
  // (fn_car_dados_imovel registra cada consulta).
}

function _atualizarAbas(){
  document.querySelectorAll('.car-det-tab').forEach(b => {
    const ativa = b.dataset.tab === _carDetAba;
    b.classList.toggle('ativo', ativa);
    b.setAttribute('aria-selected', ativa ? 'true' : 'false');
  });
  // As seis abas não cabem na largura do painel: a faixa rola até a aba escolhida
  const faixa = document.querySelector('.car-det-tabs'), at = faixa?.querySelector('.car-det-tab.ativo');
  if(faixa && at){
    const l = at.offsetLeft - faixa.offsetLeft, r = l + at.offsetWidth;
    if(l < faixa.scrollLeft) faixa.scrollLeft = l - 8;
    else if(r > faixa.scrollLeft + faixa.clientWidth) faixa.scrollLeft = r - faixa.clientWidth + 8;
  }
}

function fecharDetalhesCAR(){
  document.getElementById('car-det-panel')?.classList.remove('aberto');
  if(_carSelecionado){
    try{ _carSelecionado.setStyle(_estiloCAR(_carSelecionado.feature||{properties:{}},false,false)); }catch(_){}
    _carSelecionado = null;
  }
  _carAbertoFeat = null;
  _carAbertoCod  = null;
  _limparProdesCarLayers();
}

// ── Relatório do CAR: js/mapa-car-relatorio.js (carRelatorioAbrir) ─────────

// ── Aba CAR no Relatório Analítico ────────────────────────────────────────
function _htmlRelCAR(d){
  if(!_carCarregado || !_carFeatures.length){
    return `<div style="padding:48px;text-align:center">
      <div style="font-size:40px;margin-bottom:12px">🏡</div>
      <div style="font-size:14px;font-weight:600;color:var(--cinza-700);margin-bottom:8px">Camada CAR não carregada</div>
      <div style="font-size:12px;color:var(--cinza-400);margin-bottom:16px">Ative a camada CAR no painel do mapa e reabra o relatório.</div>
      <button class="btn btn-primary" style="font-size:12px" onclick="fecharRelatorioAmbiental();document.getElementById('car-toggle').click()">Ativar camada CAR</button>
    </div>`;
  }

  const { subbacias } = d;
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});

  const totalCar  = _carFeatures.length;
  const totalArea = _carFeatures.reduce((s,f) => s + (parseFloat(f.properties?.area)||0), 0);
  const porStatus = {};
  _carFeatures.forEach(f => {
    const k = _carStatusKey(f.properties?.condicao);
    porStatus[k] = (porStatus[k]||0) + 1;
  });

  // Por sub-bacia
  const porSub = {};
  _carFeatures.forEach(f => {
    const sb = f.properties?._subbacia || '—';
    if(!porSub[sb]) porSub[sb] = { n:0, area:0, status:{} };
    porSub[sb].n++;
    porSub[sb].area += parseFloat(f.properties?.area)||0;
    const k = _carStatusKey(f.properties?.condicao);
    porSub[sb].status[k] = (porSub[sb].status[k]||0) + 1;
  });

  // Por APA
  const isf = _carFeatures.filter(f => f.properties?._apa === 'isf');
  const la  = _carFeatures.filter(f => f.properties?._apa === 'la');
  const fora= _carFeatures.filter(f => f.properties?._apa === 'fora');

  // KPIs APA coverage
  const coberturaISF = d.tot?.area > 0 ? (_carFeatures.filter(f=>f.properties?._apa==='isf').reduce((s,f)=>s+(parseFloat(f.properties?.area)||0),0) / d.tot.area * 100) : 0;

  return `
  <div class="rel-kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:16px">
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${totalCar.toLocaleString('pt-BR')}</div><div class="rel-kpi-lbl">Total de CARs na área</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${f2(totalArea)} ha</div><div class="rel-kpi-lbl">Área total declarada</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${isf.length}</div><div class="rel-kpi-lbl">CARs na APA ISF</div></div>
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${la.length}</div><div class="rel-kpi-lbl">CARs na APA Lago Amapá</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${(porStatus.aguardando||0).toLocaleString('pt-BR')}</div><div class="rel-kpi-lbl">Aguardando análise</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${f1(coberturaISF)}%</div><div class="rel-kpi-lbl">Cobertura CAR na APA ISF</div></div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
    <div class="rel-section">
      <div class="rel-section-title">📊 CARs por Situação</div>
      <div style="height:200px"><canvas id="chart-car-status"></canvas></div>
    </div>
    <div class="rel-section">
      <div class="rel-section-title">🗺 Distribuição por APA</div>
      <div style="height:200px"><canvas id="chart-car-apa"></canvas></div>
    </div>
  </div>

  <div class="rel-section">
    <div class="rel-section-title">🗂 CARs por Sub-bacia</div>
    <div style="overflow-x:auto;margin-top:4px">
      <table class="rel-table">
        <thead><tr>
          <th>Sub-bacia</th><th style="text-align:right">Nº CARs</th>
          <th style="text-align:right">Área declarada (ha)</th>
          <th style="text-align:right">Área sub-bacia (ha)</th>
          <th style="text-align:center">Cobertura CAR</th>
          <th style="text-align:center">Ativos</th><th style="text-align:center">Aguardando</th><th style="text-align:center">Em análise</th>
        </tr></thead>
        <tbody>
          ${Object.entries(porSub)
            .filter(([k]) => k !== '—')
            .sort((a,b) => b[1].n - a[1].n)
            .map(([nome, info]) => {
              const sbDados = subbacias?.find(s => s.nome === nome);
              const cobert  = sbDados?.area > 0 ? info.area / sbDados.area * 100 : null;
              return `<tr>
                <td style="font-weight:600">${esc(nome)}</td>
                <td style="text-align:right;font-weight:700">${info.n}</td>
                <td style="text-align:right">${f2(info.area)}</td>
                <td style="text-align:right;color:var(--cinza-400)">${sbDados ? f2(sbDados.area) : '—'}</td>
                <td style="text-align:center">${cobert != null ? `<span style="font-weight:700;color:${cobert>80?'#16a34a':cobert>50?'#d97706':'#dc2626'}">${f1(cobert)}%</span>` : '—'}</td>
                <td style="text-align:center;color:var(--sucesso)">${info.status.ativo||0}</td>
                <td style="text-align:center;color:var(--aviso)">${info.status.aguardando||0}</td>
                <td style="text-align:center;color:var(--azul-medio)">${info.status.analise||0}</td>
              </tr>`;
            }).join('')}
          ${porSub['—'] ? `<tr style="color:var(--cinza-400)">
            <td>Fora das sub-bacias</td>
            <td style="text-align:right">${porSub['—'].n}</td>
            <td style="text-align:right">${f2(porSub['—'].area)}</td>
            <td colspan="5" style="text-align:center">—</td>
          </tr>` : ''}
        </tbody>
      </table>
    </div>
  </div>`;
}

function _chartCarStatus(d){
  const ctx = document.getElementById('chart-car-status');
  if(!ctx || typeof Chart === 'undefined' || !_carFeatures.length) return;
  const porStatus = {};
  _carFeatures.forEach(f => { const k = _carStatusKey(f.properties?.condicao); porStatus[k] = (porStatus[k]||0)+1; });
  const ch = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels:['Ativo','Aguardando análise','Em análise','Outros'],
      datasets:[{ data:[porStatus.ativo||0, porStatus.aguardando||0, porStatus.analise||0, porStatus.outro||0],
        backgroundColor:['#16a34a','#d97706','#2563eb','#9ca3af'], borderWidth:2, borderColor:'#fff' }]
    },
    options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{position:'bottom',labels:{boxWidth:12,font:{size:11}}},
      tooltip:{callbacks:{label:c=>`${c.label}: ${Number(c.parsed).toLocaleString('pt-BR')}`}} } }
  });
  _relCharts.push(ch);
}

function _chartCarApa(){
  const ctx = document.getElementById('chart-car-apa');
  if(!ctx || typeof Chart === 'undefined' || !_carFeatures.length) return;
  const isf  = _carFeatures.filter(f=>f.properties?._apa==='isf').length;
  const la   = _carFeatures.filter(f=>f.properties?._apa==='la').length;
  const fora = _carFeatures.filter(f=>f.properties?._apa==='fora').length;
  const ch = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels:['APA Igarapé São Francisco','APA Lago do Amapá','Fora das APAs'],
      datasets:[{ data:[isf, la, fora], backgroundColor:['#16a34a','#0891b2','#d1d5db'], borderWidth:2, borderColor:'#fff' }]
    },
    options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{position:'bottom',labels:{boxWidth:12,font:{size:11}}},
      tooltip:{callbacks:{label:c=>`${c.label}: ${Number(c.parsed).toLocaleString('pt-BR')}`}} } }
  });
  _relCharts.push(ch);
}

// ── Diagnóstico da Sessão ─────────────────────────────────────────────────
let _diagSessaoBatchRunning = false;

function _htmlRelDiagnosticoSessao(d){
  const cached = [..._carDiagCache.entries()].filter(([,v]) => v && !v.erro);
  const total  = _carFeatures.length;
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});

  if(!_carCarregado || !total){
    return `<div style="padding:48px;text-align:center">
      <div style="font-size:40px;margin-bottom:12px">🔬</div>
      <div style="font-size:14px;font-weight:600;color:var(--cinza-700);margin-bottom:8px">Camada CAR não carregada</div>
      <div style="font-size:12px;color:var(--cinza-400)">Ative a camada CAR no painel do mapa e reabra o relatório.</div>
    </div>`;
  }

  // Agrega métricas de todos os diagnósticos no cache
  const agg = cached.reduce((s,[,v]) => {
    s.desmat   += v.desmat   || 0;
    s.floresta += v.floresta || 0;
    s.appA     += v.appA     || 0;
    s.appV     += v.appV     || 0;
    s.restaur  += v.restaur  || 0;
    s.nascentes+= v.nascentes|| 0;
    s.hidro    += v.hidro?.total || 0;
    return s;
  }, { desmat:0, floresta:0, appA:0, appV:0, restaur:0, nascentes:0, hidro:0 });
  const deficit = agg.desmat - agg.restaur;
  const appTotal = agg.appA + agg.appV;
  const pctAppDeg = appTotal > 0 ? agg.appA / appTotal * 100 : 0;

  // Ranking por risco
  const ranking = cached
    .map(([cod, v]) => {
      const feat = _carFeatures.find(f => f.properties?.cod_imovel === cod);
      const p = feat?.properties || {};
      return { cod, municipio: p.municipio||'—', area: parseFloat(p.area)||0,
               risco: v.risco, prioridade: v.prioridade,
               pctDesmat: v.pctDesmat, desmat: v.desmat, pctAppDeg: v.pctAppDeg };
    })
    .sort((a,b) => {
      const ord = { Alto:0, Médio:1, Baixo:2 };
      return (ord[a.risco]??3) - (ord[b.risco]??3) || b.pctDesmat - a.pctDesmat;
    });

  const altos  = ranking.filter(r => r.risco === 'Alto').length;
  const medios = ranking.filter(r => r.risco === 'Médio').length;
  const baixos = ranking.filter(r => r.risco === 'Baixo').length;

  const semDiag = total - cached.length;

  return `
  <!-- Barra de progresso -->
  <div style="background:var(--branco);border:1px solid var(--borda);border-radius:var(--raio-lg);padding:14px 18px;margin-bottom:16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap">
    <div style="flex:1;min-width:200px">
      <div style="font-size:12px;font-weight:600;color:var(--cinza-700);margin-bottom:6px">
        🔬 Diagnósticos calculados: <strong>${cached.length}</strong> de <strong>${total}</strong> CARs
      </div>
      <div style="height:8px;background:var(--borda);border-radius:4px;overflow:hidden">
        <div style="height:100%;width:${total>0?(cached.length/total*100).toFixed(1):0}%;background:linear-gradient(90deg,var(--verde),var(--sucesso));border-radius:4px;transition:width .4s"></div>
      </div>
      ${semDiag > 0 ? `<div style="font-size:10px;color:var(--cinza-400);margin-top:4px">${semDiag} imóvel(is) sem diagnóstico — clique em cada um no mapa ou use o cálculo em lote</div>` : '<div style="font-size:10px;color:var(--sucesso);margin-top:4px">✅ Todos os CARs com diagnóstico calculado</div>'}
    </div>
    <div style="display:flex;gap:7px;flex-shrink:0">
      <button id="btn-diag-batch" onclick="_calcularDiagBatch()" class="btn btn-primary" style="font-size:12px;display:flex;align-items:center;gap:5px">
        <span id="btn-diag-batch-ico">⚡</span> Calcular todos
      </button>
      ${cached.length > 0 ? `<button onclick="_exportarDiagCSV()" class="btn btn-outline" style="font-size:12px">📥 CSV</button>` : ''}
    </div>
  </div>

  ${cached.length === 0 ? `
  <div style="padding:48px;text-align:center;color:var(--cinza-400)">
    <div style="font-size:40px;margin-bottom:12px">🔬</div>
    <div style="font-size:14px;font-weight:600;margin-bottom:6px">Nenhum diagnóstico calculado ainda</div>
    <div style="font-size:12px;margin-bottom:16px">Clique em um imóvel CAR no mapa e acesse a aba Diagnóstico, ou use o botão "Calcular todos" acima.</div>
  </div>` : `

  <!-- KPIs agregados -->
  <div class="rel-kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(155px,1fr));margin-bottom:16px">
    <div class="rel-kpi rel-kpi-danger"><div class="rel-kpi-val">${f2(agg.desmat)} ha</div><div class="rel-kpi-lbl">Total Desmatado</div><div class="rel-kpi-sub">${cached.length} imóvel(is)</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${f2(agg.floresta)} ha</div><div class="rel-kpi-lbl">Total Florestal</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${f2(agg.appA)} ha</div><div class="rel-kpi-lbl">APP Degradada Total</div><div class="rel-kpi-sub">${f1(pctAppDeg)}% da APP</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${f2(agg.appV)} ha</div><div class="rel-kpi-lbl">APP Preservada Total</div></div>
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${f2(agg.restaur)} ha</div><div class="rel-kpi-lbl">Restauração Proposta</div></div>
    <div class="rel-kpi" style="${deficit>0?'border-color:color-mix(in srgb,var(--erro) 40%,transparent);background:var(--erro-bg)':'border-color:color-mix(in srgb,var(--sucesso) 40%,transparent);background:var(--sucesso-bg)'}">
      <div class="rel-kpi-val" style="color:${deficit>0?'#dc2626':'#16a34a'}">${f2(Math.abs(deficit))} ha</div>
      <div class="rel-kpi-lbl">${deficit>0?'Déficit':'Excedente'} de Restauração</div>
    </div>
  </div>

  <!-- Gráfico + Riscos -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
    <div class="rel-section">
      <div class="rel-section-title">📊 Distribuição de Risco Ambiental</div>
      <div style="height:200px"><canvas id="chart-diag-sessao-risco"></canvas></div>
      <div style="display:flex;justify-content:space-around;margin-top:10px;font-size:12px;text-align:center">
        <div><div style="font-size:22px;font-weight:700;color:var(--erro)">${altos}</div><div style="color:var(--cinza-500)">Risco Alto</div></div>
        <div><div style="font-size:22px;font-weight:700;color:var(--aviso)">${medios}</div><div style="color:var(--cinza-500)">Risco Médio</div></div>
        <div><div style="font-size:22px;font-weight:700;color:var(--sucesso)">${baixos}</div><div style="color:var(--cinza-500)">Risco Baixo</div></div>
      </div>
    </div>
    <div class="rel-section">
      <div class="rel-section-title">🌿 Cobertura por Uso do Solo</div>
      <div style="height:200px"><canvas id="chart-diag-sessao-uso"></canvas></div>
    </div>
  </div>

  <!-- Tabela ranking -->
  <div class="rel-section">
    <div class="rel-section-title" style="display:flex;align-items:center;justify-content:space-between">
      <span>🏆 Ranking por Risco Ambiental — ${ranking.length} imóvel(is) diagnosticado(s)</span>
      ${semDiag>0?`<span style="font-size:10px;color:var(--cinza-400)">${semDiag} sem diagnóstico</span>`:''}
    </div>
    <div style="overflow-x:auto;margin-top:4px">
      <table class="rel-table">
        <thead><tr>
          <th>#</th><th>Código CAR (últimos 12)</th><th>Município</th>
          <th style="text-align:right">Área (ha)</th>
          <th style="text-align:right">Desmatado (ha)</th>
          <th style="text-align:center">% Desmat.</th>
          <th style="text-align:center">APP Deg.</th>
          <th style="text-align:center">Risco</th>
          <th style="text-align:center">Prioridade</th>
          <th style="text-align:center">Ação</th>
        </tr></thead>
        <tbody>
          ${ranking.map((r,i) => {
            const corR = r.risco==='Alto'?'#dc2626':r.risco==='Médio'?'#d97706':'#16a34a';
            const corP = r.prioridade==='Alta'?'#dc2626':r.prioridade==='Média'?'#d97706':'#16a34a';
            const corD = r.pctDesmat>25?'#dc2626':r.pctDesmat>10?'#d97706':'#16a34a';
            const bgR  = r.risco==='Alto'?'#fef2f2':r.risco==='Médio'?'#fffbeb':'#f0fdf4';
            return `<tr>
              <td style="text-align:center;font-weight:700;color:var(--cinza-400)">${i+1}</td>
              <td style="font-family:monospace;font-size:11px;color:var(--cinza-700)"title="${esc(r.cod)}">…${esc(r.cod.slice(-12))}</td>
              <td>${esc(r.municipio)}</td>
              <td style="text-align:right">${f2(r.area)}</td>
              <td style="text-align:right;color:var(--erro);font-weight:600">${f2(r.desmat)}</td>
              <td style="text-align:center"><span style="font-weight:700;color:${corD}">${f1(r.pctDesmat)}%</span></td>
              <td style="text-align:center">${f1(r.pctAppDeg)}%</td>
              <td style="text-align:center"><span style="background:${bgR};color:${corR};border:1px solid ${corR}33;border-radius:99px;padding:2px 8px;font-size:10px;font-weight:700">${r.risco}</span></td>
              <td style="text-align:center"><span style="color:${corP};font-weight:700;font-size:11px">${r.prioridade}</span></td>
              <td style="text-align:center"><button onclick="fecharRelatorioAmbiental();irParaCAR('${esc(r.cod)}')" style="font-size:10px;padding:2px 7px;border:1px solid var(--borda);border-radius:4px;background:var(--branco);cursor:pointer;color:var(--verde-escuro)">Ver</button></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  </div>

  <!-- Hidrografia agregada -->
  ${agg.hidro > 0 ? `
  <div class="rel-section" style="margin-top:12px">
    <div class="rel-section-title">💧 Hidrografia Interna (agregada)</div>
    <div style="display:flex;gap:24px;font-size:12px;color:var(--cinza-700);flex-wrap:wrap;padding:4px 0">
      <div><strong style="font-size:18px;color:var(--azul-medio)">${agg.hidro.toLocaleString('pt-BR')}</strong><br>segmentos hídricos</div>
      <div><strong style="font-size:18px;color:#0891b2">${agg.nascentes.toLocaleString('pt-BR')}</strong><br>nascentes identificadas</div>
    </div>
  </div>` : ''}
  `}`;
}

function _initDiagSessaoBtns(){
  // noop — botões usam onclick inline
}

async function _calcularDiagBatch(){
  if(_diagSessaoBatchRunning){ toast('Cálculo em andamento…','warning'); return; }
  if(!_carFeatures.length){ toast('Nenhum CAR carregado','warning'); return; }

  _diagSessaoBatchRunning = true;
  const btn = document.getElementById('btn-diag-batch');
  const ico = document.getElementById('btn-diag-batch-ico');
  if(btn) btn.disabled = true;
  if(ico) ico.textContent = '⏳';

  const pendentes = _carFeatures.filter(f => !_carDiagCache.has(f.properties?.cod_imovel));
  toast(`Calculando ${pendentes.length} diagnóstico(s)… pode levar alguns segundos.`,'info');

  let done = 0;
  for(const f of pendentes){
    const cod = f.properties?.cod_imovel;
    if(!cod) continue;
    try{
      const d = await _calcularDiagnosticoCAR(f);
      _carDiagCache.set(cod, d);
    }catch(_){}
    done++;
    if(done % 10 === 0) toast(`${done}/${pendentes.length} calculados…`,'info');
  }

  _diagSessaoBatchRunning = false;
  if(btn) btn.disabled = false;
  if(ico) ico.textContent = '⚡';
  toast(`✅ ${done} diagnóstico(s) calculado(s)!`,'success');

  // Re-renderiza a aba
  if(_relAba === 'diagnostico-sessao'){
    const body = document.getElementById('rel-body');
    if(body) body.innerHTML = _htmlRelDiagnosticoSessao(_relDados);
    setTimeout(_chartDiagSessao, 60);
  }
}

function _exportarDiagCSV(){
  const cached = [..._carDiagCache.entries()].filter(([,v]) => v && !v.erro);
  if(!cached.length){ toast('Nenhum diagnóstico para exportar','warning'); return; }
  const f2 = n => Number(n||0).toFixed(2);
  const f1 = n => Number(n||0).toFixed(1);
  const header = ['cod_imovel','municipio','area_ha','desmat_ha','pct_desmat','floresta_ha','pct_floresta',
    'app_degradada_ha','app_vegetacao_ha','pct_app_deg','restauracao_ha','deficit_ha',
    'nascentes','hidro_segmentos','risco','prioridade'].join(';');
  const rows = cached.map(([cod, v]) => {
    const feat = _carFeatures.find(f => f.properties?.cod_imovel === cod);
    const p = feat?.properties || {};
    return [cod, p.municipio||'', f2(p.area||0), f2(v.desmat), f1(v.pctDesmat),
      f2(v.floresta), f1(v.pctFloresta), f2(v.appA), f2(v.appV), f1(v.pctAppDeg),
      f2(v.restaur), f2(v.deficit), v.nascentes||0, v.hidro?.total||0,
      v.risco, v.prioridade].join(';');
  });
  const blob = new Blob(['﻿'+header+'\n'+rows.join('\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `diagnostico-car-sessao-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('CSV exportado!','success');
}

function _chartDiagSessao(){
  const cached = [..._carDiagCache.entries()].filter(([,v]) => v && !v.erro);
  if(!cached.length || typeof Chart === 'undefined') return;

  // Gráfico de risco (doughnut)
  const ctxR = document.getElementById('chart-diag-sessao-risco');
  if(ctxR){
    const altos  = cached.filter(([,v])=>v.risco==='Alto').length;
    const medios = cached.filter(([,v])=>v.risco==='Médio').length;
    const baixos = cached.filter(([,v])=>v.risco==='Baixo').length;
    const ch = new Chart(ctxR,{
      type:'doughnut',
      data:{ labels:['Risco Alto','Risco Médio','Risco Baixo'],
        datasets:[{data:[altos,medios,baixos],backgroundColor:['#dc2626','#f59e0b','#16a34a'],borderWidth:2,borderColor:'#fff'}]},
      options:{responsive:true,maintainAspectRatio:false,
        plugins:{legend:{position:'bottom',labels:{boxWidth:12,font:{size:11}}},
          tooltip:{callbacks:{label:c=>`${c.label}: ${c.parsed}`}}}}
    });
    _relCharts.push(ch);
  }

  // Gráfico uso do solo (bar horizontal)
  const ctxU = document.getElementById('chart-diag-sessao-uso');
  if(ctxU){
    const agg = cached.reduce((s,[,v])=>({
      desmat: s.desmat+(v.desmat||0),
      floresta: s.floresta+(v.floresta||0),
      appA: s.appA+(v.appA||0),
      appV: s.appV+(v.appV||0),
      restaur: s.restaur+(v.restaur||0),
    }),{desmat:0,floresta:0,appA:0,appV:0,restaur:0});
    const ch = new Chart(ctxU,{
      type:'bar',
      data:{
        labels:['Desmatado','Florestal','APP Degradada','APP Vegetação','Restauração'],
        datasets:[{data:[agg.desmat,agg.floresta,agg.appA,agg.appV,agg.restaur],
          backgroundColor:['#dc2626','#16a34a','#f59e0b','#86efac','#0891b2'],borderRadius:4}]
      },
      options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,
        plugins:{legend:{display:false},
          tooltip:{callbacks:{label:c=>`${Number(c.parsed.x).toLocaleString('pt-BR',{maximumFractionDigits:2})} ha`}}},
        scales:{x:{ticks:{callback:v=>Number(v).toLocaleString('pt-BR')+'ha'},grid:{color:'#f3f4f6'}},y:{grid:{display:false}}}
      }
    });
    _relCharts.push(ch);
  }
}

// ── Relatório Analítico ────────────────────────────────────────────────────
let _relCharts = [];
let _relDados  = null;
let _relAba    = 'visao-geral';

async function abrirRelatorioAmbiental(){
  const modal = document.getElementById('modal-relatorio');
  if(!modal) return;
  modal.style.display = 'flex';
  _relAba = 'visao-geral';
  _atualizarRelTabs();
  const body = document.getElementById('rel-body');
  if(body) body.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:200px;color:var(--cinza-400);gap:10px"><div style="width:20px;height:20px;border:3px solid var(--borda);border-top-color:var(--verde-medio);border-radius:50%;animation:spin .7s linear infinite"></div> Calculando análise ambiental…</div>';
  _relDados = await _calcularDadosAmbientais();
  _renderRelAba('visao-geral');
}

function fecharRelatorioAmbiental(){
  document.getElementById('modal-relatorio').style.display = 'none';
  _relCharts.forEach(c => { try{ c.destroy(); }catch(e){} });
  _relCharts = [];
}

function _abaRelatorio(aba){
  _relAba = aba;
  _atualizarRelTabs();
  _renderRelAba(aba);
}

function _atualizarRelTabs(){
  document.querySelectorAll('.rel-tab').forEach(b =>
    b.classList.toggle('ativo', b.dataset.aba === _relAba)
  );
}

function _renderRelAba(aba){
  _relCharts.forEach(c => { try{ c.destroy(); }catch(e){} });
  _relCharts = [];
  const body = document.getElementById('rel-body');
  if(!body) return;
  if(!_relDados || !_relDados.subbacias.length){
    body.innerHTML = '<div style="padding:48px;text-align:center;color:var(--cinza-400);font-size:14px">Nenhuma camada de sub-bacias encontrada.<br><span style="font-size:12px">Ative as camadas de delimitação no painel do mapa e reabra o relatório.</span></div>';
    return;
  }
  if(aba === 'visao-geral')      body.innerHTML = _htmlRelVisaoGeral(_relDados);
  else if(aba === 'subbacias')   body.innerHTML = _htmlRelSubbacias(_relDados);
  else if(aba === 'hidrografia') body.innerHTML = _htmlRelHidrografia(_relDados);
  else if(aba === 'relatorio')   body.innerHTML = _htmlRelTextual(_relDados);
  else if(aba === 'car')               body.innerHTML = _htmlRelCAR(_relDados);
  else if(aba === 'diagnostico-sessao') { body.innerHTML = _htmlRelDiagnosticoSessao(_relDados); _initDiagSessaoBtns(); }
  setTimeout(() => {
    if(aba === 'visao-geral')      _chartVisaoGeral(_relDados);
    else if(aba === 'subbacias')   _chartRanking(_relDados);
    else if(aba === 'hidrografia') _chartHidro(_relDados);
    else if(aba === 'car')       { _chartCarStatus(_relDados); _chartCarApa(); }
    else if(aba === 'diagnostico-sessao') _chartDiagSessao();
  }, 60);
}

// ── Cálculo dos dados ─────────────────────────────────────────────────────
async function _calcularDadosAmbientais(){
  // Usa o array global de camadas se já tiver geojson carregado;
  // caso contrário busca direto do banco (fallback robusto)
  let fonte = camadas.filter(c => c.geojson && c.geojson.features);
  if(!fonte.length){
    const { data } = await db.from('apa_demarcacoes')
      .select('id, nome, apa_key, cor, geojson, visivel, feature_colors')
      .order('created_at');
    fonte = (data || []).filter(c => c.geojson && c.geojson.features);
  }

  const findC = (...terms) => fonte.find(c =>
    c.nome && terms.some(t => c.nome.toLowerCase().includes(t.toLowerCase()))
  );
  const feats = c => c?.geojson?.features || [];
  const nArea = p => parseFloat(p?.['area (ha)'] != null ? p['area (ha)'] : p?.['AREA ha'] != null ? p['AREA ha'] : p?.['AREA HA'] != null ? p['AREA HA'] : p?.area != null ? p.area : 0) || 0;
  const toMap = (layer, fn, fa) => {
    if(!fa) fa = nArea;
    const m = {};
    feats(layer).forEach(f => {
      const p = f.properties || {};
      const n = fn ? fn(p) : (p.name || p.name_2 || p.name_3 || p.name_4 || p.Name || p.NAME || '');
      if(n) m[n] = fa(p);
    });
    return m;
  };

  const lSub   = findC('subbacias','Subbacias');
  const lDesm  = findC('desmatamento','Desmatamento');
  const lFlor  = findC('florestal','Florestal');
  const lAppA  = findC('antropizada','Antropizada');
  const lAppV  = findC('app vegetação','APP Vegetação');
  const lRest  = findC('restauração','Restauração');
  const lHidro = findC('hidrografia','Hidrografia');

  const mSub  = toMap(lSub);
  const mDesm = toMap(lDesm,  p => p?.name || '', p => parseFloat(p?.['AREA ha']  || 0) || 0);
  const mFlor = toMap(lFlor);
  const mAppA = toMap(lAppA, p => p?.name_4 || '');
  const mAppV = toMap(lAppV, p => p?.name_3 || '', p => parseFloat(p?.['AREA HA'] || p?.area || 0) || 0);
  const mRest = toMap(lRest, p => p?.name  || '', p => parseFloat(p?.['AREA HA'] || 0) || 0);

  const subbacias = Object.entries(mSub).map(([nome, area]) => {
    const desmat    = mDesm[nome] || 0;
    const floresta  = mFlor[nome] || 0;
    const appAntrop = mAppA[nome] || 0;
    const appVeg    = mAppV[nome] || 0;
    const restaur   = mRest[nome] || 0;
    const pctDesmat  = area > 0 ? desmat   / area * 100 : 0;
    const pctPreserv = area > 0 ? floresta / area * 100 : 0;
    const appTotal   = appAntrop + appVeg;
    const pctAppDeg  = appTotal > 0 ? appAntrop / appTotal * 100 : 0;
    const deficit    = desmat - restaur;
    const risco      = pctAppDeg > 60 || pctDesmat > 25 ? 'Alto' : pctAppDeg > 30 || pctDesmat > 10 ? 'Médio' : 'Baixo';
    const prioridade = pctDesmat > 15 || deficit > 200   ? 'Alta' : pctDesmat > 5  || deficit > 0   ? 'Média' : 'Baixa';
    return { nome, area, desmat, floresta, appAntrop, appVeg, restaur,
             pctDesmat, pctPreserv, appTotal, pctAppDeg, deficit, risco, prioridade };
  }).sort((a, b) => b.desmat - a.desmat);

  const tot = {
    area:  subbacias.reduce((s,x) => s + x.area,     0),
    desmat:subbacias.reduce((s,x) => s + x.desmat,   0),
    flor:  subbacias.reduce((s,x) => s + x.floresta, 0),
    appA:  subbacias.reduce((s,x) => s + x.appAntrop,0),
    appV:  subbacias.reduce((s,x) => s + x.appVeg,   0),
    rest:  subbacias.reduce((s,x) => s + x.restaur,  0),
  };
  tot.pctDesmat  = tot.area > 0 ? tot.desmat / tot.area * 100 : 0;
  tot.pctPreserv = tot.area > 0 ? tot.flor   / tot.area * 100 : 0;
  tot.appTotal   = tot.appA + tot.appV;
  tot.pctAppDeg  = tot.appTotal > 0 ? tot.appA / tot.appTotal * 100 : 0;

  const hf = feats(lHidro);
  const hidro = {
    total:         hf.length,
    comprimento:   hf.reduce((s,f) => s + (parseFloat(f.properties?.LENGTH) || 0), 0),
    intermitentes: hf.filter(f => /intermit/i.test(f.properties?.REGIME || '')).length,
    perenes:       hf.filter(f => /peren/i.test(f.properties?.REGIME   || '')).length,
    semNome:       hf.filter(f => !(f.properties?.NOME_1 || '').trim()).length,
    nomes: [...new Set(hf.map(f => (f.properties?.NOME_1||'').trim()).filter(Boolean))].slice(0,15),
  };
  return { subbacias, tot, hidro };
}

// ── HTML: Visão Geral ─────────────────────────────────────────────────────
function _htmlRelVisaoGeral(d){
  const { tot, subbacias } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const criticas   = subbacias.filter(s => s.pctDesmat > 15);
  const altaRest   = subbacias.filter(s => s.prioridade === 'Alta');
  return `
  <div class="rel-kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-bottom:16px">
    <div class="rel-kpi"><div class="rel-kpi-val">${f2(tot.area)} ha</div><div class="rel-kpi-lbl">Área Total Analisada</div></div>
    <div class="rel-kpi rel-kpi-danger"><div class="rel-kpi-val">${f2(tot.desmat)} ha</div><div class="rel-kpi-lbl">Área Desmatada</div><div class="rel-kpi-sub">${f1(tot.pctDesmat)}% da área total</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${f2(tot.flor)} ha</div><div class="rel-kpi-lbl">Formação Florestal</div><div class="rel-kpi-sub">${f1(tot.pctPreserv)}% da área total</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${f2(tot.appA)} ha</div><div class="rel-kpi-lbl">APP Degradada</div><div class="rel-kpi-sub">${f1(tot.pctAppDeg)}% da APP total</div></div>
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${f2(tot.rest)} ha</div><div class="rel-kpi-lbl">Proposta de Restauração</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${subbacias.length}</div><div class="rel-kpi-lbl">Sub-bacias analisadas</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
    <div class="rel-section">
      <div class="rel-section-title">🔴 Sub-bacias Críticas <span style="font-size:11px;font-weight:400;color:var(--cinza-400)">(desmatamento > 15%)</span></div>
      ${criticas.length
        ? criticas.map(s => `<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--cinza-100);font-size:12px">
            <span style="font-weight:600;color:var(--cinza-800)">${esc(s.nome)}</span>
            <span style="background:var(--erro-bg);color:var(--erro);border:1px solid color-mix(in srgb,var(--erro) 40%,transparent);border-radius:99px;padding:2px 10px;font-size:11px;font-weight:700">${f1(s.pctDesmat)}%</span>
          </div>`).join('')
        : `<div style="font-size:12px;color:var(--sucesso);padding:10px 0">✅ Nenhuma sub-bacia acima de 15%</div>`}
    </div>
    <div class="rel-section">
      <div class="rel-section-title">🌱 Alta Prioridade de Restauração</div>
      ${altaRest.length
        ? altaRest.map(s => `<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--cinza-100);font-size:12px">
            <span style="font-weight:600;color:var(--cinza-800)">${esc(s.nome)}</span>
            <span style="background:#fef9c3;color:var(--aviso);border:1px solid #fde047;border-radius:99px;padding:2px 10px;font-size:11px;font-weight:700">Alta</span>
          </div>`).join('')
        : `<div style="font-size:12px;color:var(--sucesso);padding:10px 0">✅ Nenhuma área com prioridade alta</div>`}
    </div>
  </div>
  <div class="rel-section">
    <div class="rel-section-title">📊 Vegetação × Desmatamento × APP por Sub-bacia</div>
    <div style="height:280px"><canvas id="chart-visao-geral"></canvas></div>
  </div>`;
}

// ── HTML: Sub-bacias ──────────────────────────────────────────────────────
function _htmlRelSubbacias(d){
  const { subbacias } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const bRisco = r => r==='Alto'  ? '<span class="rel-badge rel-badge-danger">Alto</span>'  :
                      r==='Médio' ? '<span class="rel-badge rel-badge-warn">Médio</span>'   :
                                    '<span class="rel-badge rel-badge-ok">Baixo</span>';
  const bPrior = p => p==='Alta'  ? '<span class="rel-badge rel-badge-danger">Alta</span>'  :
                      p==='Média' ? '<span class="rel-badge rel-badge-warn">Média</span>'   :
                                    '<span class="rel-badge rel-badge-ok">Baixa</span>';
  return `
  <div class="rel-section" style="margin-bottom:16px">
    <div class="rel-section-title">📊 Composição por Sub-bacia — Área Total, Preservado e Antropizado</div>
    <div style="height:360px"><canvas id="chart-ranking"></canvas></div>
  </div>
  <div class="rel-section">
    <div class="rel-section-title">🗂 Tabela Detalhada por Sub-bacia</div>
    <div style="overflow-x:auto;margin-top:4px">
      <table class="rel-table">
        <thead><tr>
          <th>#</th><th>Sub-bacia</th><th style="text-align:right">Área (ha)</th>
          <th style="text-align:right">Desmatada (ha)</th><th style="text-align:center">% Desmat.</th>
          <th style="text-align:right">Florestal (ha)</th><th style="text-align:center">% Preservado</th>
          <th style="text-align:right">APP Degradada (ha)</th><th style="text-align:center">% APP Degradada</th>
          <th style="text-align:right">Proposta Rest. (ha)</th>
          <th style="text-align:center">Risco Assoreamento</th><th style="text-align:center">Prioridade Rest.</th>
        </tr></thead>
        <tbody>
          ${subbacias.map((s,i) => `<tr>
            <td style="text-align:center;font-weight:700;color:var(--cinza-400)">${i+1}</td>
            <td style="font-weight:600;color:var(--cinza-800)">${esc(s.nome)}</td>
            <td style="text-align:right">${f2(s.area)}</td>
            <td style="text-align:right;color:var(--erro);font-weight:600">${f2(s.desmat)}</td>
            <td style="text-align:center"><span style="font-weight:700;color:${s.pctDesmat>15?'#dc2626':s.pctDesmat>8?'#d97706':'#16a34a'}">${f1(s.pctDesmat)}%</span></td>
            <td style="text-align:right;color:var(--sucesso)">${f2(s.floresta)}</td>
            <td style="text-align:center;color:var(--sucesso);font-weight:600">${f1(s.pctPreserv)}%</td>
            <td style="text-align:right;color:var(--aviso)">${f2(s.appAntrop)}</td>
            <td style="text-align:center">${f1(s.pctAppDeg)}%</td>
            <td style="text-align:right">${f2(s.restaur)}</td>
            <td style="text-align:center">${bRisco(s.risco)}</td>
            <td style="text-align:center">${bPrior(s.prioridade)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

// ── HTML: Hidrografia ─────────────────────────────────────────────────────
function _htmlRelHidrografia(d){
  const { hidro, tot, subbacias } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const pctIntermt = hidro.total > 0 ? hidro.intermitentes / hidro.total * 100 : 0;
  const sorted = [...subbacias].sort((a,b) => b.pctAppDeg - a.pctAppDeg);
  return `
  <div class="rel-kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:16px">
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${hidro.total.toLocaleString('pt-BR')}</div><div class="rel-kpi-lbl">Segmentos Hídricos</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${(hidro.comprimento/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})} km</div><div class="rel-kpi-lbl">Comprimento Total</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${hidro.intermitentes}</div><div class="rel-kpi-lbl">Cursos Intermitentes</div><div class="rel-kpi-sub">${f1(pctIntermt)}% do total</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${hidro.perenes}</div><div class="rel-kpi-lbl">Cursos Perenes</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${hidro.nomes.length}+</div><div class="rel-kpi-lbl">Cursos Nomeados</div></div>
    <div class="rel-kpi rel-kpi-danger"><div class="rel-kpi-val">${hidro.semNome}</div><div class="rel-kpi-lbl">Sem Denominação</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
    <div class="rel-section">
      <div class="rel-section-title">💧 Regime Hídrico</div>
      <div style="height:200px"><canvas id="chart-hidro"></canvas></div>
      <div style="margin-top:12px;font-size:12px;color:var(--cinza-600);line-height:1.6">
        <strong>${f1(pctIntermt)}% dos cursos são intermitentes</strong> — ${
          pctIntermt > 60 ? 'alta vulnerabilidade hídrica sazonal. Comunidades dependem fortemente do período chuvoso.' :
          pctIntermt > 40 ? 'vulnerabilidade moderada. Atenção à recarga de aquíferos e manutenção de nascentes.' :
                            'boa resiliência hídrica na maior parte da área protegida.'
        }
      </div>
    </div>
    <div class="rel-section">
      <div class="rel-section-title">🌊 Situação da Vegetação Ciliar (APP)</div>
      <div style="font-size:12px;color:var(--cinza-700);line-height:1.8">
        <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--cinza-100);padding:5px 0"><span>APP total mapeada</span><strong>${f2(tot.appTotal)} ha</strong></div>
        <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--cinza-100);padding:5px 0"><span>APP com vegetação</span><strong style="color:var(--sucesso)">${f2(tot.appV)} ha — ${f1(100 - tot.pctAppDeg)}%</strong></div>
        <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--cinza-100);padding:5px 0"><span>APP degradada</span><strong style="color:var(--erro)">${f2(tot.appA)} ha — ${f1(tot.pctAppDeg)}%</strong></div>
      </div>
      <div style="margin-top:12px;padding:10px;background:${tot.pctAppDeg>50?'#fef2f2':tot.pctAppDeg>30?'#fffbeb':'#f0fdf4'};border-radius:var(--raio);font-size:12px;color:${tot.pctAppDeg>50?'#dc2626':tot.pctAppDeg>30?'#d97706':'#16a34a'}">
        ${tot.pctAppDeg > 50 ? '⚠️ Situação crítica: mais da metade da APP está degradada, expondo os cursos d\'água à erosão e assoreamento.' :
          tot.pctAppDeg > 30 ? '⚠️ Situação preocupante: vegetação ciliar com degradação significativa. Intervenção prioritária recomendada.' :
                               '✅ Vegetação ciliar relativamente preservada. Monitoramento contínuo recomendado.'}
      </div>
    </div>
  </div>
  <div class="rel-section">
    <div class="rel-section-title">🏔 Risco de Assoreamento por Sub-bacia</div>
    <table class="rel-table" style="margin-top:4px">
      <thead><tr>
        <th>Sub-bacia</th><th style="text-align:right">APP Degradada (ha)</th>
        <th style="text-align:center">% APP Degradada</th><th style="text-align:center">% Desmatado</th>
        <th style="text-align:center">Pressão Desmatamento</th><th style="text-align:center">Risco Assoreamento</th>
      </tr></thead>
      <tbody>
        ${sorted.map(s => `<tr>
          <td style="font-weight:600">${esc(s.nome)}</td>
          <td style="text-align:right;color:var(--aviso)">${f2(s.appAntrop)}</td>
          <td style="text-align:center">${f1(s.pctAppDeg)}%</td>
          <td style="text-align:center">${f1(s.pctDesmat)}%</td>
          <td style="text-align:center"><span style="font-weight:700;color:${s.pctDesmat>15?'#dc2626':s.pctDesmat>8?'#d97706':'#16a34a'}">${s.pctDesmat>15?'Alta':s.pctDesmat>8?'Média':'Baixa'}</span></td>
          <td style="text-align:center">${s.risco==='Alto'?'<span class="rel-badge rel-badge-danger">Alto</span>':s.risco==='Médio'?'<span class="rel-badge rel-badge-warn">Médio</span>':'<span class="rel-badge rel-badge-ok">Baixo</span>'}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

// ── HTML: Relatório Textual ───────────────────────────────────────────────
function _htmlRelTextual(d){
  const { subbacias, tot, hidro } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const criticas      = subbacias.filter(s => s.pctDesmat > 15);
  const muitoCriticas = subbacias.filter(s => s.pctDesmat > 25);
  const altaRest      = subbacias.filter(s => s.prioridade === 'Alta');
  const altaRisco     = subbacias.filter(s => s.risco === 'Alto');
  const situacao      = tot.pctDesmat > 20 ? 'crítica' : tot.pctDesmat > 10 ? 'preocupante' : 'moderada';
  const pctIntermt    = hidro.total > 0 ? hidro.intermitentes / hidro.total * 100 : 0;
  const data          = new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});
  return `
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
    <span style="font-size:12px;font-weight:600;color:var(--cinza-600)">Relatório gerado automaticamente em ${data}</span>
    <span style="font-size:11px;color:var(--cinza-400)">Baseado nas camadas de delimitação ativas</span>
  </div>
  <div class="rel-text-block">
    <h4>1. Apresentação</h4>
    <p>O presente relatório apresenta a análise ambiental da <strong>Área de Proteção Ambiental (APA) Igarapé São Francisco</strong>, instituída pelo Decreto Estadual nº 12.310, de 14 de julho de 2005, nos municípios de Rio Branco e Bujari, no estado do Acre. A APA é gerida pelo Instituto de Meio Ambiente do Acre (IMAC) e integra o Programa SEMA/AC no âmbito do Fundo Brasil-ONU, Projeto ${esc(FolhaA4.projeto().projeto_codigo || '')}.</p>
    <p>A análise foi produzida com base em dados geoespaciais da plataforma de gestão do Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá, compreendendo <strong>${subbacias.length} sub-bacias hidrográficas</strong>, <strong>${hidro.total.toLocaleString('pt-BR')} segmentos hídricos</strong> e múltiplas camadas temáticas de uso e cobertura do solo.</p>
  </div>
  <div class="rel-text-block">
    <h4>2. Situação do Desmatamento</h4>
    ${(()=>{
      // Agrega PRODES de todos os CARs com cache disponível
      const prodEntradas = [..._carProdesCache.entries()].filter(([,v])=>!v.erro);
      const temProdesRel = prodEntradas.length > 0;
      const totalProdesHa = prodEntradas.reduce((s,[,v])=>s+(v.totalGeral||0),0);
      const totalHistorico = prodEntradas.reduce((s,[,v])=>s+(v.historico?.totalHa||0),0);
      const totalAnual    = prodEntradas.reduce((s,[,v])=>s+(v.anual?.totalHa||0),0);

      if(temProdesRel){
        const pctProd = tot.area>0 ? totalProdesHa/tot.area*100 : 0;
        const sitProd = pctProd>20?'crítica':pctProd>10?'preocupante':'moderada';
        return `<p>⚠️ <strong>Fonte primária: PRODES/INPE (dados oficiais)</strong>. Com base nos dados de ${prodEntradas.length} imóvel(is) CAR consultados, o desmatamento oficial registrado totaliza <strong>${f2(totalProdesHa)} ha</strong> dentro dos limites analisados — situação <strong>${sitProd}</strong>. Desse total, <strong>${f2(totalHistorico)} ha</strong> foram desmatados antes de 2008 (passivo histórico acumulado) e <strong>${f2(totalAnual)} ha</strong> foram detectados por satélite entre 2008 e o presente (monitoramento anual PRODES). Os demais dados de cobertura florestal, APP e restauração são derivados das camadas de delimitação ativas.</p>
        <p>Do total de <strong>${f2(tot.area)} ha</strong> analisados pelas camadas locais, <strong>${f2(tot.flor)} ha (${f1(tot.pctPreserv)}%)</strong> mantêm cobertura florestal segundo o mapeamento de delimitação das APAs.</p>`;
      } else {
        return `<p>ℹ️ <strong>Dados PRODES/INPE não carregados</strong> para esta sessão. Para utilizar a fonte oficial de desmatamento, selecione imóveis CAR no mapa e acesse a aba 🌳 PRODES antes de gerar o relatório.</p>
        <p>Com base nas camadas de delimitação locais: a área apresenta situação <strong>${situacao}</strong>. Do total de <strong>${f2(tot.area)} ha</strong> analisados, <strong>${f2(tot.desmat)} ha (${f1(tot.pctDesmat)}%)</strong> encontram-se desmatados e <strong>${f2(tot.flor)} ha (${f1(tot.pctPreserv)}%)</strong> mantêm cobertura florestal.</p>`;
      }
    })()}
    ${criticas.length > 0
      ? `<p>Foram identificadas <strong>${criticas.length} sub-bacia(s) em situação crítica</strong> (desmatamento superior a 15%): <strong>${criticas.map(s=>s.nome).join(', ')}</strong>.${muitoCriticas.length > 0 ? ` Destas, <strong>${muitoCriticas.length}</strong> ultrapassam 25%: <strong>${muitoCriticas.map(s=>s.nome).join(', ')}</strong>.` : ''}</p>`
      : `<p>Nenhuma sub-bacia das camadas locais apresenta desmatamento superior a 15%.</p>`}
    <p><strong>Ranking por camadas locais</strong>: ${subbacias.map((s,i)=>`${i+1}º ${s.nome} — ${f2(s.desmat)} ha (${f1(s.pctDesmat)}%)`).join('; ')}.</p>
  </div>
  <div class="rel-text-block">
    <h4>3. Análise das Áreas de Preservação Permanente (APP)</h4>
    <p>O total de APP mapeada soma <strong>${f2(tot.appTotal)} ha</strong>, dos quais <strong>${f2(tot.appA)} ha (${f1(tot.pctAppDeg)}%)</strong> encontram-se antropizados e <strong>${f2(tot.appV)} ha (${f1(100 - tot.pctAppDeg)}%)</strong> mantêm cobertura vegetal.</p>
    ${altaRisco.length > 0
      ? `<p>As sub-bacias com <strong>maior risco de assoreamento</strong>, em razão da degradação da APP, são: <strong>${altaRisco.map(s=>s.nome).join(', ')}</strong>. A combinação de APP degradada com altos índices de desmatamento cria condições propícias ao carreamento de sedimentos, comprometendo qualidade da água e biodiversidade aquática.</p>`
      : `<p>O risco de assoreamento é considerado moderado a baixo na maior parte da APA no período analisado.</p>`}
  </div>
  <div class="rel-text-block">
    <h4>4. Hidrografia e Vegetação Ciliar</h4>
    <p>A rede hídrica é composta por <strong>${hidro.total.toLocaleString('pt-BR')} segmentos</strong>, totalizando aproximadamente <strong>${(hidro.comprimento/1000).toFixed(1)} km</strong> de cursos d'água. Do total, <strong>${hidro.intermitentes} segmentos (${f1(pctIntermt)}%)</strong> são intermitentes, indicando ${pctIntermt > 60 ? 'alta vulnerabilidade hídrica sazonal — as comunidades dependem fortemente do período chuvoso e da manutenção das nascentes' : pctIntermt > 40 ? 'vulnerabilidade hídrica moderada — é necessária proteção rigorosa das zonas ripárias e das cabeceiras de drenagem' : 'boa resiliência hídrica na maior parte do território protegido'}.</p>
    <p>A vegetação ciliar encontra-se degradada em <strong>${f1(tot.pctAppDeg)}%</strong> da APP total, impactando diretamente a qualidade da água, a estabilidade das margens e a conectividade entre fragmentos florestais.</p>
  </div>
  <div class="rel-text-block">
    <h4>5. Fragmentação Florestal</h4>
    <p>A cobertura florestal remanescente de <strong>${f2(tot.flor)} ha</strong> está distribuída de forma heterogênea entre as ${subbacias.length} sub-bacias. A fragmentação é mais intensa nas sub-bacias com maior pressão antrópica — <strong>${subbacias.slice(0,3).map(s=>s.nome).join(', ')}</strong> — onde a redução da continuidade florestal compromete a conectividade ecológica necessária à manutenção da biodiversidade e dos serviços ecossistêmicos.</p>
  </div>
  <div class="rel-text-block">
    <h4>6. Áreas Prioritárias para Restauração Ecológica</h4>
    <p>O mapeamento das áreas propostas para restauração totaliza <strong>${f2(tot.rest)} ha</strong>, distribuídos entre as sub-bacias com déficit identificado. Os critérios de priorização consideram: proximidade de cursos d'água e nascentes; percentual de APP degradada; grau de fragmentação florestal; e pressão atual do desmatamento.</p>
    ${altaRest.length > 0
      ? `<p>Sub-bacias com <strong>alta prioridade de restauração</strong>: <strong>${altaRest.map(s=>s.nome).join(', ')}</strong>.</p>`
      : ''}
  </div>
  <div class="rel-text-block">
    <h4>7. Monitoramento Oficial PRODES/INPE</h4>
    ${_htmlRelProdes()}
  </div>
  <div class="rel-text-block">
    <h4>8. Recomendações Técnicas</h4>
    <ol>
      ${muitoCriticas.length > 0 ? `<li><strong>Ação emergencial</strong> nas sub-bacias ${muitoCriticas.map(s=>s.nome).join(' e ')}: implementação imediata de mecanismos de contenção do desmatamento e fiscalização intensificada.</li>` : ''}
      ${altaRisco.length > 0 ? `<li><strong>Restauração da vegetação ciliar</strong> prioritariamente em ${altaRisco.map(s=>s.nome).join(', ')}, onde o risco de assoreamento é alto.</li>` : ''}
      <li><strong>Monitoramento contínuo</strong> das nascentes e cursos d'água intermitentes para avaliar a resposta hídrica às intervenções de restauração.</li>
      <li><strong>Conectividade florestal</strong>: implantação de corredores ecológicos entre fragmentos florestais, priorizando as sub-bacias mais fragmentadas.</li>
      <li><strong>Pagamento por Serviços Ambientais (PSA)</strong> como instrumento de incentivo à manutenção e recuperação da cobertura florestal.</li>
      <li><strong>Engajamento comunitário</strong> nos programas de restauração e monitoramento ambiental, envolvendo as comunidades das APAs Igarapé São Francisco e Lago do Amapá.</li>
    </ol>
  </div>
  <div style="margin-top:4px;padding:12px 16px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);font-size:11px;color:var(--cinza-500)">
    <strong>Nota metodológica:</strong> Este relatório foi gerado automaticamente pela plataforma de gestão do Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá em ${data}, com base nos atributos dos arquivos shapefile carregados nas camadas de delimitação. Os valores de área são derivados dos campos dos shapefiles. Este relatório não substitui estudos de campo ou análises técnicas especializadas.
  </div>`;
}

// ── Seção PRODES para o Relatório Textual ────────────────────────────────
function _htmlRelProdes(){
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});

  // Agrega dados de todos os CARs que já passaram pela aba PRODES
  const entradas = [..._carProdesCache.entries()].filter(([,v]) => !v.erro);

  const totalHist  = entradas.reduce((s,[,v]) => s + (v.historico?.totalHa||0), 0);
  const totalAnual = entradas.reduce((s,[,v]) => s + (v.anual?.totalHa||0), 0);
  const totalGeral = totalHist + totalAnual;
  const nCars      = entradas.length;

  // Agrega série anual consolidada
  const porAnoGlobal = {};
  entradas.forEach(([,v]) => {
    Object.entries(v.anual?.porAno||{}).forEach(([ano,ha]) => {
      porAnoGlobal[ano] = (porAnoGlobal[ano]||0) + ha;
    });
  });
  const anosGlobal = Object.keys(porAnoGlobal).sort();

  if(nCars === 0){
    return `<p>Os dados oficiais do PRODES/INPE não foram carregados para nenhum imóvel nesta sessão. Para visualizar, selecione um imóvel CAR no mapa e acesse a aba <strong>🌳 PRODES</strong>.</p>
    <p><em>Nota: O PRODES (Projeto de Monitoramento do Desmatamento na Amazônia Legal por Satélite) é o sistema oficial do INPE para quantificação do desmatamento na Amazônia desde 1988.</em></p>`;
  }

  const maxAnualHa = Math.max(...Object.values(porAnoGlobal), 0.01);
  const barras = anosGlobal.map(ano => {
    const ha = porAnoGlobal[ano];
    const w  = (ha / maxAnualHa * 90).toFixed(1);
    return `<tr>
      <td style="padding:2px 8px 2px 0;font-size:11px;color:var(--cinza-700);white-space:nowrap">${ano}</td>
      <td style="padding:2px 0;width:100%">
        <div style="height:12px;background:var(--erro);border-radius:2px;width:${w}%;min-width:2px"></div>
      </td>
      <td style="padding:2px 0 2px 8px;font-size:11px;font-weight:600;color:var(--cinza-700);white-space:nowrap;text-align:right">${f2(ha)} ha</td>
    </tr>`;
  }).join('');

  return `
  <p>O PRODES (Projeto de Monitoramento do Desmatamento na Amazônia Legal por Satélite) é o sistema oficial do INPE para detecção e quantificação do desmatamento. A análise a seguir é baseada nos dados carregados para <strong>${nCars} imóvel(is) CAR</strong> consultados nesta sessão.</p>

  <p><strong>Por que 2008 é o marco de referência?</strong> O PRODES iniciou o mapeamento sistemático anual da Amazônia em 1988, mas foi a partir de 2008 que o monitoramento se tornou suficientemente detalhado e contínuo — com resolução de 30m (Landsat) e cobertura completa do bioma — para permitir comparações rigorosas ano a ano. O desmatamento anterior a 2008 é disponibilizado pelo INPE como uma camada de <em>acumulado histórico</em>, representando o passivo ambiental consolidado até aquele ano.</p>

  <div style="display:flex;gap:12px;margin:12px 0;flex-wrap:wrap">
    <div style="flex:1;min-width:120px;padding:12px;background:var(--treino-bg);border:1px solid color-mix(in srgb,var(--treino) 35%,transparent);border-radius:6px;text-align:center">
      <div style="font-size:20px;font-weight:700;color:var(--treino)">${f2(totalHist)} ha</div>
      <div style="font-size:11px;color:var(--treino);margin-top:2px">Acumulado pré-2008</div>
      <div style="font-size:10px;color:#fdba74;margin-top:4px;line-height:1.3">Passivo histórico anterior ao monitoramento anual sistemático</div>
    </div>
    <div style="flex:1;min-width:120px;padding:12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:6px;text-align:center">
      <div style="font-size:20px;font-weight:700;color:var(--erro)">${f2(totalAnual)} ha</div>
      <div style="font-size:11px;color:var(--erro);margin-top:2px">Pós-2008 (anual)</div>
      <div style="font-size:10px;color:color-mix(in srgb,var(--erro) 40%,transparent);margin-top:4px;line-height:1.3">Detecção por satélite ano a ano — monitoramento rigoroso</div>
    </div>
    <div style="flex:1;min-width:120px;padding:12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:6px;text-align:center">
      <div style="font-size:20px;font-weight:700;color:var(--cinza-700)">${f2(totalGeral)} ha</div>
      <div style="font-size:11px;color:var(--cinza-500);margin-top:2px">Total PRODES</div>
      <div style="font-size:10px;color:var(--cinza-400);margin-top:4px;line-height:1.3">Soma do passivo histórico e das detecções anuais</div>
    </div>
  </div>

  ${anosGlobal.length > 0 ? `
  <p><strong>Série histórica anual (2008–hoje) — imóveis analisados:</strong></p>
  <table style="width:100%;border-collapse:collapse;margin-bottom:8px">
    ${barras}
  </table>` : ''}

  <p style="font-size:11px;color:var(--cinza-500);border-top:1px solid var(--borda);padding-top:8px;margin-top:4px">
    <strong>Fonte:</strong> PRODES/INPE via TerraBrasilis (terrabrasilis.dpi.inpe.br) ·
    <strong>Resolução:</strong> 30m (Landsat / Sentinel-2) ·
    <strong>Método:</strong> Interseção geométrica entre os polígonos PRODES e os limites CAR via Turf.js ·
    <strong>Nota:</strong> Margens de erro de 5–15% esperadas. Para uso oficial, consultar diretamente o INPE.
  </p>`;
}

// ── Gráficos Chart.js ─────────────────────────────────────────────────────
function _chartVisaoGeral(d){
  const ctx = document.getElementById('chart-visao-geral');
  if(!ctx || typeof Chart === 'undefined') return;
  const { subbacias } = d;
  const nomes = subbacias.map(s => s.nome.replace('Sub-bacia ','SB '));
  const ch = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: nomes,
      datasets: [
        { label:'Formação Florestal (ha)', data: subbacias.map(s=>s.floresta),  backgroundColor:'#16a34a', stack:'a' },
        { label:'Desmatamento (ha)',        data: subbacias.map(s=>s.desmat),    backgroundColor:'#dc2626', stack:'a' },
        { label:'APP Degradada (ha)',       data: subbacias.map(s=>s.appAntrop), backgroundColor:'#f59e0b', stack:'a' },
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{position:'bottom'}, tooltip:{callbacks:{label: c => `${c.dataset.label}: ${Number(c.parsed.y).toLocaleString('pt-BR',{maximumFractionDigits:2})} ha`}} },
      scales:{ x:{stacked:true}, y:{stacked:true, ticks:{callback: v => Number(v).toLocaleString('pt-BR')+' ha'}} }
    }
  });
  _relCharts.push(ch);
}

function _chartRanking(d){
  const ctx = document.getElementById('chart-ranking');
  if(!ctx || typeof Chart === 'undefined') return;
  const sorted = [...d.subbacias].sort((a,b) => b.area - a.area);
  const fmt = v => Number(v).toLocaleString('pt-BR',{maximumFractionDigits:2})+' ha';
  const outros = sorted.map(s => Math.max(0, s.area - s.floresta - s.desmat - s.appAntrop));
  const ch = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sorted.map(s => s.nome.replace('Sub-bacia ','SB ')),
      datasets:[
        { label:'Formação Florestal',  data: sorted.map(s=>s.floresta),  backgroundColor:'#16a34a', stack:'a' },
        { label:'Desmatamento',        data: sorted.map(s=>s.desmat),    backgroundColor:'#dc2626', stack:'a' },
        { label:'APP Degradada',       data: sorted.map(s=>s.appAntrop), backgroundColor:'#f59e0b', stack:'a' },
        { label:'Outras Coberturas',   data: outros,                     backgroundColor:'#d1d5db', stack:'a' },
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{
        legend:{ position:'bottom', labels:{ boxWidth:12, font:{size:11} } },
        tooltip:{ callbacks:{ label: c => `${c.dataset.label}: ${fmt(c.parsed.y)}` } }
      },
      scales:{
        x:{ stacked:true, grid:{display:false} },
        y:{ stacked:true, ticks:{ callback: v => Number(v).toLocaleString('pt-BR')+' ha' } }
      }
    }
  });
  _relCharts.push(ch);
}

function _chartHidro(d){
  const ctx = document.getElementById('chart-hidro');
  if(!ctx || typeof Chart === 'undefined') return;
  const { hidro } = d;
  const outros = Math.max(0, hidro.total - hidro.intermitentes - hidro.perenes);
  const ch = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels:['Intermitentes','Perenes','Outros/N.class.'],
      datasets:[{ data:[hidro.intermitentes, hidro.perenes, outros],
        backgroundColor:['#f59e0b','#0891b2','#9ca3af'], borderWidth:2, borderColor:'#fff' }]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{position:'bottom'}, tooltip:{callbacks:{label: c => `${c.label}: ${Number(c.parsed).toLocaleString('pt-BR')} segmentos`}} }
    }
  });
  _relCharts.push(ch);
}

// ── Exportações ───────────────────────────────────────────────────────────
function exportarRelCSV(){
  if(!_relDados) return;
  const { subbacias } = _relDados;
  const f2 = n => Number(n).toFixed(2);
  const f1 = n => Number(n).toFixed(1);
  const header = ['Sub-bacia','Área Total (ha)','Desmatada (ha)','% Desmatado','Florestal (ha)','% Preservado',
    'APP Degradada (ha)','APP Vegetação (ha)','% APP Degradada','Proposta Restauração (ha)','Déficit (ha)',
    'Risco Assoreamento','Prioridade Restauração'].join(';');
  const rows = subbacias.map(s =>
    [s.nome, f2(s.area), f2(s.desmat), f1(s.pctDesmat), f2(s.floresta), f1(s.pctPreserv),
     f2(s.appAntrop), f2(s.appVeg), f1(s.pctAppDeg), f2(s.restaur), f2(s.deficit),
     s.risco, s.prioridade].join(';')
  );
  const blob = new Blob(['﻿' + header + '\n' + rows.join('\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `relatorio-ambiental-apa-isf-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('CSV exportado com sucesso!', 'success');
}

// Relatório Analítico Ambiental — folha A4 padrão (js/folha-a4.js); CSS do conteúdo escopado em .doc-body.
function exportarRelPDF(){
  if(!_relDados) return;
  const win = FolhaA4.janela(); if(!win) return;
  const css = `.rel-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:18px;}
.rel-kpi{border:1px solid #e5e7eb;border-radius:8px;padding:12px 14px;}
.rel-kpi-val{font-size:19px;font-weight:700;color:#111827;line-height:1.2;}
.rel-kpi-lbl{font-size:10px;color:#6b7280;margin-top:3px;font-weight:500;}
.rel-kpi-sub{font-size:9px;color:#9ca3af;margin-top:2px;}
.rel-kpi-danger{}.rel-kpi-danger .rel-kpi-val{color:#dc2626;}
.rel-kpi-green{}.rel-kpi-green .rel-kpi-val{color:#16a34a;}
.rel-kpi-warn{}.rel-kpi-warn .rel-kpi-val{color:#d97706;}
.rel-kpi-info{}.rel-kpi-info .rel-kpi-val{color:#1d4ed8;}
.rel-section{border:1px solid #e5e7eb;border-radius:8px;padding:14px 18px;margin-bottom:16px;break-inside:avoid;}
.rel-section-title{font-size:12px;font-weight:700;color:#1f2937;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #f3f4f6;}
.rel-table{width:100%;border-collapse:collapse;font-size:11px;}
.rel-table th{background:#f9fafb;padding:6px 8px;text-align:left;font-size:9px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;border-bottom:2px solid #e5e7eb;white-space:nowrap;}
.rel-table td{padding:6px 8px;border-bottom:1px solid #f3f4f6;color:#374151;}
.rel-badge{display:inline-flex;align-items:center;font-size:9px;font-weight:700;padding:2px 7px;border-radius:99px;border:1px solid;}
.rel-badge-danger{background:#fef2f2;color:#dc2626;border-color:#fca5a5;}
.rel-badge-warn{background:#fffbeb;color:#d97706;border-color:#fde68a;}
.rel-badge-ok{background:#f0fdf4;color:#16a34a;border-color:#86efac;}
.rel-text-block{border:1px solid #e5e7eb;border-radius:8px;padding:14px 18px;margin-bottom:12px;break-inside:avoid;}
.rel-text-block h4{font-size:12px;font-weight:700;color:#1F4E2C;border-bottom:1px solid #f3f4f6;padding-bottom:7px;margin-bottom:8px;}
.rel-text-block p{font-size:12px;color:#374151;line-height:1.7;margin-bottom:6px;}
.rel-text-block ol{font-size:12px;line-height:1.9;padding-left:18px;color:#374151;}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px;}`;
  const corpo = _htmlRelVisaoGeralPrint(_relDados) + _htmlRelSubbaciasPrint(_relDados) + _htmlRelHidrografiaPrint(_relDados)
    + _htmlRelCARPrint(_relDados) + _htmlRelTextual(_relDados);
  FolhaA4.escrever(win, { titulo: 'Relatório Analítico Ambiental — APA Igarapé São Francisco', selo: 'Mapa Interativo', tema: 'atividades', corpo, css, nomeArquivo: 'relatorio-ambiental-apa-isf' });
}


function _htmlRelVisaoGeralPrint(d){
  const { tot, subbacias } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const criticas = subbacias.filter(s => s.pctDesmat > 15);
  const altaRest = subbacias.filter(s => s.prioridade === 'Alta');
  return `
  <div class="rel-kpi-grid">
    <div class="rel-kpi"><div class="rel-kpi-val">${f2(tot.area)} ha</div><div class="rel-kpi-lbl">Área Total Analisada</div></div>
    <div class="rel-kpi rel-kpi-danger"><div class="rel-kpi-val">${f2(tot.desmat)} ha</div><div class="rel-kpi-lbl">Área Desmatada</div><div class="rel-kpi-sub">${f1(tot.pctDesmat)}% da área total</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${f2(tot.flor)} ha</div><div class="rel-kpi-lbl">Formação Florestal</div><div class="rel-kpi-sub">${f1(tot.pctPreserv)}% da área total</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${f2(tot.appA)} ha</div><div class="rel-kpi-lbl">APP Degradada</div><div class="rel-kpi-sub">${f1(tot.pctAppDeg)}% da APP</div></div>
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${f2(tot.rest)} ha</div><div class="rel-kpi-lbl">Proposta Restauração</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${subbacias.length}</div><div class="rel-kpi-lbl">Sub-bacias</div></div>
  </div>
  <div class="grid-2">
    <div class="rel-section">
      <div class="rel-section-title">🔴 Sub-bacias Críticas (> 15% desmatado)</div>
      ${criticas.length ? criticas.map(s => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--cinza-100);font-size:11px"><span style="font-weight:600">${esc(s.nome)}</span><span style="color:var(--erro);font-weight:700">${f1(s.pctDesmat)}%</span></div>`).join('') : '<div style="font-size:11px;color:var(--sucesso)">✅ Nenhuma sub-bacia crítica</div>'}
    </div>
    <div class="rel-section">
      <div class="rel-section-title">🌱 Alta Prioridade de Restauração</div>
      ${altaRest.length ? altaRest.map(s => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--cinza-100);font-size:11px"><span style="font-weight:600">${esc(s.nome)}</span><span style="color:var(--aviso);font-weight:700">Alta</span></div>`).join('') : '<div style="font-size:11px;color:var(--sucesso)">✅ Sem alta prioridade</div>'}
    </div>
  </div>`;
}

function _htmlRelSubbaciasPrint(d){
  const { subbacias } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const bR = r => r==='Alto'?'<span class="rel-badge rel-badge-danger">Alto</span>':r==='Médio'?'<span class="rel-badge rel-badge-warn">Médio</span>':'<span class="rel-badge rel-badge-ok">Baixo</span>';
  const bP = p => p==='Alta'?'<span class="rel-badge rel-badge-danger">Alta</span>':p==='Média'?'<span class="rel-badge rel-badge-warn">Média</span>':'<span class="rel-badge rel-badge-ok">Baixa</span>';
  return `
  <div class="rel-section">
    <div class="rel-section-title">🗺 Ranking por Sub-bacia — Desmatamento (maior → menor)</div>
    <table class="rel-table">
      <thead><tr><th>#</th><th>Sub-bacia</th><th>Área (ha)</th><th>Desmatada (ha)</th><th>% Desmat.</th><th>Florestal (ha)</th><th>% Preservado</th><th>APP Degradada (ha)</th><th>% APP Degr.</th><th>Prop.Rest. (ha)</th><th>Risco Assoreamento</th><th>Prioridade</th></tr></thead>
      <tbody>
        ${subbacias.map((s,i) => `<tr>
          <td style="text-align:center;color:var(--cinza-400);font-weight:700">${i+1}</td>
          <td style="font-weight:600">${esc(s.nome)}</td>
          <td style="text-align:right">${f2(s.area)}</td>
          <td style="text-align:right;color:var(--erro);font-weight:600">${f2(s.desmat)}</td>
          <td style="text-align:center;font-weight:700;color:${s.pctDesmat>15?'#dc2626':s.pctDesmat>8?'#d97706':'#16a34a'}">${f1(s.pctDesmat)}%</td>
          <td style="text-align:right;color:var(--sucesso)">${f2(s.floresta)}</td>
          <td style="text-align:center;color:var(--sucesso);font-weight:600">${f1(s.pctPreserv)}%</td>
          <td style="text-align:right;color:var(--aviso)">${f2(s.appAntrop)}</td>
          <td style="text-align:center">${f1(s.pctAppDeg)}%</td>
          <td style="text-align:right">${f2(s.restaur)}</td>
          <td style="text-align:center">${bR(s.risco)}</td>
          <td style="text-align:center">${bP(s.prioridade)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

function _htmlRelCARPrint(d){
  if(!_carCarregado || !_carFeatures.length) return '';
  const f2 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const total     = _carFeatures.length;
  const areaTot   = _carFeatures.reduce((s,f) => s + (parseFloat(f.properties?.area)||0), 0);
  const porStatus = {};
  _carFeatures.forEach(f => { const k = _carStatusKey(f.properties?.condicao); porStatus[k] = (porStatus[k]||0)+1; });
  const isf = _carFeatures.filter(f=>f.properties?._apa==='isf').length;
  const la  = _carFeatures.filter(f=>f.properties?._apa==='la').length;
  const porSub = {};
  _carFeatures.forEach(f => {
    const sb = f.properties?._subbacia || '—';
    if(!porSub[sb]) porSub[sb] = {n:0, area:0, status:{}};
    porSub[sb].n++; porSub[sb].area += parseFloat(f.properties?.area)||0;
    const k = _carStatusKey(f.properties?.condicao);
    porSub[sb].status[k] = (porSub[sb].status[k]||0)+1;
  });
  const { subbacias } = d;
  return `
  <div class="rel-kpi-grid" style="margin-bottom:14px">
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${total.toLocaleString('pt-BR')}</div><div class="rel-kpi-lbl">Total de CARs</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${f2(areaTot)} ha</div><div class="rel-kpi-lbl">Área total declarada</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${isf}</div><div class="rel-kpi-lbl">CARs na APA ISF</div></div>
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${la}</div><div class="rel-kpi-lbl">CARs Lago do Amapá</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${porStatus.aguardando||0}</div><div class="rel-kpi-lbl">Aguardando análise</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${porStatus.ativo||0}</div><div class="rel-kpi-lbl">Ativos</div></div>
  </div>
  <div class="rel-section">
    <div class="rel-section-title">🏡 CAR — Imóveis por Sub-bacia</div>
    <table class="rel-table">
      <thead><tr><th>Sub-bacia</th><th>Nº CARs</th><th>Área declarada (ha)</th><th>Área sub-bacia (ha)</th><th>Cobertura</th><th>Ativos</th><th>Aguardando</th><th>Em análise</th></tr></thead>
      <tbody>
        ${Object.entries(porSub).filter(([k])=>k!=='—').sort((a,b)=>b[1].n-a[1].n).map(([nome,info])=>{
          const sbD = subbacias?.find(s=>s.nome===nome);
          const cob = sbD?.area>0 ? info.area/sbD.area*100 : null;
          return `<tr><td style="font-weight:600">${esc(nome)}</td><td style="text-align:center;font-weight:700">${info.n}</td><td style="text-align:right">${f2(info.area)}</td><td style="text-align:right;color:var(--cinza-500)">${sbD?f2(sbD.area):'—'}</td><td style="text-align:center;font-weight:700;color:${cob>80?'#16a34a':cob>50?'#d97706':'#dc2626'}">${cob!=null?f1(cob)+'%':'—'}</td><td style="text-align:center;color:var(--sucesso)">${info.status.ativo||0}</td><td style="text-align:center;color:var(--aviso)">${info.status.aguardando||0}</td><td style="text-align:center;color:var(--azul-medio)">${info.status.analise||0}</td></tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>`;
}

function _htmlRelHidrografiaPrint(d){
  const { hidro, tot, subbacias } = d;
  const f2 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const f1 = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
  const pctIntermt = hidro.total > 0 ? hidro.intermitentes / hidro.total * 100 : 0;
  const sorted = [...subbacias].sort((a,b) => b.pctAppDeg - a.pctAppDeg);
  return `
  <div class="rel-kpi-grid">
    <div class="rel-kpi rel-kpi-info"><div class="rel-kpi-val">${hidro.total.toLocaleString('pt-BR')}</div><div class="rel-kpi-lbl">Segmentos Hídricos</div></div>
    <div class="rel-kpi"><div class="rel-kpi-val">${(hidro.comprimento/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})} km</div><div class="rel-kpi-lbl">Comprimento Total</div></div>
    <div class="rel-kpi rel-kpi-warn"><div class="rel-kpi-val">${hidro.intermitentes}</div><div class="rel-kpi-lbl">Cursos Intermitentes</div><div class="rel-kpi-sub">${f1(pctIntermt)}%</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${hidro.perenes}</div><div class="rel-kpi-lbl">Cursos Perenes</div></div>
    <div class="rel-kpi rel-kpi-danger"><div class="rel-kpi-val">${tot.appA > 0 ? f2(tot.appA)+' ha' : '—'}</div><div class="rel-kpi-lbl">APP Degradada Total</div><div class="rel-kpi-sub">${f1(tot.pctAppDeg)}% da APP</div></div>
    <div class="rel-kpi rel-kpi-green"><div class="rel-kpi-val">${tot.appV > 0 ? f2(tot.appV)+' ha' : '—'}</div><div class="rel-kpi-lbl">APP com Vegetação</div><div class="rel-kpi-sub">${f1(100-tot.pctAppDeg)}% da APP</div></div>
  </div>
  <div class="rel-section">
    <div class="rel-section-title">🏔 Risco de Assoreamento por Sub-bacia</div>
    <table class="rel-table">
      <thead><tr><th>Sub-bacia</th><th>APP Degradada (ha)</th><th>% APP Degradada</th><th>% Desmatado</th><th>Pressão Desmatamento</th><th>Risco Assoreamento</th></tr></thead>
      <tbody>
        ${sorted.map(s => `<tr>
          <td style="font-weight:600">${esc(s.nome)}</td>
          <td style="text-align:right;color:var(--aviso)">${f2(s.appAntrop)}</td>
          <td style="text-align:center">${f1(s.pctAppDeg)}%</td>
          <td style="text-align:center">${f1(s.pctDesmat)}%</td>
          <td style="text-align:center;font-weight:700;color:${s.pctDesmat>15?'#dc2626':s.pctDesmat>8?'#d97706':'#16a34a'}">${s.pctDesmat>15?'Alta':s.pctDesmat>8?'Média':'Baixa'}</td>
          <td style="text-align:center">${s.risco==='Alto'?'<span class="rel-badge rel-badge-danger">Alto</span>':s.risco==='Médio'?'<span class="rel-badge rel-badge-warn">Médio</span>':'<span class="rel-badge rel-badge-ok">Baixo</span>'}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

// ── Utilitários ───────────────────────────────────────────────────────────
