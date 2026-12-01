# 💧 SaneaBIM

Aplicação web **100% client-side (HTML/CSS/JS, sem backend)** para dimensionamento de sistemas de tratamento de esgoto sanitário conforme as normas brasileiras **ABNT**, com **visualizador 3D WebGL**, **desenhos técnicos 2D (SVG)**, **Memorial de Cálculo pronto para PDF** e **exportação BIM parametrizada em IFC4 (`.ifc`)**.

Os arquivos `.ifc` gerados foram projetados para compatibilidade direta com **FreeCAD (BIM Workbench)**, **Blender + Bonsai BIM** e **BIMCraft**.

---

## 📋 Normas Brasileiras Suportadas

- **ABNT NBR 17076:2024** *(versão corrigida 2025 — norma vigente)* — Projeto de sistema de tratamento de esgoto de menor porte.
- **ABNT NBR 7229:1993** e **ABNT NBR 13969:1997** *(modo legado/compatibilidade)* — Tanques sépticos, unidades complementares e disposição final.
- **ABNT NBR 8160:1999** — Dispositivos de retenção de gordura (Caixas de Gordura CGP, CGS, CGD e CGE) e Caixas de Inspeção.

---

## 🚀 Funcionalidades

- **Arranjo Modular:** ative ou desative livremente cada unidade do sistema:
  - Caixa de Gordura (`CGP`, `CGS`, `CGD` ou `CGE` especial)
  - Tanque Séptico (prismático retangular ou cilíndrico, câmara única/múltipla, tubo-guia de limpeza DN 150 mm)
  - Filtro Anaeróbio de fluxo ascendente (fundo falso perfurado, meio filtrante em brita nº 4/5, descidas de distribuição)
  - Caixa de Inspeção / Distribuição
  - Disposição Final no Solo: **Sumidouro** (com alternância e verificação de região arenosa $K < 500\text{ min/m}$) ou **Valas de Infiltração** (com alternância $2\times 100\%$ ou $3\times 50\%$, manta geotêxtil e chaminés de ventilação)
- **Edificações de Uso Misto:** adicione múltiplos setores (residencial, comercial, restaurante, escola, etc.) com cálculo por contagem direta ($N$) ou área construída ($\text{m}^2$).
- **Visualização 3D WebGL Offline:** órbita, zoom, pan, modo **Corte Longitudinal 3D** por unidade, modo **Raio-X** e rótulos dinâmicos — sem depender de internet ou servidor.
- **Desenhos Técnicos 2D em SVG:** Planta Baixa Geral, Corte Longitudinal A-A e Detalhe Transversal B-B em escala com download em `.svg`.
- **Exportação BIM IFC4 (`.ifc`):**
  - Hierarquia espacial completa (`IfcProject` → `IfcSite` → `IfcBuilding` → `IfcBuildingStorey` na cota `TN = 0,00 m`)
  - Agrupamento em `IfcSystem` e decomposição em sub-elementos construtivos via `IfcRelAggregates`
  - Sólidos 3D paramétricos (`IfcExtrudedAreaSolid`), materiais (`IfcMaterial`) e estilos de superfície (`IfcStyledItem`)
  - Dados normativos e quantitativos embarcados em `Pset_DimensionamentoETE` e `Qto_DimensionamentoETE`
- **Memorial Descritivo e de Cálculo (PDF A4):** relatório completo com fórmulas substituídas, peças gráficas SVG, quantitativos e distâncias mínimas, pronto para impressão/salvamento em PDF direto do navegador.
- **Salvar / Abrir Projeto (`.json`):** salve os parâmetros do projeto localmente e reabra quando quiser.

---

## 💻 Como Usar

Não é necessário instalar Python, Node.js ou qualquer servidor:

1. Baixe ou clone este repositório.
2. Abra o arquivo `index.html` diretamente no navegador (Chrome, Firefox, Edge ou Brave).
3. Configure os setores e parâmetros no painel esquerdo.
4. Clique em **Exportar BIM (`.ifc`)** para abrir o modelo 3D parametrizado no **FreeCAD**, **Blender + Bonsai BIM** ou **BIMCraft**.

> **Dica (GitHub Pages):** por ser 100% estático, você pode ativar o **GitHub Pages** nas configurações do repositório (*Settings → Pages → Branch `main` / root*) para acessar o SaneaBIM direto pela web!

---

## 📁 Estrutura do Projeto

```text
saneabim/
├── index.html            # Interface principal
├── css/
│   └── styles.css        # Estilos de tela e impressão A4 (Memorial PDF)
└── js/
    ├── normas.js         # Tabelas normativas ABNT (NBR 17076 / 7229 / 13969 / 8160)
    ├── calculos.js       # Motor de dimensionamento modular, quantitativos e layout 3D
    ├── ifc_generator.js  # Gerador nativo de arquivos BIM IFC4 (ISO 10303-21)
    ├── viewer3d.js       # Motor WebGL 3D offline com corte longitudinal por unidade
    ├── svg_drawings.js   # Gerador de Planta Baixa e Cortes 2D vetoriais (SVG)
    ├── memorial.js       # Gerador do Memorial de Cálculo Técnico A4
    └── app.js            # Controlador da interface e persistência JSON
```
