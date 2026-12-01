/**
 * SaneaBIM — Gerador de Memorial de Cálculo Técnico (Pronto para Impressão / PDF A4)
 */
(function (root) {
  'use strict';

  const ETE = (root.ETE = root.ETE || {});

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function n2(v) {
    return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function n3(v) {
    return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  }

  function gerarMemorialHTML(resultado) {
    const p = resultado.projeto || {};
    const t = resultado.totais;
    const hoje = new Date().toLocaleDateString('pt-BR');
    const plantaSvg = ETE.SVGDrawings ? ETE.SVGDrawings.gerarPlantaSVG(resultado) : '';
    const corteSvg = ETE.SVGDrawings ? ETE.SVGDrawings.gerarCorteLongitudinalSVG(resultado) : '';
    const detSvg = ETE.SVGDrawings ? ETE.SVGDrawings.gerarDetalheTransversalSVG(resultado) : '';

    let secIdx = 1;
    const blocos = [];

    // Cabeçalho do Memorial
    blocos.push(`
      <div class="mem-header">
        <div>
          <div class="mem-kicker">MEMORIAL DESCRITIVO E DE CÁLCULO HIDROSSANITÁRIO</div>
          <h1>Sistema de Tratamento de Esgoto Sanitário</h1>
          <p class="mem-norma">Base Normativa: <strong>${esc(resultado.normaLabel)}</strong></p>
        </div>
        <div class="mem-meta">
          <div><strong>Data:</strong> ${hoje}</div>
          <div><strong>Obra:</strong> ${esc(p.nome || 'Projeto ETE Sanitária')}</div>
          <div><strong>Local/Cliente:</strong> ${esc(p.cliente || 'Não informado')}</div>
          <div><strong>Resp. Técnico:</strong> ${esc(p.responsavel || 'A definir')} ${p.crea ? `(${esc(p.crea)})` : ''}</div>
        </div>
      </div>
    `);

    // 1. Caracterização da Edificação e Vazões
    const rowsSetores = resultado.setores.map((s) => `
      <tr>
        <td>${esc(s.nome)}</td>
        <td>${esc(s.tipologiaNome)}</td>
        <td class="num">${s.modoPopulacao === 'area' ? `${n2(s.areaM2)} m²` : 'Contagem direta'}</td>
        <td class="num">${n2(s.quantidadeFinal)} ${esc(s.unidadeLabel.toLowerCase())}(s)</td>
        <td class="num">${n2(s.q)}</td>
        <td class="num">${n2(s.lf)}</td>
        <td class="num"><strong>${n2(s.vazaoDiariaL)}</strong></td>
      </tr>
    `).join('');

    blocos.push(`
      <section class="mem-sec">
        <h2>${secIdx++}. Caracterização da Contribuição de Esgoto Sanitário</h2>
        <p>A determinação das vazões de projeto considera a composição dos setores da edificação conforme Tabela 1 da norma adotada, somando-se as contribuições em caso de uso misto:</p>
        <table class="mem-table">
          <thead>
            <tr>
              <th>Setor</th>
              <th>Tipologia / Uso</th>
              <th class="num">Base</th>
              <th class="num">Ocupação (N)</th>
              <th class="num">q (L/un.d)</th>
              <th class="num">Lf (L/un.d)</th>
              <th class="num">Vazão (L/dia)</th>
            </tr>
          </thead>
          <tbody>${rowsSetores}</tbody>
          <tfoot>
            <tr>
              <td colspan="6"><strong>Total de Projeto (V<sub>d</sub> / L<sub>f,total</sub>)</strong></td>
              <td class="num"><strong>${n2(t.vazaoDiariaL)} L/dia (${n3(t.vazaoDiariaM3)} m³/dia)</strong></td>
            </tr>
          </tfoot>
        </table>
        <div class="mem-grid-3">
          <div class="mem-box"><span>Vazão Diária (V<sub>d</sub>)</span><strong>${n2(t.vazaoDiariaL)} L/dia</strong></div>
          <div class="mem-box"><span>Lodo Fresco Total (L<sub>f</sub>)</span><strong>${n2(t.lodoFrescoTotalL)} L/dia</strong></div>
          <div class="mem-box"><span>Carga Orgânica Estimada</span><strong>${n3(t.cargaDboKg)} kgDBO/dia</strong></div>
        </div>
        <p class="mem-note">Condições operacionais adotadas: Temperatura média do mês mais frio = <strong>${n2(resultado.params.temperaturaMediaC)} °C</strong>; Intervalo entre limpezas de lodo = <strong>${resultado.params.intervaloLimpezaAnos} ano(s)</strong>.</p>
      </section>
    `);

    // 2. Caixa de Gordura
    if (resultado.caixaGordura) {
      const cg = resultado.caixaGordura;
      blocos.push(`
        <section class="mem-sec">
          <h2>${secIdx++}. Dispositivo de Retenção de Gordura — ${esc(cg.nome)}</h2>
          <p><strong>Referência:</strong> ${esc(cg.normaRef)}.</p>
          <div class="mem-formula">${esc(cg.formulaTexto)}</div>
          <table class="mem-table compact">
            <tbody>
              <tr><th>Classificação</th><td>${esc(cg.nome)} — ${esc(cg.uso)}</td><th>Geometria</th><td>${esc(cg.forma)}</td></tr>
              <tr><th>Volume de Retenção</th><td><strong>${n2(cg.volumeRetencaoL)} L</strong></td><th>Altura Útil / Total</th><td>${n2(cg.alturaUtilM)} m / ${n2(cg.alturaTotalM)} m</td></tr>
              <tr><th>Dimensões Internas</th><td>${cg.forma === 'Cilíndrica' ? `Ø = ${n2(cg.diametroM)} m` : `L = ${n2(cg.comprimentoM)} m × W = ${n2(cg.larguraM)} m`}</td><th>Septo Submerso / Saída</th><td>${n2(cg.alturaSubmersaSeptoM)} m / DN ${cg.dnSaidaMm} mm</td></tr>
            </tbody>
          </table>
        </section>
      `);
    }

    // 3. Tanque Séptico
    if (resultado.tanqueSeptico) {
      const ts = resultado.tanqueSeptico;
      blocos.push(`
        <section class="mem-sec">
          <h2>${secIdx++}. Dimensionamento do Tanque Séptico</h2>
          <p><strong>Referência:</strong> ${esc(ts.normaRef)}.</p>
          <div class="mem-formula">
            V = 1.000 + V<sub>d</sub> × T + K × L<sub>f,total</sub> = 1.000 + ${n2(ts.vazaoPorTanqueL)} × ${n2(ts.tempoDetencaoT)} + ${ts.fatorLodoK} × ${n2(resultado.totais.lodoFrescoTotalL / ts.numTanquesParalelo)} = <strong>${n2(ts.volumeUtilL)} L (${n2(ts.volumeUtilM3)} m³)</strong>
          </div>
          <table class="mem-table compact">
            <tbody>
              <tr><th>Unidades em Paralelo</th><td>${ts.numTanquesParalelo} tanque(s)</td><th>Geometria</th><td>${esc(ts.geometriaTipo)} (${ts.numeroCamaras} câmara(s))</td></tr>
              <tr><th>Período de Detenção (T)</th><td>${n2(ts.tempoDetencaoT)} dias (${ts.tempoDetencaoHoras} h)</td><th>Taxa de Acúmulo de Lodo (K)</th><td>${ts.fatorLodoK} dias</td></tr>
              <tr><th>Profundidade Útil (h<sub>u</sub>)</th><td><strong>${n2(ts.profundidadeAdotadaM)} m</strong> (faixa: ${n2(ts.profundidadeMinM)} a ${n2(ts.profundidadeMaxM)} m)</td><th>Altura Total Interna</th><td>${n2(ts.alturaTotalInternaM)} m (folga ≥ ${n2(ts.folgaArM)} m)</td></tr>
              <tr><th>Dimensões Internas</th><td><strong>${ts.geometriaTipo === 'Cilíndrico' ? `Ø = ${n2(ts.diametroM)} m` : `L = ${n2(ts.comprimentoM)} m × W = ${n2(ts.larguraM)} m (L/W = ${n2(ts.relacaoLW)})`}</strong></td><th>Volume Real Interno</th><td>${n2(ts.volumeRealM3)} m³</td></tr>
              <tr><th>Desnível Entrada × Saída</th><td>${n2(ts.desnivelEntradaSaidaM * 100)} cm</td><th>Tubo-Guia de Limpeza</th><td>${ts.possuiTuboGuiaLodo ? `Sim — DN 150 mm até ${n2(ts.profundidadeTuboGuiaM)} m (2/3 h<sub>u</sub>)` : 'Opcional (tampões Ø 0,60 m)'}</td></tr>
            </tbody>
          </table>
        </section>
      `);
    }

    // 4. Filtro Anaeróbio
    if (resultado.filtroAnaerobio) {
      const fa = resultado.filtroAnaerobio;
      blocos.push(`
        <section class="mem-sec">
          <h2>${secIdx++}. Dimensionamento do Filtro Anaeróbio de Fluxo Ascendente</h2>
          <p><strong>Referência:</strong> ${esc(fa.normaRef)}.</p>
          <div class="mem-formula">
            V<sub>u</sub> = I<sub>v</sub> × V<sub>d</sub> × T<sub>filtro</sub> = ${n2(fa.indiceVaziosIv)} × ${n2(t.vazaoDiariaL)} × ${n2(fa.tempoDetencaoFiltroT)} = <strong>${n2(fa.volumeUtilLeitoL)} L (${n2(fa.volumeUtilLeitoM3)} m³)</strong>
          </div>
          <table class="mem-table compact">
            <tbody>
              <tr><th>Tempo de Detenção (T<sub>filtro</sub>)</th><td>${n2(fa.tempoDetencaoFiltroT)} dias (${fa.tempoDetencaoHoras} h)</td><th>Índice de Vazios (I<sub>v</sub>)</th><td>${n2(fa.indiceVaziosIv)}</td></tr>
              <tr><th>Dimensões Internas</th><td><strong>${fa.geometriaTipo === 'Cilíndrico' ? `Ø = ${n2(fa.diametroM)} m` : `L = ${n2(fa.comprimentoM)} m × W = ${n2(fa.larguraM)} m`}</strong></td><th>Área da Seção Horizontal</th><td>${n2(fa.areaRealM2)} m²</td></tr>
              <tr><th>Altura do Leito Filtrante</th><td>${n2(fa.alturaLeitoM)} m</td><th>Altura do Fundo Falso</th><td>${n2(fa.alturaFundoFalsoM)} m (≤ 0,60 m)</td></tr>
              <tr><th>Altura Total Interna (H)</th><td>${n2(fa.alturaTotalInternaM)} m</td><th>Furos Fundo Falso (Ø 2,5 cm)</th><td>Mín. ${fa.numFurosFundoFalso} furos (≥ 5% da área)</td></tr>
              <tr><th>Meio Filtrante</th><td colspan="3">${esc(fa.meioFiltrante)} | Tubos de descida/drenagem: ${fa.numDescidasDistribuicao} unid. (1 a cada 3,0 m²).</td></tr>
            </tbody>
          </table>
        </section>
      `);
    }

    // 5. Disposição Final
    if (resultado.disposicaoFinal) {
      const df = resultado.disposicaoFinal;
      if (df.tipo === 'Sumidouro') {
        blocos.push(`
          <section class="mem-sec">
            <h2>${secIdx++}. Disposição Final — Sumidouro</h2>
            <p><strong>Referência:</strong> ${esc(df.normaRef)}.</p>
            <div class="mem-formula">
              A<sub>i</sub> = Q<sub>projeto</sub> / T<sub>x,inf</sub> = ${n3(t.vazaoDiariaM3)} / ${n3(df.taxaAplicacaoK)} = <strong>${n2(df.areaInfiltracaoNecessariaM2)} m²</strong>
            </div>
            <table class="mem-table compact">
              <tbody>
                <tr><th>Taxa de Percolação (Ensaio)</th><td>${n2(df.taxaPercolacaoMinM)} min/m</td><th>Taxa de Aplicação (K)</th><td>${n3(df.taxaAplicacaoK)} m³/m².dia</td></tr>
                <tr><th>Diâmetro Interno (D)</th><td><strong>${n2(df.diametroSumidouroM)} m</strong></td><th>Profundidade Útil (h<sub>u</sub>)</th><td><strong>${n2(df.profundidadeUtilSumidouroM)} m</strong></td></tr>
                <tr><th>Quantidade Total de Poços</th><td><strong>${df.quantidadeSumidouros} unidade(s)</strong></td><th>Regime de Alternância</th><td>${esc(df.descAlternancia)}</td></tr>
                <tr><th>Área Fundo / Lateral Unitária</th><td>${n2(df.areaFundoM2)} m² / ${n2(df.areaLateralM2)} m²</td><th>Camada Brita de Fundo</th><td>${n2(df.alturaBritaFundoM)} m</td></tr>
              </tbody>
            </table>
            <p class="mem-note">Manter distância vertical mínima de <strong>1,50 m</strong> entre o fundo do sumidouro e o nível máximo do aquífero. Não compactar o fundo nem as paredes laterais durante a escavação.</p>
          </section>
        `);
      } else {
        blocos.push(`
          <section class="mem-sec">
            <h2>${secIdx++}. Disposição Final — Valas de Infiltração</h2>
            <p><strong>Referência:</strong> ${esc(df.normaRef)}.</p>
            <div class="mem-formula">
              A<sub>i</sub> = ${n3(t.vazaoDiariaM3)} / ${n3(df.taxaAplicacaoK)} = <strong>${n2(df.areaInfiltracaoNecessariaM2)} m²</strong> &nbsp;➔&nbsp; L<sub>base</sub> = A<sub>i</sub> / P<sub>útil</sub> = ${n2(df.areaInfiltracaoNecessariaM2)} / ${n2(df.perimetroUtilM)} = <strong>${n2(df.comprimentoBaseM)} m</strong>
            </div>
            <table class="mem-table compact">
              <tbody>
                <tr><th>Taxa de Percolação</th><td>${n2(df.taxaPercolacaoMinM)} min/m</td><th>Taxa de Aplicação (K)</th><td>${n3(df.taxaAplicacaoK)} m³/m².dia</td></tr>
                <tr><th>Largura da Vala (W)</th><td><strong>${n2(df.larguraValaM)} m</strong></td><th>Profundidade Brita / Escavação</th><td>${n2(df.profundidadeBritaM)} m / <strong>${n2(df.profundidadeTotalEscavM)} m</strong></td></tr>
                <tr><th>Quantidade de Valas</th><td><strong>${df.quantidadeValas} valas</strong></td><th>Comprimento por Vala</th><td><strong>${n2(df.comprimentoPorValaM)} m</strong> (máx. 30,0 m)</td></tr>
                <tr><th>Comprimento Total Instalado</th><td>${n2(df.comprimentoTotalInstaladoM)} m</td><th>Espaçamento entre Eixos</th><td>${n2(df.espacamentoEixosM)} m (mín. 2,00 m)</td></tr>
                <tr><th>Regime de Alternância</th><td colspan="3">${esc(df.descAlternancia)} | Declividade tubo distribuidor: ${esc(df.declividadeTubo)}</td></tr>
              </tbody>
            </table>
            <p class="mem-note">Camadas construtivas: manta geotêxtil envolvendo fundo, laterais e topo da brita nº 3; tubo perfurado DN ${resultado.tubulacoes.dnFiltroDisposicaoMm} mm (orifícios Ø 10 mm) a 5 cm abaixo do topo da brita; reaterro de solo ${n2(df.alturaReaterroM)} m com sobreelevação contra águas pluviais; duas chaminés de ventilação (+0,30 m acima do TN com tela anti-inseto) por vala.</p>
          </section>
        `);
      }
    }

    // 6. Peças Gráficas (Plantas e Cortes SVG)
    blocos.push(`
      <section class="mem-sec mem-page-break">
        <h2>${secIdx++}. Peças Gráficas — Planta Baixa e Cortes Técnicos</h2>
        <div class="mem-svg-wrap">${plantaSvg}</div>
        <div class="mem-svg-wrap">${corteSvg}</div>
        <div class="mem-svg-wrap mem-svg-half">${detSvg}</div>
      </section>
    `);

    // 7. Quantitativos e Distâncias Mínimas
    const q = resultado.quantitativosTotais;
    const rowsDist = ETE.Normas.DISTANCIAS_MINIMAS.map((d) => `
      <tr><td>${esc(d.item)}</td><td><strong>${esc(d.distancia)}</strong></td><td>${esc(d.ref)}</td></tr>
    `).join('');

    blocos.push(`
      <section class="mem-sec">
        <h2>${secIdx++}. Resumo de Quantitativos Estimados e Distâncias Mínimas</h2>
        <div class="mem-grid-4">
          <div class="mem-box"><span>Escavação Total</span><strong>${n2(q.volEscavacaoM3)} m³</strong></div>
          <div class="mem-box"><span>Concreto Estrutural</span><strong>${n2(q.volConcretoM3)} m³</strong></div>
          <div class="mem-box"><span>Brita (Leito/Infiltração)</span><strong>${n2(q.volBritaM3)} m³</strong></div>
          <div class="mem-box"><span>Manta Geotêxtil</span><strong>${n2(q.areaGeotextilM2)} m²</strong></div>
        </div>
        <h3>Distâncias Mínimas Normativas (ABNT NBR 17076:2024)</h3>
        <table class="mem-table compact">
          <thead><tr><th>Elemento / Interferência</th><th>Distância Mínima</th><th>Referência</th></tr></thead>
          <tbody>${rowsDist}</tbody>
        </table>
      </section>
    `);

    // Alertas e Assinatura
    if (resultado.alertasGlobais.length > 0) {
      blocos.push(`
        <section class="mem-sec mem-alerts">
          <h3>Observações e Alertas Normativos do Projeto</h3>
          <ul>${resultado.alertasGlobais.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
        </section>
      `);
    }

    blocos.push(`
      <div class="mem-sign">
        <div class="mem-sign-line">
          <strong>${esc(p.responsavel || 'Responsável Técnico')}</strong><br/>
          <span>${esc(p.crea || 'CREA / CAU')}</span>
        </div>
        <div class="mem-sign-line">
          <strong>${esc(p.cliente || 'Contratante / Proprietário')}</strong><br/>
          <span>Ciência e Aprovação</span>
        </div>
      </div>
    `);

    return `<div class="memorial-sheet">${blocos.join('')}</div>`;
  }

  ETE.Memorial = { gerarMemorialHTML };
})(typeof window !== 'undefined' ? window : globalThis);
