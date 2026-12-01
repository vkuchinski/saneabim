/**
 * SaneaBIM — Motor de Cálculo Normativo Modular
 * Suporta:
 *  - Base Normativa: ABNT NBR 17076:2024 (vigente) OU ABNT NBR 7229:1993 + NBR 13969:1997 (legado)
 *  - Caixa de Gordura (NBR 8160 / NBR 17076 item 5.6)
 *  - Tanque Séptico (NBR 17076 Anexo A / NBR 7229)
 *  - Filtro Anaeróbio (NBR 17076 Anexo D / NBR 13969)
 *  - Caixa de Inspeção / Distribuição (NBR 17076 item 5.9 / K.3.1.7 / L.1)
 *  - Sumidouro (NBR 17076 Anexo K / NBR 13969)
 *  - Vala de Infiltração (NBR 17076 Anexo L / NBR 13969)
 *  - Quantitativos de Obra (Escavação, Concreto, Brita, Tubulações, Manta Geotêxtil)
 *  - Coordenadas paramétricas 3D (Layout unificado usado pelo Visualizador 3D, SVG 2D e Exportador IFC4)
 */
(function (root) {
  'use strict';

  const ETE = (root.ETE = root.ETE || {});
  const Normas = ETE.Normas || (typeof require !== 'undefined' ? require('./normas.js') : null);

  function r2(v) {
    return Math.round(v * 100) / 100;
  }
  function r3(v) {
    return Math.round(v * 1000) / 1000;
  }

  // ---------------------------------------------------------------------------
  // 1. CAIXA DE GORDURA (ABNT NBR 8160:1999 item 5.1.5.1 / NBR 17076 item 5.6)
  // ---------------------------------------------------------------------------
  function calcularCaixaGordura(params) {
    const cfg = params.caixaGordura || {};
    if (!params.unidades.caixaGordura) return null;

    const modo = cfg.modo || 'cozinhas'; // 'cozinhas' ou 'pessoas'
    const qtdCozinhas = Math.max(1, Number(cfg.qtdCozinhas) || 1);
    const pessoasCozinha = Math.max(1, Number(cfg.pessoasCozinha) || 20);
    const tipoForcado = cfg.tipo || 'auto'; // 'auto', 'CGP', 'CGS', 'CGD', 'CGE'

    let tipoCodigo = tipoForcado;
    if (tipoCodigo === 'auto') {
      if (modo === 'pessoas') {
        tipoCodigo = 'CGE';
      } else if (qtdCozinhas === 1) {
        tipoCodigo = 'CGS'; // Simples recomendada para 1 a 2 cozinhas (mais segura que CGP)
      } else if (qtdCozinhas <= 2) {
        tipoCodigo = 'CGS';
      } else if (qtdCozinhas <= 12) {
        tipoCodigo = 'CGD';
      } else {
        tipoCodigo = 'CGE';
      }
    }

    const spec = Normas.TIPOS_CAIXA_GORDURA[tipoCodigo] || Normas.TIPOS_CAIXA_GORDURA.CGS;
    const espParede = 0.10;
    const espFundo = 0.10;
    const espTampa = 0.08;
    const folgaTopo = 0.15;

    let forma = spec.forma;
    let volumeRetencaoL = spec.capacidadeRetencaoL || 0;
    let diametroM = 0;
    let larguraM = 0;
    let comprimentoM = 0;
    let alturaUtilM = spec.alturaUtilMinM;
    let alturaTotalM = 0;
    let formulaTexto = '';

    if (tipoCodigo === 'CGE') {
      const nCalc = modo === 'pessoas' ? pessoasCozinha : qtdCozinhas * 5;
      volumeRetencaoL = Math.max(120, 2 * nCalc + 20);
      // Altura útil mínima 0,60 m; folga de 15 cm acima da saída
      alturaUtilM = Math.max(0.60, Number(cfg.alturaUtilM) || 0.65);
      // Volume útil da câmara de retenção (~70% do comprimento total; 30% câmara de saída após septo)
      const volRetM3 = volumeRetencaoL / 1000.0;
      const areaRet = volRetM3 / alturaUtilM;
      // Proporção L_ret / W ~ 1.5
      larguraM = Math.max(0.50, r2(Math.sqrt(areaRet / 1.5)));
      const compRet = Math.max(0.60, r2(areaRet / larguraM));
      const distSeptoSaida = 0.20; // NBR 8160: mínimo 0,15 m
      comprimentoM = r2(compRet + distSeptoSaida);
      alturaTotalM = r2(alturaUtilM + folgaTopo);
      formulaTexto = `V = 2 × N + 20 = 2 × ${nCalc} + 20 = ${volumeRetencaoL.toFixed(0)} L (NBR 8160 item 5.1.5.1.4)`;
    } else {
      diametroM = spec.diametroMinM;
      alturaUtilM = spec.alturaUtilMinM;
      alturaTotalM = r2(alturaUtilM + folgaTopo);
      formulaTexto = `Dimensionamento padronizado NBR 8160 (${spec.codigo}): Ø ≥ ${diametroM.toFixed(2)} m, V_ret = ${volumeRetencaoL} L`;
    }

    // Volume de concreto e escavação estimados
    let volConcreto = 0;
    let volEscavacao = 0;
    const hExt = alturaTotalM + espFundo + espTampa;
    if (forma === 'Cilíndrica') {
      const rInt = diametroM / 2;
      const rExt = rInt + espParede;
      volConcreto = Math.PI * (rExt * rExt - rInt * rInt) * alturaTotalM + Math.PI * rExt * rExt * (espFundo + espTampa);
      volEscavacao = Math.PI * Math.pow(rExt + 0.15, 2) * hExt;
    } else {
      const lExt = comprimentoM + 2 * espParede;
      const wExt = larguraM + 2 * espParede;
      volConcreto = (lExt * wExt - comprimentoM * larguraM) * alturaTotalM + lExt * wExt * (espFundo + espTampa) + larguraM * 0.08 * (alturaUtilM * 0.8);
      volEscavacao = (lExt + 0.30) * (wExt + 0.30) * hExt;
    }

    return {
      codigo: spec.codigo,
      nome: spec.nome,
      uso: spec.uso,
      forma,
      modo,
      qtdCozinhas,
      pessoasCozinha,
      volumeRetencaoL: r2(volumeRetencaoL),
      volumeRetencaoM3: r3(volumeRetencaoL / 1000),
      diametroM,
      larguraM,
      comprimentoM,
      alturaUtilM: r2(alturaUtilM),
      alturaSubmersaSeptoM: spec.alturaSubmersaSeptoM,
      alturaTotalM,
      folgaTopoM: folgaTopo,
      dnEntradaMm: spec.dnSaidaMm === 75 ? 50 : 75,
      dnSaidaMm: spec.dnSaidaMm,
      espParedeM: espParede,
      espFundoM: espFundo,
      espTampaM: espTampa,
      formulaTexto,
      normaRef: 'ABNT NBR 8160:1999 (item 5.1.5.1) / ABNT NBR 17076:2024 (item 5.6)',
      quantitativos: {
        volConcretoM3: r2(volConcreto),
        volEscavacaoM3: r2(volEscavacao)
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 2. TANQUE SÉPTICO (NBR 17076:2024 Anexo A / NBR 7229:1993)
  // ---------------------------------------------------------------------------
  function calcularTanqueSeptico(params, totais) {
    if (!params.unidades.tanqueSeptico) return null;

    const is17076 = params.normaBase === 'NBR17076';
    const numTanquesParalelo = Math.max(1, Number(params.numTanquesParalelo) || 1);
    const vazaoPorTanqueL = totais.vazaoDiariaL / numTanquesParalelo;
    const lodoPorTanqueL = totais.lodoFrescoTotalL / numTanquesParalelo;
    const unidPorTanque = totais.totalUnidades / numTanquesParalelo;

    const T = Normas.obterTempoDetencaoTanque(vazaoPorTanqueL);
    const K = Normas.obterFatorLodoK(params.temperaturaMediaC, params.intervaloLimpezaAnos);

    // V = 1000 + Vd * T + K * Lf_total (para cada tanque em paralelo)
    const volumeUtilL = Math.max(1000, 1000 + vazaoPorTanqueL * T + K * lodoPorTanqueL);
    const volumeUtilM3 = volumeUtilL / 1000.0;

    const faixaProf = Normas.obterFaixaProfundidadeTS(volumeUtilM3);
    let hAdotada = params.profundidadeTSAdotadaM
      ? Number(params.profundidadeTSAdotadaM)
      : r2((faixaProf.hMin + faixaProf.hMax) / 2);
    hAdotada = Math.max(0.80, hAdotada);

    const alertaProfundidade = hAdotada < faixaProf.hMin || hAdotada > faixaProf.hMax;
    const relacaoLW = Math.max(2.0, Math.min(4.0, Number(params.relacaoLW_TS) || 2.0));
    const forma = params.formaTanque === 'Cilíndrico' ? 'Cilíndrico' : 'Prismático Retangular';

    let larguraM = 0;
    let comprimentoM = 0;
    let diametroM = 0;
    let volumeRealM3 = 0;
    let numeroCamaras = 2;

    const areaHorizNec = volumeUtilM3 / hAdotada;
    if (forma === 'Cilíndrico') {
      diametroM = Math.max(1.10, r2(Math.sqrt((4 * areaHorizNec) / Math.PI)));
      volumeRealM3 = r2(Math.PI * Math.pow(diametroM / 2, 2) * hAdotada);
      numeroCamaras = unidPorTanque <= 30 ? 1 : 2;
    } else {
      larguraM = Math.max(0.80, r2(Math.sqrt(areaHorizNec / relacaoLW)));
      comprimentoM = Math.max(r2(2.0 * larguraM), r2(areaHorizNec / larguraM));
      // Garante L/W <= 4.0
      if (comprimentoM / larguraM > 4.0) {
        larguraM = r2(Math.sqrt(areaHorizNec / 3.5));
        comprimentoM = r2(areaHorizNec / larguraM);
      }
      volumeRealM3 = r2(larguraM * comprimentoM * hAdotada);
      numeroCamaras = Number(params.numeroCamarasTS) || 2;
    }

    // Requisitos construtivos (NBR 17076 A.4 & A.5 vs NBR 7229)
    const desnivelEntradaSaidaM = is17076 ? 0.10 : 0.05;
    const folgaArM = is17076 ? 0.30 : 0.25; // distância mínima entre N.A. e plano inferior da laje de cobertura
    const alturaTotalInternaM = r2(hAdotada + folgaArM);
    const imersaoSaidaM = r2(hAdotada / 3.0);
    const imersaoEntradaM = r2(Math.max(0.15, imersaoSaidaM - 0.10));
    const possuiTuboGuiaLodo = is17076; // Obrigatório na NBR 17076 A.5 (Ø 150 mm até 2/3 hu)
    const profundidadeTuboGuiaM = r2((2.0 / 3.0) * hAdotada);

    const espParede = 0.15;
    const espFundo = 0.15;
    const espLajeTopo = 0.12;

    // Quantitativos (por tanque × numTanquesParalelo)
    let volConcretoUnit = 0;
    let volEscavUnit = 0;
    const hExt = alturaTotalInternaM + espFundo + espLajeTopo;
    if (forma === 'Cilíndrico') {
      const rInt = diametroM / 2;
      const rExt = rInt + espParede;
      volConcretoUnit = Math.PI * (rExt * rExt - rInt * rInt) * alturaTotalInternaM + Math.PI * rExt * rExt * (espFundo + espLajeTopo);
      volEscavUnit = Math.PI * Math.pow(rExt + 0.30, 2) * (hExt + 0.10);
    } else {
      const lExt = comprimentoM + 2 * espParede;
      const wExt = larguraM + 2 * espParede;
      const septoVol = numeroCamaras > 1 ? larguraM * 0.12 * alturaTotalInternaM * (numeroCamaras - 1) : 0;
      volConcretoUnit = (lExt * wExt - comprimentoM * larguraM) * alturaTotalInternaM + lExt * wExt * (espFundo + espLajeTopo) + septoVol;
      volEscavUnit = (lExt + 0.60) * (wExt + 0.60) * (hExt + 0.10);
    }

    const alertas = [];
    if (is17076 && totais.vazaoDiariaL > 12000) {
      alertas.push('Vazão diária acima de 12.000 L/dia (limite de escopo da ABNT NBR 17076:2024 — avaliar NBR 12209).');
    }
    if (is17076 && totais.cargaDboKg > 3.80) {
      alertas.push(`Carga orgânica estimada (${r2(totais.cargaDboKg)} kgDBO/dia) excede 3,80 kgDBO/dia (limite da NBR 17076:2024).`);
    }
    if (alertaProfundidade) {
      alertas.push(`Profundidade útil adotada (${hAdotada.toFixed(2)} m) fora da faixa normativa recomendada (${faixaProf.hMin.toFixed(2)} m a ${faixaProf.hMax.toFixed(2)} m).`);
    }

    return {
      normaRef: is17076 ? 'ABNT NBR 17076:2024 — Anexo A' : 'ABNT NBR 7229:1993',
      numTanquesParalelo,
      vazaoPorTanqueL: r2(vazaoPorTanqueL),
      vazaoDiariaL: r2(totais.vazaoDiariaL),
      vazaoDiariaM3: r3(totais.vazaoDiariaL / 1000),
      tempoDetencaoT: T,
      tempoDetencaoHoras: Math.round(T * 24),
      fatorLodoK: K,
      volumeUtilL: r2(volumeUtilL),
      volumeUtilM3: r2(volumeUtilM3),
      volumeRealM3,
      profundidadeMinM: faixaProf.hMin,
      profundidadeMaxM: faixaProf.hMax,
      profundidadeAdotadaM: r2(hAdotada),
      folgaArM,
      alturaTotalInternaM,
      desnivelEntradaSaidaM,
      imersaoEntradaM,
      imersaoSaidaM,
      possuiTuboGuiaLodo,
      profundidadeTuboGuiaM,
      larguraM,
      comprimentoM,
      diametroM,
      relacaoLW: forma === 'Prismático Retangular' ? r2(comprimentoM / larguraM) : 0,
      numeroCamaras,
      geometriaTipo: forma,
      espParedeM: espParede,
      espFundoM: espFundo,
      espLajeTopoM: espLajeTopo,
      alertas,
      quantitativos: {
        volConcretoM3: r2(volConcretoUnit * numTanquesParalelo),
        volEscavacaoM3: r2(volEscavUnit * numTanquesParalelo)
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 3. FILTRO ANAERÓBIO (NBR 17076:2024 Anexo D / NBR 13969:1997)
  // ---------------------------------------------------------------------------
  function calcularFiltroAnaerobio(params, totais) {
    if (!params.unidades.filtroAnaerobio) return null;

    const is17076 = params.normaBase === 'NBR17076';
    const Vd = totais.vazaoDiariaL;
    const T_filtro = Normas.obterTempoDetencaoFiltro(Vd, params.temperaturaMediaC);
    const indiceVaziosIv = Math.max(1.0, Number(params.indiceVaziosFiltro) || 1.6);

    // Vu = Iv * N * q * T (mínimo 1000 L)
    const volumeUtilL = Math.max(1000, indiceVaziosIv * Vd * T_filtro);
    const volumeUtilM3 = volumeUtilL / 1000.0;

    // Alturas normativas
    const alturaLeitoM = Math.max(0.80, Math.min(1.50, Number(params.alturaLeitoFiltroM) || 1.20));
    const alturaFundoFalsoM = Math.max(0.30, Math.min(0.60, Number(params.alturaFundoFalsoM) || 0.50));
    const alturaCalhaH1M = 0.15;
    const alturaFolgaH2M = 0.25;
    const alturaUtilTotalM = r2(alturaLeitoM + alturaFundoFalsoM);
    const alturaTotalInternaM = r2(alturaLeitoM + alturaFundoFalsoM + alturaCalhaH1M + alturaFolgaH2M);

    // Área da seção horizontal baseada na altura do leito filtrante (conservadora)
    const areaSecaoM2 = r2(volumeUtilM3 / alturaLeitoM);
    const forma = params.formaTanque === 'Cilíndrico' ? 'Cilíndrico' : 'Prismático Retangular';

    let larguraM = 0;
    let comprimentoM = 0;
    let diametroM = 0;
    let areaRealM2 = 0;

    if (forma === 'Cilíndrico') {
      diametroM = Math.max(0.90, r2(Math.sqrt((4 * areaSecaoM2) / Math.PI)));
      areaRealM2 = r2(Math.PI * Math.pow(diametroM / 2, 2));
    } else {
      larguraM = Math.max(0.80, r2(Math.sqrt(areaSecaoM2 / 1.5)));
      comprimentoM = Math.max(0.80, r2(areaSecaoM2 / larguraM));
      areaRealM2 = r2(larguraM * comprimentoM);
    }

    // D.3.1 b / D.6 a: 1 descida de distribuição e 1 tubo-guia (Ø 200 mm) para cada 3,0 m²
    const numDescidasDistribuicao = Math.max(1, Math.ceil(areaRealM2 / 3.0));
    // D.8: furos Ø 2,5 cm >= 5% da área do fundo falso
    const areaFuroCm2 = Math.PI * Math.pow(1.25, 2); // ~4.909 cm²
    const areaMinFurosCm2 = areaRealM2 * 10000 * 0.05;
    const numFurosFundoFalso = Math.ceil(areaMinFurosCm2 / areaFuroCm2);

    const espParede = 0.15;
    const espFundo = 0.15;
    const espLajeTopo = 0.12;
    const espFundoFalso = 0.08;
    const hExt = alturaTotalInternaM + espFundo + espLajeTopo;

    let volConcreto = 0;
    let volEscavacao = 0;
    if (forma === 'Cilíndrico') {
      const rInt = diametroM / 2;
      const rExt = rInt + espParede;
      volConcreto = Math.PI * (rExt * rExt - rInt * rInt) * alturaTotalInternaM + Math.PI * rExt * rExt * (espFundo + espLajeTopo) + areaRealM2 * espFundoFalso * 0.95;
      volEscavacao = Math.PI * Math.pow(rExt + 0.30, 2) * (hExt + 0.10);
    } else {
      const lExt = comprimentoM + 2 * espParede;
      const wExt = larguraM + 2 * espParede;
      volConcreto = (lExt * wExt - comprimentoM * larguraM) * alturaTotalInternaM + lExt * wExt * (espFundo + espLajeTopo) + areaRealM2 * espFundoFalso * 0.95;
      volEscavacao = (lExt + 0.60) * (wExt + 0.60) * (hExt + 0.10);
    }
    const volBritaLeitoM3 = r2(areaRealM2 * alturaLeitoM);

    const alertas = [];
    if (!is17076 && alturaLeitoM > 1.20) {
      alertas.push('Na NBR 13969:1997, a altura do leito filtrante deve ser ≤ 1,20 m.');
    }
    if (is17076 && alturaUtilTotalM < 1.20) {
      alertas.push('Na NBR 17076:2024 (D.2.3), a soma da altura do fundo falso e meio suporte deve ser ≥ 1,20 m.');
    }

    return {
      normaRef: is17076 ? 'ABNT NBR 17076:2024 — Anexo D' : 'ABNT NBR 13969:1997 — Item 4.1',
      indiceVaziosIv,
      tempoDetencaoFiltroT: T_filtro,
      tempoDetencaoHoras: Math.round(T_filtro * 24),
      volumeUtilLeitoL: r2(volumeUtilL),
      volumeUtilLeitoM3: r2(volumeUtilM3),
      volumeRealLeitoM3: r2(areaRealM2 * alturaLeitoM),
      alturaLeitoM: r2(alturaLeitoM),
      alturaFundoFalsoM: r2(alturaFundoFalsoM),
      alturaCalhaH1M,
      alturaFolgaH2M,
      alturaUtilTotalM,
      alturaTotalInternaM,
      areaSecaoM2,
      areaRealM2,
      larguraM,
      comprimentoM,
      diametroM,
      geometriaTipo: forma,
      numDescidasDistribuicao,
      numFurosFundoFalso,
      espParedeM: espParede,
      espFundoM: espFundo,
      espLajeTopoM: espLajeTopo,
      espFundoFalsoM: espFundoFalso,
      meioFiltrante: 'Brita nº 4 ou nº 5 (granulometria uniforme 5,0 a 7,5 cm)',
      alertas,
      quantitativos: {
        volConcretoM3: r2(volConcreto),
        volEscavacaoM3: r2(volEscavacao),
        volBritaM3: volBritaLeitoM3
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 4. CAIXA DE INSPEÇÃO / DISTRIBUIÇÃO (NBR 17076 item 5.9 / NBR 8160)
  // ---------------------------------------------------------------------------
  function calcularCaixaInspecao(params, dispFinal) {
    if (!params.unidades.caixaInspecao) return null;
    const isDistribuicao = dispFinal && (
      (dispFinal.tipo === 'Vala de Infiltração' && dispFinal.quantidadeValas >= 2) ||
      (dispFinal.tipo === 'Sumidouro' && dispFinal.quantidadeSumidouros >= 2)
    );
    const larguraM = 0.60;
    const comprimentoM = 0.60;
    const profundidadeM = 0.80;
    const espParede = 0.10;
    const espFundo = 0.10;
    const espTampa = 0.08;
    const lExt = comprimentoM + 2 * espParede;
    const wExt = larguraM + 2 * espParede;
    const volConcreto = (lExt * wExt - comprimentoM * larguraM) * profundidadeM + lExt * wExt * (espFundo + espTampa);
    const volEscavacao = (lExt + 0.30) * (wExt + 0.30) * (profundidadeM + espFundo + espTampa);

    return {
      nome: isDistribuicao ? 'Caixa de Distribuição e Inspeção (C.D.)' : 'Caixa de Inspeção (C.I.)',
      sigla: isDistribuicao ? 'C.D.' : 'C.I.',
      isDistribuicao,
      larguraM,
      comprimentoM,
      profundidadeM,
      espParedeM: espParede,
      espFundoM: espFundo,
      espTampaM: espTampa,
      normaRef: params.normaBase === 'NBR17076' ? 'ABNT NBR 17076:2024 — 5.9 / K.3.1.7' : 'ABNT NBR 8160 / NBR 13969',
      quantitativos: {
        volConcretoM3: r2(volConcreto),
        volEscavacaoM3: r2(volEscavacao)
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 5. DISPOSIÇÃO FINAL — SUMIDOURO ou VALA DE INFILTRAÇÃO
  // ---------------------------------------------------------------------------
  function calcularDisposicaoFinal(params, totais) {
    if (!params.unidades.disposicaoFinal) return null;

    const is17076 = params.normaBase === 'NBR17076';
    const taxaPercolacao = Math.max(10, Number(params.taxaPercolacaoMinM) || 400);
    const taxaAplicacaoK = Normas.obterTaxaAplicacaoSolo(taxaPercolacao);
    const vazaoM3Dia = totais.vazaoDiariaL / 1000.0;
    const areaInfiltracaoNec = r2(vazaoM3Dia / taxaAplicacaoK);

    const alertas = [];

    if (params.tipoDisposicao === 'Sumidouro') {
      const D = Math.max(is17076 ? 1.00 : 0.30, Number(params.diametroSumidouroM) || 2.0);
      const alternancia = params.alternanciaSumidouro || (is17076 ? '2x100' : '1x100');
      // '1x100': 1 unidade (100%), '2x100': 2 unidades em alternância (100% cada), '3x50': 3 unidades (50% cada)
      let fatorCapUnit = 1.0;
      let numGrupos = 1;
      let descAlternancia = '1 unidade (100% da capacidade — justificar em projeto)';
      if (alternancia === '2x100') {
        fatorCapUnit = 1.0;
        numGrupos = 2;
        descAlternancia = '2 unidades em alternância semestral (100% da capacidade cada — NBR 17076 K.3.1.8)';
      } else if (alternancia === '3x50') {
        fatorCapUnit = 0.5;
        numGrupos = 3;
        descAlternancia = '3 unidades em alternância semestral (50% da capacidade cada — NBR 17076 K.3.1.8)';
      }

      const areaPorGrupo = areaInfiltracaoNec * fatorCapUnit;
      const areaFundo = Math.PI * Math.pow(D / 2, 2);
      const incluirFundo = true; // NBR 17076 K.3.1.1: superfície lateral + fundo
      let hUtil = (areaPorGrupo - (incluirFundo ? areaFundo : 0)) / (Math.PI * D);
      hUtil = Math.max(1.0, r2(hUtil));

      // Na NBR 17076 (K.3), sumidouros não devem ter profundidade superior a 3,50 m
      let divisoesPorProfundidade = 1;
      if (is17076 && hUtil > 3.50 && params.limitarProfundidadeSumidouro !== false) {
        // Divide cada grupo em sub-poços para respeitar h <= 3.50 m
        const areaMaxUmPoco = areaFundo + Math.PI * D * 3.50;
        divisoesPorProfundidade = Math.ceil(areaPorGrupo / areaMaxUmPoco);
        const areaPorPoco = areaPorGrupo / divisoesPorProfundidade;
        hUtil = Math.max(1.0, r2((areaPorPoco - areaFundo) / (Math.PI * D)));
        alertas.push(`Profundidade ultrapassaria o limite de 3,50 m (NBR 17076 K.3); cada conjunto foi dividido em ${divisoesPorProfundidade} poços de h = ${hUtil.toFixed(2)} m.`);
      } else if (is17076 && hUtil > 3.50) {
        alertas.push(`Profundidade útil (${hUtil.toFixed(2)} m) excede o máximo normativo de 3,50 m (NBR 17076 K.3). Aumente o diâmetro ou divida em mais unidades.`);
      }

      const quantidadeSumidouros = numGrupos * divisoesPorProfundidade;
      const areaLateral = r2(Math.PI * D * hUtil);
      const regiaoArenosa = taxaPercolacao < 500;
      if (is17076 && regiaoArenosa) {
        alertas.push('Solo de alta permeabilidade / região arenosa (K < 500 min/m): prever camada filtrante envolvente de solo (e ≥ 0,50 m, K > 500 min/m) conforme NBR 17076 K.3.2.');
      }

      const alturaBritaFundoM = 0.50;
      const folgaEntradaM = 0.50; // acima da geratriz inferior da tubulação de chegada
      const profundidadeTotalM = r2(hUtil + folgaEntradaM);
      const espParede = 0.15;
      const espTampa = 0.12;

      const rInt = D / 2;
      const rExt = rInt + espParede;
      const volConcretoUnit = Math.PI * (rExt * rExt - rInt * rInt) * profundidadeTotalM * 0.85 + Math.PI * rExt * rExt * espTampa;
      const envolventeR = regiaoArenosa && is17076 ? rExt + 0.50 : rExt + 0.20;
      const volEscavUnit = Math.PI * envolventeR * envolventeR * (profundidadeTotalM + espTampa);
      const volBritaUnit = areaFundo * alturaBritaFundoM;

      return {
        tipo: 'Sumidouro',
        normaRef: is17076 ? 'ABNT NBR 17076:2024 — Anexo K' : 'ABNT NBR 13969:1997 — Item 5.2',
        taxaPercolacaoMinM: taxaPercolacao,
        taxaAplicacaoK,
        areaInfiltracaoNecessariaM2: areaInfiltracaoNec,
        diametroSumidouroM: D,
        profundidadeUtilSumidouroM: hUtil,
        profundidadeTotalSumidouroM: profundidadeTotalM,
        folgaEntradaM,
        alturaBritaFundoM,
        areaFundoM2: r2(areaFundo),
        areaLateralM2: areaLateral,
        areaTotalUnitM2: r2(areaFundo + areaLateral),
        alternancia,
        descAlternancia,
        numGrupos,
        divisoesPorProfundidade,
        quantidadeSumidouros,
        espacamentoEntrePocosM: 3.00,
        regiaoArenosa,
        espParedeM: espParede,
        espTampaM: espTampa,
        alertas,
        quantitativos: {
          volConcretoM3: r2(volConcretoUnit * quantidadeSumidouros),
          volEscavacaoM3: r2(volEscavUnit * quantidadeSumidouros),
          volBritaM3: r2(volBritaUnit * quantidadeSumidouros),
          areaGeotextilM2: r2((Math.PI * (D + 2 * espParede) * profundidadeTotalM) * quantidadeSumidouros)
        }
      };
    }

    // VALA DE INFILTRAÇÃO
    const W = Math.max(0.50, Math.min(1.00, Number(params.larguraValaM) || 0.80));
    const hBrita = Math.max(0.30, Math.min(1.20, Number(params.profundidadeValaM) || 0.70));
    const hReaterro = 0.30; // Reaterro mínimo sobre a manta geotêxtil
    const hTuboAbaixoManta = 0.05; // Tubo perfurado 5 cm abaixo do topo da brita/manta
    const hUtilAbaixoTubo = Math.max(0.30, r2(hBrita - hTuboAbaixoManta - 0.10)); // S1 = S2 = altura útil abaixo da geratriz inferior do tubo
    const hTotalEscav = r2(hBrita + hReaterro);

    // Área infiltrativa por metro linear: P = W (fundo S3) + 2 * h_util (laterais S1 + S2)
    // Nota: na planilha clássica usa-se W + 2*hBrita; na NBR 17076 L.2 c usa-se abaixo do tubo
    const perimetroUtil = is17076 ? (W + 2 * hUtilAbaixoTubo) : (W + 2 * hBrita);
    const comprimentoBaseM = r2(areaInfiltracaoNec / perimetroUtil);

    const alternancia = params.alternanciaVala || '2x100'; // '2x100', '3x50', 'sem_alternancia'
    const maxCompVala = 30.0;
    let quantidadeValas = 2;
    let comprimentoPorValaM = 0;
    let comprimentoTotalInstaladoM = 0;
    let descAlternancia = '';

    if (alternancia === '2x100') {
      // Mínimo 2 valas com 100% da capacidade em cada grupo (L.3.5)
      const valasPorGrupo = Math.max(1, Math.ceil(comprimentoBaseM / maxCompVala));
      quantidadeValas = 2 * valasPorGrupo;
      comprimentoPorValaM = r2(comprimentoBaseM / valasPorGrupo);
      comprimentoTotalInstaladoM = r2(comprimentoBaseM * 2);
      descAlternancia = '2 grupos em alternância semestral (100% da capacidade por grupo — NBR 17076 L.3.5)';
    } else if (alternancia === '3x50') {
      // 3 grupos, cada um com 50% da capacidade total (2 operam = 100%, 1 descansa)
      const compPorGrupo = comprimentoBaseM * 0.5;
      const valasPorGrupo = Math.max(1, Math.ceil(compPorGrupo / maxCompVala));
      quantidadeValas = 3 * valasPorGrupo;
      comprimentoPorValaM = r2(compPorGrupo / valasPorGrupo);
      comprimentoTotalInstaladoM = r2(comprimentoBaseM * 1.5);
      descAlternancia = '3 grupos em alternância semestral (50% da capacidade por grupo — NBR 17076 L.3.5)';
    } else {
      const qtdReq = Math.max(2, Number(params.quantidadeValasAdotada) || 2);
      quantidadeValas = Math.max(qtdReq, Math.ceil(comprimentoBaseM / maxCompVala));
      comprimentoPorValaM = r2(comprimentoBaseM / quantidadeValas);
      comprimentoTotalInstaladoM = comprimentoBaseM;
      descAlternancia = 'Divisão direta sem reserva de alternância (modo comparativo)';
      alertas.push('A NBR 17076 (L.3.5) e a NBR 13969 exigem alternância semestral (2×100% ou 3×50%).');
    }

    const espacamentoEixosM = Math.max(2.0, r2(W + 1.2)); // NBR 17076 L.2 k: >= 2,0 m entre eixos

    const volEscavacao = r2(W * hTotalEscav * comprimentoTotalInstaladoM);
    const volBrita = r2(W * hBrita * comprimentoTotalInstaladoM);
    // Manta geotêxtil reveste fundo, laterais da brita e topo da brita (L.4 c)
    const areaGeotextil = r2((2 * W + 2 * hBrita) * comprimentoTotalInstaladoM);

    return {
      tipo: 'Vala de Infiltração',
      normaRef: is17076 ? 'ABNT NBR 17076:2024 — Anexo L' : 'ABNT NBR 13969:1997 — Item 5.1',
      taxaPercolacaoMinM: taxaPercolacao,
      taxaAplicacaoK,
      areaInfiltracaoNecessariaM2: areaInfiltracaoNec,
      larguraValaM: W,
      profundidadeBritaM: hBrita,
      alturaUtilAbaixoTuboM: hUtilAbaixoTubo,
      alturaReaterroM: hReaterro,
      profundidadeTotalEscavM: hTotalEscav,
      perimetroUtilM: r2(perimetroUtil),
      comprimentoBaseM,
      comprimentoTotalInstaladoM,
      quantidadeValas,
      comprimentoPorValaM,
      espacamentoEixosM,
      alternancia,
      descAlternancia,
      declividadeTubo: '1:300 a 1:500 (0,20% a 0,33%)',
      alertas,
      quantitativos: {
        volConcretoM3: 0,
        volEscavacaoM3: volEscavacao,
        volBritaM3: volBrita,
        areaGeotextilM2: areaGeotextil,
        compTuboPerfuradoM: r2(comprimentoTotalInstaladoM)
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 6. LAYOUT 3D UNIFICADO (Coordenadas exatas em metros para 3D, 2D SVG e IFC4)
  // Sistema de coordenadas:
  //   X = sentido longitudinal do fluxo (m)
  //   Y = largura transversal (m), centro em Y = 0
  //   Z = elevação em metros, com Nível do Terreno Natural TN = 0.00 m (para baixo negativo)
  // ---------------------------------------------------------------------------
  function construirLayout3D(res) {
    const layout = {
      unidades: [],
      tubulacoes: [],
      bounds: { minX: -1.5, maxX: 2.0, minY: -2.0, maxY: 2.0, minZ: -3.0, maxZ: 0.6 }
    };

    const decliv = (res.tubulacoes.declividadePct || 1.0) / 100.0;
    let curX = 0.0;
    let curInvertZ = -0.35; // cota inicial da geratriz inferior da tubulação de chegada
    let prevExit = null;

    function addPipe(x1, y1, z1, x2, y2, z2, dnMm, nome, tipo) {
      layout.tubulacoes.push({
        nome,
        tipo: tipo || 'interconexao',
        dnMm,
        x1: r3(x1), y1: r3(y1), z1: r3(z1),
        x2: r3(x2), y2: r3(y2), z2: r3(z2)
      });
    }

    // 1) Caixa de Gordura (opcional, em linha à montante ou lateral de cozinha)
    if (res.caixaGordura) {
      const cg = res.caixaGordura;
      const lenX = cg.forma === 'Cilíndrica' ? cg.diametroM : cg.comprimentoM;
      const widY = cg.forma === 'Cilíndrica' ? cg.diametroM : cg.larguraM;
      const extX = lenX + 2 * cg.espParedeM;
      const extY = widY + 2 * cg.espParedeM;

      const zTopo = 0.0;
      const zFundoInt = -(cg.alturaTotalM + cg.espTampaM);
      const zSaidaInvert = -(cg.espTampaM + cg.folgaTopoM + 0.05);
      const zEntradaInvert = zSaidaInvert + 0.03;

      // Tubo de entrada na CG
      addPipe(curX - 1.0, 0, zEntradaInvert + 1.0 * decliv, curX + cg.espParedeM, 0, zEntradaInvert, cg.dnEntradaMm, 'Entrada Cozinha -> Caixa de Gordura', 'afluente');

      layout.unidades.push({
        id: 'caixa_gordura',
        tipo: 'CaixaGordura',
        nome: cg.nome,
        xStart: r3(curX),
        xEnd: r3(curX + extX),
        cx: r3(curX + extX / 2),
        cy: 0,
        lenInt: lenX,
        widInt: widY,
        lenExt: r3(extX),
        widExt: r3(extY),
        zTopo,
        zFundoInt: r3(zFundoInt),
        zFundoExt: r3(zFundoInt - cg.espFundoM),
        zEntradaInvert: r3(zEntradaInvert),
        zSaidaInvert: r3(zSaidaInvert),
        zNA: r3(zSaidaInvert),
        dados: cg
      });

      prevExit = { x: curX + extX, y: 0, z: zSaidaInvert, dnMm: cg.dnSaidaMm };
      curX += extX + 1.20;
      curInvertZ = zSaidaInvert - 1.20 * decliv;
    }

    // 2) Tanque Séptico
    if (res.tanqueSeptico) {
      const ts = res.tanqueSeptico;
      const lenX = ts.geometriaTipo === 'Cilíndrico' ? ts.diametroM : ts.comprimentoM;
      const widY = ts.geometriaTipo === 'Cilíndrico' ? ts.diametroM : ts.larguraM;
      const extX = lenX + 2 * ts.espParedeM;
      const extY = widY + 2 * ts.espParedeM;

      // Cota de cobertura rente ao terreno (ou com pescoço de inspeção)
      const zLajeInf = -ts.espLajeTopoM;
      // N.A. respeitando folga >= 0.30m abaixo da laje (NBR 17076 A.4 d)
      const zNA = Math.min(curInvertZ - ts.desnivelEntradaSaidaM, zLajeInf - ts.folgaArM);
      const zSaidaInvert = zNA;
      const zEntradaInvert = zSaidaInvert + ts.desnivelEntradaSaidaM;
      const zFundoInt = zNA - ts.profundidadeAdotadaM;

      if (prevExit) {
        addPipe(prevExit.x, 0, prevExit.z, curX + ts.espParedeM, 0, zEntradaInvert, res.tubulacoes.dnEntradaMm, 'Interconexão CG -> Tanque Séptico');
      } else {
        addPipe(curX - 1.2, 0, zEntradaInvert + 1.2 * decliv, curX + ts.espParedeM, 0, zEntradaInvert, res.tubulacoes.dnEntradaMm, 'Tubulação Afluente -> Tanque Séptico', 'afluente');
      }

      const nPar = ts.numTanquesParalelo;
      const spY = extY + 1.0;
      for (let k = 0; k < nPar; k++) {
        const cy = (k - (nPar - 1) / 2) * spY;
        layout.unidades.push({
          id: nPar > 1 ? `tanque_septico_${k + 1}` : 'tanque_septico',
          tipo: 'TanqueSeptico',
          nome: nPar > 1 ? `Tanque Séptico #${k + 1}` : 'Tanque Séptico',
          xStart: r3(curX),
          xEnd: r3(curX + extX),
          cx: r3(curX + extX / 2),
          cy: r3(cy),
          lenInt: lenX,
          widInt: widY,
          lenExt: r3(extX),
          widExt: r3(extY),
          zTopo: 0.0,
          zLajeInf: r3(zLajeInf),
          zFundoInt: r3(zFundoInt),
          zFundoExt: r3(zFundoInt - ts.espFundoM),
          zEntradaInvert: r3(zEntradaInvert),
          zSaidaInvert: r3(zSaidaInvert),
          zNA: r3(zNA),
          dados: ts
        });
      }

      prevExit = { x: curX + extX, y: 0, z: zSaidaInvert, dnMm: res.tubulacoes.dnTanqueFiltroMm };
      curX += extX + 1.40;
      curInvertZ = zSaidaInvert - 1.40 * decliv;
    }

    // 3) Filtro Anaeróbio
    if (res.filtroAnaerobio) {
      const fa = res.filtroAnaerobio;
      const lenX = fa.geometriaTipo === 'Cilíndrico' ? fa.diametroM : fa.comprimentoM;
      const widY = fa.geometriaTipo === 'Cilíndrico' ? fa.diametroM : fa.larguraM;
      const extX = lenX + 2 * fa.espParedeM;
      const extY = widY + 2 * fa.espParedeM;

      const zLajeInf = -fa.espLajeTopoM;
      const zEntradaInvert = Math.min(curInvertZ, zLajeInf - 0.20);
      const zNA = zEntradaInvert - 0.08;
      const zLeitoTopo = zNA - 0.10;
      const zFundoFalsoTopo = zLeitoTopo - fa.alturaLeitoM;
      const zFundoInt = zFundoFalsoTopo - fa.alturaFundoFalsoM;
      const zSaidaInvert = zNA - 0.05;

      if (prevExit) {
        addPipe(prevExit.x, 0, prevExit.z, curX + fa.espParedeM, 0, zEntradaInvert, res.tubulacoes.dnTanqueFiltroMm, 'Interconexão TS -> Filtro Anaeróbio');
      } else {
        addPipe(curX - 1.2, 0, zEntradaInvert + 1.2 * decliv, curX + fa.espParedeM, 0, zEntradaInvert, res.tubulacoes.dnTanqueFiltroMm, 'Afluente -> Filtro Anaeróbio', 'afluente');
      }

      layout.unidades.push({
        id: 'filtro_anaerobio',
        tipo: 'FiltroAnaerobio',
        nome: 'Filtro Anaeróbio',
        xStart: r3(curX),
        xEnd: r3(curX + extX),
        cx: r3(curX + extX / 2),
        cy: 0,
        lenInt: lenX,
        widInt: widY,
        lenExt: r3(extX),
        widExt: r3(extY),
        zTopo: 0.0,
        zLajeInf: r3(zLajeInf),
        zLeitoTopo: r3(zLeitoTopo),
        zFundoFalsoTopo: r3(zFundoFalsoTopo),
        zFundoInt: r3(zFundoInt),
        zFundoExt: r3(zFundoInt - fa.espFundoM),
        zEntradaInvert: r3(zEntradaInvert),
        zSaidaInvert: r3(zSaidaInvert),
        zNA: r3(zNA),
        dados: fa
      });

      prevExit = { x: curX + extX, y: 0, z: zSaidaInvert, dnMm: res.tubulacoes.dnFiltroDisposicaoMm };
      curX += extX + 1.00;
      curInvertZ = zSaidaInvert - 1.00 * decliv;
    }

    // 4) Caixa de Inspeção / Distribuição
    if (res.caixaInspecao) {
      const ci = res.caixaInspecao;
      const extX = ci.comprimentoM + 2 * ci.espParedeM;
      const extY = ci.larguraM + 2 * ci.espParedeM;
      const zEntradaInvert = Math.min(curInvertZ, -0.35);
      const zSaidaInvert = zEntradaInvert - 0.03;
      const zFundoInt = Math.min(zSaidaInvert - 0.15, -ci.profundidadeM);

      if (prevExit) {
        addPipe(prevExit.x, 0, prevExit.z, curX + ci.espParedeM, 0, zEntradaInvert, res.tubulacoes.dnFiltroDisposicaoMm, 'Interconexão -> Caixa de Inspeção');
      }

      layout.unidades.push({
        id: 'caixa_inspecao',
        tipo: 'CaixaInspecao',
        nome: ci.nome,
        xStart: r3(curX),
        xEnd: r3(curX + extX),
        cx: r3(curX + extX / 2),
        cy: 0,
        lenInt: ci.comprimentoM,
        widInt: ci.larguraM,
        lenExt: r3(extX),
        widExt: r3(extY),
        zTopo: 0.0,
        zFundoInt: r3(zFundoInt),
        zFundoExt: r3(zFundoInt - ci.espFundoM),
        zEntradaInvert: r3(zEntradaInvert),
        zSaidaInvert: r3(zSaidaInvert),
        dados: ci
      });

      prevExit = { x: curX + extX, y: 0, z: zSaidaInvert, dnMm: res.tubulacoes.dnFiltroDisposicaoMm };
      curX += extX + 1.20;
      curInvertZ = zSaidaInvert - 1.20 * decliv;
    }

    // 5) Disposição Final (Sumidouro ou Valas de Infiltração)
    if (res.disposicaoFinal) {
      const df = res.disposicaoFinal;
      if (df.tipo === 'Sumidouro') {
        // Afastamento mínimo das unidades de tratamento mantendo declividade por gravidade
        if (prevExit) {
          curX = Math.max(curX, prevExit.x + 2.20);
          curInvertZ = prevExit.z - (curX - prevExit.x) * decliv;
        }
        const D = df.diametroSumidouroM;
        const extD = D + 2 * df.espParedeM;
        const zEntradaInvert = Math.min(curInvertZ, -df.folgaEntradaM);
        const zFundoInt = zEntradaInvert - df.profundidadeUtilSumidouroM;
        const nSum = df.quantidadeSumidouros;
        const spY = extD + Math.min(3.0, df.espacamentoEntrePocosM);

        for (let k = 0; k < nSum; k++) {
          const cy = (k - (nSum - 1) / 2) * spY;
          if (prevExit) {
            addPipe(prevExit.x, prevExit.y, prevExit.z, curX + df.espParedeM, cy, zEntradaInvert, res.tubulacoes.dnFiltroDisposicaoMm, `Ramal -> Sumidouro #${k + 1}`);
          }
          layout.unidades.push({
            id: nSum > 1 ? `sumidouro_${k + 1}` : 'sumidouro',
            tipo: 'Sumidouro',
            nome: nSum > 1 ? `Sumidouro #${k + 1}` : 'Sumidouro',
            xStart: r3(curX),
            xEnd: r3(curX + extD),
            cx: r3(curX + extD / 2),
            cy: r3(cy),
            lenInt: D,
            widInt: D,
            lenExt: r3(extD),
            widExt: r3(extD),
            zTopo: 0.0,
            zBritaTopo: r3(zFundoInt + df.alturaBritaFundoM),
            zFundoInt: r3(zFundoInt),
            zFundoExt: r3(zFundoInt),
            zEntradaInvert: r3(zEntradaInvert),
            dados: df
          });
        }
        curX += extD;
      } else {
        // Valas de Infiltração — 100% por gravidade (cota do tubo <= cota de saída da unidade anterior)
        const nValas = df.quantidadeValas;
        const W = df.larguraValaM;
        const L = df.comprimentoPorValaM;
        const spY = df.espacamentoEixosM;
        const dnM = (res.tubulacoes.dnFiltroDisposicaoMm || 100) / 1000.0;
        const rPipe = dnM / 2.0;

        if (prevExit) {
          curInvertZ = prevExit.z - Math.max(0.5, curX - prevExit.x) * decliv;
        }
        // Geratriz inferior do tubo distribuidor na entrada da vala (sempre por gravidade e com reaterro >= 0,30 m)
        const zTuboInvertMin = -(df.alturaReaterroM + 0.05 + dnM);
        const zTuboInvert = Math.min(curInvertZ, zTuboInvertMin);
        const zTuboCenter = zTuboInvert + rPipe;
        // Declividade normativa do tubo perfurado por gravidade: 1:400 (entre 1:300 e 1:500 — NBR 17076 L.2 h)
        const quedaVala = Math.min(0.12, L * 0.0025);
        const zTuboCenterEnd = zTuboCenter - quedaVala;
        const zManta = zTuboInvert + dnM + 0.05; // 5 cm de brita acima da geratriz superior do tubo
        const hReaterroReal = r2(-zManta);
        const zFundo = zManta - df.profundidadeBritaM;
        const hEscavReal = r2(-zFundo);

        // Atualiza altura real de reaterro, escavação e quantitativos da vala para coerência total (3D/2D/IFC/Memorial)
        df.alturaReaterroM = hReaterroReal;
        df.profundidadeTotalEscavM = hEscavReal;
        const oldEscav = df.quantitativos.volEscavacaoM3 || 0;
        const newEscav = r2(W * hEscavReal * df.comprimentoTotalInstaladoM);
        df.quantitativos.volEscavacaoM3 = newEscav;
        res.quantitativosTotais.volEscavacaoM3 = r2((res.quantitativosTotais.volEscavacaoM3 || 0) - oldEscav + newEscav);

        for (let k = 0; k < nValas; k++) {
          const cy = (k - (nValas - 1) / 2) * spY;
          if (prevExit) {
            addPipe(prevExit.x, prevExit.y, prevExit.z, curX, cy, zTuboInvert, res.tubulacoes.dnFiltroDisposicaoMm, `Ramal -> Vala #${k + 1}`);
          }
          layout.unidades.push({
            id: `vala_${k + 1}`,
            tipo: 'ValaInfiltracao',
            nome: `Vala de Infiltração #${k + 1}`,
            xStart: r3(curX),
            xEnd: r3(curX + L),
            cx: r3(curX + L / 2),
            cy: r3(cy),
            lenInt: L,
            widInt: W,
            lenExt: L,
            widExt: W,
            zTopo: 0.0,
            zManta: r3(zManta),
            zTuboInvert: r3(zTuboInvert),
            zTuboCenter: r3(zTuboCenter),
            zTuboCenterEnd: r3(zTuboCenterEnd),
            zFundoInt: r3(zFundo),
            zFundoExt: r3(zFundo),
            dados: df
          });
        }
        curX += L;
      }
    }

    // Calcular bounding box geral
    let minX = -1.5, maxX = Math.max(curX + 1.0, 2.0);
    let minY = -1.5, maxY = 1.5;
    let minZ = -2.0, maxZ = 0.6;
    for (const u of layout.unidades) {
      minX = Math.min(minX, u.xStart - 1.2);
      maxX = Math.max(maxX, u.xEnd + 1.0);
      minY = Math.min(minY, u.cy - u.widExt / 2 - 0.8);
      maxY = Math.max(maxY, u.cy + u.widExt / 2 + 0.8);
      minZ = Math.min(minZ, u.zFundoExt - 0.3);
    }
    layout.bounds = {
      minX: r2(minX), maxX: r2(maxX),
      minY: r2(minY), maxY: r2(maxY),
      minZ: r2(minZ), maxZ: r2(maxZ)
    };

    return layout;
  }

  // ---------------------------------------------------------------------------
  // 7. LISTA DETALHADA DE MATERIAIS E QUANTITATIVOS PARA ORÇAMENTO
  // ---------------------------------------------------------------------------
  function gerarListaMateriais(res) {
    const porUnidade = [];
    const itens = [];
    const tubosPorDN = {}; // dnMm -> metros lineares (tubos lisos externos + internos)
    let tuboPerfuradoM = 0;
    let dnTuboPerfurado = res.tubulacoes.dnFiltroDisposicaoMm || 100;
    let qtdTes = 0;
    let qtdCapsLimpeza = 0;
    let qtdChapinsVent = 0;
    let qtdTampoes60 = 0;
    let qtdTampasCaixas = 0;
    let areaImpermTotal = 0;
    let volReaterroTotal = 0;
    let volBrita45 = 0;
    let volBrita3 = 0;
    let volCamadaArenosa = 0;
    let areaFundoFalso = 0;

    function addTubo(dn, compM) {
      if (!compM || compM <= 0) return;
      const k = Number(dn) || 100;
      tubosPorDN[k] = (tubosPorDN[k] || 0) + compM;
    }

    // 1. Tubulações externas de interconexão
    for (const p of res.layout3D.tubulacoes) {
      const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1, p.z2 - p.z1);
      addTubo(p.dnMm, len);
    }

    // 2. Percorrer unidades do layout3D para materiais internos e por unidade
    const aggPorTipo = new Map();
    function regUnidade(chave, nome, esc, conc, brita, imp, geo) {
      if (!aggPorTipo.has(chave)) {
        aggPorTipo.set(chave, { unidade: nome, escavacaoM3: 0, concretoM3: 0, britaM3: 0, impermeabM2: 0, geotextilM2: 0 });
      }
      const r = aggPorTipo.get(chave);
      r.escavacaoM3 = r2(r.escavacaoM3 + esc);
      r.concretoM3 = r2(r.concretoM3 + conc);
      r.britaM3 = r2(r.britaM3 + brita);
      r.impermeabM2 = r2(r.impermeabM2 + imp);
      r.geotextilM2 = r2(r.geotextilM2 + geo);
    }

    if (res.caixaGordura) {
      const cg = res.caixaGordura;
      const imp = cg.forma === 'Cilíndrica'
        ? Math.PI * cg.diametroM * cg.alturaTotalM + Math.PI * Math.pow(cg.diametroM / 2, 2)
        : 2 * (cg.comprimentoM + cg.larguraM) * cg.alturaTotalM + cg.comprimentoM * cg.larguraM;
      areaImpermTotal += imp;
      qtdTampasCaixas += 1;
      volReaterroTotal += cg.quantitativos.volEscavacaoM3 * 0.20;
      if (cg.forma === 'Cilíndrica') {
        addTubo(cg.dnSaidaMm, 0.35 + cg.alturaSubmersaSeptoM);
        qtdTes += 1;
      }
      regUnidade('CG', cg.nome, cg.quantitativos.volEscavacaoM3, cg.quantitativos.volConcretoM3, 0, imp, 0);
    }

    if (res.tanqueSeptico) {
      const ts = res.tanqueSeptico;
      const nP = ts.numTanquesParalelo;
      const impUnit = ts.geometriaTipo === 'Cilíndrico'
        ? Math.PI * ts.diametroM * ts.alturaTotalInternaM + Math.PI * Math.pow(ts.diametroM / 2, 2)
        : 2 * (ts.comprimentoM + ts.larguraM) * ts.alturaTotalInternaM + ts.comprimentoM * ts.larguraM;
      const imp = impUnit * nP;
      areaImpermTotal += imp;
      qtdTampoes60 += (ts.geometriaTipo === 'Cilíndrico' ? 1 : 2) * nP;
      volReaterroTotal += ts.quantitativos.volEscavacaoM3 * 0.18;

      // Tubulações internas TS (tê entrada, tê saída, tubo-guia lodo)
      addTubo(res.tubulacoes.dnEntradaMm, (0.45 + ts.imersaoEntradaM + 0.15) * nP);
      addTubo(res.tubulacoes.dnTanqueFiltroMm, (0.45 + ts.imersaoSaidaM + 0.15) * nP);
      qtdTes += 2 * nP;
      if (ts.possuiTuboGuiaLodo) {
        addTubo(150, (ts.folgaArM + ts.espLajeTopoM + ts.profundidadeTuboGuiaM + 0.10) * nP);
        qtdCapsLimpeza += nP;
      }
      regUnidade('TS', nP > 1 ? `Tanque Séptico (${nP}×)` : 'Tanque Séptico', ts.quantitativos.volEscavacaoM3, ts.quantitativos.volConcretoM3, 0, imp, 0);
    }

    if (res.filtroAnaerobio) {
      const fa = res.filtroAnaerobio;
      const imp = fa.geometriaTipo === 'Cilíndrico'
        ? Math.PI * fa.diametroM * fa.alturaTotalInternaM + Math.PI * Math.pow(fa.diametroM / 2, 2)
        : 2 * (fa.comprimentoM + fa.larguraM) * fa.alturaTotalInternaM + fa.comprimentoM * fa.larguraM;
      areaImpermTotal += imp;
      areaFundoFalso += fa.areaRealM2;
      volBrita45 += fa.quantitativos.volBritaM3;
      qtdTampoes60 += 1;
      volReaterroTotal += fa.quantitativos.volEscavacaoM3 * 0.18;

      const lFA = fa.comprimentoM || fa.diametroM;
      addTubo(res.tubulacoes.dnTanqueFiltroMm, lFA / 2 + 0.25);
      addTubo(Math.max(res.tubulacoes.dnTanqueFiltroMm, 150), (fa.alturaTotalInternaM - 0.15) * fa.numDescidasDistribuicao);
      addTubo(res.tubulacoes.dnFiltroDisposicaoMm, 0.40);
      qtdTes += fa.numDescidasDistribuicao;
      qtdCapsLimpeza += fa.numDescidasDistribuicao;
      regUnidade('FA', 'Filtro Anaeróbio', fa.quantitativos.volEscavacaoM3, fa.quantitativos.volConcretoM3, fa.quantitativos.volBritaM3, imp, 0);
    }

    if (res.caixaInspecao) {
      const ci = res.caixaInspecao;
      const imp = 2 * (ci.comprimentoM + ci.larguraM) * ci.profundidadeM + ci.comprimentoM * ci.larguraM;
      areaImpermTotal += imp;
      qtdTampasCaixas += 1;
      volReaterroTotal += ci.quantitativos.volEscavacaoM3 * 0.20;
      regUnidade('CI', ci.nome, ci.quantitativos.volEscavacaoM3, ci.quantitativos.volConcretoM3, 0, imp, 0);
    }

    if (res.disposicaoFinal) {
      const df = res.disposicaoFinal;
      if (df.tipo === 'Sumidouro') {
        volBrita3 += df.quantitativos.volBritaM3;
        qtdTampoes60 += df.quantidadeSumidouros;
        if (df.regiaoArenosa) {
          const rExt = df.diametroSumidouroM / 2 + df.espParedeM;
          const rEnv = rExt + 0.50;
          volCamadaArenosa += Math.PI * (rEnv * rEnv - rExt * rExt) * df.profundidadeTotalSumidouroM * df.quantidadeSumidouros;
        } else {
          volReaterroTotal += df.quantitativos.volEscavacaoM3 * 0.15;
        }
        regUnidade('DF', `${df.quantidadeSumidouros}× Sumidouro`, df.quantitativos.volEscavacaoM3, df.quantitativos.volConcretoM3, df.quantitativos.volBritaM3, 0, df.quantitativos.areaGeotextilM2);
      } else {
        volBrita3 += df.quantitativos.volBritaM3;
        volReaterroTotal += df.larguraValaM * df.alturaReaterroM * df.comprimentoTotalInstaladoM;
        tuboPerfuradoM += df.comprimentoTotalInstaladoM;
        // 2 chaminés de ventilação por vala (do tubo até +0,30 m acima do TN)
        const hVent = df.alturaReaterroM + 0.15 + 0.30;
        addTubo(dnTuboPerfurado, 2 * df.quantidadeValas * hVent);
        qtdTes += 2 * df.quantidadeValas;
        qtdChapinsVent += 2 * df.quantidadeValas;
        regUnidade('DF', `${df.quantidadeValas}× Valas de Infiltração`, df.quantitativos.volEscavacaoM3, 0, df.quantitativos.volBritaM3, 0, df.quantitativos.areaGeotextilM2);
      }
    }

    for (const v of aggPorTipo.values()) porUnidade.push(v);

    // Montar tabela estruturada de itens de orçamento
    const volEscav = res.quantitativosTotais.volEscavacaoM3;
    const volReat = r2(Math.min(volEscav, volReaterroTotal));
    const volBotaFora = r2(Math.max(0, volEscav - volReat));

    // Categoria 1: Movimento de Terra
    if (volEscav > 0) {
      itens.push({ id: 'escavacao', categoria: '1. Movimento de Terra', descricao: 'Escavação de cavas e valas (solo comum)', unidade: 'm³', quantidade: volEscav, obs: 'Inclui folga lateral construtiva' });
    }
    if (volReat > 0) {
      itens.push({ id: 'reaterro', categoria: '1. Movimento de Terra', descricao: 'Reaterro de solo sobre valas e entorno das unidades', unidade: 'm³', quantidade: volReat, obs: 'Sem compactação mecânica sobre valas/sumidouros' });
    }
    if (volBotaFora > 0) {
      itens.push({ id: 'bota_fora', categoria: '1. Movimento de Terra', descricao: 'Remoção / bota-fora de solo excedente', unidade: 'm³', quantidade: volBotaFora, obs: 'Volume geométrico (sem fator de empolamento)' });
    }

    // Categoria 2: Estruturas, Concreto e Impermeabilização
    if (res.quantitativosTotais.volConcretoM3 > 0) {
      itens.push({ id: 'concreto', categoria: '2. Estruturas e Impermeabilização', descricao: 'Concreto armado / anéis pré-moldados (paredes, lajes e septos)', unidade: 'm³', quantidade: res.quantitativosTotais.volConcretoM3, obs: 'fck ≥ 25 MPa, estanque (aditivo impermeabilizante)' });
    }
    if (areaImpermTotal > 0) {
      itens.push({ id: 'impermeab', categoria: '2. Estruturas e Impermeabilização', descricao: 'Impermeabilização interna de tanques e caixas', unidade: 'm²', quantidade: r2(areaImpermTotal), obs: 'Argamassa polimérica / cristalizante (paredes + fundo)' });
    }
    if (areaFundoFalso > 0) {
      itens.push({ id: 'fundo_falso', categoria: '2. Estruturas e Impermeabilização', descricao: 'Laje perfurada de fundo falso (Filtro Anaeróbio)', unidade: 'm²', quantidade: r2(areaFundoFalso), obs: 'Furos Ø 2,5 cm (≥ 5% da área)' });
    }
    if (qtdTampoes60 > 0) {
      itens.push({ id: 'tampao_60', categoria: '2. Estruturas e Impermeabilização', descricao: 'Tampão hermético de inspeção Ø 0,60 m', unidade: 'un', quantidade: qtdTampoes60, obs: 'Ferro fundido ou concreto armado com vedação' });
    }
    if (qtdTampasCaixas > 0) {
      itens.push({ id: 'tampa_caixa', categoria: '2. Estruturas e Impermeabilização', descricao: 'Tampa hermética removível (Caixa de Gordura / C.I.)', unidade: 'un', quantidade: qtdTampasCaixas, obs: 'Fácil abertura ao nível do piso/terreno' });
    }

    // Categoria 3: Meios Filtrantes, Drenagem e Geossintéticos
    if (volBrita45 > 0) {
      itens.push({ id: 'brita_45', categoria: '3. Meios Filtrantes e Drenagem', descricao: 'Brita nº 4 ou nº 5 lavada (Meio filtrante FA)', unidade: 'm³', quantidade: r2(volBrita45), obs: 'Granulometria uniforme 5,0 a 7,5 cm, isenta de finos' });
    }
    if (volBrita3 > 0) {
      itens.push({ id: 'brita_3', categoria: '3. Meios Filtrantes e Drenagem', descricao: 'Brita nº 3 lavada (Valas de infiltração / fundo Sumidouro)', unidade: 'm³', quantidade: r2(volBrita3), obs: 'Material limpo para percolação' });
    }
    if (res.quantitativosTotais.areaGeotextilM2 > 0) {
      const geoComPerda = r2(res.quantitativosTotais.areaGeotextilM2 * 1.10);
      itens.push({ id: 'geotextil', categoria: '3. Meios Filtrantes e Drenagem', descricao: 'Manta geotêxtil não-tecida (tipo Bidim)', unidade: 'm²', quantidade: geoComPerda, obs: `Área líquida ${res.quantitativosTotais.areaGeotextilM2.toFixed(2)} m² + 10% transpasse` });
    }
    if (volCamadaArenosa > 0) {
      itens.push({ id: 'solo_filtrante', categoria: '3. Meios Filtrantes e Drenagem', descricao: 'Solo selecionado p/ camada filtrante envolvente (0,50 m)', unidade: 'm³', quantidade: r2(volCamadaArenosa), obs: 'Mitigação em região arenosa (K < 500 min/m)' });
    }

    // Categoria 4: Tubulações e Conexões PVC
    for (const dn of Object.keys(tubosPorDN).map(Number).sort((a, b) => a - b)) {
      const comp = r2(tubosPorDN[dn] * 1.05); // +5% perda/cortes
      const barras = Math.ceil(comp / 6.0);
      itens.push({
        id: `tubo_dn${dn}`,
        categoria: '4. Tubulações e Conexões PVC',
        descricao: `Tubo PVC Esgoto Série R — DN ${dn} mm`,
        unidade: 'm',
        quantidade: comp,
        obs: `Interno + externo (+5% cortes) ≈ ${barras} barra(s) de 6 m`
      });
    }
    if (tuboPerfuradoM > 0) {
      const compPerf = r2(tuboPerfuradoM);
      const barrasPerf = Math.ceil(compPerf / 6.0);
      itens.push({
        id: `tubo_perf_dn${dnTuboPerfurado}`,
        categoria: '4. Tubulações e Conexões PVC',
        descricao: `Tubo PVC Perfurado p/ Drenagem — DN ${dnTuboPerfurado} mm`,
        unidade: 'm',
        quantidade: compPerf,
        obs: `Orifícios Ø 10 mm ≈ ${barrasPerf} barra(s) de 6 m`
      });
    }
    if (qtdTes > 0) {
      itens.push({ id: 'te_sanitario', categoria: '4. Tubulações e Conexões PVC', descricao: 'Tê sanitário PVC Série R (entradas, saídas e ventilações)', unidade: 'un', quantidade: qtdTes, obs: 'Compatível com os DNs adotados' });
    }
    if (qtdCapsLimpeza > 0) {
      itens.push({ id: 'cap_limpeza', categoria: '4. Tubulações e Conexões PVC', descricao: 'Cap PVC com anel de borracha p/ tubo-guia de limpeza', unidade: 'un', quantidade: qtdCapsLimpeza, obs: 'Vedação removível no topo do tubo-guia' });
    }
    if (qtdChapinsVent > 0) {
      itens.push({ id: 'chapim_vent', categoria: '4. Tubulações e Conexões PVC', descricao: 'Terminal / chapim de ventilação com tela anti-inseto', unidade: 'un', quantidade: qtdChapinsVent, obs: '2 unidades por vala de infiltração (+0,30 m acima TN)' });
    }

    return { porUnidade, itens };
  }

  // ---------------------------------------------------------------------------
  // FUNÇÃO PRINCIPAL: CALCULAR SISTEMA ETE COMPLETO
  // ---------------------------------------------------------------------------
  function calcularSistemaETE(params) {
    const setoresCalc = (params.setores || []).map((s) => {
      const tip = Normas.buscarTipologia(s.tipologiaId);
      const qtd = s.modoPopulacao === 'area'
        ? Math.max(1, r2((Number(s.areaM2) || 100) / Math.max(0.5, Number(s.m2PorUnidade) || tip.m2PorUnidade)))
        : Math.max(1, Number(s.quantidadeUnidades) || 1);
      const q = Math.max(0.1, Number(s.q) || tip.q);
      const lf = Math.max(0.01, Number(s.lf) || tip.lf);
      const dbo = Number(s.dbo) || tip.dbo;
      return {
        ...s,
        tipologiaNome: tip.nome,
        unidadeLabel: tip.unidade,
        quantidadeFinal: qtd,
        q,
        lf,
        dbo,
        vazaoDiariaL: r2(qtd * q),
        lodoFrescoL: r2(qtd * lf),
        cargaDboG: r2(qtd * dbo)
      };
    });

    const somaVazao = setoresCalc.reduce((acc, s) => acc + s.vazaoDiariaL, 0);
    const somaLodo = setoresCalc.reduce((acc, s) => acc + s.lodoFrescoL, 0);
    const somaDboG = setoresCalc.reduce((acc, s) => acc + s.cargaDboG, 0);
    const totalUnidades = setoresCalc.reduce((acc, s) => acc + s.quantidadeFinal, 0) || 1;

    const vazaoDiariaL = params.sobrescreverVazao && Number(params.vazaoCustomL) > 0
      ? Number(params.vazaoCustomL)
      : Math.max(100, somaVazao);
    const lodoFrescoTotalL = params.sobrescreverVazao && Number(params.lodoCustomL) > 0
      ? Number(params.lodoCustomL)
      : Math.max(1, somaLodo);

    const totais = {
      totalUnidades: r2(totalUnidades),
      vazaoDiariaL: r2(vazaoDiariaL),
      vazaoDiariaM3: r3(vazaoDiariaL / 1000),
      lodoFrescoTotalL: r2(lodoFrescoTotalL),
      cargaDboKg: r3(somaDboG / 1000),
      contribMediaQ: r2(vazaoDiariaL / totalUnidades),
      contribMediaLf: r3(lodoFrescoTotalL / totalUnidades)
    };

    const caixaGordura = calcularCaixaGordura(params);
    const tanqueSeptico = calcularTanqueSeptico(params, totais);
    const filtroAnaerobio = calcularFiltroAnaerobio(params, totais);
    const disposicaoFinal = calcularDisposicaoFinal(params, totais);
    const caixaInspecao = calcularCaixaInspecao(params, disposicaoFinal);

    const dnE = Number(params.dnEntradaMm) || 100;
    const dnTF = Number(params.dnTanqueFiltroMm) || 100;
    const dnFD = Number(params.dnFiltroDisposicaoMm) || 100;
    const decliv = Number(params.declividadeTubosPct) || 1.0;

    const tubulacoes = {
      dnEntradaMm: dnE,
      dnTanqueFiltroMm: dnTF,
      dnFiltroDisposicaoMm: dnFD,
      declividadePct: decliv,
      desnivelTSCm: params.normaBase === 'NBR17076' ? 10.0 : 5.0,
      conforme: dnE >= 100 && dnTF >= 100 && dnFD >= 100,
      mensagemConformidade: dnE >= 100 && dnTF >= 100 && dnFD >= 100
        ? 'Todas as tubulações principais atendem ao diâmetro mínimo normativo (DN 100 mm).'
        : 'ATENÇÃO: Recomenda-se diâmetro mínimo de DN 100 mm para tubulações principais de esgoto sanitário.'
    };

    // Consolidar quantitativos globais
    const qAll = [caixaGordura, tanqueSeptico, filtroAnaerobio, caixaInspecao, disposicaoFinal]
      .filter(Boolean)
      .map((u) => u.quantitativos || {});
    const quantitativosTotais = {
      volConcretoM3: r2(qAll.reduce((a, q) => a + (q.volConcretoM3 || 0), 0)),
      volEscavacaoM3: r2(qAll.reduce((a, q) => a + (q.volEscavacaoM3 || 0), 0)),
      volBritaM3: r2(qAll.reduce((a, q) => a + (q.volBritaM3 || 0), 0)),
      areaGeotextilM2: r2(qAll.reduce((a, q) => a + (q.areaGeotextilM2 || 0), 0))
    };

    const resultado = {
      projeto: params.projeto || {},
      normaBase: params.normaBase || 'NBR17076',
      normaLabel: params.normaBase === 'NBR17076'
        ? 'ABNT NBR 17076:2024 (Versão corrigida 2025) + NBR 8160'
        : 'ABNT NBR 7229:1993 + ABNT NBR 13969:1997 + NBR 8160',
      params,
      setores: setoresCalc,
      totais,
      caixaGordura,
      tanqueSeptico,
      filtroAnaerobio,
      caixaInspecao,
      disposicaoFinal,
      tubulacoes,
      quantitativosTotais,
      alertasGlobais: [
        ...(tanqueSeptico ? tanqueSeptico.alertas : []),
        ...(filtroAnaerobio ? filtroAnaerobio.alertas : []),
        ...(disposicaoFinal ? disposicaoFinal.alertas : [])
      ]
    };

    resultado.layout3D = construirLayout3D(resultado);
    resultado.orcamento = gerarListaMateriais(resultado);
    return resultado;
  }

  ETE.Calculos = {
    calcularSistemaETE,
    calcularCaixaGordura,
    calcularTanqueSeptico,
    calcularFiltroAnaerobio,
    calcularCaixaInspecao,
    calcularDisposicaoFinal
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ETE.Calculos;
  }
})(typeof window !== 'undefined' ? window : globalThis);
