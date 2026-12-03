/**
 * SaneaBIM — Visualizador 3D Interativo WebGL (100% Offline, Zero Dependências)
 * Recursos:
 *  - Renderização WebGL com Z-Buffer real, iluminação direcional + hemisférica e arestas técnicas
 *  - Plano de Corte Longitudinal (Seção A-A) em tempo real via Shader GPU
 *  - Modo Transparência / Raio-X para paredes de concreto
 *  - Câmera orbital suave (arrastar = girar, scroll = zoom, Shift/Botão direito = pan)
 *  - Rótulos 3D projetados dinamicamente sobre cada unidade
 */
(function (root) {
  'use strict';

  const ETE = (root.ETE = root.ETE || {});

  // ---------------------------------------------------------------------------
  // UTILITÁRIOS DE ÁLGEBRA 4x4 (Column-major para WebGL)
  // ---------------------------------------------------------------------------
  function mat4Identity() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    let xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  function projectPoint(mvp, x, y, z, w, h) {
    const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
    const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    if (cw <= 0.05) return null;
    const nx = cx / cw;
    const ny = cy / cw;
    return {
      x: (nx * 0.5 + 0.5) * w,
      y: (1 - (ny * 0.5 + 0.5)) * h
    };
  }

  // ---------------------------------------------------------------------------
  // GERADOR DE MALHAS 3D (Triângulos + Normais + Arestas)
  // ---------------------------------------------------------------------------
  class MeshCollector {
    constructor() {
      this.opaque = [];      // { pos, norm, color, alpha, clippable, clipY }
      this.transparent = []; // renderizados após os opacos
      this.lineGroups = new Map(); // clipY -> [x1,y1,z1, ...]
      this.gridLines = [];
      this.labels = [];
      this.currentClipY = 0.0;
    }

    setUnitClipY(y) {
      this.currentClipY = y || 0.0;
    }

    _pushLine(arr) {
      const k = Math.round(this.currentClipY * 1000) / 1000;
      if (!this.lineGroups.has(k)) this.lineGroups.set(k, []);
      const bucket = this.lineGroups.get(k);
      for (let i = 0; i < arr.length; i++) bucket.push(arr[i]);
    }

    _pushMesh(list, pos, norm, color, alpha, clippable) {
      list.push({
        pos: new Float32Array(pos),
        norm: new Float32Array(norm),
        color,
        alpha,
        clippable: clippable !== false,
        clipY: this.currentClipY
      });
    }

    addQuad(pos, norm, p0, p1, p2, p3, n) {
      pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      for (let i = 0; i < 6; i++) norm.push(...n);
    }

    addBox(cx, cy, zBase, dx, dy, h, color, alpha = 1.0, clippable = true, drawEdges = true) {
      if (dx <= 0 || dy <= 0 || h <= 0) return;
      const x0 = cx - dx / 2, x1 = cx + dx / 2;
      const y0 = cy - dy / 2, y1 = cy + dy / 2;
      const z0 = zBase, z1 = zBase + h;
      const pos = [], norm = [];

      this.addQuad(pos, norm, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      this.addQuad(pos, norm, [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [0, 0, -1]);
      this.addQuad(pos, norm, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
      this.addQuad(pos, norm, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [0, 1, 0]);
      this.addQuad(pos, norm, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0]);
      this.addQuad(pos, norm, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);

      this._pushMesh(alpha < 0.99 ? this.transparent : this.opaque, pos, norm, color, alpha, clippable);

      if (drawEdges && alpha >= 0.95) {
        const e = [
          [x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y1, z0], [x1, y1, z0, x0, y1, z0], [x0, y1, z0, x0, y0, z0],
          [x0, y0, z1, x1, y0, z1], [x1, y0, z1, x1, y1, z1], [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y0, z1],
          [x0, y0, z0, x0, y0, z1], [x1, y0, z0, x1, y0, z1], [x1, y1, z0, x1, y1, z1], [x0, y1, z0, x0, y1, z1]
        ];
        for (const seg of e) this._pushLine(seg);
      }
    }

    // Paredes retangulares ocas (4 paredes separadas para corte limpo)
    addHollowBox(cx, cy, zBase, dxExt, dyExt, wallT, h, color, alpha = 1.0, clippable = true) {
      const dxInt = dxExt - 2 * wallT;
      const dyInt = dyExt - 2 * wallT;
      if (dxInt <= 0 || dyInt <= 0 || h <= 0) return;
      // Parede esquerda (-X) e direita (+X)
      this.addBox(cx - dxExt / 2 + wallT / 2, cy, zBase, wallT, dyExt, h, color, alpha, clippable);
      this.addBox(cx + dxExt / 2 - wallT / 2, cy, zBase, wallT, dyExt, h, color, alpha, clippable);
      // Parede traseira (+Y) — não sofre corte no corte frontal
      this.addBox(cx, cy + dyExt / 2 - wallT / 2, zBase, dxInt, wallT, h, color, alpha, clippable);
      // Parede frontal (-Y) — cortada pelo plano uClipY quando corte ativo
      this.addBox(cx, cy - dyExt / 2 + wallT / 2, zBase, dxInt, wallT, h, color, alpha, clippable);
    }

    addCylinder(cx, cy, zBase, radius, h, color, alpha = 1.0, clippable = true, segs = 28) {
      if (radius <= 0 || h <= 0) return;
      const pos = [], norm = [];
      const z0 = zBase, z1 = zBase + h;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const x0 = cx + radius * c0, y0 = cy + radius * s0;
        const x1 = cx + radius * c1, y1 = cy + radius * s1;
        // Lado
        pos.push(x0, y0, z0, x1, y1, z0, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y0, z1);
        norm.push(c0, s0, 0, c1, s1, 0, c1, s1, 0, c0, s0, 0, c1, s1, 0, c0, s0, 0);
        // Tampa superior
        pos.push(cx, cy, z1, x0, y0, z1, x1, y1, z1);
        norm.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
        // Tampa inferior
        pos.push(cx, cy, z0, x1, y1, z0, x0, y0, z0);
        norm.push(0, 0, -1, 0, 0, -1, 0, 0, -1);

        if (alpha >= 0.95) {
          this._pushLine([x0, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z0]);
        }
      }
      this._pushMesh(alpha < 0.99 ? this.transparent : this.opaque, pos, norm, color, alpha, clippable);
    }

    addHollowCylinder(cx, cy, zBase, rExt, wallT, h, color, alpha = 1.0, clippable = true, segs = 32) {
      const rInt = rExt - wallT;
      if (rInt <= 0 || h <= 0) return;
      const pos = [], norm = [];
      const z0 = zBase, z1 = zBase + h;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const ox0 = cx + rExt * c0, oy0 = cy + rExt * s0;
        const ox1 = cx + rExt * c1, oy1 = cy + rExt * s1;
        const ix0 = cx + rInt * c0, iy0 = cy + rInt * s0;
        const ix1 = cx + rInt * c1, iy1 = cy + rInt * s1;

        // Parede externa
        pos.push(ox0, oy0, z0, ox1, oy1, z0, ox1, oy1, z1, ox0, oy0, z0, ox1, oy1, z1, ox0, oy0, z1);
        norm.push(c0, s0, 0, c1, s1, 0, c1, s1, 0, c0, s0, 0, c1, s1, 0, c0, s0, 0);
        // Parede interna
        pos.push(ix1, iy1, z0, ix0, iy0, z0, ix0, iy0, z1, ix1, iy1, z0, ix0, iy0, z1, ix1, iy1, z1);
        norm.push(-c1, -s1, 0, -c0, -s0, 0, -c0, -s0, 0, -c1, -s1, 0, -c0, -s0, 0, -c1, -s1, 0);
        // Anel topo
        this.addQuad(pos, norm, [ix0, iy0, z1], [ox0, oy0, z1], [ox1, oy1, z1], [ix1, iy1, z1], [0, 0, 1]);
        // Anel base
        this.addQuad(pos, norm, [ox0, oy0, z0], [ix0, iy0, z0], [ix1, iy1, z0], [ox1, oy1, z0], [0, 0, -1]);

        if (alpha >= 0.95) {
          this._pushLine([ox0, oy0, z1, ox1, oy1, z1, ix0, iy0, z1, ix1, iy1, z1]);
        }
      }
      this._pushMesh(alpha < 0.99 ? this.transparent : this.opaque, pos, norm, color, alpha, clippable);
    }

    addPipe(x1, y1, z1, x2, y2, z2, r, color, clippable = false, segs = 14) {
      const vx = x2 - x1, vy = y2 - y1, vz = z2 - z1;
      const len = Math.hypot(vx, vy, vz);
      if (len < 1e-4) return;
      const az = [vx / len, vy / len, vz / len];
      const tmp = Math.abs(az[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let ux = tmp[1] * az[2] - tmp[2] * az[1];
      let uy = tmp[2] * az[0] - tmp[0] * az[2];
      let uz = tmp[0] * az[1] - tmp[1] * az[0];
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      const wx = az[1] * uz - az[2] * uy;
      const wy = az[2] * ux - az[0] * uz;
      const wz = az[0] * uy - az[1] * ux;

      const pos = [], norm = [];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const n0 = [ux * c0 + wx * s0, uy * c0 + wy * s0, uz * c0 + wz * s0];
        const n1 = [ux * c1 + wx * s1, uy * c1 + wy * s1, uz * c1 + wz * s1];
        const p0a = [x1 + r * n0[0], y1 + r * n0[1], z1 + r * n0[2]];
        const p1a = [x1 + r * n1[0], y1 + r * n1[1], z1 + r * n1[2]];
        const p0b = [x2 + r * n0[0], y2 + r * n0[1], z2 + r * n0[2]];
        const p1b = [x2 + r * n1[0], y2 + r * n1[1], z2 + r * n1[2]];
        pos.push(...p0a, ...p1a, ...p1b, ...p0a, ...p1b, ...p0b);
        norm.push(...n0, ...n1, ...n1, ...n0, ...n1, ...n0);
      }
      this._pushMesh(this.opaque, pos, norm, color, 1.0, clippable);
    }

    addGrid(minX, maxX, minY, maxY, step = 1.0) {
      const gx0 = Math.floor(minX) - 1, gx1 = Math.ceil(maxX) + 1;
      const gy0 = Math.floor(minY) - 1, gy1 = Math.ceil(maxY) + 1;
      for (let x = gx0; x <= gx1; x += step) {
        this.gridLines.push(x, gy0, 0.002, x, gy1, 0.002);
      }
      for (let y = gy0; y <= gy1; y += step) {
        this.gridLines.push(gx0, y, 0.002, gx1, y, 0.002);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // CONSTRUTOR DE CENA BIM A PARTIR DO RESULTADO DE DIMENSIONAMENTO
  // ---------------------------------------------------------------------------
  function buildSceneGeometry(resultado, opts) {
    const mc = new MeshCollector();
    const wallAlpha = opts.xray ? 0.32 : 1.0;

    const COL = {
      concreto: [0.70, 0.74, 0.78],
      concretoEscuro: [0.56, 0.60, 0.65],
      alvenaria: [0.68, 0.62, 0.54],
      tampa: [0.27, 0.33, 0.40],
      tubo: [0.90, 0.34, 0.14],
      tuboGuia: [0.76, 0.18, 0.16],
      brita: [0.47, 0.56, 0.44],
      agua: [0.14, 0.58, 0.88],
      gordura: [0.92, 0.76, 0.20],
      geotextil: [0.20, 0.24, 0.29],
      solo: [0.58, 0.44, 0.30],
      areia: [0.84, 0.66, 0.34]
    };

    const layout = resultado.layout3D;
    const b = layout.bounds;
    mc.addGrid(b.minX, b.maxX, b.minY, b.maxY, 1.0);

    const tub = resultado.tubulacoes;

    for (const u of layout.unidades) {
      mc.setUnitClipY(u.cy);
      if (u.tipo === 'CaixaGordura') {
        const cg = u.dados;
        const hParede = u.zTopo - cg.espTampaM - u.zFundoInt;
        if (cg.forma === 'Cilíndrica') {
          const rInt = cg.diametroM / 2;
          const rExt = rInt + cg.espParedeM;
          mc.addHollowCylinder(u.cx, u.cy, u.zFundoInt, rExt, cg.espParedeM, hParede, COL.concreto, wallAlpha, true);
          mc.addCylinder(u.cx, u.cy, u.zFundoExt, rExt, cg.espFundoM, COL.concretoEscuro, 1.0, true);
          mc.addCylinder(u.cx, u.cy, u.zTopo - cg.espTampaM, rExt, cg.espTampaM, COL.tampa, wallAlpha, true);
          const rP = cg.dnSaidaMm / 2000;
          mc.addPipe(u.cx + rInt - 0.08, u.cy, u.zSaidaInvert + 0.06, u.cx + rInt - 0.08, u.cy, u.zSaidaInvert - cg.alturaSubmersaSeptoM, rP, COL.tubo, false);
          mc.addPipe(u.cx + rInt - 0.08, u.cy, u.zSaidaInvert + rP, u.xEnd + 0.04, u.cy, u.zSaidaInvert + rP, rP, COL.tubo, false);
          mc.addCylinder(u.cx, u.cy, u.zFundoInt + 0.01, rInt - 0.01, Math.max(0.05, u.zNA - u.zFundoInt), COL.gordura, 0.65, true);
        } else {
          mc.addHollowBox(u.cx, u.cy, u.zFundoInt, u.lenExt, u.widExt, cg.espParedeM, hParede, COL.concreto, wallAlpha, true);
          mc.addBox(u.cx, u.cy, u.zFundoExt, u.lenExt, u.widExt, cg.espFundoM, COL.concretoEscuro, 1.0, true);
          mc.addBox(u.cx, u.cy, u.zTopo - cg.espTampaM, u.lenExt, u.widExt, cg.espTampaM, COL.tampa, wallAlpha, true);
          const xSepto = u.cx + u.lenInt / 2 - 0.20;
          const zBaseS = u.zNA - cg.alturaSubmersaSeptoM;
          mc.addBox(xSepto, u.cy, zBaseS, 0.08, u.widInt - 0.02, (u.zTopo - cg.espTampaM) - zBaseS, COL.concretoEscuro, 1.0, false);
          mc.addBox(u.cx, u.cy, u.zFundoInt + 0.01, u.lenInt - 0.02, u.widInt - 0.02, Math.max(0.05, u.zNA - u.zFundoInt), COL.gordura, 0.62, true);
        }
        mc.labels.push({ x: u.cx, y: u.cy, z: 0.35, title: cg.codigo, sub: `${cg.volumeRetencaoL} L` });
      }

      else if (u.tipo === 'TanqueSeptico') {
        const ts = u.dados;
        const hParede = u.zLajeInf - u.zFundoInt;
        const rIn = (tub.dnEntradaMm || 100) / 2000;
        const rOut = (tub.dnTanqueFiltroMm || 100) / 2000;

        if (ts.geometriaTipo === 'Cilíndrico') {
          const rInt = ts.diametroM / 2;
          const rExt = rInt + ts.espParedeM;
          mc.addHollowCylinder(u.cx, u.cy, u.zFundoInt, rExt, ts.espParedeM, hParede, COL.concreto, wallAlpha, true);
          mc.addCylinder(u.cx, u.cy, u.zFundoExt, rExt, ts.espFundoM, COL.concretoEscuro, 1.0, true);
          mc.addCylinder(u.cx, u.cy, u.zLajeInf, rExt, ts.espLajeTopoM, COL.concreto, wallAlpha, true);
          mc.addCylinder(u.cx, u.cy, u.zTopo, 0.30, 0.12, COL.tampa, 1.0, true);
          mc.addCylinder(u.cx, u.cy, u.zFundoInt + 0.01, rInt - 0.015, ts.profundidadeAdotadaM, COL.agua, 0.42, true);
        } else {
          mc.addHollowBox(u.cx, u.cy, u.zFundoInt, u.lenExt, u.widExt, ts.espParedeM, hParede, COL.concreto, wallAlpha, true);
          mc.addBox(u.cx, u.cy, u.zFundoExt, u.lenExt, u.widExt, ts.espFundoM, COL.concretoEscuro, 1.0, true);
          mc.addBox(u.cx, u.cy, u.zLajeInf, u.lenExt, u.widExt, ts.espLajeTopoM, COL.concreto, wallAlpha, true);
          const xH1 = u.cx - u.lenInt / 2 + Math.min(0.45, u.lenInt * 0.25);
          const xH2 = u.cx + u.lenInt / 2 - Math.min(0.45, u.lenInt * 0.25);
          mc.addCylinder(xH1, u.cy, u.zTopo, 0.30, 0.12, COL.tampa, 1.0, true);
          mc.addCylinder(xH2, u.cy, u.zTopo, 0.30, 0.12, COL.tampa, 1.0, true);
          if (ts.numeroCamaras >= 2) {
            const xSepto = u.cx - u.lenInt / 2 + (2 / 3) * u.lenInt;
            const zFT = u.zNA - 0.55;
            const zFB = Math.max(u.zFundoInt + 0.25, zFT - 0.25);
            mc.addBox(xSepto, u.cy, zFT, 0.12, u.widInt - 0.02, u.zLajeInf - zFT, COL.concretoEscuro, 1.0, false);
            mc.addBox(xSepto, u.cy, u.zFundoInt, 0.12, u.widInt - 0.02, zFB - u.zFundoInt, COL.concretoEscuro, 1.0, false);
          }
          mc.addBox(u.cx, u.cy, u.zFundoInt + 0.01, u.lenInt - 0.03, u.widInt - 0.03, ts.profundidadeAdotadaM, COL.agua, 0.42, true);
        }

        // Tês de entrada e saída
        const xTeIn = u.cx - u.lenInt / 2 + 0.22;
        const zInA = u.zEntradaInvert + rIn;
        mc.addPipe(u.xStart - 0.05, u.cy, zInA, xTeIn, u.cy, zInA, rIn, COL.tubo, false);
        mc.addPipe(xTeIn, u.cy, zInA + 0.12, xTeIn, u.cy, u.zSaidaInvert - ts.imersaoEntradaM, rIn, COL.tubo, false);

        const xTeOut = u.cx + u.lenInt / 2 - 0.22;
        const zOutA = u.zSaidaInvert + rOut;
        mc.addPipe(xTeOut, u.cy, zOutA, u.xEnd + 0.05, u.cy, zOutA, rOut, COL.tubo, false);
        mc.addPipe(xTeOut, u.cy, zInA + 0.12, xTeOut, u.cy, u.zSaidaInvert - ts.imersaoSaidaM, rOut, COL.tubo, false);

        if (ts.possuiTuboGuiaLodo) {
          mc.addPipe(u.cx, u.cy, u.zTopo + 0.06, u.cx, u.cy, u.zNA - ts.profundidadeTuboGuiaM, 0.075, COL.tuboGuia, false);
        }

        mc.labels.push({
          x: u.cx, y: u.cy, z: 0.45,
          title: u.nome,
          sub: `${ts.volumeUtilM3.toFixed(2)} m³ | h=${ts.profundidadeAdotadaM.toFixed(2)}m`
        });
      }

      else if (u.tipo === 'FiltroAnaerobio') {
        const fa = u.dados;
        const hParede = u.zLajeInf - u.zFundoInt;
        const rIn = (tub.dnTanqueFiltroMm || 100) / 2000;
        const rOut = (tub.dnFiltroDisposicaoMm || 100) / 2000;

        if (fa.geometriaTipo === 'Cilíndrico') {
          const rInt = fa.diametroM / 2;
          const rExt = rInt + fa.espParedeM;
          mc.addHollowCylinder(u.cx, u.cy, u.zFundoInt, rExt, fa.espParedeM, hParede, COL.concreto, wallAlpha, true);
          mc.addCylinder(u.cx, u.cy, u.zFundoExt, rExt, fa.espFundoM, COL.concretoEscuro, 1.0, true);
          mc.addCylinder(u.cx, u.cy, u.zLajeInf, rExt, fa.espLajeTopoM, COL.concreto, wallAlpha, true);
          mc.addCylinder(u.cx, u.cy, u.zFundoFalsoTopo - fa.espFundoFalsoM, rInt - 0.01, fa.espFundoFalsoM, COL.tampa, 1.0, true);
          mc.addCylinder(u.cx, u.cy, u.zFundoFalsoTopo, rInt - 0.015, fa.alturaLeitoM, COL.brita, 0.92, true);
          mc.addCylinder(u.cx, u.cy, u.zLeitoTopo, rInt - 0.015, Math.max(0.05, u.zNA - u.zLeitoTopo), COL.agua, 0.45, true);
        } else {
          mc.addHollowBox(u.cx, u.cy, u.zFundoInt, u.lenExt, u.widExt, fa.espParedeM, hParede, COL.concreto, wallAlpha, true);
          mc.addBox(u.cx, u.cy, u.zFundoExt, u.lenExt, u.widExt, fa.espFundoM, COL.concretoEscuro, 1.0, true);
          mc.addBox(u.cx, u.cy, u.zLajeInf, u.lenExt, u.widExt, fa.espLajeTopoM, COL.concreto, wallAlpha, true);
          mc.addBox(u.cx, u.cy, u.zFundoFalsoTopo - fa.espFundoFalsoM, u.lenInt - 0.02, u.widInt - 0.02, fa.espFundoFalsoM, COL.tampa, 1.0, true);
          mc.addBox(u.cx, u.cy, u.zFundoFalsoTopo, u.lenInt - 0.03, u.widInt - 0.03, fa.alturaLeitoM, COL.brita, 0.92, true);
          mc.addBox(u.cx, u.cy, u.zLeitoTopo, u.lenInt - 0.03, u.widInt - 0.03, Math.max(0.05, u.zNA - u.zLeitoTopo), COL.agua, 0.45, true);
        }
        mc.addCylinder(u.cx, u.cy, u.zTopo, 0.30, 0.12, COL.tampa, 1.0, true);

        const zInA = u.zEntradaInvert + rIn;
        mc.addPipe(u.xStart - 0.05, u.cy, zInA, u.cx, u.cy, zInA, rIn, COL.tubo, false);
        mc.addPipe(u.cx, u.cy, u.zTopo + 0.06, u.cx, u.cy, u.zFundoInt + 0.30, Math.max(rIn, 0.075), COL.tuboGuia, false);
        const zOutA = u.zSaidaInvert + rOut;
        mc.addPipe(u.cx + u.lenInt / 2 - 0.18, u.cy, zOutA, u.xEnd + 0.05, u.cy, zOutA, rOut, COL.tubo, false);

        mc.labels.push({
          x: u.cx, y: u.cy, z: 0.45,
          title: 'Filtro Anaeróbio',
          sub: `${fa.volumeUtilLeitoM3.toFixed(2)} m³ | Brita 4/5`
        });
      }

      else if (u.tipo === 'CaixaInspecao') {
        const ci = u.dados;
        const hParede = u.zTopo - ci.espTampaM - u.zFundoInt;
        mc.addHollowBox(u.cx, u.cy, u.zFundoInt, u.lenExt, u.widExt, ci.espParedeM, hParede, COL.concreto, wallAlpha, true);
        mc.addBox(u.cx, u.cy, u.zFundoExt, u.lenExt, u.widExt, ci.espFundoM, COL.concretoEscuro, 1.0, true);
        mc.addBox(u.cx, u.cy, u.zTopo - ci.espTampaM, u.lenExt, u.widExt, ci.espTampaM, COL.tampa, wallAlpha, true);
        mc.labels.push({ x: u.cx, y: u.cy, z: 0.32, title: ci.sigla, sub: '0,60×0,60m' });
      }

      else if (u.tipo === 'Sumidouro') {
        const df = u.dados;
        const rInt = df.diametroSumidouroM / 2;
        const rExt = rInt + df.espParedeM;
        const hParede = u.zTopo - df.espTampaM - u.zFundoInt;
        mc.addHollowCylinder(u.cx, u.cy, u.zFundoInt, rExt, df.espParedeM, hParede, COL.alvenaria, wallAlpha, true);
        mc.addCylinder(u.cx, u.cy, u.zTopo - df.espTampaM, rExt, df.espTampaM, COL.concreto, wallAlpha, true);
        mc.addCylinder(u.cx, u.cy, u.zTopo, 0.30, 0.12, COL.tampa, 1.0, true);
        mc.addCylinder(u.cx, u.cy, u.zFundoInt, rInt - 0.015, df.alturaBritaFundoM, COL.brita, 1.0, true);
        if (df.regiaoArenosa) {
          mc.addHollowCylinder(u.cx, u.cy, u.zFundoInt, rExt + 0.50, 0.50, hParede, COL.areia, 0.42, true);
        }
        mc.labels.push({
          x: u.cx, y: u.cy, z: 0.45,
          title: u.nome,
          sub: `Ø${df.diametroSumidouroM.toFixed(2)}m × h=${df.profundidadeUtilSumidouroM.toFixed(2)}m`
        });
      }

      else if (u.tipo === 'ValaInfiltracao') {
        const df = u.dados;
        const L = u.lenInt;
        const W = u.widInt;
        const rPipe = (tub.dnFiltroDisposicaoMm || 100) / 2000;
        mc.addBox(u.cx, u.cy, u.zFundoInt, L, W, df.profundidadeBritaM, COL.brita, 0.90, true);
        mc.addBox(u.cx, u.cy, u.zManta, L, W, 0.018, COL.geotextil, 1.0, true, false);
        mc.addBox(u.cx, u.cy, u.zManta + 0.018, L, W, df.alturaReaterroM - 0.018, COL.solo, opts.xray ? 0.25 : 0.58, true, false);
        const zEnd = u.zTuboCenterEnd !== undefined ? u.zTuboCenterEnd : u.zTuboCenter;
        mc.addPipe(u.xStart, u.cy, u.zTuboCenter, u.xEnd - 0.15, u.cy, zEnd, rPipe, COL.tubo, false);

        const xV1 = u.xStart + Math.min(1.0, L * 0.2);
        const xV2 = u.xEnd - Math.min(1.0, L * 0.2);
        mc.addPipe(xV1, u.cy, u.zTuboCenter, xV1, u.cy, 0.30, rPipe, COL.tuboGuia, false);
        mc.addCylinder(xV1, u.cy, 0.30, 0.10, 0.06, COL.tampa, 1.0, false);
        mc.addPipe(xV2, u.cy, zEnd, xV2, u.cy, 0.30, rPipe, COL.tuboGuia, false);
        mc.addCylinder(xV2, u.cy, 0.30, 0.10, 0.06, COL.tampa, 1.0, false);

        mc.labels.push({
          x: u.cx, y: u.cy, z: 0.45,
          title: u.nome,
          sub: `L=${L.toFixed(1)}m × W=${W.toFixed(2)}m`
        });
      }
    }

    // Tubulações de interconexão
    for (const p of layout.tubulacoes) {
      const r = (p.dnMm || 100) / 2000;
      mc.addPipe(p.x1, p.y1, p.z1 + r, p.x2, p.y2, p.z2 + r, r, COL.tubo, false);
    }

    return mc;
  }

  // ---------------------------------------------------------------------------
  // COMPILADOR SHADER WEBGL E CLASSE VIEWER3D
  // ---------------------------------------------------------------------------
  const VS_MESH = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    uniform mat4 uMVP;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    void main() {
      vNorm = aNorm;
      vWorldPos = aPos;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FS_MESH = `
    precision mediump float;
    uniform vec3 uColor;
    uniform float uAlpha;
    uniform float uUseClip;
    uniform float uClipY;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    void main() {
      if (uUseClip > 0.5 && vWorldPos.y < uClipY) {
        discard;
      }
      vec3 n = normalize(vNorm);
      if (!gl_FrontFacing) n = -n;
      vec3 light1 = normalize(vec3(0.55, -0.45, 0.85));
      vec3 light2 = normalize(vec3(-0.6, 0.65, 0.40));
      float d1 = max(dot(n, light1), 0.0);
      float d2 = max(dot(n, light2), 0.0);
      float hemi = 0.5 + 0.5 * n.z;
      vec3 lit = uColor * (0.36 + 0.52 * d1 + 0.22 * d2 + 0.14 * hemi);
      gl_FragColor = vec4(lit, uAlpha);
    }
  `;

  const VS_LINE = `
    attribute vec3 aPos;
    uniform mat4 uMVP;
    varying vec3 vWorldPos;
    void main() {
      vWorldPos = aPos;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FS_LINE = `
    precision mediump float;
    uniform vec4 uColor;
    uniform float uUseClip;
    uniform float uClipY;
    varying vec3 vWorldPos;
    void main() {
      if (uUseClip > 0.5 && vWorldPos.y < uClipY) {
        discard;
      }
      gl_FragColor = uColor;
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    return p;
  }

  class Viewer3D {
    constructor(canvas, labelOverlay) {
      this.canvas = canvas;
      this.overlay = labelOverlay;
      this.gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
      this.enabled = !!this.gl;

      this.opts = {
        cutaway: true,
        clipY: 0.0,
        xray: false,
        showLabels: true,
        showGrid: true,
        theme: 'light'
      };

      this.cam = {
        yaw: -0.62,
        pitch: 0.42,
        dist: 12.0,
        target: [3.0, 0.0, -1.0]
      };

      this.resultado = null;
      this.gpuMeshesOpaque = [];
      this.gpuMeshesTransp = [];
      this.gpuEdgeGroups = [];
      this.gpuGrid = null;
      this.labels = [];

      if (this.enabled) {
        this._initGL();
        this._initEvents();
      }
    }

    _initGL() {
      const gl = this.gl;
      this.progMesh = createProgram(gl, VS_MESH, FS_MESH);
      this.progLine = createProgram(gl, VS_LINE, FS_LINE);

      this.locMesh = {
        aPos: gl.getAttribLocation(this.progMesh, 'aPos'),
        aNorm: gl.getAttribLocation(this.progMesh, 'aNorm'),
        uMVP: gl.getUniformLocation(this.progMesh, 'uMVP'),
        uColor: gl.getUniformLocation(this.progMesh, 'uColor'),
        uAlpha: gl.getUniformLocation(this.progMesh, 'uAlpha'),
        uUseClip: gl.getUniformLocation(this.progMesh, 'uUseClip'),
        uClipY: gl.getUniformLocation(this.progMesh, 'uClipY')
      };
      this.locLine = {
        aPos: gl.getAttribLocation(this.progLine, 'aPos'),
        uMVP: gl.getUniformLocation(this.progLine, 'uMVP'),
        uColor: gl.getUniformLocation(this.progLine, 'uColor'),
        uUseClip: gl.getUniformLocation(this.progLine, 'uUseClip'),
        uClipY: gl.getUniformLocation(this.progLine, 'uClipY')
      };

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    _initEvents() {
      let dragging = false;
      let panMode = false;
      let lastX = 0, lastY = 0;

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('mousedown', (e) => {
        dragging = true;
        panMode = e.button === 2 || e.shiftKey;
        lastX = e.clientX;
        lastY = e.clientY;
      });
      window.addEventListener('mouseup', () => { dragging = false; });
      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (panMode) {
          const scale = this.cam.dist * 0.0018;
          const sy = Math.sin(this.cam.yaw), cy = Math.cos(this.cam.yaw);
          this.cam.target[0] -= (dx * sy) * scale;
          this.cam.target[1] += (dx * cy) * scale;
          this.cam.target[2] += dy * scale;
        } else {
          this.cam.yaw -= dx * 0.008;
          this.cam.pitch = Math.max(-1.45, Math.min(1.48, this.cam.pitch + dy * 0.008));
        }
        this.render();
      });

      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.12 : 0.89;
        this.cam.dist = Math.max(2.0, Math.min(80.0, this.cam.dist * factor));
        this.render();
      }, { passive: false });
    }

    _clearBuffers() {
      const gl = this.gl;
      for (const m of this.gpuMeshesOpaque.concat(this.gpuMeshesTransp)) {
        gl.deleteBuffer(m.vboPos);
        gl.deleteBuffer(m.vboNorm);
      }
      for (const eg of this.gpuEdgeGroups) gl.deleteBuffer(eg.vbo);
      if (this.gpuGrid) gl.deleteBuffer(this.gpuGrid.vbo);
      this.gpuMeshesOpaque = [];
      this.gpuMeshesTransp = [];
      this.gpuEdgeGroups = [];
      this.gpuGrid = null;
    }

    _uploadMeshList(list) {
      const gl = this.gl;
      return list.map((m) => {
        const vboPos = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
        gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
        const vboNorm = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
        gl.bufferData(gl.ARRAY_BUFFER, m.norm, gl.STATIC_DRAW);
        return { vboPos, vboNorm, count: m.pos.length / 3, color: m.color, alpha: m.alpha, clippable: m.clippable, clipY: m.clipY };
      });
    }

    setData(resultado, resetCamera = false) {
      this.resultado = resultado;
      if (!this.enabled || !resultado) return;
      this._clearBuffers();

      const mc = buildSceneGeometry(resultado, this.opts);
      this.gpuMeshesOpaque = this._uploadMeshList(mc.opaque);
      this.gpuMeshesTransp = this._uploadMeshList(mc.transparent);
      this.labels = mc.labels;

      const gl = this.gl;
      for (const [clipY, arr] of mc.lineGroups.entries()) {
        if (arr.length === 0) continue;
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
        this.gpuEdgeGroups.push({ vbo, count: arr.length / 3, clipY });
      }
      if (mc.gridLines.length > 0) {
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mc.gridLines), gl.STATIC_DRAW);
        this.gpuGrid = { vbo, count: mc.gridLines.length / 3 };
      }

      if (resetCamera) this.fitCamera();
      this.render();
    }

    setOption(key, val) {
      this.opts[key] = val;
      if (key === 'xray' && this.resultado) {
        this.setData(this.resultado, false);
      } else {
        this.render();
      }
    }

    setPresetView(preset) {
      this.fitCamera();
      if (preset === 'iso') {
        this.cam.yaw = -0.68;
        this.cam.pitch = 0.42;
      } else if (preset === 'front') {
        this.cam.yaw = -Math.PI / 2;
        this.cam.pitch = 0.04;
      } else if (preset === 'top') {
        this.cam.yaw = -Math.PI / 2;
        this.cam.pitch = 1.46;
      } else if (preset === 'side') {
        this.cam.yaw = 0.0;
        this.cam.pitch = 0.20;
      }
      this.render();
    }

    fitCamera() {
      if (!this.resultado) return;
      const b = this.resultado.layout3D.bounds;
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const span = Math.max(b.maxX - b.minX, b.maxY - b.minY, 4.5);
      this.cam.target = [cx, cy, cz];
      this.cam.dist = Math.min(42, span * 1.15);
    }

    resize() {
      if (!this.canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));
      if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
        this.canvas.width = Math.floor(w * dpr);
        this.canvas.height = Math.floor(h * dpr);
      }
    }

    render() {
      if (!this.enabled) return;
      this.resize();
      const gl = this.gl;
      const w = this.canvas.width;
      const h = this.canvas.height;
      gl.viewport(0, 0, w, h);

      // Fundo técnico adaptável (Claro Arquitetônico vs Escuro CAD Studio)
      const isDark =
        this.opts.theme === 'dark' ||
        (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark');
      if (isDark) {
        gl.clearColor(0.055, 0.072, 0.105, 1.0);
      } else {
        gl.clearColor(0.952, 0.965, 0.980, 1.0);
      }
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const eye = [
        this.cam.target[0] + this.cam.dist * Math.cos(this.cam.pitch) * Math.cos(this.cam.yaw),
        this.cam.target[1] + this.cam.dist * Math.cos(this.cam.pitch) * Math.sin(this.cam.yaw),
        this.cam.target[2] + this.cam.dist * Math.sin(this.cam.pitch)
      ];
      const view = mat4LookAt(eye, this.cam.target, [0, 0, 1]);
      const proj = mat4Perspective((42 * Math.PI) / 180, w / h, 0.1, 200.0);
      const mvp = mat4Multiply(proj, view);

      // 1. Grid TN=0.00
      if (this.opts.showGrid && this.gpuGrid) {
        gl.useProgram(this.progLine);
        gl.uniformMatrix4fv(this.locLine.uMVP, false, mvp);
        if (isDark) gl.uniform4f(this.locLine.uColor, 0.25, 0.34, 0.48, 0.45);
        else gl.uniform4f(this.locLine.uColor, 0.72, 0.78, 0.85, 0.65);
        gl.uniform1f(this.locLine.uUseClip, 0.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.gpuGrid.vbo);
        gl.enableVertexAttribArray(this.locLine.aPos);
        gl.vertexAttribPointer(this.locLine.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gpuGrid.count);
      }

      const drawMeshes = (list) => {
        gl.useProgram(this.progMesh);
        gl.uniformMatrix4fv(this.locMesh.uMVP, false, mvp);
        for (const m of list) {
          gl.uniform3fv(this.locMesh.uColor, m.color);
          gl.uniform1f(this.locMesh.uAlpha, m.alpha);
          gl.uniform1f(this.locMesh.uUseClip, this.opts.cutaway && m.clippable ? 1.0 : 0.0);
          gl.uniform1f(this.locMesh.uClipY, m.clipY + this.opts.clipY);

          gl.bindBuffer(gl.ARRAY_BUFFER, m.vboPos);
          gl.enableVertexAttribArray(this.locMesh.aPos);
          gl.vertexAttribPointer(this.locMesh.aPos, 3, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, m.vboNorm);
          gl.enableVertexAttribArray(this.locMesh.aNorm);
          gl.vertexAttribPointer(this.locMesh.aNorm, 3, gl.FLOAT, false, 0, 0);

          gl.drawArrays(gl.TRIANGLES, 0, m.count);
        }
      };

      // 2. Malhas Opacas
      gl.depthMask(true);
      drawMeshes(this.gpuMeshesOpaque);

      // 3. Arestas técnicas (por grupo de eixo Y de cada unidade)
      if (this.gpuEdgeGroups.length > 0 && !this.opts.xray) {
        gl.useProgram(this.progLine);
        gl.uniformMatrix4fv(this.locLine.uMVP, false, mvp);
        gl.uniform4f(this.locLine.uColor, 0.16, 0.22, 0.30, 0.55);
        gl.uniform1f(this.locLine.uUseClip, this.opts.cutaway ? 1.0 : 0.0);
        for (const eg of this.gpuEdgeGroups) {
          gl.uniform1f(this.locLine.uClipY, eg.clipY + this.opts.clipY);
          gl.bindBuffer(gl.ARRAY_BUFFER, eg.vbo);
          gl.enableVertexAttribArray(this.locLine.aPos);
          gl.vertexAttribPointer(this.locLine.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.LINES, 0, eg.count);
        }
      }

      // 4. Malhas Transparentes (água, gordura, solo, raio-X)
      gl.depthMask(false);
      drawMeshes(this.gpuMeshesTransp);
      gl.depthMask(true);

      // 5. Rótulos projetados
      this._renderLabels(mvp);
    }

    _renderLabels(mvp) {
      if (!this.overlay) return;
      if (!this.opts.showLabels) {
        this.overlay.innerHTML = '';
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      const projected = [];
      for (const lb of this.labels) {
        const pt = projectPoint(mvp, lb.x, lb.y, lb.z, rect.width, rect.height);
        if (!pt || pt.x < -50 || pt.x > rect.width + 50 || pt.y < -30 || pt.y > rect.height + 30) continue;
        projected.push({ x: pt.x, y: pt.y, title: lb.title, sub: lb.sub });
      }
      // Evitar sobreposição de rótulos próximos em tela
      projected.sort((a, b) => a.x - b.x);
      for (let i = 0; i < projected.length; i++) {
        for (let j = 0; j < i; j++) {
          if (Math.abs(projected[i].x - projected[j].x) < 112 && Math.abs(projected[i].y - projected[j].y) < 34) {
            projected[i].y = Math.max(36, projected[j].y - 36);
          }
        }
      }
      this.overlay.innerHTML = projected
        .map(
          (p) =>
            `<div class="v3d-tag" style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;">
              <strong>${p.title}</strong><span>${p.sub}</span>
            </div>`
        )
        .join('');
    }
  }

  ETE.Viewer3D = Viewer3D;
})(typeof window !== 'undefined' ? window : globalThis);
