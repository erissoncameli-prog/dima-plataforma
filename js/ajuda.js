// ── DIMA · Sistema de Ajuda Multilíngue ──────────────────────
// Conteúdo isolado em AJUDA — pronto para migração futura para banco de dados

const AJUDA = {
  dashboard: {
    pt: {
      titulo: 'Visão Geral',
      intro: 'O Dashboard é a tela principal da plataforma. Aqui você encontra um resumo financeiro e operacional do projeto, alertas automáticos e indicadores de acompanhamento em tempo real.',
      secoes: [
        { titulo: 'Indicadores Financeiros', itens: [
          'Orçamento Total: valor total aprovado pela UNESCO para o projeto.',
          'Total Executado: soma dos pagamentos com situação "Pago".',
          'A Pagar: compromissos lançados ainda não liquidados.',
          'Contratos Ativos: número de contratos com status "Vigente".',
        ]},
        { titulo: 'Indicadores de Risco e Acompanhamento', itens: [
          'TDRs em Andamento: contratos vigentes sem TDR aprovado vinculado.',
          'Cotação USD: taxa de câmbio do dia usada nas conversões.',
          'Indicadores em risco: atividades com orçamento comprometido acima de 90%.',
        ]},
        { titulo: 'Alertas Automáticos', itens: [
          'Contratos próximos ao vencimento (dentro de 30 dias).',
          'Produtos aguardando avaliação do responsável técnico.',
          'TDRs pendentes de aprovação ou com retorno da UNESCO.',
          'Viagens solicitadas aguardando aprovação da coordenação.',
        ]},
        { titulo: 'Gráficos e cores', itens: [
          'Cada gráfico traz embaixo uma frase em negrito com o que ele mostra de mais importante (por exemplo, o gargalo dos TDRs). Clique num ponto, barra ou bloco para ver o detalhe; "Ver como tabela" mostra os números.',
          'Ritmo de execução (Financiadores): o pago acumulado comparado com o ritmo planejado do início ao fim do projeto. Precisa da data do acordo e da data prevista de encerramento em Dados do sistema.',
          'Esteira de TDRs (Gestão operacional): quantos TDRs há em cada fase, quanto valem e há quantos dias, em média, estão parados nela. A fase com média acima de 30 dias aparece como gargalo.',
          'Dinheiro × metas (Resultados × Financeiro): cada resultado é um ponto; abaixo da diagonal, o resultado pagou proporcionalmente mais do que confirmou de metas.',
          'Régua de consumo (Saldo de orçamento): cada atividade é um ponto, conforme o percentual do orçamento já em TDR, com as faixas de atenção (75%), crítico (95%) e estourado (acima de 100%).',
          'Cores dos gráficos: o seletor no alto troca a paleta (Institucional, Daltonismo, Paul Tol, Terra ou Tons de cinza). A escolha fica guardada neste aparelho. Vermelho de estourado e âmbar de atenção não mudam.',
        ]},
        { titulo: 'Editais publicados (Minhas tarefas)', itens: [
          'Mostra os TDRs enviados para licitação ou contratação direta: objeto do TDR, rodada, modalidade, data de abertura e de encerramento (horário do Acre).',
          'Todos os usuários veem. Os botões mostram só os abertos, os dos últimos 30 dias ou todos.',
          'Abrir edital abre o link informado na licitação; sem link, o cartão avisa "Link do edital não informado".',
          'Quando um edital é publicado ou o link muda, o responsável e o substituto da atividade, a coordenação e o super_admin são avisados no sino e por e-mail. Quem opera a licitação pode avisar de novo pelo botão Notificar.',
          'Se houver lista curta de empresas, os responsáveis da atividade recebem a tarefa de contatá-las, com uma subtarefa por empresa. A tarefa fecha sozinha quando a rodada termina.',
        ]},
      ]
    },
    en: {
      titulo: 'Overview',
      intro: 'The Dashboard is the main screen of the platform. Here you find a financial and operational summary of the project, automatic alerts, and real-time monitoring indicators.',
      secoes: [
        { titulo: 'Financial Indicators', itens: [
          'Total Budget: total amount approved by UNESCO for the project.',
          'Total Executed: sum of payments with "Paid" status.',
          'Pending Payment: commitments recorded but not yet settled.',
          'Active Contracts: number of contracts with "Active" status.',
        ]},
        { titulo: 'Risk and Monitoring Indicators', itens: [
          'TORs in Progress: active contracts without an approved TOR linked.',
          'USD Rate: current exchange rate used for conversions.',
          'Indicators at risk: activities with budget committed above 90%.',
        ]},
        { titulo: 'Automatic Alerts', itens: [
          'Contracts approaching expiration (within 30 days).',
          'Products awaiting technical evaluation.',
          'TORs pending approval or with UNESCO feedback.',
          'Travel requests awaiting coordination approval.',
        ]},
      ]
    },
    es: {
      titulo: 'Resumen General',
      intro: 'El Dashboard es la pantalla principal de la plataforma. Aquí encontrará un resumen financiero y operativo del proyecto, alertas automáticas e indicadores de seguimiento en tiempo real.',
      secoes: [
        { titulo: 'Indicadores Financieros', itens: [
          'Presupuesto Total: monto total aprobado por la UNESCO para el proyecto.',
          'Total Ejecutado: suma de pagos con situación "Pagado".',
          'Por Pagar: compromisos registrados aún no liquidados.',
          'Contratos Activos: número de contratos con estado "Vigente".',
        ]},
        { titulo: 'Indicadores de Riesgo y Seguimiento', itens: [
          'TDRs en Curso: contratos vigentes sin TDR aprobado vinculado.',
          'Cotización USD: tipo de cambio del día usado en conversiones.',
          'Indicadores en riesgo: actividades con presupuesto comprometido por encima del 90%.',
        ]},
        { titulo: 'Alertas Automáticas', itens: [
          'Contratos próximos al vencimiento (dentro de 30 días).',
          'Productos pendientes de evaluación técnica.',
          'TDRs pendientes de aprobación o con retorno de la UNESCO.',
          'Viajes solicitados pendientes de aprobación de coordinación.',
        ]},
      ]
    },
  },

  atividades: {
    pt: {
      titulo: 'Atividades',
      intro: 'Atividades são as unidades de trabalho do projeto. Cada atividade tem orçamento próprio em USD, responsável designado e fase de execução. Todos os contratos, TDRs e lançamentos financeiros devem estar vinculados a uma atividade.',
      secoes: [
        { titulo: 'Fases de uma Atividade', itens: [
          'A Iniciar: atividade planejada, ainda não iniciada.',
          'Elaboração: em processo de preparação do TDR ou documentação.',
          'Licitação: em processo de seleção e contratação.',
          'Elaborado: produto ou documento principal foi elaborado.',
          'Contratado: contrato assinado e em execução.',
          'Concluído: todos os produtos entregues e pagamentos realizados.',
        ]},
        { titulo: 'Orçamento', itens: [
          'Cada atividade tem um orçamento aprovado em USD pela UNESCO.',
          'O saldo livre é o orçamento vigente menos o valor planejado dos TDRs (e o que um contrato passar do TDR), mais as economias liberadas.',
          'O orçamento vigente só muda pelo razão (remanejamento, economia, encerramento): o campo fica com cadeado.',
          'Atividades com orçamento comprometido acima de 90% aparecem como alerta no Dashboard.',
        ]},
        { titulo: 'Responsável', itens: [
          'Usuário interno designado para acompanhar a execução da atividade.',
          'O responsável recebe notificações sobre produtos e TDRs relacionados.',
        ]},
      ]
    },
    en: {
      titulo: 'Activities',
      intro: 'Activities are the project\'s work units. Each activity has its own USD budget, assigned responsible person, and execution phase. All contracts, TORs, and financial entries must be linked to an activity.',
      secoes: [
        { titulo: 'Activity Phases', itens: [
          'To Start: planned activity, not yet initiated.',
          'Drafting: TOR or documentation being prepared.',
          'Procurement: selection and contracting in progress.',
          'Drafted: main product or document has been drafted.',
          'Contracted: contract signed and in execution.',
          'Completed: all products delivered and payments made.',
        ]},
        { titulo: 'Budget', itens: [
          'Each activity has a UNESCO-approved budget in USD.',
          'The free balance is the current budget minus the planned value of the TORs (and any contract amount above its TOR), plus released savings.',
          'Activities with budget committed above 90% appear as alerts on the Dashboard.',
        ]},
        { titulo: 'Responsible Person', itens: [
          'Internal user assigned to oversee activity execution.',
          'The responsible person receives notifications about related products and TORs.',
        ]},
      ]
    },
    es: {
      titulo: 'Actividades',
      intro: 'Las actividades son las unidades de trabajo del proyecto. Cada actividad tiene su propio presupuesto en USD, responsable asignado y fase de ejecución. Todos los contratos, TDRs y registros financieros deben estar vinculados a una actividad.',
      secoes: [
        { titulo: 'Fases de una Actividad', itens: [
          'Por Iniciar: actividad planificada, aún no iniciada.',
          'Elaboración: TDR o documentación en preparación.',
          'Licitación: proceso de selección y contratación en curso.',
          'Elaborado: producto o documento principal elaborado.',
          'Contratado: contrato firmado y en ejecución.',
          'Concluido: todos los productos entregados y pagos realizados.',
        ]},
        { titulo: 'Presupuesto', itens: [
          'Cada actividad tiene un presupuesto aprobado en USD por la UNESCO.',
          'El saldo libre es el presupuesto vigente menos el valor planificado de los TDR (y lo que un contrato supere a su TDR), más los ahorros liberados.',
          'Actividades con presupuesto comprometido por encima del 90% aparecen como alerta en el Dashboard.',
        ]},
        { titulo: 'Responsable', itens: [
          'Usuario interno asignado para acompañar la ejecución de la actividad.',
          'El responsable recibe notificaciones sobre productos y TDRs relacionados.',
        ]},
      ]
    },
  },

  tdrs: {
    pt: {
      titulo: 'TDRs',
      intro: 'O TDR (Termo de Referência) é o documento que define o escopo, perfil profissional e condições de contratação de um consultor (PF) ou empresa (PJ). Todo contrato deve ter um TDR aprovado associado.',
      secoes: [
        { titulo: 'Fases do TDR', itens: [
          'Rascunho: quem elabora escreve o TDR. Editam a coordenação e o técnico que criou o TDR, que é o elaborador ou que é responsável ou substituto da atividade.',
          'Submetido: quem elabora submete, com a senha. O agente analisa logo em seguida. Se a análise falhar, o TDR fica aqui: use "Analisar de novo", ou a coordenação abre a avaliação sem o agente.',
          'Pendente de correção: o agente reprovou ou a coordenação devolveu. A devolução exige um motivo de pelo menos 20 caracteres, que fica no histórico. Quem elabora corrige e submete de novo.',
          'Em avaliação: a coordenação revisa e envia à UNESCO ou devolve.',
          'Em revisão UNESCO: a coordenação registra a aprovação ou devolve para correção com o retorno da UNESCO.',
          'Aprovado, Em licitação e Contratado: depois da aprovação. Registrar a contratação exige a data e o contrato ligado ao TDR.',
          'Cancelado: só por pedido de cancelamento aprovado. Não volta a nenhuma fase.',
          'Toda mudança de fase pede a sua senha, conferida no servidor, e fica no histórico do TDR com seu nome, a data e a hora. A equipe do TDR é avisada no sino. A fase não muda de outro jeito: o banco recusa.',
        ]},
        { titulo: 'Licitação em rodadas', itens: [
          'Quem opera: coordenação, super admin e o responsável ou substituto da atividade. Enviar e registrar o resultado pedem a senha.',
          '"Enviar para licitação" abre a rodada com uma das modalidades da UNESCO: contratação direta (até US$ 5 mil), RFQ (até US$ 50 mil), RFP (até US$ 150 mil, prazo de no mínimo 30 dias), concorrência internacional (acima disso, prazo de no mínimo 45 dias e publicação em jornal, UNDB e UNGM), seleção de consultor individual (TDR de pessoa física) e contratação direta por fonte única (fundamento, justificativa e exatamente uma empresa, sem prazo).',
          'A janela mostra a modalidade indicada pelo valor do TDR. Em TDR de pessoa jurídica, escolher uma modalidade mais simples que a da faixa pede uma justificativa.',
          'O link do edital é opcional em todas as modalidades (o guia da UNESCO pede a divulgação; se tiver o link, informe).',
          'Licitação que já se encerrou também pode ser lançada: informe as datas reais (abertura e encerramento no passado). Ela fica marcada como "já encerrada", não avisa a equipe nem cria a tarefa de contatar as empresas, e a janela de registrar o resultado abre em seguida. Na contratação direta sem prazo, marque "Contratação já encerrada".',
          'Lista curta: empresa, contato de referência, telefone e e-mail; dá para buscar no cadastro de fornecedores. Com menos de 3 empresas a tela avisa, mas não impede.',
          'O prazo é em hora do Acre. Dois dias antes o sistema avisa no sino; no vencimento cria a tarefa "Registrar resultado" (sem prazo, a tarefa nasce no envio, com 15 dias).',
          'Prorrogar prazo: novo prazo (depois do atual; pode ser uma data que já passou, para registrar prorrogação já ocorrida), motivo e o link do aviso (opcional). Fica no histórico.',
          'Registrar resultado (depois do prazo): houve propostas (quantas e de quais empresas, sem valores), deserta, fracassada ou, na inexigibilidade, sem proposta.',
          'Deserta, fracassada ou sem proposta criam a tarefa "Definir medida". No TDR: "Relançar" (o TDR volta para Aprovado e abre a próxima rodada com a lista curta anterior, podendo trocar a modalidade) ou "Pedir cancelamento do TDR".',
          'Corrigir registro (só super admin, com a senha): acerta o que foi lançado errado em qualquer rodada, mesmo encerrada — modalidade, processo, datas, prazo, link, lista curta e o resultado (quantas propostas e quem propôs). Pede o motivo; cada campo alterado fica no histórico do TDR com o valor anterior e o novo. As regras da UNESCO continuam valendo, e a correção não avisa a equipe. Corrigir o prazo não é prorrogação: prazo adiado de verdade vai em "Prorrogar prazo".',
          'Anular rodada (só super admin, com a senha): para licitação lançada por engano. Só a última rodada de um TDR em licitação, sem contrato ligado nem medida registrada. A rodada fica no histórico como "Anulada", sai do painel de editais e dos relatórios, as tarefas dela são canceladas e o TDR volta para Aprovado. Licitação que aconteceu e não deu certo não se anula: registre o resultado.',
          'Relatório "Licitações e contratações diretas" (Relatórios › TDRs ou Orçamento) mostra rodadas abertas, prazos vencidos, sem êxito e quantas convidadas apresentaram proposta.',
        ]},
        { titulo: 'Cancelamento do TDR', itens: [
          'Pedir cancelamento (coordenação ou super admin, em qualquer fase, se não houver contrato): motivo, justificativa e nota técnica em PDF.',
          'O pedido passa por três assinaturas com senha, na fila de Remanejamentos › Pedidos: coordenação solicitante → responsável da atividade → UNESCO.',
          'Durante a aprovação o TDR fica congelado (fase, valor e atividade) e o valor continua comprometido. Na última assinatura o TDR é cancelado e o valor volta ao saldo livre da atividade, para um TDR novo ou um remanejamento.',
          'Não é possível cancelar o TDR mudando o status direto: o banco recusa. TDR com contrato ativo precisa ter o contrato encerrado antes.',
        ]},
        { titulo: 'Tipo: PF ou PJ', itens: [
          'PF (Pessoa Física): para contratação de consultores individuais via CPF.',
          'PJ (Pessoa Jurídica): para contratação de empresas via CNPJ.',
          'O tipo define os campos obrigatórios do cadastro do fornecedor vinculado.',
        ]},
        { titulo: 'Arquivo, anexos e histórico', itens: [
          'Trocar o arquivo do TDR não apaga o anterior: o arquivo novo é guardado à parte e a troca fica no histórico, com o nome do arquivo antigo.',
          'Anexo não se exclui: ele sai da lista com um motivo, o arquivo continua guardado e a retirada fica no histórico.',
          'Cada salvamento dos campos vira uma versão, com o seu nome, a data e a hora.',
          'Use a análise do agente na tela para conferir o TDR antes de submeter.',
        ]},
        { titulo: 'Aba Documento: alterações e comentários', itens: [
          'O texto do TDR tem revisões numeradas. Cada revisão guarda quem fez, a data, a hora e um código (SHA-256) que prova que o texto não mudou depois.',
          'Quem elabora o TDR salva o texto direto: cada salvamento vira uma revisão nova.',
          'Os demais propõem alterações: escrevem na aba de campos e clicam em "Propor alteração". A proposta aparece na aba Documento, com o antes e o depois.',
          'Na elaboração, decidem quem elabora, o responsável ou substituto da atividade e a coordenação. Da avaliação em diante, só a coordenação. Ninguém decide a própria proposta, e recusar exige motivo.',
          'Se o texto mudou depois da proposta, ela fica "desatualizada" e precisa ser refeita sobre o texto atual.',
          'Comentários ficam presos à seção, com respostas, e são marcados como resolvidos por quem comentou, por quem elabora ou pela coordenação.',
          'O Agente IA também só propõe: as sugestões dele entram como propostas para alguém decidir.',
          'Com proposta pendente, o TDR não vai à UNESCO nem é aprovado.',
        ]},
        { titulo: 'Trabalhar o TDR no Word', itens: [
          'Na aba Documento, "Baixar Word" gera o TDR da revisão atual. Cada seção fica numa caixa: escreva dentro dela e não apague as caixas nem os títulos.',
          'Pode usar o controle de alterações e os comentários do Word. As marcas são lidas como aceitas e os comentários vão para a seção certa, com o nome de quem comentou.',
          'Depois, "Enviar Word editado" mostra o que mudou em cada seção antes de gravar. Quem elabora grava direto (revisão nova); os demais viram propostas.',
          'Se a seção também mudou na plataforma depois que você baixou, ela aparece como conflito e só entra se você marcar.',
          'Quando a UNESCO devolve o TDR em Word, a coordenação usa "Registrar retorno da UNESCO": as mudanças viram propostas da UNESCO para decidir.',
          'O arquivo enviado fica guardado no TDR com o código SHA-256, seu nome, a data e a hora. Só funciona com o Word baixado da plataforma.',
          'O botão "Histórico (A4)" gera o relatório do documento para imprimir ou salvar em PDF: revisões, propostas com quem propôs e quem decidiu, comentários, arquivos e a trilha completa.',
        ]},
        { titulo: 'Modelo oficial do TDR (PF e PJ)', itens: [
          'Os TDRs seguem o modelo oficial da UNESCO: PF = edital de consultor individual (Termo de Referência no Anexo I); PJ de compra de bens = convite para licitação (Termo de Referência no Anexo VI); PJ de serviços = solicitação de proposta, RFP (Termo de Referência no Anexo III, produtos pagos por parcela em % e pontuação técnica).',
          'TDR PF novo já nasce no modelo oficial. TDR antigo ou PJ mostra o aviso "Modelo oficial disponível" na aba Documento.',
          'Quem elabora o TDR ou a coordenação clica em "Passar para o modelo oficial", vê para onde vai cada texto e grava. Vira uma revisão nova; o texto que não tem lugar no modelo fica marcado para revisar. Nada se perde.',
          'No modelo oficial, a aba Documento mostra as seções numeradas: textos, quadros (como o quadro de dados da consultoria), tabelas (produtos, critérios, lotes, riscos) e os textos fixos da UNESCO.',
          'Quadros e tabelas têm o botão "Editar" (quem elabora: grava uma revisão nova) ou "Propor alteração" (os demais: vai para decisão). Dá para incluir, remover e mudar a ordem das linhas; a soma dos produtos e dos pontos aparece enquanto você digita.',
          'A lista "Pendências do modelo" mostra o que falta (seção em branco, soma dos produtos diferente do valor do TDR, critérios que não somam 100, lote sem prazo de entrega). Com pendência, o TDR não é submetido, não vai à UNESCO nem é aprovado.',
        ]},
        { titulo: 'Completar as seções com o documento anexado', itens: [
          'Se o TDR já foi escrito num Word ou PDF anexado ao TDR, clique em "Ler o documento anexado" na aba Documento. A IA procura no documento o texto de cada seção do modelo; leva de 1 a 3 minutos.',
          'Ao terminar, aparece a lista das seções achadas, cada uma com o trecho do documento de onde saiu. Vêm marcadas só as seções vazias ou com pendência cujo trecho foi achado no documento. O que já está preenchido não muda sem você marcar.',
          'Você pode corrigir o texto antes de gravar. Quadros de campos só ganham os campos que estavam vazios; uma tabela que já tem linhas só é trocada se você marcar. "Não conferido" quer dizer que o trecho citado não foi achado no documento: confira com atenção.',
          'Quem elabora o TDR grava direto (revisão nova); os demais enviam propostas para decisão. O documento lido fica registrado no TDR com o código SHA-256. CPF, CNPJ, e-mail e telefone saem do texto antes de ir à IA.',
          'Ao passar um TDR para o modelo oficial, a caixa "Em seguida, ler o documento anexado" já faz a leitura logo depois. PDF digitalizado (só imagem) não é lido: anexe o Word ou um PDF com texto.',
        ]},
      ]
    },
    en: {
      titulo: 'TORs',
      intro: 'A TOR (Terms of Reference) is the document defining the scope, professional profile, and contracting conditions for a consultant (individual) or company (legal entity). Every contract must have an approved TOR associated.',
      secoes: [
        { titulo: 'Status Flow', itens: [
          'Draft: document being prepared internally.',
          'Internal Review: awaiting coordination analysis.',
          'Adjustments: returned for correction.',
          'Sent to UNESCO: submitted for UNESCO review.',
          'UNESCO Feedback: received comments, revision needed.',
          'Approved: authorized for contracting. The only status that enables contract linking.',
          'Cancelled: TOR discarded.',
        ]},
        { titulo: 'Type: Individual or Legal Entity', itens: [
          'Individual (PF): for hiring individual consultants.',
          'Legal Entity (PJ): for hiring companies.',
          'The type determines required fields in the linked supplier registration.',
        ]},
        { titulo: 'File and Submission', itens: [
          'The TOR must be submitted in PDF format.',
          'After upload, status automatically advances to "Sent to UNESCO".',
          'Use the AI analysis available on the screen to verify compliance before submission.',
          'Version history is recorded for traceability.',
        ]},
      ]
    },
    es: {
      titulo: 'TDRs',
      intro: 'El TDR (Términos de Referencia) es el documento que define el alcance, perfil profesional y condiciones de contratación de un consultor (PF) o empresa (PJ). Todo contrato debe tener un TDR aprobado asociado.',
      secoes: [
        { titulo: 'Flujo de Estado', itens: [
          'Borrador: documento en preparación interna.',
          'Revisión Interna: pendiente de análisis de coordinación.',
          'Ajustes: devuelto para corrección.',
          'Enviado UNESCO: enviado para revisión de la UNESCO.',
          'Retorno UNESCO: recibió comentarios, necesita revisión.',
          'Aprobado: autorizado para contratación. Único estado que habilita el vínculo con contrato.',
          'Cancelado: TDR descartado.',
        ]},
        { titulo: 'Tipo: PF o PJ', itens: [
          'PF (Persona Física): para contratar consultores individuales.',
          'PJ (Persona Jurídica): para contratar empresas.',
          'El tipo determina los campos obligatorios en el registro del proveedor vinculado.',
        ]},
        { titulo: 'Archivo y Envío', itens: [
          'El TDR debe enviarse en formato PDF.',
          'Tras la carga, el estado avanza automáticamente a "Enviado UNESCO".',
          'Use el análisis IA disponible en la pantalla para verificar conformidad antes del envío.',
          'El historial de versiones queda registrado para trazabilidad.',
        ]},
      ]
    },
  },

  contratos: {
    pt: {
      titulo: 'Contratos',
      intro: 'Contratos registram os acordos firmados com fornecedores para prestação de serviços ou entrega de produtos. Cada contrato pode estar vinculado a um TDR aprovado e a uma atividade do projeto.',
      secoes: [
        { titulo: 'Criação de Contrato', itens: [
          'Número do contrato, fornecedor e valor total (BRL) são obrigatórios.',
          'Defina a data de início e fim para controlar a vigência.',
          'Vincule a uma atividade para rastrear o orçamento.',
          'Vincule a um TDR aprovado para conformidade documental.',
        ]},
        { titulo: 'Status do Contrato', itens: [
          'Vigente: contrato ativo e em execução.',
          'Encerrado: contrato finalizado normalmente após cumprimento.',
          'Suspenso: contrato temporariamente paralisado.',
          'Rescindido: contrato terminado antes do prazo por distrato (Termo de Distrato), aprovado pelo responsável da atividade. Não muda mais de situação.',
        ]},
        { titulo: 'Encerramento', itens: [
          'Contrato todo pago (valor utilizado igual ao valor total e nenhum produto em aberto) é encerrado sozinho pelo sistema.',
          'Contrato que não será cumprido até o fim: abra o contrato, aba Detalhes e documentos, e use "Pedir encerramento". Marque os produtos que serão cancelados e escreva a justificativa.',
          'O pedido vai para o responsável da atividade (ou o substituto), que aprova ou devolve com a senha de login. Quem pediu não aprova o próprio pedido; a atividade precisa ter responsável ativo.',
          'Só na aprovação o contrato é encerrado, os produtos são cancelados e o valor não executado volta para a atividade (R$ convertidos pela PTAX do dia).',
          'Sem o termo de encerramento assinado, o sistema cria a tarefa de anexá-lo depois.',
        ]},
        { titulo: 'Rescisão por distrato e indenização', itens: [
          'No pedido de encerramento, escolha como o contrato termina: Encerramento, Distrato com indenização ou Distrato sem indenização.',
          'Distrato exige anexar o Termo de Distrato assinado (PDF); por isso só a coordenação e o super_admin pedem.',
          'Com indenização, digite o valor "Total Termination Indemnity Payable" da calculadora da UNESCO. Ele é descontado do não executado: volta para a atividade só o que sobra.',
          'Na aprovação, o contrato fica Rescindido e a indenização vira um lançamento a pagar no Financeiro, ligado ao contrato. O financeiro é avisado no sino e efetiva o pagamento com o câmbio da UNESCO.',
          'O quadro do encerramento mostra a conta do contrato: valor = pago + indenização + devolvido. Se não fechar, aparece o aviso e a Auditoria aponta.',
        ]},
        { titulo: 'Produtos do Contrato', itens: [
          'Cada contrato pode ter múltiplos produtos/entregas definidos.',
          'Cada produto tem descrição, valor e prazo de entrega.',
          'O percentual aprovado e o valor aprovado são calculados após avaliação.',
        ]},
        { titulo: 'Saldo e Execução Financeira', itens: [
          'Valor Total: montante contratado.',
          'Valor Utilizado: soma dos lançamentos financeiros vinculados a este contrato.',
          'Valor Comprometido: valor reservado mas ainda não executado.',
          'Saldo: diferença entre valor total e utilizado.',
        ]},
      ]
    },
    en: {
      titulo: 'Contracts',
      intro: 'Contracts record agreements signed with suppliers for service delivery or product delivery. Each contract can be linked to an approved TOR and a project activity.',
      secoes: [
        { titulo: 'Creating a Contract', itens: [
          'Contract number, supplier, and total value (BRL) are required.',
          'Set start and end dates to control validity.',
          'Link to an activity to track budget.',
          'Link to an approved TOR for documentary compliance.',
        ]},
        { titulo: 'Contract Status', itens: [
          'Active: contract in execution.',
          'Closed: contract finalized after fulfillment.',
          'Suspended: contract temporarily halted.',
        ]},
        { titulo: 'Contract Products', itens: [
          'Each contract can have multiple defined products/deliverables.',
          'Each product has a description, value, and delivery deadline.',
          'Approved percentage and approved value are calculated after evaluation.',
        ]},
        { titulo: 'Balance and Financial Execution', itens: [
          'Total Value: contracted amount.',
          'Used Value: sum of financial entries linked to this contract.',
          'Committed Value: amount reserved but not yet executed.',
          'Balance: difference between total and used value.',
        ]},
      ]
    },
    es: {
      titulo: 'Contratos',
      intro: 'Los contratos registran los acuerdos firmados con proveedores para la prestación de servicios o entrega de productos. Cada contrato puede estar vinculado a un TDR aprobado y a una actividad del proyecto.',
      secoes: [
        { titulo: 'Creación de Contrato', itens: [
          'Número de contrato, proveedor y valor total (BRL) son obligatorios.',
          'Defina fecha de inicio y fin para controlar la vigencia.',
          'Vincule a una actividad para rastrear el presupuesto.',
          'Vincule a un TDR aprobado para conformidad documental.',
        ]},
        { titulo: 'Estado del Contrato', itens: [
          'Vigente: contrato activo en ejecución.',
          'Cerrado: contrato finalizado tras cumplimiento.',
          'Suspendido: contrato temporalmente paralizado.',
        ]},
        { titulo: 'Productos del Contrato', itens: [
          'Cada contrato puede tener múltiples productos/entregables definidos.',
          'Cada producto tiene descripción, valor y plazo de entrega.',
          'El porcentaje aprobado y el valor aprobado se calculan tras la evaluación.',
        ]},
        { titulo: 'Saldo y Ejecución Financiera', itens: [
          'Valor Total: monto contratado.',
          'Valor Utilizado: suma de registros financieros vinculados a este contrato.',
          'Valor Comprometido: monto reservado pero aún no ejecutado.',
          'Saldo: diferencia entre valor total y utilizado.',
        ]},
      ]
    },
  },

  fornecedores: {
    pt: {
      titulo: 'Fornecedores',
      intro: 'Fornecedores são as pessoas físicas ou jurídicas contratadas pelo projeto. O cadastro deve ser feito antes de criar contratos ou TDRs vinculados.',
      secoes: [
        { titulo: 'Cadastro de Fornecedor', itens: [
          'Nome completo (PF) ou Razão Social (PJ) — campo "Nome" no sistema.',
          'CPF (PF) ou CNPJ (PJ) — campo "CPF/CNPJ".',
          'Tipo: PF (Pessoa Física) ou PJ (Pessoa Jurídica).',
          'O código interno é gerado automaticamente pelo sistema.',
        ]},
        { titulo: 'Ativação e Desativação', itens: [
          'Fornecedores inativos não aparecem nas listas de seleção de novos contratos.',
          'Desativar um fornecedor não exclui o histórico de contratos anteriores.',
          'Para reativar, edite o cadastro e marque como ativo.',
        ]},
        { titulo: 'Boas Práticas', itens: [
          'Verifique duplicatas antes de cadastrar: busque pelo CPF/CNPJ.',
          'Mantenha os dados cadastrais atualizados para emissão de documentos.',
        ]},
      ]
    },
    en: {
      titulo: 'Suppliers',
      intro: 'Suppliers are the individuals or companies contracted by the project. Registration must be done before creating linked contracts or TORs.',
      secoes: [
        { titulo: 'Supplier Registration', itens: [
          'Full name (individual) or Company name (legal entity) — "Name" field in the system.',
          'CPF (individual) or CNPJ (legal entity) — "CPF/CNPJ" field.',
          'Type: Individual (PF) or Legal Entity (PJ).',
          'The internal code is automatically generated by the system.',
        ]},
        { titulo: 'Activation and Deactivation', itens: [
          'Inactive suppliers do not appear in selection lists for new contracts.',
          'Deactivating a supplier does not delete the history of previous contracts.',
          'To reactivate, edit the registration and mark as active.',
        ]},
        { titulo: 'Best Practices', itens: [
          'Check for duplicates before registering: search by CPF/CNPJ.',
          'Keep registration data up to date for document issuance.',
        ]},
      ]
    },
    es: {
      titulo: 'Proveedores',
      intro: 'Los proveedores son las personas físicas o jurídicas contratadas por el proyecto. El registro debe hacerse antes de crear contratos o TDRs vinculados.',
      secoes: [
        { titulo: 'Registro de Proveedor', itens: [
          'Nombre completo (PF) o Razón Social (PJ) — campo "Nombre" en el sistema.',
          'CPF (PF) o CNPJ (PJ) — campo "CPF/CNPJ".',
          'Tipo: Persona Física (PF) o Persona Jurídica (PJ).',
          'El código interno es generado automáticamente por el sistema.',
        ]},
        { titulo: 'Activación y Desactivación', itens: [
          'Los proveedores inactivos no aparecen en las listas de selección de nuevos contratos.',
          'Desactivar un proveedor no elimina el historial de contratos anteriores.',
          'Para reactivar, edite el registro y marque como activo.',
        ]},
        { titulo: 'Buenas Prácticas', itens: [
          'Verifique duplicados antes de registrar: busque por CPF/CNPJ.',
          'Mantenga los datos de registro actualizados para emisión de documentos.',
        ]},
      ]
    },
  },

  financeiro: {
    pt: {
      titulo: 'Financeiro',
      intro: 'O módulo Financeiro registra todos os lançamentos de pagamentos do projeto. Cada lançamento está vinculado a uma atividade e, opcionalmente, a um contrato e fornecedor específicos.',
      secoes: [
        { titulo: 'Criação de Lançamento', itens: [
          'Atividade é obrigatória para rastrear o orçamento.',
          'Valor em BRL é obrigatório; o valor em USD é convertido automaticamente.',
          'O número da nota fiscal (NF) deve ser preenchido para rastreabilidade.',
          'Data de vencimento: quando o pagamento deve ser efetuado.',
          'Data de pagamento: quando o pagamento foi confirmado.',
        ]},
        { titulo: 'Situação do Lançamento', itens: [
          'Pago: pagamento confirmado. Exige comprovante anexado.',
          'A Pagar: compromisso registrado, aguardando liquidação.',
          'Cancelado: lançamento anulado — não entra nos totais do Dashboard.',
        ]},
        { titulo: 'Comprovantes', itens: [
          'Anexe o comprovante em PDF, JPG ou PNG.',
          'O comprovante é obrigatório para marcar um lançamento como "Pago".',
          'Arquivos são armazenados de forma segura no Supabase Storage.',
        ]},
      ]
    },
    en: {
      titulo: 'Financial',
      intro: 'The Financial module records all project payment entries. Each entry is linked to an activity and optionally to a specific contract and supplier.',
      secoes: [
        { titulo: 'Creating an Entry', itens: [
          'Activity is required to track the budget.',
          'Value in BRL is required; USD value is automatically converted.',
          'Invoice number (NF) must be filled in for traceability.',
          'Due date: when the payment should be made.',
          'Payment date: when the payment was confirmed.',
        ]},
        { titulo: 'Entry Status', itens: [
          'Paid: confirmed payment. Requires attached proof.',
          'Pending: recorded commitment, awaiting settlement.',
          'Cancelled: entry voided — not included in Dashboard totals.',
        ]},
        { titulo: 'Proof of Payment', itens: [
          'Attach proof in PDF, JPG, or PNG.',
          'Proof is required to mark an entry as "Paid".',
          'Files are stored securely in Supabase Storage.',
        ]},
      ]
    },
    es: {
      titulo: 'Financiero',
      intro: 'El módulo Financiero registra todos los pagos del proyecto. Cada registro está vinculado a una actividad y, opcionalmente, a un contrato y proveedor específicos.',
      secoes: [
        { titulo: 'Creación de Registro', itens: [
          'La actividad es obligatoria para rastrear el presupuesto.',
          'El valor en BRL es obligatorio; el valor en USD se convierte automáticamente.',
          'El número de factura (NF) debe completarse para trazabilidad.',
          'Fecha de vencimiento: cuándo debe efectuarse el pago.',
          'Fecha de pago: cuándo se confirmó el pago.',
        ]},
        { titulo: 'Situación del Registro', itens: [
          'Pagado: pago confirmado. Requiere comprobante adjunto.',
          'Por Pagar: compromiso registrado, pendiente de liquidación.',
          'Cancelado: registro anulado — no se incluye en los totales del Dashboard.',
        ]},
        { titulo: 'Comprobantes', itens: [
          'Adjunte el comprobante en PDF, JPG o PNG.',
          'El comprobante es obligatorio para marcar un registro como "Pagado".',
          'Los archivos se almacenan de forma segura en Supabase Storage.',
        ]},
      ]
    },
  },

  produtos: {
    pt: {
      titulo: 'Produtos Entregues',
      intro: 'O módulo de Produtos registra as entregas realizadas pelos consultores e empresas contratadas. Cada produto está vinculado a um contrato e passa por um fluxo de aprovação em etapas.',
      secoes: [
        { titulo: 'Entregas por Contrato', itens: [
          'Cada produto está vinculado a um contrato específico.',
          'O produto tem número sequencial, descrição, valor e prazo.',
          'O consultor envia o arquivo pelo link de prestação pública (sem necessidade de login).',
        ]},
        { titulo: 'Fluxo de Aprovação', itens: [
          'Submetido: arquivo enviado pelo consultor, aguardando avaliação.',
          'Em Revisão: técnico responsável está analisando o produto.',
          'Aprovado Técnico: aprovado pelo perfil Técnico/Focal.',
          'Aprovado Coordenação: aprovado pela Coordenação.',
          'Aprovado Diretoria: aprovação final concedida.',
          'Recusado: produto rejeitado com justificativa.',
        ]},
        { titulo: 'Upload e Arquivos', itens: [
          'O consultor acessa o link de prestação pública recebido por e-mail.',
          'O arquivo deve ser enviado em PDF.',
          'Após o envio, o produto fica disponível para avaliação interna.',
          'Avaliadores podem adicionar nota técnica e percentual de aprovação.',
        ]},
        { titulo: 'Nota técnica obrigatória para aprovar', itens: [
          'Aprovar (total ou parcialmente) exige anexar a nota técnica em PDF gerado pelo SEI, já assinada. Devolver não exige.',
          'Ao anexar, o sistema lê o PDF e confere: é PDF com texto (não escaneado); tem o título Nota Técnica ou Parecer; tem a assinatura eletrônica do SEI com código verificador e CRC; cita o número do contrato, o produto e o fornecedor.',
          'A nota anexada numa entrega que foi devolvida pode ser usada na nova entrega do mesmo produto. Só não é aceita a versão que a conferência da coordenação devolveu: corrija a nota no SEI, assine de novo e gere o PDF.',
          'Confere também: a nota não foi usada em outro produto; foi assinada nos últimos 60 dias; e foi assinada pelo responsável ou substituto da atividade, ou por quem está aprovando.',
          'Se alguma conferência falhar, a janela diz o que corrigir na nota. Corrija no SEI, gere o PDF de novo e anexe.',
          'Depois que uma nota passa na conferência, ela fica fixa: não é possível anexar outra por cima. Para trocar antes de clicar em Aprovar, clique em "Retirar nota" e escreva o motivo — só quem anexou a nota ou um super_admin pode retirar. A nota sai da entrega (nada é apagado; a retirada fica registrada com nome e motivo) e você anexa a nova, que passa pela conferência de novo.',
          'Ao marcar Aprovar (total ou parcial), abre a janela "Antes de aprovar" com o que a nota precisa ter e um modelo já preenchido com contrato, produto e fornecedor, no padrão das notas já aprovadas. No modelo, o que está em amarelo não pode faltar. Dá para copiar o texto para o SEI ou baixar em .docx.',
          'Depois de anexar, a conferência aparece como checklist: verde para o que está ok e vermelho com o que corrigir.',
          'Aprovar exige confirmar com a sua senha de login, conferida no servidor. Depois de 5 senhas erradas, a aprovação fica bloqueada por 30 minutos. Devolver não pede senha.',
          'A leitura é feita no servidor do projeto, sem inteligência artificial e sem custo; o conteúdo da nota não é enviado a nenhum serviço externo.',
        ]},
        { titulo: 'Leitura da entrega: contrato e TDR', itens: [
          'Cada produto pode ter uma ficha: o que ele deve conter segundo o TDR e o contrato (itens de conteúdo, formato, assinatura e anexos pedidos). O botão "Ficha" fica no topo da janela do produto.',
          'Quem monta a ficha é o responsável ou substituto da atividade, ou a coordenação. "Montar com a IA" lê o arquivo do TDR e o PDF do contrato e propõe a ficha de cada produto do contrato, com o trecho do documento que sustenta cada item. A proposta só vale depois que alguém revisa e clica em "Confirmar ficha". Mudar uma ficha já confirmada pede o motivo e cria uma versão nova.',
          'Ao registrar a entrega, cada arquivo é lido no próprio navegador antes do envio. Aparece um aviso quando o arquivo parece ser outro produto, parece um e-mail ou recibo de envio, não tem assinatura, é escaneado (sem texto), tem poucas páginas, é muito parecido com outro produto já entregue, ou quando falta um anexo que a ficha pede.',
          'Arquivo vazio, que não abre ou idêntico a um já entregue em outro produto não pode ser enviado. Com os outros avisos dá para enviar, explicando o motivo (fica registrado para quem avalia).',
          'Depois do envio, a IA compara os arquivos com a ficha, item por item: atende, atende em parte, não atende, não encontrado ou precisa de uma pessoa. Cada resposta mostra o trecho e a página do arquivo; o sistema confere se o trecho existe mesmo no arquivo e, se não achar, o item vira "precisa de uma pessoa".',
          'Os "Avisos no envio" mostram o que a leitura viu no dia do envio e não mudam depois. Se a entrega foi enviada antes de a ficha existir, o aviso "ainda não tem ficha confirmada" aparece como resolvido assim que a ficha é confirmada. Ao confirmar a ficha, as entregas desse produto que estão em avaliação e ainda não foram lidas passam a ser lidas contra ela, sem precisar clicar em "Ler a entrega agora".',
          'O parecer aparece no quadro "Leitura da entrega" da avaliação. Ele só recomenda: quem decide é quem avalia. Marque se concorda com cada item; para discordar, escreva o motivo. Na devolução, "Usar no despacho de devolução" coloca no despacho os itens que faltaram.',
          'O fornecedor vê a ficha confirmada (para saber o que entregar) e os avisos no envio, mas não vê o parecer da IA. CPF, CNPJ, e-mail e telefone são tirados do texto antes do envio ao Claude (Anthropic).',
        ]},
        { titulo: 'Conferência da coordenação (antes do pagamento)', itens: [
          'Aprovar a entrega não manda mais direto para o pagamento. O produto fica "Em conferência" e passa por duas conferências da coordenação, que podem acontecer em qualquer ordem.',
          'Conferência da Matriz de Resultados: confirmar, ajustar o valor ou rejeitar cada indicador ligado à entrega, incluir o indicador que faltou, ou marcar que o produto não contribui para a Matriz (com justificativa).',
          'Conferência de gênero: marcador de gênero do produto (0 não se aplica, 1 limitado, 2 significativo, 3 principal) com justificativa e, quando o produto alcança pessoas, quantas mulheres, homens, outro e não informado. Se a Matriz tem indicador de pessoas, a soma por sexo precisa bater com ele.',
          'Quando as duas terminam, o produto fica Aprovado: nasce o lançamento a pagar no Financeiro e sai o e-mail de aprovação à UNESCO.',
          'Quem confere é designado pelo super_admin (botão "Quem confere"): uma titular e reservas para cada conferência. Quem fez a avaliação técnica nunca confere o mesmo produto; nesse caso a tarefa vai para a reserva.',
          'A conferente recebe uma tarefa e pode devolver o produto à avaliação técnica, escrevendo o motivo. O responsável da atividade é avisado e, ao abrir o produto, vê o motivo inteiro no quadro "Devolvido pela conferência": escolhe um dos dois caminhos. "O erro está só na nota técnica": anexa a nota corrigida e aprova de novo, sem nova entrega do fornecedor. "O produto precisa de ajuste": devolve ao fornecedor, com o motivo já no despacho, e ele faz uma nova entrega. Se discordar da devolução, aprova de novo. Nos dois casos de nova aprovação, a conferência é refeita. A aprovação anterior fica no histórico como "sem efeito".',
          'Na janela da conferência, "Pedir sugestão à IA" lê o relatório, os documentos e a nota técnica e sugere os indicadores e valores (Matriz) ou o marcador e a contagem por sexo (gênero), mostrando o trecho do arquivo que sustenta cada sugestão. "Usar a sugestão" só preenche os campos: você revisa e conclui. A IA não deduz o sexo pelo nome; sem contagem escrita no documento, você informa. CPF, CNPJ, e-mail e telefone são tirados antes do envio ao Claude (Anthropic). Arquivo escaneado (imagem) não é lido: a janela avisa.',
          'Produtos aprovados antes da conferência existir não ficam presos. O botão "Completar histórico" lista os que ainda não têm Matriz e gênero conferidos, para preencher sem mudar a situação nem o pagamento.',
        ]},
        { titulo: 'Imóveis do CAR analisados (indicador calculado)', itens: [
          'O indicador da Matriz "Número de imóveis com CAR analisados" não se digita: o sistema conta a lista de imóveis do CAR registrada em cada entrega. Cada imóvel soma uma vez no projeto inteiro, na primeira entrega aprovada em que aparece.',
          'O quadro "Imóveis do CAR analisados" aparece na avaliação e no histórico do produto: quantos imóveis a entrega analisou, quantos somam na Matriz, quantos já foram contados em outra entrega (com o contrato e o produto) e quantos são outro trabalho (priorização, levantamento…), que não contam.',
          'Registrar a lista: durante a avaliação, quem avalia o contrato ou a coordenação; depois da avaliação, só a coordenação, escrevendo o motivo. Clique em "Registrar imóveis" e cole os códigos, leia um arquivo (PDF, Word, planilha, texto) ou "Ler os arquivos desta entrega". A leitura é feita no seu navegador.',
          'Quando a entrega ainda não tem a lista, o quadro procura sozinho os códigos nos arquivos dela e mostra quantos achou, com o botão "Conferir e registrar". Nada é gravado sem você confirmar na janela. Se não achar, o quadro diz o motivo: arquivo digitalizado (imagem), código incompleto (o relatório cita só o começo ou o final do código) ou arquivo que não abriu — nesses casos, peça a planilha ao consultor ou cole os códigos completos.',
          'Retirar um imóvel pede o motivo. Nada é apagado: a retirada fica registrada e a Matriz é recalculada na hora.',
          '"Conferir sobreposição no SICAR" busca o desenho dos imóveis no SICAR e mostra os cadastros do projeto que se cobrem em 30% ou mais. Dois códigos do mesmo terreno (cadastro refeito ou duplicado) podem ser marcados como "mesmo imóvel": contam uma vez. Decide a coordenação ou quem confere a Matriz, com o motivo.',
          'Na conferência da Matriz o indicador aparece só para leitura, com o mesmo quadro: se a lista estiver errada, corrija a lista (ou devolva a entrega). Entrega sem lista não soma nada nesse indicador.',
        ]},
        { titulo: 'Quem registra e quem avalia', itens: [
          'Registrar a entrega: o fornecedor do contrato (quando tem acesso à plataforma), o responsável ou substituto da atividade, ou o super_admin.',
          'Avaliar (aprovar, aprovar em parte ou devolver): só o responsável ou substituto da atividade, ou o super_admin. Nunca o fornecedor do contrato, nem se ele também for responsável pela atividade ou super_admin.',
          'O fornecedor com acesso vê os próprios contratos em Produtos Entregues e registra a entrega com os documentos. Depois do envio, a entrega fica em avaliação e ele acompanha em leitura.',
          'O fornecedor não altera valor, descrição, vencimento nem situação dos produtos do próprio contrato, e a nota técnica assinada por ele não vale para aprovar.',
          'Quando a entrega chega para avaliação, o responsável e o substituto da atividade recebem aviso no sino, que diz quando foi o fornecedor que registrou.',
          'O vínculo entre usuário e fornecedor (pessoa física ou empresa) é feito pelo super_admin em Fornecedores › Dados cadastrais › Acesso à plataforma.',
        ]},
      ]
    },
    en: {
      titulo: 'Delivered Products',
      intro: 'The Products module records deliverables submitted by contractors and consultants. Each product is linked to a contract and goes through a multi-stage approval flow.',
      secoes: [
        { titulo: 'Deliverables per Contract', itens: [
          'Each product is linked to a specific contract.',
          'The product has a sequential number, description, value, and deadline.',
          'The consultant submits the file via the public submission link (no login required).',
        ]},
        { titulo: 'Approval Flow', itens: [
          'Submitted: file sent by consultant, awaiting evaluation.',
          'Under Review: technical officer is analyzing the product.',
          'Technical Approval: approved by the Technical/Focal profile.',
          'Coordination Approval: approved by Coordination.',
          'Director Approval: final approval granted.',
          'Rejected: product rejected with justification.',
        ]},
        { titulo: 'Upload and Files', itens: [
          'The consultant accesses the public submission link received by email.',
          'The file must be submitted in PDF format.',
          'After submission, the product is available for internal evaluation.',
          'Evaluators can add a technical note and approval percentage.',
        ]},
      ]
    },
    es: {
      titulo: 'Productos Entregados',
      intro: 'El módulo de Productos registra los entregables enviados por consultores y empresas contratadas. Cada producto está vinculado a un contrato y pasa por un flujo de aprobación por etapas.',
      secoes: [
        { titulo: 'Entregables por Contrato', itens: [
          'Cada producto está vinculado a un contrato específico.',
          'El producto tiene número secuencial, descripción, valor y plazo.',
          'El consultor envía el archivo por el enlace de presentación pública (sin necesidad de inicio de sesión).',
        ]},
        { titulo: 'Flujo de Aprobación', itens: [
          'Enviado: archivo enviado por el consultor, pendiente de evaluación.',
          'En Revisión: el técnico responsable está analizando el producto.',
          'Aprobado Técnico: aprobado por el perfil Técnico/Focal.',
          'Aprobado Coordinación: aprobado por la Coordinación.',
          'Aprobado Dirección: aprobación final concedida.',
          'Rechazado: producto rechazado con justificación.',
        ]},
        { titulo: 'Carga y Archivos', itens: [
          'El consultor accede al enlace de presentación pública recibido por correo.',
          'El archivo debe enviarse en formato PDF.',
          'Tras el envío, el producto queda disponible para evaluación interna.',
          'Los evaluadores pueden agregar nota técnica y porcentaje de aprobación.',
        ]},
      ]
    },
  },

  viagens: {
    pt: {
      titulo: 'Viagens',
      intro: 'O módulo de Viagens gerencia os protocolos de deslocamento de consultores e servidores vinculados ao projeto. Cada viagem requer aprovação de um Super Admin que não esteja no protocolo, confirmada com a senha.',
      secoes: [
        { titulo: 'Criação de Protocolo', itens: [
          'Informe o objetivo da viagem (campo obrigatório).',
          'Destino principal: cidade ou local de destino.',
          'Data de saída e data de retorno. A saída tem de ser pelo menos 5 dias depois da data do protocolo; o sistema não aceita data anterior.',
          'Vincule a uma atividade do projeto para rastreabilidade.',
        ]},
        { titulo: 'Situações da Viagem', itens: [
          'Solicitado: protocolo criado, aguardando aprovação.',
          'Aprovado: um Super Admin autorizou a realização.',
          'Rejeitado: o Super Admin não autorizou, com justificativa.',
          'Concluído: viagem realizada e prestação de contas enviada.',
          'Cancelado: viagem cancelada antes da realização.',
        ]},
        { titulo: 'Aprovação e Notificações', itens: [
          'Só Super Admin aprova, devolve ou rejeita um protocolo solicitado, sempre com a senha de login.',
          'Quem pediu a viagem ou viaja no protocolo nunca decide sobre ele — nem sendo Super Admin. A decisão cabe a outra pessoa.',
          'Depois de aprovado, Super Admin ou Financeiro podem devolver para correção: os lançamentos a pagar são cancelados e o protocolo volta a rascunho (não vale se já houver pagamento).',
          'A coordenação acompanha e cuida das etapas seguintes (SPDs, aviso à UNESCO, confirmar realizado), mas não aprova.',
          'Ao aprovar, um e-mail automático é enviado ao solicitante.',
          'Após a viagem, o consultor envia a prestação de contas pelo link público.',
        ]},
        { titulo: 'Prestação de contas de cada viajante', itens: [
          'Cada viajante presta contas da parte dele, sem esperar os colegas do mesmo protocolo. Quem entrega a sua parte fica em dia e não é bloqueado pelo atraso de outro viajante.',
          'Quem viajou entrega o relatório de viagem em PDF e, se houve compra de passagem, os cartões de embarque (obrigatórios).',
          'Quem não viajou, ou viajou só uma parte, entrega o comprovante de devolução das diárias. Basta enviar o comprovante: a confirmação do financeiro não prende o viajante. O reembolso da passagem é tratado pela UNESCO e também não prende.',
          'O prazo é de 5 dias depois do retorno. Cada viajante aparece no protocolo como "Prestação em dia" ou com o que ainda falta.',
          'Fica bloqueado para novas viagens quem passar de 15 dias de atraso depois do prazo, ou quem já tiver 2 protocolos com prestação em aberto (mesmo dentro do prazo). Para entrar num terceiro, precisa prestar contas de um dos dois. O bloqueio sai sozinho quando a prestação é entregue.',
          'O protocolo só é confirmado como realizado quando todos que viajaram entregaram relatório e cartões de embarque.',
          'Enviou o arquivo errado? Até a coordenação clicar em "Confirmar realizado", o próprio viajante, quem criou o protocolo, a coordenação e o financeiro podem clicar em "Trocar" no relatório ou em "Trocar"/"Remover" em cada cartão de embarque, com o motivo. O arquivo anterior não é apagado: fica no histórico do viajante ("Trocas e remoções"). Depois de confirmado, nada muda mais.',
          'Faltou um cartão de embarque (ou você removeu o errado)? No quadro "Prestação de contas" do viajante, clique em "Acrescentar cartão": o arquivo é gravado na hora. Na janela de prestação, o cartão escolhido só é gravado quando você clica em "Enviar prestação de contas" — a tela avisa enquanto não foi enviado.',
        ]},
        { titulo: 'Viagem não realizada e devoluções', itens: [
          'Quem não viajou (ou voltou antes) registra isso na prestação de contas, com a justificativa. As diárias pagas precisam ser devolvidas por depósito na conta da UNESCO; a passagem é pedida de volta à agência.',
          'Diárias: o viajante faz o depósito e anexa o comprovante em "Informar devolução". O financeiro recebe a tarefa.',
          'Assim que o viajante salva o comprovante, a plataforma envia sozinha um e-mail à UNESCO com o comprovante, pedindo a confirmação do crédito e o câmbio. Se o envio automático falhar, o financeiro (ou a coordenação, fora do protocolo) usa o botão "Enviar à UNESCO".',
          'Passagem: o reembolso fica a cargo da UNESCO, que resolve com a agência e depois informa o resultado. Pedir pelo botão "Pedir reembolso à UNESCO" é opcional (o e-mail leva o bilhete).',
          'Diárias: só depois do envio à UNESCO aparece o botão "Confirmar" para o financeiro, que confirma com a senha usando o que a UNESCO respondeu. Passagem: o financeiro confirma quando a UNESCO informar o resultado, com o documento dela. O valor que voltou é devolvido ao TDR da atividade.',
          'Se o viajante trocar o comprovante depois do envio, a plataforma envia o novo à UNESCO; confirme só com a resposta sobre ele.',
          'Quando ninguém viajou e as devoluções das diárias estão confirmadas, o protocolo fica "Não realizado", mesmo com o reembolso da passagem ainda com a UNESCO. A passagem continua aberta para o financeiro confirmar depois. A coordenação clica em "Notificar UNESCO — conclusão": o e-mail de encerramento leva o resumo das devoluções, os comprovantes e as passagens que ainda aguardam o resultado.',
        ]},
        { titulo: 'Limite do TDR (passagens e diárias)', itens: [
          'Passagens e diárias são pagas diretamente pela UNESCO e consomem o TDR de execução direta da atividade (2.1.7-001). O quadro no topo mostra quanto já foi usado e quanto resta, em dólar.',
          'Cada viajante gera um lançamento no Financeiro já ligado a esse TDR, com passagens e diárias juntas.',
          'Se a viagem passar do que resta no TDR, a aprovação é recusada. É preciso aumentar o TDR (remanejamento) antes.',
          'Quando o TDR chega a 80% e a 95%, coordenação, financeiro, super admin e responsáveis da atividade recebem aviso no sino.',
          'O pagamento de uma viagem já aprovada nunca é recusado, mesmo que o câmbio mude o valor em dólar.',
        ]},
      ]
    },
    en: {
      titulo: 'Travel',
      intro: 'The Travel module manages travel protocols for consultants and staff linked to the project. Each trip requires approval by a Super Admin who is not part of the protocol, confirmed with their password.',
      secoes: [
        { titulo: 'Creating a Protocol', itens: [
          'Enter the travel objective (required field).',
          'Main destination: target city or location.',
          'Departure date and return date.',
          'Link to a project activity for traceability.',
        ]},
        { titulo: 'Travel Status', itens: [
          'Requested: protocol created, awaiting approval.',
          'Approved: a Super Admin authorized the trip.',
          'Rejected: the Super Admin did not authorize, with justification.',
          'Completed: trip completed and expense report submitted.',
          'Cancelled: trip cancelled before taking place.',
        ]},
        { titulo: 'Approval and Notifications', itens: [
          'Only a Super Admin approves, returns or rejects a requested protocol, always with their login password.',
          'Whoever requested the trip or travels in the protocol never decides on it — not even as Super Admin.',
          'After approval, Super Admin or Finance can return it for correction: payables are cancelled and the protocol goes back to draft (not allowed once paid).',
          'Coordination follows up and handles the next steps (SPDs, UNESCO notice, mark as done), but does not approve.',
          'Upon approval, an automatic email is sent to the requestor.',
          'After the trip, the consultant submits the expense report via the public link.',
        ]},
      ]
    },
    es: {
      titulo: 'Viajes',
      intro: 'El módulo de Viajes gestiona los protocolos de desplazamiento de consultores y personal vinculado al proyecto. Cada viaje requiere la aprobación de un Super Admin que no esté en el protocolo, confirmada con su contraseña.',
      secoes: [
        { titulo: 'Creación de Protocolo', itens: [
          'Indique el objetivo del viaje (campo obligatorio).',
          'Destino principal: ciudad o lugar de destino.',
          'Fecha de salida y fecha de retorno.',
          'Vincule a una actividad del proyecto para trazabilidad.',
        ]},
        { titulo: 'Situaciones del Viaje', itens: [
          'Solicitado: protocolo creado, pendiente de aprobación.',
          'Aprobado: un Super Admin autorizó la realización.',
          'Rechazado: el Super Admin no autorizó, con justificación.',
          'Concluido: viaje realizado y rendición de cuentas enviada.',
          'Cancelado: viaje cancelado antes de realizarse.',
        ]},
        { titulo: 'Aprobación y Notificaciones', itens: [
          'Solo un Super Admin aprueba, devuelve o rechaza un protocolo solicitado, siempre con su contraseña.',
          'Quien pidió el viaje o viaja en el protocolo nunca decide sobre él, ni siendo Super Admin.',
          'Tras la aprobación, Super Admin o Financiero pueden devolverlo para corrección: se cancelan los pagos pendientes y el protocolo vuelve a borrador (no si ya hay pago).',
          'La coordinación acompaña y hace las etapas siguientes (SPDs, aviso a la UNESCO, confirmar realizado), pero no aprueba.',
          'Al aprobar, se envía un correo automático al solicitante.',
          'Tras el viaje, el consultor envía la rendición de cuentas por el enlace público.',
        ]},
      ]
    },
  },

  auditoria: {
    pt: {
      titulo: 'Auditoria IA',
      intro: 'A Auditoria IA analisa automaticamente os dados do projeto em 6 domínios, identificando inconsistências, riscos de conformidade e pontos de melhoria. Os resultados ficam registrados para acompanhamento.',
      secoes: [
        { titulo: 'Domínios Auditados', itens: [
          'TDR-Contrato: verifica contratos vigentes sem TDR aprovado vinculado.',
          'Financeiro: verifica lançamentos sem comprovante, duplicatas ou valores atípicos.',
          'Produtos: verifica entregas pendentes de avaliação ou aprovação.',
          'Viagens: verifica protocolos sem prestação de contas após conclusão.',
          'Matriz: verifica contribuições à matriz de resultados com dados faltantes.',
          'Qualidade de Dados: verifica campos obrigatórios ausentes em qualquer módulo.',
        ]},
        { titulo: 'Níveis de Severidade', itens: [
          'Crítico: requer ação imediata. Risco direto de não conformidade.',
          'Alto: risco elevado. Deve ser tratado no curto prazo.',
          'Médio: atenção recomendada. Pode virar problema se não resolvido.',
          'Baixo: observação para melhoria contínua.',
          'Info: informação sem risco associado.',
        ]},
        { titulo: 'Achados e Acompanhamento', itens: [
          'Cada achado pode ser marcado como: Aberto, Em Análise, Resolvido ou Ignorado.',
          'Registre a justificativa ao marcar como "Ignorado".',
          'O chat interativo permite discutir achados específicos com o assistente IA.',
          'Novas execuções da auditoria atualizam os achados existentes.',
        ]},
      ]
    },
    en: {
      titulo: 'AI Audit',
      intro: 'The AI Audit automatically analyzes project data across 6 domains, identifying inconsistencies, compliance risks, and improvement points. Results are recorded for ongoing monitoring.',
      secoes: [
        { titulo: 'Audited Domains', itens: [
          'TOR-Contract: checks active contracts without a linked approved TOR.',
          'Financial: checks entries without proof of payment, duplicates, or unusual values.',
          'Products: checks deliverables pending evaluation or approval.',
          'Travel: checks protocols without expense reports after completion.',
          'Matrix: checks results matrix contributions with missing data.',
          'Data Quality: checks for missing required fields in any module.',
        ]},
        { titulo: 'Severity Levels', itens: [
          'Critical: immediate action required. Direct non-compliance risk.',
          'High: elevated risk. Should be addressed in the short term.',
          'Medium: attention recommended. May become an issue if unresolved.',
          'Low: observation for continuous improvement.',
          'Info: informational, no associated risk.',
        ]},
        { titulo: 'Findings and Follow-up', itens: [
          'Each finding can be marked as: Open, Under Analysis, Resolved, or Ignored.',
          'Record justification when marking as "Ignored".',
          'The interactive chat allows discussion of specific findings with the AI assistant.',
          'New audit runs update existing findings.',
        ]},
      ]
    },
    es: {
      titulo: 'Auditoría IA',
      intro: 'La Auditoría IA analiza automáticamente los datos del proyecto en 6 dominios, identificando inconsistencias, riesgos de conformidad y puntos de mejora. Los resultados quedan registrados para seguimiento.',
      secoes: [
        { titulo: 'Dominios Auditados', itens: [
          'TDR-Contrato: verifica contratos vigentes sin TDR aprobado vinculado.',
          'Financiero: verifica registros sin comprobante, duplicados o valores atípicos.',
          'Productos: verifica entregables pendientes de evaluación o aprobación.',
          'Viajes: verifica protocolos sin rendición de cuentas tras conclusión.',
          'Matriz: verifica contribuciones a la matriz de resultados con datos faltantes.',
          'Calidad de Datos: verifica campos obligatorios ausentes en cualquier módulo.',
        ]},
        { titulo: 'Niveles de Severidad', itens: [
          'Crítico: acción inmediata requerida. Riesgo directo de no conformidad.',
          'Alto: riesgo elevado. Debe tratarse a corto plazo.',
          'Medio: atención recomendada. Puede convertirse en problema si no se resuelve.',
          'Bajo: observación para mejora continua.',
          'Info: información sin riesgo asociado.',
        ]},
        { titulo: 'Hallazgos y Seguimiento', itens: [
          'Cada hallazgo puede marcarse como: Abierto, En Análisis, Resuelto o Ignorado.',
          'Registre la justificación al marcar como "Ignorado".',
          'El chat interactivo permite discutir hallazgos específicos con el asistente IA.',
          'Nuevas ejecuciones de auditoría actualizan los hallazgos existentes.',
        ]},
      ]
    },
  },

  glossario: {
    pt: {
      titulo: 'Glossário',
      intro: 'Definição dos principais termos, status e perfis utilizados na plataforma.',
      secoes: [
        { titulo: 'Termos do Projeto', itens: [
          'TDR — Termo de Referência: documento que define escopo, perfil e condições de contratação.',
          'Matriz de Resultados: framework que relaciona atividades a indicadores e metas do projeto.',
          'SEI — Sistema Eletrônico de Informações: sistema oficial do governo para protocolos administrativos.',
          'UNESCO: Organização das Nações Unidas para a Educação, a Ciência e a Cultura — organismo financiador.',
          'SEMA: Secretaria de Meio Ambiente do Estado do Acre — executora do projeto.',
          'Projeto 218BRA2001: código oficial do projeto junto à UNESCO.',
        ]},
        { titulo: 'Status e Fases', itens: [
          'Vigente (Contrato): contrato ativo e em execução.',
          'Encerrado (Contrato): contrato finalizado após cumprimento.',
          'Suspenso (Contrato): contrato temporariamente paralisado.',
          'Aprovado (TDR): único status que autoriza vinculação a contratos.',
          'Concluído (Atividade): todos os produtos entregues e pagamentos realizados.',
          'Pago (Financeiro): pagamento confirmado com comprovante.',
          'A Pagar (Financeiro): compromisso registrado, aguardando liquidação.',
        ]},
        { titulo: 'Perfis de Usuário', itens: [
          'O perfil é o limite do que a pessoa pode fazer; cada módulo precisa ser liberado pelo super_admin (veja Usuários e acessos).',
          'Super Admin: acesso total — configurações, usuários e todos os módulos.',
          'Coordenação: pode receber todos os módulos operacionais, exceto configurações de sistema.',
          'Técnico/Focal: pode receber atividades, TDRs, produtos e viagens.',
          'Financeiro: pode receber contratos, fornecedores e o módulo financeiro.',
          'Consultor Externo: acesso limitado à visualização de dados.',
          'Visualizador: somente leitura nos módulos liberados.',
        ]},
      ]
    },
    en: {
      titulo: 'Glossary',
      intro: 'Definition of the main terms, statuses, and profiles used on the platform.',
      secoes: [
        { titulo: 'Project Terms', itens: [
          'TOR — Terms of Reference: document defining scope, profile, and contracting conditions.',
          'Results Matrix: framework linking activities to project indicators and targets.',
          'SEI — Electronic Information System: official government system for administrative protocols.',
          'UNESCO: United Nations Educational, Scientific and Cultural Organization — funding body.',
          'SEMA: Acre State Environmental Secretariat — project executor.',
          'Project 218BRA2001: official project code with UNESCO.',
        ]},
        { titulo: 'Statuses and Phases', itens: [
          'Active (Contract): contract in execution.',
          'Closed (Contract): contract finalized after fulfillment.',
          'Suspended (Contract): contract temporarily halted.',
          'Approved (TOR): the only status that authorizes linking to contracts.',
          'Completed (Activity): all products delivered and payments made.',
          'Paid (Financial): confirmed payment with proof attached.',
          'Pending (Financial): recorded commitment awaiting settlement.',
        ]},
        { titulo: 'User Profiles', itens: [
          'Super Admin: full access — settings, users, and all modules.',
          'Coordination: access to all operational modules except system settings.',
          'Technical/Focal: access to activities, TORs, products, and travel.',
          'Financial: access to contracts, suppliers, and financial module.',
          'External Consultant: limited read-only access to data.',
          'Viewer: read-only access to authorized modules.',
        ]},
      ]
    },
    es: {
      titulo: 'Glosario',
      intro: 'Definición de los principales términos, estados y perfiles utilizados en la plataforma.',
      secoes: [
        { titulo: 'Términos del Proyecto', itens: [
          'TDR — Términos de Referencia: documento que define alcance, perfil y condiciones de contratación.',
          'Matriz de Resultados: marco que relaciona actividades con indicadores y metas del proyecto.',
          'SEI — Sistema Electrónico de Información: sistema oficial del gobierno para protocolos administrativos.',
          'UNESCO: Organización de las Naciones Unidas para la Educación, la Ciencia y la Cultura — organismo financiador.',
          'SEMA: Secretaría de Medio Ambiente del Estado de Acre — ejecutora del proyecto.',
          'Proyecto 218BRA2001: código oficial del proyecto ante la UNESCO.',
        ]},
        { titulo: 'Estados y Fases', itens: [
          'Vigente (Contrato): contrato activo en ejecución.',
          'Cerrado (Contrato): contrato finalizado tras cumplimiento.',
          'Suspendido (Contrato): contrato temporalmente paralizado.',
          'Aprobado (TDR): único estado que autoriza el vínculo con contratos.',
          'Concluido (Actividad): todos los productos entregados y pagos realizados.',
          'Pagado (Financiero): pago confirmado con comprobante adjunto.',
          'Por Pagar (Financiero): compromiso registrado, pendiente de liquidación.',
        ]},
        { titulo: 'Perfiles de Usuario', itens: [
          'Super Admin: acceso total — configuraciones, usuarios y todos los módulos.',
          'Coordinación: acceso a todos los módulos operativos excepto configuración del sistema.',
          'Técnico/Focal: acceso a actividades, TDRs, productos y viajes.',
          'Financiero: acceso a contratos, proveedores y módulo financiero.',
          'Consultor Externo: acceso limitado de solo lectura a los datos.',
          'Visualizador: solo lectura en módulos autorizados.',
        ]},
      ]
    },
  },
};

// ── Lógica do Painel Flutuante ────────────────────────────────

// ── Guias novas (10/10/2026) ──────────────────────────────────
// Só em português por enquanto: em inglês/espanhol a tela mostra este texto (fallback .pt).
Object.assign(AJUDA, {
  tarefas: { pt: {
    titulo: 'Tarefas',
    intro: 'Painel de tarefas da equipe: quadro por situação, lista, calendário e "Minhas". Cada tarefa tem responsáveis, observadores, prazo, subtarefas, comentários e anexos.',
    secoes: [
      { titulo: 'Criar e acompanhar', itens: [
        'Use "Nova tarefa", escolha o tipo (reunião, administrativo, outras…) e preencha os campos que o tipo pede.',
        'Responsáveis executam; observadores acompanham e recebem os avisos. Uma pessoa tem um papel só.',
        'A tarefa pode ser ligada a uma atividade e a um ou mais TDRs dessa atividade.',
        'Tarefa restrita só é vista por quem criou, pelos participantes e pelo super_admin.',
      ]},
      { titulo: 'Editar com registro', itens: [
        'A janela abre em leitura; use "Editar tarefa" para mudar campos e subtarefas.',
        'Toda mudança fica no histórico com o valor antes e depois. Mudar o prazo exige um motivo.',
        'Se outra pessoa salvou a tarefa enquanto você editava, o sistema avisa e não sobrescreve.',
      ]},
      { titulo: 'Concluir', itens: [
        'Quem conclui é quem criou a tarefa. O responsável usa "Enviar para revisão" com uma nota de entrega.',
        'Responder ao e-mail da tarefa também entrega: o texto e os anexos vão para validação. Se ainda houver subtarefa pendente, ou se for reunião ou tarefa que o sistema fecha sozinho, a resposta vira só comentário.',
        'Responder ao e-mail da subtarefa conclui a subtarefa.',
        'Depois de entregar, você não recebe mais cobrança. Quem criou a tarefa é que recebe o lembrete, a cada 3 dias úteis.',
        'Se quem criou não validar em 10 dias úteis, o super_admin também pode aprovar ou devolver.',
        'O resumo por e-mail sai só em dias úteis e traz só o que depende de você.',
        'Quem criou aprova (conclui) ou devolve com o motivo. Reabrir também pede motivo.',
        'Enviar e concluir só funcionam com todas as subtarefas concluídas.',
        'Arrastar no quadro para Em revisão ou Concluída abre a mesma conferência.',
      ]},
      { titulo: 'Reuniões e e-mails', itens: [
        'Tarefa do tipo reunião envia convite de agenda aos participantes; mudar data ou cancelar atualiza o convite.',
        'Na reunião, em "Convidados sem cadastro", convide pessoas de fora só pelo e-mail (até 30). Se a pessoa representa um fornecedor, escolha o fornecedor: sem e-mail digitado, o convite vai para o e-mail do cadastro dele. Quem tem cadastro na plataforma entra como responsável ou observador.',
        'Os convidados sem cadastro recebem o convite de agenda, as mudanças, o cancelamento, os lembretes e o link da lista de presença. Não entram na plataforma. Se responderem ao e-mail, a resposta vai para quem criou a reunião.',
        'Todos os envolvidos recebem lembrete por e-mail 1 dia e 1 hora antes da reunião.',
        'Subtarefa pode ter um fornecedor como responsável: ele recebe e-mail e a resposta volta como comentário.',
      ]},
      { titulo: 'Comunicados', itens: [
        'A aba "Comunicados" serve para avisar muita gente de uma vez, com mensagem e anexos. Não é tarefa: não tem prazo, responsável nem comentários.',
        'Só o super_admin e a coordenação escrevem comunicados, pelo botão "Novo comunicado".',
        'Os destinatários começam com todos os usuários da plataforma. Consultores externos e fornecedores só recebem se você marcar. O fornecedor recebe no e-mail do cadastro.',
        'Os anexos vão junto no e-mail, até 15 MB no total. Use "Enviar teste para mim" para ver o e-mail antes de mandar.',
        'Você pode enviar agora ou agendar para uma data e hora (até 90 dias). Até a hora marcada, ainda dá para editar ou voltar para rascunho.',
        'Todo comunicado pede ciência. Quem recebe confirma pelo botão "Estou ciente" na plataforma ou pelo link do e-mail.',
        'Em "Enviados e rascunhos", abra o comunicado para ver quem leu, quem deu ciência e quem falta. "Lembrar quem falta" manda o e-mail de novo só para quem não deu ciência.',
        'Depois de enviado, o comunicado não muda. Para corrigir, use "Retificar": sai um comunicado novo que aponta para o anterior.',
        'Na Visão Geral, em Minhas tarefas, aparecem os comunicados que aguardam a sua ciência.',
      ]},
      { titulo: 'Lista de presença das reuniões', itens: [
        'Toda tarefa do tipo reunião ganha uma lista de presença. Ela abre 15 minutos antes do início e fecha 2 horas depois do término.',
        '10 minutos depois do início, cada convidado (quem criou, responsáveis e observadores) recebe por e-mail um link pessoal para assinar.',
        'Para quem não recebeu o e-mail ou não tem conta na plataforma, use "Projetar QR da presença" na ficha da reunião e mostre o QR na tela.',
        'Em reunião online, use "Copiar link" e cole no chat da reunião.',
        'A lista pede nome, e-mail, telefone (opcional), sexo/gênero, cor ou raça e faixa de idade (sempre com "Prefiro não responder") e se a pessoa autoriza o uso da imagem, depois de ler o termo.',
        'Quem participou sem estar no convite inicial da reunião assina normalmente e aparece na lista como "Convidado externo". Quem não tem conta na plataforma aparece como "Sem cadastro".',
        'Cada pessoa assina uma vez: um usuário por lista e um e-mail por lista.',
        'Quem administra a reunião (quem criou, responsáveis, coordenação e super_admin) pode encerrar a lista, reabrir por 2 horas e exportar.',
        'Se alguém pedir para retirar a autorização de imagem, use "Retirar" na lista e escreva o motivo. A escolha anterior fica no histórico.',
        'A aba "Presenças" reúne todas as listas: número de reuniões, presenças, pessoas, comparecimento dos convidados, totais por sexo e por raça e quem não autorizou o uso de imagem.',
        'Exportar: PDF A4 (sempre em paisagem, uma página por reunião, com todos os campos e o resumo por sexo e idade), Excel e CSV. Sexo, raça e idade por pessoa só saem para a coordenação; para os demais o relatório traz só os totais.',
      ]},
    ]
  }},
  matriz: { pt: {
    titulo: 'Matriz de Resultados',
    intro: 'Indicadores do projeto por resultado e produto, com a meta e o quanto já foi confirmado pelas entregas aprovadas.',
    secoes: [
      { titulo: 'Situação do indicador', itens: [
        'Atingida: o confirmado chegou à meta.',
        'Em andamento: já há algo confirmado ou aguardando confirmação.',
        'Sem registro: nenhuma contribuição ainda.',
        'Qualitativa: indicador sem meta numérica.',
      ]},
      { titulo: 'Como ler os números', itens: [
        'Só conta contribuição de entrega aprovada em Produtos Entregues.',
        'Aguardando confirmação = contribuições pendentes de entregas aprovadas.',
        'O progresso médio limita cada indicador a 100%, para um indicador acima da meta não compensar outro.',
        'O código mostrado é produto·posição (ex.: 1.2·3).',
      ]},
      { titulo: 'Referências', itens: [
        'As abas ODS e Kunming-Montreal destacam o que tem indicador no cadastro do projeto.',
        'Clique num ODS ou numa meta Kunming-Montreal para vê-lo em destaque: o ícone gira devagar e a janela ao lado explica o que ele significa e lista os indicadores do projeto ligados a ele.',
      ]},
    ]
  }},
  remanejamentos: { pt: {
    titulo: 'Remanejamento',
    intro: 'Mover orçamento entre atividades, com cadeia de assinaturas. A própria tela tem a aba "Como funciona" e botões "?" com a explicação completa.',
    secoes: [
      { titulo: 'O essencial', itens: [
        'Saldos por resultado mostra de qual fonte vem cada valor (dotação, economia, remanejamento recebido).',
        'Novo pedido (coordenação): escolha as atividades que cedem, as fontes e a atividade que recebe.',
        'Assinar pede a sua senha de entrada, conferida no servidor.',
        'A cadeia é sequencial: coordenação, responsáveis das origens, UNESCO financeiro, diretor e secretário. Só então o remanejamento vale.',
      ]},
      { titulo: 'Durante a aprovação', itens: [
        'O valor do pedido fica reservado nas fontes enquanto a cadeia anda.',
        'Devolver volta uma etapa. Só quem pediu edita; editar invalida as assinaturas já dadas.',
        'Contrato acima do valor do TDR sem saldo fica "aguardando cobertura" até um remanejamento cobrir a diferença.',
      ]},
      { titulo: 'Desfazer', itens: [
        'Remanejamento efetivado se desfaz por estorno, um novo pedido que passa pela mesma cadeia.',
      ]},
    ]
  }},
  acervo: { pt: {
    titulo: 'Acervo Digital',
    intro: 'Biblioteca dos produtos entregues: consulta de arquivos com busca, filtros e visualizador. É só leitura; entregas e avaliações continuam em Produtos Entregues.',
    secoes: [
      { titulo: 'Procurar', itens: [
        'A busca ignora acento e maiúscula. Os filtros combinam categoria, atividade, situação e tipo de arquivo.',
        'Cada cartão é um produto; a capa é a primeira página do PDF quando há.',
        'O número "aprovados sem arquivo" mostra produtos aprovados cuja entrega não teve arquivo anexado.',
      ]},
      { titulo: 'Qual arquivo vale', itens: [
        'Vigente é a versão da entrega aprovada mais recente; versões devolvidas ficam no histórico da ficha.',
        'Nota Técnica, comprovante e contrato não aparecem no acervo; consulte em Produtos Entregues.',
      ]},
      { titulo: 'Portal público', itens: [
        'O super_admin marca, arquivo a arquivo, o que poderá ir ao futuro portal público.',
        'Só entra arquivo vigente de produto aprovado. Reentregou o produto, a marcação antiga perde efeito.',
      ]},
    ]
  }},
  diagnostico: { pt: {
    titulo: 'Diagnóstico Socioambiental',
    intro: 'Mesa do diagnóstico de campo: indicadores, validação das fichas, exportação e cadastro de comunidades. As fichas são aplicadas no app de campo.',
    secoes: [
      { titulo: 'Quem faz o quê', itens: [
        'Entrevistador é quem tem o acesso "Diagnóstico — entrevistador (app de campo)". Qualquer perfil pode ter, mas só o super_admin concede, em Usuários → Acessos. Ele aplica fichas no app e vê só as próprias.',
        'O acesso "Diagnóstico Socioambiental" é só para ver os dados: não faz de ninguém entrevistador.',
        'Coordenação e super_admin validam, devolvem e exportam. Quem fez a entrevista nunca valida, devolve nem descarta a própria ficha.',
        'Consultor externo lê as fichas sem identificação do entrevistado.',
        'Os indicadores escondem recortes com menos de 5 fichas.',
      ]},
      { titulo: 'Validação', itens: [
        'Abra a ficha, confira respostas, fotos e alertas e valide, devolva ou descarte.',
        'Resposta gravada em áudio precisa ser transcrita antes de validar. A transcrição pode ser feita com ajuda da IA local, no próprio navegador.',
      ]},
      { titulo: 'Privacidade', itens: [
        'Nome, GPS, fotos e áudios ficam separados das respostas e são apagados 2 anos após a validação.',
        'A exportação padrão sai sem identificação e fica registrada.',
        'Modo treino gera fichas TRE- que não entram nos números e podem ser apagadas.',
      ]},
    ]
  }},
  relatorios: { pt: {
    titulo: 'Relatórios',
    intro: 'Central de relatórios: escolha no catálogo, ajuste os filtros, gere e exporte. A folha sai branca para impressão e PDF.',
    secoes: [
      { titulo: 'Usar', itens: [
        'Procure pelo nome ou filtre pelo tema (financeiro, contratos, produtos, matriz…).',
        'Gerar mostra a folha; Exportar oferece os formatos disponíveis para aquele relatório.',
        'Cada tema aparece conforme a sua permissão de relatórios.',
      ]},
      { titulo: 'Valores', itens: [
        'Saldo por atividade segue a mesma regra da Visão Geral: orçamento menos o comprometido em TDRs e o excedente de contratos, mais as economias liberadas.',
        'Quando um TDR fecha, a variação cambial (o que os pagamentos custaram a mais ou a menos em dólar, pelo câmbio da UNESCO) entra no saldo da atividade. O relatório Or5 mostra cada TDR e se a variação já está no saldo.',
        'Os relatórios da Matriz usam as mesmas situações da tela da Matriz.',
      ]},
    ]
  }},
  mapa: { pt: {
    titulo: 'Mapa Interativo',
    intro: 'Mapa com os pontos das entregas, as camadas ambientais e os imóveis do CAR.',
    secoes: [
      { titulo: 'Navegar', itens: [
        'O mapa ocupa a tela toda. À esquerda fica o trilho com os painéis: Catálogo, Camadas ativas, Alertas, Projeto e Ferramentas. Clique para abrir; clique de novo (ou no X) para fechar. No celular o trilho fica embaixo e o painel sobe como uma folha.',
        'Catálogo: os temas (Cobertura Vegetal, Unidades de Conservação, Terras Indígenas, Assentamentos, Municípios, CAR, Monitoramento, ZEE, Meio Físico). Clique num tema para ver as opções dele; "Catálogo" volta para a lista. A caixa "Procurar tema" filtra a lista.',
        'Camadas ativas: um cartão para cada camada ligada, com mostrar/esconder (olho), opacidade, legenda, enquadrar, configurar e a ordem. A de cima desenha por cima: arraste o cartão ou use as setas. As imagens ficam sempre por baixo dos desenhos e os pontos de entrega por cima de tudo. "Voltar à ordem original" desfaz.',
        'Projeto: filtro por APA, camadas de delimitação, tipos de entrega e a lista de pontos. Para a coordenação, também "Adicionar ponto" e "Importar .xlsx".',
        'Busca, no alto: digite o nome de uma UC, Terra Indígena, assentamento, município ou ponto do projeto (sem precisar de acento), um código do CAR ou uma coordenada em graus (-9,965 -67,81) ou em UTM (19L 629412 8898210). As setas escolhem e Enter vai até lá. A tecla / abre a busca. A busca só usa os dados da plataforma: nada é enviado a outro serviço.',
        'Barra de baixo: a coordenada do cursor em graus e em UTM (SIRGAS 2000), a escala (digite outra, por exemplo 50000, e aperte Enter) e de onde vem a imagem de satélite exibida, com a data quando o fornecedor informa.',
        'Imprimir, Relatório e Tela cheia ficam no alto, à direita (no celular, em Ferramentas). Esc fecha a janela aberta e, sem janela, sai da tela cheia.',
        'A legenda aparece no canto do mapa e mostra só o que está ligado. Com Camadas ativas aberto, ela fica nos cartões.',
      ]},
      { titulo: 'Detalhes, tabela e exportar', itens: [
        'No computador, clicar no mapa abre à direita o painel "Neste ponto" com tudo o que há ali, de todas as camadas ligadas: a janela da camada clicada, as outras áreas no mesmo ponto (UC, Terra Indígena, assentamento, ZEE, meio físico, município) e, para o PRODES e os rios do IBGE, o que o servidor de imagens informa. Clicar num lugar vazio fecha. O CAR continua abrindo o painel próprio do imóvel.',
        'Em cada item: "Enquadrar" aproxima, "Ver na tabela" abre a tabela da camada com a linha marcada e "O que está dentro" lista, numa camada ligada, o que toca a área (por exemplo, os assentamentos ou os imóveis do CAR dentro de uma UC).',
        'Tabela de atributos (Ferramentas, ou o ícone de tabela no cartão em Camadas ativas): as feições de uma camada ligada, com a área calculada em hectares. Clique na coluna para ordenar; a caixa "Procurar na tabela" filtra sem precisar de acento; "Só o que está na tela" acompanha o mapa.',
        'Clicar numa linha enquadra a feição; Ctrl ou Shift marcam várias. "Selecionar no mapa" deixa você desenhar um retângulo: o que estiver dentro fica selecionado. A seleção aparece em amarelo no mapa.',
        '"Exportar" baixa o que está selecionado (ou, sem seleção, o que a tabela mostra) em planilha CSV (abre no Excel), GeoJSON ou KML (Google Earth). Saem só os dados que você já vê na tela.',
      ]},
      { titulo: 'Analisar uma área', itens: [
        'Em Analisar (no trilho), escolha a área: desenhe no mapa (clique nos vértices e no primeiro para fechar), envie um arquivo (KML, KMZ, GeoJSON ou shapefile em .zip) ou clique numa área do mapa e use "Analisar esta área" no painel Neste ponto.',
        'Se quiser, some uma faixa em volta (500 m a 10 km) e marque se quer buscar os imóveis do CAR (busca no SICAR; áreas acima de 3.000 km² ficam de fora).',
        '"Analisar" mostra o que há dentro: Unidades de Conservação, Terras Indígenas, assentamentos, municípios, ZEE Fase II e Fase III, desmatamento do PRODES por ano, alertas DETER dos últimos 90 dias, focos de calor (7 dias e por ano), embargos, autorizações de supressão (ASV) e imóveis do CAR, com hectares e porcentagem da área.',
        '"Relatório (A4)" faz a folha com o mapa (satélite, grade UTM, escala) e as tabelas. A análise é orientativa (cruza desenhos de escalas diferentes) e não fica guardada em lugar nenhum.',
      ]},
      { titulo: 'Relevo em 3D', itens: [
        'O botão "3D", no alto (ou "Relevo em 3D" em Ferramentas), abre o lugar que está na tela com o terreno em três dimensões e a imagem de satélite por cima. As camadas ligadas (UCs, assentamentos, área analisada, pontos do projeto) vão junto.',
        'Arraste para mover; com o botão direito (ou segurando Ctrl) arraste para inclinar e girar; a rodinha aproxima. Os botões no canto direito também giram e voltam o norte para cima.',
        'O Acre é quase todo plano: use "Exagero do relevo" (1× a 6×) para o terreno aparecer. Passe o mouse para ver a altitude, que é orientativa (cerca de 30 m de resolução). "Voltar ao mapa" (ou Esc) retorna ao mapa normal no mesmo lugar.',
      ]},
      { titulo: 'Desenhar no mapa (coordenação)', itens: [
        'Em Projeto, "Desenhar área" e "Desenhar trilha" criam um desenho novo: clique nos vértices; a área fecha no primeiro ponto e a trilha termina com duplo clique. O desenho encaixa nos desenhos vizinhos. Depois preencha os dados e salve (pede a senha).',
        'Para mudar uma área ou trilha que já existe, abra "Editar polígono/trilha", vá em "Vértices e medidas" e clique em "Editar no mapa": arraste os vértices, clique no meio de um lado para criar um vértice e clique com o botão direito num vértice para apagar. "Concluir" volta para a janela; confira e salve (pede a senha).',
      ]},
      { titulo: 'Link e vistas salvas', itens: [
        '"Copiar link", no alto, copia o endereço desta vista: o enquadramento, o mapa de fundo, as camadas ligadas com a opacidade e a área do CAR. Quem abrir o link (com acesso ao mapa) vê o mesmo.',
        'Em Ferramentas, "Vistas" guarda vistas com nome para voltar depois. Elas ficam na sua conta, como as outras preferências do mapa.',
      ]},
      { titulo: 'Medir e se localizar', itens: [
        'Os botões abaixo do zoom (ou Ferramentas, no trilho) medem no mapa: coordenada (em graus e UTM), distância e área. Clique para marcar os pontos; duplo clique ou Enter conclui, Backspace desfaz e Esc cancela.',
        'Enquanto você mede, clicar no mapa não abre janelas de camadas nem do CAR.',
        'A medida é do desenho no mapa: não substitui memorial descritivo nem o CAR. Nada é gravado.',
        'O botão com a seta mostra a sua localização e a precisão. No computador a posição costuma vir da internet e é menos precisa; no celular, ao ar livre, ela melhora. A posição não sai do seu aparelho.',
      ]},
      { titulo: 'Imagens e rios', itens: [
        'No Catálogo, em Cobertura Vegetal: "Rios e lagos (IBGE)" mostra a hidrografia do Acre (escala 1:100 mil, 2023).',
        '"Imagem do dia (NASA)" mostra a imagem de satélite de uma data. É de baixa resolução, mas serve para ver fumaça e nuvens do dia. A NASA publica com um ou dois dias de atraso.',
        '"MapBiomas" mostra o uso e a cobertura do solo de qualquer ano desde 1985 (escolha o ano). É uma classificação de imagens, não uma foto.',
        '"Sentinel-2" mostra foto de satélite de 10 m: por ano (a época seca, com menos nuvem) ou por data recente na área visível. Se aparecer aviso de credencial, o servidor ainda não foi ligado ao Copernicus.',
        '"Planet" só funciona com assinatura: o programa gratuito terminou em janeiro de 2025.',
      ]},
      { titulo: 'Áreas territoriais', itens: [
        'Unidades de Conservação: clique numa UC para ver gestão, conselho, plano de manejo e links oficiais. "Ver zonas de manejo" liga as zonas daquela UC; no tema também dá para ligar todas e filtrar por tipo de zona.',
        'Assentamentos: os 110 projetos do INCRA no Acre, com filtro por modalidade. A janela mostra a área do ato de criação e a do desenho; se divergirem mais de 10%, avisa.',
        'Meio Físico: geologia, relevo, solos, vegetação, clima, aptidão agrícola, massas d’água e bacias (IBGE, ANA, Embrapa). É mapeamento regional: serve de contexto, não substitui levantamento de campo.',
        'ZEE: Fase II (lei em vigor) ou Fase III (subsídio aprovado pelo CEMAF), nunca as duas juntas; base fundiária, quadro de áreas 2007 × 2020 e os documentos oficiais. Com o ZEE ligado, a janela de outras camadas mostra o ZEE daquele ponto.',
      ]},
      { titulo: 'Imóveis do CAR', itens: [
        'No Catálogo, em CAR, ligue "Exibir imóveis CAR" e escolha onde buscar: Unidade de Conservação, Município ou Assentamento. Os imóveis vêm do SICAR na hora.',
        'Por UC e por assentamento entram os imóveis que tocam o limite da área. "Incluir o entorno" traz o retângulo inteiro em volta. Por município vale o município do cadastro no SICAR; com o entorno, entram também imóveis de municípios vizinhos que cruzam o limite.',
        'Na janela de um assentamento, "Ver CARs deste assentamento" faz a busca direto. Lá é comum um cadastro do assentamento inteiro (AST) com os lotes (IRU) por cima: a contagem por tipo explica a sobreposição.',
        '"Analisar e marcar os visíveis" roda o diagnóstico e o PRODES de cada imóvel visível e marca todos, três por vez. Dá para interromper; os já analisados ficam marcados.',
        'Relatório: no imóvel aberto (botão Relatório) ou na lista de marcados. Escolha o imóvel aberto, os marcados ou os visíveis (até 150), sintético ou detalhado, com ou sem imagem de satélite e, se quiser, o responsável técnico que assina. Cada imóvel sai com mapa de verdade (grade UTM, escala, norte e localização no Acre), PRODES e ZEE Fase III.',
        'O nome do titular só entra no relatório se você marcar a opção, e a consulta fica registrada.',
        'O relatório traz também a leitura pelo Código Florestal: desmatamento até 2007 e de 2008 em diante, autorizações de supressão (SINAFLOR) ligadas ao imóvel, Reserva Legal (80%, ou a regra das pequenas propriedades), focos de calor por ano e embargos do IBAMA e do IMAC. Esses dados vêm do SIGUC. É uma análise orientativa.',
      ]},
      { titulo: 'Imóveis trabalhados pelo projeto (CAR analisado)', itens: [
        'No Catálogo, em CAR, ligue "Imóveis trabalhados pelo projeto". Aparecem os imóveis que os produtos aprovados da atividade 1.5.5 analisaram, com o desenho que está hoje no SICAR.',
        'A cor diz a situação mais recente: verde = RAT emitido (análise concluída); âmbar = notificado (pendência a resolver); cinza = indicado para cancelamento; azul = analisado, com o encaminhamento na planilha do consultor. Marque "Outros trabalhos" para ver, tracejados, os imóveis só priorizados, levantados, acompanhados no processo ou com restauração.',
        'Filtre por contrato e use "Enquadrar no mapa". O resumo conta os imóveis do filtro e quantos somam na Matriz.',
        'Clique num imóvel: o painel do CAR abre na aba "Projeto", com cada produto que trabalhou nele (contrato, data de aprovação, resultado, nº do RAT ou da notificação, área e passivo quando o relatório informa) e o botão para abrir o relatório no Acervo. A aba existe em qualquer imóvel do CAR; o número ao lado dela diz quantos produtos o trabalharam.',
        'Na Matriz, o indicador "Número de imóveis com CAR analisados" conta cada imóvel uma vez só, para o produto aprovado primeiro. Se outro produto analisou o mesmo imóvel, a aba Projeto mostra "Já contado no Produto…".',
        'Os dados vêm dos relatórios aprovados. Nome e CPF do titular não entram nesta camada.',
      ]},
      { titulo: 'Monitoramento: alertas e focos', itens: [
        'Em Alertas (no trilho) ou no Catálogo, em Monitoramento, ligue os alertas de desmatamento (DETER, do INPE) e os focos de calor (FIRMS, da NASA, e BDQueimadas, do INPE). Os dados vêm do SIGUC, que coleta todo dia para o Acre inteiro; a plataforma só lê.',
        'Escolha o período (alertas: 7 a 90 dias; focos: 1, 3 ou 7 dias), a severidade, o tipo, a fonte e onde (todo o Acre, só dentro ou só fora de UC). O resumo conta exatamente o que está no mapa.',
        'Com a camada ligada, o mapa se atualiza sozinho a cada 5 minutos. Em "Última coleta de cada fonte" você vê quando o SIGUC recebeu dado novo de cada uma; se o DETER estiver parado há muitos dias, a tela avisa.',
        'Clique num alerta e em "Analisar o alerta" para ver o PRODES no entorno (polígono do alerta e 1 km), os focos de calor na área (recentes e por ano) e o enquadramento legal, que é só orientativo.',
      ]},
      { titulo: 'Linha do tempo', itens: [
        'O botão "Linha do tempo" (em Alertas, ou em Ferramentas) abre uma régua de 2001 até hoje. Em cada ano aparecem a imagem (NASA de agosto ou a cobertura do MapBiomas), o desmatamento do PRODES daquele ano e os focos de calor, com os totais do Acre.',
        'A contagem de focos é da temporada de fogo (1º de julho a 4 de novembro), igual em todos os anos para dar para comparar. O ano corrente aparece como parcial.',
        'No modo "Dias" (últimos 7, 15 ou 30 dias) aparecem a imagem da NASA do dia, os focos e os alertas DETER daquele dia. O botão de tocar anima ano a ano ou dia a dia.',
      ]},
      { titulo: 'Comparar imagens', itens: [
        'O botão com dois quadros, abaixo da medição (ou "Comparar imagens" em Ferramentas), divide o mapa em dois lados. Em cada lado você escolhe a fonte (MapBiomas, Esri Wayback, Google, Sentinel-2, PRODES) e a data.',
        'Arraste a alça do meio (ou use as setas do teclado) para comparar. Os botões ‹ e › andam uma data para trás ou para a frente.',
        'No Esri Wayback, o grupo "Foto nova nesta área" lista só as datas em que a foto do centro do mapa mudou de verdade; "Datas desta área" refaz a busca depois de mover o mapa.',
        'As camadas do mapa (pontos, UCs, CAR) continuam por cima dos dois lados. Esc ou "Sair da comparação" encerra.',
      ]},
      { titulo: 'Imprimir, tela cheia e preferências', itens: [
        '"Imprimir mapa" faz uma folha A4 (deitada ou em pé) com o que está na tela: o mesmo enquadramento, as camadas ligadas, a legenda, grade UTM, escala e norte. Abre em outra aba para imprimir ou salvar em PDF.',
        'Camadas de imagem (PRODES, MapBiomas, NASA) entram na folha quando o servidor delas libera a imagem; se alguma não entrar, a folha avisa.',
        'A tecla F liga e desliga a tela cheia; o trilho, os painéis, a busca e a barra de baixo vêm junto.',
        'Suas escolhas no mapa (mapa de fundo, camadas ligadas, painel aberto, ordem das camadas, cores das UCs, estilo dos assentamentos, meio físico, ZEE, legenda) ficam guardadas na sua conta e valem em qualquer computador ou celular em que você entrar.',
      ]},
      { titulo: 'Editar', itens: [
        'Adicionar e importar pontos é da coordenação e do super_admin.',
        'Salvar ou excluir pede a sua senha. Ela é conferida no servidor e, depois de 5 erros em 30 minutos, a confirmação fica bloqueada por 30 minutos.',
        'Pontos de uma entrega também podem ser gravados por quem avalia o contrato, pela tela de Produtos Entregues.',
        'Os documentos do CAR aparecem mascarados (só os 2 últimos dígitos). O nome do titular só aparece quando você clica em "Ver titular e documento", na aba Dados do imóvel (quem tem o módulo Mapa), e cada consulta fica registrada.',
      ]},
      { titulo: 'Camadas enviadas (super_admin)', itens: [
        'Uma camada nova pode vir em GeoJSON, Shapefile (.zip), KML ou KMZ. Do KML entram as pastas e os dados da tabela da descrição; imagem sobreposta e link para fora não entram, e a tela avisa.',
        'CPF, CNPJ, nome de ocupante, proprietário ou titular, telefone e e-mail que vierem no arquivo ficam guardados à parte pelo banco e não aparecem no mapa. Coordenação e super_admin veem com o botão "Ver dados pessoais"; o CPF aparece mascarado e a consulta fica registrada.',
        'Na engrenagem da camada: "Janela ao clicar" escolhe o título e quais campos aparecem, com rótulo, sufixo (ex.: ha) e casas decimais; "Colorir por atributo" pinta por classe ou em degradê (campo numérico). Depois, clique em "Salvar estilo e janela".',
      ]},
    ]
  }},
  repositorio: { pt: {
    titulo: 'Repositório',
    intro: 'Matérias e referências sobre o projeto na imprensa e em outros sites.',
    secoes: [
      { titulo: 'Usar', itens: [
        'Uma ficha por matéria: o mesmo título publicado em vários veículos vira uma ficha com um botão por veículo.',
        'Para adicionar, cole o link: o sistema busca título e imagem e avisa se o link ou a matéria já existem.',
        'Só links http ou https são aceitos.',
        'Desativar uma referência é do super_admin; ela sai da lista mas não é apagada.',
      ]},
    ]
  }},
  pulso: { pt: {
    titulo: 'Pulso da Equipe',
    intro: 'Questionário rápido e anônimo de engajamento, respondido por QR Code.',
    secoes: [
      { titulo: 'Criar um ciclo', itens: [
        'Qualquer pessoa cria um ciclo. Até a primeira resposta, quem criou pode mudar as perguntas ("Editar perguntas") e o título, os convidados, o limite de convidados e o prazo ("Editar ciclo"). Depois da primeira resposta tudo isso trava.',
        'Mostre o QR em tela cheia para a equipe responder pelo celular.',
        'Encerrar e reabrir é de quem criou o ciclo.',
        'Para dividir o ciclo com alguém, quem criou clica em "Quem pode editar" e escolhe até 5 pessoas (coeditores). Elas podem fazer o mesmo que quem criou, com as mesmas travas, e veem o ciclo em "Meus ciclos" com o selo "coeditor". Só quem criou (ou o super_admin) inclui ou tira coeditores.',
      ]},
      { titulo: 'Anonimato e resultados', itens: [
        'As respostas não guardam quem respondeu nem a hora.',
        'O resultado só aparece com 5 respostas ou mais; grupos menores são somados.',
        'Pergunta de escolha sobre idade, cargo ou tempo de casa pode identificar alguém: o editor avisa.',
        'A exportação traz só números agregados e fica registrada.',
      ]},
    ]
  }},
  patrimonio: { pt: {
    titulo: 'Patrimônio',
    intro: 'Controle dos bens comprados pelo projeto (e dos recebidos por cessão ou doação): cada bem tem uma ficha com número próprio (PAT-…), origem, local, condição, valor e depreciação, fotos, documentos e um histórico que não se apaga. Patrimônio não mexe no saldo das atividades.',
    secoes: [
      { titulo: 'Como o bem entra', itens: [
        'Quando um produto de contrato do tipo Equipamentos é aprovado, o gestor patrimonial recebe a tarefa "Incorporar bens ao patrimônio" e o produto aparece no Painel, em "A incorporar".',
        'Em "Incorporar bens", escolha o produto, anexe a nota fiscal (pode ficar para depois), diga onde os bens estão e lance cada item da NF com categoria, quantidade e valor.',
        'Cada unidade vira uma ficha com número próprio e placa própria, em sequência: 2 caixas = 2 fichas (ex.: PAT-000001 e PAT-000002); 40 barracas = 40 fichas. Não existe mais "lote".',
        'Ler a nota fiscal: anexe a NF (PDF ou XML) e clique em "Ler a nota fiscal". O sistema monta a lista com descrição, quantidade, valores e uma categoria sugerida; itens de consumo (cabo, plugue, pilha, ou valor unitário abaixo de R$ 100) vêm desmarcados. Confira, ajuste e clique em "Usar estes itens". A leitura é feita no próprio navegador, sem inteligência artificial; nada é gravado até Incorporar.',
        'A leitura confere a soma das linhas com o total da nota, se o emitente é o fornecedor do contrato e se a nota já foi usada antes (a mesma nota não entra duas vezes). Nota digitalizada como imagem não tem texto para ler: preencha à mão ou use o XML.',
        'A soma dos bens não pode passar o valor do produto. Se sobrar diferença que não é bem (instalação, frete, cabos e plugues de consumo), marque a opção e justifique: a tarefa é concluída.',
        'Bem que não veio de contrato (cessão de outro órgão, doação) só a coordenação incorpora, descrevendo a origem e o documento.',
      ]},
      { titulo: 'Valor e depreciação', itens: [
        'O valor de aquisição é o da nota fiscal; o valor em dólar usa o câmbio da UNESCO no pagamento (o mesmo do orçamento) ou, sem pagamento, a PTAX da data de aquisição.',
        'A depreciação é linear: (valor − residual) dividido pela vida útil da categoria. Começa no mês seguinte ao início de uso e só conta mês completo.',
        'Bem sem início de uso fica "Em estoque" e não deprecia. Informe a data na ficha quando ele começar a ser usado.',
        'Vida útil e residual vêm da categoria no dia da entrada; mudar a categoria depois não altera os bens já cadastrados.',
        'O cálculo é feito pelo banco. Só quem gere o patrimônio, o financeiro e quem tem o acesso "Patrimônio — ver valores" veem valores e nota fiscal.',
      ]},
      { titulo: 'Quem faz o quê', itens: [
        'Todos os perfis (menos consultor externo) consultam a lista e as fichas, sem valores.',
        'O gestor patrimonial (acesso extra dado em Usuários), a coordenação e o super_admin incorporam, editam a ficha, registram a condição, informam o início de uso e anexam fotos e documentos.',
        'Corrigir valor, datas ou categoria, anular um cadastro e estornar um evento são da coordenação ou do super_admin, sempre com motivo.',
        'O fornecedor do contrato nunca incorpora os próprios bens.',
      ]},
      { titulo: 'Histórico e correções', itens: [
        'Tudo o que muda no bem vira um evento no histórico, com quem fez, quando e o antes e depois.',
        'Nada se apaga. Erro se corrige com estorno, sempre do evento mais recente; o evento estornado continua visível, riscado.',
        'Anular cadastro (estorno da entrada) tira o bem das listas; o número PAT não volta a ser usado e, se o bem veio de contrato, o valor volta para "A incorporar".',
        'Arquivo enviado não se apaga: "Tirar" só esconde da ficha e registra o motivo.',
      ]},
      { titulo: 'Etiquetas', itens: [
        'Marque os bens na lista e clique em Etiquetas (ou use o botão na ficha). A folha é A4 com 21 etiquetas de 63,5 × 38,1 mm.',
        'Imprima em tamanho real (100%). Para aproveitar uma folha já usada, escolha a posição inicial.',
        'O QR leva à ficha do bem (é preciso entrar na plataforma). A etiqueta não tem valor nem nome de pessoa.',
      ]},
      { titulo: 'Quem guarda o bem (termo)', itens: [
        'Para entregar um bem a alguém, o gestor faz um termo: marque os bens na lista (ou abra a ficha) e use "Entregar com termo". Escolha quem recebe e onde o bem vai ficar.',
        'A pessoa indicada recebe uma tarefa, confere os bens em Patrimônio › Meus bens e aceita com a própria senha. Só depois do aceite o bem muda de mãos.',
        'Se algo não confere, ela recusa explicando o motivo: os bens ficam onde estavam e o gestor recebe uma tarefa para rever.',
        'Termo aguardando aceite pode ser cancelado pelo gestor. Enquanto isso, os bens dele não se movimentam.',
        'Trocar de responsável é um termo novo (transferência). Não é preciso imprimir para assinar: o termo mostra o quadro de Assinaturas (quem entregou, quem recebeu com a senha, data, hora e código de verificação) e pode ser salvo em PDF já assinado.',
        'O bem que ainda não tinha início de uso começa a depreciar no dia do aceite.',
      ]},
      { titulo: 'Empréstimo, devolução, local e manutenção', itens: [
        'Empréstimo é um termo com data para devolver (até um ano). Quem recebe ganha a tarefa "Devolver bens emprestados" com esse prazo; empréstimo vencido aparece nos avisos do Painel.',
        'A devolução é registrada por quem recebe de volta (gestor ou coordenação), que confere a condição de cada bem, diz onde ele fica guardado e assina com a própria senha. Nasce o termo de devolução (TD-…), o bem volta ao estoque, o termo se encerra e quem devolveu é avisado (o comprovante fica em Meus bens).',
        'Quem devolve não assina a própria devolução: se o bem estava com o gestor, outro gestor ou a coordenação recebe.',
        '"Mudar de local" muda só o lugar, sem trocar o responsável (não precisa de termo).',
        '"Mandar para manutenção" registra a oficina, o defeito e a previsão; "Registrar volta" registra o serviço, a condição e o custo (o pagamento, se houver, é lançado no Financeiro).',
        'Movimento registrado por engano se corrige com outro movimento (por exemplo, transferir de volta), nunca apagando.',
      ]},
      { titulo: 'Ocorrências e sinistros', itens: [
        'Avaria, defeito, mau uso, extravio, furto, roubo ou sinistro (incêndio, alagamento, acidente): o gestor registra pela ficha do bem (Movimentar) e quem guarda o bem comunica em Meus bens.',
        'Furto ou roubo exige o número do boletim de ocorrência. Extravio, furto e roubo deixam o bem "extraviado" até o desfecho.',
        'O gestor patrimonial recebe a tarefa "Tratar ocorrência", anexa o boletim, o laudo e as fotos, inicia a apuração e conclui com o desfecho: reparado, ressarcido, indenizado pelo seguro ou arquivada (sem dano). Bem extraviado só sai como "localizado" ou por baixa.',
        'Ressarcimento e indenização só registram o valor recebido; o recebimento é lançado no Financeiro.',
        'No registro da ocorrência dá para pôr até 3 fotos (o dano, o local). Boletim, laudo e outros documentos são anexados depois, sem limite.',
      ]},
      { titulo: 'Baixa (o bem sai do patrimônio)', itens: [
        'Pedir baixa é do gestor patrimonial ou da coordenação, com justificativa de ao menos 30 caracteres. Só vai para baixa bem em estoque (devolvido) ou extraviado.',
        'Motivos: inservível, perda total por sinistro, furto ou roubo, extravio não localizado (estes três exigem a ocorrência), obsolescência, doação ou alienação (dizendo para quem vai).',
        'Quem aprova é a coordenação ou o super_admin, com a senha — nunca quem pediu. A tarefa vai para o titular da coordenação. Aprovar ou devolver fica registrado com a impressão digital do pedido; laudo anexado depois muda o pedido e quem aprova precisa abrir de novo.',
        'Aprovada a baixa, a depreciação para no mês, o bem sai das listas do patrimônio ativo (continua consultável) e a ocorrência ligada é concluída.',
      ]},
      { titulo: 'Fotos do bem', itens: [
        'Cada bem tem 3 fotos: frente (obrigatória, vira a capa), placa ou nº de série e detalhe ou conjunto. Sem a foto de frente o sistema não deixa cadastrar o bem.',
        'Na entrada, cada item do formulário tem o quadro das 3 fotos. No celular, clicar numa posição abre a câmera ou a galeria. Um item com várias unidades usa as mesmas fotos em todas as fichas; depois dá para trocar na ficha de cada uma.',
        'Depois, na ficha (aba Fotos e arquivos), clique numa posição para tirar ou trocar a foto. Quem pode: o gestor patrimonial, quem guarda o bem e a comissão de um inventário aberto. A foto trocada sai do quadro mas fica guardada no histórico; a de frente nunca fica vazia.',
        'No inventário, ao conferir um bem que não tem as 3 fotos, o celular oferece fotografar na hora. Dá para pular.',
        'Toda foto é reduzida no próprio aparelho antes de enviar, o que também apaga os dados escondidos do arquivo (localização, modelo do celular).',
      ]},
      { titulo: 'Placas com QR', itens: [
        'O botão "Etiqueta" (na ficha ou com os bens marcados na lista) abre as placas para imprimir. Cada placa traz o QR, o número PAT, a descrição, a série e "SEMA/AC · Fundo Brasil-ONU"; nunca valor nem nome de pessoa. Bem comprado pelo projeto leva também "Adquirido com recurso do projeto" e, no rodapé, a logo do projeto (Dados do sistema › Logos), que já traz o nome das APAs; sem logo cadastrada, sai o nome do projeto escrito. Na etiqueta pequena, só a frase (bem recebido em cessão ou doação, não).',
        'Placa padrão: 6 × 8 cm em pé, 9 por folha A4 adesiva inteira, cortada nas marcas. Também há a placa deitada 8 × 6 cm (8 por folha), a etiqueta pré-cortada 99,1 × 67,7 mm (8 por folha, Avery L7165 e equivalentes) e a etiqueta pequena 63,5 × 38,1 mm (21 por folha) para bens pequenos. Outra folha: escolha "Outra folha" e digite as medidas da embalagem.',
        'Bem pequeno demais para a placa grande (microfone, controle, adaptador) vem marcado para a etiqueta pequena, que sai numa folha à parte. A marcação pode ser trocada bem a bem.',
        'Imprima sempre em tamanho real (100%). Antes de gastar a folha adesiva, use "Folha de teste" em papel comum e confira o alinhamento contra a luz. Para bem que vai a campo, prefira vinil adesivo.',
        'Folha já começada: use "Começar na posição" para pular as que já foram usadas.',
      ]},
      { titulo: 'Inventário', itens: [
        'O gestor abre o inventário em Patrimônio › Inventários: dá um título, escolhe os locais (nenhum = todos) e a comissão, com ao menos 2 pessoas (a primeira preside). Nesse momento o sistema guarda a lista dos bens esperados em cada local.',
        'Cada membro da comissão recebe uma tarefa. No celular, abra o inventário, diga em que local está e clique em "Ler QR da etiqueta": a câmera lê o código e mostra o bem. Confirme a condição e clique em "Confirmar conferência".',
        'Bem sem etiqueta: digite o número, a série ou o nome e clique em "Procurar". Também dá para clicar em "Conferir" na lista. Errou? O botão de desfazer volta o bem para pendente.',
        'Bem achado em outro local ou com outra condição aparece como divergência. Bem que não estava na lista entra como "fora da lista".',
        'Terminada a conferência, quem preside (ou o gestor) clica em "Enviar para assinatura". Cada membro assina com a senha. Se algo mudar ("Reabrir conferência"), todos assinam de novo.',
        'Na última assinatura: os bens conferidos ganham o registro de inventário com o local e a condição encontrados; o bem esperado e não localizado vira ocorrência de extravio; as divergências viram uma tarefa para o gestor. Bem emprestado, em manutenção ou já extraviado conta como "ausente por registro".',
        'O botão "Relatório (A4)" imprime o resultado com a comissão, as divergências e as assinaturas.',
      ]},
      { titulo: 'Relatórios e auditoria', itens: [
        'Na tela Relatórios, grupo Patrimônio: inventário geral de bens, bens por pessoa (com espaço para assinatura), mapa de depreciação numa data, movimentações, ocorrências e sinistros, relatório de inventário, ficha completa do bem e baixas.',
        'Veem o grupo: super_admin, coordenação, financeiro, o gestor patrimonial e quem tem o acesso "Patrimônio". Os valores só aparecem para quem pode ver valor.',
        'A Auditoria IA tem um agente do patrimônio (achados começando por "Patrimônio:"): equipamento pago sem bens incorporados, termo sem aceite há mais de 7 dias, empréstimo vencido, ocorrência parada há 30 dias, baixa parada, bem sem inventário há 12 meses, inventário aberto há 30 dias, bem sem nota fiscal, bem sem início de uso há 90 dias e garantia vencendo.',
      ]},
    ]
  }},
  usuarios: { pt: {
    titulo: 'Usuários e acessos',
    intro: 'Quem entra na plataforma e o que cada pessoa abre. O perfil é o limite do que a pessoa pode fazer; o módulo liberado é a chave. Conta nova nasce sem nenhum módulo.',
    secoes: [
      { titulo: 'Sempre abertos', itens: [
        'Visão Geral, Minhas tarefas, o Manual e Meu perfil ficam abertos para todos.',
        'Responsável ou substituto de atividade abre Atividades, TDRs, Produtos e Remanejamento pelo vínculo, mesmo sem o módulo. Titular de cargo abre Remanejamento para assinar; fornecedor vinculado abre Produtos para enviar entregas.',
        'Super Admin tem todos os módulos e nunca é suspenso. A plataforma exige pelo menos dois super_admins ativos.',
      ]},
      { titulo: 'Liberar e retirar módulos (super_admin)', itens: [
        'Em Usuários, abra a pessoa e vá à aba Acessos. Marque o que ela precisa e salve; desmarque para retirar. A data de fim é opcional.',
        '"Aplicar o padrão do perfil" marca de uma vez o que o perfil permite. "do perfil" = está no padrão; "extra" = além dele.',
        'Contratos, Financeiro, Fornecedores, Viagens, Beneficiários, Patrimônio e Diagnóstico abrem e fecham também os dados no banco. Nos outros módulos, retirar fecha a página e o menu.',
        'Quem perde ou ganha um módulo é avisado no sino; quem tem prazo é avisado 7 dias antes de vencer.',
      ]},
      { titulo: 'Corrigir o e-mail (super_admin)', itens: [
        'Em Usuários, abra a pessoa, troque o E-mail na aba Dados e salve. A plataforma pede confirmação antes.',
        'O e-mail novo passa a valer para entrar e para os avisos, tudo junto. A senha continua a mesma.',
        'Se o e-mail já pertence a outra conta, nada é salvo.',
      ]},
      { titulo: 'Revisão dos acessos', itens: [
        'Os acessos que existiam em 26/11/2026 foram revisados: os de responsáveis de atividade e os do Diagnóstico dos entrevistadores ficaram confirmados; os demais ficaram "em revisão" por 15 dias.',
        'Para revisar: abra a pessoa, desmarque o que não serve, marque "Revisei: confirmar os acessos marcados" e salve. O que não for confirmado no prazo sai sozinho.',
        'O número "Acessos em revisão" no topo mostra só quem falta revisar.',
      ]},
      { titulo: 'Pedidos de acesso', itens: [
        'Quem abre um módulo que não tem cai na página "Acesso aos módulos" e pode pedir o acesso, com uma justificativa opcional.',
        'O super_admin vê os pedidos em Usuários › Pedidos de acesso, libera (com prazo, se quiser) ou recusa (com parecer, se quiser).',
      ]},
      { titulo: 'Entrada suspensa por falta de uso', itens: [
        'Quem fica 15 dias sem entrar (na mesa ou no app de campo com internet) tem a entrada suspensa. No 12º dia a pessoa recebe um e-mail de aviso.',
        'A suspensão não apaga nada: dados e acessos ficam guardados. Na tela de entrada, a pessoa clica em "Pedir para voltar a entrar", escreve o motivo e confirma o pedido pelo link que chega no e-mail dela.',
        'O super_admin libera em Usuários (Pedidos de acesso, ou filtro "Suspensos por inatividade", botão "Liberar entrada"). Liberada, a pessoa tem 3 dias para entrar e recebe um e-mail com um link para criar senha nova, se precisar.',
        'Responsável de atividade e titular de cargo da assinatura não são suspensos: recebem o aviso, e a Auditoria aponta quem está há 15 dias sem entrar.',
        'Quem trabalha só no app de campo do Diagnóstico precisa sincronizar com internet ao menos a cada 15 dias; as fichas guardadas no aparelho não se perdem.',
      ]},
      { titulo: 'Conta desativada', itens: [
        'Conta desativada só volta com a aprovação do super_admin. A pessoa usa o mesmo "Pedir para voltar a entrar" da tela de entrada; o pedido aparece em Usuários › Pedidos de acesso como "Reativar a conta".',
        'Reativada (pelo pedido ou pelo botão em Usuários), a conta volta com os módulos que tinha em revisão por 15 dias: confirme o que ainda é preciso, senão eles saem.',
      ]},
      { titulo: 'Esqueceu a senha', itens: [
        'Na tela de entrada, "Esqueceu a senha?" envia ao e-mail da conta um link para a própria pessoa criar a senha nova. O link vale por 24 horas e só uma vez; um pedido novo anula o anterior.',
        'A senha nova precisa ter 8 ou mais caracteres, um número, uma maiúscula e uma minúscula, e não pode ser uma senha que a pessoa já usou. Depois da troca, as outras sessões abertas são encerradas e chega um e-mail avisando.',
        'A senha nunca vai por e-mail. Para conta suspensa, o pedido vira "voltar a entrar"; para conta desativada, nenhum e-mail sai.',
        'Quem não tem acesso ao próprio e-mail continua podendo receber uma senha temporária do super_admin (aba Senha da pessoa em Usuários).',
      ]},
      { titulo: 'Relatório', itens: [
        '"Quem acessa o quê" (topo de Usuários) gera o A4 de cada pessoa com perfil, situação, último acesso e módulos, e baixa a planilha com uma linha por pessoa e módulo.',
        'A Auditoria IA aponta revisão pendente, acesso que caiu sem revisão, liberação vencida, conta suspensa há mais de 60 dias, pedido parado e e-mail de acesso que não saiu.',
      ]},
    ]
  }},
});

const AJUDA_LABELS = {
  pt: { titulo: 'Ajuda', buscar: 'Buscar nesta página...', semResultado: 'Nenhum resultado para', verManual: 'Ver manual completo', fechar: 'Fechar' },
  en: { titulo: 'Help',  buscar: 'Search this page...', semResultado: 'No results for', verManual: 'View full manual', fechar: 'Close' },
  es: { titulo: 'Ayuda', buscar: 'Buscar en esta página...', semResultado: 'Sin resultados para', verManual: 'Ver manual completo', fechar: 'Cerrar' },
};

function _ajudaIdioma() {
  return localStorage.getItem('ajuda_idioma') || (typeof appState !== 'undefined' ? appState.idioma : 'pt') || 'pt';
}

// Texto do manual escapado e termo da busca destacado sem acento/maiúscula; só marca texto, nunca HTML.
function _ajudaEsc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function ajudaMarcar(texto, termo) {
  const t = String(texto ?? ''), n = _norm(termo).trim();
  if (!n) return _ajudaEsc(t);
  const base = _norm(t); let out = '', i = 0, k;
  // _norm preserva o comprimento quando só tira acentos combinados; se não preservar, não marca
  if (base.length !== t.length) return _ajudaEsc(t);
  while ((k = base.indexOf(n, i)) !== -1) { out += _ajudaEsc(t.slice(i, k)) + '<mark>' + _ajudaEsc(t.slice(k, k + n.length)) + '</mark>'; i = k + n.length; }
  return out + _ajudaEsc(t.slice(i));
}

function _norm(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function _injetarPainel() {
  if (document.getElementById('ajuda-painel-wrap')) return;

  const wrap = document.createElement('div');
  wrap.id = 'ajuda-painel-wrap';
  wrap.innerHTML = `
    <style>
      #ajuda-btn {
        position:fixed; bottom:24px; right:24px; z-index:1200;
        width:46px; height:46px; border-radius:50%;
        background:#009edb; border:none; cursor:pointer;
        display:flex; align-items:center; justify-content:center;
        box-shadow:0 4px 16px rgba(0,157,219,.45);
        transition:transform .15s, box-shadow .15s;
        font-size:20px; color:#fff; font-weight:700;
      }
      #ajuda-btn:hover { transform:scale(1.08); box-shadow:0 6px 20px rgba(0,157,219,.6); }
      #ajuda-painel {
        position:fixed; top:0; right:0; bottom:0; z-index:1199;
        width:360px; max-width:100vw;
        background:#fff; border-left:1px solid #e2e8f0;
        box-shadow:-4px 0 24px rgba(0,0,0,.12);
        display:flex; flex-direction:column;
        transform:translateX(100%); transition:transform .28s cubic-bezier(.4,0,.2,1);
        font-family:var(--font-sans, system-ui, sans-serif);
      }
      #ajuda-painel.aberto { transform:translateX(0); }
      #ajuda-painel-header {
        display:flex; align-items:center; gap:8px;
        padding:14px 16px; border-bottom:1px solid #e2e8f0;
        background:#f8fafc; flex-shrink:0;
      }
      #ajuda-painel-titulo { font-size:14px; font-weight:700; color:#1e293b; flex:1; }
      .ajuda-lang-btn {
        font-size:10px; font-weight:700; padding:2px 7px; border-radius:99px;
        border:1px solid #cbd5e1; background:#fff; cursor:pointer; color:#475569;
        transition:all .12s;
      }
      .ajuda-lang-btn.ativo { background:#009edb; color:#fff; border-color:#009edb; }
      #ajuda-fechar-btn {
        width:26px; height:26px; border-radius:50%; border:none;
        background:#f1f5f9; cursor:pointer; font-size:14px; color:#475569;
        display:flex; align-items:center; justify-content:center; flex-shrink:0;
        transition:background .12s;
      }
      #ajuda-fechar-btn:hover { background:#e2e8f0; }
      #ajuda-busca-wrap { padding:10px 14px; border-bottom:1px solid #e2e8f0; flex-shrink:0; }
      #ajuda-busca {
        width:100%; box-sizing:border-box; padding:7px 10px;
        border:1px solid #cbd5e1; border-radius:8px; font-size:12px;
        outline:none; color:#1e293b; font-family:inherit;
        transition:border .15s;
      }
      #ajuda-busca:focus { border-color:#009edb; }
      #ajuda-corpo { flex:1; overflow-y:auto; padding:14px; }
      #ajuda-intro { font-size:12px; color:#475569; line-height:1.6; margin-bottom:12px; }
      .ajuda-secao { margin-bottom:6px; border:1px solid #e2e8f0; border-radius:8px; overflow:hidden; }
      .ajuda-secao-titulo {
        display:flex; align-items:center; justify-content:space-between;
        padding:9px 12px; cursor:pointer; background:#f8fafc;
        font-size:12px; font-weight:600; color:#334155;
        user-select:none; border:none; width:100%; text-align:left;
        font-family:inherit; transition:background .12s;
      }
      .ajuda-secao-titulo:hover { background:#f1f5f9; }
      .ajuda-secao-chevron { font-size:9px; color:#94a3b8; transition:transform .2s; }
      .ajuda-secao-chevron.aberto { transform:rotate(90deg); }
      .ajuda-secao-corpo { overflow:hidden; transition:max-height .22s ease; }
      .ajuda-secao-corpo ul { margin:0; padding:8px 12px 8px 24px; }
      .ajuda-secao-corpo li { font-size:11.5px; color:#475569; line-height:1.6; margin-bottom:3px; }
      .ajuda-secao-corpo li mark { background:#fef08a; color:#1e293b; border-radius:2px; padding:0 1px; }
      #ajuda-sem-resultado { display:none; padding:16px; text-align:center; font-size:12px; color:#94a3b8; }
      #ajuda-painel-footer {
        padding:12px 14px; border-top:1px solid #e2e8f0; flex-shrink:0; background:#f8fafc;
      }
      #ajuda-link-manual {
        display:flex; align-items:center; gap:6px; font-size:12px;
        color:#009edb; text-decoration:none; font-weight:600;
        transition:color .12s;
      }
      #ajuda-link-manual:hover { color:#0077aa; }
      @media (max-width:480px) { #ajuda-painel { width:100vw; } }
    </style>

    <button id="ajuda-btn" onclick="ajudaToggle()" title="Ajuda">?</button>

    <div id="ajuda-painel">
      <div id="ajuda-painel-header">
        <span id="ajuda-painel-titulo">Ajuda</span>
        <button class="ajuda-lang-btn" data-lang="pt" onclick="ajudaTrocarIdioma('pt')">PT</button>
        <button class="ajuda-lang-btn" data-lang="en" onclick="ajudaTrocarIdioma('en')">EN</button>
        <button class="ajuda-lang-btn" data-lang="es" onclick="ajudaTrocarIdioma('es')">ES</button>
        <button id="ajuda-fechar-btn" onclick="ajudaFechar()" title="Fechar">✕</button>
      </div>
      <div id="ajuda-busca-wrap">
        <input id="ajuda-busca" type="text" autocomplete="off" oninput="ajudaBuscar(this.value)">
      </div>
      <div id="ajuda-corpo">
        <p id="ajuda-intro"></p>
        <div id="ajuda-secoes"></div>
        <div id="ajuda-sem-resultado"></div>
      </div>
      <div id="ajuda-painel-footer">
        <a id="ajuda-link-manual" href="../pages/ajuda.html">📖 <span id="ajuda-link-txt">Ver manual completo</span> →</a>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  // Fechar ao clicar fora
  document.addEventListener('click', e => {
    const painel = document.getElementById('ajuda-painel');
    const btn = document.getElementById('ajuda-btn');
    if (painel?.classList.contains('aberto') && !painel.contains(e.target) && !btn.contains(e.target)) {
      ajudaFechar();
    }
  });

  ajudaRenderPainel();
}

function ajudaRenderPainel() {
  const lang = _ajudaIdioma();
  const navId = window.AJUDA_NAV_ID || 'dashboard';
  const modulo = AJUDA[navId]?.[lang] || AJUDA[navId]?.pt || AJUDA.dashboard.pt;
  const labels = AJUDA_LABELS[lang] || AJUDA_LABELS.pt;

  const titulo = document.getElementById('ajuda-painel-titulo');
  if (titulo) titulo.textContent = labels.titulo;

  const busca = document.getElementById('ajuda-busca');
  if (busca) { busca.placeholder = labels.buscar; busca.value = ''; }

  const linkTxt = document.getElementById('ajuda-link-txt');
  if (linkTxt) linkTxt.textContent = labels.verManual;

  // Link relativo correto dependendo de onde estamos
  const linkManual = document.getElementById('ajuda-link-manual');
  if (linkManual) {
    const path = window.location.pathname;
    linkManual.href = (path.includes('/pages/') ? 'ajuda.html' : 'pages/ajuda.html') + (AJUDA[navId] ? '?guia=' + encodeURIComponent(navId) : '');
  }

  // Lang buttons
  document.querySelectorAll('.ajuda-lang-btn').forEach(b => {
    b.classList.toggle('ativo', b.dataset.lang === lang);
  });

  const intro = document.getElementById('ajuda-intro');
  if (intro) intro.textContent = modulo.intro || '';

  _ajudaRenderSecoes(modulo.secoes || [], '');
}

function _ajudaRenderSecoes(secoes, termo) {
  const wrap = document.getElementById('ajuda-secoes');
  const semResultado = document.getElementById('ajuda-sem-resultado');
  const lang = _ajudaIdioma();
  const labels = AJUDA_LABELS[lang] || AJUDA_LABELS.pt;

  if (!wrap) return;

  const normTermo = _norm(termo);
  let totalVisiveis = 0;

  wrap.innerHTML = secoes.map((sec, si) => {
    const itensFiltrados = sec.itens.filter(item =>
      !normTermo || _norm(item).includes(normTermo)
    );
    if (!itensFiltrados.length && normTermo) return '';
    totalVisiveis += itensFiltrados.length;

    const aberto = si === 0 || normTermo;
    const itensHtml = itensFiltrados.map(item => `<li>${ajudaMarcar(item, termo)}</li>`).join('');

    return `
      <div class="ajuda-secao">
        <button class="ajuda-secao-titulo" onclick="ajudaToggleSecao(this)">
          ${sec.titulo}
          <span class="ajuda-secao-chevron ${aberto ? 'aberto' : ''}">▶</span>
        </button>
        <div class="ajuda-secao-corpo" style="max-height:${aberto ? '600px' : '0px'}">
          <ul>${itensHtml}</ul>
        </div>
      </div>`;
  }).join('');

  if (semResultado) {
    if (normTermo && totalVisiveis === 0) {
      semResultado.style.display = 'block';
      semResultado.textContent = `${labels.semResultado} "${termo}"`;
    } else {
      semResultado.style.display = 'none';
    }
  }
}

let _ajudaBuscaTimer;
function ajudaBuscar(termo) {
  clearTimeout(_ajudaBuscaTimer);
  _ajudaBuscaTimer = setTimeout(() => {
    const lang = _ajudaIdioma();
    const navId = window.AJUDA_NAV_ID || 'dashboard';
    const modulo = AJUDA[navId]?.[lang] || AJUDA[navId]?.pt || AJUDA.dashboard.pt;
    _ajudaRenderSecoes(modulo.secoes || [], termo);
  }, 200);
}

function ajudaToggleSecao(btn) {
  const corpo = btn.nextElementSibling;
  const chevron = btn.querySelector('.ajuda-secao-chevron');
  const aberto = corpo.style.maxHeight !== '0px';
  corpo.style.maxHeight = aberto ? '0px' : '600px';
  chevron.classList.toggle('aberto', !aberto);
}

let _ajudaAberto = false;
function ajudaToggle() {
  _ajudaAberto ? ajudaFechar() : ajudaAbrir();
}

function ajudaAbrir() {
  _ajudaAberto = true;
  document.getElementById('ajuda-painel')?.classList.add('aberto');
  ajudaRenderPainel();
}

function ajudaFechar() {
  _ajudaAberto = false;
  document.getElementById('ajuda-painel')?.classList.remove('aberto');
}

function ajudaTrocarIdioma(lang) {
  localStorage.setItem('ajuda_idioma', lang);
  ajudaRenderPainel();
}

// Inicializar após DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
  _injetarPainel();
});
