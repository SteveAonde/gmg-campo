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
  SECOES: [
    {
      id: 'geral', titulo: 'GMG', campos: [
        { k: 'gmg_potencia_kva', l: 'Potência (kVA)', t: 'number', req: true, base: 'potencia' },
        { k: 'gmg_fabricante', l: 'Fabricante do GMG', t: 'text', req: true },
        { k: 'gmg_modelo', l: 'Modelo do GMG', t: 'text' },
        { k: 'gmg_serie', l: 'Nº de série do GMG', t: 'text', req: true },
        { k: 'gmg_tipo', l: 'Tipo de instalação', t: 'select', req: true, op: ['Aberto', 'Carenado / silenciado', 'Contêiner', 'Sala de GMG', 'Rebocável', 'Outro'] },
        { k: 'gmg_ano', l: 'Ano de fabricação', t: 'number' },
        { k: 'gmg_patrimonio', l: 'Nº patrimônio / TAG', t: 'text' },
        { k: 'gmg_horimetro', l: 'Horímetro (h)', t: 'number' },
        { k: 'gmg_operacional', l: 'Operacional', t: 'select', req: true, op: ['Sim', 'Não', 'Não testado'] },
        { k: 'gmg_estado', l: 'Estado geral', t: 'select', req: true, op: ['Bom', 'Regular', 'Ruim', 'Inoperante'] },
      ]
    },
    {
      id: 'motor', titulo: 'Motor', campos: [
        { k: 'mot_fabricante', l: 'Fabricante', t: 'text', req: true, base: 'mot_fab' },
        { k: 'mot_modelo', l: 'Modelo', t: 'text', req: true, base: 'mot_modelo' },
        { k: 'mot_serie', l: 'Nº de série', t: 'text', req: true, base: 'mot_serie' },
        { k: 'mot_potencia_cv', l: 'Potência (cv)', t: 'number' },
        { k: 'mot_combustivel', l: 'Combustível', t: 'select', req: true, op: ['Diesel', 'Gás natural', 'GLP', 'Gasolina', 'Outro'] },
        { k: 'mot_cilindros', l: 'Nº de cilindros', t: 'number' },
        { k: 'mot_refrigeracao', l: 'Refrigeração', t: 'select', op: ['Água (radiador)', 'Ar'] },
        { k: 'mot_vazamento', l: 'Vazamento de óleo/água', t: 'select', op: ['Não', 'Sim'] },
      ]
    },
    {
      id: 'usca', titulo: 'USCA (Unidade de Supervisão)', campos: [
        { k: 'usca_existe', l: 'Possui USCA', t: 'select', req: true, op: ['Sim', 'Não'] },
        { k: 'usca_fabricante', l: 'Fabricante', t: 'text', base: 'usca_fab' },
        { k: 'usca_modelo', l: 'Modelo', t: 'text', base: 'usca_modelo' },
        { k: 'usca_tipo', l: 'Tipo', t: 'select', base: 'usca_tipo', op: ['Automática', 'Automática / manual', 'Singelo (manual)', 'Digital / microprocessada', 'Analógica / eletromecânica', 'Retrofit', 'Outro'] },
        { k: 'usca_serie', l: 'Nº de série', t: 'text' },
        { k: 'usca_modo', l: 'Modo de operação', t: 'select', op: ['Automático', 'Manual', 'Desligado / bloqueado'] },
        { k: 'usca_comunicacao', l: 'Comunicação', t: 'select', op: ['Nenhuma', 'RS-485 / Modbus', 'Ethernet', 'GPRS / 4G', 'Outra'] },
        { k: 'usca_telemetria', l: 'Telemetria ativa', t: 'select', op: ['Sim', 'Não', 'Não sei'] },
        { k: 'usca_alarmes', l: 'Alarmes ativos', t: 'textarea' },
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

  // Categorias de foto (cada uma aceita várias fotos).
  // req = obrigatória para finalizar; dispensa = não obrigatória quando o campo tem o valor indicado
  FOTOS: [
    { k: 'visao_geral', l: 'GMG – visão geral', req: true },
    { k: 'placa_gmg', l: 'Placa de identificação do GMG', req: true },
    { k: 'usca', l: 'USCA (painel completo)', req: true, dispensa: { k: 'usca_existe', v: 'Não' } },
    { k: 'tanque', l: 'Tanque de combustível', req: true },
    { k: 'placa_motor', l: 'Placa do motor' },
    { k: 'motor', l: 'Motor' },
    { k: 'usca_tela', l: 'USCA – tela / alarmes' },
    { k: 'nivel_tanque', l: 'Indicador de nível do tanque' },
    { k: 'placa_alternador', l: 'Placa do alternador' },
    { k: 'horimetro', l: 'Horímetro' },
    { k: 'baterias', l: 'Baterias' },
    { k: 'qta', l: 'QTA' },
    { k: 'fachada', l: 'Fachada / acesso da estação' },
    { k: 'outras', l: 'Outras (avarias, vazamentos etc.)' },
  ],
};
