/**
 * SaneaBIM — Tabelas e Parâmetros Normativos
 * Referências:
 *  - ABNT NBR 17076:2024 (Versão corrigida 06.05.2025) — Projeto de sistema de tratamento de esgoto de menor porte
 *  - ABNT NBR 7229:1993 — Projeto, construção e operação de sistemas de tanques sépticos (legado)
 *  - ABNT NBR 13969:1997 — Unidades de tratamento complementar e disposição final (legado)
 *  - ABNT NBR 8160:1999 — Instalações prediais de esgoto sanitário (Caixa de Gordura e Caixa de Inspeção)
 */
(function (root) {
  'use strict';

  const ETE = (root.ETE = root.ETE || {});

  // ---------------------------------------------------------------------------
  // TABELA 1 (NBR 17076:2024 p.17 e NBR 7229:1993 Tabela 1)
  // Contribuição diária de efluente (q / C), lodo fresco (Lf) e DBO estimada
  // ---------------------------------------------------------------------------
  const TABELA_CONTRIBUICOES = [
    // 1. Ocupantes permanentes
    {
      id: 'res_alto',
      nome: 'Residência — Padrão Alto',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 160,
      lf: 1.00,
      dbo: 50,
      m2PorUnidade: 15.0,
      descricaoDensidade: '1 pessoa a cada 15,0 m² (~5 pessoas/residência)',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'res_medio',
      nome: 'Residência — Padrão Médio',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 130,
      lf: 1.00,
      dbo: 45,
      m2PorUnidade: 15.0,
      descricaoDensidade: '1 pessoa a cada 15,0 m² (~5 pessoas/residência)',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'res_baixo',
      nome: 'Residência — Padrão Baixo',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 100,
      lf: 1.00,
      dbo: 40,
      m2PorUnidade: 10.0,
      descricaoDensidade: '1 pessoa a cada 10,0 m² (~5 pessoas/residência)',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'hotel_basico',
      nome: 'Hotel (exceto banheira, lavanderia e cozinha)',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 100,
      lf: 1.00,
      dbo: 30,
      m2PorUnidade: 15.0,
      descricaoDensidade: '1 hóspede a cada 15,0 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'hotel_coz_lav',
      nome: 'Hotel com cozinha e lavanderia (exceto banheira)',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 240,
      lf: 1.00,
      dbo: 54,
      m2PorUnidade: 15.0,
      descricaoDensidade: '1 hóspede a cada 15,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'hotel_completo',
      nome: 'Hotel com cozinha, lavanderia e banheira',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 360,
      lf: 1.00,
      dbo: 60,
      m2PorUnidade: 18.0,
      descricaoDensidade: '1 hóspede a cada 18,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'alojamento',
      nome: 'Alojamento Provisório',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 80,
      lf: 1.00,
      dbo: 30,
      m2PorUnidade: 4.0,
      descricaoDensidade: '1 pessoa a cada 4,0 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'orfanato_asilo',
      nome: 'Orfanato / Asilo',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 120,
      lf: 1.00,
      dbo: 45,
      m2PorUnidade: 10.0,
      descricaoDensidade: '1 residente a cada 10,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'escola_internato',
      nome: 'Escola (Internato)',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 150,
      lf: 1.00,
      dbo: 45,
      m2PorUnidade: 8.0,
      descricaoDensidade: '1 interno a cada 8,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'presidio',
      nome: 'Presídio',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 240,
      lf: 1.00,
      dbo: 50,
      m2PorUnidade: 6.0,
      descricaoDensidade: '1 interno a cada 6,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'quartel',
      nome: 'Quartel',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 120,
      lf: 1.00,
      dbo: 45,
      m2PorUnidade: 6.0,
      descricaoDensidade: '1 militar a cada 6,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'area_rural',
      nome: 'Área Rural (Residência)',
      categoria: 'Ocupantes Permanentes',
      unidade: 'Pessoa',
      q: 100,
      lf: 1.00,
      dbo: 40,
      m2PorUnidade: 15.0,
      descricaoDensidade: '1 pessoa a cada 15,0 m²',
      normas: ['NBR17076']
    },
    // 2. Ocupantes temporários
    {
      id: 'fabrica',
      nome: 'Fábrica em Geral',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 70,
      lf: 0.30,
      dbo: 25,
      m2PorUnidade: 10.0,
      descricaoDensidade: '1 trabalhador a cada 10,0 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'escritorio',
      nome: 'Escritório',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 50,
      lf: 0.20,
      dbo: 25,
      m2PorUnidade: 7.0,
      descricaoDensidade: '1 pessoa a cada 7,0 m² (NBR 9077)',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'edificio_comercial',
      nome: 'Edifício Público ou Comercial',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 50,
      lf: 0.20,
      dbo: 25,
      m2PorUnidade: 7.0,
      descricaoDensidade: '1 pessoa a cada 7,0 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'escola_meio_periodo',
      nome: 'Escola de Meio Período / Externato',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 50,
      lf: 0.20,
      dbo: 20,
      m2PorUnidade: 3.0,
      descricaoDensidade: '1 aluno a cada 3,0 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'escola_integral',
      nome: 'Escola de Período Integral',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 100,
      lf: 0.30,
      dbo: 35,
      m2PorUnidade: 3.0,
      descricaoDensidade: '1 aluno a cada 3,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'creche',
      nome: 'Creche',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 50,
      lf: 0.20,
      dbo: 20,
      m2PorUnidade: 3.0,
      descricaoDensidade: '1 criança/func. a cada 3,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'bar',
      nome: 'Bar',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 6,
      lf: 0.10,
      dbo: 6,
      m2PorUnidade: 1.5,
      descricaoDensidade: '1 cliente a cada 1,5 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'restaurante',
      nome: 'Restaurante e Similares',
      categoria: 'Ocupantes Temporários',
      unidade: 'Refeição',
      q: 25,
      lf: 0.10,
      dbo: 25,
      m2PorUnidade: 1.5,
      descricaoDensidade: '1 refeição a cada 1,5 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'cinema_igreja',
      nome: 'Cinema, Teatro, Templo, Igreja e Curta Permanência',
      categoria: 'Ocupantes Temporários',
      unidade: 'Lugar',
      q: 2,
      lf: 0.02,
      dbo: 1,
      m2PorUnidade: 1.5,
      descricaoDensidade: '1 lugar a cada 1,5 m²',
      normas: ['NBR17076', 'NBR7229']
    },
    {
      id: 'ambulatorio',
      nome: 'Ambulatório',
      categoria: 'Ocupantes Temporários',
      unidade: 'Pessoa',
      q: 25,
      lf: 0.20,
      dbo: 15,
      m2PorUnidade: 5.0,
      descricaoDensidade: '1 pessoa a cada 5,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'estacao_transporte',
      nome: 'Estação Ferroviária, Rodoviária e Metroviária',
      categoria: 'Ocupantes Temporários',
      unidade: 'Passageiro',
      q: 25,
      lf: 0.20,
      dbo: 15,
      m2PorUnidade: 3.0,
      descricaoDensidade: '1 passageiro a cada 3,0 m²',
      normas: ['NBR17076']
    },
    {
      id: 'sanitario_publico',
      nome: 'Sanitário Público',
      categoria: 'Ocupantes Temporários',
      unidade: 'Bacia sanitária',
      q: 480,
      lf: 4.00,
      dbo: 120,
      m2PorUnidade: 30.0,
      descricaoDensidade: '1 bacia sanitária a cada 30,0 m²',
      normas: ['NBR17076', 'NBR7229']
    }
  ];

  // ---------------------------------------------------------------------------
  // TABELA A.1 (NBR 17076:2024) / TABELA 2 (NBR 7229:1993)
  // Período de detenção (T) dos efluentes no Tanque Séptico
  // ---------------------------------------------------------------------------
  const TABELA_T_TANQUE = [
    { maxVazao: 1500, faixa: 'Até 1.500 L/dia', dias: 1.00, horas: 24 },
    { maxVazao: 3000, faixa: '1.501 a 3.000 L/dia', dias: 0.92, horas: 22 },
    { maxVazao: 4500, faixa: '3.001 a 4.500 L/dia', dias: 0.83, horas: 20 },
    { maxVazao: 6000, faixa: '4.501 a 6.000 L/dia', dias: 0.75, horas: 18 },
    { maxVazao: 7500, faixa: '6.001 a 7.500 L/dia', dias: 0.67, horas: 16 },
    { maxVazao: 9000, faixa: '7.501 a 9.000 L/dia', dias: 0.58, horas: 14 },
    { maxVazao: Infinity, faixa: 'Acima de 9.000 L/dia', dias: 0.50, horas: 12 }
  ];

  function obterTempoDetencaoTanque(vazaoDiariaL) {
    for (const row of TABELA_T_TANQUE) {
      if (vazaoDiariaL <= row.maxVazao) return row.dias;
    }
    return 0.50;
  }

  // ---------------------------------------------------------------------------
  // TABELA A.2 (NBR 17076:2024) / TABELA 3 (NBR 7229:1993)
  // Taxa de acumulação total de lodo (K) em dias
  // ---------------------------------------------------------------------------
  const TABELA_K_LODO = {
    1: { frio: 94, medio: 65, quente: 57 },
    2: { frio: 134, medio: 105, quente: 97 },
    3: { frio: 174, medio: 145, quente: 137 },
    4: { frio: 214, medio: 185, quente: 177 },
    5: { frio: 254, medio: 225, quente: 217 }
  };

  function obterFatorLodoK(temperaturaC, intervaloLimpezaAnos) {
    const anos = Math.max(1, Math.min(5, Math.round(intervaloLimpezaAnos)));
    const faixa = temperaturaC <= 10 ? 'frio' : temperaturaC <= 20 ? 'medio' : 'quente';
    return TABELA_K_LODO[anos][faixa];
  }

  // ---------------------------------------------------------------------------
  // TABELA A.3 (NBR 17076:2024) / TABELA 4 (NBR 7229:1993)
  // Profundidade útil mínima e máxima do Tanque Séptico
  // ---------------------------------------------------------------------------
  const TABELA_PROFUNDIDADE_TS = [
    { maxVolM3: 6.0, faixa: 'Até 6,00 m³', hMin: 1.20, hMax: 2.20 },
    { maxVolM3: 10.0, faixa: '6,01 a 10,00 m³', hMin: 1.50, hMax: 2.50 },
    { maxVolM3: Infinity, faixa: 'Acima de 10,00 m³', hMin: 1.80, hMax: 2.80 }
  ];

  function obterFaixaProfundidadeTS(volM3) {
    for (const row of TABELA_PROFUNDIDADE_TS) {
      if (volM3 <= row.maxVolM3) return row;
    }
    return TABELA_PROFUNDIDADE_TS[2];
  }

  // ---------------------------------------------------------------------------
  // TABELA D.1 (NBR 17076:2024) / TABELA 4 (NBR 13969:1997)
  // Tempo de detenção hidráulica do Filtro Anaeróbio (T em dias)
  // ---------------------------------------------------------------------------
  const TABELA_T_FILTRO = [
    { maxVazao: 1500, faixa: 'Até 1.500 L/dia', frio: 1.17, medio: 1.00, quente: 0.92 },
    { maxVazao: 3000, faixa: '1.501 a 3.000 L/dia', frio: 1.08, medio: 0.92, quente: 0.83 },
    { maxVazao: 4500, faixa: '3.001 a 4.500 L/dia', frio: 1.00, medio: 0.83, quente: 0.75 },
    { maxVazao: 6000, faixa: '4.501 a 6.000 L/dia', frio: 0.92, medio: 0.75, quente: 0.67 },
    { maxVazao: 7500, faixa: '6.001 a 7.500 L/dia', frio: 0.83, medio: 0.67, quente: 0.58 },
    { maxVazao: 9000, faixa: '7.501 a 9.000 L/dia', frio: 0.75, medio: 0.58, quente: 0.50 },
    { maxVazao: Infinity, faixa: 'Acima de 9.000 L/dia', frio: 0.75, medio: 0.50, quente: 0.50 }
  ];

  function obterTempoDetencaoFiltro(vazaoDiariaL, temperaturaC) {
    const col = temperaturaC < 15 ? 'frio' : temperaturaC <= 25 ? 'medio' : 'quente';
    for (const row of TABELA_T_FILTRO) {
      if (vazaoDiariaL <= row.maxVazao) return row[col];
    }
    return TABELA_T_FILTRO[TABELA_T_FILTRO.length - 1][col];
  }

  // ---------------------------------------------------------------------------
  // TABELA N.1 (NBR 17076:2024) / TABELA 2 (NBR 13969:1997)
  // Conversão de Taxa de Percolação (min/m) -> Taxa Máxima de Aplicação (m³/m².d)
  // ---------------------------------------------------------------------------
  const TABELA_TAXA_APLICACAO = [
    { percolacao: 40, taxa: 0.200 },
    { percolacao: 80, taxa: 0.140 },
    { percolacao: 120, taxa: 0.120 },
    { percolacao: 160, taxa: 0.100 },
    { percolacao: 200, taxa: 0.090 },
    { percolacao: 400, taxa: 0.065 },
    { percolacao: 600, taxa: 0.053 },
    { percolacao: 1200, taxa: 0.037 },
    { percolacao: 1400, taxa: 0.032 },
    { percolacao: 2400, taxa: 0.024 }
  ];

  function obterTaxaAplicacaoSolo(taxaPercolacaoMinM) {
    if (taxaPercolacaoMinM <= 40) return 0.200;
    if (taxaPercolacaoMinM >= 2400) return 0.024;
    for (let i = 0; i < TABELA_TAXA_APLICACAO.length - 1; i++) {
      const a = TABELA_TAXA_APLICACAO[i];
      const b = TABELA_TAXA_APLICACAO[i + 1];
      if (taxaPercolacaoMinM >= a.percolacao && taxaPercolacaoMinM <= b.percolacao) {
        const t = (taxaPercolacaoMinM - a.percolacao) / (b.percolacao - a.percolacao);
        return +(a.taxa + t * (b.taxa - a.taxa)).toFixed(4);
      }
    }
    return 0.065;
  }

  // ---------------------------------------------------------------------------
  // CAIXAS DE GORDURA — ABNT NBR 8160:1999 (item 5.1.5.1) / NBR 17076 item 5.6
  // ---------------------------------------------------------------------------
  const TIPOS_CAIXA_GORDURA = {
    CGP: {
      codigo: 'CGP',
      nome: 'Caixa de Gordura Pequena (CGP)',
      uso: '1 cozinha residencial',
      forma: 'Cilíndrica',
      diametroMinM: 0.30,
      alturaSubmersaSeptoM: 0.20,
      capacidadeRetencaoL: 18,
      dnSaidaMm: 75,
      alturaUtilMinM: 0.35
    },
    CGS: {
      codigo: 'CGS',
      nome: 'Caixa de Gordura Simples (CGS)',
      uso: '1 a 2 cozinhas residenciais',
      forma: 'Cilíndrica',
      diametroMinM: 0.40,
      alturaSubmersaSeptoM: 0.20,
      capacidadeRetencaoL: 31,
      dnSaidaMm: 75,
      alturaUtilMinM: 0.40
    },
    CGD: {
      codigo: 'CGD',
      nome: 'Caixa de Gordura Dupla (CGD)',
      uso: '2 a 12 cozinhas residenciais',
      forma: 'Cilíndrica',
      diametroMinM: 0.60,
      alturaSubmersaSeptoM: 0.35,
      capacidadeRetencaoL: 120,
      dnSaidaMm: 100,
      alturaUtilMinM: 0.60
    },
    CGE: {
      codigo: 'CGE',
      nome: 'Caixa de Gordura Especial (CGE)',
      uso: 'Mais de 12 cozinhas ou cozinhas comerciais/restaurantes',
      forma: 'Prismática Retangular',
      alturaSubmersaSeptoM: 0.40,
      dnSaidaMm: 100,
      alturaUtilMinM: 0.60
    }
  };

  // ---------------------------------------------------------------------------
  // DISTÂNCIAS MÍNIMAS HORIZONTAIS (ABNT NBR 17076:2024 item 5.1.2)
  // ---------------------------------------------------------------------------
  const DISTANCIAS_MINIMAS = [
    { item: 'Limites do terreno, construções e ramal predial de água', distancia: '1,50 m', ref: 'NBR 17076 — 5.1.2 a)' },
    { item: 'Tubulações da rede pública de abastecimento de água', distancia: '3,00 m', ref: 'NBR 17076 — 5.1.2 b)' },
    { item: 'Poços freáticos e corpos de água de qualquer natureza', distancia: '15,00 m', ref: 'NBR 17076 — 5.1.2 c)' },
    { item: 'Árvores e plantas com raízes interferentes', distancia: '3,00 m', ref: 'NBR 17076 — 5.1.2 d)' },
    { item: 'Sumidouros e valas de infiltração (em relação ao TS/FA)', distancia: '3,00 m (ou 3×D do sumidouro)', ref: 'NBR 17076 — 5.1.2 e) / K.3.1.5' },
    { item: 'Fundo do sumidouro / vala ao nível máximo do aquífero', distancia: '≥ 1,50 m (vertical)', ref: 'NBR 17076 — K.3.1.3 / L.3.2' },
    { item: 'Entre eixos de valas de infiltração paralelas', distancia: '≥ 2,00 m', ref: 'NBR 17076 — L.2 k)' },
    { item: 'Entre paredes de sumidouros múltiplos', distancia: '≥ 3,00 m', ref: 'NBR 17076 — K.3.1.5 b)' }
  ];

  function buscarTipologia(id) {
    return TABELA_CONTRIBUICOES.find((t) => t.id === id) || TABELA_CONTRIBUICOES[1];
  }

  ETE.Normas = {
    TABELA_CONTRIBUICOES,
    TABELA_T_TANQUE,
    TABELA_K_LODO,
    TABELA_PROFUNDIDADE_TS,
    TABELA_T_FILTRO,
    TABELA_TAXA_APLICACAO,
    TIPOS_CAIXA_GORDURA,
    DISTANCIAS_MINIMAS,
    buscarTipologia,
    obterTempoDetencaoTanque,
    obterFatorLodoK,
    obterFaixaProfundidadeTS,
    obterTempoDetencaoFiltro,
    obterTaxaAplicacaoSolo
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ETE.Normas;
  }
})(typeof window !== 'undefined' ? window : globalThis);
