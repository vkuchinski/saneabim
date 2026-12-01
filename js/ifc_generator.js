/**
 * SaneaBIM — Gerador Nativo de Arquivos BIM IFC4 (.ifc / ISO 10303-21)
 * 100% Client-Side (JavaScript puro, sem backend)
 * Compatível com: FreeCAD (BIM Workbench), Blender + Bonsai BIM (IfcOpenShell) e BIMCraft.
 *
 * Recursos IFC4 implementados:
 *  - Hierarquia espacial completa: IfcProject -> IfcSite -> IfcBuilding -> IfcBuildingStorey (TN=0.00)
 *  - Agrupamento funcional em IfcSystem ("Sistema de Tratamento de Esgoto Sanitário")
 *  - Decomposição limpa (IfcRelAggregates) de cada unidade em seus componentes construtivos 3D
 *  - Sólidos paramétricos manifold (IfcExtrudedAreaSolid com perfis Circle, CircleHollow, Rectangle, RectangleHollow)
 *  - Estilos visuais (IfcSurfaceStyle + IfcStyledItem) e Materiais semânticos (IfcMaterial)
 *  - Property Sets (Pset_DimensionamentoETE) e Quantitativos (Qto_DimensionamentoETE) embarcados
 *  - Codificação STEP \X2\...\X0\ para acentuação em português (ç, ã, é, m³, Ø)
 */
(function (root) {
  'use strict';

  const ETE = (root.ETE = root.ETE || {});

  const IFC_B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';

  function generateIfcGuid() {
    // Gera GUID IFC4 de 22 caracteres (128 bits comprimidos, 1º char em 0..3)
    let guid = IFC_B64[Math.floor(Math.random() * 4)];
    for (let i = 1; i < 22; i++) {
      guid += IFC_B64[Math.floor(Math.random() * 64)];
    }
    return guid;
  }

  function encodeStepString(str) {
    if (str === null || str === undefined) return "''";
    const s = String(str);
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code === 39) {
        out += "''";
      } else if (code === 92) {
        out += '\\\\';
      } else if (code >= 32 && code <= 126) {
        out += s[i];
      } else {
        out += '\\X2\\' + code.toString(16).toUpperCase().padStart(4, '0') + '\\X0\\';
      }
    }
    return `'${out}'`;
  }

  function fmtNum(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '0.';
    const v = Math.abs(n) < 1e-9 ? 0 : n;
    const s = v.toFixed(6).replace(/0+$/, '');
    return s.endsWith('.') ? s : s;
  }

  class Ifc4Builder {
    constructor(projectName, authorName) {
      this.nextId = 1;
      this.lines = [];
      this.projectName = projectName || 'ETE Sanitária Parametrizada';
      this.authorName = authorName || 'Engenharia Sanitária';
      this.styles = {};
      this.materials = {};
      this.storeyProducts = [];
      this.systemProducts = [];

      this._initBase();
    }

    add(entityStr) {
      const id = this.nextId++;
      this.lines.push(`#${id}=${entityStr};`);
      return `#${id}`;
    }

    _initBase() {
      const nowSec = Math.floor(Date.now() / 1000);
      const person = this.add(`IFCPERSON($,${encodeStepString(this.authorName)},$,$,$,$,$,$)`);
      const org = this.add(`IFCORGANIZATION($,'SaneaBIM','Aplicacao de Dimensionamento de Esgoto Sanitario',$,$)`);
      const pAndO = this.add(`IFCPERSONANDORGANIZATION(${person},${org},$)`);
      const app = this.add(`IFCAPPLICATION(${org},'1.0','SaneaBIM IFC4','SANEABIM')`);
      this.ownerHistory = this.add(`IFCOWNERHISTORY(${pAndO},${app},$,.ADDED.,$,${pAndO},${app},${nowSec})`);

      // Unidades SI (Metros, m², m³, Radianos)
      const uLen = this.add(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`);
      const uArea = this.add(`IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)`);
      const uVol = this.add(`IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)`);
      const uAng = this.add(`IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)`);
      const uAssign = this.add(`IFCUNITASSIGNMENT((${uLen},${uArea},${uVol},${uAng}))`);

      // Contexto Geométrico 3D
      this.origin3D = this.add(`IFCCARTESIANPOINT((0.,0.,0.))`);
      this.dirZ = this.add(`IFCDIRECTION((0.,0.,1.))`);
      this.dirX = this.add(`IFCDIRECTION((1.,0.,0.))`);
      this.dirY = this.add(`IFCDIRECTION((0.,1.,0.))`);
      this.origin2D = this.add(`IFCCARTESIANPOINT((0.,0.))`);
      this.dir2DX = this.add(`IFCDIRECTION((1.,0.))`);
      this.pos2DZero = this.add(`IFCAXIS2PLACEMENT2D(${this.origin2D},${this.dir2DX})`);

      const worldAxes = this.add(`IFCAXIS2PLACEMENT3D(${this.origin3D},${this.dirZ},${this.dirX})`);
      this.context3D = this.add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${worldAxes},$)`);
      this.bodySubContext = this.add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${this.context3D},$,.MODEL_VIEW.,$)`);

      // Hierarquia Espacial
      this.project = this.add(
        `IFCPROJECT('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(this.projectName)},'Sistema de Tratamento de Esgoto Sanitario Parametrizado',$,$,$,(${this.context3D}),${uAssign})`
      );

      this.sitePlacement = this.createPlacement(null, 0, 0, 0);
      this.site = this.add(
        `IFCSITE('${generateIfcGuid()}',${this.ownerHistory},'Terreno','Area de Implantacao da ETE',$,${this.sitePlacement},$,$,.ELEMENT.,$,$,$,$,$)`
      );
      this.buildingPlacement = this.createPlacement(this.sitePlacement, 0, 0, 0);
      this.building = this.add(
        `IFCBUILDING('${generateIfcGuid()}',${this.ownerHistory},'Sistema ETE','Instalacoes de Tratamento de Esgoto',$,${this.buildingPlacement},$,$,.ELEMENT.,$,$,$)`
      );
      this.storeyPlacement = this.createPlacement(this.buildingPlacement, 0, 0, 0);
      this.storey = this.add(
        `IFCBUILDINGSTOREY('${generateIfcGuid()}',${this.ownerHistory},'Nivel Terreno Natural (TN 0.00m)','Cota de referencia 0,00 m',$,${this.storeyPlacement},$,$,.ELEMENT.,0.)`
      );

      this.add(`IFCRELAGGREGATES('${generateIfcGuid()}',${this.ownerHistory},'ProjToSite',$,${this.project},(${this.site}))`);
      this.add(`IFCRELAGGREGATES('${generateIfcGuid()}',${this.ownerHistory},'SiteToBldg',$,${this.site},(${this.building}))`);
      this.add(`IFCRELAGGREGATES('${generateIfcGuid()}',${this.ownerHistory},'BldgToStorey',$,${this.building},(${this.storey}))`);

      // Sistema Hidrossanitário
      this.system = this.add(
        `IFCSYSTEM('${generateIfcGuid()}',${this.ownerHistory},'Sistema de Tratamento de Esgoto Sanitario','ETE dimensionada conforme normas ABNT','Esgoto Sanitario')`
      );

      // Materiais e Estilos pré-definidos
      this._defineStyleAndMaterial('concreto', 'Concreto Armado Impermeabilizado', 0.68, 0.71, 0.74, 0.0);
      this._defineStyleAndMaterial('alvenaria', 'Anel de Concreto Perfurado', 0.62, 0.60, 0.56, 0.0);
      this._defineStyleAndMaterial('tampa', 'Tampao de Inspecao Hermetico', 0.32, 0.36, 0.40, 0.0);
      this._defineStyleAndMaterial('tubo', 'Tubulacao PVC Esgoto Serie R', 0.85, 0.34, 0.14, 0.0);
      this._defineStyleAndMaterial('tubo_guia', 'Tubo Guia PVC Limpeza', 0.78, 0.25, 0.12, 0.0);
      this._defineStyleAndMaterial('brita', 'Meio Filtrante / Camada de Brita', 0.48, 0.54, 0.46, 0.0);
      this._defineStyleAndMaterial('agua', 'Volume Util / Efluente Liquido', 0.16, 0.55, 0.82, 0.58);
      this._defineStyleAndMaterial('gordura', 'Camada de Retencao de Gordura', 0.88, 0.74, 0.22, 0.35);
      this._defineStyleAndMaterial('geotextil', 'Manta Geotextil Bidim', 0.24, 0.27, 0.31, 0.0);
      this._defineStyleAndMaterial('solo', 'Reaterro de Solo Compactado', 0.55, 0.42, 0.28, 0.45);
      this._defineStyleAndMaterial('areia', 'Camada Filtrante Solo Envolvente', 0.82, 0.72, 0.50, 0.55);
    }

    _defineStyleAndMaterial(key, label, r, g, b, transparency) {
      const col = this.add(`IFCCOLOURRGB($,${fmtNum(r)},${fmtNum(g)},${fmtNum(b)})`);
      const rendering = this.add(
        `IFCSURFACESTYLERENDERING(${col},${fmtNum(transparency)},$,$,$,$,$,$,.NOTDEFINED.)`
      );
      const surfStyle = this.add(`IFCSURFACESTYLE(${encodeStepString(label)},.BOTH.,(${rendering}))`);
      this.styles[key] = surfStyle;
      this.materials[key] = this.add(`IFCMATERIAL(${encodeStepString(label)},$,$)`);
    }

    createPlacement(parentPlacement, x, y, z, axisVec, refVec) {
      const pt = this.add(`IFCCARTESIANPOINT((${fmtNum(x)},${fmtNum(y)},${fmtNum(z)}))`);
      let ax = this.dirZ;
      let rf = this.dirX;
      if (axisVec && refVec) {
        ax = this.add(`IFCDIRECTION((${fmtNum(axisVec[0])},${fmtNum(axisVec[1])},${fmtNum(axisVec[2])}))`);
        rf = this.add(`IFCDIRECTION((${fmtNum(refVec[0])},${fmtNum(refVec[1])},${fmtNum(refVec[2])}))`);
      }
      const a2p = this.add(`IFCAXIS2PLACEMENT3D(${pt},${ax},${rf})`);
      return this.add(`IFCLOCALPLACEMENT(${parentPlacement || '$'},${a2p})`);
    }

    _styleSolid(solidRef, styleKey) {
      if (styleKey && this.styles[styleKey]) {
        this.add(`IFCSTYLEDITEM(${solidRef},(${this.styles[styleKey]}),$)`);
      }
      return solidRef;
    }

    // Sólido 1: Prisma Retangular (centrado em cx, cy, base em zBase, altura height)
    makeBoxSolid(cx, cy, zBase, dx, dy, height, styleKey) {
      if (dx <= 0 || dy <= 0 || height <= 0) return null;
      const prof = this.add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${this.pos2DZero},${fmtNum(dx)},${fmtNum(dy)})`);
      const pt = this.add(`IFCCARTESIANPOINT((${fmtNum(cx)},${fmtNum(cy)},${fmtNum(zBase)}))`);
      const pos = this.add(`IFCAXIS2PLACEMENT3D(${pt},${this.dirZ},${this.dirX})`);
      const solid = this.add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${this.dirZ},${fmtNum(height)})`);
      return this._styleSolid(solid, styleKey);
    }

    // Sólido 2: Paredes Retangulares Ocas (dimensões EXTERNAS dxExt, dyExt, espessura wallT)
    makeHollowBoxSolid(cx, cy, zBase, dxExt, dyExt, wallT, height, styleKey) {
      if (dxExt <= 2 * wallT || dyExt <= 2 * wallT || height <= 0) return null;
      const prof = this.add(
        `IFCRECTANGLEHOLLOWPROFILEDEF(.AREA.,$,${this.pos2DZero},${fmtNum(dxExt)},${fmtNum(dyExt)},${fmtNum(wallT)},$,$)`
      );
      const pt = this.add(`IFCCARTESIANPOINT((${fmtNum(cx)},${fmtNum(cy)},${fmtNum(zBase)}))`);
      const pos = this.add(`IFCAXIS2PLACEMENT3D(${pt},${this.dirZ},${this.dirX})`);
      const solid = this.add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${this.dirZ},${fmtNum(height)})`);
      return this._styleSolid(solid, styleKey);
    }

    // Sólido 3: Cilindro Sólido Vertical (centrado em cx, cy, base zBase, raio radius, altura height)
    makeCylinderSolid(cx, cy, zBase, radius, height, styleKey) {
      if (radius <= 0 || height <= 0) return null;
      const prof = this.add(`IFCCIRCLEPROFILEDEF(.AREA.,$,${this.pos2DZero},${fmtNum(radius)})`);
      const pt = this.add(`IFCCARTESIANPOINT((${fmtNum(cx)},${fmtNum(cy)},${fmtNum(zBase)}))`);
      const pos = this.add(`IFCAXIS2PLACEMENT3D(${pt},${this.dirZ},${this.dirX})`);
      const solid = this.add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${this.dirZ},${fmtNum(height)})`);
      return this._styleSolid(solid, styleKey);
    }

    // Sólido 4: Cilindro Oco Vertical (raio EXTERNO rExt, espessura wallT)
    makeHollowCylinderSolid(cx, cy, zBase, rExt, wallT, height, styleKey) {
      if (rExt <= wallT || height <= 0) return null;
      const prof = this.add(
        `IFCCIRCLEHOLLOWPROFILEDEF(.AREA.,$,${this.pos2DZero},${fmtNum(rExt)},${fmtNum(wallT)})`
      );
      const pt = this.add(`IFCCARTESIANPOINT((${fmtNum(cx)},${fmtNum(cy)},${fmtNum(zBase)}))`);
      const pos = this.add(`IFCAXIS2PLACEMENT3D(${pt},${this.dirZ},${this.dirX})`);
      const solid = this.add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${this.dirZ},${fmtNum(height)})`);
      return this._styleSolid(solid, styleKey);
    }

    // Sólido 5: Tubo 3D entre dois pontos arbitrários (x1,y1,z1) -> (x2,y2,z2)
    makePipeSolid(x1, y1, z1, x2, y2, z2, outerRadius, styleKey) {
      const vx = x2 - x1;
      const vy = y2 - y1;
      const vz = z2 - z1;
      const len = Math.hypot(vx, vy, vz);
      if (len < 1e-4) return null;
      const az = [vx / len, vy / len, vz / len];
      // Vetor de referência ortogonal a az
      const tmp = Math.abs(az[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      // cross(tmp, az)
      let rx = tmp[1] * az[2] - tmp[2] * az[1];
      let ry = tmp[2] * az[0] - tmp[0] * az[2];
      let rz = tmp[0] * az[1] - tmp[1] * az[0];
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;

      const wallT = Math.max(0.004, outerRadius * 0.14);
      const prof = this.add(
        `IFCCIRCLEHOLLOWPROFILEDEF(.AREA.,$,${this.pos2DZero},${fmtNum(outerRadius)},${fmtNum(wallT)})`
      );
      const pt = this.add(`IFCCARTESIANPOINT((${fmtNum(x1)},${fmtNum(y1)},${fmtNum(z1)}))`);
      const dirAxis = this.add(`IFCDIRECTION((${fmtNum(az[0])},${fmtNum(az[1])},${fmtNum(az[2])}))`);
      const dirRef = this.add(`IFCDIRECTION((${fmtNum(rx)},${fmtNum(ry)},${fmtNum(rz)}))`);
      const pos = this.add(`IFCAXIS2PLACEMENT3D(${pt},${dirAxis},${dirRef})`);
      const solid = this.add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${this.dirZ},${fmtNum(len)})`);
      return this._styleSolid(solid, styleKey);
    }

    makeProductShape(solids) {
      const valid = solids.filter(Boolean);
      if (valid.length === 0) return '$';
      const rep = this.add(
        `IFCSHAPEREPRESENTATION(${this.bodySubContext},'Body','SweptSolid',(${valid.join(',')}))`
      );
      return this.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    }

    // Cria unidade raiz (Assembly) ligada ao pavimento (Storey) e ao Sistema
    createUnitAssembly(ifcClass, name, description, tag, placement, predefinedType) {
      const pre = predefinedType ? `.${predefinedType}.` : '.NOTDEFINED.';
      let entity;
      if (ifcClass === 'IFCTANK' || ifcClass === 'IFCINTERCEPTOR' || ifcClass === 'IFCDISTRIBUTIONCHAMBERELEMENT' || ifcClass === 'IFCFILTER') {
        entity = this.add(
          `${ifcClass}('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(name)},${encodeStepString(description)},$,${placement},$,${encodeStepString(tag)},${pre})`
        );
      } else {
        entity = this.add(
          `IFCELEMENTASSEMBLY('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(name)},${encodeStepString(description)},$,${placement},$,${encodeStepString(tag)},.FIELD.,${pre})`
        );
      }
      this.storeyProducts.push(entity);
      this.systemProducts.push(entity);
      return entity;
    }

    // Cria sub-elemento geométrico pertencente a uma unidade (via IfcRelAggregates)
    createSubElement(ifcClass, name, description, placement, solids, materialKey, predefinedType) {
      const shape = this.makeProductShape(solids);
      const pre = predefinedType ? `.${predefinedType}.` : '.NOTDEFINED.';
      let entity;
      if (ifcClass === 'IFCPIPESEGMENT') {
        entity = this.add(
          `IFCPIPESEGMENT('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(name)},${encodeStepString(description)},$,${placement},${shape},$,${pre})`
        );
      } else if (ifcClass === 'IFCWALL' || ifcClass === 'IFCSLAB' || ifcClass === 'IFCCOVERING') {
        entity = this.add(
          `${ifcClass}('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(name)},${encodeStepString(description)},$,${placement},${shape},$,${pre})`
        );
      } else {
        entity = this.add(
          `IFCBUILDINGELEMENTPROXY('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(name)},${encodeStepString(description)},$,${placement},${shape},$,.ELEMENT.)`
        );
      }
      if (materialKey && this.materials[materialKey]) {
        this.add(
          `IFCRELASSOCIATESMATERIAL('${generateIfcGuid()}',${this.ownerHistory},$,$,(${entity}),${this.materials[materialKey]})`
        );
      }
      return entity;
    }

    aggregateChildren(parentRef, childRefs, relName) {
      const valid = childRefs.filter(Boolean);
      if (valid.length === 0) return;
      this.add(
        `IFCRELAGGREGATES('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(relName || 'Decomposicao')},$,${parentRef},(${valid.join(',')}))`
      );
    }

    attachPropertySet(elementRef, psetName, props) {
      const propRefs = [];
      for (const p of props) {
        if (p.value === undefined || p.value === null) continue;
        let nominal;
        if (p.type === 'length') nominal = `IFCLENGTHMEASURE(${fmtNum(Number(p.value))})`;
        else if (p.type === 'area') nominal = `IFCAREAMEASURE(${fmtNum(Number(p.value))})`;
        else if (p.type === 'volume') nominal = `IFCVOLUMEMEASURE(${fmtNum(Number(p.value))})`;
        else if (p.type === 'real') nominal = `IFCREAL(${fmtNum(Number(p.value))})`;
        else if (p.type === 'int') nominal = `IFCINTEGER(${Math.round(Number(p.value))})`;
        else nominal = `IFCTEXT(${encodeStepString(p.value)})`;
        propRefs.push(
          this.add(`IFCPROPERTYSINGLEVALUE(${encodeStepString(p.name)},${encodeStepString(p.desc || '')},${nominal},$)`)
        );
      }
      if (propRefs.length === 0) return;
      const pset = this.add(
        `IFCPROPERTYSET('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(psetName)},$,(${propRefs.join(',')}))`
      );
      this.add(
        `IFCRELDEFINESBYPROPERTIES('${generateIfcGuid()}',${this.ownerHistory},$,$,(${elementRef}),${pset})`
      );
    }

    attachQuantities(elementRef, qtoName, quantities) {
      const qRefs = [];
      for (const q of quantities) {
        if (q.value === undefined || q.value === null || q.value <= 0) continue;
        if (q.type === 'volume') {
          qRefs.push(this.add(`IFCQUANTITYVOLUME(${encodeStepString(q.name)},${encodeStepString(q.desc || '')},$,${fmtNum(q.value)},$)`));
        } else if (q.type === 'area') {
          qRefs.push(this.add(`IFCQUANTITYAREA(${encodeStepString(q.name)},${encodeStepString(q.desc || '')},$,${fmtNum(q.value)},$)`));
        } else if (q.type === 'length') {
          qRefs.push(this.add(`IFCQUANTITYLENGTH(${encodeStepString(q.name)},${encodeStepString(q.desc || '')},$,${fmtNum(q.value)},$)`));
        }
      }
      if (qRefs.length === 0) return;
      const qto = this.add(
        `IFCELEMENTQUANTITY('${generateIfcGuid()}',${this.ownerHistory},${encodeStepString(qtoName)},$,$,(${qRefs.join(',')}))`
      );
      this.add(
        `IFCRELDEFINESBYPROPERTIES('${generateIfcGuid()}',${this.ownerHistory},$,$,(${elementRef}),${qto})`
      );
    }

    finalize() {
      if (this.storeyProducts.length > 0) {
        this.add(
          `IFCRELCONTAINEDINSPATIALSTRUCTURE('${generateIfcGuid()}',${this.ownerHistory},'StoreyContainment',$,(${this.storeyProducts.join(',')}),${this.storey})`
        );
      }
      if (this.systemProducts.length > 0) {
        this.add(
          `IFCRELASSIGNSTOGROUP('${generateIfcGuid()}',${this.ownerHistory},'SystemGrouping',$,(${this.systemProducts.join(',')}),$,${this.system})`
        );
      }

      const isoDate = new Date().toISOString().slice(0, 19);
      const header = [
        'ISO-10303-21;',
        'HEADER;',
        "FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');",
        `FILE_NAME(${encodeStepString(this.projectName + '.ifc')},'${isoDate}',(${encodeStepString(this.authorName)}),('SaneaBIM'),'SaneaBIM IFC4 Exporter','SaneaBIM 1.0','');`,
        "FILE_SCHEMA(('IFC4'));",
        'ENDSEC;',
        'DATA;'
      ];
      return header.concat(this.lines, ['ENDSEC;', 'END-ISO-10303-21;', '']).join('\n');
    }
  }

  // ---------------------------------------------------------------------------
  // CONSTRUTORES DE UNIDADES IFC4 (USANDO COORDENADAS DO LAYOUT 3D UNIFICADO)
  // ---------------------------------------------------------------------------

  function attachPipeMeta(b, segRef, meta) {
    const props = [
      { name: 'Funcao', value: meta.funcao || 'Tubulacao ETE', type: 'text' },
      { name: 'DiametroNominal_mm', value: meta.dnMm, type: 'int' },
      { name: 'Comprimento_m', value: meta.comprimentoM, type: 'length' },
      { name: 'Material', value: meta.material || 'PVC Esgoto Serie R', type: 'text' }
    ];
    if (meta.declividadePct !== undefined) {
      props.push({ name: 'Declividade_pct', value: meta.declividadePct, type: 'real' });
    }
    if (meta.cotaRefM !== undefined) {
      props.push({ name: 'CotaReferencia_m', value: meta.cotaRefM, type: 'length' });
    }
    if (meta.imersaoM !== undefined) {
      props.push({ name: 'ProfundidadeImersa_m', value: meta.imersaoM, type: 'length' });
    }
    if (meta.observacao) {
      props.push({ name: 'Observacao', value: meta.observacao, type: 'text' });
    }
    b.attachPropertySet(segRef, 'Pset_TubulacaoETE', props);
    b.attachQuantities(segRef, 'Qto_TubulacaoETE', [
      { name: 'Length', value: meta.comprimentoM, type: 'length' }
    ]);
  }

  function buildCaixaGorduraIFC(b, u) {
    const cg = u.dados;
    const pl = b.createPlacement(b.storeyPlacement, u.cx, u.cy, 0);
    const parent = b.createUnitAssembly('IFCINTERCEPTOR', u.nome, cg.normaRef, cg.codigo, pl, 'GREASE');
    const children = [];
    const subPl = b.createPlacement(pl, 0, 0, 0);

    const hParede = u.zTopo - cg.espTampaM - u.zFundoInt;
    if (cg.forma === 'Cilíndrica') {
      const rInt = cg.diametroM / 2;
      const rExt = rInt + cg.espParedeM;
      children.push(b.createSubElement('IFCWALL', 'Corpo Cilindrico CG', 'Parede impermeabilizada', subPl,
        [b.makeHollowCylinderSolid(0, 0, u.zFundoInt, rExt, cg.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
      children.push(b.createSubElement('IFCSLAB', 'Fundo CG', 'Laje de fundo', subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoExt, rExt, cg.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
      children.push(b.createSubElement('IFCSLAB', 'Tampa Hermetica CG', 'Tampa removivel', subPl,
        [b.makeCylinderSolid(0, 0, u.zTopo - cg.espTampaM, rExt, cg.espTampaM, 'tampa')], 'tampa', 'ROOF'));
      // Septo / Tê de saída submerso
      const rPipe = cg.dnSaidaMm / 2000;
      const compTeCG = (0.06 + cg.alturaSubmersaSeptoM) + (rExt + 0.05 - (rInt - 0.08));
      const teCG = b.createSubElement('IFCPIPESEGMENT', 'Te de Saida Submerso CG', `DN ${cg.dnSaidaMm} mm — Retencao de gordura`, subPl,
        [
          b.makePipeSolid(rInt - 0.08, 0, u.zSaidaInvert + 0.06, rInt - 0.08, 0, u.zSaidaInvert - cg.alturaSubmersaSeptoM, rPipe, 'tubo'),
          b.makePipeSolid(rInt - 0.08, 0, u.zSaidaInvert + rPipe, rExt + 0.05, 0, u.zSaidaInvert + rPipe, rPipe, 'tubo')
        ], 'tubo', 'RIGIDSEGMENT');
      attachPipeMeta(b, teCG, {
        funcao: 'Te de Saida Submerso (Caixa de Gordura)',
        dnMm: cg.dnSaidaMm,
        comprimentoM: compTeCG,
        cotaRefM: u.zSaidaInvert,
        imersaoM: cg.alturaSubmersaSeptoM
      });
      children.push(teCG);
      // Volume líquido / gordura retida
      const hLiq = Math.max(0.05, u.zNA - u.zFundoInt);
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Volume Retencao Gordura', 'Camada liquida e gordura', subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoInt + 0.01, rInt - 0.01, hLiq, 'gordura')], 'gordura'));
    } else {
      children.push(b.createSubElement('IFCWALL', 'Paredes CGE', 'Paredes impermeabilizadas', subPl,
        [b.makeHollowBoxSolid(0, 0, u.zFundoInt, u.lenExt, u.widExt, cg.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
      children.push(b.createSubElement('IFCSLAB', 'Laje Fundo CGE', 'Laje de fundo', subPl,
        [b.makeBoxSolid(0, 0, u.zFundoExt, u.lenExt, u.widExt, cg.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
      children.push(b.createSubElement('IFCSLAB', 'Tampa Hermetica CGE', 'Tampa removivel', subPl,
        [b.makeBoxSolid(0, 0, u.zTopo - cg.espTampaM, u.lenExt, u.widExt, cg.espTampaM, 'tampa')], 'tampa', 'ROOF'));
      // Septo retentor de gordura (0,20 m antes da parede de saída)
      const xSepto = u.lenInt / 2 - 0.20;
      const zSeptoBase = u.zNA - cg.alturaSubmersaSeptoM;
      const hSepto = (u.zTopo - cg.espTampaM) - zSeptoBase;
      children.push(b.createSubElement('IFCWALL', 'Septo Retentor de Gordura', 'Septo submerso 40 cm', subPl,
        [b.makeBoxSolid(xSepto, 0, zSeptoBase, 0.08, u.widInt - 0.01, hSepto, 'concreto')], 'concreto', 'PARTITIONING'));
      const hLiq = Math.max(0.05, u.zNA - u.zFundoInt);
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Volume Retencao Gordura', 'Volume util CGE', subPl,
        [b.makeBoxSolid(0, 0, u.zFundoInt + 0.01, u.lenInt - 0.02, u.widInt - 0.02, hLiq, 'gordura')], 'gordura'));
    }

    b.aggregateChildren(parent, children, 'Componentes_CaixaGordura');
    b.attachPropertySet(parent, 'Pset_DimensionamentoETE', [
      { name: 'NormaReferencia', value: cg.normaRef, type: 'text' },
      { name: 'TipoCaixaGordura', value: cg.nome, type: 'text' },
      { name: 'Geometria', value: cg.forma, type: 'text' },
      { name: 'VolumeRetencao_L', value: cg.volumeRetencaoL, type: 'real' },
      { name: 'AlturaUtil_m', value: cg.alturaUtilM, type: 'length' },
      { name: 'ParteSubmersaSepto_m', value: cg.alturaSubmersaSeptoM, type: 'length' },
      { name: 'DN_Saida_mm', value: cg.dnSaidaMm, type: 'int' },
      { name: 'FormulaAplicada', value: cg.formulaTexto, type: 'text' }
    ]);
    b.attachQuantities(parent, 'Qto_DimensionamentoETE', [
      { name: 'VolumeConcreto', value: cg.quantitativos.volConcretoM3, type: 'volume' },
      { name: 'VolumeEscavacao', value: cg.quantitativos.volEscavacaoM3, type: 'volume' }
    ]);
  }

  function buildTanqueSepticoIFC(b, u, tub) {
    const ts = u.dados;
    const pl = b.createPlacement(b.storeyPlacement, u.cx, u.cy, 0);
    const parent = b.createUnitAssembly('IFCTANK', u.nome, ts.normaRef, 'TS-01', pl, 'BASIN');
    const children = [];
    const subPl = b.createPlacement(pl, 0, 0, 0);

    const hParede = u.zLajeInf - u.zFundoInt;
    const rPipeIn = (tub.dnEntradaMm || 100) / 2000;
    const rPipeOut = (tub.dnTanqueFiltroMm || 100) / 2000;

    if (ts.geometriaTipo === 'Cilíndrico') {
      const rInt = ts.diametroM / 2;
      const rExt = rInt + ts.espParedeM;
      children.push(b.createSubElement('IFCWALL', 'Parede Cilindrica TS', 'Parede estrutural estanque', subPl,
        [b.makeHollowCylinderSolid(0, 0, u.zFundoInt, rExt, ts.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
      children.push(b.createSubElement('IFCSLAB', 'Laje de Fundo TS', 'Laje impermeabilizada', subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoExt, rExt, ts.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
      children.push(b.createSubElement('IFCSLAB', 'Laje de Cobertura TS', 'Laje superior', subPl,
        [b.makeCylinderSolid(0, 0, u.zLajeInf, rExt, ts.espLajeTopoM, 'concreto')], 'concreto', 'ROOF'));
      // Tampão de inspeção Ø 0.60m
      children.push(b.createSubElement('IFCCOVERING', 'Tampao Inspecao TS (D=0.60m)', 'Acesso hermetico', subPl,
        [b.makeCylinderSolid(0, 0, u.zTopo, 0.32, 0.12, 'tampa')], 'tampa', 'ROOFING'));
      // Volume útil (água)
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Volume Util TS (Lamina Agua)', `V = ${ts.volumeUtilM3} m3`, subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoInt + 0.01, rInt - 0.01, ts.profundidadeAdotadaM, 'agua')], 'agua'));
    } else {
      children.push(b.createSubElement('IFCWALL', 'Paredes Tanque Septico', 'Paredes estanques em concreto', subPl,
        [b.makeHollowBoxSolid(0, 0, u.zFundoInt, u.lenExt, u.widExt, ts.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
      children.push(b.createSubElement('IFCSLAB', 'Laje de Fundo TS', 'Laje de fundo', subPl,
        [b.makeBoxSolid(0, 0, u.zFundoExt, u.lenExt, u.widExt, ts.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
      children.push(b.createSubElement('IFCSLAB', 'Laje de Cobertura TS', 'Laje superior', subPl,
        [b.makeBoxSolid(0, 0, u.zLajeInf, u.lenExt, u.widExt, ts.espLajeTopoM, 'concreto')], 'concreto', 'ROOF'));
      // Tampões de inspeção sobre entrada e saída (Ø 0.60m)
      const xInHatch = -u.lenInt / 2 + Math.min(0.45, u.lenInt * 0.25);
      const xOutHatch = u.lenInt / 2 - Math.min(0.45, u.lenInt * 0.25);
      children.push(b.createSubElement('IFCCOVERING', 'Tampoes Inspecao TS (D=0.60m)', 'Acesso entrada e saida', subPl,
        [
          b.makeCylinderSolid(xInHatch, 0, u.zTopo, 0.30, 0.12, 'tampa'),
          b.makeCylinderSolid(xOutHatch, 0, u.zTopo, 0.30, 0.12, 'tampa')
        ], 'tampa', 'ROOFING'));
      // Septo divisor interno (2/3 do comprimento, com fenda de passagem)
      if (ts.numeroCamaras >= 2) {
        const xSepto = -u.lenInt / 2 + (2 / 3) * u.lenInt;
        const zFendaTopo = u.zNA - 0.55;
        const zFendaBase = Math.max(u.zFundoInt + 0.25, zFendaTopo - 0.25);
        const hSup = u.zLajeInf - zFendaTopo;
        const hInf = zFendaBase - u.zFundoInt;
        children.push(b.createSubElement('IFCWALL', 'Septo Divisor de Camaras', 'Divisao 2/3 L e 1/3 L', subPl,
          [
            b.makeBoxSolid(xSepto, 0, zFendaTopo, 0.12, u.widInt - 0.01, hSup, 'concreto'),
            b.makeBoxSolid(xSepto, 0, u.zFundoInt, 0.12, u.widInt - 0.01, hInf, 'concreto')
          ], 'concreto', 'PARTITIONING'));
      }
      // Volume útil (lâmina d'água)
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Volume Util TS (Lamina Agua)', `V = ${ts.volumeUtilM3} m3`, subPl,
        [b.makeBoxSolid(0, 0, u.zFundoInt + 0.01, u.lenInt - 0.02, u.widInt - 0.02, ts.profundidadeAdotadaM, 'agua')], 'agua'));
    }

    // Dispositivo de Entrada (Tê Sanitário)
    const xTeIn = -u.lenInt / 2 + 0.22;
    const zInAxis = u.zEntradaInvert + rPipeIn;
    const zInBot = u.zSaidaInvert - ts.imersaoEntradaM;
    const compTeIn = Math.abs(xTeIn - (-u.lenExt / 2 - 0.05)) + Math.abs((zInAxis + 0.12) - zInBot);
    const teIn = b.createSubElement('IFCPIPESEGMENT', 'Dispositivo Entrada TS (Te)', `DN ${tub.dnEntradaMm} mm`, subPl,
      [
        b.makePipeSolid(-u.lenExt / 2 - 0.05, 0, zInAxis, xTeIn, 0, zInAxis, rPipeIn, 'tubo'),
        b.makePipeSolid(xTeIn, 0, zInAxis + 0.12, xTeIn, 0, zInBot, rPipeIn, 'tubo')
      ], 'tubo', 'RIGIDSEGMENT');
    attachPipeMeta(b, teIn, {
      funcao: 'Dispositivo Interno de Entrada (Te Sanitario)',
      dnMm: tub.dnEntradaMm || 100,
      comprimentoM: compTeIn,
      cotaRefM: u.zEntradaInvert,
      imersaoM: ts.imersaoEntradaM
    });
    children.push(teIn);

    // Dispositivo de Saída (Tê Sanitário, imerso 1/3 hu)
    const xTeOut = u.lenInt / 2 - 0.22;
    const zOutAxis = u.zSaidaInvert + rPipeOut;
    const zOutBot = u.zSaidaInvert - ts.imersaoSaidaM;
    const compTeOut = Math.abs((u.lenExt / 2 + 0.05) - xTeOut) + Math.abs((zInAxis + 0.12) - zOutBot);
    const teOut = b.createSubElement('IFCPIPESEGMENT', 'Dispositivo Saida TS (Te)', `DN ${tub.dnTanqueFiltroMm} mm`, subPl,
      [
        b.makePipeSolid(xTeOut, 0, zOutAxis, u.lenExt / 2 + 0.05, 0, zOutAxis, rPipeOut, 'tubo'),
        b.makePipeSolid(xTeOut, 0, zInAxis + 0.12, xTeOut, 0, zOutBot, rPipeOut, 'tubo')
      ], 'tubo', 'RIGIDSEGMENT');
    attachPipeMeta(b, teOut, {
      funcao: 'Dispositivo Interno de Saida (Te Sanitario 1/3 hu)',
      dnMm: tub.dnTanqueFiltroMm || 100,
      comprimentoM: compTeOut,
      cotaRefM: u.zSaidaInvert,
      imersaoM: ts.imersaoSaidaM
    });
    children.push(teOut);

    // Tubo-guia de limpeza de lodo (Ø 150 mm prolongado até 2/3 hu)
    if (ts.possuiTuboGuiaLodo) {
      const zGuiaFundo = u.zNA - ts.profundidadeTuboGuiaM;
      const compGuia = Math.abs((u.zTopo + 0.05) - zGuiaFundo);
      const tuboGuia = b.createSubElement('IFCPIPESEGMENT', 'Tubo-Guia Retirada de Lodo (DN 150)', 'Prolongado ate 2/3 hu', subPl,
        [b.makePipeSolid(0, 0, u.zTopo + 0.05, 0, 0, zGuiaFundo, 0.075, 'tubo_guia')], 'tubo_guia', 'RIGIDSEGMENT');
      attachPipeMeta(b, tuboGuia, {
        funcao: 'Tubo-Guia de Limpeza / Retirada de Lodo',
        dnMm: 150,
        comprimentoM: compGuia,
        cotaRefM: zGuiaFundo,
        imersaoM: ts.profundidadeTuboGuiaM
      });
      children.push(tuboGuia);
    }

    b.aggregateChildren(parent, children, 'Componentes_TanqueSeptico');
    b.attachPropertySet(parent, 'Pset_DimensionamentoETE', [
      { name: 'NormaReferencia', value: ts.normaRef, type: 'text' },
      { name: 'Geometria', value: ts.geometriaTipo, type: 'text' },
      { name: 'VazaoDiaria_L_dia', value: ts.vazaoPorTanqueL, type: 'real' },
      { name: 'TempoDetencao_T_dias', value: ts.tempoDetencaoT, type: 'real' },
      { name: 'FatorAcumuloLodo_K_dias', value: ts.fatorLodoK, type: 'int' },
      { name: 'VolumeUtilCalculado_m3', value: ts.volumeUtilM3, type: 'volume' },
      { name: 'VolumeRealInterno_m3', value: ts.volumeRealM3, type: 'volume' },
      { name: 'ProfundidadeUtil_h_m', value: ts.profundidadeAdotadaM, type: 'length' },
      { name: 'AlturaTotalInterna_m', value: ts.alturaTotalInternaM, type: 'length' },
      { name: 'ComprimentoInterno_m', value: ts.comprimentoM || ts.diametroM, type: 'length' },
      { name: 'LarguraOuDiametro_m', value: ts.larguraM || ts.diametroM, type: 'length' },
      { name: 'NumeroCamaras', value: ts.numeroCamaras, type: 'int' },
      { name: 'DesnivelEntradaSaida_m', value: ts.desnivelEntradaSaidaM, type: 'length' }
    ]);
    b.attachQuantities(parent, 'Qto_DimensionamentoETE', [
      { name: 'VolumeUtil', value: ts.volumeUtilM3, type: 'volume' },
      { name: 'VolumeConcreto', value: ts.quantitativos.volConcretoM3, type: 'volume' },
      { name: 'VolumeEscavacao', value: ts.quantitativos.volEscavacaoM3, type: 'volume' }
    ]);
  }

  function buildFiltroAnaerobioIFC(b, u, tub) {
    const fa = u.dados;
    const pl = b.createPlacement(b.storeyPlacement, u.cx, u.cy, 0);
    const parent = b.createUnitAssembly('IFCFILTER', u.nome, fa.normaRef, 'FA-01', pl, 'WATERFILTER');
    const children = [];
    const subPl = b.createPlacement(pl, 0, 0, 0);

    const hParede = u.zLajeInf - u.zFundoInt;
    const rPipeIn = (tub.dnTanqueFiltroMm || 100) / 2000;
    const rPipeOut = (tub.dnFiltroDisposicaoMm || 100) / 2000;

    if (fa.geometriaTipo === 'Cilíndrico') {
      const rInt = fa.diametroM / 2;
      const rExt = rInt + fa.espParedeM;
      children.push(b.createSubElement('IFCWALL', 'Parede Cilindrica FA', 'Parede estanque', subPl,
        [b.makeHollowCylinderSolid(0, 0, u.zFundoInt, rExt, fa.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
      children.push(b.createSubElement('IFCSLAB', 'Laje Fundo FA', 'Laje estrutural', subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoExt, rExt, fa.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
      children.push(b.createSubElement('IFCSLAB', 'Laje Cobertura FA', 'Laje superior', subPl,
        [b.makeCylinderSolid(0, 0, u.zLajeInf, rExt, fa.espLajeTopoM, 'concreto')], 'concreto', 'ROOF'));
      // Fundo Falso (Laje Perfurada)
      children.push(b.createSubElement('IFCSLAB', 'Laje Fundo Falso Perfurada', `Furos D=2.5cm (>=5% area, ${fa.numFurosFundoFalso} furos)`, subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoFalsoTopo - fa.espFundoFalsoM, rInt - 0.01, fa.espFundoFalsoM, 'concreto')], 'concreto', 'FLOOR'));
      // Meio Filtrante (Brita 4/5)
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Meio Filtrante (Brita 4/5)', `h = ${fa.alturaLeitoM} m`, subPl,
        [b.makeCylinderSolid(0, 0, u.zFundoFalsoTopo, rInt - 0.01, fa.alturaLeitoM, 'brita')], 'brita'));
      // Lâmina d'água superior
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Lamina Agua Coleta FA', 'Fluxo ascendente', subPl,
        [b.makeCylinderSolid(0, 0, u.zLeitoTopo, rInt - 0.01, Math.max(0.05, u.zNA - u.zLeitoTopo), 'agua')], 'agua'));
    } else {
      children.push(b.createSubElement('IFCWALL', 'Paredes Filtro Anaerobio', 'Paredes estanques', subPl,
        [b.makeHollowBoxSolid(0, 0, u.zFundoInt, u.lenExt, u.widExt, fa.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
      children.push(b.createSubElement('IFCSLAB', 'Laje Fundo FA', 'Laje estrutural', subPl,
        [b.makeBoxSolid(0, 0, u.zFundoExt, u.lenExt, u.widExt, fa.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
      children.push(b.createSubElement('IFCSLAB', 'Laje Cobertura FA', 'Laje superior', subPl,
        [b.makeBoxSolid(0, 0, u.zLajeInf, u.lenExt, u.widExt, fa.espLajeTopoM, 'concreto')], 'concreto', 'ROOF'));
      children.push(b.createSubElement('IFCSLAB', 'Laje Fundo Falso Perfurada', `Furos D=2.5cm (>=5% area, ${fa.numFurosFundoFalso} furos)`, subPl,
        [b.makeBoxSolid(0, 0, u.zFundoFalsoTopo - fa.espFundoFalsoM, u.lenInt - 0.01, u.widInt - 0.01, fa.espFundoFalsoM || fa.espFundoFalsoM, 'concreto')], 'concreto', 'FLOOR'));
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Meio Filtrante (Brita 4/5)', `h = ${fa.alturaLeitoM} m`, subPl,
        [b.makeBoxSolid(0, 0, u.zFundoFalsoTopo, u.lenInt - 0.02, u.widInt - 0.02, fa.alturaLeitoM, 'brita')], 'brita'));
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Lamina Agua Coleta FA', 'Fluxo ascendente', subPl,
        [b.makeBoxSolid(0, 0, u.zLeitoTopo, u.lenInt - 0.02, u.widInt - 0.02, Math.max(0.05, u.zNA - u.zLeitoTopo), 'agua')], 'agua'));
    }

    // Tampão de inspeção + Tubo Guia Descendente Central (até 0,30 m do fundo conforme NBR 17076 D.3.1 a)
    children.push(b.createSubElement('IFCCOVERING', 'Tampao Inspecao FA (D=0.60m)', 'Acesso sobre tubo-guia', subPl,
      [b.makeCylinderSolid(0, 0, u.zTopo, 0.30, 0.12, 'tampa')], 'tampa', 'ROOFING'));

    const zInAxis = u.zEntradaInvert + rPipeIn;
    const compEntFA = Math.abs(0 - (-u.lenExt / 2 - 0.05));
    const tuboEntFA = b.createSubElement('IFCPIPESEGMENT', 'Tubo Entrada Horizontal FA', `DN ${tub.dnTanqueFiltroMm} mm`, subPl,
      [b.makePipeSolid(-u.lenExt / 2 - 0.05, 0, zInAxis, 0, 0, zInAxis, rPipeIn, 'tubo')], 'tubo', 'RIGIDSEGMENT');
    attachPipeMeta(b, tuboEntFA, {
      funcao: 'Entrada Horizontal no Filtro Anaerobio',
      dnMm: tub.dnTanqueFiltroMm || 100,
      comprimentoM: compEntFA,
      cotaRefM: u.zEntradaInvert
    });
    children.push(tuboEntFA);

    const dnGuiaFA = Math.max(tub.dnTanqueFiltroMm || 100, 150);
    const zBotGuiaFA = u.zFundoInt + 0.30;
    const compGuiaFA = Math.abs((u.zTopo + 0.05) - zBotGuiaFA);
    const tuboGuiaFA = b.createSubElement('IFCPIPESEGMENT', 'Tubo Guia Descendente FA', 'Distribuicao no fundo falso (0.30m do fundo)', subPl,
      [b.makePipeSolid(0, 0, u.zTopo + 0.05, 0, 0, zBotGuiaFA, dnGuiaFA / 2000, 'tubo_guia')], 'tubo_guia', 'RIGIDSEGMENT');
    attachPipeMeta(b, tuboGuiaFA, {
      funcao: 'Tubo-Guia Descendente de Distribuicao e Drenagem',
      dnMm: dnGuiaFA,
      comprimentoM: compGuiaFA,
      cotaRefM: zBotGuiaFA,
      observacao: 'Distancia de 0.30 m do fundo plano'
    });
    children.push(tuboGuiaFA);

    // Tubo / Calha coletora de saída
    const zOutAxis = u.zSaidaInvert + rPipeOut;
    const compOutFA = Math.abs((u.lenExt / 2 + 0.05) - (u.lenInt / 2 - 0.18));
    const tuboOutFA = b.createSubElement('IFCPIPESEGMENT', 'Saida Efluente Tratado FA', `DN ${tub.dnFiltroDisposicaoMm} mm`, subPl,
      [b.makePipeSolid(u.lenInt / 2 - 0.18, 0, zOutAxis, u.lenExt / 2 + 0.05, 0, zOutAxis, rPipeOut, 'tubo')], 'tubo', 'RIGIDSEGMENT');
    attachPipeMeta(b, tuboOutFA, {
      funcao: 'Saida de Efluente Tratado (Filtro Anaerobio)',
      dnMm: tub.dnFiltroDisposicaoMm || 100,
      comprimentoM: compOutFA,
      cotaRefM: u.zSaidaInvert
    });
    children.push(tuboOutFA);

    b.aggregateChildren(parent, children, 'Componentes_FiltroAnaerobio');
    b.attachPropertySet(parent, 'Pset_DimensionamentoETE', [
      { name: 'NormaReferencia', value: fa.normaRef, type: 'text' },
      { name: 'Geometria', value: fa.geometriaTipo, type: 'text' },
      { name: 'TempoDetencao_T_dias', value: fa.tempoDetencaoFiltroT, type: 'real' },
      { name: 'IndiceVazios_Iv', value: fa.indiceVaziosIv, type: 'real' },
      { name: 'VolumeUtilLeito_m3', value: fa.volumeUtilLeitoM3, type: 'volume' },
      { name: 'AlturaLeitoFiltrante_m', value: fa.alturaLeitoM, type: 'length' },
      { name: 'AlturaFundoFalso_m', value: fa.alturaFundoFalsoM, type: 'length' },
      { name: 'AlturaTotalInterna_m', value: fa.alturaTotalInternaM, type: 'length' },
      { name: 'AreaSecaoHorizontal_m2', value: fa.areaRealM2, type: 'area' },
      { name: 'NumDescidasDistribuicao', value: fa.numDescidasDistribuicao, type: 'int' },
      { name: 'NumMinFurosFundoFalso', value: fa.numFurosFundoFalso, type: 'int' },
      { name: 'MeioFiltrante', value: fa.meioFiltrante, type: 'text' }
    ]);
    b.attachQuantities(parent, 'Qto_DimensionamentoETE', [
      { name: 'VolumeUtilLeito', value: fa.volumeUtilLeitoM3, type: 'volume' },
      { name: 'VolumeBrita', value: fa.quantitativos.volBritaM3, type: 'volume' },
      { name: 'VolumeConcreto', value: fa.quantitativos.volConcretoM3, type: 'volume' },
      { name: 'VolumeEscavacao', value: fa.quantitativos.volEscavacaoM3, type: 'volume' }
    ]);
  }

  function buildCaixaInspecaoIFC(b, u) {
    const ci = u.dados;
    const pl = b.createPlacement(b.storeyPlacement, u.cx, u.cy, 0);
    const parent = b.createUnitAssembly('IFCDISTRIBUTIONCHAMBERELEMENT', u.nome, ci.normaRef, ci.sigla, pl, 'INSPECTIONCHAMBER');
    const children = [];
    const subPl = b.createPlacement(pl, 0, 0, 0);

    const hParede = u.zTopo - ci.espTampaM - u.zFundoInt;
    children.push(b.createSubElement('IFCWALL', 'Paredes Caixa Inspecao', 'Alvenaria/Concreto', subPl,
      [b.makeHollowBoxSolid(0, 0, u.zFundoInt, u.lenExt, u.widExt, ci.espParedeM, hParede, 'concreto')], 'concreto', 'STANDARD'));
    children.push(b.createSubElement('IFCSLAB', 'Fundo Caixa Inspecao', 'Laje de fundo com canaleta', subPl,
      [b.makeBoxSolid(0, 0, u.zFundoExt, u.lenExt, u.widExt, ci.espFundoM, 'concreto')], 'concreto', 'BASESLAB'));
    children.push(b.createSubElement('IFCSLAB', 'Tampa Caixa Inspecao', 'Tampa hermetica removivel', subPl,
      [b.makeBoxSolid(0, 0, u.zTopo - ci.espTampaM, u.lenExt, u.widExt, ci.espTampaM, 'tampa')], 'tampa', 'ROOF'));

    b.aggregateChildren(parent, children, 'Componentes_CaixaInspecao');
    b.attachPropertySet(parent, 'Pset_DimensionamentoETE', [
      { name: 'NormaReferencia', value: ci.normaRef, type: 'text' },
      { name: 'Funcao', value: ci.isDistribuicao ? 'Caixa de Distribuicao e Inspecao' : 'Caixa de Inspecao', type: 'text' },
      { name: 'DimensoesInternas_m', value: `${ci.comprimentoM.toFixed(2)} x ${ci.larguraM.toFixed(2)}`, type: 'text' },
      { name: 'Profundidade_m', value: Math.abs(u.zFundoInt), type: 'length' }
    ]);
  }

  function buildSumidouroIFC(b, u) {
    const df = u.dados;
    const pl = b.createPlacement(b.storeyPlacement, u.cx, u.cy, 0);
    const parent = b.createUnitAssembly('IFCDISTRIBUTIONCHAMBERELEMENT', u.nome, df.normaRef, 'SUM', pl, 'SUMP');
    const children = [];
    const subPl = b.createPlacement(pl, 0, 0, 0);

    const rInt = df.diametroSumidouroM / 2;
    const rExt = rInt + df.espParedeM;
    const hParede = u.zTopo - df.espTampaM - u.zFundoInt;

    children.push(b.createSubElement('IFCWALL', 'Aneis Perfurados Sumidouro', 'Paredes vazadas para infiltracao', subPl,
      [b.makeHollowCylinderSolid(0, 0, u.zFundoInt, rExt, df.espParedeM, hParede, 'alvenaria')], 'alvenaria', 'STANDARD'));
    children.push(b.createSubElement('IFCSLAB', 'Laje Tampa Sumidouro', 'Cobertura em concreto', subPl,
      [b.makeCylinderSolid(0, 0, u.zTopo - df.espTampaM, rExt, df.espTampaM, 'concreto')], 'concreto', 'ROOF'));
    children.push(b.createSubElement('IFCCOVERING', 'Tampao Inspecao Sumidouro', 'D = 0.60 m', subPl,
      [b.makeCylinderSolid(0, 0, u.zTopo, 0.30, 0.12, 'tampa')], 'tampa', 'ROOFING'));
    children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Camada Brita de Fundo (0.50m)', 'Drenagem de fundo', subPl,
      [b.makeCylinderSolid(0, 0, u.zFundoInt, rInt - 0.01, df.alturaBritaFundoM, 'brita')], 'brita'));

    // Se região arenosa (K < 500 min/m na NBR 17076 K.3.2), inclui camada filtrante envolvente de 0,50 m
    if (df.regiaoArenosa) {
      children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Camada Filtrante Envolvente (0.50m)', 'Mitigacao solo arenoso — NBR 17076 K.3.2', subPl,
        [b.makeHollowCylinderSolid(0, 0, u.zFundoInt, rExt + 0.50, 0.50, hParede, 'areia')], 'areia'));
    }

    b.aggregateChildren(parent, children, 'Componentes_Sumidouro');
    b.attachPropertySet(parent, 'Pset_DimensionamentoETE', [
      { name: 'NormaReferencia', value: df.normaRef, type: 'text' },
      { name: 'TaxaPercolacao_min_m', value: df.taxaPercolacaoMinM, type: 'real' },
      { name: 'TaxaAplicacao_m3_m2_d', value: df.taxaAplicacaoK, type: 'real' },
      { name: 'AreaInfiltracaoTotalNecessaria_m2', value: df.areaInfiltracaoNecessariaM2, type: 'area' },
      { name: 'DiametroInterno_m', value: df.diametroSumidouroM, type: 'length' },
      { name: 'ProfundidadeUtil_m', value: df.profundidadeUtilSumidouroM, type: 'length' },
      { name: 'QuantidadeSumidouros', value: df.quantidadeSumidouros, type: 'int' },
      { name: 'RegimeAlternancia', value: df.descAlternancia, type: 'text' },
      { name: 'RegiaoArenosa', value: df.regiaoArenosa ? 'Sim (Camada 0.50m prevista)' : 'Nao', type: 'text' }
    ]);
    b.attachQuantities(parent, 'Qto_DimensionamentoETE', [
      { name: 'AreaInfiltracaoUnitaria', value: df.areaTotalUnitM2, type: 'area' },
      { name: 'VolumeBritaTotal', value: df.quantitativos.volBritaM3, type: 'volume' },
      { name: 'VolumeEscavacaoTotal', value: df.quantitativos.volEscavacaoM3, type: 'volume' }
    ]);
  }

  function buildValaInfiltracaoIFC(b, u, tub) {
    const df = u.dados;
    const pl = b.createPlacement(b.storeyPlacement, u.cx, u.cy, 0);
    const parent = b.createUnitAssembly('IFCDISTRIBUTIONCHAMBERELEMENT', u.nome, df.normaRef, 'VALA', pl, 'TRENCH');
    const children = [];
    const subPl = b.createPlacement(pl, 0, 0, 0);

    const L = u.lenInt;
    const W = u.widInt;
    const rPipe = (tub.dnFiltroDisposicaoMm || 100) / 2000;

    // 1. Camada de Brita nº 3
    children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Camada de Brita (Vala)', `Espessura = ${df.profundidadeBritaM} m`, subPl,
      [b.makeBoxSolid(0, 0, u.zFundoInt, L, W, df.profundidadeBritaM, 'brita')], 'brita'));

    // 2. Manta Geotêxtil (topo da brita)
    children.push(b.createSubElement('IFCCOVERING', 'Manta Geotextil Separadora', `Cota ${u.zManta.toFixed(2)}m`, subPl,
      [b.makeBoxSolid(0, 0, u.zManta, L, W, 0.015, 'geotextil')], 'geotextil', 'MEMBRANE'));

    // 3. Reaterro Superior de Solo
    children.push(b.createSubElement('IFCBUILDINGELEMENTPROXY', 'Reaterro Superior de Solo', `Espessura = ${df.alturaReaterroM} m`, subPl,
      [b.makeBoxSolid(0, 0, u.zManta + 0.015, L, W, df.alturaReaterroM - 0.015, 'solo')], 'solo'));

    // 4. Tubo Perfurado Distribuidor (DN 100 — declividade gravidade 1:400)
    const zEnd = u.zTuboCenterEnd !== undefined ? u.zTuboCenterEnd : u.zTuboCenter;
    const compDist = Math.hypot(L - 0.15, zEnd - u.zTuboCenter);
    const tuboDist = b.createSubElement('IFCPIPESEGMENT', 'Tubo Perfurado de Distribuicao', `DN ${tub.dnFiltroDisposicaoMm} mm — Orificios 10 mm`, subPl,
      [b.makePipeSolid(-L / 2, 0, u.zTuboCenter, L / 2 - 0.15, 0, zEnd, rPipe, 'tubo')], 'tubo', 'RIGIDSEGMENT');
    attachPipeMeta(b, tuboDist, {
      funcao: 'Tubo Perfurado de Distribuicao em Vala de Infiltracao',
      dnMm: tub.dnFiltroDisposicaoMm || 100,
      comprimentoM: compDist,
      declividadePct: 0.25,
      cotaRefM: u.zTuboInvert !== undefined ? u.zTuboInvert : u.zTuboCenter - rPipe,
      observacao: 'Orificios laterais D=10mm uniformemente espacados'
    });
    children.push(tuboDist);

    // 5. Duas Chaminés de Ventilação individuais com Chapim (+0,30 m acima do TN)
    const xV1 = -L / 2 + Math.min(1.0, L * 0.2);
    const xV2 = L / 2 - Math.min(1.0, L * 0.2);
    const zTopoVent = 0.30;

    const vent1 = b.createSubElement('IFCPIPESEGMENT', 'Chamine de Ventilacao V1', 'Tubo exaustao inicio da vala (+0.30m TN)', subPl,
      [
        b.makePipeSolid(xV1, 0, u.zTuboCenter, xV1, 0, zTopoVent, rPipe, 'tubo_guia'),
        b.makeCylinderSolid(xV1, 0, zTopoVent, 0.11, 0.06, 'tampa')
      ], 'tubo_guia', 'RIGIDSEGMENT');
    attachPipeMeta(b, vent1, {
      funcao: 'Chamine de Ventilacao / Exaustao (Inicio da Vala)',
      dnMm: tub.dnFiltroDisposicaoMm || 100,
      comprimentoM: Math.abs(zTopoVent - u.zTuboCenter),
      cotaRefM: zTopoVent,
      observacao: 'Chapim +0.30m acima TN com tela anti-inseto'
    });
    children.push(vent1);

    const vent2 = b.createSubElement('IFCPIPESEGMENT', 'Chamine de Ventilacao V2', 'Tubo exaustao fim da vala (+0.30m TN)', subPl,
      [
        b.makePipeSolid(xV2, 0, zEnd, xV2, 0, zTopoVent, rPipe, 'tubo_guia'),
        b.makeCylinderSolid(xV2, 0, zTopoVent, 0.11, 0.06, 'tampa')
      ], 'tubo_guia', 'RIGIDSEGMENT');
    attachPipeMeta(b, vent2, {
      funcao: 'Chamine de Ventilacao / Exaustao (Fim da Vala)',
      dnMm: tub.dnFiltroDisposicaoMm || 100,
      comprimentoM: Math.abs(zTopoVent - zEnd),
      cotaRefM: zTopoVent,
      observacao: 'Chapim +0.30m acima TN com tela anti-inseto'
    });
    children.push(vent2);

    b.aggregateChildren(parent, children, 'Componentes_ValaInfiltracao');
    b.attachPropertySet(parent, 'Pset_DimensionamentoETE', [
      { name: 'NormaReferencia', value: df.normaRef, type: 'text' },
      { name: 'TaxaPercolacao_min_m', value: df.taxaPercolacaoMinM, type: 'real' },
      { name: 'TaxaAplicacao_m3_m2_d', value: df.taxaAplicacaoK, type: 'real' },
      { name: 'AreaInfiltracaoNecessaria_m2', value: df.areaInfiltracaoNecessariaM2, type: 'area' },
      { name: 'LarguraVala_m', value: W, type: 'length' },
      { name: 'ComprimentoVala_m', value: L, type: 'length' },
      { name: 'ProfundidadeBrita_m', value: df.profundidadeBritaM, type: 'length' },
      { name: 'ReaterroSolo_m', value: df.alturaReaterroM, type: 'length' },
      { name: 'ProfundidadeTotalEscavacao_m', value: df.profundidadeTotalEscavM, type: 'length' },
      { name: 'QuantidadeTotalValas', value: df.quantidadeValas, type: 'int' },
      { name: 'EspacamentoEixos_m', value: df.espacamentoEixosM, type: 'length' },
      { name: 'RegimeAlternancia', value: df.descAlternancia, type: 'text' }
    ]);
    b.attachQuantities(parent, 'Qto_DimensionamentoETE', [
      { name: 'ComprimentoVala', value: L, type: 'length' },
      { name: 'VolumeBritaTotal', value: df.quantitativos.volBritaM3, type: 'volume' },
      { name: 'AreaGeotextilTotal', value: df.quantitativos.areaGeotextilM2, type: 'area' },
      { name: 'VolumeEscavacaoTotal', value: df.quantitativos.volEscavacaoM3, type: 'volume' }
    ]);
  }

  // ---------------------------------------------------------------------------
  // FUNÇÃO PRINCIPAL: GERAR STRING COMPLETA DO ARQUIVO .IFC (IFC4)
  // ---------------------------------------------------------------------------
  function gerarIFC4(resultado) {
    const projNome = (resultado.projeto && resultado.projeto.nome) || 'ETE_Sanitaria_ABNT';
    const autor = (resultado.projeto && resultado.projeto.responsavel) || 'Projetista SaneaBIM';
    const b = new Ifc4Builder(projNome, autor);

    // Property Set global no Projeto / Sistema
    b.attachPropertySet(b.system, 'Pset_ResumoSistemaETE', [
      { name: 'NormaBase', value: resultado.normaLabel, type: 'text' },
      { name: 'VazaoDiariaTotal_L_dia', value: resultado.totais.vazaoDiariaL, type: 'real' },
      { name: 'VazaoDiariaTotal_m3_dia', value: resultado.totais.vazaoDiariaM3, type: 'real' },
      { name: 'LodoFrescoTotal_L_dia', value: resultado.totais.lodoFrescoTotalL, type: 'real' },
      { name: 'CargaOrganica_kgDBO_dia', value: resultado.totais.cargaDboKg, type: 'real' },
      { name: 'TemperaturaMesMaisFrio_C', value: resultado.params.temperaturaMediaC, type: 'real' },
      { name: 'IntervaloLimpeza_anos', value: resultado.params.intervaloLimpezaAnos, type: 'int' },
      { name: 'VolumeConcretoTotal_m3', value: resultado.quantitativosTotais.volConcretoM3, type: 'volume' },
      { name: 'VolumeEscavacaoTotal_m3', value: resultado.quantitativosTotais.volEscavacaoM3, type: 'volume' },
      { name: 'VolumeBritaTotal_m3', value: resultado.quantitativosTotais.volBritaM3, type: 'volume' }
    ]);

    // Construir cada unidade selecionada
    for (const u of resultado.layout3D.unidades) {
      if (u.tipo === 'CaixaGordura') buildCaixaGorduraIFC(b, u);
      else if (u.tipo === 'TanqueSeptico') buildTanqueSepticoIFC(b, u, resultado.tubulacoes);
      else if (u.tipo === 'FiltroAnaerobio') buildFiltroAnaerobioIFC(b, u, resultado.tubulacoes);
      else if (u.tipo === 'CaixaInspecao') buildCaixaInspecaoIFC(b, u);
      else if (u.tipo === 'Sumidouro') buildSumidouroIFC(b, u);
      else if (u.tipo === 'ValaInfiltracao') buildValaInfiltracaoIFC(b, u, resultado.tubulacoes);
    }

    // Construir tubulações de interconexão
    if (resultado.layout3D.tubulacoes.length > 0) {
      const plPipes = b.createPlacement(b.storeyPlacement, 0, 0, 0);
      const pipeAssembly = b.createUnitAssembly('IFCELEMENTASSEMBLY', 'Rede de Interconexao ETE', 'Tubulacoes em PVC Serie R', 'TUB', plPipes, 'ACCESSORY_ASSEMBLY');
      const subPl = b.createPlacement(plPipes, 0, 0, 0);
      const pipeChildren = [];
      for (const p of resultado.layout3D.tubulacoes) {
        const r = (p.dnMm || 100) / 2000;
        const solid = b.makePipeSolid(p.x1, p.y1, p.z1 + r, p.x2, p.y2, p.z2 + r, r, 'tubo');
        if (solid) {
          const seg = b.createSubElement('IFCPIPESEGMENT', p.nome, `DN ${p.dnMm} mm`, subPl, [solid], 'tubo', 'RIGIDSEGMENT');
          attachPipeMeta(b, seg, {
            funcao: p.nome,
            dnMm: p.dnMm,
            comprimentoM: Math.hypot(p.x2 - p.x1, p.y2 - p.y1, p.z2 - p.z1),
            declividadePct: resultado.tubulacoes.declividadePct,
            cotaRefM: p.z1
          });
          pipeChildren.push(seg);
        }
      }
      b.aggregateChildren(pipeAssembly, pipeChildren, 'Segmentos_Tubulacao');
    }

    return b.finalize();
  }

  ETE.IFCGenerator = {
    gerarIFC4
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ETE.IFCGenerator;
  }
})(typeof window !== 'undefined' ? window : globalThis);
