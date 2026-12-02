// Nome do programa nos e-mails — FONTE ÚNICA nas Edge Functions.
// O mesmo nome está em configuracoes_sistema.projeto_nome (Dados do sistema), usado pelos relatórios A4.
// "DIMA" é só o nome interno do repositório: nunca escrever "Projeto DIMA"/"Plataforma DIMA" em texto que sai para fora.
export const PROGRAMA = 'Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá'
// Remetente e assunto (o nome completo é cortado na caixa de entrada do celular)
export const PROGRAMA_CURTO = 'Programa Resiliência APAs'
export const PREFIXO = 'Resiliência APAs'            // assunto: "[Resiliência APAs] …"
export const PLATAFORMA = 'plataforma de gestão do Programa'
export const REMETENTE = `"${PROGRAMA_CURTO} – UNESCO/SEMA-AC" <fundobrasilonuacre@gmail.com>`
// Assinatura dos e-mails em texto
export const ASSINATURA = `\n\nAtenciosamente,\nEquipe de Gestão\n${PROGRAMA}\nUNESCO / SEMA-AC\nfundobrasilonuacre@gmail.com`
