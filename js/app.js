/**
 * SaneaBIM — Controlador Principal da Interface
 */
(function () {
  'use strict';

  const { Normas, Calculos, IFCGenerator, Viewer3D, SVGDrawings, Memorial } = window.ETE;

  // Estado dos setores da edificação (Uso Misto)
  let setores = [
    {
      id: 1,
      nome: 'Setor 1 — Residência Principal',
      tipologiaId: 'res_medio',
      modoPopulacao: 'direta', // 'direta' ou 'area'
      areaM2: 150,
      m2PorUnidade: 15,
      quantidadeUnidades: 6,
      q: 130,
      lf: 1.0,
      dbo: 45
    }
  ];
  let nextSetorId = 2;
  let ultimoResultado = null;
  let viewer = null;
  let primeiraCarga3D = true;
  let precosUnitarios = {}; // id_item -> preço unitário em R$

  const $ = (id) => document.getElementById(id);

  function fmt(v, d = 2) {
    return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtBRL(v) {
    return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function showToast(msg) {
    const region = $('toastRegion');
    if (!region) return;
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.innerHTML = `<span class="toast-dot"></span><span>${msg}</span>`;
    region.appendChild(el);
    requestAnimationFrame(() => el.classList.add('visible'));
    setTimeout(() => {
      el.classList.remove('visible');
      setTimeout(() => el.remove(), 260);
    }, 3000);
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Arquivo gerado: ${filename}`);
  }

  // ---------------------------------------------------------------------------
  // RENDERIZAÇÃO DOS SETORES (USO MISTO)
  // ---------------------------------------------------------------------------
  function renderSetores() {
    const container = $('setoresContainer');
    const normaBase = $('normaBase').value;

    const optionsHtml = (selectedId) => {
      const grupos = { 'Ocupantes Permanentes': [], 'Ocupantes Temporários': [] };
      for (const t of Normas.TABELA_CONTRIBUICOES) {
        if (normaBase === 'NBR7229' && !t.normas.includes('NBR7229')) continue;
        grupos[t.categoria].push(t);
      }
      return Object.entries(grupos)
        .map(([cat, items]) =>
          `<optgroup label="${cat}">${items
            .map((t) => `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.nome}</option>`)
            .join('')}</optgroup>`
        )
        .join('');
    };

    container.innerHTML = setores
      .map((s, idx) => {
        const tip = Normas.buscarTipologia(s.tipologiaId);
        const qtdEst = s.modoPopulacao === 'area'
          ? Math.max(1, Math.round((s.areaM2 / Math.max(0.5, s.m2PorUnidade)) * 10) / 10)
          : s.quantidadeUnidades;
        const vaz = qtdEst * s.q;
        return `
          <div class="setor-card" data-idx="${idx}">
            <div class="setor-head">
              <span class="setor-badge">Setor #${idx + 1}</span>
              ${setores.length > 1 ? `<button type="button" class="btn btn-danger-ghost btn-del-setor" data-idx="${idx}" title="Remover setor">🗑️ Remover</button>` : ''}
            </div>
            <div class="field">
              <label>Identificação</label>
              <input type="text" class="inp-s-nome" data-idx="${idx}" value="${s.nome}" />
            </div>
            <div class="field">
              <label>Tipologia / Uso</label>
              <select class="inp-s-tip" data-idx="${idx}">${optionsHtml(s.tipologiaId)}</select>
            </div>
            <div class="row-2">
              <div class="field">
                <label>Modo de Ocupação</label>
                <select class="inp-s-modo" data-idx="${idx}">
                  <option value="direta" ${s.modoPopulacao === 'direta' ? 'selected' : ''}>Contagem Direta (N)</option>
                  <option value="area" ${s.modoPopulacao === 'area' ? 'selected' : ''}>Por Área (m²)</option>
                </select>
              </div>
              ${s.modoPopulacao === 'direta'
                ? `<div class="field"><label>Qtd. ${tip.unidade}(s)</label><input type="number" class="inp-s-qtd" data-idx="${idx}" min="1" step="1" value="${s.quantidadeUnidades}" /></div>`
                : `<div class="field"><label>Área Construída (m²)</label><input type="number" class="inp-s-area" data-idx="${idx}" min="5" step="10" value="${s.areaM2}" /></div>`}
            </div>
            ${s.modoPopulacao === 'area'
              ? `<div class="field"><label>Densidade (m² por ${tip.unidade.toLowerCase()}) — Padrão: ${tip.m2PorUnidade}</label><input type="number" class="inp-s-m2u" data-idx="${idx}" min="0.5" step="0.5" value="${s.m2PorUnidade}" /></div>`
              : ''}
            <div class="row-2">
              <div class="field">
                <label>Contrib. q (L/${tip.unidade.toLowerCase()}.d)</label>
                <input type="number" class="inp-s-q" data-idx="${idx}" min="1" step="5" value="${s.q}" />
              </div>
              <div class="field">
                <label>Lodo L<sub>f</sub> (L/${tip.unidade.toLowerCase()}.d)</label>
                <input type="number" class="inp-s-lf" data-idx="${idx}" min="0.01" step="0.05" value="${s.lf}" />
              </div>
            </div>
            <div class="setor-info">
              Ocupação: <strong>${fmt(qtdEst, 1)} ${tip.unidade.toLowerCase()}(s)</strong> &bull; Contribuição: <strong>${fmt(vaz, 0)} L/dia</strong>
            </div>
          </div>
        `;
      })
      .join('');

    // Eventos dos setores
    container.querySelectorAll('.btn-del-setor').forEach((btn) => {
      btn.addEventListener('click', () => {
        setores.splice(Number(btn.dataset.idx), 1);
        renderSetores();
        recalcular();
      });
    });

    container.querySelectorAll('.inp-s-nome').forEach((el) => {
      el.addEventListener('input', () => { setores[el.dataset.idx].nome = el.value; recalcular(); });
    });

    container.querySelectorAll('.inp-s-tip').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.dataset.idx);
        const tip = Normas.buscarTipologia(el.value);
        setores[idx].tipologiaId = tip.id;
        setores[idx].q = tip.q;
        setores[idx].lf = tip.lf;
        setores[idx].dbo = tip.dbo;
        setores[idx].m2PorUnidade = tip.m2PorUnidade;
        renderSetores();
        recalcular();
      });
    });

    container.querySelectorAll('.inp-s-modo').forEach((el) => {
      el.addEventListener('change', () => {
        setores[el.dataset.idx].modoPopulacao = el.value;
        renderSetores();
        recalcular();
      });
    });

    container.querySelectorAll('.inp-s-qtd').forEach((el) => {
      el.addEventListener('input', () => { setores[el.dataset.idx].quantidadeUnidades = Math.max(1, Number(el.value) || 1); recalcular(false); });
    });
    container.querySelectorAll('.inp-s-area').forEach((el) => {
      el.addEventListener('input', () => { setores[el.dataset.idx].areaM2 = Math.max(1, Number(el.value) || 1); recalcular(false); });
    });
    container.querySelectorAll('.inp-s-m2u').forEach((el) => {
      el.addEventListener('input', () => { setores[el.dataset.idx].m2PorUnidade = Math.max(0.5, Number(el.value) || 1); recalcular(false); });
    });
    container.querySelectorAll('.inp-s-q').forEach((el) => {
      el.addEventListener('input', () => { setores[el.dataset.idx].q = Math.max(1, Number(el.value) || 1); recalcular(false); });
    });
    container.querySelectorAll('.inp-s-lf').forEach((el) => {
      el.addEventListener('input', () => { setores[el.dataset.idx].lf = Math.max(0.01, Number(el.value) || 0.01); recalcular(false); });
    });
  }

  // ---------------------------------------------------------------------------
  // COLETA DE PARÂMETROS DO FORMULÁRIO
  // ---------------------------------------------------------------------------
  function coletarParametros() {
    const profTS = Number($('profTSManual').value) || 0;
    return {
      normaBase: $('normaBase').value,
      projeto: {
        nome: $('projNome').value.trim(),
        cliente: $('projCliente').value.trim(),
        responsavel: $('projResp').value.trim(),
        crea: $('projCrea').value.trim()
      },
      unidades: {
        caixaGordura: $('modCaixaGordura').checked,
        tanqueSeptico: $('modTanqueSeptico').checked,
        filtroAnaerobio: $('modFiltroAnaerobio').checked,
        caixaInspecao: $('modCaixaInspecao').checked,
        disposicaoFinal: $('modDisposicaoFinal').checked
      },
      setores: setores.map((s) => ({ ...s })),
      sobrescreverVazao: $('sobrescreverVazao').checked,
      vazaoCustomL: Number($('vazaoCustomL').value) || 0,
      lodoCustomL: Number($('lodoCustomL').value) || 0,
      caixaGordura: {
        tipo: $('cgTipo').value,
        modo: $('cgModo').value,
        qtdCozinhas: Number($('cgQtdCozinhas').value) || 1,
        pessoasCozinha: Number($('cgPessoas').value) || 50,
        alturaUtilM: Number($('cgAlturaUtil').value) || 0.65
      },
      formaTanque: $('formaTanque').value,
      temperaturaMediaC: Number($('tempMedia').value) || 18,
      intervaloLimpezaAnos: Number($('intervaloLimpeza').value) || 1,
      numTanquesParalelo: Number($('numTanquesParalelo').value) || 1,
      relacaoLW_TS: Number($('relacaoLW').value) || 2.0,
      numeroCamarasTS: Number($('numCamarasTS').value) || 2,
      profundidadeTSAdotadaM: profTS > 0 ? profTS : null,
      indiceVaziosFiltro: Number($('ivFiltro').value) || 1.6,
      alturaLeitoFiltroM: Number($('hLeitoFiltro').value) || 1.2,
      alturaFundoFalsoM: Number($('hFundoFalso').value) || 0.5,
      tipoDisposicao: $('tipoDisposicao').value,
      taxaPercolacaoMinM: Number($('taxaPercolacao').value) || 400,
      diametroSumidouroM: Number($('diamSumidouro').value) || 2.0,
      alternanciaSumidouro: $('altSumidouro').value,
      larguraValaM: Number($('largVala').value) || 0.8,
      profundidadeValaM: Number($('profVala').value) || 0.8,
      alternanciaVala: $('altVala').value,
      dnEntradaMm: Number($('dnEntrada').value) || 100,
      dnTanqueFiltroMm: Number($('dnTSFA').value) || 100,
      dnFiltroDisposicaoMm: Number($('dnFADF').value) || 100,
      declividadeTubosPct: Number($('declivTubos').value) || 1.0
    };
  }

  // ---------------------------------------------------------------------------
  // RENDERIZAÇÃO DOS RESULTADOS NA INTERFACE
  // ---------------------------------------------------------------------------
  function renderFlowStrip(res) {
    const steps = ['<span class="flow-step">🏠 Edificação</span>'];
    if (res.caixaGordura) steps.push(`<span class="flow-step alt">🧈 ${res.caixaGordura.codigo} (${res.caixaGordura.volumeRetencaoL} L)</span>`);
    if (res.tanqueSeptico) steps.push(`<span class="flow-step">🛢️ Tanque Séptico (${fmt(res.tanqueSeptico.volumeUtilM3)} m³)</span>`);
    if (res.filtroAnaerobio) steps.push(`<span class="flow-step green">🌿 Filtro Anaeróbio (${fmt(res.filtroAnaerobio.volumeUtilLeitoM3)} m³)</span>`);
    if (res.caixaInspecao) steps.push(`<span class="flow-step">🔍 ${res.caixaInspecao.sigla}</span>`);
    if (res.disposicaoFinal) {
      const df = res.disposicaoFinal;
      steps.push(
        df.tipo === 'Sumidouro'
          ? `<span class="flow-step alt">🕳️ ${df.quantidadeSumidouros}× Sumidouro (Ø${fmt(df.diametroSumidouroM)}m)</span>`
          : `<span class="flow-step alt">🌾 ${df.quantidadeValas}× Valas (${fmt(df.comprimentoPorValaM)}m)</span>`
      );
    }
    $('flowStrip').innerHTML = steps.join('<span class="flow-arrow">➔</span>');
  }

  function renderKPIs(res) {
    const t = res.totais;
    const ts = res.tanqueSeptico;
    const fa = res.filtroAnaerobio;
    const df = res.disposicaoFinal;
    const q = res.quantitativosTotais;

    const cards = [
      `<div class="kpi-card">
        <div class="kpi-label">Vazão Diária (V<sub>d</sub>)</div>
        <div class="kpi-value">${fmt(t.vazaoDiariaL, 0)} L/d</div>
        <div class="kpi-sub">${fmt(t.vazaoDiariaM3, 2)} m³/dia &bull; ${fmt(t.cargaDboKg, 2)} kgDBO/d</div>
      </div>`
    ];

    if (ts) {
      cards.push(`
      <div class="kpi-card">
        <div class="kpi-label">Tanque Séptico</div>
        <div class="kpi-value">${fmt(ts.volumeUtilM3, 2)} m³</div>
        <div class="kpi-sub">${ts.geometriaTipo === 'Cilíndrico' ? `Ø${fmt(ts.diametroM)} × h=${fmt(ts.profundidadeAdotadaM)}m` : `${fmt(ts.comprimentoM)}×${fmt(ts.larguraM)}×${fmt(ts.profundidadeAdotadaM)}m`}</div>
      </div>`);
    }

    if (fa) {
      cards.push(`
      <div class="kpi-card">
        <div class="kpi-label">Filtro Anaeróbio</div>
        <div class="kpi-value">${fmt(fa.volumeUtilLeitoM3, 2)} m³</div>
        <div class="kpi-sub">A=${fmt(fa.areaRealM2)} m² &bull; H=${fmt(fa.alturaTotalInternaM)}m</div>
      </div>`);
    }

    if (df) {
      cards.push(`
      <div class="kpi-card">
        <div class="kpi-label">${df.tipo}</div>
        <div class="kpi-value">${fmt(df.areaInfiltracaoNecessariaM2, 1)} m²</div>
        <div class="kpi-sub">${df.tipo === 'Sumidouro' ? `${df.quantidadeSumidouros}× Ø${fmt(df.diametroSumidouroM)} × h=${fmt(df.profundidadeUtilSumidouroM)}m` : `${df.quantidadeValas}× L=${fmt(df.comprimentoPorValaM)}m`}</div>
      </div>`);
    }

    cards.push(`
      <div class="kpi-card">
        <div class="kpi-label">Quantitativo Obra</div>
        <div class="kpi-value">${fmt(q.volEscavacaoM3, 1)} m³</div>
        <div class="kpi-sub">Escav. &bull; Conc: ${fmt(q.volConcretoM3, 1)}m³ &bull; Brita: ${fmt(q.volBritaM3, 1)}m³</div>
      </div>`);

    $('kpiGrid').innerHTML = cards.join('');
  }

  function renderAlertas(res) {
    $('alertStack').innerHTML = res.alertasGlobais
      .map((a) => `<div class="alert-item">⚠️ ${a}</div>`)
      .join('');
  }

  function renderResumoCards(res) {
    const cards = [];

    if (res.caixaGordura) {
      const cg = res.caixaGordura;
      cards.push(`
        <div class="panel-card">
          <h3>🧈 ${cg.nome} <span class="badge-norma">NBR 8160 / 17076</span></h3>
          <table class="kv-table">
            <tr><th>Volume de Retenção</th><td>${fmt(cg.volumeRetencaoL, 0)} L (${fmt(cg.volumeRetencaoM3, 3)} m³)</td></tr>
            <tr><th>Geometria</th><td>${cg.forma}</td></tr>
            <tr><th>Dimensões Internas</th><td>${cg.forma === 'Cilíndrica' ? `Ø = ${fmt(cg.diametroM)} m` : `L = ${fmt(cg.comprimentoM)} m × W = ${fmt(cg.larguraM)} m`}</td></tr>
            <tr><th>Altura Útil / Total</th><td>${fmt(cg.alturaUtilM)} m / ${fmt(cg.alturaTotalM)} m</td></tr>
            <tr><th>Parte Submersa Septo</th><td>${fmt(cg.alturaSubmersaSeptoM)} m</td></tr>
            <tr><th>Saída Nominal</th><td>DN ${cg.dnSaidaMm} mm</td></tr>
          </table>
        </div>
      `);
    }

    if (res.tanqueSeptico) {
      const ts = res.tanqueSeptico;
      cards.push(`
        <div class="panel-card">
          <h3>🛢️ Tanque Séptico <span class="badge-norma">${ts.normaRef}</span></h3>
          <table class="kv-table">
            <tr><th>Volume Útil Calculado</th><td>${fmt(ts.volumeUtilL, 0)} L (${fmt(ts.volumeUtilM3)} m³)</td></tr>
            <tr><th>Período de Detenção (T) / Fator K</th><td>${fmt(ts.tempoDetencaoT)} dias (${ts.tempoDetencaoHoras} h) / K = ${ts.fatorLodoK} d</td></tr>
            <tr><th>Geometria / Câmaras</th><td>${ts.geometriaTipo} (${ts.numeroCamaras} câmara(s))</td></tr>
            <tr><th>Dimensões Internas</th><td>${ts.geometriaTipo === 'Cilíndrico' ? `Ø = ${fmt(ts.diametroM)} m` : `L = ${fmt(ts.comprimentoM)} m × W = ${fmt(ts.larguraM)} m (L/W=${fmt(ts.relacaoLW)})`}</td></tr>
            <tr><th>Profundidade Útil (h<sub>u</sub>)</th><td>${fmt(ts.profundidadeAdotadaM)} m (faixa: ${fmt(ts.profundidadeMinM)}–${fmt(ts.profundidadeMaxM)} m)</td></tr>
            <tr><th>Altura Total Interna / Folga</th><td>${fmt(ts.alturaTotalInternaM)} m (folga ≥ ${fmt(ts.folgaArM)} m)</td></tr>
            <tr><th>Desnível Entrada × Saída</th><td>${fmt(ts.desnivelEntradaSaidaM * 100, 0)} cm | Tubo-guia: ${ts.possuiTuboGuiaLodo ? 'DN 150 mm' : 'Opcional'}</td></tr>
          </table>
        </div>
      `);
    }

    if (res.filtroAnaerobio) {
      const fa = res.filtroAnaerobio;
      cards.push(`
        <div class="panel-card">
          <h3>🌿 Filtro Anaeróbio <span class="badge-norma">${fa.normaRef}</span></h3>
          <table class="kv-table">
            <tr><th>Volume Útil do Leito</th><td>${fmt(fa.volumeUtilLeitoL, 0)} L (${fmt(fa.volumeUtilLeitoM3)} m³)</td></tr>
            <tr><th>Detenção (T<sub>filtro</sub>) / I<sub>v</sub></th><td>${fmt(fa.tempoDetencaoFiltroT)} dias (${fa.tempoDetencaoHoras} h) / I<sub>v</sub> = ${fmt(fa.indiceVaziosIv, 1)}</td></tr>
            <tr><th>Dimensões Internas</th><td>${fa.geometriaTipo === 'Cilíndrico' ? `Ø = ${fmt(fa.diametroM)} m` : `L = ${fmt(fa.comprimentoM)} m × W = ${fmt(fa.larguraM)} m`}</td></tr>
            <tr><th>Área Horizontal Real</th><td>${fmt(fa.areaRealM2)} m² (${fa.numDescidasDistribuicao} descida(s))</td></tr>
            <tr><th>Leito / Fundo Falso / Total</th><td>${fmt(fa.alturaLeitoM)} m / ${fmt(fa.alturaFundoFalsoM)} m / ${fmt(fa.alturaTotalInternaM)} m</td></tr>
            <tr><th>Furos Fundo Falso (Ø 2,5 cm)</th><td>≥ ${fa.numFurosFundoFalso} furos (5% da área)</td></tr>
          </table>
        </div>
      `);
    }

    if (res.disposicaoFinal) {
      const df = res.disposicaoFinal;
      if (df.tipo === 'Sumidouro') {
        cards.push(`
          <div class="panel-card">
            <h3>🕳️ Sumidouro <span class="badge-norma">${df.normaRef}</span></h3>
            <table class="kv-table">
              <tr><th>Percolação / Taxa Aplicação (K)</th><td>${fmt(df.taxaPercolacaoMinM, 0)} min/m &bull; ${fmt(df.taxaAplicacaoK, 3)} m³/m².d</td></tr>
              <tr><th>Área Infiltrativa Necessária</th><td>${fmt(df.areaInfiltracaoNecessariaM2)} m²</td></tr>
              <tr><th>Dimensões Unitárias</th><td>Ø = ${fmt(df.diametroSumidouroM)} m &bull; h<sub>u</sub> = ${fmt(df.profundidadeUtilSumidouroM)} m</td></tr>
              <tr><th>Quantidade Total de Poços</th><td>${df.quantidadeSumidouros} unidade(s) (espaç. ≥ 3,0 m)</td></tr>
              <tr><th>Regime de Alternância</th><td>${df.descAlternancia}</td></tr>
              <tr><th>Solo Arenoso (K &lt; 500)</th><td>${df.regiaoArenosa ? 'Sim — Camada envolvente 0,50 m (K.3.2)' : 'Não'}</td></tr>
            </table>
          </div>
        `);
      } else {
        cards.push(`
          <div class="panel-card">
            <h3>🌾 Valas de Infiltração <span class="badge-norma">${df.normaRef}</span></h3>
            <table class="kv-table">
              <tr><th>Percolação / Taxa Aplicação (K)</th><td>${fmt(df.taxaPercolacaoMinM, 0)} min/m &bull; ${fmt(df.taxaAplicacaoK, 3)} m³/m².d</td></tr>
              <tr><th>Área Infiltrativa Necessária</th><td>${fmt(df.areaInfiltracaoNecessariaM2)} m² (L<sub>base</sub> = ${fmt(df.comprimentoBaseM)} m)</td></tr>
              <tr><th>Quantidade × Comprimento</th><td>${df.quantidadeValas} valas × ${fmt(df.comprimentoPorValaM)} m (Total: ${fmt(df.comprimentoTotalInstaladoM)} m)</td></tr>
              <tr><th>Largura / Brita / Escavação</th><td>W = ${fmt(df.larguraValaM)} m &bull; Brita = ${fmt(df.profundidadeBritaM)} m &bull; H = ${fmt(df.profundidadeTotalEscavM)} m</td></tr>
              <tr><th>Espaçamento entre Eixos</th><td>${fmt(df.espacamentoEixosM)} m (mín. 2,00 m)</td></tr>
              <tr><th>Alternância</th><td>${df.descAlternancia}</td></tr>
            </table>
          </div>
        `);
      }
    }

    // Tabela consolidada de quantitativos
    const q = res.quantitativosTotais;
    cards.push(`
      <div class="panel-card full">
        <h3>📦 Quantitativos Estimados &amp; Tubulações <span class="badge-norma">BIM Qto</span></h3>
        <table class="data-table">
          <thead>
            <tr>
              <th>Item de Obra / Material</th>
              <th class="num">Quantidade Estimada</th>
              <th>Observação Normativa</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Escavação de solo (todas as unidades)</td><td class="num"><strong>${fmt(q.volEscavacaoM3)} m³</strong></td><td>Inclui folga lateral construtiva</td></tr>
            <tr><td>Concreto armado / pré-moldado</td><td class="num"><strong>${fmt(q.volConcretoM3)} m³</strong></td><td>Paredes, lajes de fundo, tampas e septos</td></tr>
            <tr><td>Brita (Filtro nº 4/5 e Disposição nº 3)</td><td class="num"><strong>${fmt(q.volBritaM3)} m³</strong></td><td>Granulometria limpa e isenta de finos</td></tr>
            <tr><td>Manta geotêxtil não-tecida</td><td class="num"><strong>${fmt(q.areaGeotextilM2)} m²</strong></td><td>Interface solo-brita / revestimento de valas</td></tr>
            <tr><td>Tubulações PVC Esgoto Série R</td><td class="num"><strong>DN ${res.tubulacoes.dnEntradaMm} / ${res.tubulacoes.dnTanqueFiltroMm} / ${res.tubulacoes.dnFiltroDisposicaoMm} mm</strong></td><td>Declividade ${fmt(res.tubulacoes.declividadePct, 1)}% — ${res.tubulacoes.mensagemConformidade}</td></tr>
          </tbody>
        </table>
      </div>
    `);

    $('resumoCards').innerHTML = cards.join('');
  }

  // ---------------------------------------------------------------------------
  // QUANTITATIVOS & ORÇAMENTO (TABELA EDITÁVEL + EXPORTAÇÃO CSV)
  // ---------------------------------------------------------------------------
  function atualizarTotaisOrcamento() {
    if (!ultimoResultado || !ultimoResultado.orcamento) return;
    const itens = ultimoResultado.orcamento.itens;
    const totCat = {};
    let totalGeral = 0;

    for (const it of itens) {
      const pu = Math.max(0, Number(precosUnitarios[it.id]) || 0);
      const sub = pu * it.quantidade;
      totCat[it.categoria] = (totCat[it.categoria] || 0) + sub;
      totalGeral += sub;
      const cell = document.querySelector(`[data-sub-id="${it.id}"]`);
      if (cell) cell.textContent = fmtBRL(sub);
    }

    for (const [cat, val] of Object.entries(totCat)) {
      const cell = document.querySelector(`[data-cat-sub="${cat}"]`);
      if (cell) cell.textContent = fmtBRL(val);
    }

    const totCell = $('orcTotalTableCell');
    if (totCell) totCell.textContent = fmtBRL(totalGeral);
    $('orcTotalGeral').textContent = fmtBRL(totalGeral);
  }

  function renderOrcamento(res) {
    const orc = res.orcamento;
    if (!orc) return;

    const modoOrc = $('chkModoOrcamento') ? $('chkModoOrcamento').checked : false;
    $('orcTotalBox').style.display = modoOrc ? 'block' : 'none';
    $('btnZerarPrecos').style.display = modoOrc ? 'inline-flex' : 'none';
    $('btnExportarCSV').textContent = modoOrc
      ? '📥 Exportar Orçamento (.csv / Excel)'
      : '📥 Exportar Quantitativos (.csv / Excel)';
    $('orcCardTitle').innerHTML = modoOrc
      ? '📋 Planilha de Quantitativos e Orçamento <span class="badge-norma">Base BIM / Orçamento</span>'
      : '📋 Lista Consolidada de Quantitativos <span class="badge-norma">Base BIM</span>';

    // Agrupar itens por categoria mantendo a ordem
    const grupos = new Map();
    for (const it of orc.itens) {
      if (!grupos.has(it.categoria)) grupos.set(it.categoria, []);
      grupos.get(it.categoria).push(it);
    }

    const colSpan = modoOrc ? 6 : 4;
    const rows = [];
    for (const [cat, lista] of grupos.entries()) {
      rows.push(`<tr class="orc-cat-row"><td colspan="${colSpan}">${cat}</td></tr>`);
      for (const it of lista) {
        const qtdFmt = it.unidade === 'un' ? fmt(it.quantidade, 0) : fmt(it.quantidade, 2);
        if (modoOrc) {
          const pu = precosUnitarios[it.id] !== undefined ? precosUnitarios[it.id] : '';
          const sub = (Number(pu) || 0) * it.quantidade;
          rows.push(`
            <tr>
              <td><strong>${it.descricao}</strong></td>
              <td>${it.unidade}</td>
              <td class="num"><strong>${qtdFmt}</strong></td>
              <td class="num">
                <input type="number" class="inp-preco" data-item-id="${it.id}" min="0" step="0.01" placeholder="0,00" value="${pu}" />
              </td>
              <td class="num" data-sub-id="${it.id}">${fmtBRL(sub)}</td>
              <td style="color:#475569; font-size:11.6px;">${it.obs}</td>
            </tr>
          `);
        } else {
          rows.push(`
            <tr>
              <td><strong>${it.descricao}</strong></td>
              <td>${it.unidade}</td>
              <td class="num"><strong>${qtdFmt}</strong></td>
              <td style="color:#475569; font-size:11.6px;">${it.obs}</td>
            </tr>
          `);
        }
      }
      if (modoOrc) {
        rows.push(`
          <tr class="orc-sub-row">
            <td colspan="4" style="text-align:right;">Subtotal — ${cat}</td>
            <td class="num" data-cat-sub="${cat}">R$ 0,00</td>
            <td></td>
          </tr>
        `);
      }
    }

    if (modoOrc) {
      rows.push(`
        <tr class="orc-total-row">
          <td colspan="4" style="text-align:right;">TOTAL GERAL ESTIMADO</td>
          <td class="num" id="orcTotalTableCell">R$ 0,00</td>
          <td></td>
        </tr>
      `);
    }

    const thead = modoOrc
      ? `<tr>
          <th>Material / Serviço</th>
          <th>Unid.</th>
          <th class="num">Quantidade</th>
          <th class="num">Preço Unit. (R$)</th>
          <th class="num">Subtotal (R$)</th>
          <th>Especificação / Observação</th>
        </tr>`
      : `<tr>
          <th>Material / Serviço</th>
          <th>Unid.</th>
          <th class="num">Quantidade</th>
          <th>Especificação / Observação</th>
        </tr>`;

    $('orcamentoTabelaWrap').innerHTML = `
      <table class="data-table">
        <thead>${thead}</thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    `;

    if (modoOrc) {
      $('orcamentoTabelaWrap').querySelectorAll('.inp-preco').forEach((inp) => {
        inp.addEventListener('input', () => {
          const val = inp.value === '' ? '' : Math.max(0, Number(inp.value) || 0);
          if (val === '') delete precosUnitarios[inp.dataset.itemId];
          else precosUnitarios[inp.dataset.itemId] = val;
          atualizarTotaisOrcamento();
        });
      });
    }

    // Tabela por unidade
    const uRows = orc.porUnidade.map((u) => `
      <tr>
        <td><strong>${u.unidade}</strong></td>
        <td class="num">${fmt(u.escavacaoM3)} m³</td>
        <td class="num">${fmt(u.concretoM3)} m³</td>
        <td class="num">${fmt(u.britaM3)} m³</td>
        <td class="num">${fmt(u.impermeabM2)} m²</td>
        <td class="num">${fmt(u.geotextilM2)} m²</td>
      </tr>
    `).join('');

    $('orcamentoUnidadesWrap').innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Unidade do Sistema</th>
            <th class="num">Escavação</th>
            <th class="num">Concreto</th>
            <th class="num">Brita</th>
            <th class="num">Impermeabilização</th>
            <th class="num">Manta Geotêxtil</th>
          </tr>
        </thead>
        <tbody>${uRows}</tbody>
      </table>
    `;

    if (modoOrc) atualizarTotaisOrcamento();
  }

  function exportarCSV() {
    if (!ultimoResultado || !ultimoResultado.orcamento) return;
    const modoOrc = $('chkModoOrcamento') ? $('chkModoOrcamento').checked : false;
    const sep = ';';
    const escCsv = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
    const numBr = (n) => Number(n || 0).toFixed(2).replace('.', ',');

    const lines = [];
    if (modoOrc) {
      lines.push(['Categoria', 'Material / Servico', 'Unidade', 'Quantidade', 'Preco Unitario (R$)', 'Subtotal (R$)', 'Observacao'].map(escCsv).join(sep));
      let totalGeral = 0;
      for (const it of ultimoResultado.orcamento.itens) {
        const pu = Math.max(0, Number(precosUnitarios[it.id]) || 0);
        const sub = pu * it.quantidade;
        totalGeral += sub;
        lines.push([
          escCsv(it.categoria),
          escCsv(it.descricao),
          escCsv(it.unidade),
          numBr(it.quantidade),
          numBr(pu),
          numBr(sub),
          escCsv(it.obs)
        ].join(sep));
      }
      lines.push(['', escCsv('TOTAL GERAL ESTIMADO'), '', '', '', numBr(totalGeral), ''].join(sep));
    } else {
      lines.push(['Categoria', 'Material / Servico', 'Unidade', 'Quantidade', 'Observacao'].map(escCsv).join(sep));
      for (const it of ultimoResultado.orcamento.itens) {
        lines.push([
          escCsv(it.categoria),
          escCsv(it.descricao),
          escCsv(it.unidade),
          numBr(it.quantidade),
          escCsv(it.obs)
        ].join(sep));
      }
    }

    const slug = (ultimoResultado.projeto.nome || 'SaneaBIM')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '');
    const sufixo = modoOrc ? 'Orcamento' : 'Quantitativos';
    downloadFile('\uFEFF' + lines.join('\r\n'), `${slug || 'SaneaBIM'}_${sufixo}.csv`, 'text/csv;charset=utf-8');
  }

  // ---------------------------------------------------------------------------
  // RECALCULAR TUDO EM TEMPO REAL
  // ---------------------------------------------------------------------------
  function recalcular(resetCam = false) {
    // Sincronizar visibilidade condicional da sidebar
    $('boxVazaoCustom').style.display = $('sobrescreverVazao').checked ? 'grid' : 'none';
    const isCozinhas = $('cgModo').value === 'cozinhas';
    $('fieldCgCozinhas').style.display = isCozinhas ? 'block' : 'none';
    $('fieldCgPessoas').style.display = isCozinhas ? 'none' : 'block';
    const isSumidouro = $('tipoDisposicao').value === 'Sumidouro';
    $('optsSumidouro').style.display = isSumidouro ? 'block' : 'none';
    $('optsVala').style.display = isSumidouro ? 'none' : 'block';

    // Estilo ativo dos switches modulares
    const toggles = [
      ['modCaixaGordura', 'wrapModCG'],
      ['modTanqueSeptico', 'wrapModTS'],
      ['modFiltroAnaerobio', 'wrapModFA'],
      ['modCaixaInspecao', 'wrapModCI'],
      ['modDisposicaoFinal', 'wrapModDF']
    ];
    for (const [chkId, wrapId] of toggles) {
      $(wrapId).classList.toggle('active', $(chkId).checked);
    }

    const params = coletarParametros();
    ultimoResultado = Calculos.calcularSistemaETE(params);

    if ($('flowStrip')) renderFlowStrip(ultimoResultado);
    if ($('kpiGrid')) renderKPIs(ultimoResultado);
    if ($('alertStack')) renderAlertas(ultimoResultado);
    if ($('railVazao')) $('railVazao').textContent = `${fmt(ultimoResultado.totais.vazaoDiariaL, 0)} L/d`;
    if ($('railTS')) $('railTS').textContent = ultimoResultado.tanqueSeptico ? `${fmt(ultimoResultado.tanqueSeptico.volumeUtilM3)} m³` : '—';
    if ($('railFA')) $('railFA').textContent = ultimoResultado.filtroAnaerobio ? `${fmt(ultimoResultado.filtroAnaerobio.volumeUtilLeitoM3)} m³` : '—';
    if ($('railProjTitle')) $('railProjTitle').textContent = ultimoResultado.projeto.nome || 'Projeto sem título';
    renderResumoCards(ultimoResultado);
    renderOrcamento(ultimoResultado);

    // SVG 2D
    $('svgPlantaWrap').innerHTML = SVGDrawings.gerarPlantaSVG(ultimoResultado);
    $('svgCorteWrap').innerHTML = SVGDrawings.gerarCorteLongitudinalSVG(ultimoResultado);
    $('svgDetalheWrap').innerHTML = SVGDrawings.gerarDetalheTransversalSVG(ultimoResultado);

    // Memorial
    $('memorialContainer').innerHTML = Memorial.gerarMemorialHTML(ultimoResultado);

    // Visualizador 3D
    if (viewer) {
      viewer.setData(ultimoResultado, primeiraCarga3D || resetCam);
      primeiraCarga3D = false;
    }
  }

  // ---------------------------------------------------------------------------
  // EXPORTAÇÃO IFC4 / SVG / JSON / PDF
  // ---------------------------------------------------------------------------
  function exportarIFC() {
    if (!ultimoResultado) return;
    const ifcText = IFCGenerator.gerarIFC4(ultimoResultado);
    const slug = (ultimoResultado.projeto.nome || 'Sistema_Tratamento_Esgoto')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_|_$/g, '');
    downloadFile(ifcText, `${slug || 'Sistema_Tratamento_Esgoto'}_IFC4.ifc`, 'application/x-step');
  }

  function imprimirMemorial() {
    // Ativa aba do memorial brevemente para garantir renderização e chama window.print()
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
    document.querySelector('[data-tab="tab-memorial"]').classList.add('active');
    $('tab-memorial').classList.add('active');
    setTimeout(() => window.print(), 120);
  }

  // ---------------------------------------------------------------------------
  // INICIALIZAÇÃO
  // ---------------------------------------------------------------------------
  function init() {
    viewer = new Viewer3D($('canvas3d'), $('overlay3d'));
    renderSetores();

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        $(btn.dataset.tab).classList.add('active');
        if (btn.dataset.tab === 'tab-3d' && viewer) {
          setTimeout(() => viewer.render(), 40);
        }
      });
    });

    // Inputs globais
    const sidebarInputs = document.querySelectorAll('.sidebar input, .sidebar select');
    sidebarInputs.forEach((el) => {
      if (el.closest('#setoresContainer')) return;
      el.addEventListener('change', () => {
        if (el.id === 'normaBase') renderSetores();
        recalcular(el.id.startsWith('mod') || el.id === 'tipoDisposicao');
      });
      if (el.type === 'number' || el.type === 'text') {
        el.addEventListener('input', () => recalcular(false));
      }
    });

    // Adicionar setor
    $('btnAddSetor').addEventListener('click', () => {
      setores.push({
        id: nextSetorId++,
        nome: `Setor ${setores.length + 1} — Comercial`,
        tipologiaId: 'escritorio',
        modoPopulacao: 'area',
        areaM2: 70,
        m2PorUnidade: 7.0,
        quantidadeUnidades: 10,
        q: 50,
        lf: 0.20,
        dbo: 25
      });
      renderSetores();
      recalcular(false);
    });

    // Controles do Visualizador 3D
    $('chkCutaway').addEventListener('change', (e) => viewer.setOption('cutaway', e.target.checked));
    $('chkXray').addEventListener('change', (e) => viewer.setOption('xray', e.target.checked));
    $('chkLabels').addEventListener('change', (e) => viewer.setOption('showLabels', e.target.checked));
    $('chkGrid').addEventListener('change', (e) => viewer.setOption('showGrid', e.target.checked));
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => viewer.setPresetView(btn.dataset.view));
    });
    window.addEventListener('resize', () => { if (viewer) viewer.render(); });

    // Botões de exportação
    $('btnExportarIFC').addEventListener('click', exportarIFC);
    if ($('btnExportarIFC2')) $('btnExportarIFC2').addEventListener('click', exportarIFC);
    $('btnImprimirMemorial').addEventListener('click', imprimirMemorial);
    if ($('btnPrintMemorial2')) $('btnPrintMemorial2').addEventListener('click', imprimirMemorial);

    $('btnBaixarPlantaSVG').addEventListener('click', () => {
      downloadFile(SVGDrawings.gerarPlantaSVG(ultimoResultado), 'Sistema_Tratamento_Esgoto_Planta_Baixa.svg', 'image/svg+xml');
    });
    $('btnBaixarCorteSVG').addEventListener('click', () => {
      downloadFile(SVGDrawings.gerarCorteLongitudinalSVG(ultimoResultado), 'Sistema_Tratamento_Esgoto_Corte_Longitudinal_AA.svg', 'image/svg+xml');
    });
    $('btnBaixarDetalheSVG').addEventListener('click', () => {
      downloadFile(SVGDrawings.gerarDetalheTransversalSVG(ultimoResultado), 'Sistema_Tratamento_Esgoto_Corte_Transversal_BB.svg', 'image/svg+xml');
    });

    // Quantitativos & Orçamento opcional
    $('chkModoOrcamento').addEventListener('change', () => {
      if (ultimoResultado) renderOrcamento(ultimoResultado);
    });
    $('btnExportarCSV').addEventListener('click', exportarCSV);
    $('btnZerarPrecos').addEventListener('click', () => {
      precosUnitarios = {};
      if (ultimoResultado) renderOrcamento(ultimoResultado);
    });

    // Salvar / Carregar JSON
    $('btnSalvarJson').addEventListener('click', () => {
      const data = coletarParametros();
      data.precosUnitarios = { ...precosUnitarios };
      downloadFile(JSON.stringify(data, null, 2), 'projeto_saneabim.json', 'application/json');
    });
    $('btnCarregarJson').addEventListener('click', () => $('inputJsonFile').click());
    $('inputJsonFile').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (data.normaBase) $('normaBase').value = data.normaBase;
          if (data.projeto) {
            $('projNome').value = data.projeto.nome || '';
            $('projCliente').value = data.projeto.cliente || '';
            $('projResp').value = data.projeto.responsavel || '';
            $('projCrea').value = data.projeto.crea || '';
          }
          if (data.unidades) {
            $('modCaixaGordura').checked = !!data.unidades.caixaGordura;
            $('modTanqueSeptico').checked = !!data.unidades.tanqueSeptico;
            $('modFiltroAnaerobio').checked = !!data.unidades.filtroAnaerobio;
            $('modCaixaInspecao').checked = !!data.unidades.caixaInspecao;
            $('modDisposicaoFinal').checked = !!data.unidades.disposicaoFinal;
          }
          if (Array.isArray(data.setores) && data.setores.length > 0) {
            setores = data.setores;
          }
          if (data.formaTanque) $('formaTanque').value = data.formaTanque;
          if (data.temperaturaMediaC) $('tempMedia').value = data.temperaturaMediaC;
          if (data.intervaloLimpezaAnos) $('intervaloLimpeza').value = data.intervaloLimpezaAnos;
          if (data.tipoDisposicao) $('tipoDisposicao').value = data.tipoDisposicao;
          if (data.taxaPercolacaoMinM) $('taxaPercolacao').value = data.taxaPercolacaoMinM;
          if (data.precosUnitarios && typeof data.precosUnitarios === 'object') {
            precosUnitarios = { ...data.precosUnitarios };
            $('chkModoOrcamento').checked = Object.keys(precosUnitarios).length > 0;
          }
          renderSetores();
          recalcular(true);
          showToast('Projeto carregado com sucesso.');
        } catch (err) {
          showToast('Erro ao carregar JSON: ' + err.message);
        }
      };
      reader.readAsText(file);
    });

    // Controles opcionais dos novos layouts (Tema Claro/Escuro, Inspetor Retrátil, Segmented Controls, HUD)
    const btnTheme = $('btnToggleTheme');
    if (btnTheme) {
      btnTheme.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const next = isDark ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        btnTheme.setAttribute('aria-pressed', String(next === 'dark'));
        const lbl = btnTheme.querySelector('.theme-label');
        if (lbl) lbl.textContent = next === 'dark' ? 'Claro' : 'Escuro';
        if (viewer) viewer.setOption('theme', next);
      });
    }

    const btnInsp = $('btnToggleInspector');
    if (btnInsp) {
      btnInsp.addEventListener('click', () => {
        document.body.classList.toggle('inspector-collapsed');
        const collapsed = document.body.classList.contains('inspector-collapsed');
        btnInsp.setAttribute('aria-expanded', String(!collapsed));
        if (viewer) {
          setTimeout(() => viewer.render(), 220);
        }
      });
    }

    // Sincronizar controles segmentados opcionais (ex: Prismático/Cilíndrico, Sumidouro/Vala) com os <select>
    document.querySelectorAll('[data-seg-target]').forEach((group) => {
      const targetId = group.dataset.segTarget;
      const sel = $(targetId);
      if (!sel) return;
      const btns = group.querySelectorAll('button[data-seg-val]');
      const syncFromSelect = () => {
        btns.forEach((b) => b.classList.toggle('active', b.dataset.segVal === sel.value));
      };
      btns.forEach((b) => {
        b.addEventListener('click', () => {
          sel.value = b.dataset.segVal;
          syncFromSelect();
          sel.dispatchEvent(new Event('change'));
        });
      });
      sel.addEventListener('change', syncFromSelect);
      syncFromSelect();
    });

    // Abas internas do Inspetor (para Versão A Estúdio)
    document.querySelectorAll('[data-insp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-insp-tab]').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.insp-pane').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        const pane = $(btn.dataset.inspTab);
        if (pane) pane.classList.add('active');
      });
    });

    // Aplica tema inicial ao viewer se data-theme="dark"
    if (document.documentElement.getAttribute('data-theme') === 'dark' && viewer) {
      viewer.setOption('theme', 'dark');
    }

    recalcular(true);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
