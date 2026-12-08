# Detalhe dos achados confirmados — dima-plataforma

Auditoria de segurança de 08/12/2026, commit `93f9916` (branch `claude/gifted-franklin-a3hmyg`). Este arquivo traz o detalhe de todos os achados **confirmados de severidade alta e média**. Os de severidade baixa estão resumidos no `REPORT.md`, com a correção, e completos no `findings.json`.

> "Confirmado" nesta rodada quer dizer: o caminho inteiro está no código versionado (migrações, Edge Functions, front) e foi conferido por verificadores independentes. **Nada foi executado** — nem no Supabase de produção, nem em banco local. Por isso os passos de reprodução descrevem um teste a fazer **em projeto de teste**, e o resultado de cada um começa por "Determinado por leitura do código".

## Índice

- C01 · Alta — Financeiro ou coordenação cria crédito orçamentário arbitrário inserindo 'economia_contratacao' direto em contrato_encerramentos
- C02 · Alta — abrirDoc/urlAssinada navegam para qualquer URL gravada no banco, inclusive javascript:: anexo de tarefa gravado por um observador executa script na sessão de quem o abre
- C03 · Alta — Fornecedor injeta HTML/JS na janela do produto aberta pelo avaliador (XSS armazenado, sem clique)
- C04 · Alta — Link público da prestação grava qualquer URL em relatorio_url/cartoes_embarque_urls: script 'javascript:' roda na sessão de quem abre o relatório na mesa de Viagens
- C05 · Alta — Buckets financeiro-docs, viagens-arquivos e produtos-evidencias legíveis e listáveis por qualquer usuário logado
- C06 · Média — Coordenação desfaz a revogação de módulos feita pelo super_admin designando-se responsável de uma atividade
- C07 · Média — Checagem 'vê o contrato' do CAR roda com o papel dono e libera a lista de imóveis de qualquer entrega a qualquer usuário ativo
- C08 · Média — Avaliador técnico contorna a segregação da conferência gravando despachado_por nulo ou de outra pessoa e aprova sozinho o produto para pagamento
- C09 · Média — Qualquer usuário logado lê CPF/CNPJ, endereço, e-mail e telefone de qualquer fornecedor ligando-o a uma tarefa ou subtarefa própria
- C10 · Média — esc() não escapa aspa simples e é usado dentro de onclick="f('…')" com dados graváveis por outros usuários
- C11 · Média — Qualquer usuário logado grava contribuição já 'confirmada' à Matriz de Resultados em entrega aprovada de qualquer contrato
- C12 · Média — Fornecedor do contrato sobrescreve no bucket entregas-docs a nota técnica do responsável e os arquivos de entregas já aprovadas ou publicadas
- C13 · Média — cron-tarefas: qualquer pessoa com a chave anon pública reenvia, sem limite, o resumo diário de tarefas a todos os responsáveis
- C14 · Média — enviar-email-produto: qualquer usuário logado dispara e-mails de aprovação/pagamento/devolução de qualquer produto e envia à UNESCO os documentos de uma entrega não aprovada
- C15 · Média — Responsável (ou coordenação) troca tarefas.criado_por por UPDATE direto e passa a aprovar a própria entrega e a restringir a tarefa
- C16 · Média — valor_usd e valor_brl do TDR são livres e independentes: coordenação libera saldo já contratado e destrava contrato sem remanejamento
- C17 · Média — enviar-email-viagem não confere quem chama: qualquer portador de JWT (até a chave anon) faz sair à UNESCO 'Protocolo aprovado — providenciar SPDs' com CPF e passaporte de protocolo não aprovado

## C01 — Financeiro ou coordenação cria crédito orçamentário arbitrário inserindo 'economia_contratacao' direto em contrato_encerramentos

`contrato_encerramentos:ce_write:economia_contratacao-insercao-direta-credito-razao`

**Severidade:** Alta (probabilidade média; impacto alta). **Confiança:** média.

- Probabilidade: Exige usuário interno com perfil financeiro (ou coordenação) e módulo Contratos; basta uma requisição REST, sem senha nem cadeia.
- Impacto: Cria crédito orçamentário sem teto em qualquer atividade, contornando o limite da economia, a restrição de perfil de fn_liberar_economia_tdr e a cadeia de remanejamento; destrava contratos sem cobertura e forja autoria e data no razão imutável.
- Confiança: Policy (alterada em migração versionada) e todos os gatilhos estão no repositório; o comando FOR INSERT da ce_write e o grant de INSERT da tabela vêm do esquema base, documentados no stub conferido contra produção e no comentário da rem_09, sem nenhum revoke posterior.

**O que acontece.** A liberação de economia de contratação deveria nascer só por fn_liberar_economia_tdr (super_admin/coordenação com o módulo TDRs, valor limitado a tdrs.valor_brl − Σ contratos do TDR). A policy ce_write de contrato_encerramentos, porém, segue aceitando INSERT direto de super_admin, coordenação e FINANCEIRO com o módulo Contratos (20261127_acessos_d:233), e a trava de 13/10 (fn_trg_encerramento_so_aprovado) só recusa o tipo 'encerramento_contrato'. Uma linha 'economia_contratacao' inserida pelo cliente com contrato_id, atividade_id e valor_liberado_brl à escolha passa por todos os gatilhos de INSERT: fn_trg_encerramento_ptax converte o R$ informado em US$ pela PTAX sem limite, fn_trg_encerramento_razao grava o crédito em orcamento_fontes na atividade escolhida (com criado_por = autorizado_por e criado_em vindos do cliente), fn_trg_orcamento_fontes_valida só confere ajustes/estornos e fn_trg_fonte_cobertura_pos chama fn_cob_reavaliar, que destrava contratos 'aguardando_cobertura' da atividade. O saldo livre (fn_cob_livre, vw_orcamento_atividade, vw_saldo_atividade) sobe e passa a aceitar TDR novo ou remanejamento, sem cadeia de assinaturas, sem TDR contratado e sem o teto da economia. A tela atual não usa mais esse caminho (js/contratos.js e js/tdrs.js só leem a tabela), mas a policy e o grant continuam abertos.

**Causa.** Controle por tipo incompleto: a migração 20261013 fechou a inserção direta só para 'encerramento_contrato' e a 20261127 reescreveu ce_write mantendo financeiro, sem restringir tipo, valor, atividade ou autor; nenhum gatilho confere que a economia corresponde a um TDR contratado nem limita o valor, e fn_trg_encerramento_razao copia autorizado_por e criado_em do registro do cliente para o razão imutável.

**Como deveria ser.** Liberação de economia só por fn_liberar_economia_tdr (super_admin/coordenação com módulo, valor = planejado − firmado do TDR, autoria = auth.uid(), data = now()); inserção direta do cliente em contrato_encerramentos recusada para qualquer tipo.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:233` (policy ce_write em contrato_encerramentos) — WITH CHECK aceita perfil super_admin/coordenacao/financeiro com módulo contratos; nenhuma restrição de tipo, valor, atividade ou autorizado_por.
- **propagation** `supabase/migrations/20261013_encerramento_aprovacao.sql:431` (fn_trg_encerramento_so_aprovado) — Recusa inserção de usuário apenas quando tipo = 'encerramento_contrato'; 'economia_contratacao' passa.
- **propagation** `supabase/migrations/20261003_rem_09_ptax_liberacoes.sql:41` (fn_trg_encerramento_ptax) — valor_liberado_usd = valor_liberado_brl (escolhido pelo cliente) ÷ PTAX; nenhum teto.
- **propagation** `supabase/migrations/20261003_rem_01_razao_fontes.sql:186` (fn_trg_encerramento_razao) — Insere crédito em orcamento_fontes com tipo e atividade da linha e criado_por/criado_em do cliente (linha 188).
- **propagation** `supabase/migrations/20261003_rem_05_cobertura_contrato.sql:534` (fn_trg_fonte_cobertura_pos) — Crédito novo chama fn_cob_reavaliar, que devolve contratos aguardando_cobertura ao status anterior (linha 318).
- **sink** `supabase/migrations/20261003_rem_05_cobertura_contrato.sql:176` (fn_cob_livre / vw_orcamento_atividade) — Saldo livre com sinal inclui o crédito forjado; é o que a trava de TDR (fn_trg_verificar_saldo) e os remanejamentos consultam.

**Evidências**

- `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:167` — fn_liberar_economia_tdr (caminho legítimo) é restrita a super_admin/coordenação com módulo tdrs — financeiro não teria esse poder.
- `supabase/migrations/20261013_encerramento_aprovacao.sql:22` — Comentário da própria migração: só encerramento_contrato passou a nascer pela aprovação; 'economia de contratação segue igual'.
- `supabase/migrations/20261003_rem_09_ptax_liberacoes.sql:7` — Comentário confirma que o cliente inseria direto em contrato_encerramentos (grant de INSERT para authenticated existente); nenhuma migração o revoga.
- `supabase/tests/remanejamento/00_stub_supabase.sql:162` — Stub 'conferido contra produção': ce_write FOR INSERT e default privileges com escrita para authenticated (linha 29).
- `supabase/migrations/20261003_rem_01_razao_fontes.sql:188` — autorizado_por e criado_em do cliente viram criado_por/criado_em do lançamento imutável (afeta autoria e a ordem PEPS).
- `supabase/migrations/20261003_rem_08_painel_excedente.sql:45` — vw_saldo_atividade soma valor_liberado_usd de toda linha ativa como liberado no painel oficial.

**Condições**

- authentication_level: Sessão autenticada de usuário ativo.
- authorization_role: Perfil financeiro, coordenação ou super_admin com o módulo 'contratos' liberado em usuario_permissoes.
- data_state: Existe ao menos um contrato (a FK não passa por RLS) e há PTAX com menos de 7 dias em cotacoes_ptax.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário com perfil financeiro e módulo Contratos, com o próprio JWT e a chave anon pública, chama o PostgREST direto.

1. Num banco local de teste com as migrações e o stub de supabase/tests/remanejamento, criar usuário financeiro ativo com usuario_permissoes modulo='contratos', uma atividade com dotação, um contrato fictício e uma PTAX recente.
2. Autenticar como esse usuário (request.jwt.claim.sub) e executar o INSERT acima.
3. Comparar fn_cob_livre(atividade), vw_orcamento_atividade.saldo_usd e vw_saldo_atividade.saldo_livre_usd antes e depois; conferir em orcamento_fontes (encerramento_id = id inserido) o valor, criado_por e criado_em.

Entradas:

```
POST /rest/v1/contrato_encerramentos {"contrato_id":"<qualquer contrato>","atividade_id":"<atividade alvo>","tipo":"economia_contratacao","valor_liberado_brl":5000000,"motivo":"economia","produtos_afetados":[],"autorizado_por":"<uuid de outra pessoa>","criado_em":"2025-01-02T00:00:00Z"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): o INSERT passa em ce_write e em trg_encerramento_so_aprovado (tipo diferente de encerramento_contrato); trg_encerramento_ptax grava valor_liberado_usd = 5.000.000/PTAX; trg_encerramento_razao cria crédito 'economia_contratacao' desse valor na atividade escolhida, com criado_por = uuid informado e criado_em = 02/01/2025; trg_fonte_cobertura_pos reavalia a fila e o saldo livre da atividade sobe no razão e no painel.

**Correção mínima.** Fechar a inserção direta para todos os tipos: estender fn_trg_encerramento_so_aprovado (create or replace) para recusar também 'economia_contratacao' quando auth.uid() não é nulo e a chave de transação dima.economia = 'rpc' não estiver ligada, e ligar essa chave dentro de fn_liberar_economia_tdr (pg_temp.troca, como na acessos_d); para inserção de usuário, forçar autorizado_por := auth.uid() e criado_em := now(). Em seguida 'alter policy ce_write ... with check (false)' (fn_liberar_economia_tdr e fn_encp_decidir são SECURITY DEFINER). Só create or replace e alter policy, sem DROP/DELETE (cabe em apply_migration). Regressão: financeiro e coordenação recebem erro ao inserir economia_contratacao direto; fn_liberar_economia_tdr e a aprovação do encerramento continuam funcionando.

**Onde entra:** Migração (create or replace + ALTER POLICY) — cabe no apply_migration

Sugestão para `supabase/migrations/2026XXXX_encerramento_economia_so_rpc.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_trg_encerramento_so_aprovado()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if auth.uid() is not null then
    if new.tipo = 'encerramento_contrato' and coalesce(current_setting('dima.encerramento', true), '') <> 'efetivar' then
      raise exception 'ENCERRAMENTO_PEDIDO: o encerramento com saldo não executado é pedido na tela de Contratos e aprovado pelo responsável da atividade.';
    end if;
    if new.tipo = 'economia_contratacao' and coalesce(current_setting('dima.economia', true), '') <> 'rpc' then
      raise exception 'ECONOMIA_RPC: a economia de contratação só é liberada pelo botão Liberar economia do TDR.';
    end if;
    new.autorizado_por := auth.uid();
    new.criado_em := now();
  end if;
  return new;
end $$;
-- + pg_temp.troca em fn_liberar_economia_tdr para executar perform set_config('dima.economia','rpc',true) antes do insert
-- + alter policy ce_write on public.contrato_encerramentos with check (false);
```

---

## C02 — abrirDoc/urlAssinada navegam para qualquer URL gravada no banco, inclusive javascript:: anexo de tarefa gravado por um observador executa script na sessão de quem o abre

`js/config.js:abrirDoc-sem-checagem-de-esquema`

**Severidade:** Alta (probabilidade média; impacto alta). **Confiança:** média.

- Probabilidade: Basta ser observador (ou participante) de uma tarefa para gravar o anexo; o disparo exige que outra pessoa clique para abrir o anexo, o que é rotineiro.
- Impacto: XSS armazenado contra outros usuários: o script roda na origem da plataforma com a sessão Supabase da vítima (criador, coordenação ou super_admin), lendo o que ela vê e agindo por RLS em nome dela.
- Confiança: Grant, policies, função de comentário, ausência de gatilho de formato e o sink estão no repositório; a execução de javascript: no about:blank de mesma origem decorre do padrão HTML (mesma premissa do registro prestacao-publica/finalizar-url-arquivo-nao-validada), mas não foi observada nesta rodada.

**O que acontece.** parseStorageUrl devolve null para uma URL 'javascript:…' e urlAssinada a devolve sem mudança (js/config.js:535). abrirDoc abre antes uma janela com window.open('', '_blank') — um about:blank que, pelo padrão HTML, herda a origem da página que o abriu — e depois faz janela.location.href = url (js/config.js:544-546), sem checar o esquema. A delegação global de [data-arquivo] chama abrirDoc com o valor do atributo. O caminho completo está no repositório pelas tarefas: quem vê a tarefa (inclusive observador) comenta por fn_comentar_tarefa, que só exige fn_pode_ver_tarefa, e com o comentario_id devolvido insere em tarefa_anexos (policy anexo_insert e grant insert versionados) um arquivo_url livre, por exemplo 'javascript:…'. Nenhum gatilho confere o formato (trg_tarefa_anexo_coerente só confere tarefa/comentário/subtarefa). O anexo aparece como <a href="#" data-arquivo="${esc(a.arquivo_url)}"> no comentário (js/tarefas.js:621/755) e na aba Anexos (js/tarefas.js:774) para todos que veem a tarefa; esc não altera 'javascript:'. Quando o criador, um participante ou a coordenação clica no anexo para abri-lo, a navegação javascript: iniciada por documento da mesma origem roda o script na origem da plataforma, com acesso ao localStorage (sessão Supabase) e ao opener. Não há CSP (vercel.json só define Cache-Control). Variantes pela mesma causa: entrega_documentos.arquivo_url gravado pelo fornecedor (ed_ins) e aberto por data-arquivo em js/contratos.js:1347 e por abrirArquivo→abrirDoc em Produtos; tdrs.arquivo_url aberto por abrirArquivoTDR (js/atividades.js:503-515), cuja checagem includes('drive.google.com') é contornável com 'javascript:…//drive.google.com' e leva a window.open(url,'_blank'); e relatorio_url/cartoes da prestação de contas (registro prestacao-publica/finalizar-url-arquivo-nao-validada). Os href com target=_blank rel=noopener montados com dados da tarefa (js/tarefas.js:1060, 1066) e do TDR (js/tdrs.js:654) também não filtram o esquema, mas ali a execução varia conforme o navegador e não entra no impacto demonstrado.

**Causa.** Não há política de esquema (só http/https ou caminho de storage do projeto) em parseStorageUrl/urlAssinada/abrirDoc (js/config.js:523-548): qualquer valor que não seja URL de storage é devolvido como está e atribuído a location.href de uma janela de mesma origem. As policies de escrita (anexo_insert, anexo_insert_subtarefa) aceitam qualquer texto em tarefa_anexos.arquivo_url e nenhum gatilho confere o formato.

**Como deveria ser.** Arquivo de bucket privado só abre por URL assinada do storage do projeto; qualquer outro valor só abre se for http(s) seguro (padrão urlSegura). URL com esquema javascript:, data: ou vbscript: vinda do banco nunca é navegada nem posta em href.

**Caminho no código**

- **entrypoint** `supabase/migrations/20260925_tarefas_subtarefas_anexos.sql:61` (policy anexo_insert) — Autor de um comentário da tarefa (qualquer pessoa que a veja) insere tarefa_anexos com enviado_por = auth.uid(), o próprio comentario_id e arquivo_url arbitrário.
- **propagation** `supabase/migrations/20260919_tarefas_fase2.sql:97` (grant) — grant select, insert, delete on tarefa_anexos to authenticated.
- **propagation** `supabase/migrations/20261125_tarefas_email_subtarefa_avisos.sql:52` (fn_comentar_tarefa) — Só exige fn_pode_ver_tarefa: o observador comenta e recebe o comentario_id exigido pela policy.
- **propagation** `js/tarefas.js:621` (chipsAnexos) — <a href="#" data-arquivo="${esc(a.arquivo_url)}">: esc não altera 'javascript:'; os chips aparecem nos comentários (linha 755) e a aba Anexos usa o mesmo padrão (linha 774), para todos que veem a tarefa.
- **propagation** `js/config.js:568` (delegação global de [data-arquivo]) — O clique chama abrirDoc(el.dataset.arquivo), de forma síncrona (com ativação do usuário).
- **propagation** `js/config.js:535` (urlAssinada) — parseStorageUrl('javascript:…') devolve null (o caminho não casa com /storage/v1/object/…) e a função devolve a URL original.
- **sink** `js/config.js:546` (abrirDoc) — janela.location.href = 'javascript:…' numa janela aberta por window.open('', '_blank') na linha 544 (about:blank com a origem da plataforma): o script roda nessa origem.

**Evidências**

- `js/config.js:542` — abrirDoc abre about:blank antes do await e navega para o valor devolvido por urlAssinada sem checar esquema; o fallback window.open(assinada, '_blank') também não checa.
- `js/config.js:523` — parseStorageUrl só reconhece URLs de storage; tudo o mais passa direto por urlAssinada.
- `supabase/migrations/20260925_tarefas_subtarefas_anexos.sql:41` — fn_tarefa_anexo_coerente confere só se comentário/subtarefa são da tarefa; nada sobre o formato de arquivo_url.
- `supabase/migrations/20260919_tarefas_fase2.sql:86` — anexo_select: o anexo é legível por todos que veem a tarefa (fn_pode_ver_tarefa).
- `js/contratos.js:1347` — Variante: data-arquivo com entrega_documentos.arquivo_url, gravável pelo fornecedor na própria entrega pendente (policy ed_ins).
- `js/atividades.js:507` — Variante: isDrive = url.includes('drive.google.com') → window.open(url,'_blank'); senão abrirDoc(url); nenhum dos ramos checa esquema.
- `vercel.json:14` — Os cabeçalhos só definem Cache-Control; não há Content-Security-Policy.

**Condições**

- authentication_level: Atacante logado que vê a tarefa (participante ou observador) ou é responsável de uma subtarefa (policy anexo_insert_subtarefa).
- user_interaction: A vítima (criador, outro participante, coordenação ou super_admin que veja a tarefa) clica no anexo para abri-lo, ação rotineira.
- environmental_dependency: Navegador que segue o padrão HTML: about:blank aberto por window.open sem noopener herda a origem de quem abriu, e navegação javascript: iniciada por documento de mesma origem é executada. Sem CSP na implantação versionada.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Observador de uma tarefa, usando a própria sessão contra o PostgREST.

1. Num projeto Supabase de teste local com as migrações e dados fictícios, criar uma tarefa e incluir um usuário de teste como observador.
2. Com a sessão do observador, enviar os dois pedidos acima (não enviados nesta rodada).
3. Servir pages/tarefas.html numa origem local, entrar como o criador da tarefa, abrir a tarefa e clicar no anexo 'ata.pdf' do comentário (ou na aba Anexos).
4. Observar, na aba nova, o alerta com o domínio da plataforma e as chaves do localStorage (inclui a da sessão Supabase).

Entradas:

```
POST /rest/v1/rpc/fn_comentar_tarefa {"p_tarefa_id":"<tarefa>","p_corpo":"segue a ata"}
POST /rest/v1/tarefa_anexos {"tarefa_id":"<tarefa>","comentario_id":"<id devolvido>","enviado_por":"<seu uid>","arquivo_nome":"ata.pdf","arquivo_url":"javascript:alert(document.domain+' '+Object.keys(localStorage).join(','))"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): a policy anexo_insert e o grant aceitam a linha com arquivo_url 'javascript:…', e nenhum gatilho a recusa. O chip do anexo leva o valor em data-arquivo; o clique chama abrirDoc, que abre um about:blank da mesma origem, recebe o valor intacto de urlAssinada e o atribui a location.href. Pelo padrão HTML (navegação javascript: iniciada por documento de mesma origem), o script roda na origem da plataforma, na sessão de quem clicou.

**Correção mínima.** No front, uma checagem única em abrirDoc (e em assinarImagens/urlAssinada para href): só navegar para http(s) — URL assinada do storage ou endereço aprovado por urlSegura —, fechar a janela e avisar nos demais casos; aplicar urlSegura também em todo href montado com URL do banco (js/tarefas.js:1060 e 1066, js/tdrs.js:654) e no ramo Drive de abrirArquivoTDR (js/atividades.js:507). Opcional no banco, sem DROP/DELETE (CREATE OR REPLACE FUNCTION + create or replace trigger, cabe em apply_migration): exigir em tarefa_anexos.arquivo_url (e entrega_documentos.arquivo_url) o formato de URL de storage do bucket esperado.

**Onde entra:** Front (js/config.js, tarefas.js, tdrs.js, atividades.js); opcional gatilho de formato no banco — cabe no apply_migration

Sugestão para `js/config.js` (rascunho, conferir antes de aplicar):

```js
async function abrirDoc(url, expiraEm = 3600) {
  if (!url) { toast('Arquivo não disponível.', 'warning'); return; }
  const janela = window.open('', '_blank');
  const assinada = await urlAssinada(url, expiraEm);
  if (!/^https?:\/\//i.test(String(assinada))) { if (janela) janela.close(); toast('Endereço de arquivo inválido.', 'error'); return; }
  if (janela && !janela.closed) janela.location.href = assinada;
  else window.open(assinada, '_blank', 'noopener');
}
```

---

## C03 — Fornecedor injeta HTML/JS na janela do produto aberta pelo avaliador (XSS armazenado, sem clique)

`js/produtos.js:entrega-fornecedor-html-sem-escape`

**Severidade:** Alta (probabilidade média; impacto alta). **Confiança:** alta.

- Probabilidade: Exige conta de fornecedor vinculada (papel externo previsto), mas o disparo é automático quando o avaliador abre o produto, e o campo SEI aceita o payload pela própria tela.
- Impacto: XSS armazenado contra responsável, coordenação ou super_admin: com a sessão da vítima, o script lê o que ela vê e age por RLS em nome dela. A sessão fica no localStorage da origem.
- Confiança: Policy, ausência de gatilho de formato, montagem do HTML e o innerHTML estão no repositório. Que <img onerror> inserido por innerHTML executa e que " fecha o atributo são comportamentos fixados pela especificação HTML.

**O que acontece.** O usuário vinculado ao fornecedor do contrato (fornecedor_usuarios) cria a própria entrega pendente (policy cpe_fornecedor) e grava livremente numero_sei_subprocesso, arquivo_nome/arquivo_url, fotos_urls/fotos_nomes, e insere entrega_documentos.arquivo_url (policy ed_ins). Isso vale até pela própria tela: o campo f-sei-sub é texto livre gravado sem validação (js/produtos.js:1836-1845). Ao abrir o produto, abrirModal monta o histórico de entregas, que aparece sempre que há entrega e para qualquer pessoa que veja o produto. Ali, linkSEI(e.numero_sei_subprocesso) concatena o número sem escape como texto do <a> (js/config.js:360-366). Além disso, e.arquivo_url entra cru dentro de onclick="…abrirArquivo('…')" (js/produtos.js:717). O HTML vai a mp-body.innerHTML (js/produtos.js:1123). Um <img src=x onerror=…> no número SEI, ou uma " seguida de ><img …> na URL, executa sem clique na origem da plataforma, com a sessão Supabase da vítima (responsável/substituto da atividade, coordenação ou super_admin). Nas linhas 767, 960, 1233, 1240 e 1272 só ' é trocado por \', sem escapar ". São variantes da mesma causa.

**Causa.** Campos da entrega concatenados em HTML sem esc(): linkSEI não escapa o número, e os onclick de abrirArquivo/abrirLightbox montam string JS com a URL crua ou só com ' trocado. A policy cpe_fornecedor (with check só criado_por, situação e fn_pode_registrar_entrega) e a ed_ins deixam o fornecedor gravar esses campos sem nenhuma restrição de formato. Nenhum gatilho de contratos_produtos_entregas confere numero_sei_subprocesso nem arquivo_url, e a trava de evidência só vale para em_analise/aprovada.

**Como deveria ser.** Todo texto ou URL da entrega vindo do banco passa por esc() no contexto HTML e, em ação de clique, vai em data-arquivo/data-* lido pela delegação global, sem montar código JS. Assim, nada que o fornecedor grave vira marcação ou script na sessão de quem avalia.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:204` (policy cpe_fornecedor) — O fornecedor (criado_por = auth.uid(), fn_pode_registrar_entrega) insere ou atualiza a própria entrega pendente com qualquer valor em numero_sei_subprocesso, arquivo_url, arquivo_nome e fotos_*.
- **propagation** `js/produtos.js:1836` (registro da entrega) — A própria tela grava o texto livre de f-sei-sub em numero_sei_subprocesso (insert na linha 1839).
- **propagation** `js/produtos.js:610` (abrirModal) — O avaliador abre o produto: a consulta traz contratos_produtos_entregas(*) e o histórico é montado sempre que há entrega (linha 696), antes do ramo soLeitura.
- **propagation** `js/produtos.js:715` (abrirModal / histórico) — linkSEI(e.numero_sei_subprocesso).
- **propagation** `js/config.js:365` (linkSEI) — + num + é concatenado sem esc no texto do <a>.
- **propagation** `js/produtos.js:717` (abrirModal / histórico) — onclick="…abrirArquivo(\''+e.arquivo_url+'\')" sem escape: uma " fecha o atributo.
- **sink** `js/produtos.js:1123` (abrirModal) — document.getElementById('mp-body').innerHTML = html: o <img onerror> injetado executa sem clique.

**Evidências**

- `js/config.js:360` — linkSEI: '…' + num + '&nbsp;<span…' — o texto do link não passa por esc (o href usa encodeURIComponent).
- `js/produtos.js:717` — abrirArquivo(\''+e.arquivo_url+'\') dentro de onclick="…", sem esc nem troca de ".
- `js/produtos.js:1240` — e.arquivo_url.replace(/'/g,"\\'") dentro de onclick="…": não escapa " (idem 1233 com entrega_documentos, 1272, 767 e 960).
- `supabase/migrations/20261026_produto_entrega_fornecedor.sql:168` — fn_pode_registrar_entrega inclui o fornecedor do contrato com conta ativa.
- `supabase/migrations/20261026_produto_entrega_fornecedor.sql:245` — ed_ins: o fornecedor insere entrega_documentos com arquivo_url livre na própria entrega pendente.
- `supabase/migrations/20260708_evidencia_entrega_produtos.sql:35` — A trava de evidência só roda quando situacao in ('em_analise','aprovada'); a entrega pendente entra sem checagem.
- `vercel.json:14` — Os cabeçalhos não definem Content-Security-Policy: nada bloqueia script inline.

**Condições**

- authentication_level: Atacante logado com conta ativa vinculada (fornecedor_usuarios, feito pelo super_admin) ao fornecedor de um contrato com produto pendente/devolvido/entrega_parcial.
- user_interaction: A vítima (responsável/substituto da atividade do contrato, coordenação ou super_admin) só precisa abrir o produto em Produtos Entregues, que é o fluxo normal de avaliação.
- data_state: Existe ao menos uma entrega do produto gravada pelo fornecedor; a pendente já basta para o histórico.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário vinculado ao fornecedor do contrato, usando a própria sessão pela tela de registro ou direto contra o PostgREST.

1. Num projeto de teste com dados fictícios, vincular um usuário de teste a um fornecedor (fn_fornecedor_vincular_usuario) que tenha contrato com produto pendente.
2. Com a sessão desse usuário, enviar o POST acima (não enviado nesta rodada) ou digitar o payload no campo SEI do subprocesso ao registrar a entrega.
3. Entrar como responsável da atividade do contrato e abrir o produto em pages/produtos.html.

Entradas:

```
POST /rest/v1/contratos_produtos_entregas {"produto_id":"<produto do seu contrato>","contrato_id":"<contrato>","numero_entrega":1,"situacao":"pendente","criado_por":"<seu uid>","numero_sei_subprocesso":"<img src=x onerror=alert(document.domain)>","arquivo_nome":"relatorio.pdf","arquivo_url":"x\"><img src=x onerror=alert(1)>"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): a linha passa na policy cpe_fornecedor, e nenhum gatilho a recusa no estado pendente. Ao abrir o produto, abrirModal monta o histórico com linkSEI(numero) cru e com o onclick que contém arquivo_url cru, e atribui o resultado a mp-body.innerHTML. Pela análise de HTML, o <img src=x onerror> vira elemento e o handler roda na origem da plataforma, na sessão do avaliador. Não há CSP.

**Correção mínima.** No front, escapar tudo com esc(). Em linkSEI, usar esc(num) no texto. Trocar os onclick="abrirArquivo('…')" e abrirLightbox('…') por <a href="#" data-arquivo="${esc(url)}"> (delegação global já existente) e data-* com listener para as fotos, sem montar string JS. Opcional no banco, por migração sem DROP/DELETE (CREATE OR REPLACE de função + trigger): exigir formato de URL de storage em contratos_produtos_entregas.arquivo_url/fotos_urls e entrega_documentos.arquivo_url, e só dígitos e pontuação SEI em numero_sei_subprocesso.

**Onde entra:** Front (js/produtos.js); opcional gatilho de formato no banco — cabe no apply_migration

Sugestão para `js/config.js` (rascunho, conferir antes de aplicar):

```js
function linkSEI(num) {
  if (!num) return '—';
  return '<a href="' + SEI_BASE_URL + encodeURIComponent(num) + '" target="_blank" rel="noopener" style="…">' + esc(num) + '&nbsp;<span style="font-size:10px">↗</span></a>';
}
```

Sugestão para `js/produtos.js` (rascunho, conferir antes de aplicar):

```js
(e.arquivo_url?'<a href="#" class="btn-xs" data-arquivo="'+esc(e.arquivo_url)+'">Abrir</a>':'')  // idem 1233, 1240, 1272; fotos (767, 960): data-url/data-nome escapados + listener
```

---

## C04 — Link público da prestação grava qualquer URL em relatorio_url/cartoes_embarque_urls: script 'javascript:' roda na sessão de quem abre o relatório na mesa de Viagens

`prestacao-publica/finalizar-url-arquivo-nao-validada`

**Severidade:** Alta (probabilidade média; impacto alta). **Confiança:** média.

- Probabilidade: Basta um token de prestação (pessoa externa sem conta, ou qualquer criador de protocolo pela emissão sem autorização) e o clique rotineiro de quem valida a prestação.
- Impacto: O script armazenado executa na origem da plataforma, na sessão de super_admin/coordenação/financeiro, com acesso ao token Supabase e às ações desses perfis.
- Confiança: Toda a cadeia de dados e a ausência de controles estão no código; a execução do javascript: na janela about:blank da mesma origem é comportamento padrão do navegador, mas não foi observada nesta rodada.

**O que acontece.** A ação finalizar da Edge Function prestacao-publica grava relatorio_url e cartoes_embarque_urls com o valor que vem no corpo. A única credencial é o token de prestação (não precisa de conta), e não há conferência de esquema, bucket ou pasta. O gatilho trg_viagem_prest_arquivos só barra protocolo encerrado e, no primeiro envio (relatorio_url antigo NULL), devolve a linha sem olhar a URL. A conferência fn_viagem_prest_arquivo_ok existe, mas só o caminho logado (fn_viagem_prestacao_trocar) a usa. Na mesa de Viagens, o botão 'Abrir' do relatório (renderPrestacaoViajante e prestJaRelatorioHtml) põe o valor em data-arquivo. A delegação global de js/config.js chama abrirDoc, que abre about:blank da mesma origem (window.open('', '_blank')), pede urlAssinada (que devolve sem checagem qualquer URL que não seja de storage) e faz janela.location.href = valor. Com relatorio_url = 'javascript:…', a navegação para javascript: num documento da mesma origem executa o script na origem da plataforma. É ali que fica a sessão Supabase (localStorage) do super_admin, da coordenação ou do financeiro que clicou. O mesmo vale para cartão terminado em '.pdf' (abrirCartao → abrirDoc). Não há CSP (vercel.json só define Cache-Control). O token chega ao viajante, pessoa sem conta, pelo fluxo normal. Além disso, enviar-email-viagem emite token para o evento 'em_prestacao' em qualquer situação e sem conferir quem chama, então o criador de um protocolo que se cadastre como viajante também obtém um. Variantes de menor impacto pela mesma causa: uma URL http(s) externa vira phishing no botão 'Abrir'; uma URL de outro bucket privado faz notificar-unesco-conclusao (refStorage aceita qualquer bucket) baixar o objeto com service_role e anexá-lo ao e-mail à UNESCO, ou gerar para ele um link assinado de 7 dias.

**Causa.** supabase/functions/prestacao-publica/index.ts (finalizar, linhas 120-152) confia nas URLs do corpo e grava com service_role sem aplicar a regra de fn_viagem_prest_arquivo_ok (bucket viagens-arquivos, pasta viagens/<protocolo>/viajante-<id>/, extensão). O gatilho aceita qualquer valor vindo de service_role. E o front (urlAssinada/abrirDoc em js/config.js) navega para qualquer URL que não seja de storage, inclusive com esquema javascript:.

**Como deveria ser.** O link público só registra arquivos enviados pela URL assinada de upload que ele mesmo gerou: objeto do bucket viagens-arquivos dentro de viagens/<protocolo>/viajante-<id>/, PDF para o relatório e PDF/JPEG/PNG para cartões. O front só abre endereços http(s) (link assinado de storage ou URL segura), nunca javascript:/data:.

**Caminho no código**

- **entrypoint** `supabase/functions/prestacao-publica/index.ts:116` (POST ?action=finalizar) — Corpo com token, relatorio_url, relatorio_nome e cartoes_urls vindo de quem tem o link (sem login; a chave anon pública também basta se verify_jwt estiver ligado).
- **propagation** `supabase/functions/prestacao-publica/index.ts:124` (validarToken) — Só confere que o token existe e não expirou; devolve viajante_id/protocolo_id.
- **propagation** `supabase/functions/prestacao-publica/index.ts:142` (finalizar) — updates.relatorio_url = relatorio_url (e cartoes_embarque_urls += cartoes_urls na linha 148), gravados com service_role na linha 152 sem validação.
- **propagation** `supabase/migrations/20261216_viagem_prestacao_troca.sql:114` (fn_trg_viagem_prest_arquivos) — No primeiro envio (sem troca nem remoção) devolve new sem olhar a URL; numa troca, o ramo service_role (linha 123) só registra 'link_publico'.
- **propagation** `js/viagens.js:2445` (renderPrestacaoViajante) — Botão 'Abrir' com data-arquivo="${esc(v.relatorio_url)}"; esc só escapa HTML, então o valor 'javascript:…' segue intacto. Também em :2630 e no cartão .pdf (abrirCartao, :2418-2421).
- **propagation** `js/config.js:568` (delegação global de [data-arquivo]) — O clique chama abrirDoc(el.dataset.arquivo).
- **propagation** `js/config.js:535` (urlAssinada) — parseStorageUrl falha para 'javascript:…' e a função devolve a URL original sem checar o esquema.
- **sink** `js/config.js:546` (abrirDoc) — A janela (about:blank aberto por window.open na linha 544, mesma origem) recebe location.href = 'javascript:…': o script roda na origem da plataforma com acesso ao localStorage da sessão de quem clicou.

**Evidências**

- `supabase/functions/prestacao-publica/index.ts:146` — cartoes_embarque_urls concatenado com cartoes_urls do corpo, sem filtro.
- `supabase/migrations/20261216_viagem_prestacao_troca.sql:157` — fn_viagem_prest_arquivo_ok descreve a regra esperada (pasta do viajante, extensão, objeto em storage.objects), mas não é chamada pelo link público nem pelo gatilho.
- `supabase/migrations/20261216_viagem_prestacao_troca.sql:100` — O gatilho só recusa protocolo realizado/não realizado/cancelado/rejeitado; protocolo aprovado ou em_prestacao aceita o valor.
- `js/config.js:544` — window.open('', '_blank') abre um about:blank que herda a origem; não há teste de http(s) antes da navegação.
- `vercel.json:14` — O bloco headers só define Cache-Control; não há Content-Security-Policy que bloqueie navegação javascript:.
- `supabase/functions/enviar-email-viagem/index.ts:509` — Emite token de prestação para o evento 'em_prestacao' sem conferir quem chama nem a situação do protocolo; o link vai ao e-mail do viajante, definido pelo criador do protocolo.
- `supabase/functions/notificar-unesco-conclusao/index.ts:77` — Variante: refStorage aceita qualquer bucket da URL gravada, e baixar (linha 92) usa service_role para anexar ao e-mail da UNESCO.

**Condições**

- authentication_level: O atacante só precisa de um token de prestação válido: viajante sem conta que recebeu o link, ou criador de protocolo que se cadastra como viajante e dispara enviar-email-viagem 'em_prestacao'.
- data_state: O protocolo do viajante ainda não foi validado (aprovado ou em_prestacao), e o token não foi usado nem expirou.
- user_interaction: Um super_admin, coordenação ou financeiro clica em 'Abrir' no relatório (ou num cartão .pdf) do viajante — ação rotineira de quem valida a prestação.
- environmental_dependency: Navegador que executa a navegação javascript: num documento da mesma origem iniciada pela própria origem (comportamento padrão do HTML); sem CSP na implantação versionada.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Viajante (sem conta) com o link de prestação de contas recebido por e-mail, ou usuário que cria um protocolo e se põe como viajante.

1. Num projeto Supabase de teste com as migrações e dados fictícios, criar um protocolo em 'em_prestacao' com um viajante e uma linha válida em prestacao_tokens.
2. Enviar o primeiro payload e conferir que viagem_viajantes.relatorio_url ficou com 'javascript:…' (o gatilho aceita).
3. Servir pages/viagens.html numa origem local, entrar como super_admin fictício, abrir o protocolo e clicar em 'Abrir' no quadro 'Prestação de contas' do viajante.
4. Observar o alerta com o domínio da plataforma e as chaves do localStorage (inclui a da sessão Supabase). Repetir com o cartão terminado em .pdf.

Entradas:

```
POST /functions/v1/prestacao-publica?action=finalizar  Content-Type: application/json  {"token":"<token de prestação>","relatorio_url":"javascript:alert(document.domain+' '+Object.keys(localStorage).join(','))","relatorio_nome":"relatorio.pdf"}
POST /functions/v1/prestacao-publica?action=finalizar  Content-Type: application/json  {"token":"<outro token>","cartoes_urls":["javascript:alert(document.domain)//cartao.pdf"]}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): finalizar grava o valor do corpo sem validação, o gatilho o aceita no primeiro envio e o botão 'Abrir' passa o valor para abrirDoc. urlAssinada o devolve intacto e abrirDoc atribui 'javascript:…' ao location.href de um about:blank da mesma origem, o que pelo padrão HTML executa o script na origem da plataforma, na sessão de quem clicou.

**Correção mínima.** Na Edge Function prestacao-publica (finalizar), aceitar só URLs do bucket viagens-arquivos dentro de viagens/<protocolo>/viajante-<id>/ e com a extensão certa (mesma regra de fn_viagem_prest_arquivo_ok). O ideal é o cliente mandar o 'path' devolvido por signed-url e o servidor montar a URL. Limitar também a quantidade de cartões e recusar o resto. No front, abrirDoc/urlAssinada só navegam para http(s) (padrão urlSegura) e recusam javascript:/data:. Opcional: no gatilho trg_viagem_prest_arquivos, chamar fn_viagem_prest_arquivo_ok também no ramo service_role e no primeiro envio (CREATE OR REPLACE FUNCTION, sem DROP/DELETE, cabe em apply_migration). Restringir também refStorage de notificar-unesco-conclusao ao bucket viagens-arquivos.

**Onde entra:** Edge Function prestacao-publica + front (abrirDoc); opcional gatilho — cabe no apply_migration

Sugestão para `supabase/functions/prestacao-publica/index.ts` (rascunho, conferir antes de aplicar):

```ts
const prefixo = `viagens/${tk.protocolo_id}/viajante-${tk.viajante_id}/`
const caminhoOk = (u: unknown, ext: RegExp) => {
  const m = String(u || '').match(/\/storage\/v1\/object\/public\/viagens-arquivos\/([^?#]+)$/)
  if (!m || !String(u).startsWith(Deno.env.get('SUPABASE_URL')!)) return false
  const p = decodeURIComponent(m[1])
  return p.startsWith(prefixo) && !p.includes('..') && ext.test(p.toLowerCase())
}
if (relatorio_url && !caminhoOk(relatorio_url, /\.pdf$/)) return erro('Relatório inválido. Envie de novo.')
if (cartoes_urls != null && (!Array.isArray(cartoes_urls) || cartoes_urls.length > 6
    || !cartoes_urls.every((u: unknown) => caminhoOk(u, /\.(pdf|jpe?g|png)$/)))) return erro('Cartão de embarque inválido. Envie de novo.')
```

Sugestão para `js/config.js` (rascunho, conferir antes de aplicar):

```js
async function abrirDoc(url, expiraEm = 3600) {
  if (!url) { toast('Arquivo não disponível.', 'warning'); return; }
  const janela = window.open('', '_blank');
  const assinada = await urlAssinada(url, expiraEm);
  if (!/^https?:\/\//i.test(String(assinada))) { if (janela) janela.close(); toast('Endereço de arquivo inválido.', 'error'); return; }
  if (janela && !janela.closed) janela.location.href = assinada;
  else window.open(assinada, '_blank', 'noopener');
}
```

---

## C05 — Buckets financeiro-docs, viagens-arquivos e produtos-evidencias legíveis e listáveis por qualquer usuário logado

`storage-select-autenticado-buckets-pessoais`

**Severidade:** Alta (probabilidade alta; impacto alta). **Confiança:** alta.

- Probabilidade: Basta uma chamada da API de Storage com qualquer JWT; a listagem dispensa conhecer os caminhos.
- Impacto: Leitura entre vínculos de comprovantes bancários, NFs, cartões de embarque, bilhetes e relatórios de viagem com nome, CPF e dados bancários de viajantes, beneficiários e fornecedores, inclusive por usuários externos (fornecedores vinculados, consultores).
- Confiança: As três policies estão em migração comum e nunca foram removidas (busca em todas as migrações e *_sql_editor.sql), enquanto as irmãs foram corrigidas; o comportamento da API de Storage segue as policies de storage.objects.

**O que acontece.** A migração que fechou os buckets (20260727_lgpd_c1_01) criou policies de SELECT em storage.objects só por bucket_id, TO authenticated. As policies irmãs de contratos-docs e entregas-docs foram removidas depois e trocadas por regras por caminho. Já financeiro_docs_auth_select, produtos_evid_auth_select e viagens_arquivos_auth_select nunca foram removidas nem estreitadas em nenhuma migração ou *_sql_editor.sql. As únicas policies posteriores nesses buckets são as restritivas de DELETE em viagens-arquivos/devolucoes/ e comprovantes/. Assim, qualquer conta ativa — inclusive consultor_externo, visualizador e usuário vinculado a fornecedor — lista os objetos desses buckets pela API de Storage e os baixa ou assina. Entram aí comprovantes bancários e NFs (financeiro-docs/comprovante-<lancamento>.<ext>), cartões de embarque e relatórios de viagem (viagens-arquivos/viagens/<protocolo>/viajante-<id>/…), bilhetes e comprovantes de diárias (comprovantes/<protocolo>/…), comprovantes de devolução (devolucoes/<protocolo>/…) e evidências de produtos. Tudo isso ignora as RLS de execucao_financeira, viagem_* e contratos.

**Causa.** As policies permissivas de leitura de storage.objects olham só o bucket (bucket_id = '<bucket>'), em 20260727_lgpd_c1_01_buckets_privados.sql:51, 57 e 60. Não amarram o caminho ao registro dono nem à RLS da tabela de origem, e nenhuma migração posterior as removeu ou restringiu.

**Como deveria ser.** O CLAUDE.md classifica os três buckets como privados com dado pessoal (cartões com nome/CPF/itinerário, comprovantes bancários). A leitura deveria seguir quem vê o lançamento (execucao_financeira), o protocolo (fn_viagem_pode) ou o produto, como já foi feito para contratos-docs (fn_contrato_id_do_path) e entregas-docs (fn_produto_id_do_path).

**Caminho no código**

- **entrypoint** `supabase/migrations/20260727_lgpd_c1_01_buckets_privados.sql:60` (policy viagens_arquivos_auth_select) — FOR SELECT TO authenticated USING (bucket_id = 'viagens-arquivos'): o JWT de qualquer usuário logado lista e lê qualquer objeto do bucket.
- **propagation** `supabase/migrations/20260727_lgpd_c1_01_buckets_privados.sql:51` (policy financeiro_docs_auth_select) — Mesma regra, só por bucket_id, para financeiro-docs (comprovantes e NFs).
- **propagation** `supabase/migrations/20260727_lgpd_c1_01_buckets_privados.sql:57` (policy produtos_evid_auth_select) — Mesma regra, só por bucket_id, para produtos-evidencias.
- **sink** `js/viagens.js:3252` (envio da prestação de contas) — Cartões de embarque gravados em viagens/<protocolo>/viajante-<id>/embarque-…, que qualquer logado alcança pela listagem e pela assinatura do bucket.

**Evidências**

- `supabase/migrations/20261012_contratos_docs_storage_sql_editor.sql:25` — A irmã contratos_docs_auth_select foi removida e trocada por regra por caminho (contratos_docs_ler); as três restantes não.
- `supabase/migrations/20261026_produto_entrega_fornecedor_sql_editor.sql:23` — entregas_docs_auth_select também foi removida e trocada por entregas_docs_ler, o que mostra a regra pretendida.
- `supabase/migrations/20261120_viagem_devolucoes_sql_editor.sql:8` — As únicas policies posteriores em viagens-arquivos são restritivas de DELETE e não restringem SELECT.
- `js/financeiro.js:1033` — Comprovante gravado como comprovante-<lancamento_id>.<ext> na raiz de financeiro-docs (nome previsível e listável).
- `js/viagens.js:2080` — Comprovantes da emissão (bilhetes, diárias) em comprovantes/<protocolo>/<uuid>.<ext> em viagens-arquivos.

**Condições**

- authentication_level: Qualquer conta ativa com JWT válido (conta desativada é banida no Auth).
- data_state: Objetos já enviados aos buckets pelas telas de Financeiro, Viagens e Produtos.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário logado sem o módulo Financeiro/Viagens/Produtos e sem vínculo com os registros (ex.: consultor_externo, visualizador ou usuário vinculado a um fornecedor), chamando a API de Storage com a chave anon pública e o próprio JWT.

1. Num projeto Supabase de teste local com as migrações aplicadas, enviar arquivos fictícios aos três buckets nos caminhos usados pela tela (comprovante-<uuid>.pdf, viagens/<uuid>/viajante-<uuid>/embarque-1.jpg).
2. Criar um usuário visualizador ativo sem linhas em usuario_permissoes e sem vínculo com os registros; confirmar que select em execucao_financeira e viagem_protocolos volta vazio para ele.
3. Com o JWT dele, chamar os list e o sign acima e baixar pela URL assinada.

Entradas:

```
POST /storage/v1/object/list/viagens-arquivos {"prefix":"viagens/","limit":1000}
POST /storage/v1/object/list/financeiro-docs {"prefix":"","limit":1000}
POST /storage/v1/object/sign/financeiro-docs/comprovante-<lancamento>.pdf {"expiresIn":60}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): as três policies permissivas de SELECT em storage.objects aceitam qualquer linha do respectivo bucket para o papel authenticated, e não há policy restritiva de SELECT nesses buckets. A listagem e a assinatura/download da API de Storage dependem só da policy de SELECT; logo, o usuário sem vínculo lista e baixa os arquivos que a RLS das tabelas esconde.

**Correção mínima.** Em um *_sql_editor.sql (exige DROP POLICY, que trava o apply_migration): remover financeiro_docs_auth_select, produtos_evid_auth_select e viagens_arquivos_auth_select e criar policies TO authenticated por caminho, no padrão de contratos_docs_ler/entregas_docs_ler. viagens-arquivos → public.fn_viagem_pode(<uuid da 2ª pasta>,'ver') para viagens/, comprovantes/ e devolucoes/ (conversão com regex de uuid, NULL fora do padrão). financeiro-docs → exists (select 1 from public.execucao_financeira e where name like 'comprovante-' || e.id || '.%') sob a RLS de execucao_financeira, mais o padrão dos demais caminhos usados em js/financeiro.js:1519. produtos-evidencias → visibilidade do produto/contrato. Alternativa sem DROP: ALTER POLICY de cada uma com o novo USING. Os fluxos com service_role (prestacao-publica, Edge Functions) não são afetados. Teste: visualizador sem módulo recebe lista vazia e erro no sign.

**Onde entra:** **Exige DROP POLICY ⇒ *_sql_editor.sql**

---

## C06 — Coordenação desfaz a revogação de módulos feita pelo super_admin designando-se responsável de uma atividade

`atividade_responsaveis:fn_trg_resp_acesso:coordenacao-concede-modulos`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** média.

- Probabilidade: Usuário interno com perfil coordenação e módulo Atividades; um único INSERT pela tela ou API, sem senha nem aprovação.
- Impacto: Anula a revogação deliberada do super_admin e dá ao próprio coordenador, sem prazo, módulos do teto com dados pessoais (beneficiários, dados bancários) e financeiros; limitado ao teto do perfil e a quem já é coordenação.
- Confiança: Policies (ALTER), gatilho e função estão versionados; o comando original das policies e o GRANT de INSERT em atividade_responsaveis vêm do esquema base, mas a tela de Atividades e o comentário de 20261026 mostram que a inserção pelo cliente funciona.

**O que acontece.** Pelo modelo de acessos só o super_admin grava usuario_permissoes (policy uperm_super_admin_all) e a revogação deliberada deve ser respeitada (fn_acesso_conceder_padrao: 'p_forcar = false respeita módulo retirado de propósito'). Porém a coordenação com o módulo Atividades pode inserir/alterar atividade_responsaveis para qualquer usuário, inclusive ela mesma (ativ_resp_escrita/ativ_resp_update não restringem usuario_id). O gatilho trg_atividade_resp_acesso chama fn_acesso_conceder_padrao(usuario, 'responsável de atividade', true), SECURITY DEFINER, que insere ou reativa todos os módulos do teto do perfil sem prazo e, por p_forcar = true, limpa revogado_em de módulos retirados de propósito. Desativar o vínculo depois não revoga nada. Assim um coordenador a quem o super_admin retirou Beneficiários/Financeiro/Auditoria os recupera sozinho. A concessão automática a responsáveis designados é decisão documentada do dono (21/11/2026); o desvio é a autodesignação e a anulação de revogação deliberada por quem é beneficiado.

**Causa.** Vínculo controlado pela coordenação (atividade_responsaveis) é usado por gatilho SECURITY DEFINER como fonte de autoridade para conceder módulos com força (p_forcar = true), sem impedir autodesignação, sem respeitar revogação deliberada e sem desfazer a concessão quando o vínculo termina.

**Como deveria ser.** Só o super_admin cria ou reativa liberações em usuario_permissoes; revogação deliberada não volta por ação do próprio interessado; a coordenação não amplia os próprios acessos designando-se responsável.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:223` (policy ativ_resp_escrita / ativ_resp_update) — INSERT/UPDATE em atividade_responsaveis permitido a super_admin/coordenação com fn_modulo_liberado('atividades'); sem restrição sobre usuario_id.
- **propagation** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:82` (fn_trg_resp_acesso) — AFTER INSERT/UPDATE OF ativo, usuario_id: com new.ativo, chama fn_acesso_conceder_padrao(new.usuario_id, ..., true).
- **propagation** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:51` (fn_acesso_conceder_padrao) — SECURITY DEFINER (ignora RLS de usuario_permissoes); insere todos os acesso_modulos do teto do perfil com valido_ate null e em_revisao false.
- **sink** `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:70` (usuario_permissoes) — `where p_forcar or revogado_em is null`: com p_forcar = true a revogação do super_admin é desfeita (ativo = true, revogado_em = null); tem_permissao/fn_modulo_liberado passam a liberar os dados.

**Evidências**

- `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:87` — perform fn_acesso_conceder_padrao(new.usuario_id, 'responsável de atividade', true) — força em qualquer designação.
- `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:112` — A carga inicial usa p_forcar = false 'sem desfazer retirada feita de propósito' — o gatilho não segue a mesma regra.
- `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:225` — ativ_resp_update permite desativar o vínculo depois; nenhum gatilho revoga os módulos concedidos.
- `03_usuario_permissoes.sql:34` — Escrita direta em usuario_permissoes é só do super_admin (uperm_super_admin_all) — o gatilho é o desvio.
- `supabase/migrations/20261126_acessos_a_estrutura.sql:34` — Teto por perfil: coordenação inclui fornecedores, contratos, financeiro, beneficiarios, auditoria, ropa; módulos com perfis null valem para todos.
- `js/atividades.js:663` — A tela insere em atividade_responsaveis direto pelo cliente com usuario_id escolhido.

**Condições**

- authentication_level: Sessão autenticada válida.
- authorization_role: Perfil coordenação ativo com o módulo Atividades liberado.
- data_state: Existe ao menos uma atividade e o coordenador teve módulos do teto revogados pelo super_admin.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Coordenador com o módulo Atividades, de quem o super_admin retirou Beneficiários e Financeiro, quer voltar a ler CPF, passaporte, dados bancários e lançamentos sem pedir.

1. Em projeto de teste com as migrações, criar um usuário coordenação com o módulo 'atividades' ativo e a linha 'beneficiarios' com ativo=false e revogado_em preenchido.
2. Com a sessão dele, fazer o INSERT acima apontando para o próprio id.
3. Consultar usuario_permissoes: todos os módulos do teto aparecem ativos, valido_ate null, revogado_em null.
4. Fazer o PATCH ativo=false no vínculo e confirmar que as liberações continuam.

Entradas:

```
POST /rest/v1/atividade_responsaveis {"atividade_id":"<qualquer atividade>","usuario_id":"<auth.uid() do coordenador>","papel":"substituto","ativo":true}
PATCH /rest/v1/atividade_responsaveis?id=eq.<id criado> {"ativo":false}
GET /rest/v1/beneficiarios?select=nome,cpf,passaporte_numero
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): a policy aceita o vínculo do coordenador com ele mesmo; o gatilho AFTER chama fn_acesso_conceder_padrao com p_forcar=true, que como SECURITY DEFINER reativa em usuario_permissoes todos os módulos do teto sem prazo, limpando revogado_em; desativar o vínculo não revoga nada.

**Correção mínima.** Banco (create or replace e ALTER POLICY, sem DROP/DELETE — cabe no apply_migration): em fn_trg_resp_acesso usar p_forcar = false (respeita revogação deliberada) e, quando quem designa não é super_admin, só conceder o que nunca foi revogado ou abrir usuario_pedidos_acesso para o super_admin; acrescentar às policies ativ_resp_escrita/ativ_resp_update `and (usuario_id is distinct from auth.uid() or fn_perfil_atual() = 'super_admin')` para a coordenação não se designar. Opcional: ao desativar o vínculo, pôr em revisão as liberações concedidas por ele.

**Onde entra:** Migração (create or replace + ALTER POLICY) — cabe no apply_migration

Sugestão para `supabase/migrations/2026XXXX_acessos_responsavel_sem_forca.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_trg_resp_acesso() returns trigger
language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.ativo and (tg_op = 'INSERT' or old.ativo is distinct from new.ativo
                    or old.usuario_id is distinct from new.usuario_id) then
    perform public.fn_acesso_conceder_padrao(new.usuario_id, 'responsável de atividade', false);
  end if;
  return new;
end $f$;
alter policy ativ_resp_escrita on public.atividade_responsaveis with check (
  public.fn_perfil_atual() = any (array['super_admin','coordenacao']::perfil_usuario[])
  and public.fn_modulo_liberado('atividades')
  and (usuario_id is distinct from auth.uid() or public.fn_perfil_atual() = 'super_admin'));
```

---

## C07 — Checagem 'vê o contrato' do CAR roda com o papel dono e libera a lista de imóveis de qualquer entrega a qualquer usuário ativo

`car:fn_car_ve_contrato:rls-ignorada-dentro-de-security-definer`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Exige conta ativa, mas qualquer perfil serve e os ids de entrega estão abertos a todo logado em vw_matriz_contribuicoes; duas chamadas REST.
- Impacto: Leitura indevida, sem escrita: códigos do CAR com resultado da análise, documento e observações, ligação com contratos/produtos de terceiros, nomes de quem decidiu equivalências e o conjunto de códigos analisados com contorno — dado que o projeto restringe ao contrato ou ao módulo Mapa.
- Confiança: A semântica (função invoker chamada dentro de SECURITY DEFINER roda com o papel dono) e a ausência de outra checagem estão no código; o contorno da RLS pelo dono é premissa da qual a própria fn_car_pode depende para ler entregas e usuários, logo não é fato externo decisivo.

**O que acontece.** fn_car_entrega_imoveis e fn_car_imoveis_vizinhos (SECURITY DEFINER, EXECUTE para authenticated) deveriam responder só a quem vê o contrato da entrega ou confere a Matriz. A decisão 'ver' vem de fn_car_pode (SECURITY DEFINER), que chama fn_car_ve_contrato, uma função SQL sem SECURITY DEFINER escrita para 'herdar a RLS de contratos de quem chama'. Chamada de dentro de uma função definer, ela roda com o papel dono da função externa (current_user = dono), e a RLS de contratos não filtra: 'exists (select 1 from contratos where id = ...)' é verdadeiro para qualquer contrato existente. Assim, qualquer usuário ativo (consultor externo, visualizador, técnico sem vínculo, usuário de outro fornecedor) que tenha um id de entrega recebe de fn_car_entrega_imoveis os códigos do CAR, resultado (RAT/notificação/cancelamento), documento, situação, recorte, observação, em quais outros contratos/produtos o imóvel foi contado (fn_car_entrega_rotulo, nº do contrato) e as equivalências com o nome de quem decidiu; e de fn_car_imoveis_vizinhos, para qualquer entrega, todos os códigos do CAR analisados no projeto com retângulo e área. Os ids de entrega estão abertos a todo logado em vw_matriz_contribuicoes.produto_id (view com privilégio do dono, SELECT para authenticated), e o sincronizador do indicador calculado cria contribuição para toda entrega com lista do CAR. O caminho irmão (fn_car_analises_mapa) exige o módulo Mapa. Nenhuma migração posterior redefine essas funções.

**Causa.** fn_car_ve_contrato (20261218_car_matriz_calculada.sql:593-596) depende da RLS do chamador, mas só é chamada de dentro de fn_car_pode, que é SECURITY DEFINER (linha 604); ali o papel efetivo é o dono, que não passa pela RLS de contratos, então v_ver (linha 618) é verdadeiro para todo contrato existente. fn_car_pode só exige auth.uid() de usuário ativo.

**Como deveria ser.** Só quem enxerga o contrato da entrega (perfis/módulo de contratos, responsável/substituto ativo da atividade, fornecedor vinculado ao próprio contrato) ou quem confere a Matriz (fn_conf_pode_ver) recebe a lista de imóveis e o mapa de vizinhos; os demais recebem CAR_ANALISE_SEM_ACESSO, como declaram o comentário da linha 592 e a mensagem da linha 650.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261218_car_matriz_calculada.sql:641` (fn_car_entrega_imoveis(p_entrega uuid)) — RPC SECURITY DEFINER com EXECUTE para authenticated (linha 727); recebe do cliente o id da entrega.
- **propagation** `supabase/migrations/20261218_car_matriz_calculada.sql:648` (fn_car_entrega_imoveis) — A permissão vem de v_p := fn_car_pode(p_entrega); a única barreira é 'ver' na linha 649.
- **propagation** `supabase/migrations/20261218_car_matriz_calculada.sql:604` (fn_car_pode) — fn_car_pode é SECURITY DEFINER; exige só usuário ativo (linha 609) e roda tudo que chama com o papel dono.
- **propagation** `supabase/migrations/20261218_car_matriz_calculada.sql:618` (fn_car_pode) — v_ver := fn_car_ve_contrato(v_ct) or fn_conf_pode_ver(v_uid).
- **propagation** `supabase/migrations/20261218_car_matriz_calculada.sql:594` (fn_car_ve_contrato) — select exists (select 1 from contratos where id = p_contrato), sem SECURITY DEFINER; executada como o dono (contexto definer), a RLS contratos_select não restringe e o resultado é true para qualquer contrato existente.
- **sink** `supabase/migrations/20261218_car_matriz_calculada.sql:669` (fn_car_entrega_imoveis) — Devolve código, resultado, documento, situação, recorte, observação, contado_em/tambem_em com nº de contrato e produto de outras entregas e, na linha 719, equivalências com o nome de quem decidiu.

**Evidências**

- `supabase/migrations/20261218_car_matriz_calculada.sql:592` — Comentário declara a intenção: 'vê o contrato (RLS de contratos) — função de quem chama, sem SECURITY DEFINER', o que é falso quando a chamadora é definer.
- `supabase/migrations/20261218_car_matriz_calculada.sql:734` — fn_car_imoveis_vizinhos usa o mesmo 'ver' e devolve todos os códigos analisados do projeto com bbox e área (linhas 738-743), para qualquer entrega cujo contrato não seja do próprio chamador como fornecedor.
- `supabase/migrations/20261218_car_matriz_calculada.sql:608` — A própria fn_car_pode lê contratos_produtos_entregas/usuarios contando com o contorno da RLS pelo dono — o mesmo contexto que anula a checagem de fn_car_ve_contrato; sem esse contorno a função não funcionaria para ninguém.
- `supabase/migrations/20261009_produtos_rls_leitura.sql:113` — vw_matriz_contribuicoes (dono postgres, sem security_invoker; SELECT para authenticated na linha 123) expõe pmc.produto_id, que é o id da entrega (join e.id = pmc.produto_id).
- `supabase/migrations/20261202_car_analises.sql:116` — Caminho irmão fn_car_analises_mapa exige auth.uid() e o módulo Mapa — fronteira que o caminho da entrega não respeita.
- `supabase/tests/mapa/30_car_matriz_calculada.sql:113` — Os testes só cobrem que o visualizador não decide equivalência; não há caso de leitura negada para usuário sem vínculo.

**Condições**

- authentication_level: Usuário autenticado e ativo (fn_car_pode exige usuarios.ativo).
- authorization_role: Qualquer perfil; não precisa ver o contrato, ter o módulo Mapa nem conferir a Matriz. Para fn_car_imoveis_vizinhos basta não ser fornecedor do contrato daquela entrega.
- data_state: Id de uma entrega (lido em vw_matriz_contribuicoes.produto_id); para fn_car_entrega_imoveis devolver imóveis, a entrega precisa ter linhas em car_analises.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Consultor externo, visualizador, técnico sem vínculo ou usuário vinculado a outro fornecedor, logado com a chave anon pública e o próprio JWT.

1. Num projeto de teste local com as migrações aplicadas, criar contrato C (fornecedor F1) com entrega E em análise e registrar um imóvel fictício em car_analises por fn_car_analises_registrar como coordenação.
2. Criar usuário U ativo, perfil consultor_externo, sem módulos contratos/mapa/produtos, sem vínculo com C nem com F1 e fora de produto_conferentes.
3. Como U (set local role authenticated; request.jwt.claims com sub de U), executar select count(*) from contratos where id = C (deve dar 0) e depois select fn_car_entrega_imoveis(E) e select fn_car_imoveis_vizinhos(E).
4. Conferir que as duas devolvem dados (lista com código, resultado, documento; códigos com bbox) em vez de CAR_ANALISE_SEM_ACESSO.

Entradas:

```
GET /rest/v1/vw_matriz_contribuicoes?select=produto_id,matriz_item_id
POST /rest/v1/rpc/fn_car_entrega_imoveis {"p_entrega":"<produto_id de contrato que a pessoa não vê>"}
POST /rest/v1/rpc/fn_car_imoveis_vizinhos {"p_entrega":"<qualquer produto_id>"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): fn_car_ve_contrato, executada dentro da SECURITY DEFINER fn_car_pode, avalia contratos com o papel dono e devolve true para C; 'ver' fica verdadeiro, fn_car_entrega_imoveis devolve a lista completa da entrega E (com tambem_em e equivalências, pois U não é fornecedor de C) e fn_car_imoveis_vizinhos devolve todos os códigos do CAR analisados com retângulo e área.

**Correção mínima.** Não depender da RLS do chamador dentro de função definer: tornar fn_car_ve_contrato SECURITY DEFINER com a regra explícita de quem vê o contrato (espelhando contratos_select: super_admin/coordenação/financeiro com o módulo, tem_permissao('contratos'), fn_pode_avaliar_contrato, fn_eh_fornecedor_do_contrato), usando auth.uid() e coalesce(...,false); manter revoke execute from public, anon + grant to authenticated. É só create or replace, sem DROP/DELETE, cabe em apply_migration. Acrescentar em supabase/tests/mapa/30_car_matriz_calculada.sql um caso com usuário sem vínculo recebendo CAR_ANALISE_SEM_ACESSO nas duas funções, e pôr a mesma checagem em fn_car_analises_resumo_entrega.

**Onde entra:** Migração (create or replace) — cabe no apply_migration

Sugestão para `supabase/migrations/20261219_car_ve_contrato_definer.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_car_ve_contrato(p_contrato uuid)
returns boolean language sql stable security definer set search_path = public as $$
  -- regra explícita: é chamada de dentro de fn_car_pode (SECURITY DEFINER), onde a RLS não vale
  select coalesce((
    select (u.perfil in ('super_admin','coordenacao','financeiro') and coalesce(public.fn_modulo_liberado('contratos'), false))
        or coalesce(public.tem_permissao('contratos'), false)
        or coalesce(public.fn_pode_avaliar_contrato(c.id), false)
        or coalesce(public.fn_eh_fornecedor_do_contrato(c.id), false)
      from public.contratos c join public.usuarios u on u.id = auth.uid() and u.ativo
     where c.id = p_contrato), false)
$$;
revoke execute on function public.fn_car_ve_contrato(uuid) from public, anon;
grant execute on function public.fn_car_ve_contrato(uuid) to authenticated;
```

---

## C08 — Avaliador técnico contorna a segregação da conferência gravando despachado_por nulo ou de outra pessoa e aprova sozinho o produto para pagamento

`contratos_produtos_entregas:despachado_por-do-cliente:fn_conf_bloqueio-segregacao`

**Severidade:** Média (probabilidade baixa; impacto média). **Confiança:** alta.

- Probabilidade: Exige papel privilegiado (super_admin ou responsável/substituto) e designação como conferente das duas partes; o super_admin pode se autodesignar.
- Impacto: Quebra a segregação de funções que antecede o pagamento: uma pessoa aprova o produto e dispara o lançamento a pagar sem conferência independente de Matriz e gênero.
- Confiança: Cadeia completa no repositório e conferida na versão efetiva: policy cpe_all, gatilhos que não tocam despachado_por, comparação única em fn_conf_bloqueio e efeito em fn_conf_concluir (20261218).

**O que acontece.** A conferência da coordenação existe para que a entrega só vire 'aprovada' (e gere o lançamento a pagar) depois de duas conferências feitas por pessoa diferente de quem fez a avaliação técnica. A única trava dessa segregação é fn_conf_bloqueio, que compara contratos_produtos_entregas.despachado_por com quem confere. Esse campo é enviado pelo navegador no mesmo UPDATE que leva a entrega a 'em_conferencia' (js/produtos.js:2000), e nenhum gatilho o amarra a auth.uid(): fn_trg_entrega_guarda_avaliacao e fn_trg_entrega_exige_nota conferem auth.uid() (permissão e senha consumida), mas não new.despachado_por; a imutabilidade de despachado_por só vale depois de entrar em conferência. Quem avalia o contrato (policy cpe_all: responsável/substituto ou super_admin) e também está designado conferente envia despachado_por = null (ou o id de um colega), passa normalmente pela nota técnica e pela própria senha e depois chama fn_conf_concluir para 'matriz' e 'genero': fn_conf_bloqueio devolve NULL e a entrega vira 'aprovada'. O super_admin pode inclusive se designar conferente (fn_conf_designar só exige pessoa ativa não ligada a fornecedor).

**Causa.** fn_conf_bloqueio (20261130_produto_conferencia.sql:123) confia em contratos_produtos_entregas.despachado_por, coluna gravável pelo cliente via cpe_all; nenhum gatilho força despachado_por = auth.uid() na transição para em_conferencia/devolvida, e a trava não consulta a prova real de quem aprovou (entrega_aprovacao_senhas.usuario_id consumida).

**Como deveria ser.** Quem fez a avaliação técnica (o usuário da sessão que levou a entrega a em_conferencia com a sua senha) nunca conclui nenhuma parte da conferência dessa entrega; despachado_por é sempre o usuário da sessão que tomou a decisão.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261009_produtos_escrita_responsavel.sql:68` (policy cpe_all) — Quem avalia o contrato (fn_pode_avaliar_contrato) atualiza qualquer coluna da entrega, inclusive despachado_por.
- **propagation** `js/produtos.js:2000` (emitir despacho) — A tela envia despachado_por:appState.usuario.id junto com situacao:'em_conferencia' — valor do cliente, trocável por null/outro uuid num PATCH direto.
- **propagation** `supabase/migrations/20261130_produto_conferencia.sql:281` (fn_trg_entrega_exige_nota) — A senha consumida é a de auth.uid(), sem comparação com new.despachado_por; fn_trg_entrega_guarda_avaliacao (linha 302) também só confere auth.uid().
- **propagation** `supabase/migrations/20261130_produto_conferencia.sql:123` (fn_conf_bloqueio) — Bloqueia só se e.despachado_por = p_uid; com NULL ou outro uuid o avaliador designado conferente não é bloqueado.
- **sink** `supabase/migrations/20261218_car_matriz_calculada.sql:489` (fn_conf_concluir) — Com as duas partes concluídas, põe a entrega em 'aprovada' sob a chave dima.conferencia='concluir', o que dispara o lançamento a pagar.

**Evidências**

- `supabase/migrations/20261218_car_matriz_calculada.sql:304` — Versão efetiva de fn_conf_concluir delega toda a segregação a fn_conf_bloqueio (nenhuma migração posterior redefine fn_conf_bloqueio nem os gatilhos da entrega).
- `supabase/migrations/20261130_produto_conferencia.sql:795` — fn_conf_designar só exige pessoa ativa e não ligada a fornecedor: o super_admin pode se designar conferente das duas partes.
- `supabase/migrations/20261130_produto_conferencia.sql:952` — fn_conf_concluir executável por authenticated.
- `supabase/tests/produtos/10_conferencia.sql:48` — O próprio teste grava despachado_por explicitamente no UPDATE: o banco não deriva o valor da sessão.

**Condições**

- authorization_role: Usuário que pode avaliar o contrato (responsável/substituto ativo da atividade ou super_admin) e designado em produto_conferentes para matriz e gênero (o super_admin pode se designar).
- data_state: Entrega em 'em_analise' com nota técnica conferida e senha confirmada pela própria pessoa (fluxo normal da avaliação técnica).

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Super_admin, ou responsável de atividade designado conferente, que quer aprovar um produto para pagamento sem a conferência independente de outra pessoa.

1. Num banco local de teste com as migrações, criar contrato, produto e entrega fictícios em 'em_analise' e designar o usuário U (super_admin) conferente de matriz e gênero.
2. Como U, com dima.nota_tecnica='dispensar' ou com nota e senha confirmadas, fazer o UPDATE da entrega para 'em_conferencia' com despachado_por = NULL.
3. Ainda como U, chamar fn_conf_concluir para 'matriz' e depois 'genero' (entrega sem indicador de pessoas).
4. Conferir que fn_conf_bloqueio(entrega,'matriz',U) devolveu NULL e que a entrega ficou 'aprovada'; repetir com despachado_por = U e ver CONFERENCIA_SEM_PERMISSAO.

Entradas:

```
POST /rest/v1/rpc/fn_conf_designar {"p_parte":"matriz","p_usuario":"<proprio_uid>","p_papel":"reserva"} (idem 'genero'; só se ainda não designado)
PATCH /rest/v1/contratos_produtos_entregas?id=eq.<entrega> {"situacao":"em_conferencia","tipo_decisao":"aprovacao_total","despachado_por":null,"despacho_numero":"DESP-X","nota_tecnica_url":"<url conferida>"} (após a confirmação normal da senha)
POST /rest/v1/rpc/fn_conf_concluir {"p_entrega":"<entrega>","p_parte":"matriz","p_dados":{"sem_contribuicao":true,"justificativa":"nao contribui com a matriz"}}
POST /rest/v1/rpc/fn_conf_concluir {"p_entrega":"<entrega>","p_parte":"genero","p_dados":{"marcador":0,"justificativa":"sem recorte de genero"}}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): nada no caminho cpe_all → gatilhos da entrega fixa despachado_por na sessão; fn_conf_bloqueio retorna NULL para U quando despachado_por é NULL ou outro uuid, e fn_conf_concluir, com as duas partes concluídas, atualiza a entrega para 'aprovada' sob a chave 'concluir', liberando o lançamento a pagar sem segunda pessoa.

**Correção mínima.** Amarrar despachado_por à sessão: em fn_trg_entrega_guarda_avaliacao (create or replace, sem DROP), quando a situação muda para em_conferencia ou devolvida e auth.uid() não é nulo, gravar new.despachado_por := auth.uid() e new.despachado_em := now(). Em fn_conf_bloqueio, usar 'is not distinct from' e bloquear também quem consumiu confirmação de senha da entrega (exists em entrega_aprovacao_senhas com entrega_id = p_entrega, usuario_id = p_uid, usado_em is not null). Só create or replace function, sem DROP/DELETE. Regressão: UPDATE para em_conferencia com despachado_por NULL grava o uid da sessão e fn_conf_concluir pelo mesmo usuário falha com CONFERENCIA_SEM_PERMISSAO.

**Onde entra:** Migração (create or replace) — cabe no apply_migration

Sugestão para `supabase/migrations/2026XXXX_conf_segregacao_despachante.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_trg_entrega_guarda_avaliacao()
returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if new.situacao in ('em_conferencia','devolvida')
     and (tg_op = 'INSERT' or old.situacao is distinct from new.situacao)
     and auth.uid() is not null then
    new.despachado_por := auth.uid();
    new.despachado_em := now();
  end if;
  if new.situacao in ('em_conferencia','devolvida')
     and (tg_op = 'INSERT' or old.situacao is distinct from new.situacao)
     and pg_trigger_depth() = 1 and auth.uid() is not null
     and not public.fn_pode_avaliar_contrato(public.fn_contrato_da_entrega(new.produto_id, new.contrato_id)) then
    if public.fn_eh_fornecedor_do_contrato(public.fn_contrato_da_entrega(new.produto_id, new.contrato_id)) then
      raise exception 'PRODUTO_FORNECEDOR_NAO_AVALIA: o fornecedor do contrato não aprova nem devolve o próprio produto.' using errcode = '42501';
    end if;
    raise exception 'PRODUTO_SO_RESPONSAVEL: só o responsável ou substituto da atividade (ou super_admin) avalia o produto.' using errcode = '42501';
  end if;
  return new;
end;
$function$;
-- em fn_conf_bloqueio (create or replace):
--   if e.despachado_por is not distinct from p_uid
--      or exists (select 1 from entrega_aprovacao_senhas s where s.entrega_id = p_entrega and s.usuario_id = p_uid and s.usado_em is not null) then
--     return 'Você fez a avaliação técnica deste produto: a conferência fica com outra pessoa.';
--   end if;
```

---

## C09 — Qualquer usuário logado lê CPF/CNPJ, endereço, e-mail e telefone de qualquer fornecedor ligando-o a uma tarefa ou subtarefa própria

`forn-select-por-vinculo-de-tarefa`

**Severidade:** Média (probabilidade alta; impacto média). **Confiança:** alta.

- Probabilidade: Três chamadas REST simples por qualquer conta ativa; o próprio sistema entrega os ids dos fornecedores, e o caminho da subtarefa é o fluxo normal da tela.
- Impacto: Expõe CPF/CNPJ, endereço, e-mail e telefone de todos os fornecedores (inclusive consultores PF) a perfis sem acesso. Não alcança dados bancários, que ficam em tabela separada.
- Confiança: A policy vigente, as RPCs, as policies de tarefa_checklist e os grants estão no repositório. Só o GRANT SELECT base de fornecedores para authenticated não aparece, e ele é pressuposto pela própria migração 20261010 e pela tela de Fornecedores.

**O que acontece.** A policy forn_select_all (versão vigente em 20261126_acessos_b_migracao_trava.sql) libera a linha inteira de fornecedores a quem enxerga uma tarefa com tarefas.fornecedor_id ou uma subtarefa com tarefa_checklist.responsavel_fornecedor_id daquele fornecedor. Qualquer usuário ativo (consultor_externo, visualizador) cria uma tarefa pessoal por fn_criar_tarefa e liga a ela o fornecedor que quiser. Pode fazer isso por INSERT em tarefa_checklist com responsavel_fornecedor_id, pois chk_write exige só fn_tarefa_pode_editar e a própria tela oferece todos os fornecedores nesse seletor (js/tarefas.js:598). Também serve PATCH em tarefas.fornecedor_id ou fn_editar_tarefa. Nenhum desses caminhos repete fn_tarefa_pode_delegar. Os ids vêm de fn_fornecedores_diretorio(). Depois disso, GET /rest/v1/fornecedores?id=eq.<id>&select=* devolve o documento e o contato que a migração 20261010_seg_fornecedores_leitura deixou de mostrar a 'qualquer pessoa logada'. Este candidato está ligado ao tarefa-delegacao-so-na-criacao (falta a mesma checagem ao criar o vínculo), mas o efeito é outro: leitura de dado pessoal pela RLS.

**Causa.** forn_select_all trata 'existe tarefa ou subtarefa visível com este fornecedor' como vínculo legítimo, mas o próprio leitor pode gravar esse vínculo. chk_write, tarefas_update e fn_editar_tarefa exigem só fn_tarefa_pode_editar (verdadeira para o criador), sem fn_tarefa_pode_delegar.

**Como deveria ser.** Segundo 20261010_seg_fornecedores_leitura.sql e o CLAUDE.md, CPF/CNPJ, endereço, e-mail e telefone de fornecedor só são legíveis por super_admin/coordenação/financeiro, por quem tem os acessos extras fornecedores/financeiro/contratos/relatorios_fornecedores, ou por quem já enxerga contrato, TDR, lançamento ou tarefa ligados legitimamente ao fornecedor. Listas abertas a todos usam fn_fornecedores_diretorio, sem documento nem contato. Ligar fornecedor a tarefa é delegação (fn_tarefa_pode_delegar).

**Caminho no código**

- **entrypoint** `supabase/migrations/20260925_tarefa_tipos.sql:140` (fn_criar_tarefa (15 args, usada pela tela)) — Tarefa pessoal sem fornecedor, atividade ou terceiros: v_delega falso e criado_por = auth.uid(). Basta estar logado.
- **propagation** `supabase/migrations/20260919_tarefas_fase2.sql:76` (policy chk_write) — INSERT/UPDATE em tarefa_checklist, com responsavel_fornecedor_id livre, para quem passa em fn_tarefa_pode_editar.
- **propagation** `supabase/migrations/20260925_tarefas_restritas.sql:40` (fn_tarefa_pode_editar) — O criador sempre pode editar, o que também libera tarefas_update e fn_editar_tarefa (20260926_tarefa_edicao_auditada.sql:115/142).
- **sink** `supabase/migrations/20261126_acessos_b_migracao_trava.sql:100` (policy forn_select_all) — exists(tarefas k where k.fornecedor_id = fornecedores.id) e exists(tarefa_checklist s …) (linha 101) liberam a linha inteira de fornecedores.

**Evidências**

- `supabase/migrations/20260925_tarefa_tipos.sql:174` — Na criação, ligar fornecedor exige fn_tarefa_pode_delegar; os outros caminhos não têm esse controle.
- `supabase/migrations/20261010_seg_fornecedores_leitura.sql:1` — Intenção declarada: documento e contato deixam de ser legíveis por qualquer pessoa logada.
- `supabase/migrations/20261010_seg_fornecedores_leitura.sql:34` — fn_fornecedores_diretorio devolve o id de todos os fornecedores a qualquer usuário ativo.
- `supabase/migrations/20260919_tarefas_fase2.sql:95` — grant select, insert, update, delete on tarefa_checklist to authenticated.
- `js/tarefas.js:598` — O seletor de responsável da subtarefa lista todos os fornecedores do diretório para quem edita a tarefa.
- `supabase/migrations/20261213_tarefa_comunicados.sql:152` — A única guarda sobre fornecedor_id em tarefas vale só para o tipo comunicado.

**Condições**

- authentication_level: Qualquer conta ativa (Tarefas é módulo do núcleo).
- data_state: Fornecedor-alvo existente (id obtido por fn_fornecedores_diretorio).

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário logado de baixo privilégio (consultor_externo ou visualizador), sem acesso a Fornecedores, Contratos ou Financeiro.

1. Num projeto local de teste com as migrações, crie um fornecedor fictício PF com cpf_cnpj, e-mail e telefone, e um usuário visualizador sem usuario_permissoes.
2. Com o JWT do visualizador, confirme que GET /rest/v1/fornecedores?id=eq.<id> devolve 0 linhas.
3. Chame fn_criar_tarefa com o título e p_tipo='outras' (o p_tipo escolhe a sobrecarga de 15 argumentos, a mesma da tela; sem ele a chamada é ambígua) e insira a subtarefa com responsavel_fornecedor_id (ou faça PATCH em tarefas.fornecedor_id).
4. Repita o GET: a linha passa a vir com cpf_cnpj, endereço, e-mail e telefone.

Entradas:

```
POST /rest/v1/rpc/fn_fornecedores_diretorio {}
POST /rest/v1/rpc/fn_criar_tarefa {"p_titulo":"x","p_tipo":"outras"}
POST /rest/v1/tarefa_checklist {"tarefa_id":"<tarefa>","descricao":"x","responsavel_fornecedor_id":"<fornecedor_alvo>"}
GET /rest/v1/fornecedores?id=eq.<fornecedor_alvo>&select=*
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): fn_criar_tarefa aceita a tarefa pessoal. Como fn_tarefa_pode_editar é verdadeira para o criador, chk_write (ou tarefas_update/fn_editar_tarefa) aceita ligar qualquer fornecedor. A subconsulta de forn_select_all enxerga a própria tarefa ou subtarefa pela RLS do leitor e libera a linha completa do fornecedor.

**Correção mínima.** Exigir coalesce(fn_tarefa_pode_delegar(atividade da tarefa), false) quando tarefas.fornecedor_id ou tarefa_checklist.responsavel_fornecedor_id recebe um valor novo não nulo, com gatilhos BEFORE INSERT/UPDATE nas duas tabelas e em fn_editar_tarefa (create or replace function/trigger, sem DROP). Alternativa mais forte: retirar de forn_select_all os ramos de tarefas e subtarefas por ALTER POLICY (sem DROP) e servir à tela de Tarefas só nome e tem_email (fn_fornecedores_diretorio). Teste: o visualizador tenta ligar fornecedor a uma tarefa própria e recebe erro; o SELECT em fornecedores continua vazio.

**Onde entra:** Migração (gatilhos / ALTER POLICY) — cabe no apply_migration

Sugestão para `supabase/migrations/2026xxxx_seg_tarefa_fornecedor_delegar.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_trg_tarefa_fornecedor_delegar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.fornecedor_id is not null
     and (tg_op = 'INSERT' or new.fornecedor_id is distinct from old.fornecedor_id)
     and not coalesce(public.fn_tarefa_pode_delegar(new.atividade_id), false) then
    raise exception 'sem permissão para ligar fornecedor a tarefas' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tarefa_fornecedor_delegar() from public, anon, authenticated;
create or replace trigger trg_tarefa_fornecedor_delegar before insert or update of fornecedor_id on public.tarefas
  for each row execute function public.fn_trg_tarefa_fornecedor_delegar();
-- idem em tarefa_checklist.responsavel_fornecedor_id, usando a atividade da tarefa
```

---

## C10 — esc() não escapa aspa simples e é usado dentro de onclick="f('…')" com dados graváveis por outros usuários

`js/config.js:esc-sem-aspas-simples-em-handler-inline`

**Severidade:** Média (probabilidade média; impacto alta). **Confiança:** alta.

- Probabilidade: Escrita por papéis comuns (observador de tarefa, fornecedor), mas exige um clique da vítima num controle corriqueiro.
- Impacto: JS na sessão do criador da tarefa, da coordenação ou do super_admin, com o alcance de um XSS armazenado na origem.
- Confiança: Grant, policy, função de comentário e sink das tarefas estão todos no repositório. A decodificação de entidades em atributo de evento é definida pela especificação. A variante do mapa depende do grant INSERT da tabela base, mas a conclusão não depende dela.

**O que acontece.** esc() troca & < > " mas não ' (js/config.js:369-372). Dentro de handler inline, o navegador decodifica as entidades do atributo e entrega o texto ao JS, e uma ' no valor fecha a string e injeta código. O caminho visto por inteiro no repositório é o das tarefas. Quem pode ver a tarefa (inclusive observador) comenta por fn_comentar_tarefa e, pela policy anexo_insert, insere tarefa_anexos com arquivo_url livre; o grant de insert está em 20260919_tarefas_fase2.sql:97. O responsável de subtarefa faz o mesmo por anexo_insert_subtarefa. Em js/tarefas.js:665 e 776, TK.delAnexo('id','${esc(a.arquivo_url)}') executa o código injetado quando o criador ou quem edita a tarefa clica em Remover anexo: o confirm() de delAnexo vem antes, e o resto do handler roda de qualquer forma. Variante no Mapa interno: produto_pontos_mapa.foto_url/video_url/geometry_group gravados por quem passa em fn_mapa_pode_editar, inclusive o fornecedor com entrega pendente/em_analise, entram do mesmo modo em js/mapa.js:2518, 2523, 2538 e 2650-2651.

**Causa.** Uso de esc() (escape de HTML) como se fosse escape de string JavaScript dentro de atributo de evento, sem escapar ' nem \. Some-se a isso que as policies de escrita (anexo_insert, anexo_insert_subtarefa, pontos_mapa_insert/update) aceitam qualquer texto nesses campos, e nenhum gatilho confere o formato (trg_tarefa_anexo_coerente só confere tarefa/comentário/subtarefa).

**Como deveria ser.** Valor de banco não é interpolado em código de handler: vai em data-* escapado e é lido por listener, ou, no mínimo, passa por um escape que cubra ' e \.

**Caminho no código**

- **entrypoint** `supabase/migrations/20260925_tarefas_subtarefas_anexos.sql:61` (policy anexo_insert) — Autor de comentário da tarefa (qualquer um que a veja, via fn_comentar_tarefa) insere tarefa_anexos com arquivo_url arbitrário.
- **propagation** `supabase/migrations/20260919_tarefas_fase2.sql:97` (grant) — grant select, insert, delete on tarefa_anexos to authenticated.
- **propagation** `supabase/migrations/20261125_tarefas_email_subtarefa_avisos.sql:52` (fn_comentar_tarefa) — Só exige fn_pode_ver_tarefa: observador comenta e ganha o comentario_id exigido pela policy.
- **sink** `js/tarefas.js:776` (aba Anexos do detalhe) — onclick="TK.delAnexo('${a.id}','${esc(a.arquivo_url)}')": a ' passa crua, e o código executa no clique de quem pode editar.

**Evidências**

- `js/config.js:369` — esc: replace de & < > " apenas, sem '.
- `js/tarefas.js:665` — A mesma interpolação no editor da subtarefa.
- `js/tarefas.js:1645` — delAnexo: confirm() síncrono e depois await; o código injetado depois da chamada roda mesmo se a pessoa cancelar.
- `supabase/migrations/20261125_tarefas_email_subtarefa_avisos.sql:273` — anexo_insert_subtarefa: o responsável de subtarefa também insere anexo com arquivo_url livre.
- `js/mapa.js:2650` — Variante: abrirModalEditarGeometria('${esc(nome)}',…) com geometry_group, mostrado a coordenação/super_admin. Também 2518, 2523 e 2538 (foto/vídeo do ponto).
- `supabase/migrations/20261026_produto_entrega_fornecedor.sql:323` — fn_mapa_pode_editar deixa o fornecedor gravar pontos da própria entrega pendente/em_analise (policy pontos_mapa_insert, alterada em 20261010_seg_senha_e_mapa.sql:90).

**Condições**

- authentication_level: Atacante logado que vê a tarefa (participante/observador) ou é responsável de subtarefa. Na variante do mapa, usuário vinculado ao fornecedor com entrega própria pendente/em_analise.
- user_interaction: A vítima clica num controle corriqueiro: Remover anexo (criador/editor da tarefa), a foto/vídeo do ponto ou Editar/Excluir da área no Mapa.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário autenticado de menor privilégio gravando o campo com a própria sessão via PostgREST.

1. Em projeto de teste com dados fictícios, como observador de uma tarefa, comentar por fn_comentar_tarefa e inserir o anexo acima (não enviado nesta rodada).
2. Entrar como criador da tarefa, abrir a aba Anexos e clicar em Remover nesse anexo.

Entradas:

```
POST /rpc/fn_comentar_tarefa {"p_tarefa_id":"<tarefa>","p_corpo":"ok"}
POST /rest/v1/tarefa_anexos {"tarefa_id":"<tarefa>","comentario_id":"<id devolvido>","enviado_por":"<seu uid>","arquivo_nome":"ata.pdf","arquivo_url":"x');alert(document.domain);//"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): o atributo vira onclick="TK.delAnexo('<id>','x');alert(document.domain);//')". Decodificado o atributo, o handler chama delAnexo, que mostra o confirm e devolve uma promessa, e em seguida executa alert na origem da plataforma, na sessão da vítima. O mesmo padrão vale para abrirFotoModal, abrirVideoModal e abrirModalEditarGeometria no Mapa.

**Correção mínima.** Não montar código de handler com dados do banco. Usar data-* com esc() e listener (ex.: <button data-acao="del-anexo" data-id="…" data-url="${esc(url)}">) em tarefas.js e mapa.js. Como defesa geral, fazer esc() escapar também ' (&#39;), o que fecha as variantes em atributo sem substituir a retirada do valor do JS. Opcional no banco, sem DROP/DELETE (CREATE OR REPLACE de função + trigger): exigir formato de URL de storage em tarefa_anexos.arquivo_url e produto_pontos_mapa.foto_url/video_url.

**Onde entra:** Front (tarefas.js, mapa.js, esc em config.js); opcional gatilho no banco — cabe no apply_migration

Sugestão para `js/config.js` (rascunho, conferir antes de aplicar):

```js
function esc(s) {
  if (s == null) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
```

---

## C11 — Qualquer usuário logado grava contribuição já 'confirmada' à Matriz de Resultados em entrega aprovada de qualquer contrato

`pmc_insert:produto_matriz_contribuicao:status-confirmado-sem-perfil`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Uma chamada PostgREST por qualquer conta ativa; ids das entregas aprovadas e dos indicadores são legíveis por todo logado.
- Impacto: Corrompe a integridade dos indicadores confirmados da Matriz (relatórios, API de dados, prestação de contas ao financiador) e forja autoria da confirmação; não toca dinheiro nem dado pessoal.
- Confiança: Policy, CHECK, view, gatilhos e grants estão versionados; nenhuma migração posterior restringe pmc_insert, e a própria tela insere 'confirmado' direto, mostrando que o banco aceita.

**O que acontece.** A policy pmc_insert de produto_matriz_contribuicao (única policy de INSERT da tabela no repositório) só exige que quem grava seja usuário ativo. O cliente escolhe produto_id (id da entrega), matriz_item_id, valor (sem CHECK de sinal), status ('confirmado' é aceito pelo CHECK), confirmado_por, confirmado_em e criado_por. A vw_matriz_progresso (security_invoker, pmc_select USING true) soma em realizado_confirmado/pct_confirmado toda linha 'confirmado' cuja entrega está 'aprovada' (fn_entrega_aprovada, SECURITY DEFINER). Assim um consultor externo, visualizador, fornecedor vinculado ou técnico sem vínculo altera o realizado confirmado dos indicadores — que também alimenta a API de dados (fn_api_*) e os relatórios — sem passar pela conferência da coordenação (fn_conf_concluir) nem pela policy pmc_confirm, que restringe a confirmação por UPDATE a super_admin/coordenação com o módulo Matriz. Os ids das entregas aprovadas e os indicadores já ligados a elas são legíveis por todo logado em vw_matriz_contribuicoes (e na própria tabela, pmc_select USING true).

**Causa.** A regra 'confirmar contribuição é da conferência/coordenação' foi posta só no UPDATE (pmc_confirm, alterada em 20261127_acessos_d:250) e na tela; o INSERT (pmc_insert, 04_matriz_resultados.sql:334-335) não restringe status, confirmado_por/confirmado_em, criado_por, valor nem o vínculo de quem grava com o contrato da entrega. Os dois gatilhos BEFORE INSERT versionados não cobrem isso: trg_pmc_atividade só calcula fora_atividade (exige justificativa ≥ 20 se o indicador não for da atividade) e trg_pmc_calculado só recusa indicador com matriz_itens.calculo (CAR).

**Como deveria ser.** Contribuição nasce 'pendente', com criado_por = auth.uid(), só por quem registra a entrega do contrato real do produto (fn_pode_registrar_entrega) enquanto a entrega está pendente/em análise; 'confirmado' só pela conferência (fn_conf_concluir, SECURITY DEFINER), pela sincronização do CAR ou por super_admin/coordenação com o módulo Matriz, por RPC.

**Caminho no código**

- **entrypoint** `04_matriz_resultados.sql:334` (policy pmc_insert) — INSERT em produto_matriz_contribuicao permitido a qualquer authenticated com usuarios.ativo = true; nenhuma condição sobre status, confirmado_por, valor ou entrega. Nenhuma migração posterior altera esta policy.
- **propagation** `supabase/migrations/20261009_produtos_rls_leitura.sql:113` (view vw_matriz_contribuicoes) — View com dono postgres e SELECT para authenticated (:123): expõe produto_id (= id da entrega), matriz_item_id e entrega_situacao, permitindo escolher uma entrega 'aprovada' e um indicador já ligado a ela.
- **propagation** `supabase/migrations/20261206_matriz_entrega_atividade.sql:30` (fn_trg_pmc_atividade) — Gatilho BEFORE INSERT: só marca fora_atividade; com indicador ligado à atividade (atividade_matriz legível por todos) não exige nada, senão pede justificativa ≥ 20 letras que o atacante escreve.
- **propagation** `supabase/migrations/20261218_car_matriz_calculada.sql:230` (fn_trg_pmc_calculado) — Recusa apenas indicador com matriz_itens.calculo (CAR); os demais passam.
- **sink** `supabase/migrations/20261009_produtos_rls_leitura.sql:95` (view vw_matriz_progresso) — realizado_confirmado/pct_confirmado somam pmc.valor com status 'confirmado' quando fn_entrega_aprovada(pmc.produto_id) (:106); a linha forjada passa a contar no progresso oficial.

**Evidências**

- `04_matriz_resultados.sql:334` — CREATE POLICY pmc_insert ... FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo = true)).
- `06_fix_contribuicoes_devolucao.sql:19` — CHECK de status vigente aceita 'pendente','confirmado','rejeitado','cancelado'; confirmado_por/confirmado_em/criado_por são colunas livres e valor é NUMERIC NOT NULL sem limite de sinal (04_matriz_resultados.sql:277).
- `05_fix_produto_matriz_contribuicao.sql:14` — FK de produto_id aponta para contratos_produtos_entregas(id): basta o id de uma entrega existente.
- `supabase/migrations/20261127_acessos_d_vinculos_fase2.sql:250` — Controle pretendido: pmc_confirm (UPDATE) só super_admin/coordenação com fn_modulo_liberado('matriz') — o INSERT não tem o mesmo filtro.
- `supabase/migrations/20261009_produtos_rls_leitura.sql:67` — fn_entrega_aprovada (SECURITY DEFINER) só testa situacao = 'aprovada'; a view conta a contribuição independentemente de quem a gravou.
- `js/produtos.js:2551` — Editor 'do super_admin' insere status:'confirmado' direto na tabela pelo cliente: a restrição desse caminho é só de tela.
- `js/produtos.js:1870` — Fluxo normal de registro também faz INSERT direto pelo cliente, confirmando o privilégio INSERT de authenticated na tabela.

**Condições**

- authentication_level: Qualquer conta ativa e logada (inclusive consultor_externo, visualizador ou fornecedor vinculado).
- data_state: Existir entrega 'aprovada' (listada em vw_matriz_contribuicoes) e um indicador ligado à atividade do contrato (ou uma justificativa de 20+ letras, que só marca fora_atividade); indicador calculado do CAR fica de fora.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário logado de menor privilégio (ex.: consultor externo sem vínculo) usando a chave anon pública e o próprio JWT no PostgREST.

1. Num projeto Supabase de teste local, aplicar 04/05/06_*.sql da raiz e as migrações em ordem, com dados fictícios: uma atividade, um contrato, um produto, uma entrega 'aprovada', um indicador ligado em atividade_matriz e um usuário consultor_externo ativo sem vínculo.
2. Logado como o consultor externo, ler vw_matriz_contribuicoes (ou atividade_matriz) para obter o id da entrega aprovada e um indicador, e fazer o POST acima.
3. Consultar vw_matriz_progresso do indicador: realizado_confirmado aumenta 500 (ou diminui, com valor negativo).

Entradas:

```
GET /rest/v1/vw_matriz_contribuicoes?select=produto_id,matriz_item_id,entrega_situacao&entrega_situacao=eq.aprovada
POST /rest/v1/produto_matriz_contribuicao {"produto_id":"<id da entrega aprovada>","matriz_item_id":"<indicador já ligado a ela>","valor":500,"status":"confirmado","confirmado_por":"<id de uma conferente>","confirmado_em":"2026-12-08T12:00:00Z"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): pmc_insert aceita a linha porque só confere usuarios.ativo; trg_pmc_atividade e trg_pmc_calculado não recusam indicador da atividade; vw_matriz_progresso soma o valor em realizado_confirmado porque a entrega está aprovada. O mesmo vale para valor negativo (reduz o indicador) e para forjar confirmado_por.

**Correção mínima.** Migração sem DROP (serve apply_migration): ALTER POLICY pmc_insert ... TO authenticated WITH CHECK exigindo status = 'pendente', confirmado_por/confirmado_em nulos, criado_por = auth.uid(), valor > 0 e que a entrega esteja pendente/em_analise e quem grava possa registrá-la — usando o contrato REAL do produto (contratos_produtos.contrato_id), não fn_contrato_da_entrega, que dá precedência ao contrato_id do cliente. Mover o 'vínculo retroativo' do super_admin (js/produtos.js:2551) para RPC SECURITY DEFINER (revoke execute from public, anon; grant to authenticated) que confira super_admin/coordenação com fn_modulo_liberado('matriz'). fn_conf_concluir e fn_car_matriz_sincronizar já são SECURITY DEFINER e não dependem da policy. Conferir linhas existentes com confirmado_por fora da coordenação/conferentes.

**Onde entra:** Migração (ALTER POLICY + RPC) + js/produtos.js — cabe no apply_migration

Sugestão para `supabase/migrations/20261219_pmc_insert_restrito.sql` (rascunho, conferir antes de aplicar):

```sql
alter policy pmc_insert on public.produto_matriz_contribuicao
  to authenticated
  with check (
    status = 'pendente' and confirmado_por is null and confirmado_em is null
    and criado_por = auth.uid() and valor > 0
    and exists (select 1 from public.contratos_produtos_entregas e
                  join public.contratos_produtos cp on cp.id = e.produto_id
                 where e.id = produto_matriz_contribuicao.produto_id
                   and e.situacao in ('pendente','em_analise')
                   and public.fn_pode_registrar_entrega(cp.contrato_id)));
```

---

## C12 — Fornecedor do contrato sobrescreve no bucket entregas-docs a nota técnica do responsável e os arquivos de entregas já aprovadas ou publicadas

`storage/entregas-docs/entregas_docs_substituir-fornecedor-sobrescreve`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Exige uma conta vinculada ao fornecedor do contrato (existe por desenho para quem entrega pela plataforma); depois bastam duas chamadas à API de Storage.
- Impacto: Quebra a integridade da prova documental: nota técnica do SEI e entregas aprovadas ou pagas podem ser trocadas por parte externa ao contrato, o PDF da Galeria pública pode ser substituído e a avaliação pode passar com nota diferente da conferida. O alcance se limita aos produtos dos contratos do próprio fornecedor.
- Confiança: Policies e funções efetivas lidas na última versão, inclusive a reescrita por regexp de 20261127_acessos_d e a de contratos_select em 20261126_acessos_b. O caminho da nota técnica vem do próprio front, e a ausência de reconferência do hash foi conferida na Edge Function.

**O que acontece.** A policy de UPDATE do bucket entregas-docs (entregas_docs_substituir) deixa trocar qualquer objeto em produtos/<produto_id>/ a quem fn_entregas_docs_pode_enviar aceita. Essa função (SECURITY DEFINER) inclui, via fn_pode_registrar_entrega, o usuário vinculado ao fornecedor do contrato. Não há condição de estado da entrega, de autoria do objeto nem de tipo de arquivo. O fornecedor lista a pasta do produto (entregas_docs_ler → cp_readonly → contratos_select, que inclui fn_eh_fornecedor_vinculado). Por PUT/upsert, ele troca o conteúdo da nota técnica do SEI anexada pelo responsável (produtos/<produto_id>/nota-tecnica-…) e dos documentos de entregas já aprovadas, pagas ou liberadas na Galeria pública. A trava da avaliação (fn_trg_entrega_exige_nota) compara só o caminho da nota com o da última conferência, e a ação confirmar_aprovacao de conferir-nota-tecnica não refaz o SHA-256. Por isso, uma nota trocada depois da conferência e antes da aprovação passa. A Edge Function publico-produto serve, com service_role, o conteúdo atual do caminho publicado.

**Causa.** fn_entregas_docs_pode_enviar (usada no INSERT e no UPDATE do storage) decide só pela pasta produtos/<produto_id>/ e por fn_pode_registrar_entrega, que é verdadeira para o fornecedor do contrato. A policy de UPDATE não considera situação da entrega, autor do objeto nem tipo de arquivo, e a aprovação confere a nota técnica só pelo caminho, não pelo hash.

**Como deveria ser.** Pelo CLAUDE.md, o fornecedor registra e nunca avalia, e anexa documento só enquanto a entrega está pendente (policy ed_ins). A nota técnica conferida (com SHA-256) e os arquivos de entregas aprovadas não devem mudar. O storage deveria impedir a troca de objetos existentes pelo fornecedor (e, idealmente, por qualquer cliente).

**Caminho no código**

- **entrypoint** `supabase/migrations/20261026_produto_entrega_fornecedor_sql_editor.sql:26` (policy entregas_docs_ler) — SELECT liberado a quem vê o produto: exists em contratos_produtos sob a RLS cp_readonly → contratos_select. É necessário para listar e para o UPDATE com RETURNING do Storage.
- **propagation** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:354` (policy contratos_select) — contratos_select inclui fn_eh_fornecedor_vinculado(contratos.fornecedor_id), mantido na reescrita de 20261126_acessos_b:73-78: o usuário do fornecedor vê o próprio contrato e seus produtos.
- **propagation** `supabase/migrations/20261026_produto_entrega_fornecedor_sql_editor.sql:36` (policy entregas_docs_substituir) — UPDATE com USING e WITH CHECK = fn_entregas_docs_pode_enviar(name), sem estado da entrega nem autoria.
- **propagation** `supabase/migrations/20261026_produto_entrega_fornecedor.sql:531` (fn_entregas_docs_pode_enviar) — Verdadeira quando cp.id = fn_produto_id_do_path(name) e fn_pode_registrar_entrega(cp.contrato_id), que (linhas 168-177) aceita o fornecedor ativo do contrato. A reescrita de 20261127_acessos_d:164 só muda o ramo de perfil.
- **propagation** `js/produtos.js:1647` (envio da nota técnica) — A nota técnica do responsável fica na mesma pasta: produtos/<produto_id>/nota-tecnica-<ts>_<nome>.pdf.
- **propagation** `supabase/migrations/20261130_produto_conferencia.sql:274` (fn_trg_entrega_exige_nota) — A avaliação exige só que v_ult.caminho seja igual ao caminho gravado; o SHA-256 da conferência não é comparado com o conteúdo atual.
- **sink** `supabase/functions/publico-produto/index.ts:40` (download do PDF publicado) — O site público baixa com service_role o objeto no caminho de fn_publico_arquivo_caminho (20261109_publico_galeria_visualizar.sql:75) e serve o conteúdo trocado.

**Evidências**

- `supabase/migrations/20261026_produto_entrega_fornecedor_sql_editor.sql:16` — Comentário do próprio arquivo: 'Substituir = os mesmos (a tela envia com upsert)' — os mesmos que enviam, inclusive o fornecedor do contrato.
- `supabase/migrations/20261026_produto_entrega_fornecedor.sql:168` — fn_pode_registrar_entrega = fn_pode_avaliar_contrato OR (fn_eh_fornecedor_do_contrato AND usuário ativo).
- `supabase/migrations/20261009_produtos_rls_leitura.sql:28` — cp_readonly: produto legível por quem vê o contrato (exists em contratos).
- `supabase/functions/conferir-nota-tecnica/index.ts:349` — confirmar_aprovacao só confere a senha e grava a confirmação; não baixa nem reconfere o hash da nota.
- `js/produtos.js:1826` — Os documentos de entrega sobem com upsert:true em caminhos já únicos (Date.now()), então a troca de objeto não é necessária ao fluxo normal.
- `supabase/migrations/20261130_produto_conferencia.sql:263` — v_cam := fn_nt_caminho(new.nota_tecnica_url): só o caminho entra na trava.

**Condições**

- authentication_level: Usuário logado e ativo.
- authorization_role: Usuário vinculado (fornecedor_usuarios.ativo) ao fornecedor do contrato do produto; vínculo criado pelo super_admin, por desenho do sistema.
- system_configuration: Estado das policies do repositório com 20261026_produto_entrega_fornecedor_sql_editor.sql aplicado (o CLAUDE.md registra isso na tabela de buckets). Se não estiver aplicado, o próprio arquivo informa que valiam policies só por bucket_id ('Authenticated update entregas-docs'), ainda mais amplas; a conclusão vale nos dois estados.
- data_state: Produto com arquivos já enviados (nota técnica, entrega aprovada ou liberada na Galeria pública).

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário de um fornecedor, logado com a chave anon pública e o próprio JWT, chamando a API de Storage diretamente.

1. Num projeto Supabase de teste local com as migrações e o _sql_editor de 20261026 aplicados, criar o contrato C do fornecedor F, o produto P e o usuário U vinculado a F em fornecedor_usuarios.
2. Como responsável da atividade, enviar a nota técnica para entregas-docs/produtos/P/nota-tecnica-1_a.pdf e um documento de entrega em produtos/P/entrega-1-1_doc.pdf.
3. Logar como U, listar produtos/P/ e enviar PUT sobre os dois caminhos com conteúdo fictício diferente.
4. Baixar como responsável: o conteúdo é o de U, nota_tecnica_conferencias.sha256 não confere com o arquivo e a avaliação com o mesmo caminho segue aceita pelo gatilho.

Entradas:

```
POST /storage/v1/object/list/entregas-docs {"prefix":"produtos/<produto_id>/"}
PUT /storage/v1/object/entregas-docs/produtos/<produto_id>/nota-tecnica-<ts>_<nome>.pdf (corpo: outro PDF)
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): a listagem e a troca passam por entregas_docs_ler e entregas_docs_substituir, porque fn_entregas_docs_pode_enviar devolve verdadeiro para o fornecedor do contrato em qualquer objeto de produtos/<produto_id>/, sem estado da entrega nem autoria. fn_trg_entrega_exige_nota confere só o caminho, e publico-produto serve o conteúdo atual do caminho.

**Correção mínima.** Tirar a troca de objeto do cliente. Mudar a tela para upsert:false (js/produtos.js linhas 1804, 1826 e 2657; os caminhos já são únicos) e restringir entregas_docs_substituir a super_admin por ALTER POLICY. Somar uma policy RESTRITIVA (CREATE POLICY condicional, sem DROP) que impede UPDATE em produtos/%, para que nota técnica e entregas fiquem imutáveis como em contratos-docs/encerramentos. Na trava da avaliação, conferir o SHA-256 do objeto atual (ou o eTag de storage.objects.metadata gravado na conferência) em vez de só o caminho. As policies de storage.objects vão num *_sql_editor.sql (o projeto aplica assim na Cloud); não exige DROP/DELETE.

**Onde entra:** Front (upsert:false) + policies de storage (ALTER POLICY e policy restritiva nova, sem DROP) ⇒ *_sql_editor.sql

Sugestão para `supabase/migrations/20261219_entregas_docs_sem_troca_sql_editor.sql` (rascunho, conferir antes de aplicar):

```sql
begin;
alter policy entregas_docs_substituir on storage.objects to authenticated
  using (bucket_id = 'entregas-docs' and coalesce(public.fn_perfil_atual() = 'super_admin', false))
  with check (bucket_id = 'entregas-docs' and coalesce(public.fn_perfil_atual() = 'super_admin', false));
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='entregas_docs_sem_troca') then
    create policy entregas_docs_sem_troca on storage.objects as restrictive for update to authenticated
      using (not (bucket_id = 'entregas-docs' and name like 'produtos/%'));
  end if;
end $$;
commit;
```

---

## C13 — cron-tarefas: qualquer pessoa com a chave anon pública reenvia, sem limite, o resumo diário de tarefas a todos os responsáveis

`supabase/functions/cron-tarefas:sem-autenticacao-sem-idempotencia`

**Severidade:** Média (probabilidade alta; impacto média). **Confiança:** média.

- Probabilidade: Sem autenticação além da chave anon pública; uma chamada HTTP basta e pode ser repetida.
- Impacto: Inundação de e-mail para a equipe a partir da conta institucional e consumo da cota de envio compartilhada; não expõe dado a terceiros (cada um recebe as próprias tarefas).
- Confiança: Caminho completo no código e no cron versionado; supõe que a versão publicada é a do repositório.

**O que acontece.** A Edge Function cron-tarefas ignora a requisição (handler sem parâmetro), não confere quem chama e não registra que o resumo do dia já saiu. O job do pg_cron a chama com o JWT anon, o mesmo publicado em js/config.js, logo o gateway aceita esse JWT de qualquer pessoa. Cada chamada envia, pela conta Gmail institucional, um e-mail a cada usuário ativo responsável por tarefa/subtarefa aberta com prazo até amanhã. Repetida em laço, inunda as caixas da equipe e consome a cota de envio da conta que também manda links de senha, cadeias de aprovação, presença e comunicados.

**Causa.** Deno.serve(async () => …) em supabase/functions/cron-tarefas/index.ts:47 não lê a requisição nem tem marca de envio por (usuário, dia); o cron foi desenhado para chamar com o JWT anon (20260919_cron_tarefas.sql:14), que é público.

**Como deveria ser.** O resumo deve sair no máximo uma vez por pessoa por dia e só por disparo do agendador (segredo próprio do cron ou service_role), nunca por chamada anônima.

**Caminho no código**

- **entrypoint** `supabase/functions/cron-tarefas/index.ts:47` (Deno.serve) — Handler sem parâmetro de requisição: nenhuma autenticação/autorização própria.
- **propagation** `supabase/functions/cron-tarefas/index.ts:58` (consulta tarefa_participantes) — Com service_role lista responsáveis e tarefas com prazo até amanhã; subtarefas em l. 79-84.
- **sink** `supabase/functions/cron-tarefas/index.ts:124` (transporter.sendMail) — Um e-mail por pessoa pela conta Gmail institucional, a cada chamada, sem registro de envio.

**Evidências**

- `supabase/migrations/20260919_cron_tarefas.sql:14` — O job envia 'Authorization: Bearer <JWT anon>'; se o cron funciona, o gateway aceita o JWT anon.
- `js/config.js:3` — O mesmo JWT anon é público no front.
- `supabase/functions/_shared/autorizacao.ts:3` — Comentário do projeto: verify_jwt só exige um JWT válido e a chave anon é um JWT válido.
- `supabase/functions/cron-tarefas/index.ts:119` — Promise.allSettled(alvos.map(... sendMail ...)) sem marca de 'já enviado hoje'.

**Condições**

- authentication_level: Nenhuma conta: basta o JWT anon público de js/config.js.
- data_state: Usuários ativos responsáveis por tarefa/subtarefa aberta com prazo até amanhã (estado normal do painel).
- third_party_dependency: O esgotamento da cota diária do Gmail depende do limite do provedor; o reenvio ilimitado em si decorre do código.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Visitante anônimo que copiou a chave anon do site.

1. Num projeto Supabase de teste com dados fictícios, publicar cron-tarefas com SMTP de captura local.
2. Criar 2 usuários fictícios ativos responsáveis por tarefas com prazo hoje.
3. Enviar duas vezes a chamada acima com o JWT anon do projeto de teste.
4. Observar que cada chamada devolve {ok:true, usuarios:2, enviados:2} e que cada usuário recebe 2 e-mails.

Entradas:

```
POST /functions/v1/cron-tarefas  Authorization: Bearer <SUPABASE_ANON_KEY de js/config.js>  Content-Type: application/json  {}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): o handler não lê a requisição nem guarda estado de envio; cada chamada aceita pelo gateway (o anon é aceito, como o próprio cron pressupõe) reenvia o resumo a todos os responsáveis com prazo até amanhã (l. 57-129).

**Correção mínima.** Fechar a função ao chamador anônimo e torná-la idempotente: exigir segredo do cron (cabeçalho x-cron-secret = Deno.env CRON_SECRET, com o job lendo o valor do vault.decrypted_secrets) ou ehServiceRole(req); registrar envio em tabela nova tarefa_digest_envios (usuario_id, dia, PK) com insert … on conflict do nothing e só enviar a quem foi inserido. Migração só com create table/insert e cron.schedule com o mesmo nome (sem DROP/DELETE). Aplicar o mesmo segredo aos demais crons.

**Onde entra:** Edge Function + migração (tabela nova, cron.schedule) — cabe no apply_migration

Sugestão para `supabase/functions/cron-tarefas/index.ts` (rascunho, conferir antes de aplicar):

```ts
Deno.serve(async (req) => {
  const segredo = Deno.env.get('CRON_SECRET') || ''
  if (!segredo || req.headers.get('x-cron-secret') !== segredo) {
    return new Response('unauthorized', { status: 401 })
  }
  // ... montar porUser como hoje; antes de enviar, gravar (usuario_id, hoje) em tarefa_digest_envios
  // com ignoreDuplicates e enviar só aos que foram inseridos agora
})
```

---

## C14 — enviar-email-produto: qualquer usuário logado dispara e-mails de aprovação/pagamento/devolução de qualquer produto e envia à UNESCO os documentos de uma entrega não aprovada

`supabase/functions/enviar-email-produto:evento-sem-autorizacao`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Basta uma conta logada e ids que o fornecedor vinculado já conhece; sem limite de frequência.
- Impacto: E-mails oficiais falsos de aprovação/pagamento ao fornecedor e à UNESCO, envio a parceiro externo de documentos de entrega ainda não aprovada e bloqueio do reenvio legítimo pelo log forjado; não dá acesso a dados além dos que o chamador escolhe enviar.
- Confiança: Fluxo inteiro no arquivo; nenhuma camada anterior recusa um JWT de usuário válido, qualquer que seja o verify_jwt.

**O que acontece.** Fora do ramo reenviar_unesco, a Edge Function só confere que o token pertence a algum usuário do Auth (auth.getUser). O evento ('entregue', 'aprovado', 'aprovado_parcial', 'devolvido', 'pago') e o entrega_id vêm do corpo e não são confrontados com a situação do produto/entrega nem com permissão sobre o contrato. Com service_role por trás, qualquer conta (ex.: usuário vinculado a fornecedor, que conhece os ids do próprio produto e da própria entrega em análise) faz sair, pela conta institucional: ao fornecedor 'Produto Nº X — APROVADO integralmente… encaminhado para pagamento' ou 'Pagamento confirmado'; aos responsáveis 'Aprovação registrada'/'Pagamento'; às caixas fixas da UNESCO o e-mail de encaminhamento com a nota técnica e os entrega_documentos da entrega indicada, mesmo em análise. O envio fica em produto_notif_log com UNESCO 'ok' e enviado_por = chamador, o que depois faz o reenvio legítimo ser recusado (409 'já recebido').

**Causa.** O handler autentica mas não autoriza: após getUser (l. 251) monta destinatários e anexos; a regra fn_pode_avaliar_contrato/perfil e a exigência de produto aprovado só existem dentro de `if (reenvio)` (l. 272-286). A entrega é carregada por id e produto (l. 289-295) sem filtrar situacao; só a busca sem entrega_id filtra 'aprovada'.

**Como deveria ser.** Cada aviso só deveria sair por quem praticou o ato (quem registrou a entrega, quem avaliou com nota técnica e senha, o financeiro que pagou) e só quando a entrega/produto está na situação anunciada; idealmente por fila preenchida pelo banco, como tarefa_email_fila.

**Caminho no código**

- **entrypoint** `supabase/functions/enviar-email-produto/index.ts:233` (Deno.serve) — Lê produto_id, evento, entrega_id e reenviar_unesco do corpo JSON.
- **propagation** `supabase/functions/enviar-email-produto/index.ts:251` (Deno.serve) — Único controle fora do reenvio: supabase.auth.getUser(jwt) com o cliente service_role; qualquer usuário do Auth passa (a chave anon, sem usuário, recebe 401).
- **propagation** `supabase/functions/enviar-email-produto/index.ts:290` (Deno.serve) — Carrega com service_role a entrega indicada pelo chamador, em qualquer situação, com seus entrega_documentos.
- **propagation** `supabase/functions/enviar-email-produto/index.ts:402` (Deno.serve) — Monta para o fornecedor o texto 'APROVADO'/'Pagamento confirmado'/'Devolvido' conforme o evento escolhido.
- **sink** `supabase/functions/enviar-email-produto/index.ts:416` (Deno.serve) — Para 'aprovado'/'aprovado_parcial' empurra o e-mail às caixas UNESCO_EMAILS com os anexos de montarAnexos(), envia por SMTP e grava produto_notif_log com enviado_por do chamador (l. 466).

**Evidências**

- `supabase/functions/enviar-email-produto/index.ts:272` — Checagem de permissão (fn_pode_avaliar_contrato/coordenação) e de produto aprovado existe só no ramo `if (reenvio)`.
- `supabase/functions/enviar-email-produto/index.ts:236` — Eventos aceitos incluem aprovado, aprovado_parcial, devolvido e pago, sem vínculo com o estado do produto.
- `supabase/functions/enviar-email-produto/index.ts:13` — Destinatários externos fixos da UNESCO.
- `supabase/functions/enviar-email-produto/index.ts:368` — Baixa com service_role cada entrega_documentos da entrega indicada e anexa ao e-mail da UNESCO.
- `supabase/functions/enviar-email-produto/index.ts:314` — O reenvio legítimo consulta produto_notif_log e recusa (409) se a UNESCO consta como 'ok' — o log forjado bloqueia o reenvio.

**Condições**

- authentication_level: JWT de qualquer usuário do Auth do projeto (inclui visualizador, consultor externo e usuário vinculado a fornecedor).
- data_state: Conhecer produto_id (e opcionalmente entrega_id). O fornecedor vinculado vê os próprios; produtos publicados aparecem como obra_id na Galeria pública.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário vinculado ao fornecedor do contrato (ou visualizador sem vínculo) usando a própria sessão.

1. Num projeto Supabase de teste com dados fictícios, crie contrato com fornecedor (e-mail de teste), um produto 'em_analise' e uma entrega 'em_analise' com 1 entrega_documentos no bucket entregas-docs.
2. Troque UNESCO_EMAILS e o SMTP por caixas de captura locais; crie um usuário de baixo privilégio sem vínculo de avaliação.
3. Chame a função com o payload usando o JWT desse usuário.
4. Verifique os e-mails 'APROVADO integralmente' ao fornecedor, 'Aprovação registrada' aos responsáveis e o encaminhamento à 'UNESCO' com o documento anexado; confira a linha em produto_notif_log em nome do chamador e que a situação da entrega não mudou.

Entradas:

```
POST /functions/v1/enviar-email-produto  Authorization: Bearer <JWT do usuário do fornecedor>  {"produto_id":"<uuid do produto em_analise>","evento":"aprovado","entrega_id":"<uuid da entrega em_analise desse produto>"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): fora do ramo de reenvio o único controle é getUser(jwt) (l. 251); para evento 'aprovado' com entrega_id o código carrega a entrega sem filtrar situação (l. 289-295), monta e-mails aos responsáveis (l. 384-389), ao fornecedor (l. 399-404) e às caixas da UNESCO com os anexos da entrega (l. 410-417), envia por SMTP e grava produto_notif_log com enviado_por do chamador (l. 455-467).

**Correção mínima.** Na Edge Function, trocar o getUser por usuarioLogado(req, supabase) (recusa conta inativa) e autorizar por evento com clienteDoUsuario(req): 'entregue' → fn_pode_registrar_entrega(contrato) e entrega 'em_analise'; 'aprovado'/'aprovado_parcial' → entrega 'aprovada' e (fn_pode_avaliar_contrato ou super_admin/coordenação); 'devolvido' → fn_pode_avaliar_contrato e entrega 'devolvida'; 'pago' → super_admin/financeiro com o módulo e produto 'pago'. Recusar entrega_id cuja situação não corresponda. Alternativa: fila preenchida por gatilho (padrão tarefa_email_fila + drenar). Sem migração com DROP/DELETE.

**Onde entra:** Edge Function — sem migração

Sugestão para `supabase/functions/enviar-email-produto/index.ts` (rascunho, conferir antes de aplicar):

```ts
const u = await usuarioLogado(req, supabase)
const cli = clienteDoUsuario(req)
const cid = p.contratos?.id
const [{ data: podeAval }, { data: podeReg }] = await Promise.all([
  cli.rpc('fn_pode_avaliar_contrato', { p_contrato_id: cid }),
  cli.rpc('fn_pode_registrar_entrega', { p_contrato_id: cid }),
])
const sit = entrega?.situacao
const ok = (evento === 'entregue' && podeReg === true && sit === 'em_analise')
  || (['aprovado','aprovado_parcial'].includes(evento) && sit === 'aprovada' && (podeAval === true || ['super_admin','coordenacao'].includes(u.perfil)))
  || (evento === 'devolvido' && sit === 'devolvida' && podeAval === true)
  || (evento === 'pago' && p.situacao === 'pago' && ['super_admin','financeiro'].includes(u.perfil))
if (!ok) return resposta({ ok: false, error: 'Sem permissão para este aviso.' }, 403)
```

---

## C15 — Responsável (ou coordenação) troca tarefas.criado_por por UPDATE direto e passa a aprovar a própria entrega e a restringir a tarefa

`tarefas-update-criado_por-sem-guarda`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Basta uma chamada PATCH do PostgREST feita por qualquer responsável de tarefa; não exige segredo.
- Impacto: Quebra a separação entre quem executa e quem aprova, permite fechar achados da Auditoria sem o aprovador e esconder a tarefa do criador e da coordenação, sem registro da troca. O efeito fica restrito ao módulo de tarefas.
- Confiança: A policy, o GRANT, todos os gatilhos de UPDATE em tarefas e as funções de aprovação foram relidos nas versões vigentes. Nenhuma camada versionada protege a coluna.

**O que acontece.** A tabela tarefas tem GRANT de UPDATE em todas as colunas para authenticated (20260906_tarefas.sql:196). A única policy de UPDATE, tarefas_update, exige só fn_tarefa_pode_editar(id), que é verdadeira para o criador, para o participante com papel 'responsavel' e, em tarefa não restrita, para a coordenação e para os responsáveis da atividade. Nenhum gatilho de UPDATE em tarefas olha criado_por: nem as guardas de status, restrita e tipo/comunicado, nem os gatilhos de presença, convidados e auditoria, nem o registro campo a campo de fn_tarefa_registra_edicao, que sequer compara essa coluna. criado_por decide quem aprova, conclui e reabre (fn_tarefa_aprovador), quem muda a marcação restrita (fn_tarefa_guarda_restrita compara com old.criado_por), quem gere a lista de presença e quem edita o rascunho de comunicado. Assim, um responsável faz PATCH criado_por = ele mesmo e conclui a própria entrega por fn_mudar_status_tarefa; em tarefa vinda da Auditoria, isso marca os achados como 'resolvido' via trg_auditoria_tarefa_fluxo. Num segundo PATCH, marca restrita=true e tira a tarefa da vista do criador original e da coordenação. A troca do criador não deixa linha em tarefa_historico.

**Causa.** A policy tarefas_update e o GRANT UPDATE sobre a tabela inteira liberam a escrita direta em tarefas. Nenhum gatilho torna criado_por imutável (as guardas cobrem só status, restrita e tipo/comunicado) e o histórico não registra essa coluna. Mesmo assim, criado_por é o atributo que dá o poder de aprovar, de controlar a restrição e de gerir.

**Como deveria ser.** Pela migração 20260928_tarefa_conclusao_aprovada.sql e pelo CLAUDE.md, quem conclui, aprova e reabre é o criador. O responsável só envia para revisão, só o criador (ou super_admin) muda a marcação restrita, e o banco registra toda alteração da tarefa. criado_por deveria ser imutável para usuário logado.

**Caminho no código**

- **entrypoint** `supabase/migrations/20260906_tarefas.sql:180` (policy tarefas_update) — UPDATE de qualquer coluna para quem passa em fn_tarefa_pode_editar(id). Nenhuma migração posterior altera esta policy nem o GRANT da linha 196.
- **propagation** `supabase/migrations/20260925_tarefas_restritas.sql:34` (fn_tarefa_pode_editar (versão vigente)) — Passam o criador, o participante com papel 'responsavel', o super_admin e, se a tarefa não é restrita, a coordenação e os responsáveis da atividade.
- **propagation** `supabase/migrations/20260926_tarefa_edicao_auditada.sql:33` (fn_tarefa_registra_edicao) — Compara título, descrição, prioridade, datas, atividade, fornecedor, notificar e dados_tipo. criado_por não entra, então a troca não gera histórico.
- **propagation** `supabase/migrations/20260928_tarefa_conclusao_aprovada.sql:30` (fn_tarefa_aprovador) — Aprovador = t.criado_por = auth.uid() (ou super_admin com criador inativo). Depois da troca, o responsável vira aprovador.
- **propagation** `supabase/migrations/20260925_tarefas_restritas.sql:75` (fn_tarefa_guarda_restrita) — Barra quem é diferente de old.criado_por. Num segundo UPDATE, old.criado_por já é o atacante e restrita=true passa.
- **sink** `supabase/migrations/20261125_tarefas_email_subtarefa_avisos.sql:141` (fn_mudar_status_tarefa (versão vigente)) — v_aprov := fn_tarefa_aprovador. Com v_aprov verdadeiro, 'concluida' é aceita (linha 145) e gravada (linha 180), o que dispara trg_auditoria_tarefa_fluxo.

**Evidências**

- `supabase/migrations/20260906_tarefas.sql:196` — grant select, update on public.tarefas to authenticated (todas as colunas). Não há revoke posterior no repositório.
- `supabase/migrations/20261213_tarefa_comunicados.sql:139` — fn_tarefa_comunicado_guarda lista as colunas protegidas do comunicado e não inclui criado_por.
- `supabase/migrations/20261213_tarefa_comunicados.sql:104` — fn_comunicado_pode_editar decide por t.criado_por = auth.uid().
- `supabase/migrations/20261128_ia_propostas_tarefa.sql:334` — fn_auditoria_tarefa_fluxo: tarefa ligada a achados que passa a 'concluida' marca auditoria_registros como 'resolvido'.
- `supabase/migrations/20261128_presenca_reunioes.sql:219` — fn_presenca_pode_gerir também dá a gestão a t.criado_por.
- `supabase/migrations/20260925_tarefa_tipos.sql:188` — Quando há responsáveis indicados, fn_criar_tarefa não põe o criador como participante. Depois da troca e da restrição, o criador original deixa de ver a tarefa.

**Condições**

- authentication_level: Usuário autenticado e ativo.
- authorization_role: Participante 'responsavel' da tarefa ou, em tarefa não restrita, coordenação ou responsável ativo da atividade.
- data_state: Para concluir, subtarefas concluídas e nota. Para fechar achados, tarefa criada por fn_ia_proposta_aprovar (vínculos em auditoria_tarefa_vinculos).

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Técnico designado responsável por uma tarefa criada pela coordenação (por exemplo, a de tratamento de achados da Auditoria), sem poder de aprovação.

1. Num projeto local de teste com as migrações aplicadas, crie os usuários fictícios C (coordenacao) e T (tecnico).
2. Como C, chame fn_criar_tarefa com p_responsaveis = [T].
3. Como T, chame fn_mudar_status_tarefa(..., 'concluida', 'x') e observe a recusa 'Só quem criou a tarefa conclui'.
4. Como T, faça o PATCH de criado_por, repita fn_mudar_status_tarefa('concluida') e faça o PATCH restrita=true.
5. Confira que tarefa_historico não registra a troca de criador e que C não vê mais a tarefa (tarefas_select).

Entradas:

```
PATCH /rest/v1/tarefas?id=eq.<tarefa_id>  {"criado_por":"<uid do técnico>"}
POST /rest/v1/rpc/fn_mudar_status_tarefa  {"p_tarefa_id":"<tarefa_id>","p_status":"concluida","p_nota":"feito"}
PATCH /rest/v1/tarefas?id=eq.<tarefa_id>  {"restrita":true}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): o PATCH passa por tarefas_update, porque fn_tarefa_pode_editar é verdadeira para o responsável. Nenhum gatilho de UPDATE em tarefas olha criado_por e fn_tarefa_registra_edicao não registra a troca. Em seguida, fn_tarefa_aprovador devolve verdadeiro para o técnico, fn_mudar_status_tarefa aceita 'concluida' (resolvendo os achados vinculados) e fn_tarefa_guarda_restrita aceita restrita=true, porque old.criado_por já é o técnico.

**Correção mínima.** Criar um gatilho BEFORE UPDATE OF criado_por que recusa a troca quando auth.uid() não é nulo (create or replace function + create or replace trigger, sem DROP: cabe no apply_migration). Revogar o UPDATE direto de tarefas para authenticated: a tela não faz UPDATE direto em tarefas e tudo passa por RPC SECURITY DEFINER. Acrescentar criado_por a fn_tarefa_registra_edicao e a fn_tarefa_comunicado_guarda. Teste: o responsável faz PATCH criado_por e recebe erro.

**Onde entra:** Migração (gatilho + revoke) — cabe no apply_migration

Sugestão para `supabase/migrations/2026XXXX_tarefa_criador_imutavel.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_tarefa_guarda_criador() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.criado_por is distinct from old.criado_por and auth.uid() is not null then
    raise exception 'tarefa:criador_imutavel';
  end if;
  return new;
end $$;
revoke execute on function public.fn_tarefa_guarda_criador() from public, anon, authenticated;
create or replace trigger trg_tarefa_guarda_criador before update of criado_por on public.tarefas
  for each row execute function public.fn_tarefa_guarda_criador();
revoke update on public.tarefas from authenticated;
```

---

## C16 — valor_usd e valor_brl do TDR são livres e independentes: coordenação libera saldo já contratado e destrava contrato sem remanejamento

`tdrs:valor_usd-valor_brl-desacoplados:razao-e-excedente`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Exige coordenação/super_admin com módulo TDRs (perfil interno privilegiado), mas basta um PATCH sem senha.
- Impacto: Integridade do razão: libera saldo já contratado e destrava contrato acima do TDR sem cobertura; raio limitado ao orçamento das atividades e rastreável em orcamento_eventos/contrato_coberturas.
- Confiança: Policy tdrs_update e todos os gatilhos de tdrs que tocam valor estão no repositório; o UPDATE direto em tdrs é o caminho usado pela própria tela.

**O que acontece.** O razão debita o TDR por tdrs.valor_usd (vw_orcamento_debitos, vw_saldo_atividade) e a trava de saldo fn_trg_verificar_saldo só olha aumento de valor_usd; o excedente do contrato sobre o TDR, que trava o contrato em 'aguardando_cobertura' até um remanejamento, é medido contra tdrs.valor_brl (fn_cob_excedente_brl). Os dois campos são gravados pelo cliente (js/tdrs.js calcula o US$ no navegador) e nenhum gatilho os amarra ou congela depois da contratação (o único congelamento é durante pedido de cancelamento). Coordenação/super_admin com módulo TDRs, por PATCH direto sem senha: (a) baixa só valor_usd de um TDR contratado (ex.: 0,01) — fn_trg_tdr_exige_valor não confere mudança só de US$, fn_trg_verificar_saldo retorna em redução, o débito some e nenhum excedente é criado, liberando saldo já contratado sem fn_liberar_economia_tdr; (b) sobe só valor_brl — fn_trg_verificar_saldo não vê aumento de US$, fn_trg_tdr_cobertura_pos registra excedente menor (delta_usd negativo) e fn_cob_reavaliar devolve o contrato travado ao status anterior, sem remanejamento e sem saldo livre. Os efeitos ficam rastreáveis em orcamento_eventos e contrato_coberturas, mas não são impedidos.

**Causa.** Dupla unidade sem fonte única no servidor: tdrs.valor_usd (débito do razão) e tdrs.valor_brl (base do excedente) são campos independentes vindos do navegador; fn_trg_verificar_saldo só bloqueia aumento de valor_usd, fn_trg_tdr_exige_valor só exige > 0, e a policy tdrs_update deixa a coordenação editar valores em qualquer fase.

**Como deveria ser.** US$ do TDR derivado no banco do R$ pela PTAX (regra 'cotação nunca vem do navegador' da rem_09), aumento de TDR sempre conferido contra o saldo livre e redução de TDR contratado só pelos caminhos auditados (economia/cancelamento), sem baixar abaixo do contratado.

**Caminho no código**

- **entrypoint** `supabase/migrations/20261129_tdr_00_fluxo_fases.sql:64` (policy tdrs_update) — Coordenação/super_admin com módulo tdrs atualiza qualquer TDR em qualquer fase (fn_tdr_pode_editar, linha 44).
- **propagation** `supabase/migrations/20261020_tdr_valor_obrigatorio.sql:8` (fn_trg_tdr_exige_valor) — Só recusa valores ≤ 0 (e só em insert, mudança de valor_brl ou de fase); 0,01 ou mudança apenas de valor_usd passam.
- **propagation** `supabase/migrations/20261022_tdr_saldo_execucao_direta.sql:34` (fn_trg_verificar_saldo) — Se valor_usd não aumenta (redução ou mudança só de valor_brl) retorna sem checar saldo.
- **propagation** `supabase/migrations/20261003_rem_05_cobertura_contrato.sql:193` (fn_cob_excedente_brl) — Excedente = Σ contratos − tdrs.valor_brl (R$), independente do valor_usd debitado.
- **propagation** `supabase/migrations/20261003_rem_05_cobertura_contrato.sql:517` (fn_trg_tdr_cobertura_pos) — Mudança de valor_brl registra 'tdr_alterado' com delta_usd negativo (fn_cob_registrar, linha 232) e chama fn_cob_reavaliar.
- **sink** `supabase/migrations/20261003_rem_05_cobertura_contrato.sql:318` (fn_cob_reavaliar) — Contrato sai de aguardando_cobertura e pedidos de cobertura são cancelados; o débito do TDR em vw_orcamento_debitos (linha 106) cai com o valor_usd reduzido.

**Evidências**

- `js/tdrs.js:1047` — A tela grava valor_usd = valor_brl / taxaSalvar calculado no navegador por UPDATE direto em tdrs (prova o grant e o caminho de cliente).
- `js/tdrs.js:984` — Cotação padrão fixa 5,87 no navegador.
- `supabase/migrations/20261003_rem_08_painel_excedente.sql:36` — Painel oficial compromete Σ tdrs.valor_usd, sem conferir com valor_brl.
- `supabase/migrations/20261003_rem_09_ptax_liberacoes.sql:4` — Regra do projeto 'cotação nunca vem do navegador', aplicada só às liberações.
- `supabase/migrations/20261012_tdr_cancelamento.sql:241` — Único congelamento de valor do TDR: durante pedido de cancelamento em aprovação.

**Condições**

- authorization_role: Coordenação ou super_admin ativo com módulo 'tdrs' (qualquer fase); técnico ligado ao TDR só em rascunho/pendente_correcao.
- data_state: TDR não cancelado e sem pedido de cancelamento em aprovação; para destravar, contrato da atividade em aguardando_cobertura ligado ao TDR.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário de coordenação com módulo TDRs usando o próprio JWT no PostgREST, sem Edge Function de senha nem cadeia de remanejamento.

1. Num banco local de teste com as migrações e o stub, criar atividade com dotação, TDR (R$ 100.000 / US$ 18.000) e contrato de R$ 150.000 ligado a ele que fique aguardando_cobertura por falta de saldo.
2. Como coordenação com módulo tdrs, enviar o 2º PATCH e conferir contratos.status e contrato_coberturas.
3. Enviar o 1º PATCH num TDR contratado e comparar fn_cob_livre, vw_orcamento_atividade.saldo_usd e vw_saldo_atividade.saldo_livre_usd antes e depois.

Entradas:

```
PATCH /rest/v1/tdrs?id=eq.<tdr contratado> {"valor_usd":0.01}
PATCH /rest/v1/tdrs?id=eq.<tdr do contrato travado> {"valor_brl":99999999}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): o PATCH de valor_brl passa em todas as guardas, gera lançamento 'tdr_alterado' com delta_usd negativo e fn_cob_reavaliar devolve o contrato ao status anterior; o PATCH de valor_usd (redução) passa e o débito da atividade cai sem excedente correspondente, aumentando o saldo livre usado por TDR novo e remanejamento.

**Correção mínima.** Amarrar o US$ ao R$ no banco: gatilho BEFORE INSERT OR UPDATE OF valor_brl, valor_usd em tdrs que, com auth.uid() não nulo, recusa mudança só de valor_usd e recalcula valor_usd := round(valor_brl / PTAX de fn_cotacao_usd(null), 2) gravando cotacao_registro/cotacao_data (padrão da rem_09); e recusar reduzir valor_brl abaixo de Σ contratos não cancelados do TDR fora das funções de economia/cancelamento (TDR_ABAIXO_DO_CONTRATADO). Função SECURITY DEFINER com revoke de public, anon, authenticated. Só create or replace function/trigger, sem DROP/DELETE. Regressão: PATCH só de valor_usd recusado; PATCH de valor_brl ajusta o US$ e a trava de saldo passa a ver o aumento.

**Onde entra:** Migração (create or replace function/trigger) — cabe no apply_migration

Sugestão para `supabase/migrations/2026XXXX_tdr_usd_pela_ptax.sql` (rascunho, conferir antes de aplicar):

```sql
create or replace function public.fn_trg_tdr_usd_ptax()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_cot record;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' and new.valor_usd is distinct from old.valor_usd and new.valor_brl is not distinct from old.valor_brl then
    raise exception 'TDR_USD_PTAX: o valor em US$ é calculado pela PTAX a partir do valor em R$.';
  end if;
  if new.valor_brl is not null and (tg_op = 'INSERT' or new.valor_brl is distinct from old.valor_brl) then
    select * into v_cot from public.fn_cotacao_usd(null);
    new.valor_usd := round(new.valor_brl / v_cot.ptax_venda, 2);
    new.cotacao_registro := v_cot.ptax_venda; new.cotacao_data := v_cot.data_cotacao;
  end if;
  return new;
end $$;
revoke all on function public.fn_trg_tdr_usd_ptax() from public, anon, authenticated;
create or replace trigger trg_tdr_usd_ptax before insert or update of valor_brl, valor_usd on public.tdrs
  for each row execute function public.fn_trg_tdr_usd_ptax();
```

---

## C17 — enviar-email-viagem não confere quem chama: qualquer portador de JWT (até a chave anon) faz sair à UNESCO 'Protocolo aprovado — providenciar SPDs' com CPF e passaporte de protocolo não aprovado

`viagens/enviar-email-viagem-sem-autorizacao`

**Severidade:** Média (probabilidade média; impacto média). **Confiança:** alta.

- Probabilidade: Exige só um JWT aceito pelo gateway e o id de um protocolo que o próprio solicitante conhece.
- Impacto: Ordem operacional falsa enviada pela conta oficial ao parceiro que emite bilhetes e diárias, contornando a aprovação segregada com senha, e reenvio de CPF/passaporte; os lançamentos no banco não mudam.
- Confiança: Handler inteiro no repositório sem ramo de autorização; o resultado não depende do valor de verify_jwt.

**O que acontece.** A Edge Function enviar-email-viagem recebe protocolo_id e evento e, com o cliente service_role, monta e envia e-mails sem ler o Authorization, sem conferir perfil, vínculo ou a situação do protocolo. Para 'aprovado' ou 'notificar_unesco' envia a m.lang@unesco.org o pedido formal 'O Protocolo de viagem abaixo foi aprovado pela gestão do Projeto. Solicitamos as providências para emissão dos SPDs', com CPF, passaporte e trechos de cada viajante, além de 'APROVADO' ao criador e 'Viagem confirmada' aos viajantes. A regra de negócio exige decisão do super_admin fora do protocolo, com senha (fn_viagem_decidir), e a tela só chama o e-mail depois disso. O solicitante de um protocolo em 'solicitado' (que conhece o próprio id) contorna a segregação perante a UNESCO. 'em_prestacao' emite tokens de prestação fora da fase.

**Causa.** supabase/functions/enviar-email-viagem/index.ts (handler l. 444-580) não chama usuarioLogado/clienteDoUsuario nem confere perfil, vínculo ou se o evento corresponde a viagem_protocolos.situacao antes de enviar com service_role.

**Como deveria ser.** Só usuário ativo autorizado dispara o e-mail (super_admin/coordenação para eventos de gestão; criador só para 'solicitado'), e o evento precisa corresponder à situação gravada: 'aprovado'/'notificar_unesco' só com situacao='aprovado' e decisão em viagem_decisoes.

**Caminho no código**

- **entrypoint** `supabase/functions/enviar-email-viagem/index.ts:448` (Deno.serve) — protocolo_id e evento lidos do corpo; Authorization nunca é lido.
- **propagation** `supabase/functions/enviar-email-viagem/index.ts:453` (Deno.serve) — Cliente service_role lê o protocolo com viajantes, CPF, passaporte e trechos, sem filtrar situação.
- **propagation** `supabase/functions/enviar-email-viagem/index.ts:499` (Deno.serve) — Monta e-mails ao criador e aos viajantes conforme o evento escolhido pelo chamador.
- **sink** `supabase/functions/enviar-email-viagem/index.ts:532` (Deno.serve) — evento 'aprovado'|'notificar_unesco' ⇒ envio a m.lang@unesco.org com tplCoordenadorUnesco, enviado por transporter.sendMail (l. 555).

**Evidências**

- `supabase/functions/enviar-email-viagem/index.ts:530` — Condição só pelo evento do corpo.
- `supabase/functions/enviar-email-viagem/index.ts:431` — Texto à UNESCO afirma aprovação pela gestão e pede emissão dos SPDs.
- `supabase/functions/enviar-email-viagem/index.ts:393` — Corpo à UNESCO traz CPF (e passaporte, l. 384-386) de cada viajante.
- `js/viagens.js:2697` — Fluxo normal: e-mail 'aprovado' só depois de viDecidir (senha no servidor); o servidor não repete a regra.
- `supabase/functions/_shared/autorizacao.ts:3` — O próprio projeto documenta que o gateway aceita a chave anon como JWT válido; sem checagem interna a função fica aberta.
- `supabase/functions/enviar-email-viagem/index.ts:511` — Evento 'em_prestacao' emite token de prestação para viajantes em qualquer situação.

**Condições**

- authentication_level: Qualquer JWT aceito pelo gateway: sessão de qualquer usuário, ou a própria chave anon pública (com verify_jwt true ou false).
- data_state: Conhecer um protocolo_id (UUID): o solicitante conhece o do próprio protocolo.

**Como reproduzir com segurança (em projeto de teste, nunca em produção)**

Quem ataca: Usuário comum (ex.: técnico que criou um protocolo ainda em 'solicitado').

1. Num projeto Supabase de teste, publicar a função com SMTP de captura e trocar 'm.lang@unesco.org' por caixa fictícia.
2. Criar, com dados fictícios, um usuário 'tecnico' e um protocolo dele em situacao='solicitado' com um viajante (CPF fictício).
3. Enviar a requisição acima.
4. Conferir na caixa fictícia o e-mail 'Protocolo … aprovado — Providenciar …' com o CPF fictício, e que viagem_protocolos.situacao segue 'solicitado' e viagem_decisoes não tem 'aprovar'.

Entradas:

```
POST /functions/v1/enviar-email-viagem  Authorization: Bearer <JWT do usuário comum ou chave anon>  Content-Type: application/json  {"protocolo_id":"<uuid do protocolo em 'solicitado'>","evento":"aprovado"}
```

Resultado: Determinado por leitura do código (nenhuma execução nesta rodada): o handler não lê Authorization nem a situação; para evento='aprovado' adiciona sempre o envio a m.lang@unesco.org com tplCoordenadorUnesco (l. 530-533) e chama transporter.sendMail (l. 553-562), devolvendo {ok:true}, para qualquer protocolo_id existente, sem passar por fn_viagem_decidir.

**Correção mínima.** Na Edge Function: obter o usuário com usuarioLogado(req, supabase) (_shared/autorizacao.ts) e recusar sem sessão; ler situacao e criado_por; permitir 'solicitado' ao criador ou gestor com protocolo em 'solicitado'; 'aprovado'/'notificar_unesco' só a super_admin/coordenação ativos com fn_usuario_modulo(uid,'viagens'), situacao='aprovado' e linha 'aprovar' em viagem_decisoes; os demais eventos só com a situação correspondente. Sem migração (nenhum DROP/DELETE).

**Onde entra:** Edge Function — sem migração

Sugestão para `supabase/functions/enviar-email-viagem/index.ts` (rascunho, conferir antes de aplicar):

```ts
const usuario = await usuarioLogado(req, supabase)
const { data: p } = await supabase.from('viagem_protocolos').select('situacao, criado_por').eq('id', protocolo_id).single()
const SIT: Record<string,string> = { solicitado:'solicitado', aprovado:'aprovado', notificar_unesco:'aprovado', rejeitado:'rejeitado', cancelado:'cancelado', em_prestacao:'em_prestacao', realizado:'realizado' }
if (!p || SIT[evento] !== p.situacao) throw new SemAcesso('Evento não corresponde à situação.', 409)
const gestor = ['super_admin','coordenacao'].includes(usuario.perfil)
if (evento !== 'solicitado' && !gestor) throw new SemAcesso('Sem permissão.')
if (evento === 'solicitado' && p.criado_por !== usuario.id && !gestor) throw new SemAcesso('Sem permissão.')
```

---
