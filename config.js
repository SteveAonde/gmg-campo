// =====================================================================
//  CONFIGURAÇÃO DO APP – edite aqui
// =====================================================================
window.APP_CONFIG = {
  // URL do Web App do Google Apps Script (termina em /exec)
  API_URL: 'https://script.google.com/macros/s/AKfycbyPqe2-0icdunfHQOiOz-e8iao1fwBf-1btInJngh16O9ggbku5v7SdGNS7pD2bk4FU/exec',

  // Formato do ID da estação: UF-LOC-EST (ex.: MG-PCS-MOR)
  PADRAO_ESTACAO: /^[A-Z]{2}-[A-Z0-9]{2,5}-[A-Z0-9]{2,5}$/,

  // Fotos: lado maior em pixels e qualidade JPEG (0 a 1)
  FOTO_MAX_PX: 1600,
  FOTO_QUALIDADE: 0.82,

  // Suporte ao App (aparece na tela inicial e no login; o botão abre o WhatsApp)
  SUPORTE: { nome: 'Zanetti', telefone: '(35) 98868-4072', whatsapp: '5535988684072',
    mensagem: 'Olá Zanetti, preciso de suporte no App GMG Campo.' },

  // Alerta quando o GPS estiver a mais de X km da coordenada cadastrada da estação
  DISTANCIA_ALERTA_KM: 1,

  // ---------------------------------------------------------------
  //  CAMPOS DO FORMULÁRIO
  //  k = chave interna (não mude depois de começar a coletar)
  //  l = rótulo (vira o nome da coluna na planilha: "Seção – Rótulo")
  //  t = text | number | select | textarea | month
  //  req = obrigatório
  //  base = dado já existente na aba GMG_BASE, mostrado para o técnico conferir
  // ---------------------------------------------------------------
  // ---------------------------------------------------------------
  //  CONFERÊNCIA: dados da aba GMG_BASE apresentados ao técnico, em ordem,
  //  para confirmar, corrigir ou marcar como não identificado.
  //  base = chave enviada pelo servidor (coluna da GMG_BASE)
  // ---------------------------------------------------------------
  CONFERIR: [
    { k: 'potencia', base: 'potencia', l: 'Potência (kVA)', t: 'number' },
    { k: 'usca_fab', base: 'usca_fab', l: 'Fabricante USCA' },
    { k: 'usca_modelo', base: 'usca_modelo', l: 'Modelo USCA / GMG' },
    { k: 'usca_tipo', base: 'usca_tipo', l: 'Tipo USCA', lista: true },   // lista = opções tiradas da coluna da planilha
    { k: 'mot_fab', base: 'mot_fab', l: 'Fabricante motor', sug: ['MWM', 'CUMMINS', 'PERKINS', 'IVECO', 'SCANIA', 'TOYAMA', 'NAGANO', 'FORD'] },
    { k: 'mot_modelo', base: 'mot_modelo', l: 'Modelo motor' },
    { k: 'mot_serie', base: 'mot_serie', l: 'Nº série motor' },
  ],

  // Campos livres adicionais (opcionais)
  SECOES: [
    {
      id: 'sit', titulo: 'Situação do GMG', topo: true, campos: [
        { k: 'gmg_situacao', l: 'GMG no local', t: 'select', req: true, op: ['Sim', 'Não (retirado Oi)', 'Não (furtado/vandalizado)', 'Local sem acesso / acesso restrito (descrever na observação)'] },
      ]
    },
    { id: 'obs', titulo: 'Observações', campos: [{ k: 'observacoes', l: 'Observações gerais', t: 'textarea' }] },
  ],

  // Grupos de fotos: cada grupo vira uma subpasta dentro de UF/UF-LOC-EST no Drive
  GRUPOS_FOTO: [
    { k: 'gmg', l: 'GMG', pasta: 'GMG',
      dica: 'São importantes as fotos do GMG geral, da placa de identificação, da placa do motor, do tanque, da USCA e outras.' },
    { k: 'outros', l: 'Outros equipamentos', pasta: 'Outros equipamentos',
      dica: 'Fotos de outros equipamentos que ainda precisam ser retirados: bastidores, baterias, fontes, cabeação, esteiramento, área externa, torres etc.' },
  ],

  // Categorias de foto (cada uma aceita várias fotos; nenhuma é obrigatória).
  // grupo = grupo/pasta da foto · lSem = texto quando não há mais GMG no local
  // alias = nomes antigos da categoria (para reconhecer fotos já enviadas)
  FOTOS: [
    { k: 'visao_geral', grupo: 'gmg', l: 'GMG – visão geral', lSem: 'Local onde ficava o GMG / carcaça que sobrou', lAcesso: 'Fachada / acesso da estação' },
    { k: 'placa_gmg', grupo: 'gmg', l: 'Placa de identificação do GMG' },
    { k: 'placa_motor', grupo: 'gmg', l: 'Placa do motor' },
    { k: 'tanque', grupo: 'gmg', l: 'Tanque de combustível (se ainda existir)', alias: ['Tanque de combustível'] },
    { k: 'usca', grupo: 'gmg', l: 'USCA – painel completo (se ainda existir)', alias: ['USCA (painel completo)'] },
    { k: 'outras', grupo: 'gmg', l: 'Outras do GMG', alias: ['Outras (fotos relevantes: avarias, vazamentos, placas etc.)'] },
    { k: 'outros_equip', grupo: 'outros', l: 'Outros equipamentos a retirar' },
  ],
};
