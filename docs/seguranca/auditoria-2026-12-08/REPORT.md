# Auditoria de segurança — dima-plataforma

**Data:** 08/12/2026 · **Código revisado:** commit `93f9916` (branch `claude/gifted-franklin-a3hmyg`, sem alterações locais) · **Perfil:** `standard` · **Situação da rodada:** incompleta (ver "Limites desta rodada")

## 1. Como esta auditoria foi feita

- **Só leitura do código.** Por instrução do dono, nada foi executado: nenhum `execute_sql`, `apply_migration` ou deploy, nenhuma chamada às Edge Functions ou ao site da Vercel no ar, nenhum banco local, nenhum teste. Nenhum arquivo do projeto foi alterado.
- **Fonte do banco = `supabase/migrations`** (e os `*_sql_editor.sql`, que o projeto aplica à mão). O esquema base (as tabelas `usuarios`, `contratos`, `tdrs`, `fornecedores`, `beneficiarios`, `viagem_*` etc. e as policies originais delas) **não está no repositório**: a primeira migração é de 07/05/2026. Onde a conclusão dependia desse esquema ou da configuração na nuvem, o item foi para "precisa de validação".
- **O que "confirmado" quer dizer aqui.** O caminho inteiro está no código versionado: entrada, controle que falta e efeito. Ele foi conferido por um verificador independente (Fase 3) e de novo por um verificador final que não tinha participado (Fase 5). A promoção que mudou de veredito na Fase 5 (o `abrirDoc`) passou ainda por um terceiro verificador novo. Como nada rodou, o "resultado observado" de cada achado começa por "Determinado por leitura do código". Os passos de reprodução devem ser feitos **em projeto de teste, nunca em produção**.
- **Orçamento: 40 agentes, todos usados.** Foram 4 de reconhecimento, 14 caçadores na onda 1, 1 crítico, 3 caçadores na onda 2, 1 crítico, 11 verificadores na Fase 3, 5 verificadores finais e 1 reverificação.
- **Diferença em relação ao método padrão.** Para caber no orçamento, os verificadores foram **agrupados por subsistema**, cada um com vários candidatos relacionados, em vez de um por candidato. Cada verificador recebeu só o código e a hipótese, não a conclusão do caçador.
- **Fora do escopo, a pedido:** `js/vendor/`, `data/`, `tests/`, `assets/`, `pwa/logos/`. `site-publico/` entrou só como superfície pública, com prioridade baixa.
- **Nenhuma auditoria anterior** no mesmo formato (ledger e achados) foi encontrada. Esta é a primeira rodada.

## 2. Limites desta rodada (ler antes dos achados)

Esta é uma **passagem parcial**, não um atestado de que o resto está limpo.

1. **O crítico final de limpeza não rodou.** O último agente do orçamento foi usado para reverificar a promoção do `abrirDoc`, que a regra exige. Por isso não há confirmação de que uma nova varredura não acharia lacunas além das já listadas.
2. **3 áreas ficaram adiadas.** O crítico da onda 2 as apontou, mas não sobrou orçamento para uma onda 3:
   - o ciclo de vida da entrega **depois de aprovada** (`contratos_produtos_entregas`): sair de `aprovada`, `DELETE` por `cpe_all`, troca de arquivo;
   - a **escrita direta** em `execucao_financeira` (`ef_write`) e em `contratos` (`contratos_write`) e o reflexo dela no débito do razão (`vw_orcamento_debitos`);
   - o **Patrimônio fora dos fluxos assinados**: leitura direta de `pat_bens`, `pat_eventos` e `pat_documentos` (máscara de valor) e escritas sem senha.
3. **3 Edge Functions estão fora do escopo por não estarem no repositório:** `traduzir-contrato`, `dynamic-endpoint` e `fetch-link-metadata`. O CLAUDE.md as cita como ativas, com `verify_jwt` desligado em uma delas. O código publicado não pôde ser lido.
4. **O `verify_jwt` de cada função não está versionado** (não há `supabase/config.toml`). Ele foi lido do CLAUDE.md e das chamadas da tela.

Todos os 48 registros finais passaram pela verificação final independente. Nenhum candidato ficou sem decisão.

## 3. Já conhecidos e aceitos

- **`usuarios_select USING (true)`:** continua aceito. Nada novo foi achado nele.
- **Os 3 buckets públicos (`plataforma-assets`, `pontos-mapa`, `avatares`):** continuam aceitos. Há um ponto vizinho, que não é achado inédito sobre os buckets em si: a página pública do mapa monta `onclick` com URL de foto e vídeo de `pontos-mapa` sem escapar `'` (V05, em "Precisam de validação").

## 4. Visão geral

| Resultado | Quantidade |
|---|---|
| Confirmados — alta | 5 |
| Confirmados — média | 12 |
| Confirmados — baixa | 12 |
| Precisam de validação | 18 |
| Descartado | 1 |

**Postura em uma frase.** Os fluxos mais sensíveis estão bem desenhados: senha reconfirmada no servidor, assinaturas presas a um hash, razões imutáveis, revogação do `anon` e dados redigidos antes da IA. Os problemas aparecem nas **bordas desses fluxos**. São elas:

- policies antigas de storage abertas a qualquer pessoa logada;
- URLs gravadas pelo cliente e abertas sem checar o esquema (`javascript:`);
- HTML montado com `esc()`, que não escapa aspas simples, dentro de `onclick`;
- tabelas em que uma policy permissiva antiga ainda deixa gravar o que a RPC deveria controlar (crédito no razão, vínculos, `criado_por`, `despachado_por`, valor do TDR);
- Edge Functions de e-mail que só exigem login.

**Os cinco achados altos**

1. **(C05) Arquivos financeiros, de viagem e evidências legíveis por qualquer logado.** Os buckets `financeiro-docs`, `viagens-arquivos` e `produtos-evidencias` ainda têm a policy de SELECT por `bucket_id` da migração de 27/07. Qualquer conta lista e baixa notas fiscais, comprovantes bancários, cartões de embarque com CPF e relatórios de viagem de todos. A correção exige `DROP POLICY`, portanto um `*_sql_editor.sql`.
2. **(C03) XSS armazenado pelo fornecedor na tela de Produtos.** O número do SEI e a URL do arquivo da entrega entram no HTML e em `onclick` sem `esc()`. O fornecedor grava, e o script roda **sem clique** no navegador de quem abre a avaliação: responsável, coordenação ou super_admin.
3. **(C01) Crédito orçamentário por inserção direta.** A policy `ce_write` deixa coordenação e financeiro inserirem em `contrato_encerramentos` uma linha `economia_contratacao` com qualquer valor. O gatilho entra no razão como crédito e aumenta o saldo livre sem passar por `fn_liberar_economia_tdr`. Basta `create or replace` mais `ALTER POLICY`.
4. **(C04) Prestação de contas pública grava URL arbitrária.** A ação `finalizar` da `prestacao-publica`, com o token do link do e-mail, grava `relatorio_url`/`cartoes_urls` sem conferir o caminho. Um valor `javascript:` roda na plataforma quando a equipe clica para abrir o relatório.
5. **(C02) `abrirDoc` abre qualquer URL do banco, inclusive `javascript:`.** Um observador de tarefa grava um anexo com `arquivo_url = 'javascript:…'`. Quem clica no anexo roda o script na origem da plataforma, com a sessão dela. A mesma causa vale para entregas, TDRs e a prestação.

## 5. Achados confirmados

| Id | Sev. | Achado | Onde entra a correção |
|---|---|---|---|
| C01 | Alta | Financeiro ou coordenação cria crédito orçamentário arbitrário inserindo 'economia_contratacao' direto em contrato_encerramentos | Migração (create or replace + ALTER POLICY) — cabe no apply_migration |
| C02 | Alta | abrirDoc/urlAssinada navegam para qualquer URL gravada no banco, inclusive javascript:: anexo de tarefa gravado por um observador executa script na sessão de quem o abre | Front (js/config.js, tarefas.js, tdrs.js, atividades.js); opcional gatilho de formato no banco — cabe no apply_migration |
| C03 | Alta | Fornecedor injeta HTML/JS na janela do produto aberta pelo avaliador (XSS armazenado, sem clique) | Front (js/produtos.js); opcional gatilho de formato no banco — cabe no apply_migration |
| C04 | Alta | Link público da prestação grava qualquer URL em relatorio_url/cartoes_embarque_urls: script 'javascript:' roda na sessão de quem abre o relatório na mesa de Viagens | Edge Function prestacao-publica + front (abrirDoc); opcional gatilho — cabe no apply_migration |
| C05 | Alta | Buckets financeiro-docs, viagens-arquivos e produtos-evidencias legíveis e listáveis por qualquer usuário logado | **Exige DROP POLICY ⇒ *_sql_editor.sql** |
| C06 | Média | Coordenação desfaz a revogação de módulos feita pelo super_admin designando-se responsável de uma atividade | Migração (create or replace + ALTER POLICY) — cabe no apply_migration |
| C07 | Média | Checagem 'vê o contrato' do CAR roda com o papel dono e libera a lista de imóveis de qualquer entrega a qualquer usuário ativo | Migração (create or replace) — cabe no apply_migration |
| C08 | Média | Avaliador técnico contorna a segregação da conferência gravando despachado_por nulo ou de outra pessoa e aprova sozinho o produto para pagamento | Migração (create or replace) — cabe no apply_migration |
| C09 | Média | Qualquer usuário logado lê CPF/CNPJ, endereço, e-mail e telefone de qualquer fornecedor ligando-o a uma tarefa ou subtarefa própria | Migração (gatilhos / ALTER POLICY) — cabe no apply_migration |
| C10 | Média | esc() não escapa aspa simples e é usado dentro de onclick="f('…')" com dados graváveis por outros usuários | Front (tarefas.js, mapa.js, esc em config.js); opcional gatilho no banco — cabe no apply_migration |
| C11 | Média | Qualquer usuário logado grava contribuição já 'confirmada' à Matriz de Resultados em entrega aprovada de qualquer contrato | Migração (ALTER POLICY + RPC) + js/produtos.js — cabe no apply_migration |
| C12 | Média | Fornecedor do contrato sobrescreve no bucket entregas-docs a nota técnica do responsável e os arquivos de entregas já aprovadas ou publicadas | Front (upsert:false) + policies de storage (ALTER POLICY e policy restritiva nova, sem DROP) ⇒ *_sql_editor.sql |
| C13 | Média | cron-tarefas: qualquer pessoa com a chave anon pública reenvia, sem limite, o resumo diário de tarefas a todos os responsáveis | Edge Function + migração (tabela nova, cron.schedule) — cabe no apply_migration |
| C14 | Média | enviar-email-produto: qualquer usuário logado dispara e-mails de aprovação/pagamento/devolução de qualquer produto e envia à UNESCO os documentos de uma entrega não aprovada | Edge Function — sem migração |
| C15 | Média | Responsável (ou coordenação) troca tarefas.criado_por por UPDATE direto e passa a aprovar a própria entrega e a restringir a tarefa | Migração (gatilho + revoke) — cabe no apply_migration |
| C16 | Média | valor_usd e valor_brl do TDR são livres e independentes: coordenação libera saldo já contratado e destrava contrato sem remanejamento | Migração (create or replace function/trigger) — cabe no apply_migration |
| C17 | Média | enviar-email-viagem não confere quem chama: qualquer portador de JWT (até a chave anon) faz sair à UNESCO 'Protocolo aprovado — providenciar SPDs' com CPF e passaporte de protocolo não aprovado | Edge Function — sem migração |
| C18 | Baixa | Coordenação reescreve achados da Auditoria IA (severidade, conteúdo, 'ciente') e forja quem resolveu, por UPDATE direto, inclusive sem o módulo 'auditoria' | Migração (RPC nova + revoke + ALTER POLICY) + js/auditoria.js — cabe no apply_migration |
| C19 | Baixa | Senha temporária definida pelo super_admin não encerra as sessões, e a sessão antiga troca a senha sem conhecer a temporária | Migração (revogar refresh tokens) cabe no apply_migration; apagar auth.sessions tem DELETE ⇒ *_sql_editor.sql (ou Edge Function com signOut global); + Edge Function conta-acesso |
| C20 | Baixa | E-mails de viagem montam HTML com destino, objetivo, nome e observações sem escape (injeção de HTML em e-mail oficial à UNESCO e aos admins) | Edge Functions (_shared/email-modelo.ts) — sem migração |
| C21 | Baixa | Teto global de 100 links por hora deixa qualquer um travar a recuperação de senha de toda a plataforma | Migração (tabela nova + create or replace) + Edge Function conta-acesso — cabe no apply_migration |
| C22 | Baixa | Coordenação exporta e administra a lista de presença de reunião em tarefa restrita, inclusive sexo, raça e telefone por pessoa | Migração (create or replace) — cabe no apply_migration |
| C23 | Baixa | Pulso: respostas de convidado sem custo nem teto permitem ao criador do ciclo burlar a supressão de menos de 5 e isolar as respostas de um colega | Migração (create or replace) — cabe no apply_migration |
| C24 | Baixa | Qualquer usuário logado baixa a capa (página 1) de produtos de contratos que não enxerga, no bucket acervo-capas | Policy de storage (ALTER POLICY, sem DROP) ⇒ *_sql_editor.sql, como o projeto já faz com storage.objects; a policy da tabela vai em migração comum |
| C25 | Baixa | Quem tem só o catálogo do Patrimônio lista e baixa as notas fiscais de incorporação que o banco esconde | Policy de storage (ALTER POLICY, sem DROP) ⇒ *_sql_editor.sql |
| C26 | Baixa | enviar-email-tarefa: quem só vê a tarefa envia 'Reunião cancelada' (iCalendar CANCEL) e outros avisos de situação falsos aos participantes | Edge Function — sem migração |
| C27 | Baixa | Diagnóstico: a supressão de células com menos de 5 fichas em fn_diag_agregados é contornável por subtração entre recortes, e o tamanho da célula suprimida é devolvido | Migração (create or replace) — cabe no apply_migration |
| C28 | Baixa | Anexo forjado em tarefa_anexos faz a enviar-email-tarefa baixar com service_role e enviar por e-mail arquivo de outra tarefa (inclusive restrita) | Migração (gatilho ou ALTER POLICY, sem DROP) + Edge Function — cabe no apply_migration |
| C29 | Baixa | A regra de delegação (fn_tarefa_pode_delegar) só vale na criação: quem não pode delegar atribui responsáveis e liga fornecedor, com aviso por e-mail, depois de criar a tarefa | Migração (create or replace + gatilho) — cabe no apply_migration |

O detalhe completo dos achados altos e médios (caminho no código, evidências, reprodução segura e código sugerido) está em `FINDINGS-DETAIL.md`. Abaixo, a correção mínima de cada um no padrão do projeto e onde ela entra. "Cabe no apply_migration" quer dizer: sem `DROP`/`DELETE`/`TRUNCATE` no texto. Quando a correção exige um deles, o texto diz `*_sql_editor.sql`.

**C01 — Financeiro ou coordenação cria crédito orçamentário arbitrário inserindo 'economia_contratacao' direto em contrato_encerramentos** (Alta)

Correção mínima: Fechar a inserção direta para todos os tipos: estender fn_trg_encerramento_so_aprovado (create or replace) para recusar também 'economia_contratacao' quando auth.uid() não é nulo e a chave de transação dima.economia = 'rpc' não estiver ligada, e ligar essa chave dentro de fn_liberar_economia_tdr (pg_temp.troca, como na acessos_d); para inserção de usuário, forçar autorizado_por := auth.uid() e criado_em := now(). Em seguida 'alter policy ce_write ... with check (false)' (fn_liberar_economia_tdr e fn_encp_decidir são SECURITY DEFINER). Só create or replace e alter policy, sem DROP/DELETE (cabe em apply_migration). Regressão: financeiro e coordenação recebem erro ao inserir economia_contratacao direto; fn_liberar_economia_tdr e a aprovação do encerramento continuam funcionando.

Onde entra: Migração (create or replace + ALTER POLICY) — cabe no apply_migration

**C02 — abrirDoc/urlAssinada navegam para qualquer URL gravada no banco, inclusive javascript:: anexo de tarefa gravado por um observador executa script na sessão de quem o abre** (Alta)

Correção mínima: No front, uma checagem única em abrirDoc (e em assinarImagens/urlAssinada para href): só navegar para http(s) — URL assinada do storage ou endereço aprovado por urlSegura —, fechar a janela e avisar nos demais casos; aplicar urlSegura também em todo href montado com URL do banco (js/tarefas.js:1060 e 1066, js/tdrs.js:654) e no ramo Drive de abrirArquivoTDR (js/atividades.js:507). Opcional no banco, sem DROP/DELETE (CREATE OR REPLACE FUNCTION + create or replace trigger, cabe em apply_migration): exigir em tarefa_anexos.arquivo_url (e entrega_documentos.arquivo_url) o formato de URL de storage do bucket esperado.

Onde entra: Front (js/config.js, tarefas.js, tdrs.js, atividades.js); opcional gatilho de formato no banco — cabe no apply_migration

**C03 — Fornecedor injeta HTML/JS na janela do produto aberta pelo avaliador (XSS armazenado, sem clique)** (Alta)

Correção mínima: No front, escapar tudo com esc(). Em linkSEI, usar esc(num) no texto. Trocar os onclick="abrirArquivo('…')" e abrirLightbox('…') por <a href="#" data-arquivo="${esc(url)}"> (delegação global já existente) e data-* com listener para as fotos, sem montar string JS. Opcional no banco, por migração sem DROP/DELETE (CREATE OR REPLACE de função + trigger): exigir formato de URL de storage em contratos_produtos_entregas.arquivo_url/fotos_urls e entrega_documentos.arquivo_url, e só dígitos e pontuação SEI em numero_sei_subprocesso.

Onde entra: Front (js/produtos.js); opcional gatilho de formato no banco — cabe no apply_migration

**C04 — Link público da prestação grava qualquer URL em relatorio_url/cartoes_embarque_urls: script 'javascript:' roda na sessão de quem abre o relatório na mesa de Viagens** (Alta)

Correção mínima: Na Edge Function prestacao-publica (finalizar), aceitar só URLs do bucket viagens-arquivos dentro de viagens/<protocolo>/viajante-<id>/ e com a extensão certa (mesma regra de fn_viagem_prest_arquivo_ok). O ideal é o cliente mandar o 'path' devolvido por signed-url e o servidor montar a URL. Limitar também a quantidade de cartões e recusar o resto. No front, abrirDoc/urlAssinada só navegam para http(s) (padrão urlSegura) e recusam javascript:/data:. Opcional: no gatilho trg_viagem_prest_arquivos, chamar fn_viagem_prest_arquivo_ok também no ramo service_role e no primeiro envio (CREATE OR REPLACE FUNCTION, sem DROP/DELETE, cabe em apply_migration). Restringir também refStorage de notificar-unesco-conclusao ao bucket viagens-arquivos.

Onde entra: Edge Function prestacao-publica + front (abrirDoc); opcional gatilho — cabe no apply_migration

**C05 — Buckets financeiro-docs, viagens-arquivos e produtos-evidencias legíveis e listáveis por qualquer usuário logado** (Alta)

Correção mínima: Em um *_sql_editor.sql (exige DROP POLICY, que trava o apply_migration): remover financeiro_docs_auth_select, produtos_evid_auth_select e viagens_arquivos_auth_select e criar policies TO authenticated por caminho, no padrão de contratos_docs_ler/entregas_docs_ler. viagens-arquivos → public.fn_viagem_pode(<uuid da 2ª pasta>,'ver') para viagens/, comprovantes/ e devolucoes/ (conversão com regex de uuid, NULL fora do padrão). financeiro-docs → exists (select 1 from public.execucao_financeira e where name like 'comprovante-' || e.id || '.%') sob a RLS de execucao_financeira, mais o padrão dos demais caminhos usados em js/financeiro.js:1519. produtos-evidencias → visibilidade do produto/contrato. Alternativa sem DROP: ALTER POLICY de cada uma com o novo USING. Os fluxos com service_role (prestacao-publica, Edge Functions) não são afetados. Teste: visualizador sem módulo recebe lista vazia e erro no sign.

Onde entra: **Exige DROP POLICY ⇒ *_sql_editor.sql**

**C06 — Coordenação desfaz a revogação de módulos feita pelo super_admin designando-se responsável de uma atividade** (Média)

Correção mínima: Banco (create or replace e ALTER POLICY, sem DROP/DELETE — cabe no apply_migration): em fn_trg_resp_acesso usar p_forcar = false (respeita revogação deliberada) e, quando quem designa não é super_admin, só conceder o que nunca foi revogado ou abrir usuario_pedidos_acesso para o super_admin; acrescentar às policies ativ_resp_escrita/ativ_resp_update `and (usuario_id is distinct from auth.uid() or fn_perfil_atual() = 'super_admin')` para a coordenação não se designar. Opcional: ao desativar o vínculo, pôr em revisão as liberações concedidas por ele.

Onde entra: Migração (create or replace + ALTER POLICY) — cabe no apply_migration

**C07 — Checagem 'vê o contrato' do CAR roda com o papel dono e libera a lista de imóveis de qualquer entrega a qualquer usuário ativo** (Média)

Correção mínima: Não depender da RLS do chamador dentro de função definer: tornar fn_car_ve_contrato SECURITY DEFINER com a regra explícita de quem vê o contrato (espelhando contratos_select: super_admin/coordenação/financeiro com o módulo, tem_permissao('contratos'), fn_pode_avaliar_contrato, fn_eh_fornecedor_do_contrato), usando auth.uid() e coalesce(...,false); manter revoke execute from public, anon + grant to authenticated. É só create or replace, sem DROP/DELETE, cabe em apply_migration. Acrescentar em supabase/tests/mapa/30_car_matriz_calculada.sql um caso com usuário sem vínculo recebendo CAR_ANALISE_SEM_ACESSO nas duas funções, e pôr a mesma checagem em fn_car_analises_resumo_entrega.

Onde entra: Migração (create or replace) — cabe no apply_migration

**C08 — Avaliador técnico contorna a segregação da conferência gravando despachado_por nulo ou de outra pessoa e aprova sozinho o produto para pagamento** (Média)

Correção mínima: Amarrar despachado_por à sessão: em fn_trg_entrega_guarda_avaliacao (create or replace, sem DROP), quando a situação muda para em_conferencia ou devolvida e auth.uid() não é nulo, gravar new.despachado_por := auth.uid() e new.despachado_em := now(). Em fn_conf_bloqueio, usar 'is not distinct from' e bloquear também quem consumiu confirmação de senha da entrega (exists em entrega_aprovacao_senhas com entrega_id = p_entrega, usuario_id = p_uid, usado_em is not null). Só create or replace function, sem DROP/DELETE. Regressão: UPDATE para em_conferencia com despachado_por NULL grava o uid da sessão e fn_conf_concluir pelo mesmo usuário falha com CONFERENCIA_SEM_PERMISSAO.

Onde entra: Migração (create or replace) — cabe no apply_migration

**C09 — Qualquer usuário logado lê CPF/CNPJ, endereço, e-mail e telefone de qualquer fornecedor ligando-o a uma tarefa ou subtarefa própria** (Média)

Correção mínima: Exigir coalesce(fn_tarefa_pode_delegar(atividade da tarefa), false) quando tarefas.fornecedor_id ou tarefa_checklist.responsavel_fornecedor_id recebe um valor novo não nulo, com gatilhos BEFORE INSERT/UPDATE nas duas tabelas e em fn_editar_tarefa (create or replace function/trigger, sem DROP). Alternativa mais forte: retirar de forn_select_all os ramos de tarefas e subtarefas por ALTER POLICY (sem DROP) e servir à tela de Tarefas só nome e tem_email (fn_fornecedores_diretorio). Teste: o visualizador tenta ligar fornecedor a uma tarefa própria e recebe erro; o SELECT em fornecedores continua vazio.

Onde entra: Migração (gatilhos / ALTER POLICY) — cabe no apply_migration

**C10 — esc() não escapa aspa simples e é usado dentro de onclick="f('…')" com dados graváveis por outros usuários** (Média)

Correção mínima: Não montar código de handler com dados do banco. Usar data-* com esc() e listener (ex.: <button data-acao="del-anexo" data-id="…" data-url="${esc(url)}">) em tarefas.js e mapa.js. Como defesa geral, fazer esc() escapar também ' (&#39;), o que fecha as variantes em atributo sem substituir a retirada do valor do JS. Opcional no banco, sem DROP/DELETE (CREATE OR REPLACE de função + trigger): exigir formato de URL de storage em tarefa_anexos.arquivo_url e produto_pontos_mapa.foto_url/video_url.

Onde entra: Front (tarefas.js, mapa.js, esc em config.js); opcional gatilho no banco — cabe no apply_migration

**C11 — Qualquer usuário logado grava contribuição já 'confirmada' à Matriz de Resultados em entrega aprovada de qualquer contrato** (Média)

Correção mínima: Migração sem DROP (serve apply_migration): ALTER POLICY pmc_insert ... TO authenticated WITH CHECK exigindo status = 'pendente', confirmado_por/confirmado_em nulos, criado_por = auth.uid(), valor > 0 e que a entrega esteja pendente/em_analise e quem grava possa registrá-la — usando o contrato REAL do produto (contratos_produtos.contrato_id), não fn_contrato_da_entrega, que dá precedência ao contrato_id do cliente. Mover o 'vínculo retroativo' do super_admin (js/produtos.js:2551) para RPC SECURITY DEFINER (revoke execute from public, anon; grant to authenticated) que confira super_admin/coordenação com fn_modulo_liberado('matriz'). fn_conf_concluir e fn_car_matriz_sincronizar já são SECURITY DEFINER e não dependem da policy. Conferir linhas existentes com confirmado_por fora da coordenação/conferentes.

Onde entra: Migração (ALTER POLICY + RPC) + js/produtos.js — cabe no apply_migration

**C12 — Fornecedor do contrato sobrescreve no bucket entregas-docs a nota técnica do responsável e os arquivos de entregas já aprovadas ou publicadas** (Média)

Correção mínima: Tirar a troca de objeto do cliente. Mudar a tela para upsert:false (js/produtos.js linhas 1804, 1826 e 2657; os caminhos já são únicos) e restringir entregas_docs_substituir a super_admin por ALTER POLICY. Somar uma policy RESTRITIVA (CREATE POLICY condicional, sem DROP) que impede UPDATE em produtos/%, para que nota técnica e entregas fiquem imutáveis como em contratos-docs/encerramentos. Na trava da avaliação, conferir o SHA-256 do objeto atual (ou o eTag de storage.objects.metadata gravado na conferência) em vez de só o caminho. As policies de storage.objects vão num *_sql_editor.sql (o projeto aplica assim na Cloud); não exige DROP/DELETE.

Onde entra: Front (upsert:false) + policies de storage (ALTER POLICY e policy restritiva nova, sem DROP) ⇒ *_sql_editor.sql

**C13 — cron-tarefas: qualquer pessoa com a chave anon pública reenvia, sem limite, o resumo diário de tarefas a todos os responsáveis** (Média)

Correção mínima: Fechar a função ao chamador anônimo e torná-la idempotente: exigir segredo do cron (cabeçalho x-cron-secret = Deno.env CRON_SECRET, com o job lendo o valor do vault.decrypted_secrets) ou ehServiceRole(req); registrar envio em tabela nova tarefa_digest_envios (usuario_id, dia, PK) com insert … on conflict do nothing e só enviar a quem foi inserido. Migração só com create table/insert e cron.schedule com o mesmo nome (sem DROP/DELETE). Aplicar o mesmo segredo aos demais crons.

Onde entra: Edge Function + migração (tabela nova, cron.schedule) — cabe no apply_migration

**C14 — enviar-email-produto: qualquer usuário logado dispara e-mails de aprovação/pagamento/devolução de qualquer produto e envia à UNESCO os documentos de uma entrega não aprovada** (Média)

Correção mínima: Na Edge Function, trocar o getUser por usuarioLogado(req, supabase) (recusa conta inativa) e autorizar por evento com clienteDoUsuario(req): 'entregue' → fn_pode_registrar_entrega(contrato) e entrega 'em_analise'; 'aprovado'/'aprovado_parcial' → entrega 'aprovada' e (fn_pode_avaliar_contrato ou super_admin/coordenação); 'devolvido' → fn_pode_avaliar_contrato e entrega 'devolvida'; 'pago' → super_admin/financeiro com o módulo e produto 'pago'. Recusar entrega_id cuja situação não corresponda. Alternativa: fila preenchida por gatilho (padrão tarefa_email_fila + drenar). Sem migração com DROP/DELETE.

Onde entra: Edge Function — sem migração

**C15 — Responsável (ou coordenação) troca tarefas.criado_por por UPDATE direto e passa a aprovar a própria entrega e a restringir a tarefa** (Média)

Correção mínima: Criar um gatilho BEFORE UPDATE OF criado_por que recusa a troca quando auth.uid() não é nulo (create or replace function + create or replace trigger, sem DROP: cabe no apply_migration). Revogar o UPDATE direto de tarefas para authenticated: a tela não faz UPDATE direto em tarefas e tudo passa por RPC SECURITY DEFINER. Acrescentar criado_por a fn_tarefa_registra_edicao e a fn_tarefa_comunicado_guarda. Teste: o responsável faz PATCH criado_por e recebe erro.

Onde entra: Migração (gatilho + revoke) — cabe no apply_migration

**C16 — valor_usd e valor_brl do TDR são livres e independentes: coordenação libera saldo já contratado e destrava contrato sem remanejamento** (Média)

Correção mínima: Amarrar o US$ ao R$ no banco: gatilho BEFORE INSERT OR UPDATE OF valor_brl, valor_usd em tdrs que, com auth.uid() não nulo, recusa mudança só de valor_usd e recalcula valor_usd := round(valor_brl / PTAX de fn_cotacao_usd(null), 2) gravando cotacao_registro/cotacao_data (padrão da rem_09); e recusar reduzir valor_brl abaixo de Σ contratos não cancelados do TDR fora das funções de economia/cancelamento (TDR_ABAIXO_DO_CONTRATADO). Função SECURITY DEFINER com revoke de public, anon, authenticated. Só create or replace function/trigger, sem DROP/DELETE. Regressão: PATCH só de valor_usd recusado; PATCH de valor_brl ajusta o US$ e a trava de saldo passa a ver o aumento.

Onde entra: Migração (create or replace function/trigger) — cabe no apply_migration

**C17 — enviar-email-viagem não confere quem chama: qualquer portador de JWT (até a chave anon) faz sair à UNESCO 'Protocolo aprovado — providenciar SPDs' com CPF e passaporte de protocolo não aprovado** (Média)

Correção mínima: Na Edge Function: obter o usuário com usuarioLogado(req, supabase) (_shared/autorizacao.ts) e recusar sem sessão; ler situacao e criado_por; permitir 'solicitado' ao criador ou gestor com protocolo em 'solicitado'; 'aprovado'/'notificar_unesco' só a super_admin/coordenação ativos com fn_usuario_modulo(uid,'viagens'), situacao='aprovado' e linha 'aprovar' em viagem_decisoes; os demais eventos só com a situação correspondente. Sem migração (nenhum DROP/DELETE).

Onde entra: Edge Function — sem migração

**C18 — Coordenação reescreve achados da Auditoria IA (severidade, conteúdo, 'ciente') e forja quem resolveu, por UPDATE direto, inclusive sem o módulo 'auditoria'** (Baixa)

Correção mínima: Trocar o UPDATE direto por uma RPC fn_auditoria_resolver(p_registro, p_status, p_comentario) SECURITY DEFINER (revoke execute from public, anon; grant to authenticated) que exija coalesce(fn_perfil_atual() in ('super_admin','coordenacao'), false) and fn_modulo_liberado('auditoria'), status só 'resolvido'|'ignorado', comentário obrigatório, e grave resolvido_por = auth.uid(), resolvido_em = now(); ajustar js/auditoria.js para chamá-la. Depois: revoke update on public.auditoria_registros from authenticated; alter policy auditoria_select ... to authenticated using (coalesce(fn_perfil_atual() in (...), false) and fn_modulo_liberado('auditoria')) e o mesmo em auditoria_update/execucoes_select (ALTER POLICY, sem DROP). Opcional: ligar fn_trg_audit na tabela. Nenhum comando exige DROP/DELETE; cabe em apply_migration.

Onde entra: Migração (RPC nova + revoke + ALTER POLICY) + js/auditoria.js — cabe no apply_migration

**C19 — Senha temporária definida pelo super_admin não encerra as sessões, e a sessão antiga troca a senha sem conhecer a temporária** (Baixa)

Correção mínima: Banco: em fn_resetar_senha_usuario (create or replace, manter revoke de public/anon e grant a authenticated), depois de trocar o hash, `update auth.refresh_tokens set revoked = true where user_id = p_usuario_id::text and not coalesce(revoked,false);` (cabe no apply_migration). Isso não derruba o access token ainda válido: encerrar as sessões exige apagar auth.sessions do usuário, que tem DELETE ⇒ vai num *_sql_editor.sql; alternativa sem DELETE é mover o reset para uma Edge Function que use admin.updateUserById + admin.signOut(jwt,'global') / logout do usuário. Em conta-acesso: só dispensar senha_atual se o iat do JWT for posterior a usuario_senha_temporaria.definido_em; caso contrário exigir senha_atual com o mesmo bloqueio. Fazer fn_senha_concluir revogar também na troca logada (exceto a sessão atual). Regressão: sessão anterior ao reset recebe SENHA_ATUAL/401.

Onde entra: Migração (revogar refresh tokens) cabe no apply_migration; apagar auth.sessions tem DELETE ⇒ *_sql_editor.sql (ou Edge Function com signOut global); + Edge Function conta-acesso

**C20 — E-mails de viagem montam HTML com destino, objetivo, nome e observações sem escape (injeção de HTML em e-mail oficial à UNESCO e aos admins)** (Baixa)

Correção mínima: Corrigir na fonte única: em textoParaHtml, escapar cada linha com escH (já existe no arquivo) antes de aplicar a regex e montar as tags, e atualizar o comentário. Conferir que nenhum chamador dependa de HTML intencional no corpo; se depender, passar esse HTML por um campo separado. Alternativa mínima: escH em todos os valores do banco em enviar-email-viagem, notificar-unesco-conclusao e cron-prestacao. Sem migração.

Onde entra: Edge Functions (_shared/email-modelo.ts) — sem migração

**C21 — Teto global de 100 links por hora deixa qualquer um travar a recuperação de senha de toda a plataforma** (Baixa)

Correção mínima: Trocar o teto global por limite por origem: a Edge Function registra IP (x-forwarded-for) e e-mail pedido numa tabela de tentativas sem policy nem grant e recusa acima de N por IP/hora; manter o limite por conta (3/h). Se quiser um disjuntor global, deixá-lo bem acima do uso real e avisar o super_admin/Auditor ao atingi-lo, em vez de silenciar. Só create or replace/create table, sem DROP/DELETE: cabe no apply_migration.

Onde entra: Migração (tabela nova + create or replace) + Edge Function conta-acesso — cabe no apply_migration

**C22 — Coordenação exporta e administra a lista de presença de reunião em tarefa restrita, inclusive sexo, raça e telefone por pessoa** (Baixa)

Correção mínima: Fazer fn_presenca_pode_gerir exigir também fn_pode_ver_tarefa(l.tarefa_id) (create or replace, sem DROP; o ACL se mantém). Assim, exportar, reabrir, encerrar, retirar autorização de imagem e contar passam a seguir a regra única da tarefa restrita. Teste: a coordenação recebe 'presenca:sem_permissao' em lista de tarefa restrita.

Onde entra: Migração (create or replace) — cabe no apply_migration

**C23 — Pulso: respostas de convidado sem custo nem teto permitem ao criador do ciclo burlar a supressão de menos de 5 e isolar as respostas de um colega** (Baixa)

Correção mínima: Em fn_pulso_resultado, e nas funções que seguem a mesma regra (fn_pulso_exportar, 'indices' de fn_pulso_ciclos), aplicar o mínimo de 5 sobre os respondentes cadastrados (perfil_grupo <> 'convidado'), ou tratar 'convidado' como grupo à parte que só aparece com 5 ou mais e nunca completa o total dos demais. Textos livres só com 5 ou mais cadastrados. Como reforço: exigir limite_convidados quando aceita_convidados = true e mostrar ao criador quantas respostas são de convidado. Basta create or replace function, sem DROP nem DELETE (cabe no apply_migration), mantendo revoke ... from public, anon e grant ... to authenticated.

Onde entra: Migração (create or replace) — cabe no apply_migration

**C24 — Qualquer usuário logado baixa a capa (página 1) de produtos de contratos que não enxerga, no bucket acervo-capas** (Baixa)

Correção mínima: ALTER POLICY (sem DROP) em acervo_capas_auth_select com exists em vw_acervo_obras pela 1ª pasta (security invoker, herda contratos_select), e o mesmo filtro na policy acervo_capas_select da tabela. A de storage vai pelo *_sql_editor.sql; a da tabela pode ir em migração comum. publico-capa (service_role) não é afetada.

Onde entra: Policy de storage (ALTER POLICY, sem DROP) ⇒ *_sql_editor.sql, como o projeto já faz com storage.objects; a policy da tabela vai em migração comum

**C25 — Quem tem só o catálogo do Patrimônio lista e baixa as notas fiscais de incorporação que o banco esconde** (Baixa)

Correção mínima: ALTER POLICY patrimonio_docs_ler (sem DROP) separando a NF: em incorporacoes/, fora da subpasta fotos/, exigir fn_pat_pode_ver_valor(); incorporacoes/<id>/fotos/ e bens/ seguem fn_pat_pode_ver(). Atenção: restringir incorporacoes/ inteiro esconderia as fotos de entrada do catálogo. A policy de storage.objects vai num *_sql_editor.sql.

Onde entra: Policy de storage (ALTER POLICY, sem DROP) ⇒ *_sql_editor.sql

**C26 — enviar-email-tarefa: quem só vê a tarefa envia 'Reunião cancelada' (iCalendar CANCEL) e outros avisos de situação falsos aos participantes** (Baixa)

Correção mínima: Na Edge Function, exigir fn_tarefa_pode_editar (cliente do usuário) para os eventos manuais e amarrar o evento ao estado lido com service_role: 'cancelada' só com status 'cancelada'; 'concluida' só 'concluida'; 'revisao' só 'em_revisao'; 'devolvida'/'reaberta' só com registro recente correspondente em tarefa_historico. Alternativa: enfileirar esses eventos em tarefa_email_fila pelos gatilhos de status (sem DROP/DELETE).

Onde entra: Edge Function — sem migração

**C27 — Diagnóstico: a supressão de células com menos de 5 fichas em fn_diag_agregados é contornável por subtração entre recortes, e o tamanho da célula suprimida é devolvido** (Baixa)

Correção mínima: Em fn_diag_agregados (create or replace, mesmo tipo de retorno; sem DROP nem DELETE, cabe no apply_migration), para quem não é gerir nem consultor: (1) anular também n_validos e n_nr da célula suprimida; (2) aplicar supressão complementar dentro de cada grupo-pai (município → comunidades; comunidade → sexos): se só uma irmã for suprimida, suprimir também a menor irmã não suprimida; (3) fixar p_somente_validadas = true; (4) considerar arredondar contagens pequenas. Cobrir em supabase/tests/diagnostico com o caso A = 20 / B = 2.

Onde entra: Migração (create or replace) — cabe no apply_migration

**C28 — Anexo forjado em tarefa_anexos faz a enviar-email-tarefa baixar com service_role e enviar por e-mail arquivo de outra tarefa (inclusive restrita)** (Baixa)

Correção mínima: Sem DROP: criar um gatilho BEFORE INSERT/UPDATE em tarefa_anexos (create or replace) que recuse arquivo_url cuja parte depois de '/tarefas-anexos/' não comece por new.tarefa_id || '/' ou contenha '..'. Na Edge Function, pathAnexo passa a receber o tarefa_id da linha e devolve null se o caminho não começar por ele. Trocar a policy anexo_insert por uma nova exigiria DROP (iria para um *_sql_editor.sql); ALTER POLICY ... WITH CHECK também resolve, sem DROP.

Onde entra: Migração (gatilho ou ALTER POLICY, sem DROP) + Edge Function — cabe no apply_migration

**C29 — A regra de delegação (fn_tarefa_pode_delegar) só vale na criação: quem não pode delegar atribui responsáveis e liga fornecedor, com aviso por e-mail, depois de criar a tarefa** (Baixa)

Correção mínima: Exigir coalesce(fn_tarefa_pode_delegar(atividade), false) em fn_atribuir_participante quando p_usuario_id is distinct from auth.uid(), e em fn_editar_tarefa quando atividade_id, fornecedor_id ou notificar_fornecedor mudam. Cobrir o PATCH direto com um gatilho BEFORE UPDATE OF atividade_id, fornecedor_id, notificar_fornecedor em tarefas, ou revogar o UPDATE direto (ver o candidato do criado_por). Tudo com create or replace, sem DROP.

Onde entra: Migração (create or replace + gatilho) — cabe no apply_migration


## 6. Precisam de validação

São 18 hipóteses com caminho no código que dependem de um fato fora do repositório. Na maioria, a dúvida é a configuração na Supabase ou na Vercel, ou o esquema base. Não têm severidade. O detalhe e o roteiro de conferência de cada uma estão em `NEEDS-VALIDATION.md`.

| Id | Hipótese | O que falta saber |
|---|---|---|
| V01 | /api/sentinel e /api/planet gastam a cota Copernicus/Planet de quem forja Origin/Referer ou usa um domínio fundobrasilonu-plataforma-*.vercel.app de terceiro | Não se vê no repositório se CDSE_CLIENT_ID/CDSE_CLIENT_SECRET e PLANET_API_KEY estão configuradas na Vercel de produção. Sem elas não há custo nem cota consumida. |
| V02 | Contrato informado pelo cliente na entrega decide a permissão sobre produto de outro contrato (inclusive o fornecedor avaliando o próprio produto) | O esquema base de contratos_produtos_entregas (constraints, FK composta, gatilho que preencha/valide contrato_id a partir do produto) não está no repositório; um controle fora dele pode impedir o descasamento e é decisivo. |
| V03 | Galeria pública: a marcação do super_admin não fixa o arquivo; quem altera a entrega troca a URL e o site público passa a servir qualquer objeto de qualquer bucket privado | A policy cpe_all e o GRANT UPDATE de contratos_produtos_entregas vêm do esquema base, fora do repositório; o comando ALL é deduzido do comentário da migração e do uso pela tela. |
| V04 | Mapa público (fn_publico_mapa) mostra pontos de entregas ainda não avaliadas, gravados pelo próprio fornecedor | A tabela produto_pontos_mapa, o comando da policy pontos_mapa_insert e o GRANT INSERT ao authenticated estão no esquema base, fora do repositório; a tela depende deles, mas não estão versionados. |
| V05 | XSS armazenado no mapa do portal público (mesma origem da plataforma) por ponto de entrega gravado por fornecedor | Fatos do esquema base de public.produto_pontos_mapa, que não está versionado: se authenticated tem GRANT INSERT na tabela (a migração 20260727_lgpd_c0_01 registra que o default do Supabase dava todos os privilégios ao anon nela, o que indica o mesmo para… |
| V06 | Bucket tdrs-arquivos sem policies de leitura/escrita no repositório: TDRs e arquivos com SHA-256 registrado podem estar legíveis e sobrescrevíveis por qualquer logado | As policies de storage.objects (SELECT/INSERT/UPDATE) do bucket tdrs-arquivos foram criadas fora do repositório (painel) e não podem ser lidas nesta rodada; sem elas não se sabe se a leitura e a troca são só por bucket_id ou já amarradas ao TDR. |
| V07 | gerar-pdf-relatorio renderiza HTML arbitrário no Browserless com o token do projeto, sem checar o chamador | Não é visível no repositório se gerar-pdf-relatorio está publicada no projeto wfymnmlinonvdqfucjya. |
| V08 | E-mail de entrada vira comentário/anexo em nome de usuário interno ou fornecedor com base só no cabeçalho From: | Se o Gmail da conta fundobrasilonuacre@gmail.com põe na INBOX (e não no spam nem rejeita) mensagem com From forjado depende do DMARC dos domínios dos usuários/fornecedores e do filtro do provedor — não visível no repositório. |
| V09 | sugerir-correcoes-tdr devolve o conteúdo de qualquer objeto do Storage (ou de qualquer URL buscada pelo servidor) apontado em tdrs.arquivo_url | Estado dos dados não observável no repositório: precisa existir TDR sem linha útil em tdr_doc_revisoes e com agente_analises checkpoint 1. |
| V10 | URL de documento de entrega gravada pelo fornecedor faz reset-produto-entregas (service_role) remover arquivo de qualquer bucket | reset-produto-entregas não é chamada por nenhuma tela do repositório; se e quando o super_admin a usa em produção é fato operacional fora do código. |
| V11 | fn_criar_tarefa deixa delegar quando o perfil da sessão é NULL (conta desativada ou suspensa com JWT ainda válido) | Para chegar ao código é preciso um JWT 'authenticated' ainda válido de conta desativada ou suspensa. Isso depende da validade do access token configurada no Auth (jwt_expiry), que não está no repositório. O ban em auth.users (trg_usuario_ban) impede… |
| V12 | Documento do TDR: proposta decidida e comentário resolvido por qualquer usuário quando o TDR não tem elaboradora nem criador (NULL-pass) | O esquema base de tdrs não está no repositório: não se sabe se elaborador_id e criado_por aceitam NULL nem se existem TDRs em elaboração (rascunho/pendente_correcao/ajustes) com os dois vazios. |
| V13 | Usuário logado pode ligar a própria flag deve_trocar_senha e trocar a senha sem informar a senha atual | O predicado de usuarios_update_admin_ou_proprio e eventuais grants por coluna de public.usuarios não estão versionados (esquema base/painel); decidem se a própria pessoa pode gravar deve_trocar_senha. |
| V14 | Coordenação pode reativar conta desativada e tirar a suspensão por inatividade (regra reserva ao super_admin) | A policy de UPDATE de public.usuarios (usuarios_update_admin_ou_proprio) não está versionada; não se sabe se a coordenação pode atualizar a linha de outra pessoa. |
| V15 | Usuário evita a suspensão por inatividade gravando data futura em ultimo_acesso_em | A policy de UPDATE de public.usuarios (usuarios_update_admin_ou_proprio) e eventuais grants por coluna não estão no repositório; o WITH CHECK decide se o próprio usuário pode gravar valor futuro. |
| V16 | Trocar o próprio nome no perfil dá acesso (ver e editar) aos protocolos de viagem de outra pessoa | A policy de UPDATE de public.usuarios (citada como usuarios_update_admin_ou_proprio) e eventuais privilégios por coluna vêm do esquema base e não estão no repositório. O ataque exige que o próprio usuário possa gravar nome_completo, como a tela 'Meu… |
| V17 | Segregação de viagem identifica o participante só por e-mail ou nome idêntico — financeiro ou super_admin viajante pode passar como 'não participante' | O WITH CHECK original das policies de UPDATE de viagem_viajantes (viaj_upd e viagem_viaj_update) não está no repositório: as migrações só alteram o USING. É ele que decide se o financeiro ou super_admin consegue, sozinho, descaracterizar o próprio registro… |
| V18 | Protocolo de viagem chega a 'aprovado' sem a decisão com senha do super_admin (rascunho/solicitado → em_prestacao → aprovado) | A policy viagem_prot_update foi criada fora do repositório; as migrações só alteram o USING. Se a definição original tiver um WITH CHECK restritivo sobre a situação, o caminho pode estar fechado. |

## 7. Descartado

- `presenca-qr-email-usuario-ativo` — Presença: pelo QR, o e-mail digitado de um usuário ativo vira a assinatura dele

É o comportamento documentado pelo dono (e-mail digitado de usuário ativo conta como dele na lista do QR). Fica como sugestão de reforço: não ligar `usuario_id` pelo e-mail digitado e permitir a quem gere anular uma assinatura contestada.

## 8. Reforços sugeridos (não são achados)

Pontos que os caçadores registraram sem fronteira demonstrada, ou com impacto pequeno. Estão agrupados. A lista completa fica em `context/hardening.txt` da rodada.

**Cabeçalhos e publicação**
- `vercel.json` não define `Content-Security-Policy`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options` nem `Referrer-Policy`. A plataforma e o portal público dividem a origem. Uma CSP sem `unsafe-inline` reduziria vários dos XSS acima, mas exigiria tirar os `onclick` inline.
- `.vercelignore` não exclui `CLAUDE.md` (o desenho de todos os controles), `PROGRESSO.md`, os `*.sql` da raiz, `demo-mobile-login.html`, `mockup-revisor.html` e `.mcp.json`. Todos ficam acessíveis por URL. Não há segredo neles, mas facilitam o reconhecimento.
- `pages/publico.html` (redirecionada por 301) ainda é publicada com o mesmo padrão `esc()` em `onclick`. Convém tirá-la do deploy.

**Dependências**
- Scripts de CDN sem SRI.
- SheetJS 0.18.5 (cdnjs) com CVE conhecido, usado ao ler planilha escolhida pelo usuário em Produtos. O próprio CLAUDE.md já pede ExcelJS.
- Edge Functions com `npm:` de versão flutuante (`@supabase/supabase-js@2`, `nodemailer@6`) e sem `deno.lock`.

**Edge Functions e filas**
- Ramos de fila e cron chamáveis com a chave `anon`, sem segredo de cron: `acesso-emails`, `presenca-emails`, `drenar`, `cron-prestacao`, `diag-expurgo`, `cotacao-ptax`, `gmail-watch-renovar`, `calibrar`. Eles só processam o que o banco já decidiu, mas convém exigir um segredo no cabeçalho, como no achado do `cron-tarefas`.
- `receber-email-tarefa` recebe a chave na query string.
- `prestacao-publica`: a ação `expirar` não exige token, e `signed-url` aceita qualquer `ext`.
- `gerar-pdf-relatorio` devolve parte do erro do Browserless.
- `enviar-email-tarefa {acao:'drenar'}` devolve ids ao chamador.
- `redigirDadosPessoais` cobre CPF, CNPJ e e-mail. Não cobre telefone (exceto em `aderencia-produto`), RG nem passaporte.

**Funções de leitura sem checagem de visibilidade** (SECURITY DEFINER executáveis por `authenticated`)
- `fn_tdr_doc_conferir`, `fn_car_analises_resumo_entrega`, `fn_viagem_prestacao_falta`, `fn_viagem_bloqueio_pessoa` (funciona como oráculo por CPF/e-mail), `fn_diag_audios_pendentes`, `fn_auditoria_tratamento`.
- As views `vw_tdr_execucao_direta` e `vw_matriz_contribuicoes`, com dono postgres.
- O padrão de correção é o de sempre: conferir `fn_*_pode_ver` dentro da função.

**Contas suspensas ou desativadas com JWT ainda válido**
- `fn_pode_ver_tarefa`, `fn_pode_avaliar_contrato`, `contratos_select`, as RPCs service_role com `p_usuario_id` e as policies da Auditoria não olham `bloqueado_inatividade_em` (algumas nem `ativo`). Dependem do ban no Auth e valem até o token expirar.
- O bloqueio por tentativas de senha confere primeiro e age depois: tentativas paralelas passam do limite. Sugestão: `pg_advisory_xact_lock`.

**Dados pessoais e retenção**
- No Diagnóstico, arquivos enviados sem linha correspondente nunca entram na fila de expurgo. Uma ficha já retida pode ser reaberta e receber GPS de novo. `diag_area_pedidos.lat/lon` fica fora da retenção.
- `fn_publico_camadas` expõe ao `anon` todas as camadas de `apa_demarcacoes`, sem marcação de "pública".
- Os links de presença não expiram e devolvem telefone, sexo e cor/raça da última assinatura. O link de convidado removido continua valendo.
- `audit_log` guarda cópias não redigidas de beneficiários, fornecedores e viajantes.
- `beneficiarios_select` dá ao técnico com Viagens a identidade de todos os beneficiários.

**Integridade de fluxos**
- O `UPDATE` direto de `tarefas` contorna o motivo de prazo e a trilha.
- `tarefa_tdrs.criado_por` e `tarefa_checklist.criado_por` aceitam qualquer uuid.
- A segregação das cadeias depende de `atividade_responsaveis`, que a própria coordenação edita durante o fluxo. Sugestão: congelar o signatário da etapa no envio.
- `fn_pat_baixa_decidir` não confere o módulo.
- `fn_encp_aprovadores` não exclui o fornecedor vinculado.
- Coexistem três assinaturas de `fn_criar_tarefa`, por causa da ordem de nomes das migrações de 25/09.

**Documentação**
- A tabela de dado pessoal do CLAUDE.md ainda diz que `viaj_sel` é `auth.uid() is not null`. A versão efetiva já usa `fn_viagem_pode`.

## 9. O que está bem feito

- **Senha reconfirmada no servidor** em todas as decisões assinadas (`assinar-remanejamento`, `tdr-fase`, `patrimonio-termo`, `mapa-confirmar`, `conferir-nota-tecnica`, `conta-acesso`), com RPCs só para service_role e bloqueio por tentativas.
- **Assinaturas presas a um hash** do documento ao vivo (`DOCUMENTO_ALTERADO`) e **razões imutáveis** (`orcamento_fontes`, `contrato_encerramentos`, `pat_eventos`, assinaturas e históricos).
- **Revogação do `anon`**: tabelas fechadas por padrão, `fn_publico_*` como única porta, revogação explícita de EXECUTE nas funções novas e conferência periódica.
- **Dados pessoais separados**: dados bancários em tabela própria e auditoria redigida, identificação do Diagnóstico à parte, CPF do CAR mascarado de forma irreversível.
- **Redação de CPF, CNPJ e e-mail antes de mandar texto à Anthropic**, e IA que só propõe (propostas, sugestões e pareceres não gravam decisão).
- **API de dados** com chave guardada só como SHA-256, só agregados, e retirada da chave por link de uso único.

## 10. Cobertura

| Situação da unidade | Quantidade |
|---|---|
| Com candidatos decididos | 25 |
| Cobertas sem achado | 5 |
| Adiadas (sem orçamento para onda 3) | 3 |
| Fora do escopo (código ausente) | 3 |
| **Total** | **36** |

Críticos de cobertura: rodaram o da onda 1 (5 lacunas aceitas, cobertas na onda 2) e o da onda 2 (3 lacunas, adiadas). **O crítico final de limpeza não rodou.** Não há declaração de cobertura limpa.

Arquivos desta rodada: `findings.json` (fonte de verdade dos 48 registros), `FINDINGS-DETAIL.md` e `NEEDS-VALIDATION.md`. O ledger, a arquitetura e os resultados de cada agente ficam fora do repositório, na pasta da rodada.
