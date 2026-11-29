-- ROPA TRAT-013: a conferência de gênero passa a registrar pessoas por cor ou raça (só totais) e a IA pode ler
-- documentos da entrega com cor/raça de participantes (dado sensível, art. 11) — sem deduzir pelo nome ou pela foto.
update public.lgpd_tratamentos set
  finalidade = 'Conferir, antes do pagamento, a contribuição de cada produto entregue para a Matriz de Resultados e o marcador de gênero, com o número de pessoas alcançadas por sexo e por cor ou raça, para a prestação de contas do projeto (inclusive o ODS 18 — igualdade étnico-racial). A IA lê os arquivos da entrega e sugere; a conferente decide.',
  base_legal_detalhe = 'Art. 7º, III (execução de políticas públicas — monitoramento dos resultados do Projeto 218BRA2001), art. 11, II, b (dado sensível de cor ou raça que possa constar dos arquivos da entrega, para a execução de política pública) e art. 46 (segurança). Não usa consentimento.',
  categorias_dados = array['identificação de quem conferiu (por id), data e hora',
        'número de pessoas alcançadas por sexo e por cor ou raça (só totais, sem identificar ninguém)',
        'texto dos arquivos da entrega enviado à IA (pode conter nomes de participantes e, em listas de presença, a cor ou raça de cada um)',
        'sugestão da IA e se foi usada'],
  dado_sensivel = true,
  compartilhamento = 'Anthropic recebe o texto dos arquivos da entrega com CPF, CNPJ, e-mail e telefone retirados antes do envio; nomes de participantes e a coluna de cor ou raça de listas de presença podem seguir no texto. A IA é instruída a nunca deduzir o sexo nem a cor ou raça pelo nome ou pela foto e a devolver só totais. O registro da conferência fica no banco (só totais), visível à coordenação e às conferentes.'
where codigo = 'TRAT-013';
