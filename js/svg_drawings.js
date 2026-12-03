/**
 * SaneaBIM — Gerador de Desenhos Técnicos 2D Vetoriais (SVG em Escala)
 * Gera:
 *  - Planta Baixa Geral cotada
 *  - Corte Longitudinal A-A detalhado (TN, N.A., tês, septos, tubo-guia, brita, manta, ventilação)
 *  - Detalhe Transversal B-B da unidade de disposição final
 */
(function (root) {
  'use strict';

  const ETE = (root.ETE = root.ETE || {});

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function svgDefs() {
    return `
      <defs>
        <pattern id="hatch-concreto" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#64748b" stroke-width="1.2"/>
        </pattern>
        <pattern id="hatch-brita" width="10" height="10" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.4" fill="#4d7c0f" opacity="0.55"/>
          <circle cx="7.5" cy="6.5" r="1.6" fill="#3f6212" opacity="0.45"/>
          <circle cx="3.0" cy="8.2" r="1.1" fill="#65a30d" opacity="0.5"/>
        </pattern>
        <pattern id="hatch-solo" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 12 L12 0 M-3 3 L3 -3 M9 15 L15 9" stroke="#a16207" stroke-width="0.7" opacity="0.35"/>
        </pattern>
        <marker id="arrow-flow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626"/>
        </marker>
        <marker id="tick-cota" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <line x1="1" y1="7" x2="7" y2="1" stroke="#0f172a" stroke-width="1.4"/>
        </marker>
      </defs>
    `;
  }

  function drawDimensionH(x1, x2, y, label) {
    const mid = (x1 + x2) / 2;
    return `
      <g class="cota">
        <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#0f172a" stroke-width="0.9" marker-start="url(#tick-cota)" marker-end="url(#tick-cota)"/>
        <line x1="${x1}" y1="${y - 5}" x2="${x1}" y2="${y + 5}" stroke="#0f172a" stroke-width="0.8"/>
        <line x1="${x2}" y1="${y - 5}" x2="${x2}" y2="${y + 5}" stroke="#0f172a" stroke-width="0.8"/>
        <rect x="${mid - 26}" y="${y - 14}" width="52" height="12" fill="#ffffff" opacity="0.88"/>
        <text x="${mid}" y="${y - 5}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#0f172a">${esc(label)}</text>
      </g>
    `;
  }

  function drawDimensionV(x, y1, y2, label) {
    const mid = (y1 + y2) / 2;
    return `
      <g class="cota">
        <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#0f172a" stroke-width="0.9" marker-start="url(#tick-cota)" marker-end="url(#tick-cota)"/>
        <line x1="${x - 5}" y1="${y1}" x2="${x + 5}" y2="${y1}" stroke="#0f172a" stroke-width="0.8"/>
        <line x1="${x - 5}" y1="${y2}" x2="${x + 5}" y2="${y2}" stroke="#0f172a" stroke-width="0.8"/>
        <text x="${x - 7}" y="${mid + 3}" text-anchor="end" font-size="9" font-weight="600" fill="#0f172a">${esc(label)}</text>
      </g>
    `;
  }

  // ---------------------------------------------------------------------------
  // 1. PLANTA BAIXA GERAL (SVG)
  // ---------------------------------------------------------------------------
  function gerarPlantaSVG(resultado) {
    const layout = resultado.layout3D;
    const b = layout.bounds;
    const spanX = Math.max(4, b.maxX - b.minX);
    const spanY = Math.max(3, b.maxY - b.minY);
    const W = 1040;
    const scale = Math.min(82, Math.max(22, (W - 120) / spanX));
    const H = Math.max(330, Math.min(580, Math.round(spanY * scale + 165)));

    const ox = 60 - b.minX * scale;
    const oy = (H + 24) / 2 + ((b.minY + b.maxY) / 2) * scale;
    const sx = (x) => +(ox + x * scale).toFixed(1);
    const sy = (y) => +(oy - y * scale).toFixed(1);
    const sd = (d) => +(d * scale).toFixed(1);

    const els = [];

    // Fundo + Moldura técnica
    els.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    els.push(`<rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="none" stroke="#cbd5e1" stroke-width="1"/>`);
    els.push(`<text x="22" y="28" font-size="12.5" font-weight="700" fill="#0f172a">PLANTA BAIXA — SISTEMA DE TRATAMENTO DE ESGOTO SANITÁRIO</text>`);
    els.push(`<text x="${W - 22}" y="28" text-anchor="end" font-size="10" fill="#475569">Escala proporcional | Cotas em metros (m)</text>`);

    // Eixo longitudinal de referência
    els.push(`<line x1="25" y1="${sy(0)}" x2="${W - 25}" y2="${sy(0)}" stroke="#94a3b8" stroke-width="0.7" stroke-dasharray="6,4"/>`);

    // Tubulações de interconexão em dupla linha
    for (const p of layout.tubulacoes) {
      const rPx = Math.max(2.5, (p.dnMm / 2000) * scale);
      const x1 = sx(p.x1), y1 = sy(p.y1), x2 = sx(p.x2), y2 = sy(p.y2);
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * rPx, ny = (dx / len) * rPx;
      els.push(`
        <line x1="${x1 + nx}" y1="${y1 + ny}" x2="${x2 + nx}" y2="${y2 + ny}" stroke="#dc2626" stroke-width="1.5"/>
        <line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x2 - nx}" y2="${y2 - ny}" stroke="#dc2626" stroke-width="1.5"/>
        <line x1="${(x1 + x2) / 2 - (dx / len) * 8}" y1="${(y1 + y2) / 2 - (dy / len) * 8}" x2="${(x1 + x2) / 2 + (dx / len) * 8}" y2="${(y1 + y2) / 2 + (dy / len) * 8}" stroke="#dc2626" stroke-width="1.3" marker-end="url(#arrow-flow)"/>
      `);
    }

    // Unidades
    for (const u of layout.unidades) {
      const cx = sx(u.cx), cy = sy(u.cy);
      if (u.tipo === 'CaixaGordura') {
        const cg = u.dados;
        if (cg.forma === 'Cilíndrica') {
          els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenExt / 2)}" fill="url(#hatch-concreto)" stroke="#1e293b" stroke-width="1.5"/>`);
          els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenInt / 2)}" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.3"/>`);
        } else {
          els.push(`<rect x="${sx(u.xStart)}" y="${sy(u.cy + u.widExt / 2)}" width="${sd(u.lenExt)}" height="${sd(u.widExt)}" fill="url(#hatch-concreto)" stroke="#1e293b" stroke-width="1.5"/>`);
          els.push(`<rect x="${sx(u.xStart + cg.espParedeM)}" y="${sy(u.cy + u.widInt / 2)}" width="${sd(u.lenInt)}" height="${sd(u.widInt)}" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.3"/>`);
          const xSep = sx(u.cx + u.lenInt / 2 - 0.20);
          els.push(`<line x1="${xSep}" y1="${sy(u.cy + u.widInt / 2)}" x2="${xSep}" y2="${sy(u.cy - u.widInt / 2)}" stroke="#854d0e" stroke-width="2"/>`);
        }
        els.push(`<text x="${cx}" y="${sy(u.cy + u.widExt / 2) - 8}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#854d0e">${esc(cg.codigo)} (${cg.volumeRetencaoL}L)</text>`);
      }

      else if (u.tipo === 'TanqueSeptico') {
        const ts = u.dados;
        if (ts.geometriaTipo === 'Cilíndrico') {
          els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenExt / 2)}" fill="url(#hatch-concreto)" stroke="#1e3a8a" stroke-width="1.6"/>`);
          els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenInt / 2)}" fill="#eff6ff" stroke="#2563eb" stroke-width="1.2"/>`);
          els.push(`<circle cx="${cx}" cy="${cy}" r="${Math.max(7, sd(0.30))}" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1" stroke-dasharray="3,2"/>`);
        } else {
          els.push(`<rect x="${sx(u.xStart)}" y="${sy(u.cy + u.widExt / 2)}" width="${sd(u.lenExt)}" height="${sd(u.widExt)}" fill="url(#hatch-concreto)" stroke="#1e3a8a" stroke-width="1.6"/>`);
          els.push(`<rect x="${sx(u.xStart + ts.espParedeM)}" y="${sy(u.cy + u.widInt / 2)}" width="${sd(u.lenInt)}" height="${sd(u.widInt)}" fill="#eff6ff" stroke="#2563eb" stroke-width="1.2"/>`);
          if (ts.numeroCamaras >= 2) {
            const xSep = sx(u.cx - u.lenInt / 2 + (2 / 3) * u.lenInt);
            els.push(`<line x1="${xSep}" y1="${sy(u.cy + u.widInt / 2)}" x2="${xSep}" y2="${sy(u.cy - u.widInt / 2)}" stroke="#1e3a8a" stroke-width="2.2" stroke-dasharray="4,2"/>`);
          }
          const xH1 = sx(u.cx - u.lenInt / 2 + Math.min(0.45, u.lenInt * 0.25));
          const xH2 = sx(u.cx + u.lenInt / 2 - Math.min(0.45, u.lenInt * 0.25));
          els.push(`<circle cx="${xH1}" cy="${cy}" r="${Math.max(6, sd(0.30))}" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1" stroke-dasharray="3,2"/>`);
          els.push(`<circle cx="${xH2}" cy="${cy}" r="${Math.max(6, sd(0.30))}" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1" stroke-dasharray="3,2"/>`);
        }
        if (ts.possuiTuboGuiaLodo) {
          els.push(`<circle cx="${cx}" cy="${cy}" r="${Math.max(3, sd(0.08))}" fill="#dc2626" stroke="#7f1d1d" stroke-width="1"/>`);
        }
        els.push(`<text x="${cx}" y="${sy(u.cy + u.widExt / 2) - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#1e3a8a">${esc(u.nome)} (${ts.volumeUtilM3.toFixed(2)} m³)</text>`);
        els.push(drawDimensionH(sx(u.xStart + ts.espParedeM), sx(u.xEnd - ts.espParedeM), sy(u.cy - u.widExt / 2) + 20, `${u.lenInt.toFixed(2)} m`));
      }

      else if (u.tipo === 'FiltroAnaerobio') {
        const fa = u.dados;
        if (fa.geometriaTipo === 'Cilíndrico') {
          els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenExt / 2)}" fill="url(#hatch-concreto)" stroke="#166534" stroke-width="1.6"/>`);
          els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenInt / 2)}" fill="url(#hatch-brita)" stroke="#15803d" stroke-width="1.2"/>`);
        } else {
          els.push(`<rect x="${sx(u.xStart)}" y="${sy(u.cy + u.widExt / 2)}" width="${sd(u.lenExt)}" height="${sd(u.widExt)}" fill="url(#hatch-concreto)" stroke="#166534" stroke-width="1.6"/>`);
          els.push(`<rect x="${sx(u.xStart + fa.espParedeM)}" y="${sy(u.cy + u.widInt / 2)}" width="${sd(u.lenInt)}" height="${sd(u.widInt)}" fill="url(#hatch-brita)" stroke="#15803d" stroke-width="1.2"/>`);
        }
        els.push(`<circle cx="${cx}" cy="${cy}" r="${Math.max(5, sd(0.12))}" fill="#fecaca" stroke="#dc2626" stroke-width="1.4"/>`);
        els.push(`<text x="${cx}" y="${sy(u.cy + u.widExt / 2) - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#166534">Filtro Anaeróbio (${fa.volumeUtilLeitoM3.toFixed(2)} m³)</text>`);
        els.push(drawDimensionH(sx(u.xStart + fa.espParedeM), sx(u.xEnd - fa.espParedeM), sy(u.cy - u.widExt / 2) + 20, `${u.lenInt.toFixed(2)} m`));
      }

      else if (u.tipo === 'CaixaInspecao') {
        const ci = u.dados;
        els.push(`<rect x="${sx(u.xStart)}" y="${sy(u.cy + u.widExt / 2)}" width="${sd(u.lenExt)}" height="${sd(u.widExt)}" fill="#e2e8f0" stroke="#334155" stroke-width="1.4"/>`);
        els.push(`<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f172a">${esc(ci.sigla)}</text>`);
      }

      else if (u.tipo === 'Sumidouro') {
        const df = u.dados;
        els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenExt / 2)}" fill="url(#hatch-concreto)" stroke="#b45309" stroke-width="1.6" stroke-dasharray="5,3"/>`);
        els.push(`<circle cx="${cx}" cy="${cy}" r="${sd(u.lenInt / 2)}" fill="#fffbeb" stroke="#d97706" stroke-width="1.2"/>`);
        els.push(`<circle cx="${cx}" cy="${cy}" r="${Math.max(6, sd(0.30))}" fill="#fde68a" stroke="#b45309" stroke-width="1"/>`);
        els.push(`<text x="${cx}" y="${sy(u.cy + u.widExt / 2) - 8}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400e">${esc(u.nome)} Ø${df.diametroSumidouroM.toFixed(2)}m</text>`);
      }

      else if (u.tipo === 'ValaInfiltracao') {
        const L = u.lenInt;
        els.push(`<rect x="${sx(u.xStart)}" y="${sy(u.cy + u.widExt / 2)}" width="${sd(u.lenExt)}" height="${sd(u.widExt)}" fill="url(#hatch-brita)" stroke="#b45309" stroke-width="1.4"/>`);
        els.push(`<line x1="${sx(u.xStart)}" y1="${cy}" x2="${sx(u.xEnd - 0.15)}" y2="${cy}" stroke="#dc2626" stroke-width="2.2" stroke-dasharray="5,3"/>`);
        const xV1 = sx(u.xStart + Math.min(1.0, L * 0.2));
        const xV2 = sx(u.xEnd - Math.min(1.0, L * 0.2));
        els.push(`<circle cx="${xV1}" cy="${cy}" r="4.5" fill="#fca5a5" stroke="#dc2626" stroke-width="1.2"/>`);
        els.push(`<circle cx="${xV2}" cy="${cy}" r="4.5" fill="#fca5a5" stroke="#dc2626" stroke-width="1.2"/>`);
        els.push(`<text x="${cx}" y="${sy(u.cy + u.widExt / 2) - 5}" text-anchor="middle" font-size="9" font-weight="700" fill="#92400e">${esc(u.nome)} (L=${L.toFixed(2)}m × W=${u.widInt.toFixed(2)}m)</text>`);
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="tech-svg">${svgDefs()}${els.join('')}</svg>`;
  }

  // ---------------------------------------------------------------------------
  // 2. CORTE LONGITUDINAL A-A (SVG)
  // ---------------------------------------------------------------------------
  function gerarCorteLongitudinalSVG(resultado) {
    const layout = resultado.layout3D;
    const b = layout.bounds;
    const spanX = Math.max(4, b.maxX - b.minX);
    const spanZ = Math.max(2.6, b.maxZ - b.minZ);
    const W = 1040;
    const scaleX = Math.min(82, Math.max(22, (W - 130) / spanX));
    const scaleZ = Math.min(82, Math.max(46, 260 / spanZ));
    const H = Math.max(330, Math.round(spanZ * scaleZ + 125));

    const ox = 75 - b.minX * scaleX;
    const oz = 82; // cota TN = 0.00 m
    const sx = (x) => +(ox + x * scaleX).toFixed(1);
    const sz = (z) => +(oz - z * scaleZ).toFixed(1);
    const sdx = (d) => +(d * scaleX).toFixed(1);
    const sdz = (d) => +(d * scaleZ).toFixed(1);

    const els = [];
    els.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    els.push(`<rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="none" stroke="#cbd5e1" stroke-width="1"/>`);
    els.push(`<text x="22" y="28" font-size="12.5" font-weight="700" fill="#0f172a">CORTE LONGITUDINAL A-A — SISTEMA DE TRATAMENTO DE ESGOTO SANITÁRIO</text>`);
    els.push(`<text x="${W - 22}" y="28" text-anchor="end" font-size="10" fill="#475569">Perfil hidráulico e camadas construtivas | Cotas em metros (m)</text>`);

    // Solo de fundo abaixo do TN
    els.push(`<rect x="16" y="${sz(0)}" width="${W - 32}" height="${H - sz(0) - 16}" fill="url(#hatch-solo)" opacity="0.45"/>`);
    // Linha TN = 0.00
    els.push(`<line x1="16" y1="${sz(0)}" x2="${W - 16}" y2="${sz(0)}" stroke="#334155" stroke-width="2.2"/>`);
    els.push(`<text x="24" y="${sz(0) - 6}" font-size="9.5" font-weight="700" fill="#334155">TN = 0,00 m</text>`);

    // Evitar desenhar duplicatas paralelas sobrepostas no corte A-A (pega apenas a 1ª unidade de cada tipo)
    const seenTipos = new Set();
    const unidadesCorte = layout.unidades.filter((u) => {
      if (seenTipos.has(u.tipo)) return false;
      seenTipos.add(u.tipo);
      return true;
    });

    // Tubulações principais em corte (somente as com y1≈0 e y2≈0 ou a 1ª de cada destino)
    const drawnPipes = new Set();
    for (const p of layout.tubulacoes) {
      const key = `${p.x1}_${p.x2}`;
      if (drawnPipes.has(key)) continue;
      drawnPipes.add(key);
      const rPx = Math.max(2.5, (p.dnMm / 2000) * scaleZ);
      const y1 = sz(p.z1 + p.dnMm / 2000), y2 = sz(p.z2 + p.dnMm / 2000);
      els.push(`
        <line x1="${sx(p.x1)}" y1="${y1 - rPx}" x2="${sx(p.x2)}" y2="${y2 - rPx}" stroke="#dc2626" stroke-width="1.6"/>
        <line x1="${sx(p.x1)}" y1="${y1 + rPx}" x2="${sx(p.x2)}" y2="${y2 + rPx}" stroke="#dc2626" stroke-width="1.6"/>
      `);
    }

    for (const u of unidadesCorte) {
      if (u.tipo === 'CaixaGordura') {
        const cg = u.dados;
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(u.zTopo)}" width="${sdx(u.lenExt)}" height="${sz(u.zFundoExt) - sz(u.zTopo)}" fill="url(#hatch-concreto)" stroke="#1e293b" stroke-width="1.5"/>`);
        els.push(`<rect x="${sx(u.xStart + cg.espParedeM)}" y="${sz(u.zTopo - cg.espTampaM)}" width="${sdx(u.lenInt)}" height="${sz(u.zFundoInt) - sz(u.zTopo - cg.espTampaM)}" fill="#ffffff" stroke="#475569" stroke-width="1"/>`);
        els.push(`<rect x="${sx(u.xStart + cg.espParedeM)}" y="${sz(u.zNA)}" width="${sdx(u.lenInt)}" height="${sz(u.zFundoInt) - sz(u.zNA)}" fill="#fef08a" opacity="0.75"/>`);
        els.push(`<text x="${sx(u.cx)}" y="${sz(u.zFundoExt) + 16}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#854d0e">${esc(cg.codigo)}</text>`);
      }

      else if (u.tipo === 'TanqueSeptico') {
        const ts = u.dados;
        const xInt0 = sx(u.xStart + ts.espParedeM);
        const wInt = sdx(u.lenInt);
        // Estrutura externa
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(u.zTopo)}" width="${sdx(u.lenExt)}" height="${sz(u.zFundoExt) - sz(u.zTopo)}" fill="url(#hatch-concreto)" stroke="#1e3a8a" stroke-width="1.6"/>`);
        // Interior
        els.push(`<rect x="${xInt0}" y="${sz(u.zLajeInf)}" width="${wInt}" height="${sz(u.zFundoInt) - sz(u.zLajeInf)}" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.1"/>`);
        // Água (volume útil)
        els.push(`<rect x="${xInt0}" y="${sz(u.zNA)}" width="${wInt}" height="${sz(u.zFundoInt) - sz(u.zNA)}" fill="#dbeafe" opacity="0.85"/>`);
        els.push(`<line x1="${xInt0}" y1="${sz(u.zNA)}" x2="${xInt0 + wInt}" y2="${sz(u.zNA)}" stroke="#2563eb" stroke-width="1.6" stroke-dasharray="6,3"/>`);
        els.push(`<rect x="${xInt0 + wInt * 0.30 - 14}" y="${sz(u.zNA) - 14}" width="28" height="11" rx="2" fill="#ffffff" opacity="0.88"/>`);
        els.push(`<text x="${xInt0 + wInt * 0.30}" y="${sz(u.zNA) - 5}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#1d4ed8">N.A.</text>`);

        // Tampão +0,12 m
        els.push(`<rect x="${sx(u.cx - 0.30)}" y="${sz(0.14)}" width="${sdx(0.60)}" height="${sdz(0.14)}" fill="#475569" stroke="#0f172a" stroke-width="1"/>`);

        // Septo divisor
        if (ts.geometriaTipo !== 'Cilíndrico' && ts.numeroCamaras >= 2) {
          const xSep = sx(u.cx - u.lenInt / 2 + (2 / 3) * u.lenInt);
          const zFT = u.zNA - 0.55;
          const zFB = Math.max(u.zFundoInt + 0.25, zFT - 0.25);
          els.push(`<rect x="${xSep - 3}" y="${sz(u.zLajeInf)}" width="6" height="${sz(zFT) - sz(u.zLajeInf)}" fill="#64748b"/>`);
          els.push(`<rect x="${xSep - 3}" y="${sz(zFB)}" width="6" height="${sz(u.zFundoInt) - sz(zFB)}" fill="#64748b"/>`);
        }

        // Tês de entrada e saída
        const xTeIn = sx(u.cx - u.lenInt / 2 + 0.22);
        els.push(`<line x1="${sx(u.xStart)}" y1="${sz(u.zEntradaInvert + 0.05)}" x2="${xTeIn}" y2="${sz(u.zEntradaInvert + 0.05)}" stroke="#dc2626" stroke-width="4.5"/>`);
        els.push(`<line x1="${xTeIn}" y1="${sz(u.zEntradaInvert + 0.17)}" x2="${xTeIn}" y2="${sz(u.zSaidaInvert - ts.imersaoEntradaM)}" stroke="#dc2626" stroke-width="4.5"/>`);

        const xTeOut = sx(u.cx + u.lenInt / 2 - 0.22);
        els.push(`<line x1="${xTeOut}" y1="${sz(u.zSaidaInvert + 0.05)}" x2="${sx(u.xEnd)}" y2="${sz(u.zSaidaInvert + 0.05)}" stroke="#dc2626" stroke-width="4.5"/>`);
        els.push(`<line x1="${xTeOut}" y1="${sz(u.zEntradaInvert + 0.17)}" x2="${xTeOut}" y2="${sz(u.zSaidaInvert - ts.imersaoSaidaM)}" stroke="#dc2626" stroke-width="4.5"/>`);

        // Tubo-guia de lodo (NBR 17076)
        if (ts.possuiTuboGuiaLodo) {
          els.push(`<line x1="${sx(u.cx)}" y1="${sz(0.06)}" x2="${sx(u.cx)}" y2="${sz(u.zNA - ts.profundidadeTuboGuiaM)}" stroke="#991b1b" stroke-width="5.5"/>`);
        }

        els.push(drawDimensionV(sx(u.xStart) - 10, sz(u.zNA), sz(u.zFundoInt), `hu=${ts.profundidadeAdotadaM.toFixed(2)}m`));
        els.push(`<text x="${sx(u.cx)}" y="${sz(u.zFundoExt) + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#1e3a8a">TANQUE SÉPTICO (V=${ts.volumeUtilM3.toFixed(2)} m³)</text>`);
      }

      else if (u.tipo === 'FiltroAnaerobio') {
        const fa = u.dados;
        const xInt0 = sx(u.xStart + fa.espParedeM);
        const wInt = sdx(u.lenInt);
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(u.zTopo)}" width="${sdx(u.lenExt)}" height="${sz(u.zFundoExt) - sz(u.zTopo)}" fill="url(#hatch-concreto)" stroke="#166534" stroke-width="1.6"/>`);
        els.push(`<rect x="${xInt0}" y="${sz(u.zLajeInf)}" width="${wInt}" height="${sz(u.zFundoInt) - sz(u.zLajeInf)}" fill="#f0fdf4" stroke="#166534" stroke-width="1.1"/>`);
        // Leito filtrante (Brita 4/5)
        els.push(`<rect x="${xInt0}" y="${sz(u.zLeitoTopo)}" width="${wInt}" height="${sz(u.zFundoFalsoTopo) - sz(u.zLeitoTopo)}" fill="url(#hatch-brita)" stroke="#15803d" stroke-width="1"/>`);
        // Laje fundo falso perfurada
        els.push(`<line x1="${xInt0}" y1="${sz(u.zFundoFalsoTopo)}" x2="${xInt0 + wInt}" y2="${sz(u.zFundoFalsoTopo)}" stroke="#0f172a" stroke-width="3.5" stroke-dasharray="6,3"/>`);
        // Lâmina d'água
        els.push(`<line x1="${xInt0}" y1="${sz(u.zNA)}" x2="${xInt0 + wInt}" y2="${sz(u.zNA)}" stroke="#2563eb" stroke-width="1.4" stroke-dasharray="5,3"/>`);
        // Tubo guia descendente
        els.push(`<line x1="${sx(u.xStart)}" y1="${sz(u.zEntradaInvert + 0.05)}" x2="${sx(u.cx)}" y2="${sz(u.zEntradaInvert + 0.05)}" stroke="#dc2626" stroke-width="4.5"/>`);
        els.push(`<line x1="${sx(u.cx)}" y1="${sz(0.14)}" x2="${sx(u.cx)}" y2="${sz(u.zFundoInt + 0.30)}" stroke="#991b1b" stroke-width="5.5"/>`);
        // Tampão
        els.push(`<rect x="${sx(u.cx - 0.30)}" y="${sz(0.14)}" width="${sdx(0.60)}" height="${sdz(0.14)}" fill="#475569" stroke="#0f172a" stroke-width="1"/>`);

        const yBritaLbl = sz(u.zFundoFalsoTopo + fa.alturaLeitoM / 2);
        els.push(`<rect x="${sx(u.cx) - 48}" y="${yBritaLbl - 10}" width="96" height="14" rx="3" fill="#ffffff" opacity="0.92" stroke="#bbf7d0" stroke-width="0.8"/>`);
        els.push(`<text x="${sx(u.cx)}" y="${yBritaLbl}" text-anchor="middle" font-size="8.2" font-weight="700" fill="#14532d">BRITA 4/5 (h=${fa.alturaLeitoM.toFixed(2)}m)</text>`);
        els.push(`<text x="${sx(u.cx)}" y="${sz(u.zFundoExt) + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#166534">FILTRO ANAERÓBIO (V=${fa.volumeUtilLeitoM3.toFixed(2)} m³)</text>`);
      }

      else if (u.tipo === 'CaixaInspecao') {
        const ci = u.dados;
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(u.zTopo)}" width="${sdx(u.lenExt)}" height="${sz(u.zFundoExt) - sz(u.zTopo)}" fill="#e2e8f0" stroke="#334155" stroke-width="1.4"/>`);
        els.push(`<text x="${sx(u.cx)}" y="${sz(u.zFundoExt) + 15}" text-anchor="middle" font-size="9" font-weight="700" fill="#334155">${esc(ci.sigla)}</text>`);
      }

      else if (u.tipo === 'Sumidouro') {
        const df = u.dados;
        const xInt0 = sx(u.xStart + df.espParedeM);
        const wInt = sdx(u.lenInt);
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(u.zTopo)}" width="${sdx(u.lenExt)}" height="${sz(u.zFundoInt) - sz(u.zTopo)}" fill="url(#hatch-concreto)" stroke="#b45309" stroke-width="1.6" stroke-dasharray="6,3"/>`);
        els.push(`<rect x="${xInt0}" y="${sz(u.zTopo - df.espTampaM)}" width="${wInt}" height="${sz(u.zFundoInt) - sz(u.zTopo - df.espTampaM)}" fill="#fffbeb" stroke="#d97706" stroke-width="1.1"/>`);
        // Brita de fundo (0,50 m)
        els.push(`<rect x="${xInt0}" y="${sz(u.zBritaTopo)}" width="${wInt}" height="${sz(u.zFundoInt) - sz(u.zBritaTopo)}" fill="url(#hatch-brita)" stroke="#92400e" stroke-width="1"/>`);
        els.push(`<rect x="${sx(u.cx - 0.30)}" y="${sz(0.14)}" width="${sdx(0.60)}" height="${sdz(0.14)}" fill="#475569" stroke="#0f172a" stroke-width="1"/>`);
        els.push(drawDimensionV(sx(u.xEnd) + 48, sz(u.zEntradaInvert), sz(u.zFundoInt), `hu=${df.profundidadeUtilSumidouroM.toFixed(2)}m`));
        els.push(`<text x="${sx(u.cx)}" y="${sz(u.zFundoInt) + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#92400e">${df.quantidadeSumidouros}× SUMIDOURO (Ø=${df.diametroSumidouroM.toFixed(2)}m)</text>`);
      }

      else if (u.tipo === 'ValaInfiltracao') {
        const df = u.dados;
        const L = u.lenInt;
        // Reaterro (0 a -0.30)
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(0)}" width="${sdx(L)}" height="${sz(u.zManta) - sz(0)}" fill="#fde68a" opacity="0.45" stroke="#b45309" stroke-width="1.1"/>`);
        // Camada de brita
        els.push(`<rect x="${sx(u.xStart)}" y="${sz(u.zManta)}" width="${sdx(L)}" height="${sz(u.zFundoInt) - sz(u.zManta)}" fill="url(#hatch-brita)" stroke="#b45309" stroke-width="1.4"/>`);
        // Manta Geotêxtil
        els.push(`<line x1="${sx(u.xStart)}" y1="${sz(u.zManta)}" x2="${sx(u.xEnd)}" y2="${sz(u.zManta)}" stroke="#0f172a" stroke-width="2.4"/>`);
        // Tubo perfurado (com declividade de gravidade 1:400)
        const zEnd = u.zTuboCenterEnd !== undefined ? u.zTuboCenterEnd : u.zTuboCenter;
        els.push(`<line x1="${sx(u.xStart)}" y1="${sz(u.zTuboCenter)}" x2="${sx(u.xEnd - 0.15)}" y2="${sz(zEnd)}" stroke="#dc2626" stroke-width="4.5" stroke-dasharray="6,2"/>`);
        // Chaminés V1 e V2 (+0,30m acima TN)
        const xV1 = sx(u.xStart + Math.min(1.0, L * 0.2));
        const xV2 = sx(u.xEnd - Math.min(1.0, L * 0.2));
        els.push(`<line x1="${xV1}" y1="${sz(u.zTuboCenter)}" x2="${xV1}" y2="${sz(0.30)}" stroke="#991b1b" stroke-width="4.5"/>`);
        els.push(`<rect x="${xV1 - 8}" y="${sz(0.36)}" width="16" height="6" fill="#475569"/>`);
        els.push(`<line x1="${xV2}" y1="${sz(zEnd)}" x2="${xV2}" y2="${sz(0.30)}" stroke="#991b1b" stroke-width="4.5"/>`);
        els.push(`<rect x="${xV2 - 8}" y="${sz(0.36)}" width="16" height="6" fill="#475569"/>`);
        els.push(`<text x="${xV1}" y="${sz(0.42)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#991b1b">V1 (+0,30m)</text>`);
        els.push(`<text x="${xV2}" y="${sz(0.42)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#991b1b">V2 (+0,30m)</text>`);
        els.push(`<text x="${sx(u.cx)}" y="${sz(u.zFundoInt) + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#92400e">${df.quantidadeValas}× VALA INFILTRAÇÃO (L=${L.toFixed(2)}m, Escav=${df.profundidadeTotalEscavM.toFixed(2)}m)</text>`);
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="tech-svg">${svgDefs()}${els.join('')}</svg>`;
  }

  // ---------------------------------------------------------------------------
  // 3. DETALHE TRANSVERSAL B-B (Vala ou Sumidouro / Tanque)
  // ---------------------------------------------------------------------------
  function gerarDetalheTransversalSVG(resultado) {
    const W = 520, H = 290;
    const els = [];
    els.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    els.push(`<rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="#cbd5e1" stroke-width="1"/>`);

    const df = resultado.disposicaoFinal;
    if (df && df.tipo === 'Vala de Infiltração') {
      els.push(`<text x="18" y="26" font-size="11.5" font-weight="700" fill="#0f172a">CORTE TRANSVERSAL B-B — VALA DE INFILTRAÇÃO</text>`);
      const sc = Math.min(125, 165 / Math.max(1.0, df.profundidadeTotalEscavM));
      const cx = 190, z0 = 75;
      const wPx = df.larguraValaM * sc;
      const hReat = df.alturaReaterroM * sc;
      const hBrit = df.profundidadeBritaM * sc;
      const x0 = cx - wPx / 2;

      els.push(`<rect x="20" y="${z0}" width="${W - 40}" height="${H - z0 - 15}" fill="url(#hatch-solo)" opacity="0.35"/>`);
      els.push(`<line x1="20" y1="${z0}" x2="${W - 20}" y2="${z0}" stroke="#334155" stroke-width="2"/>`);
      // Sobreelevação contra água pluvial (L.3.6)
      els.push(`<path d="M ${x0 - 12} ${z0} Q ${cx} ${z0 - 16} ${x0 + wPx + 12} ${z0}" fill="#d6d3d1" stroke="#57534e" stroke-width="1.2"/>`);
      // Reaterro
      els.push(`<rect x="${x0}" y="${z0}" width="${wPx}" height="${hReat}" fill="#fef3c7" stroke="#92400e" stroke-width="1"/>`);
      // Brita
      els.push(`<rect x="${x0}" y="${z0 + hReat}" width="${wPx}" height="${hBrit}" fill="url(#hatch-brita)" stroke="#92400e" stroke-width="1.5"/>`);
      // Manta geotêxtil (envelope completo conforme L.4 c)
      els.push(`<rect x="${x0}" y="${z0 + hReat}" width="${wPx}" height="${hBrit}" fill="none" stroke="#0f172a" stroke-width="2.6" stroke-dasharray="6,2"/>`);
      // Tubo perfurado DN 100
      const yTubo = z0 + hReat + 0.05 * sc + 7;
      els.push(`<circle cx="${cx}" cy="${yTubo}" r="8" fill="#fecaca" stroke="#dc2626" stroke-width="2.2"/>`);

      // Chamadas explicativas à direita
      const lx = x0 + wPx + 24;
      els.push(`<text x="${lx}" y="${z0 - 4}" font-size="9.5" fill="#334155">Sobreelevação p/ águas pluviais</text>`);
      els.push(`<text x="${lx}" y="${z0 + hReat / 2 + 3}" font-size="9.5" font-weight="600" fill="#92400e">Reaterro de Solo (${df.alturaReaterroM.toFixed(2)} m)</text>`);
      els.push(`<text x="${lx}" y="${z0 + hReat + 4}" font-size="9.5" font-weight="700" fill="#0f172a">Manta Geotêxtil (topo, laterais e fundo)</text>`);
      els.push(`<text x="${lx}" y="${yTubo + 4}" font-size="9.5" font-weight="700" fill="#dc2626">Tubo Perfurado DN ${resultado.tubulacoes.dnFiltroDisposicaoMm} mm (orif. Ø10mm)</text>`);
      els.push(`<text x="${lx}" y="${z0 + hReat + hBrit * 0.65}" font-size="9.5" font-weight="600" fill="#166534">Camada de Brita nº 3 (${df.profundidadeBritaM.toFixed(2)} m)</text>`);

      els.push(drawDimensionH(x0, x0 + wPx, z0 + hReat + hBrit + 22, `W = ${df.larguraValaM.toFixed(2)} m`));
      els.push(drawDimensionV(x0 - 14, z0, z0 + hReat + hBrit, `H = ${df.profundidadeTotalEscavM.toFixed(2)} m`));
    } else if (resultado.tanqueSeptico) {
      const ts = resultado.tanqueSeptico;
      els.push(`<text x="18" y="26" font-size="11.5" font-weight="700" fill="#0f172a">CORTE TRANSVERSAL B-B — TANQUE SÉPTICO (${ts.geometriaTipo.toUpperCase()})</text>`);
      const wM = ts.larguraM || ts.diametroM;
      const hM = ts.alturaTotalInternaM;
      const sc = Math.min(85, 165 / Math.max(wM, hM));
      const cx = 210, z0 = 62;
      const wPx = wM * sc, hPx = hM * sc, ep = ts.espParedeM * sc;
      const huPx = ts.profundidadeAdotadaM * sc;
      const folgaPx = ts.folgaArM * sc;

      els.push(`<rect x="${cx - wPx / 2 - ep}" y="${z0}" width="${wPx + 2 * ep}" height="${hPx + 2 * ep}" fill="url(#hatch-concreto)" stroke="#1e3a8a" stroke-width="1.6"/>`);
      els.push(`<rect x="${cx - wPx / 2}" y="${z0 + ep}" width="${wPx}" height="${hPx}" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.1"/>`);
      els.push(`<rect x="${cx - wPx / 2}" y="${z0 + ep + folgaPx}" width="${wPx}" height="${huPx}" fill="#dbeafe"/>`);
      els.push(`<line x1="${cx - wPx / 2}" y1="${z0 + ep + folgaPx}" x2="${cx + wPx / 2}" y2="${z0 + ep + folgaPx}" stroke="#2563eb" stroke-width="1.6" stroke-dasharray="5,3"/>`);
      els.push(drawDimensionH(cx - wPx / 2, cx + wPx / 2, z0 + hPx + 2 * ep + 22, `${ts.larguraM ? 'W' : 'Ø'} = ${wM.toFixed(2)} m`));
      els.push(drawDimensionV(cx - wPx / 2 - ep - 12, z0 + ep + folgaPx, z0 + ep + hPx, `hu = ${ts.profundidadeAdotadaM.toFixed(2)} m`));
      const lx = cx + wPx / 2 + ep + 18;
      els.push(`<text x="${lx}" y="${z0 + ep + folgaPx / 2 + 3}" font-size="9.5" fill="#334155">Folga livre ≥ ${ts.folgaArM.toFixed(2)} m</text>`);
      els.push(`<text x="${lx}" y="${z0 + ep + folgaPx + 3}" font-size="9.5" font-weight="700" fill="#1d4ed8">Nível d'Água (N.A.)</text>`);
      els.push(`<text x="${lx}" y="${z0 + ep + folgaPx + huPx / 2}" font-size="9.5" fill="#1e3a8a">Volume útil = ${ts.volumeUtilM3.toFixed(2)} m³</text>`);
      els.push(`<text x="${lx}" y="${z0 + ep + hPx - 8}" font-size="9.5" fill="#475569">Zona de acúmulo de lodo</text>`);
    } else {
      els.push(`<text x="260" y="145" text-anchor="middle" font-size="11" fill="#64748b">Ative pelo menos uma unidade para visualizar o corte transversal.</text>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="tech-svg">${svgDefs()}${els.join('')}</svg>`;
  }

  ETE.SVGDrawings = {
    gerarPlantaSVG,
    gerarCorteLongitudinalSVG,
    gerarDetalheTransversalSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);
