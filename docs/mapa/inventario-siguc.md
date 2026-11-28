# Mapa das UCs (SIGUC) → Mapa Interativo (DIMA) — inventário para validação

Levantamento de 28/11/2026, só leitura. Origem: `siguc-ac/pages/mapa.html` (9.291 linhas) e os 18 módulos
`js/mapa-*.js`, `js/zee-imovel.js`, `js/relatorio-car.js`. Destino: `pages/mapa.html` (7.955 linhas) deste repositório.

**Como validar:** em cada item, marque **Trazer**, **Não trazer** ou **Depois**. Os itens marcados como
**DECIDIR** precisam de uma resposta antes de começar, porque mudam o tamanho do trabalho.

Situação no DIMA:
- **Já tem**: existe e faz o mesmo (nada a fazer, ou só um ajuste pequeno);
- **Parcial**: existe uma versão menor;
- **Falta**: não existe.

---

## Decisões do dono (28/11/2026)

- **E-1 → opção 2:** alertas DETER, focos de calor e as séries anuais (linha do tempo) são **lidos do SIGUC por API**
  somente leitura. O DIMA não coleta nada disso. O SIGUC precisa expor essa API (ver a seção K).
- **B-1 → investigar e fazer funcionar:** resultado na seção K.
- **F-1 → não trazer:** F4 (área desenhada / Projetos de Análise) fica fora. O botão "Abrir Projeto de Análise"
  da janela do alerta também sai.
- **H-1 → confirmado:** brigadas, ocorrências e estações dos rios (H1–H3) ficam fora.

---

## A. Estrutura do mapa

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| A1 | Barra de camadas numa faixa só, rolando de lado, com setas ‹ › e selo de contagem em cada aba | Parcial: 5 abas, sem rolagem nem selos | só tela |
| A2 | Galeria de mapas base (Google, Esri, OSM) | **Já tem** (o DIMA tem até um a mais, o Escuro) | — |
| A3 | Rosa dos ventos e minimapa | **Já tem** | — |
| A4 | Barra de escala métrica no mapa | Falta | só tela |
| A5 | **Legenda única e arrastável** com tudo o que está ligado (inclui degradê), que também sai na impressão | Falta (hoje cada aba tem a sua legenda) | só tela |
| A6 | Rótulo com a data da imagem de satélite exibida | Falta | só tela |
| A7 | Faixa de informações: datum SIRGAS 2000, fontes, ano de referência | Falta | só tela |
| A8 | Tela cheia "imersiva": painel vira gaveta de vidro com alfinete, atalho **F**, barra em vidro | Parcial (tela cheia existe, sem gaveta nem atalho) | só tela |
| A9 | Preferências do mapa salvas **na conta** (cores, camadas ligadas, posição dos painéis), valendo em qualquer aparelho | Falta (hoje só no aparelho) | tabela nova `preferencias_mapa` |
| A10 | Celular: painel vira folha de baixo para cima | **Já tem** | — |

## B. Imagens de satélite e cobertura vegetal

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| B1 | MapBiomas **Coleção 11, qualquer ano de 1985 a 2025** | Parcial: Coleção 8, só 2023 | servidor que lê o arquivo oficial (COG) e desenha os tiles + legenda `mapbiomas-col11-legenda.json` |
| B2 | PRODES anual e acumulado (WMS do INPE) | **Já tem** | — |
| B3 | Hidrografia IBGE BC250 (rios e massas d'água do estado) | Falta (o DIMA só tem a hidrografia das APAs) | só tela (WMS público) |
| B4 | NASA GIBS diário: MODIS e VIIRS cor real, anomalias térmicas, VIIRS fogo 375 m, temperatura de superfície, com escolha da data | Falta | só tela (serviço público) |
| B5 | Planet/NICFI, mosaico mensal (~4,7 m) | Falta | chave Planet + servidor. ⚠ **No SIGUC não funciona em produção** ("conta sem mosaicos") |
| B6 | Sentinel-2 por data, com filtro de nuvem | Falta | credenciais do Copernicus + servidor. ⚠ **No SIGUC o acesso está recusado (erro 401)** |
| B7 | Esri Wayback (fotos de satélite antigas da Esri, desde 2014) | Falta | servidor pequeno (lista de versões) |
| B8 | **Comparar imagens com cortina arrastável**: escolhe a fonte e a data de cada lado (MapBiomas, Wayback, Google, Planet, Sentinel, PRODES), anda data a data | Falta | B1, B7 (B5 e B6 opcionais) |
| B9 | **Linha do tempo** 2001→hoje: imagem do ano, PRODES do ano, focos do ano, totais, animação; modo "dias" (7 a 90 dias) | Falta | depende de **E1/E2**: tabelas de focos e de resumo anual, rotinas automáticas no banco |

> **DECIDIR B-1:** Planet e Sentinel não funcionam hoje no SIGUC. Trazer já (para funcionar quando houver
> credencial) ou deixar de fora?

> **Onde ficam os "servidores" (B1, B5, B6, B7):** no SIGUC são funções da Vercel (`/api/geo`, `/api/planet`,
> `/api/sentinel`, `/api/car-proxy`). O DIMA não tem pasta `/api`. Dá para criar a mesma pasta aqui (o DIMA também
> está na Vercel) ou fazer como Edge Function do Supabase. Recomendo a pasta `/api`: o código vem quase igual e
> o MapBiomas desenha tile a tile, o que sai mais barato na Vercel.

## C. Áreas territoriais

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| C1 | **UCs**: filtro por esfera, lista PI/US, cor por UC, opacidade, nomes, cartão de estatísticas | **Já tem** | — |
| C2 | UCs: janela rica com gestor(a), cargo, portaria, contato, sede, plano de manejo, conselho, link ICMBio/SEMA | Parcial (janela simples) | arquivo `uc_detalhes.json` (copiar do SIGUC) |
| C3 | UCs: **"Colorir por"** cada UC, grupo (PI/US), categoria ou esfera, com mostrar/ocultar por tipo | Falta | só tela |
| C4 | Bloco **Aparência** (UC, TI e assentamentos): cor da borda, traço (tracejado, pontilhado…), espessura, opacidade, nomes, enquadrar a camada ao abrir | Parcial (cor e opacidade) | só tela |
| C5 | Cartão das UCs com rosca "UC + TI × resto do estado" | Parcial (o cartão existe, sem a rosca) | só tela |
| C6 | **Terras Indígenas**: resumo com número, hectares e % do Acre | Parcial (o DIMA já tem filtro por fase, que o SIGUC não tem) | só tela |
| C7 | **Projetos de Assentamento do INCRA** (110): janela com as duas áreas (do ato e do desenho, com aviso se divergirem mais de 10%), famílias, fase, filtro por modalidade, botão "Ver CARs deste assentamento" | Falta | arquivo `assentamentos_acre.geojson` (copiar) |
| C8 | Municípios: preenchimento, tracejado, espessura | Parcial (cor da linha e opacidade) | só tela |
| C9 | Limite do Acre: arquivo local (não depende do IBGE no ar) e editor de estilo com sombra | Parcial (vem da API do IBGE, estilo fixo) | arquivo `acre_estado.geojson` (copiar) |
| C10 | **Zonas de manejo das UCs** (11 tipos: ZI, ZP, ZUS…) com o que cada zona permite, restrições e base legal; filtro por UC e tipo | Falta | arquivo `uc_zonas_acre.geojson` (copiar) |
| C11 | **Meio físico** (8 temas): geologia, geomorfologia, solos, vegetação, clima (IBGE), aptidão agrícola (Embrapa), massas d'água e micro-regiões hidrográficas (ANA); colorir por campo | Falta | 8 arquivos em `data/meio_fisico/` (copiar) + script de atualização |
| C12 | **ZEE do Acre**: Fase II (lei) e Fase III (nunca juntas), zona › subzona › unidade de manejo, base fundiária, quadro de áreas 2007 × 2020, 69 documentos, clique no ponto mostra o ZEE ali | Falta | arquivos em `data/zee/` (o maior tem ~15 MB; copiar) + script |

## D. CAR — Imóveis rurais

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| D1 | Carregar CARs **por UC** (WFS do SICAR) | **Já tem**. O SIGUC usa "toca o polígono da UC" e o DIMA usa "centro dentro da UC" | ajuste pequeno |
| D2 | Carregar CARs **por município** | Falta | só tela |
| D3 | Carregar CARs **por assentamento** | Falta | C7 |
| D4 | "Ampliar para o retângulo da área" (inclui o entorno) | Falta | só tela |
| D5 | Filtro por situação com contadores e painel lateral com abas (Dados, Diagnóstico, PRODES, Estilo, Marcados) | **Já tem** | — |
| D6 | Dados do proprietário só por consulta registrada (quem viu, quando), com CPF/CNPJ mascarado | Parcial: o DIMA mascara o CPF, mas **qualquer pessoa logada lê o nome do proprietário direto da tabela, sem registro** | função no banco + registro de acesso |
| D7 | **Análise pelo Código Florestal**: desmatamento consolidado antes de 2008 × autorizado (ASV do SINAFLOR) × irregular; Reserva Legal de 80% ou Art. 67 (até 4 módulos fiscais); focos × desmatamento por ano; texto jurídico com recomendação | Falta (o DIMA tem um diagnóstico ambiental próprio, com risco, APP e restauração, mas não a parte jurídica) | focos (E2) e ASV do SINAFLOR (tabela + sincronização). Sem eles, sai parcial |
| D8 | Analisar e marcar **todos** os carregados de uma vez (3 por vez, com barra, cancelável) | Parcial ("Calcular todos" no relatório ambiental) | só tela |
| D9 | **Embargos IBAMA/IMAC** no relatório do imóvel | Falta | tabela de embargos + carga semanal (no SIGUC usa PostGIS) |
| D10 | **ZEE sobre o imóvel** (zona, subzona e unidade, em ha e %) no relatório | Falta | C12 |
| D11 | **Relatório do CAR**: escopo imóvel / marcados / UC inteira; sintético ou detalhado; responsável técnico que assina; **mapas reais** com grade UTM, escala e quadro de localização no Acre; laudo da UC | Parcial: o DIMA tem o relatório dos marcados, mas "fotografa" o mapa | refazer no molde FolhaA4 do DIMA (o SIGUC usa outro cabeçalho e protocolo) |

## E. Monitoramento: alertas e focos

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| E1 | **DETER**: alertas de desmatamento dos últimos 7 dias | Falta | tabela `alertas_ambientais` + Edge Function de coleta + rotina automática |
| E2 | **Focos de calor** FIRMS e BDQueimadas (1, 3 ou 7 dias), com satélite, FRP e confiança | Falta | tabela `focos_calor` + Edge Function de coleta + chave da NASA FIRMS + rotina automática |
| E3 | Filtros: fonte, severidade, período, **só dentro / só fora de UC**; recorte pelo limite do Acre (na tela, na coleta e no banco) | Falta | E1, E2 e o limite do Acre no banco |
| E4 | Atualização automática a cada 5 min ("atualizado há N min") | Falta | E1, E2 |
| E5 | Painel-resumo: dentro × fora de UC, por tipo, por fonte, últimos 7 dias, UCs mais atingidas | Falta | E1, E2 |
| E6 | Análise de um alerta (gaveta com PRODES, focos e enquadramento legal) | Falta | E1, E2 |
| E7 | "Testar APIs" das fontes (super_admin) | Falta | E1, E2 |

> **DECIDIR E-1 (o maior):** o SIGUC já coleta DETER e focos todo dia para o Acre inteiro. Há três caminhos:
> 1. **Repetir a coleta no DIMA**: tabelas, Edge Functions e rotinas iguais às do SIGUC. O DIMA fica independente,
>    mas a coleta passa a acontecer em dobro.
> 2. **O DIMA lê do SIGUC** por uma API somente leitura (o SIGUC expõe e o DIMA consome com uma chave). Os dados
>    são os mesmos, sem duplicar, mas o DIMA passa a depender do SIGUC estar no ar.
> 3. **Não trazer** E1–E7 nem a linha do tempo (B9).
>
> A linha do tempo (B9) e parte da análise jurídica do CAR (D7) dependem dessa resposta.

## F. Ferramentas

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| F1 | **Medir**: coordenada (graus e UTM SIRGAS, com copiar), distância, área e perímetro. Duplo clique ou Enter conclui, Backspace desfaz, Esc cancela; nada é gravado | Falta (o DIMA só mede a geometria já salva) | só tela + proj4 |
| F2 | **Minha localização**: ponto e círculo de precisão, acompanhar, coordenada, "dentro da UC X", copiar | Falta (só o botão GPS do formulário de ponto) | só tela |
| F3 | **Imprimir o mapa** numa folha A4 deitada com legenda, norte, escala e referência | Falta | adaptar ao molde FolhaA4 do DIMA |
| F4 | **Desenhar área de análise** (Projetos de Análise: verificação de campo, sobrevoo, fiscalização…), inclusive a partir de um alerta | Falta | tabela `projetos_analise` + leaflet-draw |

> **DECIDIR F-1:** no DIMA, uma área desenhada para análise deveria virar um **Projeto de Análise** (tabela nova,
> como no SIGUC) ou uma **tarefa** do Painel de Tarefas com o desenho anexado?

## G. Camadas enviadas pelo usuário

| # | Funcionalidade | DIMA hoje | O que exige |
|---|---|---|---|
| G1 | Enviar GeoJSON e Shapefile (.zip, vários .shp) | **Já tem** (só super_admin, em `apa_demarcacoes`) | — |
| G2 | Enviar **KML e KMZ**: a tabela da descrição vira atributos, o resto fica como texto puro, e o que não é aceito é contado e avisado | Falta | togeojson 7.1.2 (vendorizar) |
| G3 | **Janela configurável** por camada: título, campos, rótulos, prefixo/sufixo, casas; medidas marcadas "não registrais" | Falta (a janela tem campos fixos por tipo de camada) | só tela + coluna de configuração |
| G4 | **Colorir por atributo**: classes (até 12) ou degradê linear/log, com legenda | Falta (hoje é cor manual por feição) | só tela |
| G5 | **Dado pessoal separado automaticamente**: campo com CPF, nome de ocupante ou proprietário vai para uma tabela fechada; só quem pode vê, mascarado e com registro de acesso | Falta | gatilho + tabela + função no banco + linha no ROPA |
| G6 | Renomear camada | a conferir | só tela |

## H. Do SIGUC que provavelmente **não** cabe no DIMA (recomendo não trazer)

| # | Camada | Por quê |
|---|---|---|
| H1 | Brigadas comunitárias (registros de campo, mancha de calor, área de queimada evitada) | os dados são do módulo de brigadas do SIGUC; o DIMA não tem |
| H2 | Ocorrências | a tabela não tem coordenada: o SIGUC espalha os pontos **ao acaso** em volta do centro do Acre |
| H3 | Estações hidrometeorológicas (nível dos rios) | os dados são do módulo Recursos Hídricos do SIGUC |

> **DECIDIR H-1:** confirmar que H1–H3 ficam de fora. Se quiser as estações (H3), dá para ler do SIGUC pelo mesmo
> caminho do item E-1, opção 2.

## I. O que só o DIMA tem (fica como está)

- Pontos de entrega, polígonos e trilhas, com fotos, vídeo, pontos especiais e editor de vértices.
- Vínculo com a Matriz de Resultados, ODS e metas Kunming-Montreal.
- Relatório Analítico Ambiental (sub-bacias, hidrografia, texto e diagnóstico CAR da sessão).
- Importação de pontos por planilha (.xlsx).
- Filtro de TI por fase.
- Tema claro/escuro na moldura.
- Mapa do site público.

## J. Problemas no mapa atual do DIMA achados no caminho

Não fazem parte do SIGUC, mas ficam na mesma tela. Proponho corrigir junto.

| # | Problema | Risco |
|---|---|---|
| J1 | A Edge Function `prodes-proxy` do repositório devolve um formato diferente do que a tela lê. Se a versão publicada for a mesma, **a aba PRODES do CAR fica vazia** | conferir a versão publicada |
| J2 | A senha de confirmação do ponto é conferida **no navegador** (`signInWithPassword`) e o registro em `mapa_pontos_log` é gravado pela própria tela | contraria a regra "nunca conferir senha no navegador" |
| J3 | Salvar polígono ou trilha **apaga o grupo e recria**: se a 2ª etapa falhar, o desenho se perde | perda de dado |
| J4 | `trilha_metadata` e `geometria_fotos` aceitam gravação de **qualquer pessoa logada** | edição por quem não é editor |
| J5 | `car_dados_locais` (nome do proprietário) é legível por qualquer pessoa logada, sem registro (é o mesmo do D6) | LGPD |
| J6 | Nenhum dos dois mapas tem busca de lugar/UC nem coordenada do cursor | — (só anotação) |

---

## K. Planet e Sentinel-2: por que não funcionam e como resolver (teste de 28/11/2026)

Testei os servidores do SIGUC em produção (`siguc-ac.vercel.app/api/planet` e `/api/sentinel`).

### Sentinel-2: credencial recusada, e isso tem conserto

- Resposta: `token-http-401`. O próprio login do Copernicus recusa o `CDSE_CLIENT_ID`/`CDSE_CLIENT_SECRET`
  gravados na Vercel. O código está certo, inclusive o endereço do login (o mesmo da documentação do Copernicus).
- Causa provável: o cliente OAuth **venceu** ou foi apagado. No Copernicus, cada cliente nasce com uma data de
  validade (ou "nunca vence"), e o vencido vai para a lista de inativos. Também pode haver espaço ou caractere
  sobrando ao colar o segredo na Vercel.
- **Conserto (só o dono da conta pode fazer, porque envolve senha e segredo):**
  1. Entrar em `shapps.dataspace.copernicus.eu/dashboard/#/account/settings` › **OAuth clients**.
  2. Ver se o cliente antigo está inativo e criar um novo, com validade longa ou "Never expire".
  3. Copiar o ID e o segredo (o segredo aparece uma vez só) para as variáveis da Vercel e publicar de novo.
  4. Avisar aqui: eu confiro de novo o servidor (datas e tile).
- **Cota gratuita** (conta "Copernicus General"): **10.000 pedidos e 10.000 unidades de processamento por mês**,
  e 300 por minuto. Cada quadradinho (tile) de imagem é um pedido, e uma tela de mapa pede de 20 a 40 tiles.
  Por isso:
  - **o DIMA deve ter a sua própria conta do Copernicus** e o seu próprio servidor `/api/sentinel`; dividir a
    conta com o SIGUC dividiria a cota;
  - o cache na Vercel (ano fechado = guardado por 30 dias) é essencial e vem junto com o código;
  - ⚠ **os servidores do SIGUC aceitam pedidos de qualquer site** (`Access-Control-Allow-Origin: *`, sem login).
    Qualquer pessoa pode gastar a cota do SIGUC. Recomendo restringir no SIGUC; no DIMA o servidor nasce restrito.

### Planet/NICFI: o programa gratuito acabou

- Resposta: `conta-sem-mosaicos`. A chave é **aceita** (senão o erro seria outro), mas a conta não enxerga
  nenhum mosaico, e o tile devolve 404.
- Causa: o **programa NICFI (imagens Planet grátis para florestas tropicais) terminou em 23/01/2025**. Global
  Forest Watch e Collect Earth Online tiraram as imagens em 01/04/2025. A Planet passou a vender o mesmo produto
  (Tropical Forest Observatory, por assinatura). O NICFI anunciou uma nova fase, mas não achei confirmação de que
  ela começou.
- **Não há conserto técnico**: só volta com assinatura paga ou com uma nova fase do NICFI que inclua a SEMA.
- Proposta: trazer o código da Planet **desligado**, e ele acende sozinho quando houver chave com mosaicos (o
  servidor já sabe dizer "conta sem mosaicos"). Para imagem frequente e de graça, ficam o **Sentinel-2** (10 m, a
  cada ~5 dias), a **NASA GIBS** (diária, baixa resolução) e o **Esri Wayback** (alta resolução, poucas datas
  por ano).

Fontes: [NICFI — nova fase](https://www.nicfi.no/2025/01/28/nicfi-satellite-data-program-enters-new-phase/),
[GFW — Planet não está mais disponível](https://www.globalforestwatch.org/blog/data-and-tools/planet-imagery-changes-gfw/),
[CEO — fim do NICFI](https://www.collect.earth/planet-imagery-via-nicfi-is-no-longer-available-on-ceo/),
[Copernicus — autenticação](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html),
[Copernicus — cotas](https://documentation.dataspace.copernicus.eu/Quotas.html).

## L. API do SIGUC para o DIMA (decisão E-1)

**O SIGUC ainda não tem API de dados** (conferido em 28/11/2026: nenhuma Edge Function nem tabela de chaves). Ela
precisa ser criada no SIGUC, no padrão
da API do DIMA (`docs/api/README.md`): somente leitura, chave própria guardada só como SHA-256, origem restrita.
Ela entrega:
- alertas DETER dos últimos 7 dias, já recortados pelo Acre, com a UC;
- focos de calor de 1, 3 ou 7 dias (FIRMS e BDQueimadas), já recortados;
- `focos_resumo_ano`, `prodes_resumo_ano` e os focos de um ano (linha do tempo);
- a data da última coleta de cada fonte (no lugar do "Testar APIs").

Os dados são públicos (INPE e NASA), sem dado pessoal. A chave do DIMA fica num servidor do DIMA, nunca na tela.

## Andamento

**Etapa 1 — feita em 28/11/2026** (falta colar a parte B no SQL Editor, ver abaixo):
- A4 escala, A5 legenda única, A6 rótulo da imagem, A7 referência (SIRGAS 2000) — `js/mapa-cartografia.js`.
- F1 medir e F2 minha localização — `js/mapa-medicao.js`, `js/mapa-gps.js`.
- B3 rios do IBGE (BC100 Acre 2023) e B4 imagem do dia da NASA, na aba Cobertura Vegetal.
- G2 KML/KMZ, G3 janela configurável, G4 cor por atributo, G5 dado pessoal separado — `js/mapa-kml.js`,
  `js/mapa-camadas-config.js`, gatilho `trg_apa_demarcacoes_extrair_pessoais`.
- J1 PRODES do CAR (Edge Function `prodes-proxy` v13), J2 senha no servidor (`mapa-confirmar`), J5 titular do CAR por
  função com registro. J3/J4 (salvar polígono e trilha numa transação; gravação direta fechada) estão em
  `supabase/migrations/20261128_mapa_etapa1_b_sql_editor.sql` — **colar no SQL Editor**; até lá a tela usa o caminho antigo.
- Conferência: `tests/mapa/conferir.js` (17 itens, banco falso).

**Etapa 2 — feita em 28/11/2026:**
- B1 MapBiomas de qualquer ano (1985–2025), pela **API da plataforma MapBiomas** (tiles do Earth Engine), sem servidor nosso.
  O caminho do SIGUC (servidor que lê o COG oficial) e o do DIMA (tiles da Coleção 8) pararam: o bucket público fechou (403).
- B7 Esri Wayback e B8 comparar imagens (cortina com MapBiomas, Wayback, Google, Sentinel-2, PRODES e Planet).
- B5/B6 Planet e Sentinel-2: servidores `/api/planet` e `/api/sentinel` na Vercel, com trava de origem. **Para ligar o
  Sentinel-2**: criar a conta do DIMA no Copernicus Data Space, gerar um cliente OAuth e pôr `CDSE_CLIENT_ID` e
  `CDSE_CLIENT_SECRET` nas variáveis da Vercel do DIMA. Planet só com assinatura.
- Conferência: `tests/mapa/conferir.js` (26 itens; usa a API do MapBiomas e a lista do Wayback de verdade).

**Etapa 3 — feita em 28/11/2026:**
- C7 assentamentos do INCRA (aba própria, filtro por modalidade, as duas áreas, aparência), C10 zonas de manejo (dentro da
  aba de UCs; botão "Ver zonas de manejo" na janela da UC), C11 meio físico (8 temas) e C12 ZEE (Fase II/III, base fundiária,
  quadro de áreas, 71 documentos) — módulos e dados do SIGUC.
- C2 janela da UC com gestão, conselho, plano de manejo e links (sem telefone nem e-mail pessoal: retirados também do arquivo).
- C6 resumo das TIs (hectares e % do Acre). C9 limite do Acre lido do arquivo do site (IBGE só de reserva).
- **Ficou para depois** (são de aparência, sem dado novo): C3 colorir UCs por grupo/categoria/esfera, C4 bloco Aparência de
  UC/TI, C5 rosca no cartão das UCs, C8 estilo dos municípios, editor de sombra do limite do Acre; e a análise PRODES por zona
  (vai com o CAR, etapa 4). Também o botão "Ver CARs deste assentamento" (depende do CAR por assentamento, D3).
- Conferência: `tests/mapa/conferir.js` (34 itens).

**Etapa 4 — feita em 28/11/2026:**
- D1 CAR por UC passa a ser "toca o polígono" (`turf.booleanIntersects`), não mais "centro dentro da UC". D2 por município (pelo
  município do cadastro no SICAR) e D3 por assentamento (botão "Ver CARs deste assentamento" na janela do PA, contagem AST/IRU).
  D4 "Incluir o entorno" (retângulo inteiro). Módulo `js/mapa-car-carga.js`. O WFS do SICAR é lido direto do navegador (CORS ok).
- D8 "Analisar e marcar os visíveis": diagnóstico + PRODES, 3 por vez, cancelável, marca todos.
- D10 ZEE Fase III no imóvel (`js/mapa-zee-imovel.js`, cópia do `zee-imovel.js` do SIGUC).
- D11 relatório do CAR refeito na FolhaA4 (`js/mapa-car-relatorio.js`): imóvel aberto, marcados (busca no SICAR os de outra área) ou
  visíveis (até 150); sintético ou detalhado; com ou sem satélite; responsável técnico que assina; titular só se marcado. Mapas de
  verdade por `js/mapa-carta.js` (satélite Esri montado no navegador + grade UTM, escala, norte, localização no Acre). A captura de tela
  com html2canvas saiu.
- **Ficou para a etapa 5** (dependem da API de dados do SIGUC): D7 análise pelo Código Florestal (ASV do SINAFLOR, focos) e D9
  embargos IBAMA/IMAC. Também o laudo da UC inteira e o relatório "CAR na UC" do SIGUC.
- **Sentinel-2 adiado** (28/11/2026): o cadastro no Copernicus travou no captcha. Sem a credencial a tela mostra "ainda não ligado".
- Conferência: `tests/mapa/conferir.js` (43 itens; o SICAR é falso no teste porque o WFS recusa o navegador "sem tela").

**Etapa 5 — feita em 28/11/2026 (dados lidos do SIGUC):**
- SIGUC: migration 369 (`api_externa_clientes`, `api_externa_acessos`, `fn_apix_*`) e Edge Function `api-dados-ambientais`. DIMA:
  Edge Function `siguc-dados` e tabela `integracao_chaves` (a chave nasceu no banco do DIMA; o SIGUC guarda só o SHA-256).
- E1 alertas DETER, E2 focos FIRMS/BDQueimadas, E3 filtros (severidade, tipo, fonte, dentro/fora de UC; o recorte pelo Acre vem do
  SIGUC), E4 atualização a cada 5 min, E5 resumo, E6 análise do alerta (PRODES, focos, enquadramento), E7 = "última coleta de cada
  fonte" (no lugar do "Testar APIs"). B9 linha do tempo (anos e dias). D7 Código Florestal e D9 embargos no relatório do CAR.
- **Achado:** o último alerta DETER gravado no SIGUC é de 19/10/2026 (focos em dia). A tela avisa; conferir a coleta no SIGUC.
- As ASV do SIGUC não têm polígono (só ponto; 10 de 46 com o código do CAR): a área autorizada é a declarada na ASV.
- Conferência: `tests/mapa/conferir.js` (58 itens; SIGUC e PRODES falsos no teste).

**Etapa 6 — feita em 29/11/2026:**
- A1 barra numa faixa com setas (`js/mapa-barra.js`); F3 imprimir o mapa na FolhaA4 com o fundo e as camadas da tela
  (`js/mapa-imprimir.js`); A9 preferências na conta (`js/mapa-preferencias.js`, tabela `mapa_preferencias`); A8 tela cheia
  imersiva com gaveta, alfinete e tecla F (`js/mapa-imersivo.js`). F4 (área desenhada) segue fora por decisão do dono.
- Conferência: `tests/mapa/conferir.js` (66 itens).
- **Ficou para depois** (só aparência): C3 colorir UCs por tipo, C4 bloco Aparência, C5 rosca das UCs, C8 estilo dos municípios.
- **Depende do dono:** Sentinel-2 (conta no Copernicus) e Planet (assinatura).

**Defeitos do SIGUC achados no caminho** (o DIMA já saiu corrigido; falta corrigir lá):
- `data/uc_detalhes.json` é público no site do SIGUC e traz telefone e e-mail pessoal (Gmail) de gestores.
- MapBiomas: o servidor `/api/geo?svc=tile` responde `cog-http-403` (bucket `mapbiomas-public` fechado). Trocar pela API da
  plataforma, como em `js/mapa-camadas.js` do DIMA.
- Servidores `/api/sentinel`, `/api/planet` e `/api/geo` aceitam pedido de qualquer site (`Access-Control-Allow-Origin: *`, sem
  trava): copiar a trava `api/_origem.js` do DIMA.
- NASA GIBS: o endereço sem `_Level{N}` responde 400 ("TILEMATRIXSET is invalid") e alguns produtos (VIIRS SNPP cor real,
  anomalias térmicas, VIIRS fogo 375 m) não respondem mais em Web Mercator.
- Hidrografia IBGE: `CCAR:BC250_Massa_Dagua_A`/`CCAR:BC250_Trecho_Drenagem_L` não existem mais ("LayerNotDefined");
  para o Acre há `CCAR:BC100_AC_2023_*`.

## Proposta de ordem (depois da validação)

1. **Ferramentas e base**: A4–A7, F1, F2, B3, B4, G2–G5, J1–J5.
2. **Imagens**: B1, B7, B8 (comparação), e B5/B6 se a decisão B-1 for "trazer".
3. **Áreas territoriais**: C2–C12 (assentamentos, zonas, meio físico, ZEE, aparência).
4. **CAR**: D1–D4, D6, D8, D10, D11; D7 e D9 conforme E-1.
5. **Monitoramento**: E1–E7 e B9, conforme E-1.
6. **Impressão e conta**: F3, A9, A1, A8; F4 conforme F-1.

Cada etapa sai em uso antes da próxima começar.
