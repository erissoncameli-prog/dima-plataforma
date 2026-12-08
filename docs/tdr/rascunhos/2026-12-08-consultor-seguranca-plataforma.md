# Rascunho de TDR — Consultor individual em segurança da plataforma de gestão

Rascunho de 08/12/2026 no **modelo oficial PF** (`pf_ci_produto`: edital de consultor individual, modalidade Produto, TR no Anexo I).
Serve para colar seção por seção na aba **Documento** do TDR, depois de cadastrado.

Foi **alinhado com o TDR 2.1.4-005** (consultoria do site público, Edital 007/2026, 218BRA2002), lido do Word enviado pelo dono.
Dele vieram:
- a estrutura dos textos;
- o enquadramento no projeto;
- a referência 218BRA2002;
- o valor mensal: R$ 24.000 por produto e por mês;
- produtos de valor igual, com a última entrega antes do fim do contrato;
- as reuniões quinzenais e a lista 1.7.x;
- as faixas de 90% na tabela de critérios.

Os pontos marcados **[DECIDIR]** dependem do dono ou da coordenação.

---

## 0. Antes de cadastrar — decisões e cuidados

### 0.1 O edital é público: não descrever as falhas
O TR vai para o portal Roster da UNESCO. Por isso ele **não** pode dizer quais controles falham, onde estão, quais funções ou tabelas
estão envolvidas nem como explorá-los. O 2.1.4-005 cita nomes de funções do banco, o que é aceitável para um site; **neste TDR, não**.
O texto abaixo fala só em "pontos de melhoria identificados em auditoria interna". O relatório completo
(`docs/seguranca/auditoria-2026-12-08/`) é entregue **somente depois da assinatura do contrato e do termo de confidencialidade**.

Pela regra do projeto, texto que sai para fora **não usa "DIMA"**. O 2.1.4-005 diz "Plataforma DIMA"; aqui está "plataforma de gestão do
Programa".

### 0.2 Não esperar a contratação para fechar os riscos altos
A seleção pelo Roster leva semanas. Os **5 achados de severidade alta** são correções pequenas e devem ser feitas **já**, pela equipe da
plataforma. O TDR prevê que o consultor **verifique de forma independente** o que já foi corrigido, trate o restante e examine as áreas
que a auditoria não cobriu. Assim ele continua válido seja qual for o estado das correções na assinatura.

### 0.3 Decisões
| # | Decisão | Sugestão | Por quê |
|---|---|---|---|
| D1 | **Atividade (linha do orçamento)** | 2.1.4, a mesma do 2.1.4-005, se houver saldo; senão, a do Componente de Gestão | O TDR só nasce se o valor couber no **saldo livre** da atividade. Se não couber, é preciso remanejar antes |
| D2 | **Valor e duração** | **R$ 120.000 em 150 dias** (5 produtos × R$ 24.000, mesmo valor mensal do 2.1.4-005). Alternativa mais enxuta: **R$ 96.000 em 120 dias**, juntando os produtos 4 e 5 | Valor obrigatório para o TDR nascer; a soma dos produtos tem de ser igual a ele |
| D3 | **Nível** | **Nível 3 - Superior** (o 2.1.4-005 usou Nível 2 - Médio) | Segurança de aplicações é perfil especializado e escasso; com Nível 2 o risco é não aparecer candidato qualificado |
| D4 | **Propriedade intelectual** | Confirmar com a UNESCO antes de publicar | A plataforma tem licença proprietária do autor (`LICENSE`). As condições do contrato da UNESCO costumam ceder à Organização os direitos sobre os produtos. Sugestão de texto no 1.8 |
| D5 | **Seleção** | Roster sem publicação (como o 2.1.4-005), **com entrevista técnica** | O currículo sozinho não mostra habilidade prática em segurança |
| D6 | **Modalidade de trabalho** | Remoto (o 2.1.4-005 é híbrido em Rio Branco) | Amplia os candidatos; o trabalho não exige presença nem campo |
| D7 | **Divisão com o consultor do site (2.1.4-005)** | O consultor do site corrige as funções públicas e o site que ele entregar; este consultor faz a verificação independente | O produto 4.1 do 2.1.4-005 já prevê "auditoria de segurança das funções públicas", e três pontos da auditoria (V03, V04, V05) são do portal público. Evita trabalho dobrado |

### 0.4 Passo a passo no sistema
1. **TDRs › Novo TDR**: tipo **PF**, atividade (D1) e **Valor R$** (D2). O TDR PF já nasce no modelo oficial.
2. Abrir o TDR › aba **Documento**. Em cada seção, usar **Editar** e colar o texto abaixo. O quadro de dados e os itens 2, 6 e 7 se
   preenchem pelo editor do próprio quadro.
3. Conferir que o quadro "Pendências" está vazio. A soma dos produtos tem de ser igual ao valor, os prazos crescentes e até a duração,
   os critérios somando 100 e as etapas até 30%.
4. **Submeter** (a fase muda com a senha); o agente de IA analisa.

---

## Quadro de dados (não vai para o edital publicado)

| Campo | Valor sugerido |
|---|---|
| Área de atuação (Position) | Consultor individual - profissional da área de ciência da computação, sistemas de informação, segurança da informação ou áreas correlatas, com atuação em segurança de aplicações web |
| Referência da consultoria (Job title) | Automática (no 2.1.4-005: "218BRA2002 Edital 007/2026") |
| Modalidade de contrato | Produto |
| Número de vagas | 01 |
| Nível | Nível 3 - Superior **[D3]** |
| Local(is) de execução do trabalho | Remoto, com reuniões virtuais com a equipe da SEMA/AC (Rio Branco, Acre) **[D6]** |
| Modalidade de trabalho | Remoto **[D6]** |
| Duração do contrato em dias | 150 dias, a partir da assinatura do contrato **[D2]** |
| Prazo para inscrição | Não haverá publicação do edital. Seleção com base no banco de currículos do Roster. **[D5]** |
| A seleção prevê entrevista ou similar? | Sim |
| A seleção prevê avaliação escrita / teste? | Não |
| Comentários gerais (Roster) | Perfil técnico em segurança de aplicações web, bancos de dados PostgreSQL e proteção de dados pessoais |
| Valor da contratação | R$ 120.000,00 (automático, do cadastro do TDR) **[D2]** |

---

## Anexo I — Termo de Referência

### 1.1 Objeto / área de atuação ou posição
Consultoria em segurança de aplicações web e proteção de dados. O trabalho é **verificar, corrigir e validar os controles de segurança e
de proteção de dados pessoais** da plataforma de gestão do Programa de Resiliência Socioambiental nas Áreas de Proteção Ambiental Lago
do Amapá e Igarapé São Francisco, a partir dos pontos de melhoria identificados em auditoria interna. Inclui ainda o exame das áreas
não cobertas por ela, a aplicação de medidas de reforço e a transferência à equipe técnica do conhecimento para manter os controles.

### 1.2 Contexto da consultoria
A plataforma de gestão do Programa de Resiliência Socioambiental nas Áreas de Proteção Ambiental Lago do Amapá e Igarapé São Francisco
é o sistema que apoia a execução do Programa pela SEMA/AC, com recursos do Fundo Brasil-ONU e apoio técnico da UNESCO.

O sistema centraliza, em banco de dados PostgreSQL hospedado em nuvem (Supabase), a gestão de várias frentes:
- atividades e orçamento;
- Termos de Referência, licitações e contratos;
- execução financeira, produtos técnicos entregues e aprovados;
- viagens e missões de campo, patrimônio adquirido;
- o diagnóstico socioambiental das comunidades;
- a matriz de contribuição aos indicadores de resultado do projeto.

Também alimenta o site público de transparência do Programa.

Por isso a plataforma guarda **dados pessoais**, alguns deles sensíveis, de consultores, fornecedores, beneficiários de viagens e moradores
das comunidades. Guarda ainda os registros que comprovam a execução física e financeira do Programa. A SEMA/AC é a controladora desses dados
nos termos da Lei nº 13.709/2018 (LGPD).

Em dezembro de 2026 uma auditoria interna de segurança, feita por leitura do código-fonte, identificou pontos de melhoria. Eles estão nos
controles de acesso, na proteção de arquivos e de dados pessoais e na integridade de registros, e devem ser tratados com prioridade.
Parte das conclusões depende de verificação na configuração dos serviços em nuvem, e algumas áreas do sistema não foram examinadas.

Enquadramento no Projeto: **Outcome C - Activity 2.1.4. [DECIDIR — D1]**

Resultados esperados: controles de segurança e de proteção de dados da plataforma verificados, corrigidos e cobertos por testes
automatizados, com risco remanescente documentado e equipe técnica capacitada para mantê-los.

### 1.3 Motivos e relevância
Projetos financiados por cooperação internacional, como os Projetos 218BRA2001 e 218BRA2002, dependem da integridade dos seus registros e
da proteção das informações que tratam, para prestar contas à UNESCO, ao Fundo Brasil-ONU e à sociedade acreana.

A falha de um controle de segurança na plataforma pode ter três efeitos:
- expor dados pessoais e documentos sob responsabilidade da SEMA/AC, com obrigação de comunicar o incidente à Autoridade Nacional de
  Proteção de Dados e aos titulares;
- comprometer a integridade dos registros financeiros e orçamentários que fundamentam a prestação de contas;
- interromper o uso da ferramenta pela equipe.

A correção exige conhecimento especializado em segurança de aplicações e em controle de acesso no nível do banco de dados, além de
verificação independente de quem não participou do desenvolvimento. Essa combinação não está disponível na equipe do Projeto.

### 1.4 Necessidade da consultoria
A consultoria requer profissional especializado em segurança de aplicações web, com domínio de:
- controle de acesso em bancos de dados PostgreSQL (políticas por linha, funções e gatilhos);
- desenvolvimento em JavaScript e TypeScript;
- funções executadas no servidor em nuvem;
- proteção de dados pessoais.

O profissional deverá ter experiência em revisão de código com foco em segurança, testes de intrusão em aplicações web e correção de
vulnerabilidades em sistemas em produção. Deverá também ser capaz de:
- trabalhar somente em ambiente de teste;
- entregar cada correção com testes automatizados e roteiro de aplicação e de reversão;
- explicar os riscos em linguagem acessível à equipe de gestão.

### 1.5 Insumos para a realização da consultoria
A UNESCO disponibilizará ao(à) consultor(a), conforme a necessidade e observadas as regras de confidencialidade, os seguintes insumos:

A UNESCO e a SEMA/AC disponibilizarão ao(à) consultor(a) modelos de documentos, orientações técnicas e procedimentos institucionais
aplicáveis ao Projeto.

Depois da assinatura do contrato e do termo de confidencialidade e de tratamento de dados, o consultor terá acesso:
- ao relatório da auditoria interna de segurança de dezembro de 2026;
- ao repositório de código da plataforma, com permissão para propor alterações em ramo próprio, mas **sem permissão para publicar
  diretamente em produção**;
- à documentação técnica do sistema: estrutura do banco de dados, regras de acesso e registro das operações de tratamento de dados
  pessoais;
- a um ambiente de testes com a estrutura do banco de dados **sem dados pessoais reais**.

**Não haverá acesso ao banco de produção nem a dados pessoais.** A verificação de configurações dos serviços em nuvem será feita pela
equipe técnica da SEMA/AC, a partir de consultas de leitura preparadas pelo consultor.

Os insumos institucionais e técnicos acima serão disponibilizados pela UNESCO/SEMA/AC. A análise, organização, tratamento e utilização
desses materiais para a elaboração dos produtos serão de responsabilidade do consultor.

Não está prevista a necessidade de deslocamento físico. As reuniões de acompanhamento ocorrerão de forma virtual.

A UNESCO e a equipe de coordenação do Projeto disponibilizarão orientações técnicas, comentários, validações dos produtos e apoio para a
articulação das reuniões necessárias ao desenvolvimento da consultoria. A coordenação realizará reuniões quinzenais com o consultor para
acompanhamento da execução.

Serão de responsabilidade do(a) consultor(a):
- os equipamentos de informática, conexão à internet, softwares de uso corrente e demais recursos necessários à execução do trabalho
  remoto;
- a guarda segura do relatório de auditoria e do código-fonte durante o contrato e a eliminação de todas as cópias ao final, com
  declaração por escrito;
- a comunicação **imediata** à coordenação de qualquer vulnerabilidade que represente risco ativo a dados pessoais, mesmo fora do
  cronograma.

### 1.6 Interdependências e trabalho em equipe
A consultoria está inserida no conjunto de ações de gestão e transparência do Projeto. Será desenvolvida em articulação com a coordenação
do Projeto, a equipe técnica da SEMA/AC responsável pela plataforma e a equipe da UNESCO. A equipe técnica revisa e aplica em produção
as alterações entregues e faz as verificações de configuração em nuvem.

Os produtos possuem caráter sequencial e interdependente:
- a validação e a priorização do Produto 1 orientam os pacotes de correção dos Produtos 2 e 3;
- o Produto 4 examina o que a auditoria não cobriu;
- o Produto 5 verifica de novo, de forma independente, tudo o que foi tratado.

Os prazos dependem de duas condições:
- a disponibilização do ambiente de testes e do acesso ao repositório nos primeiros 10 dias do contrato;
- a devolução das verificações de configuração em até 5 dias úteis de cada pedido.

**[D7]** A consultoria se articulará com a consultoria de desenvolvimento do site público do Programa, quando houver. As correções nas
funções de dados e no código do site público cabem àquela consultoria, e a esta cabe a verificação independente do resultado.

O consultor deverá manter comunicação regular com a equipe do Projeto, participar das reuniões de acompanhamento e incorporar aos produtos
os comentários e validações realizados pela UNESCO e pela SEMA/AC.

### 1.7 Acompanhamento e monitoramento do contrato
O acompanhamento será realizado pelo(a) Oficial de Projeto da UNESCO e pela equipe do Projeto, com apoio técnico da equipe responsável
pela plataforma.

O acompanhamento será feito mediante reuniões periódicas, acompanhamento das atividades, análise das entregas parciais e validação dos
produtos. Serão realizadas reuniões de acompanhamento quinzenais, sem prejuízo de reuniões adicionais quando necessárias para decisões
técnicas ou para tratar riscos urgentes.

A aceitação de cada produto estará condicionada à avaliação de sua qualidade e à verificação de conformidade com este Termo de Referência
e com as orientações acordadas durante a execução da consultoria:
- 1.7.1 Cumprimento dos prazos contratuais e dos marcos de entrega estabelecidos;
- 1.7.2 Aderência dos produtos ao Termo de Referência e às orientações técnicas da UNESCO e da SEMA/AC;
- 1.7.3 Qualidade técnica das correções, com testes automatizados de regressão aprovados no ambiente de testes;
- 1.7.4 Ausência de regressão funcional na plataforma após a aplicação de cada pacote de correções;
- 1.7.5 Cumprimento das regras de confidencialidade e de testes somente em ambiente autorizado;
- 1.7.6 Participação e comunicação tempestiva nas reuniões de acompanhamento;
- 1.7.7 Incorporação adequada dos comentários e ajustes solicitados pela coordenação;
- 1.7.8 Entrega dos códigos, testes, roteiros, documentação técnica e demais materiais previstos nos produtos, em formato organizado e
  editável.

### 1.8 Outras previsões não estabelecidas acima
A aprovação dos produtos e a autorização dos pagamentos observarão os procedimentos institucionais e as condições estabelecidas no
instrumento contratual.

Além disso:
- O(a) consultor(a) assinará **termo de confidencialidade e de tratamento de dados** antes de receber o relatório de auditoria e o acesso
  ao repositório. Não divulgará, em nenhum meio, as vulnerabilidades identificadas, nem durante nem depois do contrato.
- Os testes serão feitos **somente no ambiente de testes autorizado**. É vedado qualquer teste contra o ambiente de produção, os serviços
  em nuvem do Programa ou dados reais.
- **[DECIDIR — D4]** As correções incidem sobre software preexistente, de titularidade de terceiro e protegido por licença proprietária.
  A cessão de direitos sobre os produtos seguirá o que for acordado entre a UNESCO e a SEMA/AC, respeitada a titularidade do software
  original.

### 2. Produtos, atividades e cronograma de entregas
Texto de abertura:

> Os produtos abaixo correspondem aos 05 (cinco) meses de vigência da consultoria. Cada produto deverá conter, conforme aplicável,
> relatório de atividades, registros das reuniões realizadas, documentos técnicos elaborados ou revisados, análises efetuadas, pendências
> identificadas e recomendações para os encaminhamentos subsequentes. Cada pacote de correções será acompanhado das alterações propostas
> no repositório, dos testes automatizados de regressão, do roteiro de aplicação e de reversão e do resultado dos testes no ambiente de
> testes.

| Produto | Atividades | Data para entrega | Valor |
|---|---|---|---|
| **Produto 1: Plano de Trabalho e Validação dos Pontos de Melhoria** | 1.1 Assinatura do termo de confidencialidade, recebimento dos insumos e montagem, com a equipe técnica, do ambiente de testes sem dados pessoais reais.<br>1.2 Reprodução, no ambiente de testes, dos pontos confirmados pela auditoria interna.<br>1.3 Elaboração das consultas de leitura para os pontos que dependem da configuração em nuvem e análise do resultado devolvido pela equipe técnica.<br>1.4 Classificação de cada ponto (confirmado ou descartado) com nível de risco, priorização e cronograma dos pacotes de correção.<br>1.5 Relatório técnico do diagnóstico e plano de trabalho. | 30 dias, contados a partir da data de assinatura do contrato | R$ 24.000,00 |
| **Produto 2: Verificação Independente e Correções de Maior Risco** | 2.1 Verificação independente das correções já aplicadas pela equipe técnica antes do contrato.<br>2.2 Correção dos pontos de maior risco ainda abertos, relativos ao controle de acesso a arquivos e a dados pessoais, à integridade de registros financeiros e à execução de conteúdo malicioso nas telas.<br>2.3 Testes automatizados de regressão e roteiro de aplicação e de reversão para cada correção.<br>2.4 Conferência do resultado depois da aplicação em produção pela equipe técnica. | 60 dias, contados a partir da data de assinatura do contrato | R$ 24.000,00 |
| **Produto 3: Correções de Risco Intermediário** | 3.1 Correção dos pontos de risco intermediário relativos a permissões entre perfis, vínculos e aprovações, funções do servidor que enviam mensagens e gravações diretas que contornam fluxos aprovados.<br>3.2 Testes automatizados de regressão e roteiro de aplicação e de reversão.<br>3.3 Conferência do resultado depois da aplicação em produção. | 90 dias, contados a partir da data de assinatura do contrato | R$ 24.000,00 |
| **Produto 4: Revisão das Áreas Não Examinadas e Medidas de Reforço** | 4.1 Exame das áreas do sistema não cobertas pela auditoria interna e tratamento dos pontos encontrados.<br>4.2 Correção dos pontos de baixo risco.<br>4.3 Medidas de reforço: cabeçalhos de segurança do site, atualização e fixação de versões de bibliotecas, proteção das rotinas automáticas e conferência das regras de retenção de dados pessoais. | 120 dias, contados a partir da data de assinatura do contrato | R$ 24.000,00 |
| **Produto 5: Reteste Final, Documentação e Capacitação** | 5.1 Nova verificação independente de todos os pontos tratados nos produtos anteriores.<br>5.2 Relatório final com a situação de cada ponto e os riscos remanescentes.<br>5.3 Documentação técnica de segurança atualizada e guia de desenvolvimento seguro da plataforma.<br>5.4 Sessão de capacitação virtual, de no mínimo 4 horas, para a equipe técnica da SEMA/UNESCO, e plano de verificação contínua. | 145 dias, contados a partir da data de assinatura do contrato | R$ 24.000,00 |
| **TOTAL** | | 150 dias | **R$ 120.000,00** |

Se a escolha for **R$ 96.000 em 120 dias (D2)**, juntar os Produtos 4 e 5 num só, "Produto 4: Revisão Complementar, Reteste Final,
Documentação e Capacitação", com entrega aos 115 dias. Os prazos dos Produtos 1 a 3 ficam iguais.

### 3. Local de trabalho
Trabalho remoto, com reuniões virtuais de acompanhamento com a equipe da SEMA/AC (Rio Branco/AC) e da UNESCO. Não estão previstas viagens
nem atividades de campo. **[D6]**

### 4. Das competências do consultor
Texto fixo do modelo (Competency Framework da UNESCO), igual ao do 2.1.4-005.

### 5.1.1 Critério obrigatório — Formação acadêmica
Ensino superior em ciência da computação, sistemas de informação, engenharia de computação, engenharia de software, análise e
desenvolvimento de sistemas, segurança da informação ou áreas correlatas.

### 5.1.2 Critério obrigatório — Experiência profissional comprovada
Experiência profissional de no mínimo 03 (três) anos em segurança de aplicações web, englobando revisão de código com foco em segurança,
testes de intrusão em aplicações ou correção de vulnerabilidades em sistemas em produção.

### 5.1.3 Critério obrigatório — Habilidades e competências
Controle de acesso em bancos de dados PostgreSQL (políticas de segurança em nível de linha, funções e gatilhos); desenvolvimento em
JavaScript e TypeScript; controle de versão com Git; conhecimento das referências OWASP (Top 10 e ASVS) e da LGPD aplicada a sistemas.

### 5.1.4 Critério obrigatório — Idiomas
Leitura de documentação técnica em inglês.

### 5.2 Critérios desejáveis
Os candidatos que atenderem aos critérios mínimos obrigatórios serão elegíveis para a avaliação do atendimento aos critérios desejáveis.
Embora não sejam eliminatórios, os critérios desejáveis serão importantes para contribuir para uma melhor colocação do candidato no
cômputo de pontuação no processo seletivo, conforme estabelecido no item 6, Tabela de Critérios Pontuáveis.

5.2.1. Critério desejável 1 – Pós-graduação, curso ou certificação reconhecida em segurança da informação ou segurança de aplicações (por
exemplo OSCP, OSWE, GWAPT, CSSLP, eWPT ou equivalente).
5.2.2. Critério desejável 2 – Experiência prévia com plataformas de banco de dados como serviço (Supabase, Firebase ou similares) ou com
APIs geradas a partir do banco de dados (PostgREST ou similares).

\* As comprovações das qualificações declaradas poderão ser solicitadas a qualquer momento do processo seletivo.

### 6. Tabela de critérios pontuáveis
Qualquer candidato com pontuação inferior a 70% da pontuação máxima alcançável será automaticamente desclassificado.

| No. | Descrição geral | Item | Descritivo do item | Pontos | Total |
|---|---|---|---|---|---|
| 1 | Qualificação do candidato | 1.1 | É obrigatório ter ensino superior em uma das áreas indicadas no item 5.1.1 | [100%] 30: mestrado ou doutorado · [90%] 27: especialização · [70%] 21: graduação | 30 |
| | | 1.2 | É desejável ter pós-graduação, curso ou certificação em segurança da informação ou de aplicações | [100%] 10: pós stricto sensu na área · [70%] 7: pós lato sensu ou certificação reconhecida · [50%] 5: curso de extensão ou treinamento · 0: não tem | 10 |
| 2 | Experiência do candidato | 2.1 | É obrigatório ter no mínimo 03 (três) anos de experiência em segurança de aplicações web | [100%] 40: 7 ou mais anos · [90%] 36: 5 a 6 anos · [70%] 28: 3 a 4 anos | 40 |
| | | 2.2 | É desejável ter experiência com plataformas de banco de dados como serviço ou APIs geradas do banco | [100%] 20: 3 ou mais anos · [70%] 14: 2 anos · [50%] 10: 1 ano · 0: não tem | 20 |
| | **TOTAL DE PONTOS** | | | | **100** |

### 7. Demais etapas do processo de seleção (no máximo 30% dos pontos)
| Etapa | % dos pontos alcançáveis |
|---|---|
| Entrevista técnica, com análise de um caso fictício de controle de acesso apresentado na hora | 20% **[D5]** |
| Teste escrito | Não aplicável |
| Apresentação de protótipo | Não aplicável |

### 8. Critérios de desempate
Os seguintes critérios de desempate serão aplicados exclusivamente aos critérios estabelecidos na Tabela de Critérios Pontuáveis e
apresentam maior relevância para a boa performance e execução dos produtos/serviços da consultoria.
Os avaliadores observarão a seguinte ordem hierárquica como critério de desempate:
a) Maior pontuação no critério obrigatório de experiência do candidato 2.1;
b) Maior pontuação no critério desejável de experiência do candidato 2.2.

### 9. Conclusão do processo seletivo
Texto fixo do modelo.

### 10. Anexos ao TOR
Não aplicável. O relatório de auditoria **não** é anexo do TR: é entregue só depois do contrato (item 1.5).

---

## Observação sobre o TDR 2.1.4-005 (para quem cuida dele)
Na tabela de critérios, o item 2.3 tem total de **10** pontos, mas a faixa de 100% está escrita como **21** (e a de 70% como 7). Se o
total é 10, as faixas seriam 10 / 7 / 5 / 0. Se o TDR ainda estiver em elaboração, vale corrigir.
