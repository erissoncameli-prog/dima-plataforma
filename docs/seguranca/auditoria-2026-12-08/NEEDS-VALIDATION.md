# Precisam de validação — dima-plataforma

Auditoria de segurança de 08/12/2026, commit `93f9916`. Cada item abaixo é uma hipótese com caminho no código, mas que **depende de um fato fora do repositório** (configuração na Supabase ou na Vercel, esquema base que não está nas migrações, comportamento de serviço externo). Não têm severidade: não são achados confirmados nem descartados. Para cada um vai o que falta saber e como o dono confere sem risco.

## Índice

- V01 — /api/sentinel e /api/planet gastam a cota Copernicus/Planet de quem forja Origin/Referer ou usa um domínio fundobrasilonu-plataforma-*.vercel.app de terceiro
- V02 — Contrato informado pelo cliente na entrega decide a permissão sobre produto de outro contrato (inclusive o fornecedor avaliando o próprio produto)
- V03 — Galeria pública: a marcação do super_admin não fixa o arquivo; quem altera a entrega troca a URL e o site público passa a servir qualquer objeto de qualquer bucket privado
- V04 — Mapa público (fn_publico_mapa) mostra pontos de entregas ainda não avaliadas, gravados pelo próprio fornecedor
- V05 — XSS armazenado no mapa do portal público (mesma origem da plataforma) por ponto de entrega gravado por fornecedor
- V06 — Bucket tdrs-arquivos sem policies de leitura/escrita no repositório: TDRs e arquivos com SHA-256 registrado podem estar legíveis e sobrescrevíveis por qualquer logado
- V07 — gerar-pdf-relatorio renderiza HTML arbitrário no Browserless com o token do projeto, sem checar o chamador
- V08 — E-mail de entrada vira comentário/anexo em nome de usuário interno ou fornecedor com base só no cabeçalho From:
- V09 — sugerir-correcoes-tdr devolve o conteúdo de qualquer objeto do Storage (ou de qualquer URL buscada pelo servidor) apontado em tdrs.arquivo_url
- V10 — URL de documento de entrega gravada pelo fornecedor faz reset-produto-entregas (service_role) remover arquivo de qualquer bucket
- V11 — fn_criar_tarefa deixa delegar quando o perfil da sessão é NULL (conta desativada ou suspensa com JWT ainda válido)
- V12 — Documento do TDR: proposta decidida e comentário resolvido por qualquer usuário quando o TDR não tem elaboradora nem criador (NULL-pass)
- V13 — Usuário logado pode ligar a própria flag deve_trocar_senha e trocar a senha sem informar a senha atual
- V14 — Coordenação pode reativar conta desativada e tirar a suspensão por inatividade (regra reserva ao super_admin)
- V15 — Usuário evita a suspensão por inatividade gravando data futura em ultimo_acesso_em
- V16 — Trocar o próprio nome no perfil dá acesso (ver e editar) aos protocolos de viagem de outra pessoa
- V17 — Segregação de viagem identifica o participante só por e-mail ou nome idêntico — financeiro ou super_admin viajante pode passar como 'não participante'
- V18 — Protocolo de viagem chega a 'aprovado' sem a decisão com senha do super_admin (rascunho/solicitado → em_prestacao → aprovado)

### V01 — /api/sentinel e /api/planet gastam a cota Copernicus/Planet de quem forja Origin/Referer ou usa um domínio fundobrasilonu-plataforma-*.vercel.app de terceiro

`api/_origem.js:origemPermitida:referer-forjavel-cota-cdse-planet`

**Hipótese.** A única trava das funções Vercel que usam a conta CDSE e a PLANET_API_KEY é origemPermitida, que confia no Origin/Referer enviado pelo cliente. Fora do navegador o cabeçalho é forjável (o comentário de api/_origem.js admite isso). Além disso, a regex de prévias aceita qualquer hostname fundobrasilonu-plataforma-<algo>.vercel.app, que um terceiro obtém criando um projeto Vercel com esse prefixo. Isso derrota a própria intenção declarada ('outro site não gasta a cota') até em navegador. Não há login nem limite por chamador. Data (qualquer AAAA-MM-DD), nuvem, ano, x/y sem teto superior, nome de mosaico e parâmetros extras geram chaves novas no cache da borda, e cada falta no cache vira um pedido pago ao Process API do Sentinel Hub ou a tiles.planet.com. O impacto (esgotar a cota mensal e deixar Sentinel-2/Planet fora do ar para todos, ou gerar custo) depende de as credenciais estarem configuradas e dos limites e proteções da conta e da Vercel, que não aparecem no repositório.

**Causa provável.** O uso de um recurso pago compartilhado é autorizado por cabeçalhos controlados pelo cliente (Origin/Referer), com lista permissiva (localhost e curinga de subdomínio registrável), sem autenticação, sem limite por chamador e com chaves de cache não canônicas.

**Caminho no código**

- **entrypoint** `api/sentinel.js:243` (module.exports) — Handler público GET /api/sentinel. A única barreira é origemPermitida(req), na linha 246.
- **propagation** `api/_origem.js:29` (origemPermitida) — Lê req.headers.origin || referer || referrer, cabeçalhos que o cliente define.
- **propagation** `api/_origem.js:22` (_hostPermitido) — Aceita qualquer fundobrasilonu-plataforma-[a-z0-9-]+.vercel.app, além de localhost e 127.0.0.1 (linha 21).
- **propagation** `api/sentinel.js:121` (_tiles) — data aceita qualquer AAAA-MM-DD, nuvem qualquer inteiro, e x/y só têm limite inferior (linha 100): cada variação é uma chave de cache nova.
- **propagation** `api/sentinel.js:152` (_tiles) — POST ao PROCESS_URL com o token da conta CDSE do projeto.
- **sink** `api/planet.js:58` (handleTiles) — fetch a tiles.planet.com com api_key=PLANET_API_KEY, para qualquer mosaico que passe a regex, depois da mesma trava (linha 145).

**Evidências**

- `api/_origem.js:7` — O comentário admite que o Referer é forjável e conta com a cota do Copernicus como limite, que é justamente o recurso compartilhado que se esgota.
- `api/_origem.js:22` — A regex de prévias aceita projetos Vercel de terceiros cujo nome comece com fundobrasilonu-plataforma-.
- `api/sentinel.js:246` — Não há checagem de sessão Supabase nem limite por IP ou usuário antes de chamar o provedor.
- `api/sentinel.js:93` — Sem CDSE_CLIENT_ID/SECRET, a função devolve tile vazio sem custo: o impacto depende da configuração de implantação.
- `api/planet.js:51` — O nome de mosaico é validado só pelo formato, então as chaves de cache são ilimitadas.
- `vercel.json:1` — Não há regra de rate limit ou firewall versionada para /api/*.

**O que impede confirmar só pelo código**

- Não se vê no repositório se CDSE_CLIENT_ID/CDSE_CLIENT_SECRET e PLANET_API_KEY estão configuradas na Vercel de produção. Sem elas não há custo nem cota consumida.
- Não se veem os limites efetivos da conta Copernicus/Planet (cota mensal, cobrança de excedente, o que conta como pedido) nem uma eventual regra de Vercel Firewall ou rate limit criada no painel. Isso decide se há impacto compartilhado real.

**Como o dono confere**

- No ambiente: O dono confere no painel da Vercel do DIMA se CDSE_* e PLANET_API_KEY existem e se há regra de firewall ou rate limit para /api/*, e nos painéis do Copernicus e da Planet o consumo mensal e se há cobrança de excedente. Correção sugerida: exigir a sessão da plataforma (Authorization: Bearer conferido em /auth/v1/user) ou um token curto emitido por Edge Function; tirar localhost e o curinga de prévias em produção (ou ancorar no sufixo do time Vercel do projeto); limitar por usuário ou IP; limitar x/y a 0..2^z−1 e ignorar parâmetros extras.
- Em projeto de teste: Num projeto Vercel de teste, com credenciais CDSE de uma conta de teste: chamar GET /api/sentinel?z=14&x=5000&y=8000&data=2026-01-01 por curl, sem cabeçalho (espera 403) e com 'Referer: http://localhost/' (espera 200). Variar data, x e um parâmetro extra para confirmar que a borda não tem o tile em cache, e conferir no painel do Copernicus que o contador de pedidos sobe. Repetir com 'Origin: https://fundobrasilonu-plataforma-teste.vercel.app'.

---

### V02 — Contrato informado pelo cliente na entrega decide a permissão sobre produto de outro contrato (inclusive o fornecedor avaliando o próprio produto)

`fn_contrato_da_entrega:contrato_id-do-cliente-prevalece-sobre-produto`

**Hipótese.** contratos_produtos_entregas guarda produto_id e contrato_id, ambos enviados pelo navegador (js/produtos.js:1840). As decisões de permissão usam fn_contrato_da_entrega(produto_id, contrato_id) = coalesce(contrato_id, contrato do produto): cpe_all, cpe_fornecedor, ed_ins, fn_trg_entrega_guarda_avaliacao, fn_conf_bloqueio, fn_pmc_atividade_do_produto; a Edge Function conferir-nota-tecnica e fn_parecer_entrega/fn_aderencia_permissoes usam e.contrato_id cru. Já a situação do produto (fn_atualizar_situacao_produto) e o aviso aos responsáveis (join pelo cp.contrato_id) operam sobre o produto real. Se o banco aceitar contrato_id diferente do contrato do produto: (a) fornecedor de A cria entrega 'em_analise' do produto P do contrato B (contrato_id = A); (b) responsável/substituto de A, ou super_admin, que seja fornecedor de B cria entrega do PRÓPRIO produto de B com contrato_id = A e a devolve ou leva a em_conferencia, contornando 'fornecedor nunca avalia o próprio produto, nem super_admin'. A guarda do produto (fn_trg_cp_guarda_situacao) olha o contrato certo, mas só em pg_trigger_depth() = 1, então não pega a mudança derivada da entrega.

**Causa provável.** fn_contrato_da_entrega (20261009_produtos_escrita_responsavel.sql:50) dá precedência ao contrato_id da linha, que é dado do cliente, e nenhuma constraint ou gatilho no repositório obriga contrato_id = contratos_produtos.contrato_id do produto_id nem impede trocar produto_id numa entrega pendente.

**Caminho no código**

- **entrypoint** `js/produtos.js:1840` (registrar entrega) — INSERT direto em contratos_produtos_entregas com produto_id e contrato_id vindos do cliente.
- **propagation** `supabase/migrations/20261009_produtos_escrita_responsavel.sql:50` (fn_contrato_da_entrega) — coalesce(p_contrato_id, contrato do produto): o contrato_id informado vence.
- **propagation** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:204` (policy cpe_fornecedor) — USING/WITH CHECK fn_pode_registrar_entrega(fn_contrato_da_entrega(produto_id, contrato_id)) — avaliado contra o contrato A informado; aceita 'em_analise' (:211).
- **propagation** `supabase/migrations/20261009_produtos_escrita_responsavel.sql:68` (policy cpe_all) — fn_pode_avaliar_contrato(fn_contrato_da_entrega(...)) — quem avalia A grava/avalia entrega de produto de B.
- **propagation** `supabase/migrations/20261130_produto_conferencia.sql:302` (fn_trg_entrega_guarda_avaliacao) — Guarda de em_conferencia/devolvida usa o contrato informado; fn_eh_fornecedor_do_contrato(A) é falso para o fornecedor de B.
- **propagation** `supabase/functions/conferir-nota-tecnica/index.ts:324` (conferir/confirmar_aprovacao) — Autoriza com fn_pode_avaliar_contrato(ent.contrato_id) — o contrato embutido na entrega (A).
- **propagation** `supabase/migrations/20261130_produto_conferencia.sql:126` (fn_conf_bloqueio) — Exclusão do fornecedor na conferência também usa fn_contrato_da_entrega (contrato A).
- **sink** `supabase/migrations/20261130_produto_conferencia.sql:315` (fn_atualizar_situacao_produto / aviso de avaliação) — Situação do produto deriva das entregas por new.produto_id (produto do contrato B); o aviso 'aguarda parecer' (:456) junta pelo cp.contrato_id real.

**Evidências**

- `supabase/migrations/20261009_produtos_escrita_responsavel.sql:50` — select coalesce(p_contrato_id, (select cp.contrato_id from contratos_produtos cp where cp.id = p_produto_id)).
- `supabase/migrations/20261026_produto_entrega_fornecedor.sql:211` — cpe_fornecedor aceita situacao 'em_analise' no INSERT; não compara contrato_id com o do produto.
- `supabase/migrations/20261130_produto_conferencia.sql:358` — fn_trg_cp_guarda_situacao (contrato real do produto) só age com pg_trigger_depth() = 1; a mudança derivada da entrega roda em profundidade 2.
- `supabase/functions/conferir-nota-tecnica/index.ts:321` — Lê contrato_id da entrega e confere permissão só por ele.
- `supabase/migrations/20261201_produto_aderencia.sql:572` — fn_parecer_entrega usa e.contrato_id cru em fn_aderencia_permissoes — mesma causa.

**O que impede confirmar só pelo código**

- O esquema base de contratos_produtos_entregas (constraints, FK composta, gatilho que preencha/valide contrato_id a partir do produto) não está no repositório; um controle fora dele pode impedir o descasamento e é decisivo.
- A ligação (CREATE TRIGGER) de fn_atualizar_situacao_produto e a definição original de cpe_all (comando e papéis) não estão versionadas.
- Execução proibida nesta rodada: o efeito foi determinado só por leitura do código.

**Como o dono confere**

- No ambiente: O dono roda no SQL Editor (só leitura): select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.contratos_produtos_entregas'::regclass; select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid='public.contratos_produtos_entregas'::regclass and not tgisinternal; e conta descasamentos: select count(*) from contratos_produtos_entregas e join contratos_produtos cp on cp.id=e.produto_id where e.contrato_id is distinct from cp.contrato_id and e.contrato_id is not null. Correção mínima sem DROP: create or replace de fn_contrato_da_entrega devolvendo sempre o contrato do produto (ou gatilho BEFORE INSERT/UPDATE que force new.contrato_id := cp.contrato_id e recuse troca de produto_id).
- Em projeto de teste: Num projeto de teste com o esquema exportado da produção (pg_dump --schema-only) e dados fictícios: contrato A (atividade X, responsável U) e contrato B (fornecedor F vinculado a U em fornecedor_usuarios). Logado como U, INSERT em contratos_produtos_entregas {produto_id: produto de B, contrato_id: A, situacao:'pendente', fotos_total:1, criado_por: U}, levar a 'em_analise' com triagem e depois UPDATE para 'devolvida' com despacho. Se passar, a regra 'fornecedor não avalia o próprio produto' está quebrada. Regressão: o INSERT deve falhar.

---

### V03 — Galeria pública: a marcação do super_admin não fixa o arquivo; quem altera a entrega troca a URL e o site público passa a servir qualquer objeto de qualquer bucket privado

`publico-arquivo-caminho-sem-vinculo-arquivo`

**Hipótese.** acervo_publicacoes guarda só o midia_id (ex.: 'entrega:<id>'), sem a URL nem o SHA-256 do arquivo conferido (fn_acervo_definir_publico). vw_acervo_midias lê a arquivo_url atual da entrega, e vw_acervo_publicacoes.valida só exige marcado + vigente + classe produto + entrega aprovada. fn_publico_arquivo_caminho tira bucket e caminho de qualquer URL /storage/v1/object/(public|sign|authenticated)/<bucket>/<caminho> (a extensão 'pdf' vem de arquivo_nome/URL). publico-produto, chamada com a chave anon, baixa com service_role sem lista de buckets. Nenhum gatilho de contratos_produtos_entregas trava arquivo_url/arquivo_nome de entrega aprovada (as travas olham situação, decisão e nota técnica). Quem passa em cpe_all pode trocar a URL de uma entrega publicada. No mínimo é o responsável/substituto da atividade (fn_pode_avaliar_contrato). Se 20261009_produtos_rls_leitura foi aplicada depois de 20261009_produtos_escrita_responsavel (ordem por nome), é qualquer um que vê o contrato, inclusive o fornecedor vinculado. Efeitos: (a) o site público mostra um documento não conferido pelo super_admin (com CPF ou dados bancários, por exemplo); (b) apontando para outro bucket privado (diagnostico-*, tdrs-arquivos, contratos-docs, patrimonio-docs), qualquer anônimo baixa um objeto de caminho conhecido.

**Causa provável.** A autorização de publicação é pelo identificador da linha, não pelo arquivo marcado, e o resolvedor de caminho confia no bucket gravado na URL sem lista de buckets permitidos.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261009_produtos_rls_leitura.sql:45` (policy cpe_all (contratos_produtos_entregas)) — Policy ALL (USING e WITH CHECK) permite alterar a linha da entrega; pela ordem dos nomes, esta versão ('quem vê o contrato') é a última aplicada.
- **propagation** `supabase/migrations/20260816_acervo_versao_vigente.sql:76` (vw_acervo_midias) — A mídia 'entrega:<id>' usa e.arquivo_url/e.arquivo_nome atuais.
- **propagation** `supabase/migrations/20261009_acervo_publicacao.sql:86` (vw_acervo_publicacoes.valida) — valida não confere a URL nem o hash do arquivo marcado.
- **propagation** `supabase/migrations/20261109_publico_galeria_visualizar.sql:85` (fn_publico_arquivo_caminho) — regexp_match aceita qualquer bucket da URL.
- **sink** `supabase/functions/publico-produto/index.ts:40` (publico-produto) — admin.storage.from(loc.bucket).download(loc.caminho) com service_role, devolvido ao anon.

**Evidências**

- `supabase/migrations/20261009_acervo_publicacao.sql:145` — fn_acervo_definir_publico grava só midia_id/obra_id/quem/quando.
- `supabase/migrations/20261009_produtos_escrita_responsavel.sql:68` — cpe_all fica restrita a fn_pode_avaliar_contrato; pela ordem dos nomes, a 20261009_produtos_rls_leitura.sql:45 roda depois e a alarga para 'quem vê o contrato'.
- `supabase/migrations/20261130_produto_conferencia.sql:230` — Os gatilhos da entrega só olham situação/decisão/nota; arquivo_url de entrega aprovada não é travado.
- `supabase/functions/publico-produto/index.ts:36` — Usa o resultado de fn_publico_arquivo_caminho sem conferir o bucket.
- `js/produtos.js:1997` — A tela faz UPDATE em contratos_produtos_entregas como responsável, o que indica que o grant e a policy permitem UPDATE.

**O que impede confirmar só pelo código**

- A policy cpe_all e o GRANT UPDATE de contratos_produtos_entregas vêm do esquema base, fora do repositório; o comando ALL é deduzido do comentário da migração e do uso pela tela.
- Não se sabe a ordem efetivamente aplicada em produção entre 20261009_produtos_escrita_responsavel e 20261009_produtos_rls_leitura, que decide se o fornecedor também passa em cpe_all.
- Depende de dado: precisa existir mídia publicada e válida de origem 'entrega:' ou 'produto:' (a publicação é ato do super_admin). Para 'documento:' (entrega_documentos), não há policy de UPDATE visível.
- A variante (b) exige que o atacante conheça o caminho exato do objeto-alvo.

**Como o dono confere**

- No ambiente: O dono confere, só leitura: select cmd, qual, with_check from pg_policies where tablename='contratos_produtos_entregas'; select has_table_privilege('authenticated','public.contratos_produtos_entregas','UPDATE'); select version, name from supabase_migrations.schema_migrations where name like '%produtos_%' order by version; select m.origem, count(*) from vw_acervo_publicacoes p join vw_acervo_midias m using (midia_id) where p.valida group by m.origem.
- Em projeto de teste: Em projeto de teste com as migrações e dados fictícios: entrega aprovada com arquivo_url em entregas-docs/produtos/<p>/a.pdf, e o super_admin marca 'entrega:<id>' como público. Logado como responsável da atividade (e, numa segunda rodada, como fornecedor vinculado), fazer PATCH /rest/v1/contratos_produtos_entregas?id=eq.<id> {"arquivo_url":"<SUPABASE_URL>/storage/v1/object/public/diagnostico-fotos/<x>/<y>.pdf","arquivo_nome":"x.pdf"}. Depois, GET /functions/v1/publico-produto?m=entrega:<id> com a chave anon e conferir que devolve o objeto de diagnostico-fotos.

---

### V04 — Mapa público (fn_publico_mapa) mostra pontos de entregas ainda não avaliadas, gravados pelo próprio fornecedor

`publico-mapa-pontos-sem-aprovacao`

**Hipótese.** fn_publico_mapa, executável pelo anon, devolve todas as linhas de produto_pontos_mapa (nome_local, observacao, lat/lng, foto_url, video_url, status) sem WHERE, ou seja, sem filtro de situação da entrega. fn_mapa_pode_editar deixa o fornecedor do contrato gravar pontos da própria entrega pendente/em análise, e a tela de Produtos grava os pontos (status 'ativo') no registro da entrega, antes de qualquer avaliação. Assim, conteúdo de um terceiro de menor confiança vai ao portal público sem moderação. As outras funções do portal seguem outra regra: fn_publico_resultados, galeria e linha do tempo exigem entrega aprovada. A remoção dos pontos na devolução é feita só pela tela (js/produtos.js:2008-2013), e pontos incluídos por API seguem públicos enquanto a entrega está em análise. É um problema de integridade e publicação, distinto do XSS do portal (site-publico/mapa.html:esc-sem-apostrofo:pontos-mapa-onclick), embora compartilhe a mesma entrada.

**Causa provável.** A função pública do mapa não aplica o filtro 'entrega aprovada' (ou ponto sem entrega, cadastrado pela coordenação), e a escrita de pontos pelo fornecedor não passa por moderação.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261010_seg_senha_e_mapa.sql:90` (policy pontos_mapa_insert) — WITH CHECK fn_mapa_pode_editar(entrega_id).
- **propagation** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:338` (fn_mapa_pode_editar) — Libera quem criou a entrega (o fornecedor) com situacao in ('pendente','em_analise').
- **propagation** `js/produtos.js:1938` (registro da entrega) — A tela insere os pontos (status 'ativo') no registro da entrega, antes da avaliação.
- **sink** `supabase/migrations/20261106_publico_funcoes_retroativas.sql:88` (fn_publico_mapa) — FROM produto_pontos_mapa p sem WHERE; grant ao anon na linha 126.

**Evidências**

- `supabase/migrations/20261106_publico_funcoes_retroativas.sql:126` — grant execute on function public.fn_publico_mapa() to anon, authenticated, service_role.
- `supabase/migrations/20261106_publico_funcoes_retroativas.sql:13` — fn_publico_resultados, no mesmo arquivo, filtra por entrega aprovada.
- `js/produtos.js:2012` — Na devolução, o delete dos pontos da entrega é feito só pela tela.
- `site-publico/mapa.html:803` — O portal usa tudo o que a função devolve (_pontos = mapaRes.data).

**O que impede confirmar só pelo código**

- A tabela produto_pontos_mapa, o comando da policy pontos_mapa_insert e o GRANT INSERT ao authenticated estão no esquema base, fora do repositório; a tela depende deles, mas não estão versionados.
- Falta confirmar com o dono se o mapa público deve mostrar entregas ainda em análise: não há regra escrita para o mapa, e as demais funções públicas exigem aprovação.

**Como o dono confere**

- No ambiente: O dono confere pg_policies de produto_pontos_mapa (cmd de pontos_mapa_insert) e has_table_privilege('authenticated','public.produto_pontos_mapa','INSERT'), e decide se o mapa público deve filtrar por entrega_id is null or fn_entrega_aprovada(entrega_id) (CREATE OR REPLACE da função, sem DROP).
- Em projeto de teste: Num projeto de teste local com as migrações e dados fictícios: um usuário vinculado ao fornecedor abre a entrega pendente e insere em produto_pontos_mapa um ponto com entrega_id da entrega, observacao='teste' e video_url='https://exemplo.test'. Chamar fn_publico_mapa com a chave anon e conferir que o ponto aparece com a entrega em 'pendente'/'em_analise'.

---

### V05 — XSS armazenado no mapa do portal público (mesma origem da plataforma) por ponto de entrega gravado por fornecedor

`site-publico/mapa.html:esc-sem-apostrofo:pontos-mapa-onclick`

**Hipótese.** O esc() próprio de site-publico/mapa.html (linha 195) não escapa apóstrofo e é usado dentro de handler inline com string entre aspas simples. Na lista lateral: onclick="_focarGeometria('${esc(item.group)}','…')" (linha 484, innerHTML na 485). Nos popups: abrirFotoModal('${esc(foto_url)}') (336, 454) e abrirVideoModal('${esc(video_url)}') (457). abrirVideoModal ainda põe a URL crua em link.href (559). Os valores vêm de fn_publico_mapa, executável pelo anon e sem filtro de situação da entrega. geometry_group é o texto livre da coluna nome_area/nome_trilha da planilha enviada no registro da entrega (js/produtos.js:2290-2299 → 1929-1938, insert direto), e fn_mapa_pode_editar deixa o fornecedor gravar pontos da própria entrega pendente/em análise. O portal e a plataforma estão na mesma origem (vercel.json redireciona / para /site-publico/, e site-publico não está no .vercelignore), e a sessão Supabase fica no localStorage dessa origem. Assim, um usuário logado que visite o mapa público e clique no item da lista ou na foto/vídeo do ponto executaria o código do fornecedor com acesso ao token. Não há CSP. A variante interna (js/mapa.js) está no candidato js/config.js:esc-sem-aspas-simples-em-handler-inline; a causa é parecida, mas o esc e a página são outros.

**Causa provável.** Escape incompleto (sem ') aplicado a dado não confiável interpolado em string JavaScript dentro de atributo de evento, e URL sem validação de esquema em href, numa página pública servida na mesma origem que guarda a sessão da plataforma. O dado é gravável por usuário externo (fornecedor) e publicado ao anon sem aprovação.

**Caminho no código**

- **entrypoint** `js/produtos.js:2293` (leitura da planilha de geolocalização) — geometry_group = obj.nome_area (texto livre da planilha de quem registra a entrega, inclusive o fornecedor).
- **propagation** `js/produtos.js:1938` (registro da entrega) — db.from('produto_pontos_mapa').insert(validos) com geometry_group/geometry_type do arquivo (linhas 1929-1930).
- **propagation** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:338` (fn_mapa_pode_editar) — Autoriza quem criou a entrega pendente/em análise e pode registrar entrega (fornecedor vinculado). É usada pela policy pontos_mapa_insert (20261010_seg_senha_e_mapa.sql:90-92); a reescrita da 20261127_acessos_d só muda o ramo de perfil.
- **propagation** `supabase/migrations/20261106_publico_funcoes_retroativas.sql:88` (fn_publico_mapa) — SECURITY DEFINER devolve todos os pontos (geometry_group, foto_url, video_url) sem WHERE; EXECUTE ao anon na linha 126.
- **propagation** `site-publico/mapa.html:195` (esc) — Escapa & < > " mas não '.
- **propagation** `site-publico/mapa.html:484` (_renderizarLista) — onclick = `_focarGeometria('${esc(item.group)}','${tipo}')`, inserido em innerHTML; um ' em geometry_group encerra a string e executa código no clique.
- **sink** `site-publico/mapa.html:559` (abrirVideoModal) — link.href = url sem checar esquema; também onclick com esc nas linhas 457 (video_url do ponto) e 454 (foto_url).

**Evidências**

- `site-publico/mapa.html:454` — Popup de ponto especial: onclick="abrirFotoModal('${esc(p.foto_url)}')".
- `vercel.json:4` — Redirect / → /site-publico/: portal e plataforma (pages/) no mesmo deploy e na mesma origem; nenhum cabeçalho CSP.
- `site-publico/mapa.html:791` — Carrega db.rpc('fn_publico_mapa') para todo visitante; _pontos recebe tudo (linha 803).
- `supabase/migrations/20261010_seg_senha_e_mapa.sql:90` — alter policy pontos_mapa_insert … with check (fn_mapa_pode_editar(entrega_id)): a policy existe, mas o GRANT da tabela é do esquema base.

**O que impede confirmar só pelo código**

- Fatos do esquema base de public.produto_pontos_mapa, que não está versionado: se authenticated tem GRANT INSERT na tabela (a migração 20260727_lgpd_c0_01 registra que o default do Supabase dava todos os privilégios ao anon nela, o que indica o mesmo para authenticated, mas não prova o estado atual) e se não há CHECK em geometry_group, foto_url ou video_url que recuse apóstrofo ou 'javascript:'. O comando da policy pontos_mapa_insert é INSERT ou ALL, porque o ALTER POLICY com WITH CHECK de 20261010_seg_senha_e_mapa.sql só é aceito nesses comandos.

**Como o dono confere**

- No ambiente: O dono confere no banco, sem alterar nada: select has_table_privilege('authenticated','public.produto_pontos_mapa','INSERT'); as constraints da tabela; e se já existem pontos com ' ou javascript: (where geometry_group like '%''%' or foto_url ilike 'javascript:%' or video_url ilike 'javascript:%'). Correção: esc do portal escapando ' (&#39;), onclick inline trocado por data-* + addEventListener, foto_url/video_url validados com urlSegura (só http/https), fn_publico_mapa filtrando ponto sem entrega ou com fn_entrega_aprovada(entrega_id) (CREATE OR REPLACE, sem DROP) e CSP sem 'unsafe-inline'.
- Em projeto de teste: Num projeto Supabase de teste com as migrações e dados fictícios: como usuário vinculado a fornecedor com entrega 'pendente', inserir em produto_pontos_mapa uma linha com entrega_id da entrega, geometry_type 'poligono', geometry_group "a');document.title='XSS';('" e lat/lng válidos. Servir site-publico/ e pages/ localmente na mesma origem, abrir site-publico/mapa.html, clicar no item da lista e conferir que document.title muda. Repetir com video_url 'javascript:document.title=1' no popup e no link do vídeo.

---

### V06 — Bucket tdrs-arquivos sem policies de leitura/escrita no repositório: TDRs e arquivos com SHA-256 registrado podem estar legíveis e sobrescrevíveis por qualquer logado

`storage/tdrs-arquivos/policies-fora-do-repositorio`

**Hipótese.** tdrs-arquivos guarda TDRs (dados de consultores PF), revisões .docx do documento do TDR (tdr-<id>/doc/), notas técnicas de cancelamento (cancelamentos/, com SHA-256) e contratos assinados de fornecedores (fornecedor-<id>/). A busca em todas as migrações e *_sql_editor.sql mostra só uma policy RESTRITIVA de DELETE em cancelamentos/; não há SELECT, INSERT nem UPDATE versionados (20260727_lgpd_c1_01 cria SELECT para cinco buckets, não para este). A tela assina URLs deste bucket (exige SELECT) e envia arquivos (exige INSERT; js/fornecedores.js usa upsert:true, que exige UPDATE quando o objeto já existe), então há policies criadas fora do repositório. Se forem só por bucket_id, qualquer logado lê TDR que fn_tdr_pode_ver nega e sobrescreve arquivos cuja integridade o sistema afirma garantir ('nunca por cima' vale só no cliente).

**Causa provável.** As policies de storage.objects de tdrs-arquivos não estão versionadas e não amarram o caminho tdr-<id>/ a fn_tdr_pode_ver/fn_tdr_pode_editar; a imutabilidade depende só de upsert:false no cliente.

**Caminho no código**

- **entrypoint** `supabase/migrations/20260727_lgpd_c1_01_buckets_privados.sql:48` (policies de leitura) — Cria SELECT para cinco buckets, nenhum para tdrs-arquivos, e fecha o bucket (linha 66).
- **propagation** `js/fornecedores.js:943` (envio com upsert:true) — Indica que há policy de INSERT (e de UPDATE, para regravar) em tdrs-arquivos fora do repositório.
- **sink** `supabase/migrations/20261012_tdr_cancelamento_sql_editor.sql:32` (única policy versionada do bucket) — Só impede DELETE em cancelamentos/; SELECT e UPDATE ficam com o que estiver no painel.

**Evidências**

- `js/tdrs.js:1914` — Comentário 'nunca por cima': a garantia de não sobrescrever está só no cliente (upsert:false).
- `supabase/migrations/20261129_tdr_05_word.sql:44` — fn_tdr_doc_importar só confere que o objeto existe e registra o SHA-256 enviado pelo navegador; não há reconferência posterior do conteúdo.
- `js/config.js:514` — tdrs-arquivos está em BUCKETS_PRIVADOS: a leitura é por URL assinada, que exige policy de SELECT não versionada.

**O que impede confirmar só pelo código**

- As policies de storage.objects (SELECT/INSERT/UPDATE) do bucket tdrs-arquivos foram criadas fora do repositório (painel) e não podem ser lidas nesta rodada; sem elas não se sabe se a leitura e a troca são só por bucket_id ou já amarradas ao TDR.

**Como o dono confere**

- No ambiente: O dono roda no SQL Editor (só leitura): select policyname, permissive, cmd, roles, qual, with_check from pg_policies where schemaname='storage' and tablename='objects' and (qual like '%tdrs-arquivos%' or with_check like '%tdrs-arquivos%'). Se SELECT/INSERT/UPDATE forem só por bucket_id, a falha se confirma; a correção é amarrar tdr-<id>/ a fn_tdr_pode_ver (leitura) e proibir UPDATE (restritiva em tdr-%/, fornecedor-%/ e cancelamentos/), num *_sql_editor.sql.
- Em projeto de teste: Num projeto de teste local com as policies do bucket copiadas da produção, logar como técnico ativo sem vínculo com o TDR T e tentar POST /storage/v1/object/sign/tdrs-arquivos/tdr-<T>/v-upload-1.pdf e PUT no mesmo caminho com conteúdo fictício; sucesso confirma a falha.

---

### V07 — gerar-pdf-relatorio renderiza HTML arbitrário no Browserless com o token do projeto, sem checar o chamador

`supabase/functions/gerar-pdf-relatorio:sem-autenticacao-browserless`

**Hipótese.** A função recebe {html, filename} de qualquer chamador (CORS *), envia o HTML a https://chrome.browserless.io/pdf?token=<BROWSERLESS_TOKEN> e devolve o PDF. Não há usuarioLogado/exigirPerfil, nem limite de tamanho ou frequência. Se estiver publicada com o segredo, qualquer pessoa com a chave anon consome a cota paga do Browserless e usa o navegador remoto (waitFor 1500 ms, timeout 60 s) para renderizar recursos remotos de sua escolha, com o PDF devolvido a ela. Nenhuma tela chama mais a função e o CLAUDE.md proíbe esse caminho, o que sugere resto publicado.

**Causa provável.** supabase/functions/gerar-pdf-relatorio/index.ts:6-44 não faz verificação de identidade/perfil antes de usar BROWSERLESS_TOKEN com HTML do chamador; o gateway aceita o JWT anon público.

**Caminho no código**

- **entrypoint** `supabase/functions/gerar-pdf-relatorio/index.ts:6` (Deno.serve) — Handler sem checagem de chamador; CORS '*'.
- **propagation** `supabase/functions/gerar-pdf-relatorio/index.ts:10` (req.json) — html e filename vêm do corpo, sem limite nem validação.
- **sink** `supabase/functions/gerar-pdf-relatorio/index.ts:26` (fetch Browserless) — POST a chrome.browserless.io/pdf?token=<segredo> com o HTML do chamador; PDF devolvido (l. 57).

**Evidências**

- `supabase/functions/gerar-pdf-relatorio/index.ts:18` — Lê BROWSERLESS_TOKEN; sem ele devolve 500 (l. 19-23).
- `supabase/functions/_shared/autorizacao.ts:3` — O gateway aceita o JWT anon; sem checagem própria a função fica aberta.
- `CLAUDE.md:2081` — O projeto proíbe mandar relatório ao Browserless/gerar-pdf-relatorio; nenhum .js/.html do repositório chama a função.

**O que impede confirmar só pelo código**

- Não é visível no repositório se gerar-pdf-relatorio está publicada no projeto wfymnmlinonvdqfucjya.
- Não é visível se o segredo BROWSERLESS_TOKEN está configurado (sem ele a função só devolve 500 e não há impacto).

**Como o dono confere**

- No ambiente: O dono confere no painel (Edge Functions) se gerar-pdf-relatorio está publicada e em Secrets se BROWSERLESS_TOKEN existe, e consulta o consumo na conta Browserless. Se publicada: remover a função (supabase functions delete gerar-pdf-relatorio) e revogar o token; se precisar manter, exigir usuarioLogado/exigirPerfil e limite de tamanho.
- Em projeto de teste: Rodar a função num 'supabase functions serve' local com BROWSERLESS_TOKEN fictício e fetch de saída interceptado (mock), chamar com o JWT anon local e observar a chamada ao Browserless com o HTML enviado, sem nenhuma recusa.

---

### V08 — E-mail de entrada vira comentário/anexo em nome de usuário interno ou fornecedor com base só no cabeçalho From:

`supabase/functions/receber-email-tarefa:remetente-pelo-cabecalho-from`

**Hipótese.** processarMensagem identifica o autor apenas pelo cabeçalho From:. Com o código da tarefa/subtarefa no endereço (fundobrasilonuacre+<uuid>@gmail.com, que circula nos Reply-To enviados), o remetente é aceito se From casar com usuarios.email de qualquer usuário ativo — sem DKIM/DMARC (a função autenticacao() só é usada no ramo +api) e sem conferir se a pessoa participa ou pode ver a tarefa (fn_comentar_tarefa_sistema não checa). Sem código, tarefaPorAssunto aceita assunto 'pendência: <título>' com From igual ao e-mail do fornecedor da tarefa. Se o provedor entregar na INBOX mensagem com From forjado, o comentário (com sino aos participantes) e os anexos em tarefas-anexos, com o MIME declarado pelo remetente, ficam atribuídos a um servidor ou ao fornecedor. Variante sem forja, confirmável pelo código: um usuário ativo que conheça o uuid de uma tarefa restrita que não vê comenta/anexa nela por e-mail a partir da própria caixa.

**Causa provável.** processarMensagem (receber-email-tarefa/index.ts:208-306) usa emailDe(header(payload,'From')) como prova de identidade, não consulta Authentication-Results (autenticacao(), l. 354, só serve a registrarPedidoApi) nem a permissão do autor na tarefa.

**Caminho no código**

- **entrypoint** `supabase/functions/receber-email-tarefa/index.ts:146` (history INBOX) — Toda mensagem nova da INBOX é processada.
- **propagation** `supabase/functions/receber-email-tarefa/index.ts:210` (processarMensagem) — fromEmail sai do cabeçalho From: sem verificação criptográfica.
- **propagation** `supabase/functions/receber-email-tarefa/index.ts:223` (tarefaPorAssunto) — Sem código no endereço, a tarefa é escolhida pelo título no assunto + From igual ao e-mail do fornecedor (l. 317-327).
- **propagation** `supabase/functions/receber-email-tarefa/index.ts:234` (autor interno) — Qualquer usuário ativo cujo e-mail = From vira autorUsuario, sem checar participação/fn_pode_ver_tarefa.
- **propagation** `supabase/functions/receber-email-tarefa/index.ts:268` (fn_comentar_tarefa_sistema) — Comentário gravado em nome do usuário, com aviso aos participantes.
- **sink** `supabase/functions/receber-email-tarefa/index.ts:292` (upload anexo) — Anexo gravado em tarefas-anexos com contentType declarado pelo remetente e ligado ao comentário (l. 295-299).

**Evidências**

- `supabase/functions/receber-email-tarefa/index.ts:354` — Verificação DMARC/DKIM existe, mas só no fluxo de pedido de API.
- `supabase/functions/receber-email-tarefa/index.ts:241` — Fornecedor aceito se From estiver na lista de e-mails do cadastro.
- `supabase/migrations/20261125_tarefas_email_subtarefa_avisos.sql:70` — fn_comentar_tarefa_sistema insere comentário com p_autor_id sem verificar acesso à tarefa.

**O que impede confirmar só pelo código**

- Se o Gmail da conta fundobrasilonuacre@gmail.com põe na INBOX (e não no spam nem rejeita) mensagem com From forjado depende do DMARC dos domínios dos usuários/fornecedores e do filtro do provedor — não visível no repositório.
- Os e-mails cadastrados (domínios e suas políticas DMARC) não estão no repositório.
- Para a variante sem forja, o usuário precisa conhecer o uuid de uma tarefa restrita que não vê; não há no repositório um caminho garantido de obtê-lo além de ter sido participante e removido.

**Como o dono confere**

- No ambiente: O dono, com tarefa e usuário de teste cujo domínio não tenha DMARC p=reject, envia de servidor SMTP próprio uma mensagem com From desse usuário para o endereço +<uuid> e verifica se chega à INBOX e vira comentário. Correção: em processarMensagem exigir autenticacao(payload, fromEmail).autenticado antes de aceitar autor interno ou fornecedor, exigir que o usuário seja participante/possa ver a tarefa (fn_pode_ver_tarefa avaliado para o autor, ou checagem em fn_comentar_tarefa_sistema) e normalizar o MIME dos anexos (allowlist; HTML/SVG como application/octet-stream).
- Em projeto de teste: Extrair processarMensagem para um teste com cliente Supabase e Gmail falsos (mocks): payload com To fundobrasilonuacre+<uuid de tarefa fictícia>, From de um usuário fictício não participante e Authentication-Results 'dmarc=fail'; observar a chamada a fn_comentar_tarefa_sistema com p_autor_id desse usuário e o upload do anexo com o MIME declarado.

---

### V09 — sugerir-correcoes-tdr devolve o conteúdo de qualquer objeto do Storage (ou de qualquer URL buscada pelo servidor) apontado em tdrs.arquivo_url

`supabase/functions/sugerir-correcoes-tdr:lerDocumento:arquivo_url-qualquer-bucket-e-fetch`

**Hipótese.** lerDocumento (sugerir-correcoes-tdr/index.ts:58-97) extrai bucket e caminho de qualquer URL '/storage/v1/object/(public|sign)/<bucket>/<caminho>' e baixa com o cliente service_role; se a URL não for de storage, faz fetch(url) a partir do servidor. O texto (docx extraído ou bytes decodificados como UTF-8) volta ao chamador em conteudo_documento (até 20.000 caracteres), e exigirAcessoTdr só exige que a pessoa veja o TDR. Esse caminho só é usado quando a revisão vigente do documento está vazia (textoDaRevisao) e existe análise checkpoint 1 em agente_analises. Quem grava arquivo_url em qualquer fase é a coordenação/super_admin com o módulo TDRs (tdrs_update/fn_tdr_pode_editar); técnicos só editam em rascunho/correção, fases que já têm revisão. Assim, a coordenação aponta o arquivo_url de um TDR sem documento (os encerrados antes da carga de 29/11) para um objeto que ela não lê pelo Storage (ex.: anexo de tarefa restrita em tarefas-anexos) e recebe o texto. analisar-tdr tem a mesma leitura, mas exige status 'submetido' (todos com revisão) e só expõe o conteúdo pela saída do modelo.

**Causa provável.** lerDocumento não restringe o bucket a tdrs-arquivos nem o caminho à pasta do TDR e cai num fetch(url) genérico; a resposta inclui conteudo_documento para quem apenas vê o TDR.

**Caminho no código**

- **entrypoint** `supabase/functions/sugerir-correcoes-tdr/index.ts:161` (Deno.serve) — Recebe tdr_id; exigirAcessoTdr (linha 176) só confere a leitura do TDR com o cliente do usuário.
- **propagation** `supabase/migrations/20261129_tdr_00_fluxo_fases.sql:64` (tdrs_update) — Coordenação/super_admin com o módulo TDRs atualizam o TDR em qualquer fase, inclusive arquivo_url (a troca só é rastreada por trg_tdr_arquivo_rastro).
- **propagation** `supabase/functions/sugerir-correcoes-tdr/index.ts:223` (Deno.serve) — Sem texto de revisão, lê tdr.arquivo_url por lerDocumento com o cliente service_role.
- **propagation** `supabase/functions/sugerir-correcoes-tdr/index.ts:75` (lerDocumento) — storage.from(<bucket da URL>).download(<caminho da URL>) com service_role, ou fetch(url) arbitrário (linha 83).
- **sink** `supabase/functions/sugerir-correcoes-tdr/index.ts:320` (Deno.serve) — A resposta HTTP inclui conteudo_documento com o texto lido; pages/revisor-tdr.html (aberta por js/tdrs.js:2409) o exibe.

**Evidências**

- `supabase/functions/sugerir-correcoes-tdr/index.ts:52` — A regex aceita qualquer nome de bucket.
- `supabase/functions/sugerir-correcoes-tdr/index.ts:209` — Sem análise checkpoint 1, a função responde 422 antes de ler o arquivo (pré-condição de dado).
- `supabase/functions/analisar-tdr/index.ts:69` — Mesma leitura com service_role em qualquer bucket; status 'submetido' exigido na linha 280.
- `supabase/migrations/20261129_tdr_01_documento.sql:927` — A carga de revisões cobriu só TDRs em construção; aprovado/em_licitacao/contratado/cancelado ficaram sem documento.
- `supabase/functions/_shared/autorizacao.ts:41` — exigirAcessoTdr checa só a leitura do TDR, não a posse do arquivo apontado.
- `pages/revisor-tdr.html:236` — A tela consome data.conteudo_documento, o que confirma o retorno do texto ao navegador.

**O que impede confirmar só pelo código**

- Estado dos dados não observável no repositório: precisa existir TDR sem linha útil em tdr_doc_revisoes e com agente_analises checkpoint 1.
- O ganho real depende de a coordenação conhecer o caminho exato de um objeto que ela não lê pelo Storage (ex.: <tarefa_id>/<arquivo> de tarefa restrita) e das policies de SELECT do Storage em produção, que não estão todas no repositório.
- O alcance de rede do fetch() a partir do runtime das Edge Functions (endereços internos) não é observável no código.

**Como o dono confere**

- No ambiente: O dono executa, só leitura: select count(*) from tdrs t where not exists (select 1 from tdr_doc_revisoes r where r.tdr_id=t.id) and exists (select 1 from agente_analises a where a.referencia_id=t.id and a.checkpoint=1). Resultado > 0 torna o caminho alcançável.
- Em projeto de teste: Em projeto de teste: criar um TDR fictício em 'contratado', sem tdr_doc_revisoes e com uma linha agente_analises checkpoint 1, e um anexo fictício 'teste.txt' em tarefas-anexos/<tarefa restrita>/. Como coordenação, fazer PATCH /rest/v1/tdrs?id=eq.<id> {"arquivo_url":"<SUPABASE_URL>/storage/v1/object/public/tarefas-anexos/<tarefa restrita>/teste.txt"} e confirmar que createSignedUrl desse objeto falha para a coordenação. Depois, chamar POST /functions/v1/sugerir-correcoes-tdr {"tdr_id":"<id>"} e verificar conteudo_documento.

---

### V10 — URL de documento de entrega gravada pelo fornecedor faz reset-produto-entregas (service_role) remover arquivo de qualquer bucket

`supabase/functions:entrega_documentos.arquivo_url-sem-amarra-de-bucket-prefixo`

**Hipótese.** A policy ed_ins (20261026_produto_entrega_fornecedor.sql:245) deixa o fornecedor vinculado (na própria entrega pendente) e quem avalia inserir entrega_documentos sem nenhuma checagem de arquivo_url. reset-produto-entregas, depois de exigirSuperAdmin, extrai bucket e caminho de qualquer URL '/storage/v1/object/public/<bucket>/<caminho>' das entregas do produto e chama storage.remove com service_role, sem lista de buckets nem prefixo do produto. Assim, um fornecedor pode fazer o reset apagar um objeto de outro bucket ou pasta cujo caminho conheça — por exemplo, o PDF do próprio contrato em contratos-docs, que pela regra só o super_admin remove, sendo que o termo de encerramento nunca sai. Revisão dos sinks de leitura citados pelo caçador: nenhum entrega conteúdo ao atacante. enviar-email-produto só anexa arquivos (entregas-docs/tdrs-arquivos) ao e-mail da UNESCO, e aderencia-produto/sugerir-conferencia só mostram trechos ao avaliador/conferente (o fornecedor não vê o parecer). Fica exposição a destinatários confiáveis, sem impacto relevante. reset-produto-entregas não tem chamador no front (nenhuma referência em js/ ou pages/); o efeito depende de o super_admin invocá-la manualmente num produto em que o fornecedor deixou a URL.

**Causa provável.** Não há amarra entre a URL gravada em entrega_documentos.arquivo_url e o recurso (entregas-docs/produtos/<produto_id>/): nem a policy ed_ins nem a Edge Function conferem bucket ou prefixo, e reset-produto-entregas remove com service_role o que a string indicar.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:245` (policy ed_ins) — O fornecedor na própria entrega pendente (ou quem avalia) insere entrega_documentos; o WITH CHECK não olha arquivo_url.
- **propagation** `supabase/functions/reset-produto-entregas/index.ts:56` (Deno.serve) — parsePublicUrl (linha 11) aceita qualquer bucket e caminho das URLs da entrega e de nota_tecnica_url.
- **sink** `supabase/functions/reset-produto-entregas/index.ts:65` (Deno.serve) — storage.from(bucket).remove(paths) com service_role apaga o objeto indicado.

**Evidências**

- `supabase/functions/reset-produto-entregas/index.ts:30` — A única barreira é exigirSuperAdmin; não há conferência de bucket ou prefixo antes da remoção.
- `supabase/functions/enviar-email-produto/index.ts:144` — Restringe a entregas-docs|tdrs-arquivos e só anexa ao e-mail dos destinatários UNESCO (linhas 410-416); o fornecedor não recebe os anexos.
- `supabase/functions/aderencia-produto/index.ts:58` — caminhoDe limita a 4 buckets; o resultado vai a quem tem ver_parecer, o que exclui o fornecedor.
- `supabase/functions/sugerir-conferencia/index.ts:213` — Download com service_role dos 4 buckets; a sugestão volta só a quem pode conferir (nunca o fornecedor).

**O que impede confirmar só pelo código**

- reset-produto-entregas não é chamada por nenhuma tela do repositório; se e quando o super_admin a usa em produção é fato operacional fora do código.
- O esquema base de entrega_documentos (GRANT de INSERT, CHECK e gatilhos originais sobre arquivo_url) não está no repositório; uma CHECK de prefixo anularia o vetor.
- O atacante precisa saber o caminho exato do objeto-alvo; pelo código revisado, os caminhos de outros contratos e produtos não são visíveis ao fornecedor.

**Como o dono confere**

- No ambiente: O dono confere, só leitura, no SQL Editor: select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.entrega_documentos'::regclass; select tgname from pg_trigger where tgrelid='public.entrega_documentos'::regclass and not tgisinternal. E confere nos logs das Edge Functions se reset-produto-entregas é invocada.
- Em projeto de teste: Em projeto de teste com dados fictícios: como usuário de fornecedor vinculado, abrir entrega pendente e inserir entrega_documentos {entrega_id:'<id>', arquivo_url:'<SUPABASE_URL>/storage/v1/object/public/contratos-docs/contratos/<contrato do fornecedor>/contrato.pdf'}. Depois, como super_admin, chamar POST /functions/v1/reset-produto-entregas {"produto_id":"<id>"} e conferir em storage.objects que o objeto de contratos-docs sumiu.

---

### V11 — fn_criar_tarefa deixa delegar quando o perfil da sessão é NULL (conta desativada ou suspensa com JWT ainda válido)

`supabase/migrations/fn_tarefa_pode_delegar:perfil-nulo`

**Hipótese.** fn_tarefa_pode_delegar devolve 'fn_perfil_atual() in (''super_admin'',''coordenacao'') or (p_atividade_id is not null and exists(...))' sem coalesce. fn_perfil_atual() dá NULL para conta inativa ou suspensa por inatividade; com exists falso, o predicado vale NULL. Em fn_criar_tarefa, 'if v_delega and not NULL' não entra no IF, e a tarefa nasce com responsáveis, observadores, atividade e fornecedor escolhidos à vontade, com avisos no sino de terceiros. O código refuta o subcaso 'usuário do Auth sem linha em usuarios': tarefas.criado_por é NOT NULL com FK para usuarios(id) (20260906_tarefas.sql:33), então o INSERT falha. O ganho para o atacante é pequeno, porque qualquer usuário ATIVO já obtém o mesmo resultado pelo caminho do candidato tarefa-delegacao-so-na-criacao. Mas, se esse candidato for corrigido com fn_tarefa_pode_delegar, a falha com NULL volta a importar.

**Causa provável.** Predicado booleano que combina fn_perfil_atual() (pode ser NULL) com 'in (...)'/'or' sem coalesce, usado negado num IF de PL/pgSQL: not NULL = NULL, e o IF não entra.

**Caminho no código**

- **entrypoint** `supabase/migrations/20260925_tarefa_tipos.sql:140` (fn_criar_tarefa (15 args)) — RPC executável por authenticated (grant na linha 228); só barra v_caller nulo.
- **propagation** `supabase/migrations/20260925_tarefa_tipos.sql:174` (fn_criar_tarefa) — 'if v_delega and not fn_tarefa_pode_delegar(p_atividade_id) then raise': com o predicado NULL, não levanta exceção.
- **propagation** `supabase/migrations/20260906_tarefas.sql:111` (fn_tarefa_pode_delegar) — 'fn_perfil_atual() in (...) or (...)': com perfil NULL e exists falso, o resultado é NULL. A função não é reescrita depois.
- **propagation** `supabase/migrations/20261126_acessos_a_estrutura.sql:163` (fn_perfil_atual) — Devolve NULL para usuario inativo ou com bloqueado_inatividade_em preenchido.
- **sink** `supabase/migrations/20260925_tarefa_tipos.sql:178` (fn_criar_tarefa) — INSERT em tarefas e tarefa_participantes com atividade, fornecedor, responsáveis e observadores escolhidos, e fn_tarefa_notificar para terceiros.

**Evidências**

- `supabase/migrations/20260906_tarefas.sql:108` — Definição vigente de fn_tarefa_pode_delegar, sem coalesce.
- `supabase/migrations/20260925_tarefa_tipos.sql:165` — fn_criar_tarefa só exige 'v_caller is not null', não conta ativa.
- `supabase/migrations/20260906_tarefas.sql:33` — criado_por NOT NULL REFERENCES usuarios(id): refuta o subcaso de usuário do Auth sem linha em usuarios.
- `supabase/migrations/20260925_tarefa_tipos.sql:228` — grant execute on fn_criar_tarefa (15 args) to authenticated.

**O que impede confirmar só pelo código**

- Para chegar ao código é preciso um JWT 'authenticated' ainda válido de conta desativada ou suspensa. Isso depende da validade do access token configurada no Auth (jwt_expiry), que não está no repositório. O ban em auth.users (trg_usuario_ban) impede renovar a sessão, mas não invalida um access token já emitido.

**Como o dono confere**

- No ambiente: O dono confere no painel do Auth a validade do access token (jwt_expiry). Correção mínima, só com create or replace (serve no apply_migration): 'select coalesce(fn_perfil_atual() in (''super_admin'',''coordenacao''), false) or coalesce(p_atividade_id is not null and fn_perfil_atual() is not null and exists(...), false)' e, em fn_criar_tarefa, exigir fn_perfil_atual() is not null.
- Em projeto de teste: Em banco local com as migrações: crie o usuário U, técnico sem vínculo, e obtenha o JWT de U. Faça usuarios.ativo=false para U e, com esse JWT ainda válido, chame fn_criar_tarefa(p_titulo=>'x', p_responsaveis=>array['<outro usuário>']::uuid[], p_tipo=>'outras') (o p_tipo escolhe a sobrecarga de 15 argumentos; sem ele a chamada é ambígua entre as versões de 12, 13 e 15 argumentos). Se a falha existir, a tarefa é criada e o outro usuário recebe aviso. Com U ativo, a mesma chamada deve dar 'sem permissão para delegar'. Teste de regressão após a correção: com U inativo, a chamada também deve ser recusada.

---

### V12 — Documento do TDR: proposta decidida e comentário resolvido por qualquer usuário quando o TDR não tem elaboradora nem criador (NULL-pass)

`supabase/migrations/fn_tdr_doc_pode_u:decidir-elaboradora-nula`

**Hipótese.** Na elaboração, o ramo 'decidir' de fn_tdr_doc_pode_u é 'p_autor is distinct from p_uid and ((v_g = ''elab'' and (v_elab = p_uid or v_resp or v_coord)) or (v_g in (''aval'',''unesco'') and v_coord))', com v_elab = coalesce(tdrs.elaborador_id, tdrs.criado_por). Se o TDR não tem nenhum dos dois, v_elab = p_uid é NULL; para quem não é responsável nem coordenação a função devolve NULL, e fn_tdr_doc_decidir testa 'if not fn_tdr_doc_pode_u(...)', que com NULL não levanta exceção. Assim qualquer usuário ativo que enxerga o TDR (financeiro e visualizador enxergam todos por fn_tdr_pode_ver) aceita ou recusa propostas alheias; aceitar gera revisão nova e reescreve os campos-cache do TDR. fn_tdr_doc_resolver tem a mesma comparação anulável sem coalesce e nem confere fn_tdr_pode_ver: qualquer autenticado com o id do comentário o marca como resolvido. O ramo 'direta' trata 'v_elab is null'; 'decidir' e o resolver não. Nenhuma migração posterior redefine essas funções.

**Causa provável.** Comparação de igualdade contra coalesce(elaborador_id, criado_por) anulável dentro de expressão booleana que o chamador nega com 'if not ...'; em PL/pgSQL 'not NULL' é NULL e o IF não entra (mesma armadilha registrada no CLAUDE.md).

**Caminho no código**

- **entrypoint** `supabase/migrations/20261129_tdr_05_word.sql:135` (fn_tdr_doc_decidir(p_proposta, p_decisao, p_motivo)) — RPC executável por authenticated (grant em :194), POST /rest/v1/rpc/fn_tdr_doc_decidir; o id da proposta vem de fn_tdr_doc_historico, legível por quem vê o TDR.
- **propagation** `supabase/migrations/20261129_tdr_05_word.sql:148` (fn_tdr_doc_decidir) — 'if not public.fn_tdr_doc_pode_u(p.tdr_id, ''decidir'', v_uid, ...) then raise' — resultado NULL não levanta exceção.
- **propagation** `supabase/migrations/20261129_tdr_01_documento.sql:276` (fn_tdr_doc_pode_u) — v_elab := coalesce(t.elaborador_id, t.criado_por) — NULL quando o TDR não tem nenhum dos dois.
- **propagation** `supabase/migrations/20261129_tdr_01_documento.sql:289` (fn_tdr_doc_pode_u, ramo 'decidir') — (v_g = 'elab' and (v_elab = p_uid or v_resp or v_coord)) com v_elab NULL, v_resp=false, v_coord=false ⇒ NULL; a função devolve NULL.
- **sink** `supabase/migrations/20261129_tdr_05_word.sql:180` (fn_tdr_doc_decidir, aceitar) — fn_tdr_doc_nova_revisao grava revisão nova com o texto da proposta e atualiza o cache em tdrs (chave dima.tdr_doc='rpc' em :151); 'recusar' (:153) fecha a proposta. Variante: fn_tdr_doc_resolver (20261129_tdr_01_documento.sql:658 → update em :663).

**Evidências**

- `supabase/migrations/20261129_tdr_01_documento.sql:284` — O ramo 'direta' trata '(v_elab = p_uid or v_elab is null)': o próprio código prevê TDR sem elaboradora nem criador.
- `supabase/migrations/20261129_tdr_01_documento.sql:288` — Ramo 'decidir' sem coalesce nem 'is not distinct from'.
- `supabase/migrations/20261129_tdr_00_fluxo_fases.sql:29` — fn_tdr_pode_ver dá acesso a todo TDR para financeiro e visualizador (pré-condição em tdr_01:273), que chegam ao ramo NULL.
- `supabase/migrations/20261129_tdr_01_documento.sql:658` — fn_tdr_doc_resolver: 'if not (c.autor_id = v_uid or coalesce(t.elaborador_id, t.criado_por) = v_uid or (...))' — NULL com TDR sem elaboradora; não chama fn_tdr_pode_ver; grant a authenticated em :668.
- `supabase/migrations/20261129_tdr_00_fluxo_fases.sql:64` — tdrs_update deixa quem edita o TDR (coordenação ou técnico ligado, fn_tdr_pode_editar) alterar a linha; nenhum gatilho versionado protege elaborador_id/criado_por, então o estado pode ser produzido se as colunas aceitarem NULL.
- `js/tdrs.js:2073` — TDR novo pela tela preenche criado_por e elaborador_id: o estado vulnerável depende de dado legado, carga manual ou edição posterior.

**O que impede confirmar só pelo código**

- O esquema base de tdrs não está no repositório: não se sabe se elaborador_id e criado_por aceitam NULL nem se existem TDRs em elaboração (rascunho/pendente_correcao/ajustes) com os dois vazios.
- Execução proibida nesta rodada: o efeito foi determinado só por leitura do código.

**Como o dono confere**

- No ambiente: O dono roda no SQL Editor (só leitura): select column_name, is_nullable from information_schema.columns where table_schema='public' and table_name='tdrs' and column_name in ('criado_por','elaborador_id'); select id, numero, status from tdrs where elaborador_id is null and criado_por is null and status in ('rascunho','pendente_correcao','ajustes'). Correção mínima (só create or replace, sem DROP, serve apply_migration): no ramo 'decidir', '((v_elab is not null and v_elab = p_uid) or v_resp or v_coord)' e envolver o 'return case ... end' em coalesce(..., false); em fn_tdr_doc_resolver usar 'not coalesce(...,false)' e exigir fn_tdr_pode_ver(c.tdr_id).
- Em projeto de teste: Em banco local com as migrações e dados fictícios: criar TDR em 'rascunho' com elaborador_id e criado_por NULL; criar proposta pendente (fn_tdr_doc_salvar por um técnico da equipe); autenticar como usuário 'visualizador' ativo e chamar select fn_tdr_doc_decidir('<proposta>','aceitar',null). Esperado com a falha: status 'aceita' e revisão nova. Repetir com select fn_tdr_doc_resolver('<comentario>') por um usuário qualquer. Regressão: as duas chamadas devem levantar exceção.

---

### V13 — Usuário logado pode ligar a própria flag deve_trocar_senha e trocar a senha sem informar a senha atual

`usuarios/deve_trocar_senha:auto-ativavel-pula-senha-atual`

**Hipótese.** fn_protege_campos_usuario (versão efetiva de 20261010) só controla deve_trocar_senha no sentido true→false pela própria pessoa; false→true passa sem exceção (a linha 91 apenas deixa de gravar o hash quando é a própria pessoa). fn_trg_usuario_guarda_acesso não cobre a coluna. O cliente já faz UPDATE direto na própria linha de usuarios (ultimo_acesso_em, Meu perfil; o comentário da migração 20261215 registra 9.410 desses UPDATEs em produção). Com uma sessão roubada, PATCH usuarios?id=eq.<self> {deve_trocar_senha:true} e depois conta-acesso trocar_senha só com 'nova' pulam a reconfirmação da senha atual e o bloqueio por tentativas.

**Causa provável.** Coluna deve_trocar_senha sem proteção contra a própria pessoa ligá-la (20261010_seg_usuarios_acessos.sql:120 trata só true→false), somada à confiança da conta-acesso na flag (index.ts:131).

**Caminho no código**

- **entrypoint** `js/config.js:248` (carregarUsuario) — A sessão do usuário faz UPDATE direto na própria linha de usuarios via PostgREST.
- **propagation** `supabase/migrations/20261010_seg_usuarios_acessos.sql:120` (fn_protege_campos_usuario) — Só barra old.deve_trocar_senha and not new.deve_trocar_senha; false→true pela própria pessoa passa.
- **propagation** `supabase/functions/conta-acesso/index.ts:131` (trocar_senha) — Flag verdadeira ⇒ sem conferência da senha atual e sem fn_rem_senha_bloqueada_ate.
- **sink** `supabase/functions/conta-acesso/index.ts:144` (trocar_senha) — updateUserById grava a senha escolhida pelo portador da sessão.

**Evidências**

- `supabase/migrations/20260727_lgpd_c0_02_usuarios_escalacao.sql:11` — A policy de UPDATE vigente (usuarios_update_admin_ou_proprio) só é citada; predicado e grants por coluna não estão no repositório.
- `supabase/migrations/20261126_acessos_a_estrutura.sql:234` — fn_trg_usuario_guarda_acesso protege só as colunas de inatividade, não deve_trocar_senha.
- `js/usuarios.js:659` — Meu perfil atualiza a própria linha de usuarios diretamente.

**O que impede confirmar só pelo código**

- O predicado de usuarios_update_admin_ou_proprio e eventuais grants por coluna de public.usuarios não estão versionados (esquema base/painel); decidem se a própria pessoa pode gravar deve_trocar_senha.
- Se 'Secure password change' estiver desligado no Auth, a sessão já troca a senha direto por PUT /auth/v1/user e o impacto adicional deste caminho é pequeno; essa configuração não é visível no repositório.

**Como o dono confere**

- No ambiente: Dono, no SQL Editor (só leitura): `select policyname, qual, with_check from pg_policies where tablename='usuarios' and cmd in ('UPDATE','ALL');` e `select * from information_schema.column_privileges where table_name='usuarios' and grantee='authenticated' and privilege_type='UPDATE';` — se a própria linha aceita deve_trocar_senha, confirma. Conferir também Authentication › Settings › Secure password change.
- Em projeto de teste: Em banco de teste com as migrações e as policies exportadas do projeto: como usuário comum, `update usuarios set deve_trocar_senha = true where id = auth.uid()` deve ser recusado; em seguida conta-acesso trocar_senha sem senha_atual deve devolver SENHA_ATUAL.

---

### V14 — Coordenação pode reativar conta desativada e tirar a suspensão por inatividade (regra reserva ao super_admin)

`usuarios:fn_protege_campos_usuario:coordenacao-reativa-conta`

**Hipótese.** A regra de 27/11 diz que conta desativada só volta pela aprovação do super_admin e só ele libera a entrada suspensa (fn_acesso_liberar_inatividade). Mas fn_protege_campos_usuario (versão efetiva de 20261010) permite à coordenação mudar usuarios.ativo, e fn_trg_usuario_reativado (false→true) põe os módulos em revisão, liga dima.acesso='rpc' e limpa bloqueado_inatividade_em; fn_trg_usuario_ban então zera banned_until no Auth. Se a policy de UPDATE deixar a coordenação alterar a linha de outra pessoa, ela reativa contas desativadas e, desativando e reativando, libera quem foi suspenso. Também desativa super_admins enquanto sobrarem 2 (MINIMO_SUPER_ADMIN).

**Causa provável.** A trava de colunas delega 'ativo' à coordenação, enquanto a reativação tem efeito de sistema (limpar bloqueio, desbanir) que a regra de negócio reserva ao super_admin.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261010_seg_usuarios_acessos.sql:110` (fn_protege_campos_usuario) — Mudança de ativo permitida para perfil coordenação.
- **propagation** `supabase/migrations/20261127_acessos_e_retorno_senha.sql:245` (fn_trg_usuario_reativado) — ativo false→true (não super_admin): módulos em revisão e update com dima.acesso='rpc' limpando bloqueado_inatividade_em.
- **sink** `supabase/migrations/20261126_acessos_a_estrutura.sql:210` (fn_trg_usuario_ban) — Ao sair de desativado/suspenso, zera banned_until no Auth — a pessoa volta a entrar.

**Evidências**

- `supabase/migrations/20261126_acessos_a_estrutura.sql:397` — Caminho oficial fn_acesso_liberar_inatividade exige super_admin; o atalho pelo campo ativo não.
- `supabase/migrations/20261126_acessos_a_estrutura.sql:252` — Mínimo de 2 super_admins é a única barreira à coordenação desativar super_admin.
- `supabase/migrations/20260727_lgpd_c0_02_usuarios_escalacao.sql:11` — usuarios_update_admin_ou_proprio é citada, mas o predicado (se 'admin' inclui coordenação) não está no repositório.

**O que impede confirmar só pelo código**

- A policy de UPDATE de public.usuarios (usuarios_update_admin_ou_proprio) não está versionada; não se sabe se a coordenação pode atualizar a linha de outra pessoa.

**Como o dono confere**

- No ambiente: Dono confere (só leitura) `select policyname, qual, with_check from pg_policies where tablename='usuarios' and cmd in ('UPDATE','ALL');`; se a coordenação puder alterar outra linha, restringir 'ativo' a super_admin em fn_protege_campos_usuario (create or replace, sem DROP).
- Em projeto de teste: Banco de teste com as migrações e a policy exportada de produção: com sessão de coordenação, PATCH /rest/v1/usuarios?id=eq.<suspenso> {"ativo":false} e depois {"ativo":true}; conferir bloqueado_inatividade_em nulo e auth.users.banned_until nulo.

---

### V15 — Usuário evita a suspensão por inatividade gravando data futura em ultimo_acesso_em

`usuarios:fn_trg_usuario_guarda_acesso:ultimo_acesso_em-sem-guarda`

**Hipótese.** fn_acesso_rotina suspende quem passa 15 dias sem uso segundo fn_usuario_ultima_atividade = greatest(ultimo_acesso_em, ultimo_acesso_app_em, last_sign_in_at, criado_em, …), sem limitar a now(). fn_trg_usuario_guarda_acesso protege ultimo_acesso_app_em e as colunas de bloqueio, mas não ultimo_acesso_em nem criado_em, e o próprio cliente grava ultimo_acesso_em por UPDATE direto. Um usuário (ou quem tomou a conta uma vez) grava '2999-01-01' e a conta nunca mais é avisada nem suspensa. Efeito limitado: quem usa a conta já a mantém viva; o ganho é uma conta ociosa (ex.: de quem saiu do projeto) escapar do controle.

**Causa provável.** Coluna que alimenta um controle de segurança fica gravável pelo titular sem limite (nem 'não futura') nem chave de sistema.

**Caminho no código**

- **entrypoint** `js/config.js:248` (carregarUsuario) — db.from('usuarios').update({ultimo_acesso_em}) pela sessão do usuário.
- **propagation** `supabase/migrations/20261126_acessos_a_estrutura.sql:234` (fn_trg_usuario_guarda_acesso) — Lista de colunas protegidas não inclui ultimo_acesso_em nem criado_em.
- **propagation** `supabase/migrations/20261126_acessos_a_estrutura.sql:200` (fn_usuario_ultima_atividade) — greatest(...) usa ultimo_acesso_em e criado_em sem limitar a now().
- **sink** `supabase/migrations/20261126_acessos_a_estrutura.sql:534` (fn_acesso_rotina) — v_ua futuro nunca fica abaixo de now() − 15 dias: nem aviso nem bloqueio.

**Evidências**

- `supabase/migrations/20261010_seg_usuarios_acessos.sql:110` — fn_protege_campos_usuario só guarda perfil, ativo, email e deve_trocar_senha.
- `supabase/migrations/20261215_disk_io_acesso_auditoria.sql:2` — Comentário registra milhares de UPDATEs de ultimo_acesso_em pelo cliente em produção (a própria linha é gravável), mas não o WITH CHECK.

**O que impede confirmar só pelo código**

- A policy de UPDATE de public.usuarios (usuarios_update_admin_ou_proprio) e eventuais grants por coluna não estão no repositório; o WITH CHECK decide se o próprio usuário pode gravar valor futuro.

**Como o dono confere**

- No ambiente: Dono roda (só leitura) `select qual, with_check from pg_policies where tablename='usuarios' and cmd in ('UPDATE','ALL');` e `select id from usuarios where ultimo_acesso_em > now() + interval '1 day';`.
- Em projeto de teste: Banco de teste com as migrações e policy equivalente à de produção: como usuário comum, PATCH /rest/v1/usuarios?id=eq.<uid> {"ultimo_acesso_em":"2999-01-01T00:00:00Z"}; rodar fn_acesso_rotina com relógio 30 dias à frente e conferir bloqueado_inatividade_em nulo.

---

### V16 — Trocar o próprio nome no perfil dá acesso (ver e editar) aos protocolos de viagem de outra pessoa

`viagem-participa-por-nome`

**Hipótese.** Refiz o caminho no código. fn_viagem_pode(protocolo,'ver'|'editar') (20261127_acessos_d_vinculos_fase2.sql:304-312) devolve verdadeiro para qualquer perfil ativo que fn_viagem_participa reconheça. Não exige o módulo Viagens. fn_viagem_participa (20261016_viagem_aprovacao_segregada.sql:55-70) aceita igualdade do nome normalizado, fn_viagem_norm(u.nome_completo), com viagem_viajantes.nome ou beneficiarios.nome. Nenhum gatilho versionado em public.usuarios protege nome_completo: fn_protege_campos_usuario (20261010:106-117) cobre perfil, ativo e e-mail, e fn_trg_usuario_guarda_acesso cobre só inatividade e super_admin. Não há GRANT UPDATE por coluna. A tela 'Meu perfil' grava o próprio nome (js/usuarios.js:659), e todo login grava ultimo_acesso_em na própria linha (js/config.js:248), o que indica que existe uma policy de UPDATE na própria linha. Se essa policy existir, um usuário ativo de qualquer perfil, sem o módulo, pode adotar o nome de um colega ou de qualquer viajante (os nomes são públicos por usuarios_select). A partir daí: a policy viagem_prot_participa lista os protocolos sem precisar dos ids; viaj_sel, trech_sel e diar2_sel expõem CPF, e-mail e cartões de embarque de todos os viajantes desses protocolos; viaj_upd e as policies trech_*/diar2_* deixam editar; fn_viagem_dev_pode_operar (20261120_viagem_devolucoes.sql:137-144) e fn_viagem_prest_pode_trocar (20261216:62-74, via fn_viagem_dev_usuario_viajante, que também casa pelo nome) deixam registrar desfecho e trocar arquivos da prestação. A mudança de nome fica no audit_log, que só registra e não impede.

**Causa provável.** A autorização de leitura e edição deriva de um atributo que o próprio usuário controla (usuarios.nome_completo), comparado por igualdade textual em fn_viagem_participa e fn_viagem_dev_usuario_viajante. Esse casamento serve para conceder acesso (fn_viagem_pode), e não só como trava de segregação.

**Caminho no código**

- **entrypoint** `js/usuarios.js:659` (salvarPerfilPessoal) — UPDATE de usuarios.nome_completo na própria linha (PATCH /rest/v1/usuarios?id=eq.<próprio id>).
- **propagation** `supabase/migrations/20261010_seg_usuarios_acessos.sql:106` (fn_protege_campos_usuario) — Barra só perfil (106), ativo (110) e e-mail (115); nome_completo passa.
- **propagation** `supabase/migrations/20261016_viagem_aprovacao_segregada.sql:65` (fn_viagem_participa) — fn_viagem_norm(v.nome)/fn_viagem_norm(b.nome) = fn_viagem_norm(u.nome_completo) → 'viajante'.
- **propagation** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:312` (fn_viagem_pode) — Qualquer perfil ativo reconhecido como participante recebe 'ver' e 'editar', sem módulo.
- **sink** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:328` (policies viaj_sel / viaj_upd / trech_* / diar2_*) — Leitura de CPF, e-mail e cartões em viagem_viajantes e edição de viajantes, trechos e diárias do protocolo alheio.

**Evidências**

- `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:321` — viagem_prot_participa: SELECT em viagem_protocolos por fn_viagem_pode(id,'ver') — permite enumerar os protocolos do colega.
- `supabase/migrations/20261120_viagem_devolucoes.sql:147` — fn_viagem_dev_usuario_viajante também casa u.nome_completo com v.nome/b.nome; é usada por fn_viagem_prest_pode_trocar (20261216:72).
- `supabase/migrations/20261120_viagem_devolucoes.sql:143` — fn_viagem_dev_pode_operar aceita participante por fn_viagem_participa.
- `js/config.js:248` — Todo usuário logado faz UPDATE na própria linha de usuarios (ultimo_acesso_em): indica uma policy de UPDATE própria, que o RLS não restringe por coluna.
- `supabase/migrations/20260727_lgpd_c0_02_usuarios_escalacao.sql:11` — Cita a policy restante usuarios_update_admin_ou_proprio, mas o texto dela não está no repositório.

**O que impede confirmar só pelo código**

- A policy de UPDATE de public.usuarios (citada como usuarios_update_admin_ou_proprio) e eventuais privilégios por coluna vêm do esquema base e não estão no repositório. O ataque exige que o próprio usuário possa gravar nome_completo, como a tela 'Meu perfil' pressupõe.

**Como o dono confere**

- No ambiente: No SQL Editor, o dono confere: select policyname, roles, qual, with_check from pg_policies where tablename='usuarios' and cmd in ('UPDATE','ALL'); e select grantee, privilege_type, column_name from information_schema.column_privileges where table_name='usuarios' and privilege_type='UPDATE' and grantee='authenticated'. Se o próprio usuário pode gravar nome_completo, o caminho está aberto. Correção sugerida: trava em fn_protege_campos_usuario para nome_completo (só super_admin), ou parar de usar o nome como concessão em fn_viagem_pode (create or replace, sem DROP).
- Em projeto de teste: Num banco local com as migrações, criar uma policy de UPDATE 'admin ou próprio' em usuarios (USING id = auth.uid()). Criar o usuário A (visualizador, sem módulo) e o B (técnico). Um protocolo criado por um terceiro tem B como viajante, com CPF e e-mail fictícios. Com a sessão de A: PATCH /rest/v1/usuarios?id=eq.<A> {"nome_completo":"<nome de B>"}; depois GET /rest/v1/viagem_viajantes?select=nome,cpf,email,cartoes_embarque_urls. Esperado: aparecem os viajantes do protocolo de B. Antes do PATCH, a lista vem vazia.

---

### V17 — Segregação de viagem identifica o participante só por e-mail ou nome idêntico — financeiro ou super_admin viajante pode passar como 'não participante'

`viagem:fn_viagem_participa:identidade-por-nome-email`

**Hipótese.** Confirmei no código que fn_viagem_participa (20261016_viagem_aprovacao_segregada.sql:55-70) decide quem está no protocolo por quatro comparações: criado_por, e-mail do solicitante, e-mail do viajante ou do beneficiário contra usuarios.email, ou nome normalizado idêntico. Ela não usa CPF nem vínculo usuario_id. fn_viagem_regra/fn_viagem_decidir (aprovar, :74 e :140-160) e fn_viagem_devolucao_confirmar (20261120_viagem_devolucoes.sql:433-438) só bloqueiam quando ela devolve um papel. O cenário do caçador, porém, não é a ação de uma pessoa só: depende de um terceiro cadastrar o viajante com e-mail e grafia diferentes. Para o super_admin, o efeito é dominado por poderes que ele já tem (fn_criar_usuario aceita p_perfil e há o reset de senha de outra conta). O caminho de uma pessoa só que encontrei é este: financeiro (ou super_admin) com o módulo Viagens tem UPDATE em viagem_viajantes pelo USING de viaj_upd (20261126_acessos_b:142 e 20261127_acessos_d:331, fn_viagem_pode 'editar'). Nenhum gatilho trava nome, email ou beneficiario_id fora de rascunho/solicitado (fn_trg_viagem_viaj_prestacao só confere nesses estados; fn_trg_viagem_viaj_guarda só cuida dos itens aprovados). Assim, ele pode descaracterizar o próprio registro de viajante. O hash da devolução (fn_viagem_devolucao_hash) não inclui nome nem e-mail do viajante. Em seguida, confirma com a própria senha a devolução da própria viagem, que gera um lançamento negativo pago. Esse caminho depende do WITH CHECK original das policies de UPDATE, que não está no repositório. O problema tem a mesma função de origem do candidato viagem-participa-por-nome, mas a causa e o efeito são outros (falso negativo na segregação × concessão de acesso), por isso fica como item separado.

**Causa provável.** A identidade da pessoa no protocolo é inferida por igualdade textual de e-mail ou nome, dados livres e editáveis depois do envio, em vez de um vínculo estável (usuario_id do viajante ou CPF).

**Caminho no código**

- **entrypoint** `supabase/functions/assinar-remanejamento/index.ts:141` (acao decidir_viagem / confirmar_devolucao_viagem) — A Edge Function reconfirma a senha e chama fn_viagem_decidir ou fn_viagem_devolucao_confirmar com o usuário do JWT (bloco da devolução em :127-136).
- **propagation** `supabase/migrations/20261016_viagem_aprovacao_segregada.sql:74` (fn_viagem_regra) — Só bloqueia quando fn_viagem_participa devolve 'solicitante' ou 'viajante'.
- **sink** `supabase/migrations/20261016_viagem_aprovacao_segregada.sql:62` (fn_viagem_participa) — Compara só e-mails e fn_viagem_norm(nome) = fn_viagem_norm(nome_completo); grafia ou e-mail diferentes devolvem null (não participante).

**Evidências**

- `supabase/migrations/20261120_viagem_devolucoes.sql:433` — fn_viagem_devolucao_confirmar usa a mesma fn_viagem_participa para a segregação do financeiro.
- `supabase/migrations/20261126_acessos_b_migracao_trava.sql:142` — viaj_upd: USING libera financeiro e coordenação com o módulo Viagens em qualquer situação do protocolo; o WITH CHECK original não está no repositório.
- `supabase/migrations/20261204_viagem_prestacao_viajante.sql:224` — fn_trg_viagem_viaj_prestacao só confere mudança de email/cpf/beneficiario_id com o protocolo em rascunho ou solicitado; fora disso devolve new.
- `supabase/migrations/20261120_viagem_devolucoes.sql:374` — fn_viagem_devolucao_hash não inclui nome nem e-mail do viajante: editar o registro do viajante não invalida a confirmação.

**O que impede confirmar só pelo código**

- O WITH CHECK original das policies de UPDATE de viagem_viajantes (viaj_upd e viagem_viaj_update) não está no repositório: as migrações só alteram o USING. É ele que decide se o financeiro ou super_admin consegue, sozinho, descaracterizar o próprio registro de viajante. Sem esse caminho, resta o cenário do caçador, que depende de um terceiro cadastrar dados diferentes e, para o super_admin, não ultrapassa o que ele já pode fazer.

**Como o dono confere**

- No ambiente: O dono roda no SQL Editor: select policyname, cmd, qual, with_check from pg_policies where tablename='viagem_viajantes' and cmd in ('UPDATE','ALL'). E confere no audit_log se houve UPDATE de nome, email ou beneficiario_id em viajantes de protocolos aprovados feito pelo próprio viajante. Correção sugerida: vínculo estável (usuario_id ou CPF do usuário) em fn_viagem_participa e trava de nome/email/beneficiario_id fora de rascunho/solicitado (create or replace, sem DROP).
- Em projeto de teste: Num banco local com as migrações e viaj_upd com o WITH CHECK igual ao de produção: criar o financeiro F (com o módulo Viagens) como viajante de um protocolo aprovado e pago, criado por outro usuário, com desfecho 'nao_realizada' e devolução de diária em 'devolvido'. Com a sessão de F: PATCH /rest/v1/viagem_viajantes?id=eq.<v> {"email":null,"beneficiario_id":null,"nome":"<nome de F>."}. Depois, conferir que fn_viagem_devolucao_pode_confirmar(<dev>) devolve pode=true, e chamar fn_viagem_devolucao_confirmar('<F>','<dev>','deposito',...) como service_role. Esperado: a devolução fica confirmada e nasce o lançamento negativo.

---

### V18 — Protocolo de viagem chega a 'aprovado' sem a decisão com senha do super_admin (rascunho/solicitado → em_prestacao → aprovado)

`viagem_protocolos:fn_trg_viagem_guarda_decisao:em_prestacao-para-aprovado`

**Hipótese.** Refiz o caminho na versão vigente de fn_trg_viagem_guarda_decisao (20261120_viagem_devolucoes.sql:592-627). A guarda proíbe solicitado→aprovado/rejeitado/rascunho, qualquer →aprovado vindo de outro estado que não seja em_prestacao, →rejeitado, e a volta de aprovado/em_prestacao/realizado para rascunho/solicitado. Ela não proíbe rascunho/solicitado→em_prestacao e libera em_prestacao→aprovado. Os outros gatilhos também não fecham o caminho: fn_trg_viagem_antecedencia devolve new quando a situação não é rascunho/solicitado; fn_trg_viagem_prestacao_protocolo (20261204:256) só confere entradas em solicitado/aprovado vindas de rascunho/solicitado. O USING de viagem_prot_update (20261126_acessos_b:122) admite coordenação com o módulo Viagens em qualquer protocolo. Com dois PATCH, a coordenação (que a migração de 16/10 tirou da decisão), mesmo sendo solicitante ou viajante, leva o protocolo a 'aprovado' sem senha e sem a checagem de bloqueio por prestação pendente. Então fn_trg_viagem_comp_unesco abre as tarefas de bilhetes e diárias para o financeiro, e a tela libera o aviso à UNESCO. Os itens dos viajantes ficam 'solicitado' (fn_trg_viagem_viaj_guarda), por isso não nascem lançamentos (_syncFinanceiroSPDs só cria para item aprovado). O auditor (fn_auditoria_viagens) não vê o caso, porque só analisa protocolos com aprovado_por preenchido, e aqui aprovado_por fica nulo.

**Causa provável.** A máquina de estados do protocolo é protegida por uma lista de transições proibidas. A volta em_prestacao→aprovado não exige que o protocolo já tenha sido aprovado antes (aprovado_por ou linha 'aprovar' em viagem_decisoes), e a entrada em em_prestacao a partir de rascunho/solicitado não é proibida.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261126_acessos_b_migracao_trava.sql:122` (policy viagem_prot_update) — O USING permite que super_admin e coordenação com tem_permissao('viagens') atualizem qualquer protocolo.
- **propagation** `supabase/migrations/20261120_viagem_devolucoes.sql:603` (fn_trg_viagem_guarda_decisao (versão vigente)) — A lista de proibições não inclui rascunho/solicitado→em_prestacao; a regra new='aprovado' and old is distinct from 'em_prestacao' libera em_prestacao→aprovado.
- **propagation** `supabase/migrations/20261204_viagem_prestacao_viajante.sql:256` (fn_trg_viagem_prestacao_protocolo) — O bloqueio por prestação pendente só roda com old em (rascunho, solicitado) e new em (solicitado, aprovado); o caminho via em_prestacao escapa.
- **sink** `supabase/migrations/20261120_viagem_comprovantes.sql:129` (fn_trg_viagem_comp_unesco) — Ao entrar em 'aprovado', abre para o financeiro as tarefas de anexar bilhetes e comprovante de diárias (com aprovado_por nulo, usa auth.uid()).

**Evidências**

- `supabase/migrations/20261016_viagem_aprovacao_segregada.sql:138` — fn_viagem_decidir: o caminho legítimo exige super_admin não participante e o hash, e grava viagem_decisoes.
- `supabase/migrations/20261016_viagem_aprovacao_segregada.sql:263` — A versão original da guarda já tinha a mesma exceção em_prestacao→aprovado.
- `supabase/migrations/20261016_viagem_aprovacao_auditoria.sql:27` — fn_auditoria_viagens filtra where p.aprovado_por is not null: a aprovação por este caminho (aprovado_por nulo) não vira achado.
- `js/viagens.js:2906` — salvarSPDs grava situacao 'aprovado'/'em_prestacao' por UPDATE direto da coordenação: a policy de produção, qualquer que seja o WITH CHECK, aceita essa escrita no uso normal.

**O que impede confirmar só pelo código**

- A policy viagem_prot_update foi criada fora do repositório; as migrações só alteram o USING. Se a definição original tiver um WITH CHECK restritivo sobre a situação, o caminho pode estar fechado.

**Como o dono confere**

- No ambiente: O dono roda no SQL Editor: select policyname, cmd, qual, with_check from pg_policies where tablename='viagem_protocolos' and cmd in ('UPDATE','ALL'). E conta os protocolos em aprovado/em_prestacao/realizado sem linha 'aprovar' em viagem_decisoes, criados depois de 2026-10-16 18:55 UTC.
- Em projeto de teste: Num banco local com as migrações e viagem_prot_update com o WITH CHECK de produção: um técnico cria um protocolo e o envia (solicitado). Com a sessão da coordenação com 'viagens' liberado: PATCH /rest/v1/viagem_protocolos?id=eq.<id> {"situacao":"em_prestacao"} e depois {"situacao":"aprovado"}. Conferir que os dois passam, que aprovado_por fica nulo, que não há linha em viagem_decisoes e que tarefa_bilhetes_id foi preenchido. Correção sugerida (create or replace, sem DROP): na guarda, recusar entrada em em_prestacao vinda de estado diferente de aprovado e exigir aprovado_por não nulo em em_prestacao→aprovado; no auditor, apontar 'aprovado' sem linha 'aprovar' em viagem_decisoes mesmo com aprovado_por nulo.

---
