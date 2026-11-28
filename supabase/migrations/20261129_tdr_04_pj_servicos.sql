-- TDR · Fase 2c (docs/tdr/modelos.md, 29/11/2026): modelo PJ de serviços = Solicitação de Proposta (RFP) da UNESCO
-- (referência enviada pelo dono: Edital UNES 2604/2026, ATER nas APAs), Termo de Referência no Anexo III.
--
--   · Diferenças para o PJ bens: produtos com PARCELA (%) em vez de valor (Σ = 100%, prazos crescentes e ≤ vigência);
--     equipe mínima (equipe-chave) em tabela; documentos de habilitação técnica em tabela; tabela de pontuação técnica
--     com total livre (no modelo de referência, 700 pontos) conferido contra o quadro "Dados da solicitação de proposta";
--     técnica e preço com média ponderada (pontuação financeira, nota mínima de 70%).
--   · Textos padrão vêm do modelo de referência, sem o que é próprio do ATER (o 3.1, a equipe e a pontuação da equipe
--     ficam em branco para cada TDR). Anexos I, II, IV, VI e VII: só a descrição até o modelo em Word (Fase 3).
--   · Tabela genérica por colunas: tabela_entregas e tabela_riscos desenham e normalizam pelas colunas do esquema
--     (a equipe e a habilitação técnica usam tabela_entregas; o check de tipo não muda).
--   · Tipo de coluna novo 'percentual' (0 a 100) em fn_tdr_doc_norm_valor.

insert into public.tdr_doc_modelos (codigo, nome, tipo_tdr, modalidade, versao, situacao, descricao, arquivo_nome) values
  ('pj_servicos', 'Solicitação de Proposta (RFP) — serviços', 'PJ', 'servicos', 1, 'rascunho',
   'Solicitação de proposta da UNESCO para contratação de serviços (técnica e preço), com o Termo de Referência no Anexo III.',
   'Edital UNES 2604-2026 (RFP Serviços).pdf')
on conflict (codigo) do nothing;

insert into public.tdr_doc_secoes_modelo
  (codigo, modelo, numero, titulo, nivel, parte, tipo, ordem, obrigatoria, tipo_tdr, campo_cache, sobra, orientacao, texto_padrao, dados_padrao, esquema)
values
('pj2.rosto', 'pj_servicos', null, 'Solicitação de proposta (página de rosto)', 1, 'fixos', 'fixo', 1000, false, 'PJ', null, false,
 'Montada pela UNESCO com o objeto (item 1 do TR), o número do processo e o prazo de envio.',
 E'Página de rosto da Solicitação de Proposta (RFP): convite com o objeto, lista dos anexos (I Instruções aos Licitantes; II Condições Gerais do Contrato; III Termos de Referência; IV Formulário de Apresentação de Proposta; V Tabela de Preços; VI Formulário de Informações do Fornecedor; VII Formulário para Apresentação de Proposta em Consórcio), prazo e forma de envio pela Plataforma de Licitações da UNESCO (até 50 MB por documento, sem links externos) e canal de esclarecimentos e recursos.',
 null, null),
('pj2.fixo_anexo1', 'pj_servicos', 'Anexo I', 'Instruções aos Licitantes', 1, 'fixos', 'fixo', 1010, false, 'PJ', null, false,
 'Texto oficial da UNESCO.',
 'Texto oficial da UNESCO (introdução, elegibilidade, conflito de interesses, preparação e envio das propostas, avaliação em duas fases — técnica e preço com média ponderada: só abre o preço de quem atinge 70% da pontuação técnica; menor preço recebe a pontuação financeira máxima e os demais, menor preço ÷ preço × pontuação máxima —, negociação, adjudicação e garantia de auditoria). O texto integral vem do modelo oficial em Word.',
 null, null),
('pj2.fixo_anexo2', 'pj_servicos', 'Anexo II', 'Condições Gerais do Contrato de Prestação de Serviços', 1, 'fixos', 'fixo', 1020, false, 'PJ', null, false,
 'Texto oficial da UNESCO.', 'Condições gerais do contrato de prestação de serviços da UNESCO. O texto integral vem do modelo oficial em Word.', null, null),
('pj2.dados', 'pj_servicos', null, 'Dados da solicitação de proposta', 1, 'rfp', 'campos', 1100, true, 'PJ', null, false,
 'Método de avaliação, pontuações e prazos usados no edital e na conferência do TDR.', null,
 '{"metodo":"Técnica e preço com média ponderada","pontuacao_financeira":300,"nota_minima_pct":70,"vigencia_dias":365,"validade_dias":180,"operacao_conjunta":true}',
 '{"campos":[
   {"chave":"prazo_apresentacao","rotulo":"Prazo para envio da proposta","tipo":"auto","regra":"prazo_licitacao"},
   {"chave":"metodo","rotulo":"Método de avaliação","tipo":"lista","opcoes":["Técnica e preço com média ponderada","Menor preço"],"obrigatorio":true},
   {"chave":"pontuacao_tecnica","rotulo":"Pontuação técnica máxima (total da tabela 7.3)","tipo":"numero","obrigatorio":true},
   {"chave":"pontuacao_financeira","rotulo":"Pontuação financeira máxima","tipo":"numero"},
   {"chave":"nota_minima_pct","rotulo":"Nota técnica mínima (% da pontuação técnica)","tipo":"percentual"},
   {"chave":"vigencia_dias","rotulo":"Vigência do contrato em dias","tipo":"numero","obrigatorio":true,"sufixo":"dias, a partir da assinatura"},
   {"chave":"validade_dias","rotulo":"Validade da proposta em dias","tipo":"numero","obrigatorio":true},
   {"chave":"operacao_conjunta","rotulo":"É permitida proposta em operação conjunta (consórcio, joint venture)?","tipo":"simnao"}]}'),
('pj2.objeto', 'pj_servicos', '1', 'Objeto', 1, 'tr', 'texto', 2010, true, 'PJ', 'objeto_pt', false,
 'O serviço a contratar, para quê e onde.', null, null, null),
('pj2.justificativa', 'pj_servicos', '2', 'Justificativa', 1, 'tr', 'texto', 2020, true, 'PJ', null, false,
 'Contexto, problema e por que contratar uma empresa.', null, null, null),
('pj2.escopo', 'pj_servicos', '3', 'Escopo', 1, 'tr', 'texto', 2030, true, 'PJ', 'escopo_pt', true,
 'O que a empresa fará, onde e em apoio a qual programa.', null, null, null),
('pj2.servicos', 'pj_servicos', '3.1', 'Descrição geral dos serviços', 2, 'tr', 'texto', 2040, true, 'PJ', null, false,
 'As atividades que a contratada executa, em lista. Os itens a) a g) são o padrão do modelo; complete com as atividades próprias do serviço.',
 E'A contratada será responsável pela execução das seguintes atividades:\n- \n\nPara cumprir o escopo do presente Termo de Referência a CONTRATADA deverá:\na) Planejar e coordenar as atividades operacionais e técnicas;\nb) Planejar, coordenar e executar as atividades técnicas em conjunto com o corpo técnico da CONTRATANTE;\nc) Executar os serviços de apoio operacional para as atividades a serem desenvolvidas nas áreas indicadas pela CONTRATANTE;\nd) Produzir relatórios mensais das atividades executadas durante a vigência do contrato;\ne) Realizar operação de controle de equipamentos e softwares necessários ao desempenho das funções técnicas;\nf) Coletar e sistematizar dados primários ou secundários (pré-existentes nos bancos de dados do governo ou instituições parceiras), de modo que sirvam para a elaboração de documentos, relatórios e estudos complementares;\ng) Elaborar documentos, apresentações, informes e outros documentos que os tomadores de decisão requisitarem, que subsidiem debates nos conselhos e demais espaços de governança.',
 null, null),
('pj2.resp_contratada', 'pj_servicos', '3.2', 'Responsabilidades da contratada', 2, 'tr', 'texto', 2050, true, 'PJ', null, false, null,
 E'Constituem responsabilidades da empresa contratada:\n- Executar integralmente as atividades previstas neste Termo de Referência, respeitando os prazos, metas e indicadores estabelecidos no plano de trabalho aprovado;\n- Mobilizar e manter equipe técnica qualificada, multidisciplinar e com experiência comprovada na área do objeto;\n- Garantir a participação ativa das comunidades e públicos beneficiários, assegurando escuta qualificada e métodos participativos de trabalho;\n- Elaborar e entregar os produtos descritos nas seções correspondentes, em conformidade com os padrões técnicos e metodológicos da UNESCO e da SEMA/AC;\n- Assegurar o sigilo, a ética e o respeito à diversidade cultural e aos direitos humanos em todas as etapas do processo.',
 null, null),
('pj2.resp_unesco', 'pj_servicos', '3.3', 'Responsabilidades da UNESCO e da SEMA/AC', 2, 'tr', 'texto', 2060, true, 'PJ', null, false, null,
 E'São responsabilidades da Representação da UNESCO no Brasil e da Secretaria de Estado do Meio Ambiente do Acre (SEMA/AC):\n- Disponibilizar informações, dados e documentos relevantes para o planejamento e a execução das atividades;\n- Realizar o acompanhamento técnico e administrativo da execução contratual, incluindo a validação dos produtos e relatórios;\n- Dar condições para que a equipe trabalhe na comunidade, por meio da equipe executora, das lideranças locais e dos representantes da comunidade;\n- Promover, em articulação com outros parceiros institucionais, a visibilidade e a integração das ações do projeto.',
 null, null),
('pj2.produtos', 'pj_servicos', '4', 'Atividades, produtos e cronograma de pagamentos', 1, 'tr', 'tabela_produtos', 2070, true, 'PJ', null, false,
 'Cada produto com as atividades principais, o prazo (dias a partir da assinatura) e a parcela do pagamento. As parcelas somam 100%.', null,
 '{"intro":"Os serviços/produtos deverão ser prestados/entregues conforme o cronograma a seguir.","linhas":[]}',
 '{"colunas":[{"chave":"titulo","rotulo":"Produto","tipo":"texto"},{"chave":"atividades","rotulo":"Atividades principais","tipo":"lista"},{"chave":"prazo_dias","rotulo":"Prazo (dias a partir da assinatura)","tipo":"numero"},{"chave":"pct","rotulo":"Parcela (%)","tipo":"percentual"}]}'),
('pj2.equipe_texto', 'pj_servicos', '5', 'Equipe técnica', 1, 'tr', 'texto', 2080, true, 'PJ', null, false, null,
 E'As proponentes deverão indicar em suas propostas a estrutura da equipe mínima que estará dedicada à elaboração dos Produtos e Atividades. Deverão ser apresentados os currículos completos, descrições das responsabilidades e atividades de cada profissional, assim como ficar explícita a disponibilidade de dedicação de cada membro elencado. Na equipe apresentada, deverão constar profissionais suficientes para execução do objeto do contrato, conforme o quadro a seguir.\n\nOBSERVAÇÕES:\n- As empresas que apresentarem os mesmos nomes de profissionais para a equipe chave serão desclassificadas.\n- Cada profissional poderá ocupar apenas um cargo, não sendo permitida a acumulação de cargos, salvo se previsto o contrário neste documento.\n- As proponentes poderão, a seu critério, incluir outros profissionais que entenderem necessários para assegurar a correta e tempestiva consecução dos serviços. Estes profissionais não farão parte do processo de avaliação, uma vez que não fazem parte da equipe chave.\n- A contratante se reserva o direito de pedir a substituição de qualquer dos profissionais da equipe da empresa contratada caso ocorram falhas na execução do contrato.\n- O profissional substituto deverá ter qualificação e experiência iguais ou superiores às do substituído.\n\nA documentação referente à equipe deverá conter as seguintes informações:\na) Organograma da equipe alocada para o projeto;\nb) Definição das atribuições de cada profissional da equipe chave, com seu nome completo;\nc) Nome completo, título profissional, registro profissional, área de atuação e natureza da relação profissional com a empresa;\nd) Currículo completo dos integrantes da equipe chave;\ne) Os documentos obrigatórios definidos na Tabela de Documentos de Habilitação Técnica e na Tabela de Pontuação (atestados de capacidade técnica, contratos assinados, carteira de trabalho, diplomas, certificações, entre outros).',
 null, null),
('pj2.equipe', 'pj_servicos', null, 'Equipe mínima (equipe-chave)', 2, 'tr', 'tabela_entregas', 2085, true, 'PJ', null, false,
 'Um profissional (ou grupo de mesma função) por linha, com a quantidade e as responsabilidades.', null,
 '{"linhas":[]}',
 '{"colunas":[{"chave":"quantidade","rotulo":"Qtd.","tipo":"numero"},{"chave":"profissional","rotulo":"Profissional","tipo":"texto"},{"chave":"responsabilidades","rotulo":"Responsabilidades e atividades","tipo":"texto"}]}'),
('pj2.metodologia', 'pj_servicos', '6', 'Proposta metodológica, plano de trabalho e matriz de riscos', 1, 'tr', 'texto', 2090, true, 'PJ', null, false,
 'O que a proposta técnica precisa trazer (6.1). Acrescente as diretrizes metodológicas próprias do serviço.',
 E'Informações que devem constar da proposta técnica:\n\n6.1 Proposta Metodológica e Plano de Trabalho\nA Proposta da licitante deverá conter documento com a metodologia para a implementação do contrato bem como o Plano de Trabalho com o planejamento para o desenvolvimento e execução dos serviços, seus produtos e atividades, em conformidade com os itens previstos neste Termo de Referência. Tais documentos devem abordar, entre outros:\n- As etapas do projeto;\n- Objetivos e metas de cada etapa;\n- Atividades de cada etapa;\n- Equipe de trabalho e stakeholders;\n- Infraestrutura e equipamentos que serão utilizados para a realização dos serviços contratados;\n- Pré-produtos e produtos esperados em cada etapa;\n- Tempos relacionados a cada etapa;\n- Reuniões de acompanhamento com a equipe gestora da contratante;\n- Descrição das tarefas da equipe, as responsabilidades e funções;\n- Gantt Chart com detalhamento do citado acima;\n- Organograma da equipe e/ou licitante;\n- Plano de quality assurance e quality control para as diferentes etapas ou a integralidade desta contratação;\n- Matriz de risco.',
 null, null),
('pj2.riscos_texto', 'pj_servicos', '6.2', 'Matriz de risco com plano de mitigação de riscos e continuidade', 2, 'tr', 'texto', 2100, true, 'PJ', null, false, null,
 E'A Matriz de Risco é o instrumento que tem como objetivo detalhar e discorrer sobre os maiores riscos associados à execução do contrato em conformidade com este Termo de Referência.\nAs empresas proponentes deverão apresentar, dentro de sua proposta técnica, um Plano de Mitigação de Riscos e Continuidade, abordando especificamente os riscos, potenciais e existentes, à execução precisa dos serviços objeto deste Edital.\nO Plano de Mitigação de Riscos e Continuidade apresentado pelas empresas proponentes deverá seguir as recomendações das autoridades de saúde e sanitárias locais, nacionais, da UNESCO e da OMS e sua versão final deverá ser aprovada pela UNESCO antes da assinatura do Contrato.',
 null, null),
('pj2.riscos', 'pj_servicos', null, 'Matriz de riscos', 3, 'tr', 'tabela_riscos', 2105, true, 'PJ', null, false, null, null,
 '{"linhas":[
   {"risco":"Atrasos na execução das atividades e entregas dos produtos","impacto":"Alto","probabilidade":"Médio","controles":"Monitoramento contínuo do cronograma e metas","acoes":"Replanejamento das atividades, ajustes no cronograma e reforço de equipe","responsavel":"Contratada / SEMA"},
   {"risco":"Baixa adesão ou participação das comunidades beneficiárias","impacto":"Alto","probabilidade":"Médio","controles":"Mobilização social prévia e articulação com lideranças locais","acoes":"Intensificar ações de engajamento, reuniões comunitárias e adaptação metodológica","responsavel":"Contratada / SEMA"},
   {"risco":"Dificuldade de acesso às comunidades (logística, distância, condições de transporte)","impacto":"Alto","probabilidade":"Médio","controles":"Planejamento logístico antecipado","acoes":"Ajuste de rotas, uso de transporte adequado e flexibilização de agendas","responsavel":"Contratada"},
   {"risco":"Condições climáticas adversas (chuvas intensas, cheias, seca)","impacto":"Alto","probabilidade":"Médio","controles":"Planejamento considerando a sazonalidade","acoes":"Reprogramação de visitas e atividades de campo","responsavel":"Contratada / SEMA"},
   {"risco":"Insuficiência ou baixa qualificação da equipe técnica","impacto":"Alto","probabilidade":"Baixo","controles":"Exigência de equipe qualificada no edital","acoes":"Substituição ou capacitação da equipe","responsavel":"Contratada"},
   {"risco":"Falhas na coleta, sistematização e análise de dados","impacto":"Médio","probabilidade":"Médio","controles":"Padronização metodológica e supervisão técnica","acoes":"Revisão dos dados, treinamento da equipe e auditoria interna","responsavel":"Contratada / SEMA"},
   {"risco":"Não atingimento das metas","impacto":"Alto","probabilidade":"Médio","controles":"Monitoramento por indicadores","acoes":"Redefinição de estratégias e intensificação das ações de campo","responsavel":"Contratada / SEMA"},
   {"risco":"Conflitos sociais ou resistência local","impacto":"Médio","probabilidade":"Baixo","controles":"Articulação institucional e diálogo com lideranças","acoes":"Mediação de conflitos e adaptação da abordagem","responsavel":"SEMA / Contratada"},
   {"risco":"Problemas institucionais ou falhas de articulação entre parceiros","impacto":"Médio","probabilidade":"Baixo","controles":"Reuniões periódicas de alinhamento","acoes":"Reforço da governança e definição clara de responsabilidades","responsavel":"SEMA / UNESCO"},
   {"risco":"Descumprimento contratual por parte da contratada","impacto":"Alto","probabilidade":"Baixo","controles":"Fiscalização e acompanhamento técnico","acoes":"Aplicação de penalidades e eventual substituição","responsavel":"SEMA / UNESCO"},
   {"risco":"Problemas na produção de relatórios e prestação de contas","impacto":"Médio","probabilidade":"Médio","controles":"Modelos padronizados e acompanhamento","acoes":"Revisões periódicas e correções antes da entrega final","responsavel":"Contratada / SEMA"}]}',
 '{"colunas":[{"chave":"risco","rotulo":"Descrição do risco","tipo":"texto"},{"chave":"impacto","rotulo":"Impacto","tipo":"lista","opcoes":["Alto","Médio","Baixo"]},{"chave":"probabilidade","rotulo":"Probabilidade","tipo":"lista","opcoes":["Alto","Médio","Baixo"]},{"chave":"controles","rotulo":"Controles de risco","tipo":"texto"},{"chave":"acoes","rotulo":"Ações de mitigação","tipo":"texto"},{"chave":"responsavel","rotulo":"Responsável pelo risco","tipo":"texto"}]}'),
('pj2.monitoria', 'pj_servicos', '6.3', 'Monitoria do contrato', 2, 'tr', 'texto', 2110, true, 'PJ', null, false, null,
 'A monitoria do contrato para acompanhamento dos prazos e qualidade do Projeto será realizada por meio de reuniões virtuais ou presenciais semanais, com a participação de representantes das instâncias envolvidas. A SEMA/AC, juntamente com a UNESCO, fará a supervisão técnica da execução do contrato, com base em visitas de campo, reuniões de acompanhamento e avaliação dos produtos entregues.',
 null, null),
('pj2.avaliacao_texto', 'pj_servicos', '7', 'Critérios de avaliação (habilitação e técnicos)', 1, 'tr', 'texto', 2120, true, 'PJ', null, false, null,
 E'O método de avaliação adotado neste certame é o indicado nos Dados da Solicitação de Proposta, conforme previsto neste Termo de Referência.\nPara fins de Habilitação e Classificação da Proposta Técnica, as licitantes deverão apresentar a documentação, devidamente identificada como “DOCUMENTAÇÃO DE HABILITAÇÃO” e “DOCUMENTAÇÃO DE HABILITAÇÃO TÉCNICA”.\nPara uma melhor organização da montagem da proposta bem como de sua avaliação, as licitantes são orientadas a seguir as tabelas de documentos obrigatórios 7.1 e 7.2 na elaboração de duas propostas (usando como um checklist).\nA não apresentação de qualquer um dos documentos listados nas tabelas abaixo implicará na imediata desclassificação da Licitante.\nA UNESCO se reserva ao direito de solicitar documentos adicionais que comprovem a capacidade técnica da instituição.',
 null, null),
('pj2.habilitacao', 'pj_servicos', '7.1', 'Documentação de habilitação', 2, 'tr', 'fixo', 2130, false, 'PJ', null, false, null,
 E'Quadro oficial de habilitação jurídica, regularidade fiscal e qualificação econômico-financeira (empresas brasileiras: situação jurídica, CNPJ, inscrição estadual ou municipal, regularidade com as Fazendas Federal, Estadual e Municipal e com o FGTS, balanço patrimonial com índice de liquidez corrente igual ou superior a 1, certidão negativa de falência, identidade e CPF do responsável legal e dados bancários; instituições estrangeiras: equivalentes do país de origem). O texto integral vem do modelo oficial em Word.',
 null, null),
('pj2.hab_tecnica', 'pj_servicos', '7.2', 'Documentos de habilitação técnica', 2, 'tr', 'tabela_entregas', 2140, true, 'PJ', null, false,
 'Checklist que a licitante preenche. Acrescente a experiência mínima da instituição e a formação e experiência obrigatórias de cada membro da equipe-chave.', null,
 '{"intro":"A empresa deve apresentar na sua proposta técnica o seu portfólio, o Formulário de Apresentação da Proposta (Anexo IV) e o Formulário de Informações do Fornecedor (Anexo VI).","linhas":[
   {"item":"1","requisito":"Proposta Técnica que atenda aos requisitos solicitados neste Edital."},
   {"item":"2","requisito":"Proposta Financeira com o Formulário da Tabela de Preços (Anexo V), contendo todos os elementos que influenciam no valor final da contratação, enviada separadamente da proposta técnica."},
   {"item":"3","requisito":"Formulário de Apresentação da Proposta (Anexo IV)."},
   {"item":"4","requisito":"Formulário de Informações do Fornecedor (Anexo VI)."},
   {"item":"5","requisito":"Formulário de apresentação de proposta em consórcio (Anexo VII), se aplicável."},
   {"item":"6","requisito":"Plano de trabalho e metodologia, tratando das prioridades, atividades, prazos e produtos deste Termo de Referência (item 6)."}]}',
 '{"colunas":[{"chave":"item","rotulo":"Nº","tipo":"texto"},{"chave":"requisito","rotulo":"Comprovação exigida","tipo":"texto"}]}'),
('pj2.criterios', 'pj_servicos', '7.3', 'Tabela de pontuação de critérios de avaliação técnica', 2, 'tr', 'tabela_criterios', 2150, true, 'PJ', null, false,
 'O total tem de ser igual à pontuação técnica máxima dos Dados da solicitação. Acrescente as linhas da equipe-chave (formação e experiência de cada profissional).', null,
 '{"intro":"Cumpridos os critérios de qualificação e apresentados os documentos obrigatórios exigidos, a pontuação da proposta técnica será atribuída conforme a tabela abaixo. Para ser qualificada tecnicamente, a licitante deverá obter, no mínimo, 70% da pontuação total.","linhas":[
   {"grupo":"Qualificação e experiência da instituição","item":"1.1","tipo":"obrigatorio","descritivo":"É obrigatório apresentar no mínimo __ anos de experiência, por meio de atestados positivos de capacidade técnica emitidos por diferentes pessoas jurídicas de direito público ou privado, na execução de projetos e serviços relacionados ao objeto.","faixas":[{"pct":100,"pontos":100,"rotulo":"6 ou mais anos de experiência"},{"pct":85,"pontos":85,"rotulo":"5 anos de experiência"},{"pct":70,"pontos":70,"rotulo":"4 anos de experiência"}],"pontos":100},
   {"grupo":"Plano de trabalho, metodologia e abordagem","item":"3.1","descritivo":"Abordagem proposta para a realização do trabalho, demonstrando o grau de entendimento da empresa para as atividades descritas nos objetivos e requisitos do TOR.","faixas":[{"pct":100,"pontos":100,"rotulo":"Excelente evidência da capacidade para atender e superar os requisitos"},{"pct":85,"pontos":85,"rotulo":"Boa evidência da capacidade para atender e superar os requisitos"},{"pct":70,"pontos":70,"rotulo":"Evidência satisfatória da capacidade para atender os requisitos"},{"pct":50,"pontos":50,"rotulo":"Evidência marginalmente aceitável / fraca"},{"pct":25,"pontos":25,"rotulo":"Evidência insuficiente"},{"pct":0,"pontos":0,"rotulo":"Nenhuma informação submetida ou inaceitável"}],"pontos":100},
   {"grupo":"Plano de trabalho, metodologia e abordagem","item":"3.2","descritivo":"Qualidade técnica da metodologia de forma a assegurar a eficiência e o melhor custo-benefício: até que ponto a proposta é viável e coerente com os produtos requisitados e responde aos desafios do TOR.","faixas":[{"pct":100,"pontos":100,"rotulo":"Excelente evidência da capacidade para atender e superar os requisitos"},{"pct":85,"pontos":85,"rotulo":"Boa evidência da capacidade para atender e superar os requisitos"},{"pct":70,"pontos":70,"rotulo":"Evidência satisfatória da capacidade para atender os requisitos"},{"pct":50,"pontos":50,"rotulo":"Evidência marginalmente aceitável / fraca"},{"pct":25,"pontos":25,"rotulo":"Evidência insuficiente"},{"pct":0,"pontos":0,"rotulo":"Nenhuma informação submetida ou inaceitável"}],"pontos":100},
   {"grupo":"Plano de trabalho, metodologia e abordagem","item":"3.3","descritivo":"Clareza geral da proposta: elementos claros e na sequência das atividades, planejamento lógico, realista e eficiente, com divisão de tarefas na equipe e entrega pontual dos produtos.","faixas":[{"pct":100,"pontos":50,"rotulo":"Excelente evidência da capacidade para atender e superar os requisitos"},{"pct":85,"pontos":42.5,"rotulo":"Boa evidência da capacidade para atender e superar os requisitos"},{"pct":70,"pontos":35,"rotulo":"Evidência satisfatória da capacidade para atender os requisitos"},{"pct":50,"pontos":25,"rotulo":"Evidência marginalmente aceitável / fraca"},{"pct":25,"pontos":12.5,"rotulo":"Evidência insuficiente"},{"pct":0,"pontos":0,"rotulo":"Nenhuma informação submetida ou inaceitável"}],"pontos":50}]}',
 '{"colunas":[{"chave":"grupo","rotulo":"Critério","tipo":"texto"},{"chave":"item","rotulo":"Item","tipo":"texto"},{"chave":"descritivo","rotulo":"Questões a serem consideradas","tipo":"texto"},{"chave":"faixas","rotulo":"Escala de pontuação","tipo":"faixas"},{"chave":"pontos","rotulo":"Pontos totais","tipo":"numero"}]}'),
('pj2.desempate', 'pj_servicos', '7.4', 'Critério de desempate', 2, 'tr', 'texto', 2160, true, 'PJ', null, false, null,
 E'Em caso de empate na pontuação final (média ponderada da proposta técnica e financeira), será considerada ganhadora a empresa participante que obtiver a maior nota nos critérios da tabela de pontuação da proposta técnica nesta ordem:\n1 - Maior nota no critério “Qualificação e experiência da instituição”;\n2 - Persistindo o empate, maior nota no critério “Qualificação e experiência do coordenador”.',
 null, null),
('pj2.proposta', 'pj_servicos', '8', 'Proposta financeira', 1, 'tr', 'texto', 2170, true, 'PJ', null, false, null,
 E'A empresa proponente deverá enviar à UNESCO Proposta Financeira conforme descrito/detalhado no Anexo V – Formulário de Tabela de Preços, informando o valor total para desenvolvimento do contrato.\nTodos os valores informados na Proposta Financeira deverão ser brutos, considerando os impostos incidentes. Deverão ser detalhados todos os custos por produtos e etapas, assim como o preço global do projeto. A UNESCO ficará isenta de qualquer responsabilidade referente aos cálculos de impostos.',
 null, null),
('pj2.pagamento', 'pj_servicos', '9', 'Pagamento dos produtos/serviços', 1, 'tr', 'texto', 2180, true, 'PJ', null, false,
 'O número do projeto e o CNPJ da UNESCO na nota fiscal vêm de Dados do sistema na geração do arquivo.',
 E'Os serviços deverão ser iniciados logo após a assinatura do Contrato.\nA UNESCO será rigorosa na conferência dos produtos/serviços entregues/prestados, reservando-se o direito de conceder a autorização do seu pagamento condicionada à qualidade do produto/serviço entregue/prestado.\nCada pagamento será efetuado em até 10 (dez) dias úteis, após o recebimento e ateste pelo Projeto e pela UNESCO da prestação do serviço/entrega do produto, segundo as especificações constantes neste Termo de Referência.\nAs parcelas serão pagas mediante a emissão de Nota Fiscal por parte da Contratada contendo discriminação detalhada dos serviços/produtos.\nA Nota Fiscal deverá ser emitida em nome da UNESCO – Organização das Nações Unidas para a Educação, a Ciência e a Cultura, com o número do projeto.\nA UNESCO não efetua o ressarcimento de nenhum imposto pago pela empresa.\nCaso a licitante apresente proposta em consórcio, a assinatura do contrato e os respectivos pagamentos serão realizados somente com a empresa líder do consórcio, que será a única emissora de nota fiscal.',
 null, null),
('pj2.entrega_produtos', 'pj_servicos', '10', 'Local e forma de apresentação dos produtos', 1, 'tr', 'texto', 2190, true, 'PJ', null, false, null,
 E'Os documentos produzidos deverão ser entregues em 02 vias impressas e 1 (uma) versão digital. O local de entrega dos produtos será informado à empresa vencedora quando da assinatura do contrato.\nAs entregas parciais e finais de cada etapa ou produto devem ser feitas em consonância com o Plano de Trabalho e com o Cronograma de pagamentos.\nOs produtos deverão ser entregues em formato digital editável e em PDF, por meio de protocolo na sede da SEMA/AC e envio eletrônico ao e-mail institucional indicado no contrato. Poderá ser solicitada apresentação presencial dos produtos à equipe técnica da SEMA/AC.',
 null, null),
('pj2.validade', 'pj_servicos', '11', 'Validade da proposta', 1, 'tr', 'auto', 2200, false, 'PJ', null, false,
 'Sai dos Dados da solicitação de proposta (validade da proposta em dias).', null, null, null),
('pj2.penalidades', 'pj_servicos', '12', 'Penalidades', 1, 'tr', 'texto', 2210, true, 'PJ', null, false, null,
 'Multa de 2% sobre o valor total do Contrato e juro de mora de 0,01% (zero vírgula zero um por cento) ao dia, calculada pro rata tempore, sobre o valor total do Contrato, por impontualidade no cumprimento da data final do Contrato e/ou não aceitação pela UNESCO dos serviços ou produtos contratados, exceto se motivada, comprovadamente, por caso fortuito ou motivo de força maior.',
 null, null),
('pj2.fixo_anexo4', 'pj_servicos', 'Anexo IV', 'Formulário de Apresentação de Proposta', 1, 'fixos', 'fixo', 3000, false, 'PJ', null, false,
 'Formulário oficial, preenchido pela licitante.', 'Formulário oficial da UNESCO, preenchido e assinado pela licitante (validade da proposta conforme os Dados da solicitação). O texto integral vem do modelo oficial em Word.', null, null),
('pj2.anexo5', 'pj_servicos', 'Anexo V', 'Formulário de Tabela de Preços', 1, 'anexo5', 'auto', 3010, false, 'PJ', null, false,
 'Gerado a partir dos produtos (item 4: prazo e parcela) e da equipe mínima (item 5: honorários), com os valores em branco para a licitante.', null, null, null),
('pj2.fixo_anexo6', 'pj_servicos', 'Anexo VI', 'Formulário de Informações do Fornecedor', 1, 'fixos', 'fixo', 3020, false, 'PJ', null, false,
 'Formulário oficial, preenchido pela licitante.', 'Formulário oficial da UNESCO, preenchido pela licitante. O texto integral vem do modelo oficial em Word.', null, null),
('pj2.fixo_anexo7', 'pj_servicos', 'Anexo VII', 'Formulário para Apresentação de Proposta em Consórcio', 1, 'fixos', 'fixo', 3030, false, 'PJ', null, false,
 'Formulário oficial, só quando a operação conjunta é permitida.', 'Formulário oficial da UNESCO para proposta em consórcio. O texto integral vem do modelo oficial em Word.', null, null)
on conflict (codigo) do nothing;

update public.tdr_doc_modelos set situacao = 'publicado' where codigo = 'pj_servicos';

-- tipo de coluna 'percentual' (0 a 100), igual a percentual_na
create or replace function public.fn_tdr_doc_norm_valor(c jsonb, v jsonb)
returns jsonb language plpgsql immutable as $$
declare t text := coalesce(c->>'tipo', 'texto'); rot text := coalesce(c->>'rotulo', c->>'chave'); s text; n numeric; r jsonb := '[]'::jsonb; x jsonb;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if t = 'auto' then return null; end if;
  if t = 'simnao' then
    if jsonb_typeof(v) = 'boolean' then return v; end if;
    s := lower(v #>> '{}');
    return case when s in ('true','sim','s','1') then 'true'::jsonb when s in ('false','não','nao','n','0') then 'false'::jsonb else null end;
  end if;
  if t in ('numero','dinheiro','percentual_na','percentual') then
    s := btrim(replace(v #>> '{}', ',', '.'));
    if s = '' then return null; end if;
    begin n := s::numeric; exception when others then
      raise exception 'TDR_DOC: "%" precisa ser um número.', rot; end;
    if n < 0 then raise exception 'TDR_DOC: "%" não pode ser negativo.', rot; end if;
    if t in ('percentual_na','percentual') and n > 100 then raise exception 'TDR_DOC: "%" vai de 0 a 100.', rot; end if;
    return to_jsonb(case when n = trunc(n) then trunc(n) else round(n, 2) end);
  end if;
  if t = 'lista' and c ? 'opcoes' then
    s := nullif(btrim(v #>> '{}'), '');
    if s is null then return null; end if;
    if not (c->'opcoes') ? s then raise exception 'TDR_DOC: "%" não é uma opção de "%".', s, rot; end if;
    return to_jsonb(s);
  end if;
  if t = 'lista' then
    for x in select * from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v
                                                     else to_jsonb(regexp_split_to_array(v #>> '{}', E'\n')) end) loop
      s := nullif(btrim(x #>> '{}'), '');
      if s is not null then r := r || to_jsonb(left(s, 2000)); end if;
    end loop;
    return r;
  end if;
  if t = 'lista_percentual' then
    for x in select * from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v
                                                     else to_jsonb(regexp_split_to_array(v #>> '{}', '[;+ ]+')) end) loop
      s := nullif(btrim(replace(x #>> '{}', ',', '.')), '');
      if s is not null then
        begin n := s::numeric; exception when others then raise exception 'TDR_DOC: "%" precisa ter só números.', rot; end;
        if n <= 0 or n > 100 then raise exception 'TDR_DOC: cada parcela de "%" vai de 0 a 100.', rot; end if;
        r := r || to_jsonb(case when n = trunc(n) then trunc(n) else round(n, 2) end);
      end if;
    end loop;
    return r;
  end if;
  if t = 'faixas' then
    if jsonb_typeof(v) <> 'array' then return '[]'::jsonb; end if;
    for x in select * from jsonb_array_elements(v) loop
      if coalesce(btrim(x->>'rotulo'), '') = '' and x->'pontos' is null then continue; end if;
      r := r || jsonb_build_array(jsonb_build_object(
        'pct', public.fn_tdr_doc_norm_valor('{"tipo":"percentual_na","rotulo":"% da faixa"}', x->'pct'),
        'pontos', public.fn_tdr_doc_norm_valor('{"tipo":"numero","rotulo":"pontos da faixa"}', x->'pontos'),
        'rotulo', left(btrim(coalesce(x->>'rotulo', '')), 500)));
    end loop;
    return r;
  end if;
  s := nullif(btrim(v #>> '{}'), '');
  return case when s is null then null else to_jsonb(left(s, 4000)) end;
end $$;
revoke execute on function public.fn_tdr_doc_norm_valor(jsonb, jsonb) from public, anon;

-- conferência: + PJ serviços (parcelas = 100%, prazos, equipe, pontuação = total do quadro); faixa acima do item em todos
create or replace function public.fn_tdr_doc_conferir(p_tdr uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t public.tdrs%rowtype; v_mod text; v_cont jsonb; r jsonb := '[]'::jsonb; m record; s jsonb; d jsonb; x jsonb; f jsonb;
        v_soma numeric; v_n integer; v_ant numeric; v_tit text[]; v_dur numeric; v_pts numeric; v_lotes text[]; v_ent text[];
        v_crit text; v_prod text; v_dados jsonb; v_meta numeric;
begin
  select * into t from public.tdrs where id = p_tdr;
  v_mod := coalesce(t.doc_modelo, 'provisorio');
  if v_mod = 'provisorio' then return '[]'::jsonb; end if;
  select conteudo into v_cont from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;

  -- obrigatórias e campos obrigatórios dos quadros (todos os modelos)
  for m in select * from public.tdr_doc_secoes_modelo where modelo = v_mod and ativo and tipo not in ('titulo','fixo','auto') order by ordem loop
    select x2 into s from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = m.codigo;
    d := s->'dados';
    if m.tipo = 'texto' and m.obrigatoria and coalesce(btrim(s->>'texto'), '') = '' then
      r := r || jsonb_build_array(jsonb_build_object('secao', m.codigo, 'numero', m.numero, 'titulo', m.titulo, 'msg', 'Seção obrigatória em branco.'));
    end if;
    if m.tipo = 'campos' and m.esquema ? 'campos' then
      for f in select * from jsonb_array_elements(m.esquema->'campos') loop
        if coalesce((f->>'obrigatorio')::boolean, false) and coalesce(btrim(d->>(f->>'chave')), '') = '' then
          r := r || jsonb_build_array(jsonb_build_object('secao', m.codigo, 'numero', m.numero, 'titulo', m.titulo,
                     'msg', 'Falta preencher: ' || (f->>'rotulo') || '.'));
        end if;
      end loop;
    end if;
  end loop;

  -- tabela de critérios (PF e PJ serviços): faixa não passa os pontos do item
  v_crit := case v_mod when 'pf_ci_produto' then 'pf1.criterios' when 'pj_servicos' then 'pj2.criterios' end;
  if v_crit is not null then
    d := public.fn_tdr_doc_dados(v_cont, v_crit);
    if exists (select 1 from jsonb_array_elements(coalesce(d->'linhas', '[]'::jsonb)) l, jsonb_array_elements(coalesce(l->'faixas', '[]'::jsonb)) fx
                where nullif(fx->>'pontos', '')::numeric > coalesce(nullif(l->>'pontos', '')::numeric, 0)) then
      r := r || jsonb_build_array(jsonb_build_object('secao', v_crit, 'numero', (select numero from public.tdr_doc_secoes_modelo where codigo = v_crit),
                 'titulo', 'Critérios de pontuação', 'msg', 'Há faixa com mais pontos que o total do item.'));
    end if;
  end if;

  if v_mod = 'pf_ci_produto' then
    select x2->'dados' into d from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pf1.produtos';
    v_n := coalesce(jsonb_array_length(d->'linhas'), 0);
    if v_n = 0 then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.produtos', 'numero', '2', 'titulo', 'Produtos', 'msg', 'Nenhum produto cadastrado.'));
    else
      select coalesce(sum(nullif(l->>'valor_brl', '')::numeric), 0) into v_soma from jsonb_array_elements(d->'linhas') l;
      if abs(v_soma - coalesce(t.valor_brl, 0)) > 0.01 then
        r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.produtos', 'numero', '2', 'titulo', 'Produtos',
                   'msg', 'A soma dos produtos (R$ ' || to_char(v_soma, 'FM999G999G990D00') || ') é diferente do valor do TDR (R$ '
                          || to_char(coalesce(t.valor_brl, 0), 'FM999G999G990D00') || ').'));
      end if;
      v_ant := -1; v_tit := '{}';
      select nullif(x2->'dados'->>'duracao_dias', '')::numeric into v_dur from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pf1.quadro';
      for x in select * from jsonb_array_elements(d->'linhas') loop
        if coalesce(btrim(x->>'titulo'), '') = '' or nullif(x->>'prazo_dias', '') is null or nullif(x->>'valor_brl', '') is null then
          r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.produtos', 'numero', '2', 'titulo', 'Produtos', 'msg', 'Produto sem título, prazo ou valor.'));
        end if;
        if nullif(x->>'prazo_dias', '') is not null then
          if (x->>'prazo_dias')::numeric <= v_ant then
            r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.produtos', 'numero', '2', 'titulo', 'Produtos', 'msg', 'Os prazos dos produtos precisam ser crescentes.'));
          end if;
          if v_dur is not null and (x->>'prazo_dias')::numeric > v_dur then
            r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.produtos', 'numero', '2', 'titulo', 'Produtos', 'msg', 'Há produto com prazo maior que a duração do contrato.'));
          end if;
          v_ant := (x->>'prazo_dias')::numeric;
        end if;
        if lower(btrim(x->>'titulo')) = any(v_tit) then
          r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.produtos', 'numero', '2', 'titulo', 'Produtos', 'msg', 'Há produtos com o mesmo título (o modelo não permite).'));
        end if;
        v_tit := v_tit || lower(btrim(coalesce(x->>'titulo', '')));
      end loop;
    end if;
    select x2->'dados' into d from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pf1.criterios';
    select coalesce(sum(nullif(l->>'pontos', '')::numeric), 0) into v_pts from jsonb_array_elements(coalesce(d->'linhas', '[]'::jsonb)) l;
    if v_pts <> 100 then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.criterios', 'numero', '6', 'titulo', 'Critérios pontuáveis',
                 'msg', 'A tabela de critérios soma ' || v_pts || ' pontos; precisa somar 100.'));
    end if;
    select x2->'dados' into d from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pf1.etapas';
    select coalesce(sum(nullif(v2, '')::numeric), 0) into v_soma
      from jsonb_each_text(coalesce(d, '{}'::jsonb)) e(k2, v2) where v2 ~ '^[0-9]+([.,][0-9]+)?$';
    if v_soma > 30 then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pf1.etapas', 'numero', '7', 'titulo', 'Demais etapas',
                 'msg', 'As demais etapas somam ' || v_soma || '%; o máximo é 30%.'));
    end if;
  elsif v_mod = 'pj_bens' then
    select x2->'dados' into d from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pj1.lotes';
    if coalesce(jsonb_array_length(d->'lotes'), 0) = 0 then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pj1.lotes', 'numero', '3', 'titulo', 'Itens por lote', 'msg', 'Nenhum lote cadastrado.'));
    else
      v_lotes := '{}';
      for x in select * from jsonb_array_elements(d->'lotes') loop
        v_lotes := v_lotes || lower(btrim(coalesce(x->>'nome', '')));
        if coalesce(jsonb_array_length(x->'itens'), 0) = 0 then
          r := r || jsonb_build_array(jsonb_build_object('secao', 'pj1.lotes', 'numero', '3', 'titulo', 'Itens por lote',
                     'msg', 'O lote "' || coalesce(x->>'nome', '?') || '" não tem itens.'));
        elsif exists (select 1 from jsonb_array_elements(x->'itens') i
                       where coalesce(btrim(i->>'descricao'), '') = '' or coalesce(btrim(i->>'unidade'), '') = ''
                          or coalesce(nullif(i->>'qtd', '')::numeric, 0) <= 0) then
          r := r || jsonb_build_array(jsonb_build_object('secao', 'pj1.lotes', 'numero', '3', 'titulo', 'Itens por lote',
                     'msg', 'O lote "' || coalesce(x->>'nome', '?') || '" tem item sem descrição, quantidade ou unidade.'));
        end if;
      end loop;
      select x2->'dados' into d from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pj1.entregas';
      select coalesce(array_agg(lower(btrim(l->>'lote'))) filter (where nullif(l->>'prazo_dias', '') is not null and coalesce(btrim(l->>'endereco'), '') <> ''), '{}')
        into v_ent from jsonb_array_elements(coalesce(d->'linhas', '[]'::jsonb)) l;
      if exists (select 1 from unnest(v_lotes) lo where not (lo = any(v_ent))) then
        r := r || jsonb_build_array(jsonb_build_object('secao', 'pj1.entregas', 'numero', '4', 'titulo', 'Cronograma de entrega',
                   'msg', 'Todo lote do item 3 precisa de prazo e endereço de entrega no item 4.'));
      end if;
    end if;
    select x2->'dados' into d from jsonb_array_elements(v_cont->'secoes') x2 where x2->>'codigo' = 'pj1.anexo8';
    if coalesce((d->'pagamento_especial'->>'aplicavel')::boolean, false) then
      select coalesce(sum(p2::numeric), 0) into v_soma from jsonb_array_elements_text(coalesce(d->'pagamento_especial'->'parcelas', '[]'::jsonb)) p2;
      if v_soma <> 100 then
        r := r || jsonb_build_array(jsonb_build_object('secao', 'pj1.anexo8', 'numero', 'Anexo VIII', 'titulo', 'Condições especiais',
                   'msg', 'As parcelas do pagamento especial somam ' || v_soma || '%; precisam somar 100%.'));
      end if;
    end if;
  elsif v_mod = 'pj_servicos' then
    v_dados := public.fn_tdr_doc_dados(v_cont, 'pj2.dados');
    v_prod := 'pj2.produtos';
    d := public.fn_tdr_doc_dados(v_cont, v_prod);
    v_n := coalesce(jsonb_array_length(d->'linhas'), 0);
    if v_n = 0 then
      r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos', 'msg', 'Nenhum produto cadastrado.'));
    else
      select coalesce(sum(nullif(l->>'pct', '')::numeric), 0) into v_soma from jsonb_array_elements(d->'linhas') l;
      if v_soma <> 100 then
        r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos',
                   'msg', 'As parcelas dos produtos somam ' || v_soma || '%; precisam somar 100%.'));
      end if;
      v_ant := -1; v_tit := '{}'; v_dur := nullif(v_dados->>'vigencia_dias', '')::numeric;
      for x in select * from jsonb_array_elements(d->'linhas') loop
        if coalesce(btrim(x->>'titulo'), '') = '' or nullif(x->>'prazo_dias', '') is null or nullif(x->>'pct', '') is null then
          r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos', 'msg', 'Produto sem título, prazo ou parcela.'));
        end if;
        if coalesce(jsonb_array_length(x->'atividades'), 0) = 0 then
          r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos',
                     'msg', 'O produto "' || coalesce(nullif(btrim(x->>'titulo'), ''), '?') || '" não tem atividades.'));
        end if;
        if nullif(x->>'prazo_dias', '') is not null then
          if (x->>'prazo_dias')::numeric <= v_ant then
            r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos', 'msg', 'Os prazos dos produtos precisam ser crescentes.'));
          end if;
          if v_dur is not null and (x->>'prazo_dias')::numeric > v_dur then
            r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos', 'msg', 'Há produto com prazo maior que a vigência do contrato.'));
          end if;
          v_ant := (x->>'prazo_dias')::numeric;
        end if;
        if lower(btrim(x->>'titulo')) = any(v_tit) then
          r := r || jsonb_build_array(jsonb_build_object('secao', v_prod, 'numero', '4', 'titulo', 'Produtos', 'msg', 'Há produtos com o mesmo título.'));
        end if;
        v_tit := v_tit || lower(btrim(coalesce(x->>'titulo', '')));
      end loop;
    end if;
    d := public.fn_tdr_doc_dados(v_cont, 'pj2.equipe');
    if coalesce(jsonb_array_length(d->'linhas'), 0) = 0 then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pj2.equipe', 'numero', '5', 'titulo', 'Equipe mínima', 'msg', 'Nenhum profissional na equipe mínima.'));
    elsif exists (select 1 from jsonb_array_elements(d->'linhas') l
                   where coalesce(btrim(l->>'profissional'), '') = '' or coalesce(nullif(l->>'quantidade', '')::numeric, 0) <= 0
                      or coalesce(btrim(l->>'responsabilidades'), '') = '') then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pj2.equipe', 'numero', '5', 'titulo', 'Equipe mínima',
                 'msg', 'Há profissional sem quantidade, função ou responsabilidades.'));
    end if;
    d := public.fn_tdr_doc_dados(v_cont, 'pj2.riscos');
    if coalesce(jsonb_array_length(d->'linhas'), 0) = 0 then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pj2.riscos', 'numero', '6.2', 'titulo', 'Matriz de riscos', 'msg', 'A matriz de riscos está vazia.'));
    end if;
    d := public.fn_tdr_doc_dados(v_cont, 'pj2.criterios');
    select coalesce(sum(nullif(l->>'pontos', '')::numeric), 0) into v_pts from jsonb_array_elements(coalesce(d->'linhas', '[]'::jsonb)) l;
    v_meta := nullif(v_dados->>'pontuacao_tecnica', '')::numeric;
    if v_meta is not null and v_pts <> v_meta then
      r := r || jsonb_build_array(jsonb_build_object('secao', 'pj2.criterios', 'numero', '7.3', 'titulo', 'Pontuação técnica',
                 'msg', 'A tabela soma ' || v_pts || ' pontos; a pontuação técnica máxima dos Dados da solicitação é ' || v_meta || '.'));
    end if;
  end if;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_conferir(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_conferir(uuid) to authenticated;
