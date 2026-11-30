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
  // ---------------------------------------------------------------
  SECOES: [
    {
      id: 'geral', titulo: 'GMG', campos: [
        { k: 'gmg_tipo', l: 'Tipo', t: 'select', req: true, op: ['Aberto', 'Carenado / silenciado', 'Contêiner', 'Rebocável', 'Outro'] },
        { k: 'gmg_fabricante', l: 'Fabricante', t: 'text', req: true },
        { k: 'gmg_modelo', l: 'Modelo', t: 'text', req: true },
        { k: 'gmg_serie', l: 'Nº de série', t: 'text', req: true },
        { k: 'gmg_potencia_kva', l: 'Potência (kVA)', t: 'number', req: true },
        { k: 'gmg_ano', l: 'Ano de fabricação', t: 'number' },
        { k: 'gmg_patrimonio', l: 'Nº patrimônio / TAG', t: 'text' },
        { k: 'gmg_horimetro', l: 'Horímetro (h)', t: 'number' },
        { k: 'gmg_operacional', l: 'Operacional', t: 'select', req: true, op: ['Sim', 'Não', 'Não testado'] },
        { k: 'gmg_estado', l: 'Estado geral', t: 'select', req: true, op: ['Bom', 'Regular', 'Ruim', 'Inoperante'] },
      ]
    },
    {
      id: 'motor', titulo: 'Motor', campos: [
        { k: 'mot_fabricante', l: 'Fabricante', t: 'text', req: true },
        { k: 'mot_modelo', l: 'Modelo', t: 'text', req: true },
        { k: 'mot_serie', l: 'Nº de série', t: 'text', req: true },
        { k: 'mot_potencia_cv', l: 'Potência (cv)', t: 'number' },
        { k: 'mot_combustivel', l: 'Combustível', t: 'select', req: true, op: ['Diesel', 'Gás natural', 'GLP', 'Gasolina', 'Outro'] },
        { k: 'mot_cilindros', l: 'Nº de cilindros', t: 'number' },
        { k: 'mot_refrigeracao', l: 'Refrigeração', t: 'select', op: ['Água (radiador)', 'Ar'] },
        { k: 'mot_vazamento', l: 'Vazamento de óleo/água', t: 'select', op: ['Não', 'Sim'] },
      ]
    },
    {
      id: 'alternador', titulo: 'Alternador', campos: [
        { k: 'alt_fabricante', l: 'Fabricante', t: 'text' },
        { k: 'alt_modelo', l: 'Modelo', t: 'text' },
        { k: 'alt_serie', l: 'Nº de série', t: 'text' },
        { k: 'alt_potencia_kva', l: 'Potência (kVA)', t: 'number' },
        { k: 'alt_tensao', l: 'Tensão (V)', t: 'select', op: ['220/127', '380/220', '440/254', '480/277', 'Outra'] },
        { k: 'alt_fases', l: 'Fases', t: 'select', op: ['Trifásico', 'Monofásico'] },
      ]
    },
    {
      id: 'tanque', titulo: 'Tanque de combustível', campos: [
        { k: 'tq_tipo', l: 'Tipo', t: 'select', req: true, op: ['Na base do GMG', 'Externo aéreo', 'Externo enterrado', 'Outro'] },
        { k: 'tq_capacidade_l', l: 'Capacidade (L)', t: 'number', req: true },
        { k: 'tq_nivel_pct', l: 'Nível atual (%)', t: 'number', req: true },
        { k: 'tq_material', l: 'Material', t: 'select', op: ['Aço', 'Polietileno', 'Fibra', 'Outro'] },
        { k: 'tq_medidor', l: 'Indicador de nível', t: 'select', op: ['Sim, funcionando', 'Sim, com defeito', 'Não possui'] },
        { k: 'tq_bacia', l: 'Bacia de contenção', t: 'select', op: ['Sim', 'Não', 'Não se aplica'] },
        { k: 'tq_vazamento', l: 'Vazamento', t: 'select', op: ['Não', 'Sim'] },
      ]
    },
    {
      id: 'usca', titulo: 'USCA (Unidade de Supervisão)', campos: [
        { k: 'usca_existe', l: 'Possui USCA', t: 'select', req: true, op: ['Sim', 'Não'] },
        { k: 'usca_fabricante', l: 'Fabricante', t: 'text' },
        { k: 'usca_modelo', l: 'Modelo', t: 'text' },
        { k: 'usca_serie', l: 'Nº de série', t: 'text' },
        { k: 'usca_modo', l: 'Modo de operação', t: 'select', op: ['Automático', 'Manual', 'Desligado / bloqueado'] },
        { k: 'usca_comunicacao', l: 'Comunicação', t: 'select', op: ['Nenhuma', 'RS-485 / Modbus', 'Ethernet', 'GPRS / 4G', 'Outra'] },
        { k: 'usca_telemetria', l: 'Telemetria ativa', t: 'select', op: ['Sim', 'Não', 'Não sei'] },
        { k: 'usca_alarmes', l: 'Alarmes ativos', t: 'textarea' },
      ]
    },
    {
      id: 'comp', titulo: 'Baterias e QTA', campos: [
        { k: 'bat_qtd', l: 'Qtd. de baterias', t: 'number' },
        { k: 'bat_tensao', l: 'Tensão do banco', t: 'select', op: ['12 V', '24 V'] },
        { k: 'bat_fabricacao', l: 'Data de fabricação', t: 'month' },
        { k: 'bat_carregador', l: 'Carregador de bateria', t: 'select', op: ['Sim, funcionando', 'Sim, com defeito', 'Não possui'] },
        { k: 'qta_existe', l: 'Possui QTA', t: 'select', op: ['Sim', 'Não'] },
        { k: 'qta_fabricante', l: 'QTA – fabricante', t: 'text' },
        { k: 'qta_corrente_a', l: 'QTA – corrente (A)', t: 'number' },
      ]
    },
    {
      id: 'obs', titulo: 'Observações', campos: [
        { k: 'observacoes', l: 'Observações gerais', t: 'textarea' },
      ]
    },
  ],

  // Categorias de foto (cada uma aceita várias fotos)
  FOTOS: [
    { k: 'visao_geral', l: 'Visão geral do GMG', req: true },
    { k: 'placa_gmg', l: 'Placa de identificação do GMG', req: true },
    { k: 'motor', l: 'Motor', req: true },
    { k: 'placa_motor', l: 'Placa do motor', req: true },
    { k: 'placa_alternador', l: 'Placa do alternador' },
    { k: 'tanque', l: 'Tanque de combustível', req: true },
    { k: 'nivel_tanque', l: 'Indicador de nível do tanque' },
    { k: 'usca', l: 'USCA', req: true },
    { k: 'horimetro', l: 'Horímetro' },
    { k: 'baterias', l: 'Baterias' },
    { k: 'qta', l: 'QTA' },
    { k: 'fachada', l: 'Fachada / acesso da estação' },
    { k: 'outras', l: 'Outras' },
  ],
};
