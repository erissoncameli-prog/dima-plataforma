-- (texto aplicado em produção por apply_migration, 29/11/2026)
-- TDR · Fase 2a (docs/tdr/modelos.md, 29/11/2026): modelos oficiais PF e PJ bens no banco
--
--   1. tdr_doc_modelos: modelo versionado; publicado = imutável (o catálogo da versão não muda).
--      'provisorio' = o catálogo da Fase 1 (campos antigos). PF = 'pf_ci_produto' (edital de consultor individual,
--      Anexo I = TR). PJ bens = 'pj_bens' (convite de licitação da UNESCO, Anexo VI = TR). PJ serviços: a enviar.
--   2. tdr_doc_secoes_modelo ganha modelo, número exibido, nível, parte do documento, tipo (texto, campos, tabelas,
--      marcações, fixo, automático), esquema, texto/dados padrão e o campo antigo de tdrs que a seção alimenta
--      (campo_cache; campo_legado segue só no provisório, porque é único).
--   3. tdrs.doc_modelo: qual modelo o TDR usa (só as funções gravam). TDR PF novo já nasce no modelo PF; PJ nasce no
--      provisório até alguém passar para PJ bens (ou, quando chegar, PJ serviços).
--   4. fn_tdr_doc_migrar: "Passar para o modelo oficial" = revisão nova com o texto antigo levado para as seções novas
--      (o que não tem destino vai para a seção de sobra, marcado para revisão). Nada se perde.
--   5. fn_tdr_doc_conferir: pendências do modelo (obrigatórias, soma dos produtos = valor, critérios = 100, lotes…).
--      Na Fase 2a só aparecem na tela; a trava no submeter entra na 2b, junto com a edição das tabelas.
--   6. Proposta de texto só em seção do tipo texto; quadros e tabelas se editam na Fase 2b.

-- ── 1. modelos ──────────────────────────────────────────────────────────
create table if not exists public.tdr_doc_modelos (
  codigo          text primary key,
  nome            text not null,
  tipo_tdr        text not null check (tipo_tdr in ('PF','PJ','ambos')),
  modalidade      text,
  versao          integer not null default 1,
  situacao        text not null default 'rascunho' check (situacao in ('rascunho','publicado','arquivado')),
  descricao       text,
  arquivo_nome    text,
  arquivo_sha256  text,
  criado_em       timestamptz not null default now()
);
alter table public.tdr_doc_modelos enable row level security;
revoke all on table public.tdr_doc_modelos from anon, authenticated;
grant select on table public.tdr_doc_modelos to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_modelos' and policyname = 'tdr_doc_modelos_ler') then
    create policy tdr_doc_modelos_ler on public.tdr_doc_modelos for select to authenticated using (true);
  end if;
end $$;

insert into public.tdr_doc_modelos (codigo, nome, tipo_tdr, modalidade, versao, situacao, descricao, arquivo_nome, arquivo_sha256) values
  ('provisorio', 'Modelo provisório (campos antigos)', 'ambos', null, 1, 'rascunho',
   'Catálogo da Fase 1: os campos de texto que o TDR já tinha.', null, null),
  ('pf_ci_produto', 'Edital de Consultor Individual (produto)', 'PF', 'produto', 1, 'rascunho',
   'Edital da UNESCO para consultor individual por produto, com o Termo de Referência no Anexo I.',
   'TR_1.2.1-009_Uso_Publico_Producao_Comunicacao_218BRA2001.docx', null),
  ('pj_bens', 'Convite para Licitação — bens e serviços afins', 'PJ', 'bens', 1, 'rascunho',
   'Convite de licitação da UNESCO (envelope fechado) para compra de bens, com o Termo de Referência no Anexo VI.',
   'UNES 2643-2026 Edital.pdf', null)
on conflict (codigo) do nothing;

-- ── 2. catálogo com modelo, número, tipo, padrão ────────────────────────
alter table public.tdr_doc_secoes_modelo add column if not exists modelo text references public.tdr_doc_modelos(codigo);
alter table public.tdr_doc_secoes_modelo add column if not exists numero text;
alter table public.tdr_doc_secoes_modelo add column if not exists nivel integer not null default 1;
alter table public.tdr_doc_secoes_modelo add column if not exists parte text;
alter table public.tdr_doc_secoes_modelo add column if not exists tipo text not null default 'texto';
alter table public.tdr_doc_secoes_modelo add column if not exists esquema jsonb;
alter table public.tdr_doc_secoes_modelo add column if not exists texto_padrao text;
alter table public.tdr_doc_secoes_modelo add column if not exists dados_padrao jsonb;
alter table public.tdr_doc_secoes_modelo add column if not exists campo_cache text;
alter table public.tdr_doc_secoes_modelo add column if not exists sobra boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tdr_doc_secoes_modelo_tipo_check') then
    alter table public.tdr_doc_secoes_modelo add constraint tdr_doc_secoes_modelo_tipo_check
      check (tipo in ('titulo','texto','campos','tabela_produtos','tabela_criterios','tabela_lotes','tabela_entregas',
                      'tabela_riscos','marcacoes','fixo','auto'));
  end if;
end $$;
update public.tdr_doc_secoes_modelo set modelo = 'provisorio', parte = 'tr' where modelo is null;

-- modelo publicado não muda: catálogo novo = versão nova
create or replace function public.fn_trg_tdr_doc_modelo_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  if exists (select 1 from public.tdr_doc_modelos m where m.codigo = new.modelo and m.situacao = 'publicado')
     or (tg_op = 'UPDATE' and exists (select 1 from public.tdr_doc_modelos m where m.codigo = old.modelo and m.situacao = 'publicado')) then
    raise exception 'TDR_MODELO: o modelo % está publicado e não muda; correção = versão nova do modelo.', new.modelo using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_doc_modelo_imutavel() from public, anon, authenticated;
create or replace trigger trg_tdr_doc_modelo_imutavel before insert or update on public.tdr_doc_secoes_modelo
  for each row execute function public.fn_trg_tdr_doc_modelo_imutavel();

-- ── 2a. PF: Edital de Consultor Individual (produto) ────────────────────
insert into public.tdr_doc_secoes_modelo
  (codigo, modelo, numero, titulo, nivel, parte, tipo, ordem, obrigatoria, tipo_tdr, campo_cache, sobra, orientacao, texto_padrao, dados_padrao, esquema)
values
('pf1.quadro', 'pf_ci_produto', null, 'Quadro de dados da consultoria', 1, 'quadro', 'campos', 1000, true, 'PF', null, false,
 'Não vai para o edital publicado. A referência e o valor saem do cadastro do TDR.', null,
 '{"modalidade":"Produto","vagas":1,"nivel":"Nível 3 - Superior","modalidade_trabalho":"Híbrido","prazo_inscricao":"Não haverá publicação do edital","entrevista":false,"avaliacao_escrita":false,"comentarios":"Seleção com base no banco de currículos do roster"}',
 '{"campos":[
   {"chave":"area_atuacao","rotulo":"Área de atuação (Position)","tipo":"texto","obrigatorio":true,"campo_cache":"area_atuacao_pt"},
   {"chave":"referencia","rotulo":"Referência da consultoria (Job title)","tipo":"auto","regra":"projeto_edital"},
   {"chave":"modalidade","rotulo":"Modalidade de contrato","tipo":"lista","opcoes":["Produto","Atividades"],"obrigatorio":true},
   {"chave":"vagas","rotulo":"Número de vagas","tipo":"numero","obrigatorio":true},
   {"chave":"nivel","rotulo":"Nível","tipo":"lista","opcoes":["Nível 1","Nível 2","Nível 3 - Superior","Nível 4"],"obrigatorio":true},
   {"chave":"local","rotulo":"Local(is) de execução do trabalho","tipo":"texto","obrigatorio":true},
   {"chave":"modalidade_trabalho","rotulo":"Modalidade de trabalho","tipo":"lista","opcoes":["Presencial","Híbrido","Remoto"],"obrigatorio":true},
   {"chave":"duracao_dias","rotulo":"Duração do contrato em dias","tipo":"numero","obrigatorio":true,"sufixo":"dias, a partir da assinatura do contrato"},
   {"chave":"prazo_inscricao","rotulo":"Prazo para inscrição","tipo":"texto"},
   {"chave":"entrevista","rotulo":"A seleção prevê entrevista ou similar?","tipo":"simnao"},
   {"chave":"avaliacao_escrita","rotulo":"A seleção prevê avaliação escrita / teste?","tipo":"simnao"},
   {"chave":"comentarios","rotulo":"Comentários gerais (Roster)","tipo":"texto"},
   {"chave":"valor","rotulo":"Valor da contratação","tipo":"auto","regra":"valor_tdr"}]}'),
('pf1.edital', 'pf_ci_produto', null, 'Edital de Contratação de Consultor Individual', 1, 'edital', 'fixo', 1100, false, 'PF', null, false,
 'Texto oficial da UNESCO, igual em todo edital de consultor individual.',
 E'Valores fundamentais da UNESCO: compromisso com a organização, integridade, respeito à diversidade e profissionalismo\n\nPROCESSO DE INSCRIÇÃO\nAo identificar uma oportunidade no portal Roster da UNESCO, o candidato deve acionar o botão “Cadastrar”.\nO sistema permitirá que o candidato cadastre seu perfil inicial preenchendo alguns dados pessoais. Na sequência, o sistema enviará um e-mail ao candidato e este deverá, obrigatoriamente, criar uma senha e preencher os demais dados pessoais e profissionais.\nÉ importante lembrar que os dados do curriculum vitae (CV) são utilizados para o processo de seleção. Sendo assim, devem ser cadastrados os dados mais atualizados e completos; informações não cadastradas em formato eletrônico no CV não serão consideradas, mesmo que constem em documentos anexos, conforme informado na plataforma Roster.\nAtenção: É obrigatório preencher todos os campos do formulário eletrônico de forma precisa e completa, incluindo as informações pessoais e o currículo. Para fins de avaliação e seleção, serão consideradas exclusivamente as informações inseridas diretamente no sistema. Currículos ou informações pessoais incluídos nos documentos anexados não serão considerados durante o processo seletivo. Os anexos deverão conter somente os documentos adicionais expressamente solicitados no Edital.\nAo final do cadastro dos dados pessoais e profissionais, o candidato deve selecionar a opção “Apply Selection Process”. O sistema apresentará as oportunidades disponíveis, e o candidato deverá escolher a oportunidade de consultoria e clicar em “Apply”.\nAo se cadastrar para a oportunidade, o perfil do candidato passará a apresentar a informação de que o candidato está concorrendo no processo seletivo escolhido (Applied Selection Processess).\nOs consultores são responsáveis por cumprir suas obrigações fiscais e pelo pagamento de quaisquer impostos e/ou deveres, conforme as leis locais. A UNESCO não reembolsará impostos, taxas ou outras contribuições pelos quais o Consultor Individual possa ser responsável, em relação a quaisquer pagamentos feitos a ele/ela nos termos do contrato a ser firmado.\n\nPROCESSO DE SELEÇÃO\nPor favor, note que todos os candidatos devem preencher uma inscrição online e fornecer informações completas e precisas até o prazo acima.\nQuaisquer modificações nos dados do candidato podem ser feitas até a data final da inscrição para a oportunidade. Caso o candidato faça alterações no seu CV após a inscrição inicial, ele/ela deve reenviá-lo, clicando no botão “Reapply”. É importante ressaltar que as alterações serão refletidas somente na oportunidade na qual o candidato se inscreveu, se o prazo para inscrição não tiver sido finalizado.\nO processo pode incluir vídeos pré-gravados e/ou avaliações escritas, entrevistas com um painel, bem como verificações de referências. Além disso, os candidatos podem ser solicitados a fornecer quaisquer informações adicionais que sejam pertinentes às qualificações da posição.\n\nINFORMAÇÕES ADICIONAIS\nA UNESCO lembra que a consideração primordial na contratação de Consultores Individuais deve ser a necessidade de assegurar os mais altos padrões de eficiência, competência técnica e integridade.\nA UNESCO implementa uma política de tolerância zero contra todas as formas de assédio.\nIndivíduos de grupos minoritários, indígenas e pessoas com deficiência são igualmente incentivados a se candidatar.\nTodas as solicitações serão tratadas com o mais alto nível de confidencialidade.\nA UNESCO não cobra taxas em nenhuma etapa do processo seletivo.\n\nCompõe este Edital o seguinte Anexo:\nAnexo I – Termo de Referência',
 null, null),
('pf1.t1', 'pf_ci_produto', '1', 'Finalidade da consultoria', 1, 'tr', 'titulo', 1200, false, 'PF', null, false, null, null, null, null),
('pf1.objeto', 'pf_ci_produto', '1.1', 'Objeto / área de atuação ou posição', 2, 'tr', 'texto', 1210, true, 'PF', 'objeto_pt', false,
 'O que será contratado, em uma ou duas frases.', null, null, null),
('pf1.contexto', 'pf_ci_produto', '1.2', 'Contexto da consultoria', 2, 'tr', 'texto', 1220, true, 'PF', null, false,
 'O programa, a atividade e de onde vem a necessidade.', null, null, null),
('pf1.motivos', 'pf_ci_produto', '1.3', 'Motivos e relevância', 2, 'tr', 'texto', 1230, true, 'PF', null, false, null, null, null, null),
('pf1.necessidade', 'pf_ci_produto', '1.4', 'Necessidade da consultoria', 2, 'tr', 'texto', 1240, true, 'PF', 'escopo_pt', false,
 'O que a consultoria precisa entregar e como se articula com as outras.', null, null, null),
('pf1.insumos', 'pf_ci_produto', '1.5', 'Insumos para a realização da consultoria', 2, 'tr', 'texto', 1250, true, 'PF', null, false,
 'O que a UNESCO e a SEMA disponibilizam (1.5.1 a 1.5.4) e o que fica por conta do(a) consultor(a).',
 E'A UNESCO disponibilizará ao(à) consultor(a), conforme a necessidade e observadas as regras de confidencialidade, os seguintes insumos:\n\n1.5.1. Documentos técnicos e institucionais\n- \n\n1.5.2. Modelos, templates e instrumentos padronizados\n- \n\n1.5.3. Informações técnicas, operacionais e administrativas\n- \n\n1.5.4. Orientação institucional e articulação\n- Orientações técnicas do(a) Oficial de Projeto da UNESCO e da equipe responsável pelo Programa;\n- Análise e validação dos documentos apresentados pelo(a) consultor(a), com encaminhamento de comentários e solicitações de ajustes, conforme os procedimentos institucionais aplicáveis.\n\nSerão de responsabilidade do(a) consultor(a):\n- equipamentos de informática, conexão à internet, softwares de uso corrente e demais recursos necessários ao trabalho remoto;\n- organização, análise e tratamento dos documentos e informações recebidos, em conformidade com as regras de confidencialidade, proteção de dados pessoais e segurança da informação;\n- comunicação tempestiva de riscos, atrasos ou necessidade de esclarecimentos que possam afetar os prazos ou a qualidade dos produtos. A entrega oportuna de documentos, decisões e validações pela UNESCO e pelas demais partes envolvidas constitui premissa para o cumprimento do cronograma da consultoria;\n- deslocamento ou viagens que deverão ser custeados pelo consultor já incluídos no valor da consultoria.',
 null, null),
('pf1.interdependencias', 'pf_ci_produto', '1.6', 'Interdependências e trabalho em equipe', 2, 'tr', 'texto', 1260, true, 'PF', null, false,
 'Com quem a consultoria trabalha e do que depende para cumprir os prazos.', null, null, null),
('pf1.acompanhamento', 'pf_ci_produto', '1.7', 'Acompanhamento e monitoramento do contrato', 2, 'tr', 'texto', 1270, true, 'PF', null, false,
 'Quem acompanha e os indicadores de desempenho.',
 E'O acompanhamento será realizado pelo(a) Oficial de Projeto da UNESCO e pela equipe do Projeto.\n\nO acompanhamento compreenderá a análise dos produtos entregues, a verificação do cumprimento dos prazos e das atividades previstas, a solicitação de ajustes, quando necessários, e a avaliação da qualidade técnica das entregas antes de sua aprovação.\n\nSerão considerados os seguintes indicadores de desempenho:\n1 - Cumprimento dos prazos estabelecidos para a entrega dos produtos e execução das atividades previstas.\n2 - Conformidade dos documentos técnicos com o objeto, as atividades e os resultados esperados definidos neste Termo de Referência.\n3 - Qualidade técnica, clareza, consistência e aplicabilidade dos relatórios, análises, propostas e instrumentos produzidos.\n4 - Capacidade de articulação e comunicação com as equipes envolvidas, incluindo a participação nas reuniões de alinhamento necessárias à execução da consultoria.\n5 - Incorporação dos comentários e ajustes solicitados pela equipe responsável, com entrega das versões finais dos documentos em formato editável.',
 null, null),
('pf1.outras', 'pf_ci_produto', '1.8', 'Outras previsões não estabelecidas acima', 2, 'tr', 'texto', 1280, false, 'PF', null, true, null,
 'A aprovação dos produtos e a autorização dos pagamentos observarão os procedimentos institucionais e as condições estabelecidas no instrumento contratual.',
 null, null),
('pf1.produtos', 'pf_ci_produto', '2', 'Produtos, atividades e cronograma de entregas', 1, 'tr', 'tabela_produtos', 1300, true, 'PF', null, false,
 'Produtos não podem ter a redação idêntica, pois são produtos distintos. A soma dos valores é o valor do TDR.',
 null,
 '{"intro":"Os produtos abaixo correspondem à vigência da consultoria. Cada produto deverá conter, conforme aplicável, relatório de atividades, registros das reuniões e oficinas realizadas, listas de presença, documentos técnicos elaborados ou revisados, mapas e bases de dados utilizados, análises efetuadas, pendências identificadas e recomendações para os encaminhamentos subsequentes. Os instrumentos deverão ser entregues em versão editável.","linhas":[]}',
 '{"colunas":[{"chave":"titulo","rotulo":"Produto","tipo":"texto"},{"chave":"atividades","rotulo":"Atividades","tipo":"lista"},{"chave":"prazo_dias","rotulo":"Data de entrega (dias a partir da assinatura)","tipo":"numero"},{"chave":"valor_brl","rotulo":"Valor (R$)","tipo":"dinheiro"}]}'),
('pf1.local', 'pf_ci_produto', '3', 'Local de trabalho', 1, 'tr', 'texto', 1400, true, 'PF', null, false,
 'Presencial, híbrido ou remoto; reuniões e visitas de campo previstas.', null, null, null),
('pf1.competencias', 'pf_ci_produto', '4', 'Das competências do consultor', 1, 'tr', 'fixo', 1500, false, 'PF', null, false,
 'Competency Framework da UNESCO.',
 E'O Competency Framework da UNESCO estabelece um conjunto de valores, comportamentos, capacidades e atitudes esperados do consultor e que levam a uma performance bem-sucedida.\n\n4.1. Responsabilização — Demonstra confiabilidade em todos os aspectos do próprio trabalho, responsabiliza-se por suas palavras e ações e mantém um padrão consistente em que se pode confiar.\n4.2. Comunicação — Transmite e compartilha informações e ideias de forma eficaz, escuta atentamente, confirma o entendimento e considera diferentes pontos de vista.\n4.3. Trabalho em equipe — Trabalha eficazmente com colegas e lhes oferece apoio, promovendo um ambiente positivo e colaborativo.\n4.4. Inovação — Demonstra iniciativa e criatividade, desenvolvendo novas ideias e abordagens e tomando a iniciativa quando necessário.\n4.5. Foco em resultado — Concentra-se na entrega dos resultados acordados, assume responsabilidade por eles e compreende como contribuem para os objetivos da Organização.\n4.6. Planejamento e organização — Estabelece um curso de ação realista e sistemático para alcançar objetivos, define prioridades e aloca recursos de forma eficaz.\n4.7. Compartilhamento de conhecimento e melhoria contínua — Mantém-se atualizado sobre novos desenvolvimentos em sua área de competência e promove a gestão do conhecimento e uma cultura de aprendizagem.\n\n(Os comportamentos de cada competência seguem o texto integral do modelo.)',
 null, null),
('pf1.t5', 'pf_ci_produto', '5', 'Requisitos mínimos de qualificação', 1, 'tr', 'titulo', 1600, false, 'PF', null, false, null, null, null, null),
('pf1.formacao', 'pf_ci_produto', '5.1.1', 'Critério obrigatório — Formação acadêmica', 3, 'tr', 'texto', 1610, true, 'PF', 'formacao_minima_pt', false,
 'Os candidatos que não atenderem aos critérios mínimos obrigatórios não serão considerados elegíveis.', null, null, null),
('pf1.experiencia', 'pf_ci_produto', '5.1.2', 'Critério obrigatório — Experiência profissional comprovada', 3, 'tr', 'texto', 1620, true, 'PF', 'experiencia_requerida_pt', false,
 'Anos ou período de experiência exigidos.', null, null, null),
('pf1.habilidades', 'pf_ci_produto', '5.1.3', 'Critério obrigatório — Habilidades e competências', 3, 'tr', 'texto', 1630, true, 'PF', null, false, null, 'Não aplicável.', null, null),
('pf1.idiomas', 'pf_ci_produto', '5.1.4', 'Critério obrigatório — Idiomas', 3, 'tr', 'texto', 1640, true, 'PF', null, false, null, 'Não aplicável.', null, null),
('pf1.desejaveis', 'pf_ci_produto', '5.2', 'Critérios desejáveis', 2, 'tr', 'texto', 1650, false, 'PF', null, false,
 'Não eliminatórios; contam na Tabela de Critérios Pontuáveis (item 6).',
 E'Os candidatos que atenderem aos critérios mínimos obrigatórios serão elegíveis para a avaliação do atendimento aos critérios desejáveis.\nEmbora não sejam eliminatórios, os critérios desejáveis serão importantes para contribuir para uma melhor colocação do candidato no cômputo de pontuação no processo seletivo, conforme estabelecido no item 6, Tabela de Critérios Pontuáveis.\n\n5.2.1. Critério desejável 1 – \n5.2.2. Critério desejável 2 – \n\n* As comprovações das qualificações declaradas poderão ser solicitadas a qualquer momento do processo seletivo.',
 null, null),
('pf1.criterios', 'pf_ci_produto', '6', 'Tabela de critérios pontuáveis', 1, 'tr', 'tabela_criterios', 1700, true, 'PF', null, false,
 'Total de 100 pontos. Pontuação inferior a 70% da máxima desclassifica o candidato.',
 null,
 '{"intro":"Seu CV eletrônico no portal Roster será avaliado, e os avaliadores atribuirão os pontos correspondentes aos critérios obrigatórios e desejáveis, conforme a tabela de pontuação a seguir. Qualquer candidato com pontuação inferior a 70% da pontuação máxima alcançável será automaticamente desclassificado.","linhas":[
   {"grupo":"Qualificação do candidato","item":"1.1","tipo":"obrigatorio","descritivo":"É obrigatório ter graduação em uma das áreas de formação indicadas neste Termo de Referência","faixas":[{"pct":100,"pontos":30,"rotulo":"Mestrado ou doutorado completo"},{"pct":85,"pontos":25.5,"rotulo":"Especialização"},{"pct":70,"pontos":21,"rotulo":"Graduação"}],"pontos":30},
   {"grupo":"Qualificação do candidato","item":"1.2","tipo":"desejavel","descritivo":"É desejável ter pós-graduação em ","faixas":[{"pct":100,"pontos":10,"rotulo":"pós-graduação stricto sensu na área do critério desejável 1"},{"pct":70,"pontos":7,"rotulo":"pós-graduação lato sensu na área do critério desejável 1"},{"pct":50,"pontos":5,"rotulo":"curso de extensão ou treinamento na área do critério desejável 1"},{"pct":0,"pontos":0,"rotulo":"não tem formação na área do critério desejável 1"}],"pontos":10},
   {"grupo":"Experiência do candidato","item":"2.1","tipo":"obrigatorio","descritivo":"É obrigatório ter no mínimo  anos de experiência em ","faixas":[{"pct":100,"pontos":40,"rotulo":"5 ou mais anos de experiência"},{"pct":85,"pontos":34,"rotulo":"3 a 4 anos de experiência"},{"pct":70,"pontos":28,"rotulo":"2 anos de experiência"}],"pontos":40},
   {"grupo":"Experiência do candidato","item":"2.2","tipo":"desejavel","descritivo":"É desejável ter experiência em ","faixas":[{"pct":100,"pontos":20,"rotulo":"4 ou mais anos de experiência"},{"pct":70,"pontos":14,"rotulo":"3 anos de experiência"},{"pct":50,"pontos":10,"rotulo":"até 2 anos de experiência"},{"pct":0,"pontos":0,"rotulo":"não tem experiência na área"}],"pontos":20}]}',
 '{"colunas":[{"chave":"grupo","rotulo":"Descrição geral","tipo":"texto"},{"chave":"item","rotulo":"Item","tipo":"texto"},{"chave":"descritivo","rotulo":"Descritivo do item","tipo":"texto"},{"chave":"faixas","rotulo":"Pontos","tipo":"faixas"},{"chave":"pontos","rotulo":"Pontos totais por item","tipo":"numero"}]}'),
('pf1.etapas', 'pf_ci_produto', '7', 'Demais etapas do processo de seleção (no máximo 30% dos pontos)', 1, 'tr', 'campos', 1800, true, 'PF', null, false,
 'Deixe em branco o que não se aplica. A soma não passa de 30%.', null,
 '{"entrevista":null,"teste":null,"prototipo":null,"outros":null}',
 '{"campos":[{"chave":"entrevista","rotulo":"Entrevista (% dos pontos)","tipo":"percentual_na"},{"chave":"teste","rotulo":"Teste escrito (% dos pontos)","tipo":"percentual_na"},{"chave":"prototipo","rotulo":"Apresentação de protótipo (% dos pontos)","tipo":"percentual_na"},{"chave":"outros","rotulo":"Outros (% dos pontos)","tipo":"percentual_na"}]}'),
('pf1.desempate', 'pf_ci_produto', '8', 'Critérios de desempate', 1, 'tr', 'texto', 1900, true, 'PF', null, false,
 'Ordem hierárquica aplicada só aos critérios da tabela pontuável.',
 E'Os seguintes critérios de desempate serão aplicados exclusivamente aos critérios estabelecidos na Tabela de Critérios Pontuáveis e apresentam maior relevância para a boa performance e execução dos produtos/serviços da consultoria.\nOs avaliadores observarão a seguinte ordem hierárquica como critério de desempate:\na) Maior pontuação em critério obrigatório experiência profissional.\nb) Maior pontuação em critério desejável experiência profissional.',
 null, null),
('pf1.conclusao', 'pf_ci_produto', '9', 'Conclusão do processo seletivo', 1, 'tr', 'fixo', 2000, false, 'PF', null, false, null,
 E'Os candidatos elegíveis que cumprirem todas as etapas do processo seletivo descrito neste Edital e neste Termo de Referência e tiverem obrigatoriamente obtido acima de 70% dos pontos da Tabela de Critérios Pontuáveis serão classificados em ordem decrescente, da maior para a menor pontuação.\nO candidato que obtiver a maior pontuação total, consideradas todas as etapas do processo, será convocado para a assinatura do Contrato de Consultor Individual.\nEm caso de desistência do candidato com maior pontuação, será convocado o candidato com a segunda maior pontuação. Tal procedimento se repetirá até que o contrato seja aceito.',
 null, null),
('pf1.anexos', 'pf_ci_produto', '10', 'Anexos ao TOR', 1, 'tr', 'texto', 2100, false, 'PF', null, false, null, 'Não aplicável.', null, null)
on conflict (codigo) do nothing;

-- ── 2b. PJ: Convite para licitação de bens ──────────────────────────────
insert into public.tdr_doc_secoes_modelo
  (codigo, modelo, numero, titulo, nivel, parte, tipo, ordem, obrigatoria, tipo_tdr, campo_cache, sobra, orientacao, texto_padrao, dados_padrao, esquema)
values
('pj1.rosto', 'pj_bens', null, 'Convite para licitação (página de rosto)', 1, 'fixos', 'fixo', 1000, false, 'PJ', null, false,
 'Montado pela UNESCO com o objeto (item 1 do TR), o número do processo e o prazo de envio.',
 E'Página de rosto do convite: objeto da licitação, lista dos anexos (Parte 1 — Procedimentos de Licitação: Anexos I a V; Parte 2 — Requisitos da Oferta: Anexos VI a VIII), prazo e forma de envio pela Plataforma de Licitações da UNESCO e canal de esclarecimentos.',
 null, null),
('pj1.fixo_anexo1', 'pj_bens', 'Anexo I', 'Instruções para Licitantes', 1, 'fixos', 'fixo', 1010, false, 'PJ', null, false,
 'Texto oficial da UNESCO.',
 'Texto oficial da UNESCO (introdução, licitantes elegíveis, conflito de interesses, preparação, envio e abertura das propostas, avaliação e adjudicação). O texto integral vem do modelo oficial em Word.',
 null, null),
('pj1.anexo2', 'pj_bens', 'Anexo II', 'Formulário de Dados da Licitação', 1, 'anexo2', 'campos', 1100, true, 'PJ', null, false,
 'Completa as Instruções para Licitantes; prevalece sobre elas em caso de conflito.', null,
 '{"termos_entrega":"Conforme item 4 do Termo de Referência (Incoterm DAP).","transporte":"O modo de transporte preferencial do ponto de origem até o local de entrega deve ser terrestre, podendo ser utilizado transporte aéreo, quando necessário.","destino":"Áreas de Proteção Ambiental (APAs) do Igarapé São Francisco e do Lago do Amapá - Brasil","validade_dias":180,"ofertas_parciais":false,"idioma":"Português"}',
 '{"campos":[
   {"chave":"prazo_apresentacao","rotulo":"Prazo para apresentação","tipo":"auto","regra":"prazo_licitacao"},
   {"chave":"termos_entrega","rotulo":"Termos de entrega","tipo":"texto","obrigatorio":true},
   {"chave":"transporte","rotulo":"Modalidade de transporte","tipo":"texto","obrigatorio":true},
   {"chave":"destino","rotulo":"Mercadorias destinadas para uso em","tipo":"texto","obrigatorio":true},
   {"chave":"validade_dias","rotulo":"Período de validade da proposta (dias)","tipo":"numero","obrigatorio":true},
   {"chave":"ofertas_parciais","rotulo":"São permitidas propostas com ofertas parciais?","tipo":"simnao"},
   {"chave":"idioma","rotulo":"Idioma da proposta","tipo":"lista","opcoes":["Português","Inglês","Espanhol"],"obrigatorio":true}]}'),
('pj1.fixo_anexo3', 'pj_bens', 'Anexo III', 'Formulário de Apresentação de Proposta', 1, 'fixos', 'fixo', 1200, false, 'PJ', null, false,
 'Formulário oficial, preenchido pelo licitante.', 'Formulário oficial da UNESCO, preenchido e assinado pelo licitante. O texto integral vem do modelo oficial em Word.', null, null),
('pj1.anexo4', 'pj_bens', 'Anexo IV', 'Formulário de Tabela de Preços', 1, 'anexo4', 'auto', 1300, false, 'PJ', null, false,
 'Gerado a partir dos itens dos lotes (item 3 do TR), com valor unitário e total em branco para o licitante.', null, null, null),
('pj1.fixo_anexo5', 'pj_bens', 'Anexo V', 'Formulário de Informações do Licitante', 1, 'fixos', 'fixo', 1400, false, 'PJ', null, false,
 'Formulário oficial, preenchido pelo licitante.', 'Formulário oficial da UNESCO, preenchido pelo licitante. O texto integral vem do modelo oficial em Word.', null, null),
('pj1.objeto', 'pj_bens', '1', 'Objeto', 1, 'tr', 'texto', 2010, true, 'PJ', 'objeto_pt', false,
 'O que será adquirido, para quê e onde.', null, null, null),
('pj1.justificativa', 'pj_bens', '2', 'Justificativa', 1, 'tr', 'texto', 2020, true, 'PJ', null, false,
 'Por que a compra é necessária e a que atividade do programa atende.', null, null, null),
('pj1.escopo', 'pj_bens', '3', 'Escopo', 1, 'tr', 'texto', 2030, true, 'PJ', 'escopo_pt', true,
 'O que será fornecido e como os itens se organizam em lotes.', null, null, null),
('pj1.lotes', 'pj_bens', null, 'Itens por lote', 2, 'tr', 'tabela_lotes', 2035, true, 'PJ', null, false,
 'Um quadro por lote, com a descrição técnica suficiente para conferir a proposta.', null,
 '{"lotes":[]}',
 '{"colunas":[{"chave":"descricao","rotulo":"Descrição do produto","tipo":"texto"},{"chave":"caracteristica","rotulo":"Característica do produto","tipo":"texto"},{"chave":"qtd","rotulo":"Qtd.","tipo":"numero"},{"chave":"unidade","rotulo":"Unidade","tipo":"texto"}]}'),
('pj1.resp_contratada', 'pj_bens', '3.1', 'Responsabilidades da contratada', 2, 'tr', 'texto', 2040, true, 'PJ', null, false, null,
 E'Constituem responsabilidades da empresa contratada:\n- Fornecer e entregar integralmente os bens previstos neste Termo de Referência, sem uso anterior, em perfeitas condições de funcionamento e em conformidade com as especificações técnicas estabelecidas;\n- Cumprir os prazos de entrega definidos no plano de trabalho e no instrumento contratual;\n- Garantir que os bens entregues atendam aos requisitos mínimos descritos neste Termo de Referência;\n- Providenciar a entrega no local indicado pela contratante, acompanhados da respectiva nota fiscal, manuais do fabricante, termos de garantia e demais documentos exigidos;\n- Assegurar a garantia dos bens, nos termos da legislação vigente e das condições ofertadas pelo fabricante, responsabilizando-se por eventuais defeitos de fabricação durante o período de garantia;\n- Observar as normas legais, fiscais, trabalhistas e comerciais aplicáveis ao fornecimento dos bens, respondendo por quaisquer encargos decorrentes da execução contratual.',
 null, null),
('pj1.resp_unesco', 'pj_bens', '3.2', 'Responsabilidades da UNESCO e da SEMA/AC', 2, 'tr', 'texto', 2050, true, 'PJ', null, false, null,
 E'São responsabilidades da Representação da UNESCO no Brasil e da Secretaria de Estado do Meio Ambiente do Acre (SEMA/AC):\n- Prestar as informações e os esclarecimentos que venham a ser solicitados pela empresa contratada, necessários à execução do contrato;\n- Proporcionar todas as condições para que a empresa contratada possa entregar seus produtos de acordo com as determinações do contrato e do Termo de Referência;\n- Acompanhar e fiscalizar a entrega dos bens;\n- Assegurar-se da realização efetiva dos produtos, verificando a conformidade com as especificações e quantidades estabelecidas, os quais serão recebidos, após a constatação da qualidade, quantidade e marca oferecida, mediante assinatura do Termo de Entrega dos produtos e atesto na Nota Fiscal;\n- Exigir o cumprimento de todas as obrigações assumidas pela empresa contratada, de acordo com as cláusulas contratuais e os termos de sua proposta.',
 null, null),
('pj1.entregas', 'pj_bens', '4', 'Cronograma de entrega e pagamentos', 1, 'tr', 'tabela_entregas', 2060, true, 'PJ', null, false,
 'Um prazo e um endereço de entrega para cada lote do item 3.', null,
 '{"linhas":[],"observacoes":"Termos de entrega: os preços indicados devem observar os Termos da Câmara de Comércio Internacional (Incoterms), sob a condição DAP, devendo incluir todos os custos necessários para a entrega dos bens no local de destino indicado.\nModalidade de transporte: o modo de transporte preferencial do ponto de origem até o local de entrega deve ser terrestre, podendo ser utilizado transporte aéreo, quando necessário.\nPagamento: o pagamento está condicionado à conferência e conformidade de todos os materiais entregues."}',
 '{"colunas":[{"chave":"lote","rotulo":"Lote","tipo":"texto"},{"chave":"atividade","rotulo":"Atividade principal","tipo":"texto"},{"chave":"prazo_dias","rotulo":"Prazo de entrega após a assinatura (dias corridos)","tipo":"numero"},{"chave":"endereco","rotulo":"Endereço de entrega","tipo":"texto"}]}'),
('pj1.riscos_texto', 'pj_bens', '5', 'Riscos e estratégias de mitigação e continuidade', 1, 'tr', 'texto', 2070, true, 'PJ', null, false, null,
 E'A Matriz de Risco é o instrumento que tem como objetivo detalhar e discorrer sobre os maiores riscos associados à execução do contrato em conformidade com este Termo de Referência.\nAs empresas proponentes deverão apresentar, dentro de sua proposta técnica, um Plano de Mitigação de Riscos e Continuidade, abordando especificamente os riscos, potenciais e existentes, à execução precisa dos serviços objeto deste Edital.\nO Plano de Mitigação de Riscos e Continuidade apresentado pelas empresas proponentes deverá seguir as recomendações das autoridades de saúde e sanitárias locais, nacionais, da UNESCO e da OMS e sua versão final deverá ser aprovada pela UNESCO antes da assinatura do contrato.',
 null, null),
('pj1.riscos', 'pj_bens', null, 'Matriz de riscos', 2, 'tr', 'tabela_riscos', 2075, true, 'PJ', null, false, null, null,
 '{"linhas":[
   {"risco":"Atraso na entrega dos bens pelo fornecedor.","impacto":"Alto","probabilidade":"Médio","controles":"Cláusulas contratuais com prazos definidos e previsão de penalidades.","acoes":"Monitoramento do cronograma de entrega; cobrança formal; aplicação de penalidades contratuais; previsão de fornecedor alternativo.","responsavel":"Contratada / SEMA"},
   {"risco":"Bens entregues não cumprem as especificações técnicas.","impacto":"Alto","probabilidade":"Médio","controles":"Definição detalhada de especificações no TDR e no contrato.","acoes":"Inspeção no recebimento; rejeição de materiais não conformes; solicitação de substituição imediata.","responsavel":"Contratada / SEMA"},
   {"risco":"Avarias durante transporte ou uso.","impacto":"Médio","probabilidade":"Baixo","controles":"Procedimentos adequados de transporte e armazenamento.","acoes":"Inspeção no ato do recebimento; registro fotográfico; substituição de itens danificados.","responsavel":"Contratada"},
   {"risco":"Falta de bens no mercado ou indisponibilidade do fornecedor.","impacto":"Alto","probabilidade":"Médio","controles":"Pesquisa prévia de fornecedores e planejamento de compras.","acoes":"Manter lista de fornecedores alternativos; realizar compras antecipadas; prever estoque mínimo de segurança.","responsavel":"Contratada / SEMA"}]}',
 '{"colunas":[{"chave":"risco","rotulo":"Descrição do risco","tipo":"texto"},{"chave":"impacto","rotulo":"Impacto","tipo":"lista","opcoes":["Alto","Médio","Baixo"]},{"chave":"probabilidade","rotulo":"Probabilidade","tipo":"lista","opcoes":["Alto","Médio","Baixo"]},{"chave":"controles","rotulo":"Controles de risco","tipo":"texto"},{"chave":"acoes","rotulo":"Ações de mitigação","tipo":"texto"},{"chave":"responsavel","rotulo":"Responsável pelo risco","tipo":"texto"}]}'),
('pj1.monitoria', 'pj_bens', '5.2', 'Monitoria do contrato', 2, 'tr', 'texto', 2080, true, 'PJ', null, false, null,
 E'A monitoria do contrato para acompanhamento do cumprimento dos prazos e da qualidade do fornecimento será realizada por meio de acompanhamento da coordenação do projeto, conferência documental e verificação física dos bens entregues, podendo incluir reuniões pontuais, virtuais ou presenciais, quando necessário, com a participação de representantes das instâncias envolvidas.\nA coordenação do projeto realizará o acompanhamento e a supervisão do contrato, com base na verificação da entrega, conferência das especificações técnicas, análise da documentação apresentada e formalização do recebimento provisório e definitivo dos bens.',
 null, null),
('pj1.avaliacao', 'pj_bens', '6', 'Critérios de avaliação (habilitação)', 1, 'tr', 'campos', 2090, true, 'PJ', null, false,
 'Método de julgamento e se cabe operação conjunta.', null,
 '{"metodo":"Menor preço por lote","operacao_conjunta":false}',
 '{"campos":[{"chave":"metodo","rotulo":"Método de avaliação","tipo":"lista","opcoes":["Menor preço por lote","Menor preço global"],"obrigatorio":true},{"chave":"operacao_conjunta","rotulo":"É permitida proposta em operação conjunta (consórcio, joint venture)?","tipo":"simnao"}]}'),
('pj1.habilitacao', 'pj_bens', '6.1', 'Documentação de habilitação', 2, 'tr', 'fixo', 2100, false, 'PJ', null, false, null,
 E'Quadro oficial de habilitação jurídica, regularidade fiscal e qualificação econômico-financeira (empresas brasileiras: situação jurídica, CNPJ, inscrição estadual ou municipal, regularidade com as Fazendas Federal, Estadual e Municipal e com o FGTS, balanço patrimonial com índice de liquidez corrente igual ou superior a 1, certidão negativa de falência, identidade do responsável legal e dados bancários; empresas estrangeiras: equivalentes do país de origem). O texto integral vem do modelo oficial em Word.',
 null, null),
('pj1.proposta', 'pj_bens', '7', 'Proposta financeira', 1, 'tr', 'texto', 2110, true, 'PJ', null, false, null,
 E'A instituição proponente deverá enviar à UNESCO Proposta Financeira conforme descrito/detalhado no Anexo IV – Formulário de Tabela de Preços, informando o valor total para desenvolvimento do contrato.\nTodos os valores informados na Proposta Financeira deverão ser brutos, considerando os impostos incidentes. Deverão ser detalhados todos os custos por produtos e etapas, assim como o preço global. A UNESCO ficará isenta de qualquer responsabilidade referente aos cálculos de impostos.',
 null, null),
('pj1.pagamento', 'pj_bens', '8', 'Pagamento dos produtos/serviços', 1, 'tr', 'texto', 2120, true, 'PJ', null, false,
 'O número do projeto da nota fiscal vem de Dados do sistema na geração do arquivo.',
 E'A UNESCO será rigorosa na conferência dos produtos entregues, reservando-se o direito de conceder a autorização do seu pagamento condicionada à qualidade do produto entregue.\nCada pagamento será efetuado em até 10 (dez) dias úteis, após o recebimento e ateste pelo Projeto e pela UNESCO da entrega do produto, segundo as especificações constantes neste Termo de Referência.\nAs parcelas serão pagas mediante a emissão de Nota Fiscal por parte da Contratada contendo discriminação detalhada dos produtos. A Nota Fiscal deverá ser entregue no mesmo local de entrega dos bens.\nA Nota Fiscal deverá ser emitida em nome da UNESCO – Organização das Nações Unidas para a Educação, a Ciência e a Cultura, com o número do projeto.\nA UNESCO não efetua o ressarcimento de nenhum imposto pago pela empresa.',
 null, null),
('pj1.validade', 'pj_bens', '9', 'Validade da proposta', 1, 'tr', 'auto', 2130, false, 'PJ', null, false,
 'Sai do Anexo II (período de validade da proposta).', null, null, null),
('pj1.fixo_anexo7', 'pj_bens', 'Anexo VII', 'Condições Gerais do Contrato', 1, 'fixos', 'fixo', 3000, false, 'PJ', null, false,
 'Texto oficial da UNESCO.', 'Condições gerais do contrato da UNESCO. O texto integral vem do modelo oficial em Word.', null, null),
('pj1.anexo8', 'pj_bens', 'Anexo VIII', 'Condições Contratuais Especiais', 1, 'anexo8', 'marcacoes', 3100, true, 'PJ', null, false,
 'Complementam as Condições Gerais (Anexo VII); marque o que se aplica.', null,
 '{"garantia":{"aplicavel":false,"meses":12},"indenizacao":{"aplicavel":true,"pct_dia":0.35,"teto_pct":10},"garantia_execucao":{"aplicavel":false,"pct":10},"servico_afim":{"aplicavel":false},"pagamento_especial":{"aplicavel":false,"parcelas":[]}}',
 '{"itens":[
   {"chave":"garantia","rotulo":"Cauções/garantia (defeitos após a entrega)","parametros":[{"chave":"meses","rotulo":"Prazo (meses)","tipo":"numero"}]},
   {"chave":"indenizacao","rotulo":"Indenização por danos (atraso na entrega)","parametros":[{"chave":"pct_dia","rotulo":"% do contrato por dia de atraso","tipo":"numero"},{"chave":"teto_pct","rotulo":"Teto (% do contrato)","tipo":"numero"}]},
   {"chave":"garantia_execucao","rotulo":"Garantia de execução (garantia bancária)","parametros":[{"chave":"pct","rotulo":"% do contrato","tipo":"numero"}]},
   {"chave":"servico_afim","rotulo":"Contrato de serviço afim (instalação, comissionamento, treinamento)","parametros":[]},
   {"chave":"pagamento_especial","rotulo":"Condições especiais de pagamento","parametros":[{"chave":"parcelas","rotulo":"Parcelas (%)","tipo":"lista_percentual"}]}]}')
on conflict (codigo) do nothing;

update public.tdr_doc_modelos set situacao = 'publicado' where codigo in ('pf_ci_produto','pj_bens');

-- ── 3. modelo do TDR ────────────────────────────────────────────────────
alter table public.tdrs add column if not exists doc_modelo text references public.tdr_doc_modelos(codigo);
create or replace function public.fn_trg_tdr_guarda_modelo()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.doc_modelo is distinct from old.doc_modelo and coalesce(current_setting('dima.tdr_doc', true), '') <> 'rpc' then
    raise exception 'TDR_MODELO: o modelo do TDR muda pelo botão "Passar para o modelo oficial".' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_guarda_modelo() from public, anon, authenticated;
create or replace trigger trg_tdr_guarda_modelo before update of doc_modelo on public.tdrs
  for each row execute function public.fn_trg_tdr_guarda_modelo();

do $$ begin
  perform set_config('dima.tdr_doc', 'rpc', true);
  update public.tdrs t set doc_modelo = 'provisorio'
   where doc_modelo is null and exists (select 1 from public.tdr_doc_revisoes r where r.tdr_id = t.id);
  perform set_config('dima.tdr_doc', '', true);
end $$;

-- conteúdo de uma seção para a revisão: texto ou dados
create or replace function public.fn_tdr_doc_secao_vazia(p_codigo text, p_titulo text, p_tipo text, p_texto text, p_dados jsonb)
returns jsonb language sql immutable as $$
  select case when p_tipo = 'texto' then jsonb_build_object('codigo', p_codigo, 'titulo', p_titulo, 'texto', coalesce(p_texto, ''))
              else jsonb_build_object('codigo', p_codigo, 'titulo', p_titulo, 'dados', coalesce(p_dados, '{}'::jsonb)) end
$$;

-- revisão 1: no modelo do TDR (PF novo já no modelo oficial)
create or replace function public.fn_tdr_doc_garantir(p_tdr uuid, p_uid uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; t public.tdrs%rowtype; v_cont jsonb; v_cam text; o record; v_arq uuid; v_mod text; j jsonb; v_chave text;
begin
  select numero into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  if v_n is not null then return v_n; end if;
  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || p_tdr));
  select numero into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  if v_n is not null then return v_n; end if;

  select * into t from public.tdrs where id = p_tdr;
  if not found then raise exception 'TDR_DOC: TDR não encontrado.'; end if;
  j := to_jsonb(t);
  v_mod := coalesce(t.doc_modelo, case when t.tipo::text = 'PF' then 'pf_ci_produto' else 'provisorio' end);

  if v_mod = 'provisorio' then
    v_cont := jsonb_build_object('secoes', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', m.codigo, 'titulo', m.titulo, 'texto', coalesce(j->>m.campo_legado, '')) order by m.ordem)
        from public.tdr_doc_secoes_modelo m
       where m.ativo and m.modelo = 'provisorio'
         and (m.tipo_tdr in (t.tipo::text, 'ambos') or coalesce(j->>m.campo_legado, '') <> '')), '[]'::jsonb));
  else
    v_cont := jsonb_build_object('modelo', v_mod, 'secoes', coalesce((
      select jsonb_agg(public.fn_tdr_doc_secao_vazia(m.codigo, m.titulo, m.tipo,
                         coalesce(nullif(j->>m.campo_cache, ''), m.texto_padrao),
                         case when m.codigo = 'pf1.quadro' and coalesce(j->>'area_atuacao_pt', '') <> ''
                              then coalesce(m.dados_padrao, '{}'::jsonb) || jsonb_build_object('area_atuacao', j->>'area_atuacao_pt')
                              else m.dados_padrao end) order by m.ordem)
        from public.tdr_doc_secoes_modelo m
       where m.ativo and m.modelo = v_mod and m.tipo not in ('titulo','fixo','auto')), '[]'::jsonb));
  end if;

  insert into public.tdr_doc_revisoes (tdr_id, numero, conteudo, sha256, origem, fase, resumo, criado_por)
  values (p_tdr, 1, v_cont, public.fn_tdr_doc_sha(v_cont), 'inicial', t.status::text,
          case when v_mod = 'provisorio' then 'Texto que o TDR já tinha (campos do cadastro).'
               else 'TDR criado no modelo ' || (select nome from public.tdr_doc_modelos where codigo = v_mod) || '.' end, p_uid);

  -- depois da revisão (o TDR já "tem documento"); guarda e devolve a chave de quem chamou
  if t.doc_modelo is distinct from v_mod then
    v_chave := coalesce(current_setting('dima.tdr_doc', true), '');
    perform set_config('dima.tdr_doc', 'rpc', true);
    update public.tdrs set doc_modelo = v_mod where id = p_tdr;
    perform set_config('dima.tdr_doc', v_chave, true);
  end if;
  perform public.fn_tdr_doc_evento(p_tdr, 'revisao', p_uid, null, 1, null, null,
                                   jsonb_build_object('origem', 'inicial', 'modelo', v_mod, 'sha256', public.fn_tdr_doc_sha(v_cont)));

  if t.arquivo_url is not null then
    v_cam := substring(t.arquivo_url from '/object/(?:public|sign)/tdrs-arquivos/([^?]+)');
    if v_cam is not null then
      select (metadata->>'eTag') as etag, (metadata->>'size')::bigint as tam into o
        from storage.objects where bucket_id = 'tdrs-arquivos' and name = v_cam;
      insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, etag, tamanho, observacao, criado_por)
      values (p_tdr, 'legado', 1, v_cam, t.arquivo_nome, o.etag, o.tam,
              'Arquivo que o TDR já tinha. SHA-256 não calculado na carga (o arquivo não é lido pelo banco).', p_uid)
      returning id into v_arq;
    else
      insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, observacao, criado_por)
      values (p_tdr, 'legado', 1, t.arquivo_url, t.arquivo_nome, 'Link externo (Google Drive ou outro).', p_uid)
      returning id into v_arq;
    end if;
    perform public.fn_tdr_doc_evento(p_tdr, 'arquivo', p_uid, null, 1, null, v_arq, jsonb_build_object('tipo', 'legado'));
  end if;
  return 1;
end $$;
revoke execute on function public.fn_tdr_doc_garantir(uuid, uuid) from public, anon, authenticated;

-- campos de tdrs = cache das seções do modelo do TDR
create or replace function public.fn_tdr_doc_nova_revisao(p_tdr uuid, p_conteudo jsonb, p_origem text, p_props uuid[],
                                                          p_uid uuid, p_resumo text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; m record; v_txt text; v_fase text; v_mod text; v_chave text := coalesce(current_setting('dima.tdr_doc', true), '');
begin
  select coalesce(max(numero), 0) + 1 into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr;
  select status::text, coalesce(doc_modelo, 'provisorio') into v_fase, v_mod from public.tdrs where id = p_tdr;
  insert into public.tdr_doc_revisoes (tdr_id, numero, conteudo, sha256, origem, proposta_ids, fase, resumo, criado_por)
  values (p_tdr, v_n, p_conteudo, public.fn_tdr_doc_sha(p_conteudo), p_origem, coalesce(p_props, '{}'), v_fase, p_resumo, p_uid);
  perform set_config('dima.tdr_doc', 'rpc', true);
  for m in select codigo, coalesce(campo_cache, campo_legado) as campo from public.tdr_doc_secoes_modelo
            where modelo = v_mod and coalesce(campo_cache, campo_legado) is not null and tipo = 'texto' loop
    v_txt := public.fn_tdr_doc_texto(p_conteudo, m.codigo);
    if v_txt is not null then
      execute format('update public.tdrs set %I = $1, atualizado_em = now() where id = $2 and %I is distinct from $1',
                     m.campo, m.campo) using nullif(v_txt, ''), p_tdr;
    end if;
  end loop;
  perform set_config('dima.tdr_doc', v_chave, true);
  perform public.fn_tdr_doc_evento(p_tdr, 'revisao', p_uid, null, v_n, null, null,
                                   jsonb_build_object('origem', p_origem, 'sha256', public.fn_tdr_doc_sha(p_conteudo), 'resumo', p_resumo));
  return v_n;
end $$;
revoke execute on function public.fn_tdr_doc_nova_revisao(uuid, jsonb, text, uuid[], uuid, text) from public, anon, authenticated;

-- proposta de texto: só seção do tipo texto do modelo do TDR
create or replace function public.fn_tdr_doc_registrar(p_tdr uuid, p_uid uuid, p_textos jsonb, p_just text, p_origem text,
                                                       p_arquivo uuid default null, p_externo text default null)
returns uuid[] language plpgsql security definer set search_path = public as $$
declare v_cur public.tdr_doc_revisoes%rowtype; k text; v text; v_sec text; v_tipo text; v_antes text; v_seq integer; v_id uuid;
        v_ids uuid[] := '{}'; v_mod text;
begin
  if p_textos is null or jsonb_typeof(p_textos) <> 'object' then raise exception 'TDR_DOC: nenhum texto enviado.'; end if;
  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || p_tdr));
  select coalesce(doc_modelo, 'provisorio') into v_mod from public.tdrs where id = p_tdr;
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  for k, v in select key, value #>> '{}' from jsonb_each(p_textos) loop
    v_sec := null;
    select codigo, tipo into v_sec, v_tipo from public.tdr_doc_secoes_modelo
     where ativo and modelo = v_mod and (codigo = k or campo_cache = k or campo_legado = k) limit 1;
    if v_sec is null then raise exception 'TDR_DOC: a seção "%" não existe no modelo deste TDR.', k; end if;
    if v_tipo <> 'texto' then raise exception 'TDR_DOC: a seção "%" é um quadro ou tabela; ela se edita no formulário próprio.', k; end if;
    v_antes := coalesce(public.fn_tdr_doc_texto(v_cur.conteudo, v_sec), '');
    v := btrim(coalesce(v, ''));
    if v is distinct from btrim(v_antes) then
      select count(*) + 1 into v_seq from public.tdr_doc_propostas where tdr_id = p_tdr;
      insert into public.tdr_doc_propostas (tdr_id, codigo, revisao_base, secao, antes, depois, justificativa, origem, autor_id,
                                            autor_externo, arquivo_id)
      values (p_tdr, 'P-' || lpad(v_seq::text, 3, '0'), v_cur.numero, v_sec, v_antes, v, btrim(p_just), p_origem, p_uid,
              p_externo, p_arquivo)
      returning id into v_id;
      v_ids := v_ids || v_id;
    end if;
  end loop;
  return v_ids;
end $$;
revoke execute on function public.fn_tdr_doc_registrar(uuid, uuid, jsonb, text, text, uuid, text) from public, anon, authenticated;

-- ── 4. passar para o modelo oficial ─────────────────────────────────────
create or replace function public.fn_tdr_doc_migrar(p_tdr uuid, p_modelo text, p_justificativa text, p_base integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); t public.tdrs%rowtype; md public.tdr_doc_modelos%rowtype; v_cur public.tdr_doc_revisoes%rowtype;
        v_secoes jsonb := '[]'::jsonb; m record; s jsonb; v_txt text; v_sobra text := ''; v_sobra_cod text; v_usados text[] := '{}';
        v_rev integer; v_perfil public.perfil_usuario; v_area text;
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  select * into t from public.tdrs where id = p_tdr for update;
  if not found or not public.fn_tdr_pode_ver(p_tdr) then raise exception 'TDR_DOC: sem acesso a este TDR.'; end if;
  select * into md from public.tdr_doc_modelos where codigo = p_modelo;
  if md.codigo is null or md.situacao <> 'publicado' or md.codigo = 'provisorio' then raise exception 'TDR_MODELO: modelo inválido.'; end if;
  if md.tipo_tdr not in (t.tipo::text, 'ambos') then
    raise exception 'TDR_MODELO: o modelo % é de %; este TDR é %.', md.nome, md.tipo_tdr, t.tipo;
  end if;
  if coalesce(t.doc_modelo, 'provisorio') <> 'provisorio' then
    raise exception 'TDR_MODELO: este TDR já está no modelo oficial (%).', t.doc_modelo;
  end if;
  select perfil into v_perfil from public.usuarios where id = v_uid and ativo;
  if not (public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid, null) or public.fn_tdr_pode_editar(p_tdr)
          or (v_perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(v_uid, 'tdrs')
              and public.fn_tdr_doc_grupo(t.status::text) in ('elab','aval'))) then
    raise exception 'TDR_MODELO: só quem elabora o TDR ou a coordenação passa o TDR para o modelo oficial.';
  end if;
  if public.fn_tdr_doc_grupo(t.status::text) not in ('elab','aval') then
    raise exception 'TDR_MODELO: o TDR só passa para o modelo oficial na elaboração, na correção ou na avaliação interna.';
  end if;
  if exists (select 1 from public.tdr_doc_propostas where tdr_id = p_tdr and status = 'pendente') then
    raise exception 'PROPOSTAS_PENDENTES: decida as propostas pendentes antes de passar o TDR para o modelo oficial.';
  end if;
  if length(btrim(coalesce(p_justificativa, ''))) < 10 then
    raise exception 'TDR_DOC: escreva por que o TDR passa para o modelo (pelo menos 10 caracteres).';
  end if;
  perform public.fn_tdr_doc_garantir(p_tdr, v_uid);
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  if p_base is not null and p_base <> v_cur.numero then
    raise exception 'DOCUMENTO_ALTERADO: o texto do TDR mudou (revisão %) depois que você abriu (revisão %).', v_cur.numero, p_base;
  end if;
  select codigo into v_sobra_cod from public.tdr_doc_secoes_modelo where modelo = p_modelo and sobra and ativo order by ordem limit 1;

  -- seções novas: texto antigo do mesmo campo, senão o texto padrão do modelo
  for m in select * from public.tdr_doc_secoes_modelo
            where modelo = p_modelo and ativo and tipo not in ('titulo','fixo','auto') order by ordem loop
    v_txt := null;
    if m.campo_cache is not null then
      select os.value->>'texto' into v_txt
        from jsonb_array_elements(v_cur.conteudo->'secoes') os
        join public.tdr_doc_secoes_modelo om on om.codigo = os.value->>'codigo'
       where coalesce(om.campo_legado, om.campo_cache) = m.campo_cache limit 1;
      if coalesce(btrim(v_txt), '') <> '' then
        v_usados := v_usados || (select om.codigo from public.tdr_doc_secoes_modelo om
                                  where om.modelo = coalesce(t.doc_modelo, 'provisorio') and coalesce(om.campo_legado, om.campo_cache) = m.campo_cache limit 1);
      else v_txt := null; end if;
    end if;
    s := public.fn_tdr_doc_secao_vazia(m.codigo, m.titulo, m.tipo, coalesce(v_txt, m.texto_padrao), m.dados_padrao);
    v_secoes := v_secoes || jsonb_build_array(s);
  end loop;

  -- área de atuação antiga vai para o quadro do PF
  if p_modelo = 'pf_ci_produto' then
    select os.value->>'texto' into v_area from jsonb_array_elements(v_cur.conteudo->'secoes') os where os.value->>'codigo' = 'area_atuacao';
    if coalesce(btrim(v_area), '') <> '' then
      v_usados := v_usados || 'area_atuacao'::text;
      select jsonb_agg(case when x->>'codigo' = 'pf1.quadro' then jsonb_set(x, '{dados,area_atuacao}', to_jsonb(btrim(v_area))) else x end)
        into v_secoes from jsonb_array_elements(v_secoes) x;
    end if;
  end if;

  -- o que não tem lugar no modelo vai para a seção de sobra, marcado para revisão
  for s in select x from jsonb_array_elements(v_cur.conteudo->'secoes') x loop
    if coalesce(btrim(s->>'texto'), '') <> '' and not ((s->>'codigo') = any(v_usados)) then
      v_sobra := v_sobra || E'\n\n[Trazido do modelo antigo — revisar] ' || coalesce(s->>'titulo', s->>'codigo') || E':\n' || btrim(s->>'texto');
    end if;
  end loop;
  if v_sobra <> '' and v_sobra_cod is not null then
    select jsonb_agg(case when x->>'codigo' = v_sobra_cod
                          then jsonb_set(x, '{texto}', to_jsonb(btrim(coalesce(x->>'texto', '') || v_sobra))) else x end)
      into v_secoes from jsonb_array_elements(v_secoes) x;
  end if;

  perform set_config('dima.tdr_doc', 'rpc', true);
  update public.tdrs set doc_modelo = p_modelo where id = p_tdr;
  v_rev := public.fn_tdr_doc_nova_revisao(p_tdr, jsonb_build_object('modelo', p_modelo, 'secoes', v_secoes), 'importacao', '{}',
                                          v_uid, 'Passou para o modelo oficial: ' || md.nome || ' — ' || btrim(p_justificativa));
  perform set_config('dima.tdr_doc', '', true);
  return jsonb_build_object('ok', true, 'revisao', v_rev, 'modelo', p_modelo, 'sobra', v_sobra <> '');
end $$;
revoke execute on function public.fn_tdr_doc_migrar(uuid, text, text, integer) from public, anon;
grant execute on function public.fn_tdr_doc_migrar(uuid, text, text, integer) to authenticated;

-- ── 5. conferência do modelo ────────────────────────────────────────────
create or replace function public.fn_tdr_doc_conferir(p_tdr uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t public.tdrs%rowtype; v_mod text; v_cont jsonb; r jsonb := '[]'::jsonb; m record; s jsonb; d jsonb; x jsonb; f jsonb;
        v_soma numeric; v_n integer; v_ant numeric; v_tit text[]; v_dur numeric; v_pts numeric; v_lotes text[]; v_ent text[];
begin
  select * into t from public.tdrs where id = p_tdr;
  v_mod := coalesce(t.doc_modelo, 'provisorio');
  if v_mod = 'provisorio' then return '[]'::jsonb; end if;
  select conteudo into v_cont from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;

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
  end if;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_conferir(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_conferir(uuid) to authenticated;

-- ── 6. leitura para a tela: modelo, seções do modelo, conferência ───────
create or replace function public.fn_tdr_doc_historico(p_tdr uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r jsonb; v_mod text; t public.tdrs%rowtype;
begin
  if not public.fn_tdr_pode_ver(p_tdr) then return null; end if;
  select * into t from public.tdrs where id = p_tdr;
  v_mod := coalesce(t.doc_modelo, 'provisorio');
  select jsonb_build_object(
    'tem_documento', exists (select 1 from public.tdr_doc_revisoes where tdr_id = p_tdr),
    'modelo_info', (select jsonb_build_object('codigo', codigo, 'nome', nome, 'versao', versao, 'tipo_tdr', tipo_tdr, 'oficial', codigo <> 'provisorio')
                      from public.tdr_doc_modelos where codigo = v_mod),
    'modelos_destino', case when v_mod = 'provisorio' then coalesce((
                         select jsonb_agg(jsonb_build_object('codigo', codigo, 'nome', nome, 'versao', versao, 'modalidade', modalidade,
                                                             'descricao', descricao) order by codigo)
                           from public.tdr_doc_modelos
                          where situacao = 'publicado' and codigo <> 'provisorio' and tipo_tdr in (t.tipo::text, 'ambos')), '[]') else '[]' end,
    'modelo', coalesce((select jsonb_agg(jsonb_build_object('codigo', codigo, 'titulo', titulo, 'orientacao', orientacao, 'numero', numero,
                                                            'nivel', nivel, 'parte', parte, 'tipo', tipo, 'obrigatoria', obrigatoria,
                                                            'esquema', esquema, 'campo', coalesce(campo_cache, campo_legado),
                                                            'texto_padrao', case when tipo = 'fixo' then texto_padrao end,
                                                            'tipo_tdr', tipo_tdr) order by ordem)
                          from public.tdr_doc_secoes_modelo where ativo and modelo = v_mod), '[]'),
    'conferencia', public.fn_tdr_doc_conferir(p_tdr),
    'tdr', jsonb_build_object('numero', t.numero, 'tipo', t.tipo, 'valor_brl', t.valor_brl),
    'revisoes', coalesce((select jsonb_agg(jsonb_build_object('numero', v.numero, 'conteudo', v.conteudo, 'sha256', v.sha256,
                                    'origem', v.origem, 'resumo', v.resumo, 'fase', v.fase, 'criado_em', v.criado_em,
                                    'autor', u.nome_completo) order by v.numero desc)
                            from public.tdr_doc_revisoes v left join public.usuarios u on u.id = v.criado_por
                           where v.tdr_id = p_tdr), '[]'),
    'propostas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'codigo', p.codigo, 'secao', p.secao,
                                    'antes', p.antes, 'depois', p.depois, 'justificativa', p.justificativa, 'origem', p.origem,
                                    'status', p.status, 'revisao_base', p.revisao_base, 'revisao_gerada', p.revisao_gerada,
                                    'criado_em', p.criado_em, 'autor_id', p.autor_id, 'autor', ua.nome_completo, 'autor_externo', p.autor_externo,
                                    'decidido_em', p.decidido_em, 'decisor', ud.nome_completo, 'motivo_decisao', p.motivo_decisao,
                                    'pode_decidir', p.status = 'pendente' and public.fn_tdr_doc_pode_u(p_tdr, 'decidir', v_uid, p.autor_id),
                                    'pode_retirar', p.status = 'pendente' and p.autor_id = v_uid) order by p.criado_em desc)
                             from public.tdr_doc_propostas p
                             left join public.usuarios ua on ua.id = p.autor_id
                             left join public.usuarios ud on ud.id = p.decidido_por
                            where p.tdr_id = p_tdr), '[]'),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'secao', c.secao, 'proposta_id', c.proposta_id,
                                    'pai_id', c.pai_id, 'trecho', c.trecho, 'texto', c.texto, 'criado_em', c.criado_em,
                                    'autor', ua.nome_completo, 'resolvido_em', c.resolvido_em, 'resolvido_por', ur.nome_completo,
                                    'pode_resolver', c.pai_id is null and c.resolvido_em is null
                                       and (c.autor_id = v_uid or coalesce(t.elaborador_id, t.criado_por) = v_uid
                                            or exists (select 1 from public.usuarios x where x.id = v_uid and x.ativo
                                                         and x.perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(x.id, 'tdrs'))))
                                    order by c.criado_em)
                               from public.tdr_doc_comentarios c
                               left join public.usuarios ua on ua.id = c.autor_id
                               left join public.usuarios ur on ur.id = c.resolvido_por
                              where c.tdr_id = p_tdr), '[]'),
    'arquivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'revisao', a.revisao, 'caminho', a.caminho,
                                    'nome', a.nome, 'sha256', a.sha256, 'etag', a.etag, 'tamanho', a.tamanho, 'observacao', a.observacao,
                                    'criado_em', a.criado_em, 'autor', u.nome_completo) order by a.criado_em desc)
                            from public.tdr_doc_arquivos a left join public.usuarios u on u.id = a.criado_por
                           where a.tdr_id = p_tdr), '[]'),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'criado_em', e.criado_em, 'usuario', u.nome_completo,
                                    'revisao', e.revisao, 'proposta', p.codigo, 'detalhes', e.detalhes) order by e.criado_em desc, e.id)
                           from public.tdr_doc_eventos e
                           left join public.usuarios u on u.id = e.usuario_id
                           left join public.tdr_doc_propostas p on p.id = e.proposta_id
                          where e.tdr_id = p_tdr), '[]'),
    'pode', jsonb_build_object('direta',   public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid, null),
                               'propor',   public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid, null),
                               'comentar', public.fn_tdr_doc_pode_u(p_tdr, 'comentar', v_uid, null),
                               'decidir',  public.fn_tdr_doc_pode_u(p_tdr, 'decidir', v_uid, null),
                               'arquivo',  public.fn_tdr_doc_pode_u(p_tdr, 'arquivo', v_uid, null),
                               'migrar',   v_mod = 'provisorio' and public.fn_tdr_doc_grupo(t.status::text) in ('elab','aval')
                                           and (public.fn_tdr_pode_editar(p_tdr)
                                                or exists (select 1 from public.usuarios x where x.id = v_uid and x.ativo
                                                             and x.perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(x.id, 'tdrs'))))
  ) into r;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_historico(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_historico(uuid) to authenticated;

revoke execute on function public.fn_tdr_doc_secao_vazia(text, text, text, text, jsonb) from public, anon;

-- texto novo numa seção sem perder as outras chaves do conteúdo (ex.: "modelo")
create or replace function public.fn_tdr_doc_com_texto(p_conteudo jsonb, p_secao text, p_texto text)
returns jsonb language plpgsql stable set search_path = public as $$
declare v_secoes jsonb := coalesce(p_conteudo->'secoes', '[]'::jsonb); v_achou boolean := false; v_novo jsonb := '[]'::jsonb; s jsonb;
begin
  for s in select * from jsonb_array_elements(v_secoes) loop
    if s->>'codigo' = p_secao then s := jsonb_set(s, '{texto}', to_jsonb(coalesce(p_texto, ''))); v_achou := true; end if;
    v_novo := v_novo || jsonb_build_array(s);
  end loop;
  if not v_achou then
    v_novo := v_novo || jsonb_build_array(jsonb_build_object('codigo', p_secao,
      'titulo', (select titulo from public.tdr_doc_secoes_modelo where codigo = p_secao), 'texto', coalesce(p_texto, '')));
  end if;
  return coalesce(p_conteudo, '{}'::jsonb) || jsonb_build_object('secoes', (select jsonb_agg(x order by coalesce(m.ordem, 9999))
                                         from jsonb_array_elements(v_novo) x
                                         left join public.tdr_doc_secoes_modelo m on m.codigo = x->>'codigo'));
end $$;
