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
    { k: 'usca_tipo', base: 'usca_tipo', l: 'Tipo USCA', sug: ['Automática', 'Automática / manual', 'Singelo (manual)', 'Digital / microprocessada', 'Analógica / eletromecânica', 'Retrofit'] },
    { k: 'mot_fab', base: 'mot_fab', l: 'Fabricante motor', sug: ['MWM', 'CUMMINS', 'PERKINS', 'IVECO', 'SCANIA', 'TOYAMA', 'NAGANO', 'FORD'] },
    { k: 'mot_modelo', base: 'mot_modelo', l: 'Modelo motor' },
    { k: 'mot_serie', base: 'mot_serie', l: 'Nº série motor' },
  ],

  // Campos livres adicionais (opcionais)
  SECOES: [
    {
      id: 'sit', titulo: 'Situação do GMG', topo: true, campos: [
        { k: 'gmg_situacao', l: 'GMG no local', t: 'select', req: true, op: ['Sim, GMG presente', 'Não – GMG removido (só o local)', 'Só a carcaça / sucata'] },
      ]
    },
    { id: 'obs', titulo: 'Observações', campos: [{ k: 'observacoes', l: 'Observações gerais', t: 'textarea' }] },
  ],

  // Categorias de foto (cada uma aceita várias fotos).
  // req = obrigatória para finalizar
  // soPresente = obrigatória só quando o GMG está presente no local
  // lSem = texto usado quando não há mais GMG no local
  FOTOS: [
    { k: 'visao_geral', l: 'GMG – visão geral', lSem: 'Local onde ficava o GMG / carcaça que sobrou', req: true },
    { k: 'placa_gmg', l: 'Placa de identificação do GMG', req: true, soPresente: true },
    { k: 'usca', l: 'USCA (painel completo)', req: true, soPresente: true },
    { k: 'tanque', l: 'Tanque de combustível', req: true, soPresente: true },
    { k: 'outras', l: 'Outras (fotos relevantes: avarias, vazamentos, placas etc.)' },
  ],
};
