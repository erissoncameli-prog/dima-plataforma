# Mapa Interativo → WebGIS — plano

Proposta de 28/11/2026 (revisão de engenharia + pesquisa de bibliotecas e de WebGIS abertos). Versão visual com a
maquete da tela: artifact "WebGIS do DIMA" (https://claude.ai/artifact/W3gTBcfUa3dLggiKcQri4d, privado do dono).

## Diagnóstico (antes da etapa A)

- O mapa ocupa cerca de metade da tela (menu, cabeçalho com 5 botões, faixa de 10 abas, painel direito de 268 px).
- Cada tema abre um painel grande por cima do mapa; não dá para ajustar e ver o resultado ao mesmo tempo.
- Sem lista única de camadas: estado em 15 lugares, ordem de desenho fixa, legenda à parte.
- Faltam busca, tabela de atributos, coordenada do cursor, link da vista, desenho no mapa, seleção por área,
  exportar dado geográfico e consulta ao clicar em camadas de servidor (WMS GetFeatureInfo).
- Código: `renderPagina` com 822 linhas, 872 estilos soltos, 225 cliques no HTML, 12 funções de escapar texto.

## Tela proposta

Mapa na área inteira; por cima, recolhíveis: busca única no alto; trilho de ferramentas à esquerda (Catálogo, Camadas
ativas, Ferramentas, Analisar área, Monitoramento, Tempo e comparar, Projeto); **camadas ativas** em cartões arrastáveis
(olho, opacidade, legenda, filtro, ano/data, tabela, enquadrar); painel de **detalhes** à direita para qualquer clique;
**tabela de atributos** embaixo; barra de status (graus, UTM SIRGAS 2000, escala); mapa de fundo num botão com miniatura.
Celular: painel de baixo com abas Camadas · Detalhes · Tabela · Ferramentas.

## Etapas

| Etapa | Conteúdo | Situação |
|---|---|---|
| A | Catálogo único de camadas; escape único; versões fixas; ExcelJS no lugar do SheetJS; `renderPagina` em partes | **feita 28/11/2026** |
| B | Nova tela (trilho, catálogo, camadas ativas, status, busca, fundo; celular) | **feita 28/11/2026** |
| C | Painel de detalhes único ao clicar (com GetFeatureInfo), tabela de atributos (Tabulator), seleção por área, exportar GeoJSON/KML/CSV, link da vista e vistas salvas | **feita 28/11/2026** |
| D | Desenhar/editar geometria do projeto no mapa (Leaflet-Geoman Free), Analisar área, entorno (buffer) | **feita 28/11/2026** |
| E | Camadas pesadas em PMTiles/FlatGeobuf, mapa de calor, visão 3D à parte | **visão 3D feita 29/11/2026** (MapLibre + Terrain Tiles); o resto, se fizer falta |

Cada etapa termina com `tests/mapa/conferir.js` passando, o guia "Mapa" do Aprender refeito e o Manual atualizado.

### Etapa A — o que foi feito

- `js/mapa-catalogo.js` (`MapaCatalogo`) + `js/mapa-catalogo-camadas.js` (31 camadas: pontos e áreas do projeto, 7 imagens,
  camadas enviadas, UC, TI, CAR, assentamentos, zonas, alertas, focos, linha do tempo, ZEE, meio físico, municípios, Acre).
  A legenda da tela e da impressão vem do catálogo. Funções de legenda dos módulos aceitam filtro (`monItensLegenda(qual)`,
  `mfItensLegenda(tema)`, `_zeeItensLegendaComp(id)`).
- Corrigido junto: PRODES até 2007 ignorava a barra de opacidade ao ligar e nunca mostrava a legenda do cartão (id com hífen no HTML).
- 12 funções de escapar texto → `esc()` global. Turf fixado em 6.5.0 (a 7 muda `intersect`; atualizar com cuidado) e Chart.js
  em 4.4.1 (o mesmo das outras telas). Planilha de importação em ExcelJS (data de verdade vira AAAA-MM-DD; avisos por `toast`).
- `renderPagina` dividida em 11 partes `_mpHtml*`; HTML gerado conferido igual ao anterior.
- Ficou para a etapa B: os estilos soltos do HTML (os painéis vão ser refeitos como cartões, mover agora seria trabalho perdido).
- Testes: 74 ok (8 novos: catálogo, PRODES até 2007, importação .xlsx).

### Etapa B — o que foi feito

- Moldura nova (`js/mapa-moldura.js`, `css/mapa-moldura.css`): mapa na área toda; trilho com Catálogo, Camadas ativas, Alertas,
  Projeto e Ferramentas; gaveta com a vista; busca e ações no alto; barra de status (graus, UTM, escala digitável, imagem).
- Catálogo = os painéis de cada tema reaproveitados, em grupos, com procura; o tema abre no lugar da lista e "Catálogo" volta.
- Camadas ativas: olho, opacidade, legenda, enquadrar, configurar, subir/descer/arrastar (ordem guardada e aplicada no mapa).
- Busca só nos dados da plataforma: UC, TI, assentamento, município, ponto/área/trilha do projeto, código do CAR, coordenada em
  graus ou UTM (18S/19S). Escolher enquadra, destaca e liga a camada do resultado.
- Menu da plataforma recolhido nesta tela. Celular: trilho embaixo e gaveta como folha de baixo.
- Saíram: barra de abas, cabeçalho com botões, painel lateral fixo, botão de filtros do celular, minimapa (Leaflet-MiniMap).
- **Ficou para a C**: o painel de detalhes único ao clicar (hoje cada camada abre a própria janela; o CAR segue no painel da direita).
- Testes: 81 ok (`tests/mapa/conferir.js`), com capturas do computador, do celular e do tema escuro.

### Etapa C — o que foi feito

- **Detalhes** à direita (computador): tudo o que há no ponto clicado — a janela da camada, as outras áreas no ponto e o que os
  servidores do PRODES e do IBGE informam (GetFeatureInfo). Enquadrar, ver na tabela e "o que está dentro" em cada item.
  No celular continuam os balões; o CAR continua no painel próprio.
- **Tabela de atributos** (Tabulator 6.3.1): ordenar, procurar, "só o que está na tela", seleção por retângulo e dentro de uma área,
  linha ↔ mapa nos dois sentidos.
- **Exportar** CSV (Excel), GeoJSON e KML do que está selecionado ou filtrado.
- **Copiar link** da vista e **vistas salvas** (na conta).
- Testes: 89 ok.

### Etapa D — o que foi feito

- **Editar no mapa** a área ou trilha do projeto (Geoman, com encaixe); salvar continua com a senha.
- **Desenhar área/trilha nova** (coordenação): desenho → dados → senha → gravação (caminho da importação).
- **Analisar área** (decisão do dono 28/11: entra, sem guardar): desenho, arquivo ou feição; faixa de 500 m a 10 km; UC, TI,
  assentamentos, municípios, ZEE II e III, PRODES por ano, alertas e focos, embargos e ASV, CAR; relatório A4.
- Criação de desenho pela função `fn_mapa_geometria_criar` (migração `20261129_mapa_geometria_criar`, registra `criar` no histórico).
  **Aplicada no Supabase em 29/11/2026**; teste `supabase/tests/mapa/10_geometria_criar.sql` (9 passos ok, em transação desfeita).

## Bibliotecas

Adotar: Tabulator 6.x (MIT), Leaflet-Geoman Free 2.20.x (MIT; cortar/unir/guias são pagos), Leaflet.heat 1.0.1, shpjs 6.x.
Se precisar: PMTiles + protomaps-leaflet, FlatGeobuf. Alternativa ao Geoman: Terra Draw. Esperar: Leaflet 2.0 (beta em
19/11/2026). Depois, à parte: MapLibre GL 6 (3D). Não usar (paradas desde 2023 ou antes): Leaflet.draw, VectorGrid,
sidebar-v2, leaflet-hash, panel-layers, side-by-side, browser.print, leaflet.wms; Leaflet-MiniMap (em uso, de 2018) sai na B.
Conferir versão e licença na hora de instalar.

## Decisões do dono (28/11/2026)

Aceitas as recomendações: tela proposta; menu recolhido no mapa; desenho com Leaflet-Geoman gratuito; busca só nos dados da
plataforma; ordem A → B → C → D.

## Pendente

5. ~~Analisar área × decisão F-1~~ — o dono decidiu que entra (28/11/2026), sem guardar projeto.
   (texto anterior: **Analisar área (etapa D) × decisão F-1 de 28/11** (`inventario-siguc.md`: "área desenhada / Projetos de Análise fica fora").
   A proposta é uma análise na hora, sem guardar projeto; confirmar se entra.
