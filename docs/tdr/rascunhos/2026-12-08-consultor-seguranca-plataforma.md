# Rascunho de TDR — Consultor individual em segurança da plataforma de gestão

Rascunho de 08/12/2026, no **modelo oficial PF** (`pf_ci_produto`: edital de consultor individual, modalidade Produto, TR no Anexo I).
Ele serve para colar seção por seção na aba **Documento** do TDR, depois de cadastrado.

> ⚠️ **Base ainda não conferida.** O pedido foi usar o TDR **2.1.4-005** como base, mas ele só está no banco e a conexão com o Supabase
> falhou na sessão que escreveu este rascunho. Ao conseguir ler o 2.1.4-005, alinhar com ele:
> - o tom e os textos institucionais (contexto do Programa, insumos, acompanhamento);
> - o nível, a duração e a faixa de valor;
> - a tabela de critérios e as etapas de seleção.
>
> Os pontos marcados **[DECIDIR]** dependem do dono ou da coordenação.

---

## 0. Antes de cadastrar — decisões e cuidados

### 0.1 O edital é público: não descrever as falhas
O TR vai para o portal Roster da UNESCO. Por isso ele **não** pode dizer quais controles falham, onde estão nem como explorá-los.
O texto abaixo fala só em "pontos de melhoria identificados em auditoria interna". O relatório completo
(`docs/seguranca/auditoria-2026-12-08/`) é entregue **somente depois da assinatura do contrato e do termo de confidencialidade**
(ver 1.5 e 1.8).

### 0.2 Não esperar a contratação para fechar os riscos altos
A seleção de consultor individual leva semanas: publicação ou consulta ao Roster, avaliação, entrevista e contrato. Os **5 achados de
severidade alta** são correções pequenas e devem ser feitas **já**, pela equipe da plataforma. O desenho abaixo prevê que o consultor:
- **verifique de forma independente** o que já foi corrigido;
- trate o restante;
- examine as áreas que a auditoria não cobriu.

Assim o TDR continua válido seja qual for o estado das correções quando o contrato for assinado.

### 0.3 Decisões pendentes
| # | Decisão | Por quê |
|---|---|---|
| D1 | **Atividade (linha do orçamento)** que paga o TDR | O TDR só nasce se o valor couber no **saldo livre** da atividade (trava `fn_trg_verificar_saldo`). Se não couber, é preciso remanejamento antes |
| D2 | **Valor total (R$)** | Obrigatório para o TDR nascer (`TDR_SEM_VALOR`). A tabela do item 2 traz a divisão em %; os valores saem dela |
| D3 | **Nível** do consultor | O modelo traz "Nível 3 - Superior" por padrão. Para segurança de aplicações, a vaga é de perfil sênior: conferir no 2.1.4-005 e na tabela da UNESCO |
| D4 | **Propriedade intelectual do código** | A plataforma tem licença proprietária do autor (`LICENSE`). As condições gerais do contrato de consultor individual da UNESCO costumam ceder à Organização os direitos sobre os produtos. Confirmar com a UNESCO **antes de publicar** como ficam as correções feitas no software de terceiro. Sugestão de texto no item 1.8 |
| D5 | **Seleção pelo Roster ou com publicação** | O padrão do modelo é "Não haverá publicação do edital — seleção com base no banco de currículos do Roster". Para segurança, a entrevista técnica é recomendada (item 7) |

### 0.4 Passo a passo no sistema
1. **TDRs › Novo TDR**: tipo **PF**, atividade escolhida em D1 e **Valor R$** (D2). O TDR PF já nasce no modelo oficial.
2. Abrir o TDR › aba **Documento**. Em cada seção, usar **Editar** e colar o texto abaixo. Quadros e tabelas (quadro de dados, item 2,
   item 6 e item 7) se preenchem pelo editor do próprio quadro.
3. Conferir que o quadro "Pendências" está vazio. A soma dos produtos tem de ser igual ao valor do TDR, os prazos crescentes e até a
   duração, os critérios somando 100 e as etapas até 30%.
4. **Submeter**: a fase muda pela senha (`tdr-fase`), e o agente de IA analisa.

---

## Quadro de dados (não vai para o edital publicado)

| Campo | Valor sugerido |
|---|---|
| Área de atuação (Position) | Consultoria em segurança de aplicações web e proteção de dados |
| Modalidade de contrato | Produto |
| Número de vagas | 1 |
| Nível | **[DECIDIR — D3]** |
| Local(is) de execução | Remoto, com reuniões virtuais com a equipe da SEMA/AC (Rio Branco – AC) |
| Modalidade de trabalho | Remoto |
| Duração do contrato em dias | 150 |
| Prazo para inscrição | **[DECIDIR — D5]** |
| A seleção prevê entrevista? | Sim |
| A seleção prevê avaliação escrita/teste? | Não (a entrevista inclui uma análise de caso técnico; ver item 7) |
| Comentários gerais (Roster) | Perfil técnico em segurança de aplicações web, banco de dados PostgreSQL e proteção de dados pessoais |

---

## Anexo I — Termo de Referência

### 1.1 Objeto / área de atuação
Contratação de consultor(a) individual especializado(a) em segurança de aplicações web. O trabalho é **verificar, corrigir e validar
os controles de segurança e de proteção de dados pessoais** da plataforma de gestão do Programa de Resiliência Socioambiental nas APAs
Igarapé São Francisco e Lago do Amapá, e transferir à equipe o conhecimento para mantê-los.

### 1.2 Contexto da consultoria
O Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá é executado pela Secretaria de Estado do Meio
Ambiente do Acre (SEMA/AC) em cooperação com a UNESCO. Sua gestão é feita numa plataforma web própria, que reúne:
- o planejamento e o orçamento das atividades;
- os Termos de Referência e as licitações;
- os contratos, as entregas de produtos, os pagamentos e as viagens;
- o patrimônio adquirido;
- o diagnóstico socioambiental das comunidades;
- os relatórios de prestação de contas.

A plataforma guarda **dados pessoais**, alguns deles sensíveis, de consultores, fornecedores, beneficiários de viagens e moradores das
comunidades. Guarda também os registros que comprovam a execução financeira do Programa. A SEMA/AC é a controladora desses dados nos
termos da Lei nº 13.709/2018 (LGPD).

Em dezembro de 2026 uma auditoria interna de segurança, feita por leitura do código-fonte, identificou pontos de melhoria. Eles estão
nos controles de acesso, na proteção de arquivos e de dados pessoais e na integridade de registros, e devem ser tratados com prioridade.
Parte das conclusões depende de verificação na configuração dos serviços em nuvem. Algumas áreas da plataforma não foram examinadas.

### 1.3 Motivos e relevância
A falha de um controle de segurança nesta plataforma pode ter três efeitos:
- expor dados pessoais e documentos sob responsabilidade da SEMA/AC, com obrigação de comunicação à ANPD e aos titulares, nos termos da LGPD;
- comprometer a integridade dos registros financeiros e orçamentários que fundamentam a prestação de contas do Programa;
- interromper o uso da ferramenta pela equipe.

A correção exige conhecimento especializado em segurança de aplicações e em controle de acesso no nível do banco de dados, além de
verificação independente de quem não participou do desenvolvimento. Essa combinação não está disponível na equipe do Programa.

### 1.4 Necessidade da consultoria
A consultoria deverá:
- validar, em ambiente de teste e sem uso de dados reais, os pontos identificados na auditoria;
- esclarecer, com a equipe da plataforma, os pontos que dependem da configuração em nuvem;
- propor e implementar as correções no código, no banco de dados e nas funções do servidor, com testes automatizados que impeçam o
  problema de voltar;
- verificar de forma independente as correções já aplicadas pela equipe;
- examinar as áreas da plataforma que a auditoria não cobriu;
- aplicar medidas de reforço da segurança, como cabeçalhos de segurança, atualização de dependências e proteção de rotinas automáticas;
- entregar documentação, um guia de desenvolvimento seguro e capacitação da equipe, para que os controles sejam mantidos depois do
  contrato.

As alterações em produção serão aplicadas pela equipe responsável pela plataforma, a partir dos pacotes entregues e revisados pela
consultoria.

### 1.5 Insumos para a realização da consultoria
A UNESCO disponibilizará ao(à) consultor(a), conforme a necessidade e observadas as regras de confidencialidade, os seguintes insumos:

1.5.1. Documentos técnicos e institucionais
- Relatório da auditoria interna de segurança, de dezembro de 2026, entregue **somente após a assinatura do contrato e do termo de
  confidencialidade**;
- documentação técnica da plataforma (arquitetura, esquema do banco de dados, regras de acesso e registro das operações de tratamento
  de dados pessoais).

1.5.2. Modelos, templates e instrumentos padronizados
- Modelos de relatório de produto do Programa;
- padrões de código e de testes adotados na plataforma.

1.5.3. Informações técnicas, operacionais e administrativas
- Acesso de leitura ao repositório do código-fonte e permissão para propor alterações em ramo próprio, sem permissão de publicar
  diretamente em produção;
- ambiente de teste com a estrutura do banco de dados **sem dados pessoais reais**. **Não haverá acesso ao banco de produção nem a
  dados pessoais**; a verificação de configurações em nuvem será feita pela equipe da plataforma, com consultas de leitura preparadas
  pela consultoria.

1.5.4. Orientação institucional e articulação
- Orientações técnicas do(a) Oficial de Projeto da UNESCO e da equipe responsável pelo Programa;
- análise e validação dos documentos apresentados pelo(a) consultor(a), com encaminhamento de comentários e solicitações de ajustes,
  conforme os procedimentos institucionais aplicáveis.

Serão de responsabilidade do(a) consultor(a):
- equipamentos de informática, conexão à internet, softwares de uso corrente e demais recursos necessários ao trabalho remoto;
- organização, análise e tratamento dos documentos e informações recebidos, em conformidade com as regras de confidencialidade, proteção
  de dados pessoais e segurança da informação, inclusive a guarda segura e a eliminação, ao fim do contrato, de toda cópia do relatório
  de auditoria e do código-fonte;
- comunicação tempestiva de riscos, atrasos ou necessidade de esclarecimentos que possam afetar os prazos ou a qualidade dos produtos;
- comunicação **imediata** à equipe do Programa de qualquer vulnerabilidade que represente risco ativo a dados pessoais, mesmo fora do
  cronograma.

### 1.6 Interdependências e trabalho em equipe
A consultoria trabalhará com a equipe responsável pelo desenvolvimento da plataforma na SEMA/AC, que revisa e aplica em produção as
alterações entregues e faz as verificações de configuração na nuvem. Trabalhará também com a coordenação do Programa e com o(a) Oficial
de Projeto da UNESCO. Os prazos dependem da disponibilização do ambiente de teste e do acesso ao repositório nos primeiros 10 dias do
contrato, e da devolução das verificações de configuração em até 5 dias úteis de cada pedido.

### 1.7 Acompanhamento e monitoramento do contrato
O acompanhamento será realizado pelo(a) Oficial de Projeto da UNESCO e pela equipe do Projeto, com apoio técnico da equipe responsável
pela plataforma.

O acompanhamento compreenderá a análise dos produtos entregues, a verificação do cumprimento dos prazos e das atividades previstas, a
solicitação de ajustes, quando necessários, e a avaliação da qualidade técnica das entregas antes de sua aprovação.

Serão considerados os seguintes indicadores de desempenho:
1. Cumprimento dos prazos estabelecidos para a entrega dos produtos e execução das atividades previstas.
2. Conformidade dos documentos técnicos com o objeto, as atividades e os resultados esperados definidos neste Termo de Referência.
3. Qualidade técnica, clareza, consistência e aplicabilidade dos relatórios, análises, propostas e instrumentos produzidos.
4. Capacidade de articulação e comunicação com as equipes envolvidas, incluindo a participação nas reuniões de alinhamento necessárias
   à execução da consultoria.
5. Incorporação dos comentários e ajustes solicitados pela equipe responsável, com entrega das versões finais dos documentos em formato
   editável.
6. Proporção dos pontos tratados que têm teste automatizado de regressão aprovado no ambiente de teste.
7. Ausência de regressão funcional na plataforma após a aplicação de cada pacote de correções.

### 1.8 Outras previsões não estabelecidas acima
A aprovação dos produtos e a autorização dos pagamentos observarão os procedimentos institucionais e as condições estabelecidas no
instrumento contratual.

Outras condições:
- O(a) consultor(a) assinará **termo de confidencialidade e de tratamento de dados**, antes de receber qualquer insumo do item 1.5.1, e
  não divulgará, em nenhum meio, as vulnerabilidades identificadas, nem durante nem depois do contrato.
- Os testes serão feitos **somente em ambiente de teste** autorizado. É vedado qualquer teste contra o ambiente de produção, os serviços
  em nuvem do Programa ou dados reais.
- **[DECIDIR — D4]** As correções incidem sobre software preexistente, de titularidade de terceiro e protegido por licença proprietária.
  A cessão de direitos sobre os produtos seguirá o que for acordado entre a UNESCO e a SEMA/AC, respeitada a titularidade do software
  original.

### 2. Produtos, atividades e cronograma de entregas
Texto de abertura (padrão do modelo, com o acréscimo final):

> Os produtos abaixo correspondem à vigência da consultoria. Cada produto deverá conter, conforme aplicável, relatório de atividades,
> registros das reuniões realizadas, documentos técnicos elaborados ou revisados, análises efetuadas, pendências identificadas e
> recomendações para os encaminhamentos subsequentes. Os instrumentos deverão ser entregues em versão editável. Cada pacote de correções
> virá acompanhado das alterações propostas no repositório, dos testes automatizados, do roteiro de aplicação e de reversão e do
> resultado dos testes no ambiente de teste.

| Nº | Produto | Atividades | Prazo (dias) | Valor |
|---|---|---|---|---|
| 1 | Plano de trabalho e validação dos pontos identificados | - Assinar o termo de confidencialidade e receber os insumos;<br>- montar o ambiente de teste com a equipe da plataforma;<br>- reproduzir no ambiente de teste os pontos confirmados pela auditoria;<br>- preparar as consultas de leitura para os pontos que dependem da configuração em nuvem e analisar o resultado devolvido pela equipe;<br>- classificar cada ponto (confirmado, descartado) e priorizar;<br>- apresentar o plano de trabalho e o cronograma dos pacotes de correção | 30 | 15% |
| 2 | Verificação das correções prioritárias e pacote de correções de maior risco | - Verificar de forma independente as correções já aplicadas pela equipe;<br>- corrigir os pontos de maior risco ainda abertos (controle de acesso a arquivos e dados pessoais, integridade de registros financeiros, execução de conteúdo malicioso nas telas);<br>- entregar testes automatizados de regressão e roteiro de aplicação e reversão;<br>- conferir o resultado depois da aplicação em produção pela equipe | 60 | 25% |
| 3 | Pacote de correções de risco intermediário | - Corrigir os pontos de risco intermediário (permissões entre perfis, vínculos e aprovações, funções do servidor que enviam mensagens, gravações diretas que contornam fluxos aprovados);<br>- entregar testes automatizados e roteiro de aplicação e reversão;<br>- conferir o resultado depois da aplicação | 90 | 25% |
| 4 | Revisão das áreas não examinadas e medidas de reforço | - Examinar as áreas da plataforma não cobertas pela auditoria e tratar o que for encontrado;<br>- corrigir os pontos de baixo risco;<br>- aplicar medidas de reforço: cabeçalhos de segurança, atualização e fixação de dependências, proteção das rotinas automáticas e retenção de dados pessoais | 120 | 20% |
| 5 | Reteste final, documentação e transferência de conhecimento | - Repetir de forma independente a verificação de todos os pontos tratados;<br>- entregar o relatório final com a situação de cada ponto e os riscos remanescentes;<br>- atualizar a documentação técnica de segurança e elaborar o guia de desenvolvimento seguro da plataforma;<br>- capacitar a equipe em oficina virtual (mínimo de 4 horas) e propor o plano de verificação contínua | 150 | 15% |
| | **Total** | | | **100%** **[DECIDIR — D2]** |

As porcentagens viram valores em R$ ao definir o valor total. A soma tem de ser igual ao valor do TDR.

### 3. Local de trabalho
Trabalho remoto. As reuniões de alinhamento com a equipe da SEMA/AC e da UNESCO serão virtuais, com pelo menos uma por produto. Não
estão previstas viagens.

### 4. Competências do consultor
Texto fixo do modelo (Competency Framework da UNESCO).

### 5.1.1 Critério obrigatório — Formação acadêmica
Graduação em Ciência da Computação, Engenharia de Computação, Engenharia de Software, Sistemas de Informação, Análise e Desenvolvimento
de Sistemas, Segurança da Informação ou outra área de Tecnologia da Informação.

### 5.1.2 Critério obrigatório — Experiência profissional comprovada
Mínimo de 3 anos de experiência em segurança de aplicações web: revisão de código com foco em segurança, testes de intrusão em
aplicações ou correção de vulnerabilidades em sistemas em produção.

### 5.1.3 Critério obrigatório — Habilidades e competências
- Controle de acesso em banco de dados PostgreSQL: políticas de segurança em nível de linha (row level security), funções e gatilhos;
- desenvolvimento em JavaScript e TypeScript;
- controle de versão com Git;
- conhecimento das referências OWASP (Top 10 e ASVS) e da LGPD aplicada a sistemas.

### 5.1.4 Critério obrigatório — Idiomas
Leitura de documentação técnica em inglês.

### 5.2 Critérios desejáveis
Os candidatos que atenderem aos critérios mínimos obrigatórios serão elegíveis para a avaliação do atendimento aos critérios desejáveis.
Embora não sejam eliminatórios, os critérios desejáveis serão importantes para contribuir para uma melhor colocação do candidato no
cômputo de pontuação no processo seletivo, conforme estabelecido no item 6, Tabela de Critérios Pontuáveis.

5.2.1. Critério desejável 1 – Pós-graduação, curso de extensão ou certificação reconhecida em segurança da informação ou segurança de
aplicações (por exemplo OSCP, OSWE, GWAPT, CSSLP, eWPT ou equivalente).
5.2.2. Critério desejável 2 – Experiência com plataformas de banco de dados como serviço (Supabase, Firebase ou similar) ou com APIs
geradas a partir do banco de dados (PostgREST ou similar), incluindo funções do servidor em nuvem.

\* As comprovações das qualificações declaradas poderão ser solicitadas a qualquer momento do processo seletivo.

### 6. Tabela de critérios pontuáveis (100 pontos; abaixo de 70% desclassifica)
| Grupo | Item | Tipo | Descritivo | Faixas (pontos) | Total |
|---|---|---|---|---|---|
| Qualificação | 1.1 | obrigatório | É obrigatório ter graduação em uma das áreas de formação indicadas no item 5.1.1 | Mestrado ou doutorado completo 30 · Especialização 25,5 · Graduação 21 | 30 |
| Qualificação | 1.2 | desejável | É desejável ter pós-graduação, curso ou certificação em segurança da informação ou de aplicações | Pós stricto sensu na área 10 · Pós lato sensu na área ou certificação reconhecida 7 · Curso de extensão ou treinamento na área 5 · Não tem 0 | 10 |
| Experiência | 2.1 | obrigatório | É obrigatório ter no mínimo 3 anos de experiência em segurança de aplicações web | 7 ou mais anos 40 · 5 a 6 anos 34 · 3 a 4 anos 28 | 40 |
| Experiência | 2.2 | desejável | É desejável ter experiência com plataformas de banco de dados como serviço ou APIs geradas do banco, com controle de acesso por linha | 4 ou mais anos 20 · 3 anos 14 · até 2 anos 10 · Não tem 0 | 20 |
| | | | | | **100** |

A menor faixa de cada critério obrigatório vale 70% do item (21/30 e 28/40), como exige o modelo.

### 7. Demais etapas do processo de seleção (até 30%)
| Etapa | % dos pontos |
|---|---|
| Entrevista técnica, com análise de um caso fictício de controle de acesso apresentado na hora | 20% |
| Teste escrito | Não aplicável |
| Apresentação de protótipo | Não aplicável |
| Outros | Não aplicável |

### 8. Critérios de desempate
Os seguintes critérios de desempate serão aplicados exclusivamente aos critérios estabelecidos na Tabela de Critérios Pontuáveis e
apresentam maior relevância para a boa performance e execução dos produtos/serviços da consultoria.
Os avaliadores observarão a seguinte ordem hierárquica como critério de desempate:
a) Maior pontuação em critério obrigatório experiência profissional.
b) Maior pontuação em critério desejável experiência profissional.

### 9. Conclusão do processo seletivo
Texto fixo do modelo.

### 10. Anexos ao TOR
Não aplicável. O relatório de auditoria **não** é anexo do TR: é entregue só depois do contrato (1.5.1).
