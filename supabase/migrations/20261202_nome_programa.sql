-- Nome do programa no lugar de "DIMA" (pedido do dono, 02/12/2026).
-- "DIMA" é só o nome interno do repositório; e-mails, telas e relatórios usam o nome do programa.
-- Texto alternativo da logo do projeto (aparece no e-mail quando a imagem não carrega) e o nome
-- do projeto em Dados do sistema, só se ainda falarem em DIMA. Nada mais muda.
update public.configuracoes_sistema
   set logo_projeto = jsonb_set(logo_projeto, '{alt}',
         to_jsonb('Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá'::text))
 where projeto_id = 'default'
   and logo_projeto ? 'alt'
   and logo_projeto->>'alt' ilike '%DIMA%';

update public.configuracoes_sistema
   set projeto_nome = 'Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá'
 where projeto_id = 'default'
   and projeto_nome ilike '%DIMA%';
