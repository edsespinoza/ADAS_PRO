/* ================================================
   ADAS PRO — Sistema de Autenticação e Dados
   ================================================
   Empresa:     AutoTech Service
   Produto:     ADAS PRO Platform
   Versão:      4.0.3  build 20260813
   Modos:       1) Supabase Auth + PostgreSQL
                2) localStorage (demo/local fallback)
   Copyright:   © 2024-2026 AutoTech Service
   ================================================ */

const AUTH = (function () {

  const VERSION = {
    major:4,minor:0,patch:3,build:'20260813',codename:'Supabase',
    company:'AutoTech Service',product:'ADAS PRO Platform',full:'v4.0.3',
    display:'v4.0.3 build 20260813',stamp:'v4.0.3-20260813',
  };

  /* ─── Chaves localStorage ─── */
  const STORE_KEY    = 'adaspro_users';
  const TICKETS_KEY  = 'adaspro_tickets';
  const NOTIF_KEY    = 'adaspro_notifications';
  const SESSION_KEY  = 'adaspro_session';
  const SB_SESSION_KEY = 'adaspro_sb_session'; // sessão do SDK Supabase (formato do SDK)
  const SETTINGS_KEY = 'adaspro_settings';
  const CONTENT_KEY  = 'adaspro_content';
  const ARTICLES_KEY  = 'adaspro_articles';
  const BULLETINS_KEY = 'adaspro_bulletins';
  const SB_CACHE_TS_KEY = 'adaspro_sb_cache_ts';
  const SB_CACHE_TTL_MS = 90000; // 90s: navegação MPA rápida, refresh em background

  /* ─── Categorias ─── */
  const CATEGORIES = [
    { id:'honda',      label:'Honda & Acura',        icon:'🔵' },
    { id:'toyota',     label:'Toyota & Lexus',        icon:'🔴' },
    { id:'nissan',     label:'Nissan & Infiniti',     icon:'🟡' },
    { id:'subaru',     label:'Subaru EyeSight',       icon:'🟢' },
    { id:'hyundai',    label:'Hyundai & Kia',         icon:'🔷' },
    { id:'vag',        label:'VAG (Audi/VW/Seat)',    icon:'🟣' },
    { id:'mercedes',   label:'Mercedes-Benz',         icon:'⭕' },
    { id:'ford',       label:'Ford & Lincoln',        icon:'🔸' },
    { id:'radar',      label:'Radar Universal',       icon:'📡' },
    { id:'mazda',      label:'Mazda AVM 360°',        icon:'🔶' },
    { id:'mitsubishi', label:'Mitsubishi',            icon:'🔹' },
    { id:'chineses',   label:'BYD / Chery / MG',      icon:'🇨🇳' },
  ];

  /* ─── Conteúdo padrão ─── */
  const DEFAULT_CONTENT = [
    { id:'honda-lkas',     cat:'honda',     title:'Honda LKAS Calibration',          desc:'Guia completo de calibração do sistema LKAS para Honda e Acura. Inclui targets Tipo 1 e Tipo 2, medições e lista de modelos suportados 2016–2024.',             type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'honda/honda-lkas-calibration.pdf',fileSize:'2.4 MB',pages:18,version:'v3.1',updatedAt:'Abr/2026',models:['Civic','CR-V','HR-V','Accord','Fit','Pilot','Acura RDX','Acura MDX'],highlights:['Target Tipo 1: impressão A4 × 4 folhas','Target Tipo 2: plotagem única 80×120cm','Distância de calibração: 3,0 m da câmera','Altura do centro ótico: verificar por modelo','Compatível com 89 variantes regionais'] },
    { id:'honda-avm',      cat:'honda',     title:'Honda AVM 360° — Around View',    desc:'Padrão de calibração AVM para câmeras de visão panorâmica Honda e Acura. 4 targets (F/R/L/D). Inclui medições de posicionamento e checklist de verificação.',type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'honda/honda-avm-360.pdf',fileSize:'1.8 MB',pages:12,version:'v2.4',updatedAt:'Mar/2026',models:['CR-V 2017+','Odyssey','Pilot','Passport','Ridgeline','Acura RDX','Acura MDX'],highlights:['4 targets: Frontal, Traseiro, L, D','Checkerboard 18×14 quadrados','Espaçamento de piso: ver tabela por modelo','Ferramenta de diagnóstico: HDS obrigatório'] },
    { id:'honda-acc',      cat:'honda',     title:'Honda ACC Radar Frontal',         desc:'Calibração do sensor de radar frontal para ACC e CMBS. Honda Sensing de 2nd e 3rd geração. Guia de alinhamento e reset via HDS.',                            type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:null,                                                         fileSize:'1.5 MB',pages:10,version:'v2.0',updatedAt:'Jan/2026',models:['Civic 2022+','CR-V 2023+','Accord 2023+','HR-V 2023+'],highlights:['Reset via HDS — menu CMBS','Posição fixa em superfície nivelada','Sem target físico — calibração dinâmica','Exige velocidade mínima: 30 km/h'] },
    { id:'toyota-ldw',     cat:'toyota',    title:'Toyota LDW/LDA — Target 120°',    desc:'Sistema Lane Departure Warning para veículos Toyota/Lexus. Target de calibração 120°. Inclui lista completa de 142 modelos suportados e procedimento passo a passo.',type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'toyota/toyota-ldw-120.pdf',fileSize:'3.1 MB',pages:22,version:'v4.2',updatedAt:'Abr/2026',models:['Corolla','Camry','RAV4','Hilux','Yaris','Lexus UX','Lexus NX','Lexus RX'],highlights:['Target 120° — impressão A4 × 3 folhas','Altura do centro da câmera: 1.200 mm do solo','Distância: 1,0 m da parte frontal do capô','Verificar código C1A50 antes do procedimento','142 modelos: 2015–2024'] },
    { id:'toyota-180',     cat:'toyota',    title:'Toyota LDA — Target 180°',        desc:'Target de calibração 180° para câmeras frontais Toyota/Lexus 2019+. Resolução para modelos com câmera dupla (stereo) e suporte ao sistema PCS.',              type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'toyota/toyota-lda-180.pdf',fileSize:'2.9 MB',pages:20,version:'v3.8',updatedAt:'Mar/2026',models:['RAV4 2019+','Camry 2019+','Corolla 2019+','Lexus ES','Lexus UX 200/250h'],highlights:['Target 180° — plotagem 60×90cm','Compatível com câmera estéreo','Procedimento inclui calibração vertical e horizontal','Requer Techstream para confirmação'] },
    { id:'toyota-avm',     cat:'toyota',    title:'Toyota & Lexus AVM 360°',         desc:'Calibração Around View Monitor para Toyota e Lexus. Targets frontal, traseiro, lateral E e D. Medições exatas por modelo. Checklist de 12 pontos.',           type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'toyota/toyota-avm.pdf',    fileSize:'2.2 MB',pages:14,version:'v2.9',updatedAt:'Fev/2026',models:['Corolla Cross','RAV4','Fortuner','Land Cruiser','Lexus LX','Lexus GX'],highlights:['4 targets padrão xadrez','Papel A4 — sem necessidade de plotagem','Exige superfície plana e nivelada ±2mm','Ferramenta: Techstream v15+'] },
    { id:'nissan-lka',     cat:'nissan',    title:'Nissan/Infiniti LKA — Tipo 1',    desc:'348+ modelos suportados. Cobertura 2013–2024. Múltiplas regiões geográficas (JP, US, EU, BR). Target único de alta resolução.',                                type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'nissan/nissan-lka-tipo1.pdf',fileSize:'4.7 MB',pages:28,version:'v5.1',updatedAt:'Abr/2026',models:['Sentra','Frontier','X-Trail','Kicks','Murano','Infiniti Q50','Infiniti QX60','Infiniti QX80'],highlights:['348 modelos cobertos','Target único — plotagem 58×90cm','Margens de tolerância: ±0,5°','Requer Consult-III Plus para confirmação','Cobre regiões: JP/US/EU/MEA/BR'] },
    { id:'nissan-propilot',cat:'nissan',    title:'Nissan ProPilot Assist',          desc:'Manual técnico de calibração do sistema ProPilot 1.0 e 2.0. Padrão para impressão A4 × 7 folhas. Câmera frontal + radar frontal.',                           type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:'nissan/nissan-propilot.pdf', fileSize:'3.3 MB',pages:24,version:'v3.0',updatedAt:'Mar/2026',models:['Kicks 2021+','Frontier 2022+','Sentra 2021+','Leaf 2020+','Ariya'],highlights:['ProPilot 1.0 e 2.0','Target A4 × 7 folhas (mosaico)','Calibração câmera + radar em sequência','Velocidade de verificação: 60–100 km/h'] },
    { id:'nissan-radar',   cat:'nissan',    title:'Hitachi Radar — Infiniti/Nissan', desc:'Targets de radar Hitachi para ACC e AEB. Infiniti QX50/QX55/QX60/QX80. Procedimento de alinhamento e diagnóstico de falha B261A.',                          type:'pdf',icon:'📄',accessLevel:2,downloadLevel:3,filePath:null,                                                         fileSize:'2.1 MB',pages:16,version:'v2.2',updatedAt:'Jan/2026',models:['Infiniti QX50','Infiniti QX55','Infiniti QX60','Infiniti QX80'],highlights:['Radar Hitachi 77 GHz','Falha B261A — procedimento de reset','Target reflexivo — dimensões exatas','Distância: 3,5 m do para-choque frontal'] },
    { id:'subaru-type1',   cat:'subaru',    title:'Subaru EyeSight — Tipo 1',        desc:'Calibração EyeSight geração 1 e 2. 350+ entradas. Ascent, Forester, Outback, Legacy e mais. Sistema estéreo — exige calibração binocular.',                   type:'pdf',icon:'📄',accessLevel:3,downloadLevel:3,filePath:'subaru/subaru-eyesight-tipo1.pdf',fileSize:'5.2 MB',pages:32,version:'v4.5',updatedAt:'Abr/2026',models:['Forester 2015–2019','Outback 2015–2019','Legacy 2015–2019','Ascent 2018–2019','Impreza'],highlights:['Câmera estéreo — calibração binocular','Target único 180° — plotagem obrigatória','Alinhamento X/Y com tolerância ±0,3°','Subaru Select Monitor obrigatório','350+ modelos e variantes'] },
    { id:'subaru-type2',   cat:'subaru',    title:'Subaru EyeSight — Tipo 2',        desc:'Nova geração EyeSight 2020+. HEV e EV compatível. Crosstrek, Legacy 2020, WRX, XV. Câmera estéreo de nova geração com maior alcance.',                      type:'pdf',icon:'📄',accessLevel:3,downloadLevel:3,filePath:'subaru/subaru-eyesight-tipo2.pdf',fileSize:'4.8 MB',pages:30,version:'v3.6',updatedAt:'Mar/2026',models:['Crosstrek 2020+','Legacy 2020+','Outback 2020+','WRX 2022+','Forester 2020+'],highlights:['EyeSight 2a geração — câmera wide-angle','Target tamanho aumentado 210×180cm','HEV/PHEV: desligar motor antes da calibração','SSM IV versão 2023+ recomendada'] },
    { id:'hyundai-avm',    cat:'hyundai',   title:'Hyundai & Kia AVM 360°',         desc:'Padrões de calibração AVM. 4 câmeras. Suporte a modelos 2017–2024, múltiplas regiões. Inclui procedimento SCC e BSD combinado.',                             type:'pdf',icon:'📄',accessLevel:3,downloadLevel:3,filePath:'hyundai/hyundai-avm.pdf',  fileSize:'2.6 MB',pages:18,version:'v3.3',updatedAt:'Mar/2026',models:['Tucson','Santa Fe','Sorento','Sportage','Staria','Ioniq 5','EV6'],highlights:['Calibração simultânea 4 câmeras','Padrão xadrez 550×400mm','Altura do piso: verificar tabela','GDS/KDS obrigatório','Inclui BSD e RCCW combinados'] },
    { id:'hyundai-radar',  cat:'hyundai',   title:'Genesis/Hyundai — SCC/ACC Radar', desc:'Sistema SCC/ACC/AEB/FCA/LFA. Smart Cruise Control e Autonomous Emergency Braking. Target reflexivo para radar 77 GHz.',                                        type:'pdf',icon:'📄',accessLevel:3,downloadLevel:3,filePath:'hyundai/hyundai-radar-acc.pdf',fileSize:'3.0 MB',pages:20,version:'v2.8',updatedAt:'Fev/2026',models:['Genesis G80','Genesis GV80','Sonata 2020+','Palisade','K5','Carnival'],highlights:['Radar 77 GHz — target reflexivo alumínio','Altura de posicionamento: 500mm do solo','Distância: 2,5 m do para-choque','Reset obrigatório via GDS mobile'] },
    { id:'audi-lidar',     cat:'vag',       title:'Audi LIDAR ACC — VAS6430-12',    desc:'Target proprietário VAS6430-12 para calibração LIDAR do ACC Audi. Arquivo Photoshop incluso. Procedimento com ODIS Engineering.',                            type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'vag/audi-lidar-vas6430.pdf',fileSize:'6.1 MB',pages:38,version:'v5.0',updatedAt:'Abr/2026',models:['A4 2016+','A6 2019+','A7','A8','Q5 2017+','Q7 2016+','Q8','e-tron'],highlights:['Target VAS6430-12 — arquivo PS incluso','Impressão em papel fotográfico fosco','Calibração estática + dinâmica','ODIS Engineering v12+ obrigatório','Código de falha 00526 — procedimento de reset'] },
    { id:'vag-avm',        cat:'vag',       title:'VW/Audi/Seat/Skoda AVM',         desc:'Calibração AVM para todo grupo VAG. Tipos 1 e 2 disponíveis. Inclui Tiguan, Passat, Golf, Touareg e modelos Seat/Skoda.',                                   type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'vag/vag-avm.pdf',        fileSize:'2.8 MB',pages:22,version:'v3.4',updatedAt:'Mar/2026',models:['Tiguan','Passat','Touareg','Golf','Seat Tarraco','Skoda Kodiaq','Seat Ateca'],highlights:['Tipo 1: padrão xadrez A3 × 4','Tipo 2: target cinza uniforme','ODIS S obrigatório para ativação','Verificação pós-calibração: tolerância ±0,5°'] },
    { id:'mercedes-night', cat:'mercedes',  title:'Mercedes Night Vision',          desc:'Calibração de câmera infravermelha de visão noturna Mercedes-Benz. Classe S, E, GLE. Target térmico passivo + procedimento XENTRY.',                         type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'mercedes/mercedes-night-vision.pdf',fileSize:'3.5 MB',pages:26,version:'v3.1',updatedAt:'Fev/2026',models:['Classe S W222','Classe S W223','Classe E W213','GLE W167','GLS W167'],highlights:['Câmera IR passiva — sem laser','Target térmico 40×40cm — papel alumínio','Distância: 4,0 m do para-choque','XENTRY Diagnostics DAS obrigatório','Falha B1B0000 — diagnóstico incluído'] },
    { id:'mercedes-rcw',   cat:'mercedes',  title:'Mercedes RCW — Radar Traseiro',  desc:'Rear Cross-traffic Warning e Active Blind Spot Assist. Guia de impressão e medições. Radar 77 GHz traseiro E/D.',                                            type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'mercedes/mercedes-rcw.pdf',  fileSize:'2.4 MB',pages:16,version:'v2.5',updatedAt:'Jan/2026',models:['Classe C W206','Classe E W213','GLC X254','GLE W167','Classe A W177'],highlights:['2 radares traseiros (E e D)','Target reflexivo 300×300mm','Posicionamento em relação ao plano do para-choque','Verificação via XENTRY — Test Plan'] },
    { id:'ford-avm',       cat:'ford',      title:'Ford AVM 360° — LH/RH Target',  desc:'Target LH (esquerdo) e RH (direito) para calibração AVM Ford. Inclui arquivo Photoshop (.psb). Ranger, Bronco Sport, Edge, Explorer.',                       type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'ford/ford-avm-360.pdf',    fileSize:'4.2 MB',pages:28,version:'v3.7',updatedAt:'Mar/2026',models:['Ranger 2022+','Bronco Sport','Edge','Explorer 2020+','F-150','Lincoln Nautilus'],highlights:['2 targets: LH e RH (laterais)','Arquivo .psb Photoshop incluso','Impressão em papel fosco 90g ou superior','IDS/FDRS obrigatório — versão 119+'] },
    { id:'radar-univ',     cat:'radar',     title:'Universal Radar Plate — ACC',    desc:'Solução universal de target para ACC/SCC/AEB/FCA/FR. Compatível com Genesis, Hyundai, Kia, Nissan, Toyota, Mazda e mais. Placa reflexiva 300×300mm.',         type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'radar/universal-radar-plate.pdf',fileSize:'1.9 MB',pages:12,version:'v2.1',updatedAt:'Abr/2026',models:['Genesis G70/G80/G90','Hyundai Sonata','Kia Sorento','Nissan Sentra','Toyota Camry'],highlights:['Placa reflexiva 300×300mm alumínio escovado','Distância: 2,5–3,5m conforme fabricante','Verificar frequência do radar: 77 GHz','Medição de altura: centro do radar ±5mm'] },
    { id:'mazda-avm',      cat:'mazda',     title:'Mazda AVM 360° + FSC',           desc:'Front Side Camera target, calibração multi-ângulo. Guias de impressão A4 inclusos. CX-5, CX-50, CX-90. Suporte ao i-Activsense.',                            type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'mazda/mazda-avm-fsc.pdf',  fileSize:'3.7 MB',pages:24,version:'v2.6',updatedAt:'Mar/2026',models:['CX-5 2021+','CX-50','CX-90','Mazda3 2019+','Mazda6','CX-30'],highlights:['FSC: Front Side Camera lateral','Target A4 × 2 folhas por câmera','i-Activsense — MRCC e LAS integrados','MAZDA Modular Diagnostic System obrigatório'] },
    { id:'mitsubishi-lka', cat:'mitsubishi',title:'Mitsubishi LKA + AVM',           desc:'Eclipse Cross, Outlander, EK-models. Tipos 1 e 2 com câmera LH/RH. Mi-Pilot e Forward Collision Mitigation.',                                                type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'mitsubishi/mitsubishi-lka-avm.pdf',fileSize:'2.5 MB',pages:18,version:'v2.3',updatedAt:'Fev/2026',models:['Eclipse Cross 2018+','Outlander 2022+','ASX 2023+','Pajero Sport'],highlights:['LKA Tipo 1 e Tipo 2','Target LH e RH para AVM','Mi-Pilot: calibração dinâmica complementar','MUT-III ou MELCO Diagnostic Tool'] },
    { id:'byd-avm',        cat:'chineses',  title:'BYD AVM — 4 Variantes',          desc:'Padrão de calibração AVM para veículos BYD. 4 variantes (Tipo A/B/C/D) em PNG alta resolução + PDF guiado. BYD Dolphin, Seal, Han, Atto 3.',                type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'chineses/byd-avm-pattern.pdf',fileSize:'2.3 MB',pages:16,version:'v1.8',updatedAt:'Abr/2026',models:['BYD Dolphin','BYD Seal','BYD Atto 3','BYD Han','BYD Tang','BYD Song Plus'],highlights:['4 variantes: A, B, C e D','Arquivos PNG 300dpi + PDF guia','Posição: 1,0m de cada câmera','DiagZone ou BYD Workshop obrigatório'] },
    { id:'mg-chery',       cat:'chineses',  title:'MG & Chery / EXEED AVM',         desc:'Padrões de calibração AVM para MG, Chery e EXEED. Múltiplos tipos. ZS EV, Tiggo 8 Pro, EXEED VX. Crescente no mercado brasileiro.',                        type:'pdf',icon:'📄',accessLevel:3,downloadLevel:4,filePath:'chineses/mg-chery-avm.pdf', fileSize:'2.1 MB',pages:14,version:'v1.6',updatedAt:'Mar/2026',models:['MG ZS','MG HS','MG5 EV','Chery Tiggo 8 Pro','EXEED VX','EXEED LX'],highlights:['Padrão xadrez 550×400mm','Altura padrão ±5mm do gabarito','CDAS Chery Diagnostic obrigatório','Inclui tabela de offsets por modelo'] },
  ];

  /* ─── Planos ─── */
  const PLANS = [
    { id:'free',   name:'Gratuito', badge:'FREE',    price:0,   period:null,  color:'#9CA3AF',modules:[],                         features:['Dashboard','Materiais demo','Suporte básico'] },
    { id:'modulo', name:'Módulo',   badge:'MÓDULO',  price:47,  period:'mês', color:'#00B4D8',modules:'custom',                   features:['1 categoria à sua escolha','Todos os materiais','Atualizações inclusas'] },
    { id:'pro',    name:'Pro',      badge:'PRO',     price:97,  period:'mês', color:'#FF6B35',modules:['honda','toyota','nissan'],features:['Honda & Acura','Toyota & Lexus','Nissan & Infiniti','Suporte prioritário'],popular:true },
    { id:'premium',name:'Premium',  badge:'PREMIUM', price:197, period:'mês', color:'#F4A261',modules:'all',                      features:['Todas as 12 categorias','Suporte urgente 4h','Novidades em primeira mão','Consultoria individual'] },
  ];

  /* ─── Configurações padrão ─── */
  const DEFAULT_SETTINGS = {
    general:{ siteName:'ADAS PRO',tagline:'Mentoria técnica em Sistemas ADAS',contactEmail:'',whatsapp:'',welcomeMessage:'Bem-vindo à plataforma ADAS PRO! Acesse os materiais técnicos disponíveis no menu lateral.',membershipNote:'Para solicitar acesso a novas categorias, abra um ticket de suporte.' },
    plans:[
      { id:'starter', name:'Consulta Pontual', price:'Consulte',period:'por sessão',defaultCategories:[],active:true },
      { id:'pro',     name:'Mentoria Mensal',  price:'Consulte',period:'por mês',   defaultCategories:['honda','toyota','nissan'],active:true },
      { id:'premium', name:'Suporte Premium',  price:'Consulte',period:'por mês',   defaultCategories:['honda','toyota','nissan','subaru','hyundai','vag','mercedes','ford','radar','mazda','mitsubishi','chineses'],active:true },
    ],
    appearance:{ accentColor:'#FF6B35',logoText:'ADAS PRO' },
    notifications:{ newUserAlert:true,newTicketAlert:true },
  };

  /* ════════════════════════════════════════════
     ESTADO INTERNO
  ════════════════════════════════════════════ */
  let _sb           = null;    // Supabase client
  let _mode         = 'local'; // 'supabase' | 'local'
  let _demo         = false;
  let _sbConfigured = false;   // true se Supabase foi detectado (impede fallback localStorage)
  let _offlineMode  = false;   // true quando Supabase foi configurado mas está inacessível

  let _users         = {};
  let _tickets       = {};
  let _notifications = [];
  let _currentSession = null;
  let _bootComplete  = false; // true somente após _doInit() terminar (users carregados)
  let _pendingMfaUser = null;       // usuário aguardando MFA
  let _pendingMfaUid  = null;       // UUID Supabase do usuário aguardando MFA
  let _pendingMfaTimestamp = null;  // Date.now() quando MFA foi iniciado

  /* ─── Session integrity marker (best-effort, not cryptographic/auth boundary) ─── */
  // Defense-in-depth only: detects casual/tamper-evident changes in localStorage.
  // Do NOT treat as proof of authorization; server-side authz/RLS/edge checks remain authoritative.
  const _MAC_SECRET = 'adaspro_sess_mac_v4_' + (typeof SUPABASE_CONFIG !== 'undefined' ? SUPABASE_CONFIG.url : '');
  function _sessionMac(role, ts) {
    const data = (role || '') + '|' + (ts || '');
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < data.length; i++) {
      h1 ^= data.charCodeAt(i); h1 = (h1 * 0x01000193) | 0;
      h2 ^= data.charCodeAt(i); h2 = (h2 * 0x01000193) | 0;
    }
    const mix = (h1 ^ h2) >>> 0;
    let mac = 0;
    for (let i = 0; i < _MAC_SECRET.length; i++) {
      mac = ((mac << 5) - mac + _MAC_SECRET.charCodeAt(i)) | 0;
    }
    return mix.toString(36) + '.' + (mac >>> 0).toString(36);
  }

  function _browserFingerprint() {
    // hash curto de propriedades do browser — impede replay básico entre devices
    const raw = navigator.userAgent + '|' + screen.width + 'x' + screen.height + '|' + new Date().getTimezoneOffset();
    let h = 0; for (let i = 0; i < raw.length; i++) { h = ((h << 5) - h) + raw.charCodeAt(i); h |= 0; }
    return h.toString(36);
  }

  /* ════════════════════════════════════════════
     SUPABASE — Operações de banco
  ════════════════════════════════════════════ */

  async function _sbLoadAll() {
    try {
      const [u, t, n, s, b] = await Promise.all([
        _sb.from('users').select('*'),
        _sb.from('tickets').select('*').order('updatedAt', { ascending: false }),
        _sb.from('notifications').select('*').order('createdAt', { ascending: false }).limit(50),
        _sb.from('settings').select('*'),
        _sb.from('bulletins').select('*'),
      ]);
      if (!u.error && u.data) _users         = Object.fromEntries(u.data.map(x => [x.id, x]));
      if (!t.error && t.data) _tickets       = Object.fromEntries(t.data.map(x => [x.id, x]));
      if (!n.error && n.data) _notifications = n.data;
      if (!b.error && b.data) _mergeBulletins(b.data.map(_rowToBulletin).filter(Boolean));
      if (!s.error && s.data && s.data.length) {
        const app = s.data.find(x => x.key === 'app');
        if (app && app.value && typeof app.value === 'object') {
          const local = localStorage.getItem(SETTINGS_KEY);
          const merged = local ? { ...JSON.parse(local), ...app.value } : { ...DEFAULT_SETTINGS, ...app.value };
          if (app.value.moduleAccess) merged.moduleAccess = app.value.moduleAccess;
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
        }
      }
      _saveSbBootstrapCache();
    } catch(e) { console.warn('[AUTH] _sbLoadAll:', e.message); }
  }

  async function _sbLoadUser(id) {
    try {
      const { data, error } = await _sb.from('users').select('*').eq('id', id).single();
      if (!error && data) { _users[data.id] = data; return data; }
    } catch(e) { console.warn('[AUTH] _sbLoadUser:', e.message); }
    return null;
  }

  async function _sbLoadMemberData(userId) {
    try {
      const [t, n, s, b] = await Promise.all([
        _sb.from('tickets').select('*').eq('userId', userId).order('updatedAt', { ascending: false }),
        _sb.from('notifications').select('*').eq('userId', userId).order('createdAt', { ascending: false }).limit(50),
        _sb.from('settings').select('*'),
        _sb.from('bulletins').select('*'),
      ]);
      if (!t.error && t.data) t.data.forEach(tk => _tickets[tk.id] = tk);
      if (!n.error && n.data) _notifications = n.data;
      if (!b.error && b.data) _mergeBulletins(b.data.map(_rowToBulletin).filter(Boolean));
      if (!s.error && s.data && s.data.length) {
        const app = s.data.find(x => x.key === 'app');
        if (app && app.value && typeof app.value === 'object') {
          const local = localStorage.getItem(SETTINGS_KEY);
          const merged = local ? { ...JSON.parse(local), ...app.value } : { ...DEFAULT_SETTINGS, ...app.value };
          if (app.value.moduleAccess) merged.moduleAccess = app.value.moduleAccess;
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
        }
      }
    } catch(e) { console.warn('[AUTH] _sbLoadMemberData:', e.message); }
  }

  function _sbUpsertUser(user) {
    if (_mode !== 'supabase' || _demo) { _saveUsersLocal(); return; }
    _sb.from('users').upsert(user).then(({ error }) => {
      if (error) console.error('[AUTH] upsertUser:', error.message);
    });
  }

  function _sbUpsertTicket(ticket) {
    if (_mode !== 'supabase' || _demo) { _saveTicketsLocal(); return; }
    _sb.from('tickets').upsert(ticket).then(({ error }) => {
      if (error) console.error('[AUTH] upsertTicket:', error.message);
    });
  }

  async function _sbInsertNotif(notif) {
    if (_mode !== 'supabase' || _demo) { _saveNotifsLocal(); return; }
    const { error } = await _sb.from('notifications').insert(notif);
    if (error) console.error('[AUTH] insertNotif:', error.message);
  }

  function _sbDeleteUser(id) {
    if (_mode !== 'supabase' || _demo) { _saveUsersLocal(); return; }
    _sb.from('users').delete().eq('id', id).then(({ error }) => {
      if (error) console.error('[AUTH] deleteUser:', error.message);
    });
  }

  function _sbDeleteTicket(id) {
    if (_mode !== 'supabase' || _demo) { _saveTicketsLocal(); return; }
    _sb.from('tickets').delete().eq('id', id).then(({ error }) => {
      if (error) console.error('[AUTH] deleteTicket:', error.message);
    });
  }

  /* ─── Boletins: persistência no Supabase (compartilhamento entre usuários) ───
     O objeto de boletim inteiro vai em `payload` (fonte de verdade do
     renderer); as colunas reais são derivadas para RLS/consulta. Sem isso,
     um boletim criado no painel editorial só existiria no localStorage de
     quem o criou. */

  function _numOr0(v)    { const n = +v; return Number.isFinite(n) ? n : 0; }
  function _isoOrNull(v) { if (v === null || v === undefined || v === '') return null; const d = new Date(v); return isNaN(d.getTime()) ? null : d.toISOString(); }
  function _msFromIso(v) { if (!v) return null; const d = new Date(v); return isNaN(d.getTime()) ? null : d.getTime(); }
  function ts(v)         { const n = +v; return n > 0 ? n : (v ? new Date(v).getTime() : 0); }

  function _bulletinRow(b) {
    const lvl = Number.isFinite(+b.accessLevel) ? Math.min(4, Math.max(1, Math.trunc(+b.accessLevel))) : 1;
    return {
      id:               b.id,
      icon:             b.icon || '📋',
      title:            b.title || '(sem título)',
      content:          b.content || b.summary || '',
      cat:              b.cat || '',
      type:             b.type || 'novidade',
      severity:         b.severity || 'info',
      bulletin_number:  b.bulletinNumber || ('BT-' + new Date().getFullYear() + '-000'),
      tags:             Array.isArray(b.tags) ? b.tags : [],
      access_level:     lvl,
      vehicle_models:   Array.isArray(b.vehicleModels) ? b.vehicleModels
                        : (Array.isArray(b.appliedVehicles) ? b.appliedVehicles : []),
      systems_affected: Array.isArray(b.systemsAffected) ? b.systemsAffected
                        : (Array.isArray(b.appliedSystems) ? b.appliedSystems : []),
      author:           b.author || '',
      author_id:        b.authorId || '',
      version:          b.version || 'v1.0',
      status:           b.status || 'draft',
      published_at:     _isoOrNull(b.publishedAt),
      expires_at:       _isoOrNull(b.expiresAt),
      payload:          b,
    };
  }

  function _rowToBulletin(row) {
    if (!row || !row.id) return null;
    if (row.payload && typeof row.payload === 'object') return { ...row.payload, id: row.id };
    return {
      id: row.id, icon: row.icon, title: row.title, content: row.content,
      cat: row.cat, type: row.type, severity: row.severity,
      bulletinNumber: row.bulletin_number, tags: row.tags || [],
      accessLevel: row.access_level, vehicleModels: row.vehicle_models || [],
      systemsAffected: row.systems_affected || [], author: row.author,
      authorId: row.author_id, version: row.version, status: row.status,
      publishedAt: _msFromIso(row.published_at), expiresAt: _msFromIso(row.expires_at),
      createdAt: _msFromIso(row.created_at) || Date.now(),
      updatedAt: _msFromIso(row.updated_at) || Date.now(),
    };
  }

  // Merge remoto→local preservando itens locais (ex.: seeds ainda não
  // publicados). Em conflito de id, vence o `updatedAt` mais recente.
  function _mergeBulletins(remoteList) {
    const byId = new Map(_getItems(BULLETINS_KEY).map(b => [b.id, b]));
    for (const r of (remoteList || [])) {
      if (!r || !r.id) continue;
      const cur = byId.get(r.id);
      if (!cur || _numOr0(r.updatedAt) >= _numOr0(cur.updatedAt)) byId.set(r.id, r);
    }
    _saveItems(BULLETINS_KEY, [...byId.values()]);
  }

  function _sbUpsertBulletin(b) {
    if (_mode !== 'supabase' || _demo || !_sb || !b || !b.id) return;
    _sb.from('bulletins').upsert(_bulletinRow(b), { onConflict: 'id' }).then(({ error }) => {
      if (error) console.error('[AUTH] upsertBulletin:', error.message);
    });
  }

  function _sbDeleteBulletin(id) {
    if (_mode !== 'supabase' || _demo || !_sb) return;
    _sb.from('bulletins').delete().eq('id', id).then(({ error }) => {
      if (error) console.error('[AUTH] deleteBulletin:', error.message);
    });
  }

  async function _sbLoadBulletins() {
    if (_mode !== 'supabase' || _demo || !_sb) return;
    try {
      const { data, error } = await _sb.from('bulletins').select('*');
      if (error || !data) return;
      _mergeBulletins(data.map(_rowToBulletin).filter(Boolean));
    } catch(e) { console.warn('[AUTH] _sbLoadBulletins:', e.message); }
  }

  /* ════════════════════════════════════════════
     LOCAL STORAGE — Fallback
  ════════════════════════════════════════════ */

  function _saveUsersLocal()  { localStorage.setItem(STORE_KEY,   JSON.stringify(_users));   }
  function _saveTicketsLocal(){ localStorage.setItem(TICKETS_KEY, JSON.stringify(_tickets)); }
  function _saveNotifsLocal() { localStorage.setItem(NOTIF_KEY,   JSON.stringify(_notifications.slice(0,50))); }

  function _loadFromLocalStorage() {
    try { const u=localStorage.getItem(STORE_KEY);   const p=u?JSON.parse(u):{};   _users         = (p&&typeof p==='object'&&!Array.isArray(p))?p:{}; }
    catch { _users={}; }
    try { const t=localStorage.getItem(TICKETS_KEY); const p=t?JSON.parse(t):{};   _tickets       = (p&&typeof p==='object'&&!Array.isArray(p))?p:{}; }
    catch { _tickets={}; }
    try { const n=localStorage.getItem(NOTIF_KEY);   const p=n?JSON.parse(n):[];   _notifications = Array.isArray(p)?p:[]; }
    catch { _notifications=[]; }
  }

  function _saveSbBootstrapCache() {
    if (_demo) return;
    try {
      localStorage.setItem(SB_CACHE_TS_KEY, String(Date.now()));
      localStorage.setItem('adaspro_sb_users', JSON.stringify(_users));
      localStorage.setItem('adaspro_sb_tickets', JSON.stringify(_tickets));
      localStorage.setItem('adaspro_sb_notifs', JSON.stringify(_notifications.slice(0, 50)));
    } catch (_) {}
  }

  function _loadSbBootstrapCache(maxAgeMs) {
    try {
      const ts = parseInt(localStorage.getItem(SB_CACHE_TS_KEY) || '0', 10);
      if (!ts || (Date.now() - ts) > (maxAgeMs || SB_CACHE_TTL_MS)) return false;
      const u = JSON.parse(localStorage.getItem('adaspro_sb_users') || 'null');
      const t = JSON.parse(localStorage.getItem('adaspro_sb_tickets') || 'null');
      const n = JSON.parse(localStorage.getItem('adaspro_sb_notifs') || 'null');
      if (!u || typeof u !== 'object' || Array.isArray(u)) return false;
      _users = u;
      _tickets = (t && typeof t === 'object' && !Array.isArray(t)) ? t : {};
      _notifications = Array.isArray(n) ? n : [];
      return true;
    } catch (_) { return false; }
  }

  function _clearSbBootstrapCache() {
    try {
      localStorage.removeItem(SB_CACHE_TS_KEY);
      localStorage.removeItem('adaspro_sb_users');
      localStorage.removeItem('adaspro_sb_tickets');
      localStorage.removeItem('adaspro_sb_notifs');
    } catch (_) {}
  }

  /* Senhas do seed LOCAL — uso exclusivo do fallback offline/dev.
     DEVEM ser diferentes das senhas reais de produção no Supabase Auth.
     Em produção, o Supabase sempre é acessível e este fallback nunca é atingido. */
  console.warn('[AUTH SECURITY] Offline seed passwords active. Ensure DEMO_ENABLED=false in production.');
  const _DEMO_SA_PASS = 'superadmin_123';
  const _DEMO_AD_PASS = 'ADAS_OFFLINE_AD_2026';
  const _DEMO_SEED_V  = '2';
  // Únicos e-mails cujo seed local pode ser sincronizado para public.users no
  // primeiro login (login() ramo `!user`) — allowlist contra localStorage forjado.
  const _SEED_STAFF_EMAILS = ['superadmin@adaspro.com.br', 'admin@adaspro.com.br'];

  async function _seedDefaultUsersLocal() {
    const _SA_EMAIL = 'superadmin@adaspro.com.br';
    const _AD_EMAIL = 'admin@adaspro.com.br';
    const seedMark = 'adaspro_demo_seed_v';
    const sa = _users['superadmin'];
    const ad = _users['admin'];
    const fastOk = localStorage.getItem(seedMark) === _DEMO_SEED_V
      && sa && ad
      && sa.email === _SA_EMAIL && sa.status === 'active' && sa.passwordHash?.startsWith('$pbk$')
      && ad.email === _AD_EMAIL && ad.status === 'active' && ad.passwordHash?.startsWith('$pbk$');
    if (fastOk) return; // skip expensive PBKDF2 verification on every demo page load

    let dirty = false;
    if (!_users['superadmin']) {
      _users['superadmin'] = { id:'superadmin',name:'AutoTech Service',email:_SA_EMAIL,passwordHash: await hashPassword(_DEMO_SA_PASS),role:'superadmin',status:'active',permissions:CATEGORIES.map(c=>c.id),plan:'premium',accessType:'full',accessExpires:null,boughtModules:[],createdAt:Date.now(),approvedAt:Date.now(),approvedBy:'system' };
      dirty = true;
    } else {
      const sa2 = _users['superadmin'];
      if (sa2.email !== _SA_EMAIL) { sa2.email = _SA_EMAIL; dirty = true; }
      if (sa2.status !== 'active') { sa2.status = 'active'; dirty = true; }
      if (!sa2.passwordHash?.startsWith('$pbk$') || !(await checkHash(_DEMO_SA_PASS, sa2.passwordHash))) {
        sa2.passwordHash = await hashPassword(_DEMO_SA_PASS); dirty = true;
      }
    }
    if (!_users['admin']) {
      _users['admin'] = { id:'admin',name:'Administrador',email:_AD_EMAIL,passwordHash: await hashPassword(_DEMO_AD_PASS),role:'admin',status:'active',permissions:CATEGORIES.map(c=>c.id),plan:'premium',accessType:'full',accessExpires:null,boughtModules:[],createdAt:Date.now(),approvedAt:Date.now(),approvedBy:'superadmin' };
      dirty = true;
    } else {
      const ad2 = _users['admin'];
      if (ad2.email !== _AD_EMAIL) { ad2.email = _AD_EMAIL; dirty = true; }
      if (ad2.status !== 'active') { ad2.status = 'active'; dirty = true; }
      if (!ad2.passwordHash?.startsWith('$pbk$') || !(await checkHash(_DEMO_AD_PASS, ad2.passwordHash))) {
        ad2.passwordHash = await hashPassword(_DEMO_AD_PASS); dirty = true;
      }
    }
    if (dirty) _saveUsersLocal();
    try { localStorage.setItem(seedMark, _DEMO_SEED_V); } catch(_) {}
  }

  /* ─── Hash (fallback local) ─── */
  function _genSalt() {
    const b = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(b, x => x.toString(16).padStart(2,'0')).join('');
  }
  async function hashPassword(str, salt) {
    const s = salt || _genSalt();
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey('raw', enc.encode(str), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(s), iterations: 100000, hash: 'SHA-256' },
      keyMat, 256
    );
    const digest = Array.from(new Uint8Array(bits), x => x.toString(16).padStart(2,'0')).join('');
    return `$pbk$${s}$${digest}`;
  }
  // Alias para hashPassword — mantido por compatibilidade com callers existentes
  async function hashSimple(str, salt) { return hashPassword(str, salt); }
  async function checkHash(plain, hashed) {
    if (!hashed) return false;
    if (hashed.startsWith('$pbk$')) {
      const salt = hashed.split('$')[2];
      return (await hashPassword(plain.trim(), salt)) === hashed;
    }
    return false; // Hashes $2a$ (FNV/DJB2 legados) não são mais aceitos — re-login necessário
  }
  function _secureToken() {
    const b = crypto.getRandomValues(new Uint8Array(32));
    return Array.from(b, x => x.toString(16).padStart(2,'0')).join('');
  }

  /* ─── Rate limiting — persistente em localStorage ─── */
  const RATE_WINDOW = 10 * 60 * 1000; // 10 minutos
  const RATE_MAX    = 5;

  function _checkRateLimit(email) {
    const key = 'adaspro_rl_' + email.toLowerCase().trim();
    try {
      const d = JSON.parse(localStorage.getItem(key));
      if (d && (Date.now() - d.since) < RATE_WINDOW) return d;
      if (d) localStorage.removeItem(key);
    } catch {}
    return { count: 0, since: Date.now(), blocked: false };
  }

  function _hitRateLimit(email, rate) {
    try {
      const key = 'adaspro_rl_' + email.toLowerCase().trim();
      const d = JSON.parse(localStorage.getItem(key));
      const latest = d && (Date.now() - d.since) < RATE_WINDOW ? d : rate;
      latest.count = (latest.count || 0) + 1;
      if (latest.count >= RATE_MAX) latest.blocked = true;
      localStorage.setItem(key, JSON.stringify(latest));
    } catch {}
  }

  function _clearRateLimit(email) {
    try { localStorage.removeItem('adaspro_rl_' + email.toLowerCase().trim()); } catch {}
  }

  /* ════════════════════════════════════════════
     INIT
  ════════════════════════════════════════════ */
  let _initPromise = null;

  async function _doInit() {
    // Sessão demo persiste entre redirects via flag no localStorage
    if (localStorage.getItem('adaspro_demo') === '1') {
      _demo  = true;
      _mode  = 'local';
      _loadFromLocalStorage(); // carrega cache local para evitar reseed/hash caro em cada navegação
      await _seedDefaultUsersLocal();
      await seedDemoData();
      _currentSession = _readSessionCache();
      if (!_currentSession) { localStorage.removeItem('adaspro_demo'); }
      else { console.info('[AUTH] v4 — Demo Mode ✓'); }
      _bootComplete = true;
      return;
    }

    const hasSb  = typeof supabase !== 'undefined';
    const hasCfg = typeof SUPABASE_CONFIG !== 'undefined'
      && SUPABASE_CONFIG.url     && !SUPABASE_CONFIG.url.includes('SEU-PROJETO')
      && SUPABASE_CONFIG.anonKey && !SUPABASE_CONFIG.anonKey.includes('SUA-CHAVE');

    if (hasSb && hasCfg) {
      _sbConfigured = true;
      try {
        _sb = supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, storageKey: SB_SESSION_KEY },
        });
        _mode = 'supabase';

        // Fast boot: navegação MPA reusa cache fresco (evita 3+ round-trips Supabase por página).
        // Validação completa roda em background; se inválida, faz logout/redirect.
        let _mfaPending = !!_pendingMfaUid;
        try { _mfaPending = _mfaPending || !!sessionStorage.getItem('adaspro_mfa_uid'); } catch(_) {}
        const _cacheFresh = !_mfaPending && _loadSbBootstrapCache(SB_CACHE_TTL_MS);
        const _cachedAdas = _cacheFresh ? _readSessionCache(true) : null;
        if (_cachedAdas) {
          const _cu = _users[_cachedAdas.userId];
          if (_cu && _cu.status === 'active' && !_isAccessExpired(_cu)) {
            _currentSession = _cachedAdas;
            _bootComplete = true;
            console.info('[AUTH] v4 — Supabase fast boot (cache) ✓');
            // Refresh/validação em background (não bloqueia navegação)
            (async () => {
              try {
                const { data: { session } } = await _sb.auth.getSession();
                if (!session) { logout(); if (typeof window !== 'undefined' && !/login/i.test(location.pathname)) window.location.href = 'login.html'; return; }
                try {
                  const { data: aalData } = await _sb.auth.mfa.getAuthenticatorAssuranceLevel();
                  if (aalData?.nextLevel === 'aal2' && aalData?.currentLevel !== 'aal2') {
                    _pendingMfaUid = session.user.id; _pendingMfaTimestamp = Date.now();
                    try { sessionStorage.setItem('adaspro_mfa_uid', session.user.id); sessionStorage.setItem('adaspro_mfa_fp', _browserFingerprint()); } catch(_) {}
                    if (typeof window !== 'undefined') window.location.href = 'mfa-verify.html'; return;
                  }
                } catch(_) {}
                const user = await _sbLoadUser(session.user.id);
                if (!user || user.status !== 'active' || _isAccessExpired(user)) {
                  if (user && _isAccessExpired(user)) {
                    await _sbDirectUpdate('users', user.id, { status: 'blocked' }).catch(() => {});
                  }
                  logout(); if (typeof window !== 'undefined' && !/login/i.test(location.pathname)) window.location.href = 'login.html'; return;
                }
                if (['admin','gestor','superadmin'].includes(user.role)) await _sbLoadAll();
                else await _sbLoadMemberData(session.user.id);
                _currentSession = _buildSession(user, session.user.id, session.access_token, session.expires_at * 1000);
                try { localStorage.setItem(SESSION_KEY, JSON.stringify(_currentSession)); } catch(_) {}
              } catch(e) { console.warn('[AUTH] background refresh falhou:', e.message); }
            })();
            return;
          }
        }

        // Envolve TODA a sequência Supabase num único timeout.
        // getSession() pode retornar rápido, mas _sbLoadUser() e _sbLoadAll()
        // fazem queries no banco — sem timeout travam indefinidamente quando offline.
        // _cancelled impede que a IIFE sobrescreva estado após o timeout disparar.
        // 15s: rede lenta não deve derrubar uma sessão já validada.
        let _cancelled = false;
        let _sbTimer;
        const _sbTimeout = new Promise((_, rej) =>
          _sbTimer = setTimeout(() => { _cancelled = true; rej(new Error('supabase_timeout')); }, 15000)
        );

        await Promise.race([
          (async () => {
            const { data: { session } } = await _sb.auth.getSession();
            if (_cancelled) return;
            if (session) {
              // MFA: sessão aal1 com fator configurado = MFA pendente.
              // NÃO constrói sessão — força passagem por mfa-verify.html.
              // Fecha o bypass de navegação direta (abrir admin.html sem
              // completar a 2ª etapa — sessão aal1 persistida pelo SDK).
              try {
                const { data: aalData } = await _sb.auth.mfa.getAuthenticatorAssuranceLevel();
                if (aalData?.nextLevel === 'aal2' && aalData?.currentLevel !== 'aal2') {
                  _pendingMfaUid  = session.user.id;
                  _pendingMfaTimestamp = Date.now();
                  try {
                    sessionStorage.setItem('adaspro_mfa_uid', session.user.id);
                    sessionStorage.setItem('adaspro_mfa_fp', _browserFingerprint());
                  } catch(_) {}
                  return;
                }
              } catch(_) { /* MFA não configurado — segue normalmente */ }

              const user = await _sbLoadUser(session.user.id);
              if (_cancelled) return;
              if (user && user.status === 'active') {
                if (_isAccessExpired(user)) {
                  // Acesso expirado — bloqueia automaticamente
                  await _sbDirectUpdate('users', user.id, { status: 'blocked' });
                  if (_users[user.id]) _users[user.id].status = 'blocked';
                  await logAudit('auto_block_expired', user.id, { accessExpires: user.accessExpires });
                  if (_cancelled) return;
                  await _sb.auth.signOut();
                  localStorage.removeItem(SESSION_KEY);
                } else {
                  if (['admin','gestor','superadmin'].includes(user.role)) {
                    await _sbLoadAll();
                  } else {
                    await _sbLoadMemberData(session.user.id);
                  }
                  if (_cancelled) return;
                  _currentSession = _buildSession(user, session.user.id, session.access_token, session.expires_at * 1000);
                  // Persiste a sessão ADAS PRO em chave própria — permite que o
                  // fallback offline (rede lenta/timeout) restaure a sessão real
                  // sem depender do formato do SDK (que agora usa SB_SESSION_KEY).
                  try { localStorage.setItem(SESSION_KEY, JSON.stringify(_currentSession)); } catch(_) {}
                }
              } else {
                if (_cancelled) return;
                // Em fluxo de recuperação de senha a sessão Supabase Auth precisa
                // permanecer ativa para permitir updateUser({ password }) mesmo sem
                // perfil válido em public.users. Não derruba a sessão nessa página.
                const _isRecoveryPage = /reset-password/i.test(window.location.pathname || '');
                if (!_isRecoveryPage) {
                  await _sb.auth.signOut();
                  localStorage.removeItem(SESSION_KEY);
                }
              }
            }
            clearTimeout(_sbTimer);
          })(),
          _sbTimeout,
        ]);

        console.info('[AUTH] v4 — Supabase Auth + PostgreSQL ✓');
        _bootComplete = true;
        return;
      } catch(e) {
        const isTimeout = e.message === 'supabase_timeout';
        console.warn('[AUTH] Supabase init falhou' + (isTimeout ? ' (offline/timeout)' : '') + ':', e.message, '— modo local.');
        _mode         = 'local';
        _sbConfigured = true; // permanece true: Supabase foi configurado, apenas offline temporariamente
        _offlineMode  = true;
        _loadFromLocalStorage();
        await _seedDefaultUsersLocal();
        // Em modo offline restaura sessão cacheada, mas rejeita se o usuário estiver bloqueado,
        // pendente, ou se a role na sessão não corresponder à role real do usuário.
        const _cached = _readSessionCache();
        if (_cached) {
          const _cachedUser = _users[_cached.userId];
          if (_cachedUser && _cachedUser.status === 'blocked') {
            localStorage.removeItem(SESSION_KEY);
          } else if (_cachedUser && _cachedUser.status === 'pending') {
            localStorage.removeItem(SESSION_KEY);
            _currentSession = null;
          } else if (_cachedUser && _cachedUser.role !== _cached.role) {
            localStorage.removeItem(SESSION_KEY);
          } else {
            _currentSession = _cached;
          }
        }
        _bootComplete = true;
        return;
      }
    }

    _mode = 'local';
    _loadFromLocalStorage();
    await _seedDefaultUsersLocal();
    _currentSession = _readSessionCache(); // Apenas em modo local puro (sem Supabase)
    // SECURITY: Reject session if cached user is pending
    if (_currentSession) {
      const _su = _users[_currentSession.userId];
      if (_su && _su.status === 'pending') {
        localStorage.removeItem(SESSION_KEY);
        _currentSession = null;
      }
    }
    console.info('[AUTH] v4 — localStorage (local) ✓');
    _bootComplete = true;
  }

  function init() {
    if (!_initPromise) _initPromise = _doInit();
    return _initPromise;
  }

  function _sessionIntegrity(role, ts) {
    return _sessionMac(role, ts);
  }

  function _validateSessionRole(session, noDelete) {
    if (!session) return false;
    const user = _users[session.userId];
    // SECURITY NOTE: a checagem `!user` depende de `_users` estar populado.
    // Antes de _doInit() terminar (noDelete=true), `_users` ainda pode estar vazio
    // e um getSession() pré-init apagaria destrutivamente uma sessão válida.
    // Role mismatch e MAC mismatch são seguros pré-init (operam só na sessão).
    if (!user) {
      if (!noDelete) localStorage.removeItem(SESSION_KEY);
      return false;
    }
    if (user.role !== session.role) {
      localStorage.removeItem(SESSION_KEY);
      return false;
    }
    // Best-effort integrity check (tamper-evident). Not a cryptographic/auth boundary.
    const expectedMac = _sessionIntegrity(session.role, session.issuedAt);
    if (session.roleMac && session.roleMac !== expectedMac) {
      console.warn('[AUTH] Session integrity marker mismatch — possible tampering (best-effort check)');
      localStorage.removeItem(SESSION_KEY);
      return false;
    }
    return true;
  }

  function _buildSession(user, uid, token, expiresAt) {
    const issuedAt = Date.now();
    return {
      userId:    uid || user.id,
      role:      user.role,
      roleMac:   _sessionIntegrity(user.role, issuedAt),
      name:      user.name,
      email:     user.email,
      token:     token || _secureToken(),
      issuedAt,
      expiresAt: expiresAt || issuedAt + 4*60*60*1000,
    };
  }

  function _readSessionCache(noDelete) {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s||!s.userId||!s.role||!s.token||!s.expiresAt) return null;
      if (Date.now() > s.expiresAt) { if (!noDelete) localStorage.removeItem(SESSION_KEY); return null; }
      if (!_validateSessionRole(s, noDelete)) return null;
      return s;
    } catch { return null; }
  }

  /* ════════════════════════════════════════════
     LOGIN
  ════════════════════════════════════════════ */
  async function login(email, password) {
    const emailClean = (email||'').toLowerCase().trim();
    const passClean  = (password||'').trim();
    if (!emailClean||!passClean) return { ok:false, msg:'Preencha todos os campos.' };

    const rate = _checkRateLimit(emailClean);
    if (rate.blocked) return { ok:false, msg:'Muitas tentativas. Aguarde 10 minutos.' };

    // Se demo mode ativo mas Supabase disponível, limpa o flag para tentar login real
    if (_demo && _sbConfigured && _sb) {
      _demo = false;
      _mode = 'supabase';
      localStorage.removeItem('adaspro_demo');
    }

    if (_mode === 'supabase' && _sb && !_demo) {
      try {
        const { data, error } = await _sb.auth.signInWithPassword({ email: emailClean, password: passClean });

        if (error) {
          // Com Supabase configurado, NENHUM fallback local é concedido no login
          // (nem membros, nem roles privilegiados). Impede bypass via seeds offline
          // se a rede/Supabase estiver comprometido — sessões locais são exclusivas
          // do modo offline (Supabase ausente).
          //
          // Distingue erro de CREDENCIAL de falha de CONECTIVidade. Sem isso, um
          // outage (DNS do projeto Supabase fora do ar, supabase.co inacessível)
          // era reportado como "E-mail ou senha incorretos." — o usuário tentava
          // de novo achando que a senha estava errada (bug.md B6/#115).
          // status ausente/0 = o fetch nem completou; rede caída NUNCA pode ser
          // reportada como credencial inválida.
          const msg = error.message || '';
          const isNetworkError = !error.status || error.status === 0 ||
            /failed to fetch|fetch failed|networkerror|load failed|err_name_not_resolved|timed? ?out/i.test(msg);
          const isCredentialError = !isNetworkError && (
            error.status === 400 || error.status === 401 ||
            /invalid.*login|invalid.*credential|email.*not.*confirm/i.test(msg));
          _loadFromLocalStorage();
          await _seedDefaultUsersLocal();
          if (isCredentialError) _hitRateLimit(emailClean, rate);
          return { ok:false, msg: isCredentialError
            ? 'E-mail ou senha incorretos.'
            : 'Sistema de autenticação temporariamente indisponível. Tente novamente em instantes.' };
        }

        let user = await _sbLoadUser(data.user.id);

        // Recuperação controlada: após autenticação bem-sucedida no Supabase Auth
        // para o superadmin seed conhecido, garante perfil canônico (ativo/superadmin)
        // em memória e tenta persistir. Isso evita lockout por public.users ausente,
        // bloqueado, pendente ou inconsistente (sem criar bypass de senha).
        if (emailClean === 'superadmin@adaspro.com.br') {
          _loadFromLocalStorage();
          await _seedDefaultUsersLocal();
          const seedSa = _users['superadmin'] || Object.values(_users).find(u => (u.email || '').toLowerCase() === emailClean);
          const canonicalSuperadmin = {
            ...(user || {}),
            ...(seedSa || {}),
            id: data.user.id,
            name: seedSa?.name || user?.name || 'AutoTech Service',
            email: emailClean,
            role: 'superadmin',
            status: 'active',
            permissions: CATEGORIES.map(c => c.id),
            plan: seedSa?.plan || user?.plan || 'premium',
            accessType: seedSa?.accessType || user?.accessType || 'full',
            accessExpires: null,
            boughtModules: Array.isArray(seedSa?.boughtModules) ? seedSa.boughtModules : (Array.isArray(user?.boughtModules) ? user.boughtModules : []),
            createdAt: user?.createdAt || seedSa?.createdAt || Date.now(),
            approvedAt: user?.approvedAt || seedSa?.approvedAt || Date.now(),
            approvedBy: user?.approvedBy || seedSa?.approvedBy || 'system',
          };
          delete canonicalSuperadmin.passwordHash;
          const needsRecoverySync = !user || user.status !== 'active' || user.role !== 'superadmin';
          if (needsRecoverySync) {
            const { error: upsertErr } = await _sb.from('users').upsert(canonicalSuperadmin);
            if (upsertErr) {
              console.warn('[AUTH] superadmin recovery upsert bloqueado (RLS?):', upsertErr.message);
            } else {
              console.info('[AUTH] superadmin profile recovered/synced in public.users');
            }
          }
          _users[data.user.id] = canonicalSuperadmin;
          user = canonicalSuperadmin;
        }

        // Supabase Auth aceitou mas public.users não tem registro —
        // tenta criar automaticamente.
        if (!user) {
          _loadFromLocalStorage();
          await _seedDefaultUsersLocal();

          // 1) Tenta sync de seed local (admin/superadmin/gestor)
          // SECURITY: só os E-MAILS hardcoded do seed staff são aceitos. O
          // espalhamento {...seedUser} vinha de QUALQUER linha do localStorage
          // (mesma origem, sem autenticação) — plantar {email:'meu@…',
          // role:'superadmin', status:'active'} e logar numa conta recém-criada
          // sem linha em public.users concedia sessão privilegiada em memória.
          // O ramo pending logo abaixo já tinha esse piso; o de seed, não.
          const seedUser = Object.values(_users).find(u => u.email.toLowerCase() === emailClean);
          let syncUser = null;

          if (seedUser && ['superadmin','admin','gestor'].includes(seedUser.role)
              && _SEED_STAFF_EMAILS.includes(emailClean)) {
            syncUser = { ...seedUser, id: data.user.id };
          }

          // 2) Tenta sync de registro pendente (membro — email confirmation ON)
          if (!syncUser) {
            const pendingRaw = localStorage.getItem('adaspro_pending_user');
            if (pendingRaw) {
              try {
                const pending = JSON.parse(pendingRaw);
                if (pending.email.toLowerCase() === emailClean) {
                  // SECURITY: o objeto de localStorage é controlado por quem
                  // tiver XSS (ou outra aba). Espalhar {...pending} permitia
                  // plantar role:'superadmin'/status:'active' e obter uma
                  // sessão privilegiada em memória (o RLS bloqueia a
                  // persistência, mas a sessão já era concedida).
                  // Whitelist: só campos de perfil, com os campos de
                  // PRIVILÉGIO forçados no piso da tabela.
                  syncUser = {
                    id: data.user.id,
                    name: String(pending.name || '').trim().substring(0, 120),
                    email: emailClean,
                    phone: pending.phone ? String(pending.phone).trim().substring(0, 20) : undefined,
                    role: 'membro',
                    status: 'pending',
                    plan: 'free',
                    permissions: [],
                    accessType: 'trial',
                    accessExpires: null,
                    boughtModules: [],
                  };
                  localStorage.removeItem('adaspro_pending_user');
                }
              } catch(_) {}
            }
          }

          if (syncUser) {
            delete syncUser.passwordHash; // nunca persiste hash local no Supabase
            const { error: upsertErr } = await _sb.from('users').upsert(syncUser);
            if (upsertErr) {
              console.warn('[AUTH] public.users upsert bloqueado (RLS?):', upsertErr.message);
            }
            _users[data.user.id] = syncUser;
            user = syncUser;
            console.info('[AUTH] public.users auto-sync para', emailClean, upsertErr ? '(somente memória)' : '(persistido)');
          }
        }

        if (!user) {
          await _sb.auth.signOut();
          _hitRateLimit(emailClean, rate);
          return { ok:false, msg:'Conta não encontrada. Contate o administrador.' };
        }

        if (user.status === 'pending') {
          await _sb.auth.signOut();
          return { ok:false, msg:'pending', user };
        }
        if (user.status === 'blocked') {
          await _sb.auth.signOut();
          return { ok:false, msg:'Sua conta foi bloqueada. Entre em contato com o suporte.' };
        }

        _clearRateLimit(emailClean);

        // Verificar se MFA é necessário (AAL2)
        try {
          const { data: aalData } = await _sb.auth.mfa.getAuthenticatorAssuranceLevel();
          if (aalData?.nextLevel === 'aal2' && aalData?.currentLevel !== 'aal2') {
            // Sessão parcial (aal1) — usuário precisa completar MFA
            _pendingMfaUser = user;
            _pendingMfaUid  = data.user.id;
            _pendingMfaTimestamp = Date.now();
            // Persiste uid + fingerprint no sessionStorage para mfa-verify.html recuperar após redirect
            try {
              sessionStorage.setItem('adaspro_mfa_uid', data.user.id);
              sessionStorage.setItem('adaspro_mfa_fp', _browserFingerprint());
            } catch(_) {}
            return { ok:false, msg:'mfa_required', role: user.role };
          }
        } catch(_) { /* MFA não configurado — continua normalmente */ }

        if (['admin','gestor','superadmin'].includes(user.role)) {
          await _sbLoadAll();
        } else {
          await _sbLoadMemberData(data.user.id);
        }

        const session = _buildSession(user, data.user.id, data.session.access_token, data.session.expires_at * 1000);
        _currentSession = session;
        // Persiste a sessão ADAS PRO (formato próprio) — o fallback offline
        // (init >15s ou Supabase inacessível) restaura a sessão real via
        // _readSessionCache() sem depender do formato do SDK (SB_SESSION_KEY).
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch(_) {}
        try { logActivity('login', { method: 'password', role: user.role, mfa: false, page: (typeof location !== 'undefined' ? location.pathname : '') }, session); } catch(_) {}
        return { ok:true, user, session };

      } catch(e) {
        console.warn('[AUTH] login error:', e.message);
        // Exceção lançada = o fetch nem completou (rede/DNS/CORS) ou o SDK
        // quebrou. Nunca é erro de credencial — não dizer "senha incorreta".
        const isNet = e instanceof TypeError ||
          /fetch|network|load failed|err_name_not_resolved|timed? ?out/i.test(e.message || '');
        if (!isNet) _hitRateLimit(emailClean, rate);
        return { ok:false, msg: isNet
          ? 'Não foi possível conectar ao servidor. Verifique sua conexão com a internet.'
          : 'Erro ao conectar. Tente novamente.' };
      }
    }

    return _localLogin(emailClean, passClean, rate);
  }

  async function _localLogin(emailClean, passClean, rate) {
    const user = Object.values(_users).find(u => u.email.toLowerCase() === emailClean);
    if (!user || !(await checkHash(passClean, user.passwordHash))) {
      _hitRateLimit(emailClean, rate);
      return { ok:false, msg:'E-mail ou senha incorretos.' };
    }
    _clearRateLimit(emailClean);
    if (user.status === 'pending') return { ok:false, msg:'pending', user };
    if (user.status === 'blocked') return { ok:false, msg:'Sua conta foi bloqueada. Entre em contato com o suporte.' };
    // SECURITY: Log when offline privileged auth is used
    if (['superadmin','admin','gestor'].includes(user.role)) {
      console.warn('[AUTH SECURITY] Offline privileged authentication used — ensure Supabase is accessible in production');
    }
    const session = _buildSession(user, user.id);
    _currentSession = session;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    try { logActivity('login', { method: 'local', role: user.role, page: (typeof location !== 'undefined' ? location.pathname : '') }, session); } catch(_) {}
    return { ok:true, user, session };
  }

  /* ════════════════════════════════════════════
     REGISTER
  ════════════════════════════════════════════ */

  /* Breach check (HIBP k-anonymity): envia só os 5 primeiros dígitos do
     SHA-1 da senha; nunca a senha em si. Fail-open (offline/erro → permite). */
  async function checkBreachedPassword(password) {
    try {
      if (typeof crypto === 'undefined' || !crypto.subtle) return { ok:true, breached:false, skip:true };
      const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password));
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('').toUpperCase();
      const prefix = hex.slice(0,5), suffix = hex.slice(5);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { headers:{'Add-Padding':'true'}, signal:ctrl.signal });
      clearTimeout(t);
      if (!res.ok) return { ok:true, breached:false, skip:true };
      const body = await res.text();
      const hit = body.split(/\r?\n/).map(l => l.trim()).find(l => l.toUpperCase().startsWith(suffix));
      return { ok:true, breached: !!hit, count: hit ? (parseInt(hit.split(':')[1],10) || 1) : 0, skip:false };
    } catch(_) { return { ok:true, breached:false, skip:true }; }
  }

  async function register(data) {
    const VALID_LEVELS = ['tecnico','oficina','autocenter','parabrisa','gestor','outro'];
    const nameSafe   = ((data.name||'').trim()).replace(/[<>"'&]/g,'');
    const emailClean = (data.email||'').toLowerCase().trim();
    const passClean  = (data.password||'').trim();
    const level      = VALID_LEVELS.includes(data.level) ? data.level : 'tecnico';

    if (!nameSafe||!emailClean||!passClean)      return { ok:false, msg:'Preencha todos os campos obrigatórios.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailClean)) return { ok:false, msg:'E-mail inválido.' };
    if (passClean.length < 8)                    return { ok:false, msg:'A senha deve ter no mínimo 8 caracteres.' };
    if (!/[A-Za-z]/.test(passClean))             return { ok:false, msg:'A senha deve conter ao menos uma letra.' };
    if (!/[0-9]/.test(passClean))                return { ok:false, msg:'A senha deve conter ao menos um número.' };
    if (nameSafe.length < 2)                     return { ok:false, msg:'Nome inválido.' };

    const breach = await checkBreachedPassword(passClean);
    if (breach.breached) return { ok:false, msg:'Esta senha aparece em vazamentos de dados conhecidos. Escolha outra senha.' };

    if (_mode === 'supabase' && _sb && !_demo) {
      try {
        const { data: authData, error: signUpError } = await _sb.auth.signUp({
          email: emailClean,
          password: passClean,
          options: { data: { name: nameSafe } },
        });

        if (signUpError) {
          if (signUpError.message.toLowerCase().includes('already registered')) return { ok:false, msg:'Se este e-mail não estiver cadastrado, você receberá uma confirmação em breve.' };
          return { ok:false, msg:'Erro ao cadastrar. Tente novamente.' };
        }

        const userId = authData.user.id;
        const user = {
          id: userId, name: nameSafe, email: emailClean,
          role: 'membro', status: 'pending', level,
          permissions: [], plan: 'free', accessType: 'trial',
          accessExpires: null, boughtModules: [],
          createdAt: Date.now(), approvedAt: null, approvedBy: null, downloads: [],
        };

        const { error: insertError } = await _sb.from('users').insert(user);

        if (insertError) {
          // Supabase com confirmação de e-mail ON: auth.uid() é null, RLS bloqueia insert.
          // Salva em localStorage para sync automático no primeiro login.
          console.info('[AUTH] insert bloqueado por RLS (sem sessão pós-signUp). Salvando para sync posterior.');
          try { localStorage.setItem('adaspro_pending_user', JSON.stringify(user)); } catch(_) {}
        } else {
          _users[userId] = user;
          // Insere notificação — só funciona se o insert foi bem-sucedido (sessão ativa)
          const notif = { id:'n_'+Date.now(), type:'new_user', userId, userName:nameSafe, message:`Novo cadastro aguardando aprovação: ${nameSafe}`, createdAt:Date.now(), read:false };
          _notifications.unshift(notif);
          await _sbInsertNotif(notif);
        }

        await _sb.auth.signOut();

        return { ok:true, msg:'Cadastro realizado! Aguarde aprovação do administrador.' };
      } catch(e) {
        console.warn('[AUTH] register error:', e.message);
        return { ok:false, msg:'Erro ao cadastrar. Tente novamente.' };
      }
    }

    return await _localRegister({ name:nameSafe, email:emailClean, password:passClean, level });
  }

  async function _localRegister({ name, email, password, level }) {
    if (Object.values(_users).find(u => u.email.toLowerCase() === email)) return { ok:false, msg:'Se este e-mail não estiver cadastrado, você receberá uma confirmação em breve.' };
    const id   = 'user_' + _secureToken().slice(0,12);
    const user = { id, name, email, passwordHash: await hashPassword(password), role:'membro', status:'pending', level:level||'tecnico', permissions:[], plan:'free', accessType:'trial', accessExpires:null, boughtModules:[], createdAt:Date.now(), approvedAt:null, approvedBy:null };
    _users[id] = user;
    _saveUsersLocal();
    addNotification({ type:'new_user', userId:id, userName:name, message:`Novo cadastro aguardando aprovação: ${name}` });
    return { ok:true, msg:'Cadastro realizado! Aguarde aprovação do administrador.' };
  }

  /* ════════════════════════════════════════════
     SESSÃO
  ════════════════════════════════════════════ */
  function getSession() {
    if (!_initPromise) console.warn('[AUTH] getSession() chamado antes de init() — sessão pode ser null incorretamente.');
    if (_currentSession) {
      if (Date.now() > _currentSession.expiresAt) { logout(); return null; }
      const u = _users[_currentSession.userId];
      if (u && u.status === 'blocked') { logout(); return null; }
      if (!_validateSessionRole(_currentSession)) { logout(); return null; }
      return _currentSession;
    }
    // Supabase configurado: evitar aceitar sessão do localStorage como fonte
    // autorizativa. Pré-boot: leitura não-destrutiva/best-effort para reduzir
    // race; autorização sensível deve aguardar init/validação server-side.
    if (_mode === 'supabase' || (_sbConfigured && !_demo)) {
      if (!_bootComplete) {
        const s = _readSessionCache(true);
        if (!s) return null;
        if (Date.now() > (s.expiresAt || 0)) return null;
        const u = _users[s.userId];
        if (u && u.status === 'blocked') return null;
        return s; // provisória, não autoritativa
      }
      return null;
    }
    // Pré-boot local: leitura não-destrutiva.
    const s = _readSessionCache(!_bootComplete);
    if (!s) return null;
    const u = _users[s.userId];
    if (u && u.status === 'blocked') { logout(); return null; }
    _currentSession = s;
    return s;
  }

  async function getSessionAsync() {
    try { if (_initPromise) await _initPromise; else await init(); } catch(_) {}
    return getSession();
  }

  async function requireAuthAsync(role) {
    try { if (_initPromise) await _initPromise; else await init(); } catch(_) {}
    return requireAuth(role);
  }

  function logout() {
    const _sessBeforeLogout = _currentSession || _readSessionCache(true);
    try { logActivity('logout', { page: (typeof location !== 'undefined' ? location.pathname : ''), reason: 'user' }, _sessBeforeLogout); } catch(_) {}
    _currentSession = null;
    _users = {}; _tickets = {}; _notifications = [];
    localStorage.removeItem('adaspro_demo');
    _clearSbBootstrapCache();
    _pendingMfaUser = null; _pendingMfaUid = null; _pendingMfaTimestamp = null;
    try { sessionStorage.removeItem('adaspro_mfa_uid'); sessionStorage.removeItem('adaspro_mfa_fp'); } catch(_) {}
    if (_mode === 'supabase' && _sb && !_demo) {
      _sb.auth.signOut().catch(() => {});
      // SDK limpa a própria chave (SB_SESSION_KEY); ADAS PRO também deve limpar a sua.
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  function requireAuth(role) {
    const s = getSession();
    if (!s) { window.location.href = 'login.html'; return null; }
    // Defesa em profundidade: role privilegiada com MFA pendente (aal1) nunca
    // opera o painel — redireciona para mfa-verify.html assim que confirmado.
    if (!_demo && _mode === 'supabase' && ['admin','gestor','superadmin'].includes(s.role)) {
      // (a) Checagem SÍNCRONA: o fator TOTP pode ter sido enrolado DURANTE a
      // sessão (nextLevel vira aal2) ou o pendente veio do fluxo de login.
      // Sem isto, a checagem (b) assíncrona dispara o redirect mas JÁ devolve
      // a sessão — a página inteira roda com aal1 até o redirect acontecer.
      let _pending = !!_pendingMfaUid;
      try { _pending = _pending || !!sessionStorage.getItem('adaspro_mfa_uid'); } catch(_) {}
      if (_pending) { window.location.href = 'mfa-verify.html'; return null; }
      try {
        const _aal = _sb?.auth?.mfa?.getAuthenticatorAssuranceLevel;
        if (_aal) _aal().then(({ data: d } = {}) => {
          if (d && d.nextLevel === 'aal2' && d.currentLevel !== 'aal2') {
            _pendingMfaTimestamp = Date.now();
            try { sessionStorage.setItem('adaspro_mfa_uid', s.userId); sessionStorage.setItem('adaspro_mfa_fp', _browserFingerprint()); } catch(_) {}
            window.location.href = 'mfa-verify.html';
          }
        });
      } catch(_) {}
    }
    if (role && !hasRole(s.role, role)) { window.location.href = 'login.html'; return null; }
    return s;
  }

  function hasRole(userRole, req) {
    if (!userRole) return false;
    const h = { superadmin:4, admin:3, gestor:2, membro:1 };
    return (h[userRole]||0) >= (h[req]||0);
  }

  /* ════════════════════════════════════════════
     DEMO MODE (sempre local, apenas ambientes explicitamente habilitados)
  ════════════════════════════════════════════ */
  async function enterDemoMode(role) {
    const demoEnabled = (typeof SUPABASE_CONFIG !== 'undefined' && SUPABASE_CONFIG.demoEnabled === true);
    if (!demoEnabled) {
      return { ok:false, msg:'Modo demo indisponível neste ambiente.' };
    }
    _demo  = true;
    _mode  = 'local';
    // Carrega cache local para evitar PBKDF2 caro em cada entrada no demo.
    // Os seeds têm fast-path e só re-hasham se dados estiverem ausentes/corrompidos.
    _loadFromLocalStorage();
    await _seedDefaultUsersLocal();
    await seedDemoData();
    const email = role === 'admin' ? 'admin@adaspro.com.br' : 'fernanda@autocenter.com';
    const pass  = role === 'admin' ? _DEMO_AD_PASS          : 'Demo@123';
    _clearRateLimit(email); // garante que tentativas anteriores não bloqueiem o demo
    const result = await _localLogin(email, pass, _checkRateLimit(email));
    if (result.ok) localStorage.setItem('adaspro_demo', '1');
    return result;
  }

  /* ════════════════════════════════════════════
     SEED DEMO DATA
  ════════════════════════════════════════════ */
  async function seedDemoData() {
    const demoUserIds = ['demo_pending','demo_pending2','demo_pro','demo_modulo','demo_premium'];
    const demoTicketIds = ['demo_tkt_1','demo_tkt_2','demo_tkt_3'];
    const hasAll = demoUserIds.every(id => _users[id]) && demoTicketIds.every(id => _tickets[id]) && _notifications.some(n => n.id === 'demo_n1');
    if (hasAll) return; // fast path: already seeded

    const now = Date.now();
    const needsHash = demoUserIds.some(id => !_users[id]);
    const demoHash = needsHash ? await hashPassword('Demo@123') : null;
    let dirtyUsers = false, dirtyTickets = false, dirtyNotifs = false;

    if (!_users['demo_pending'])  { _users['demo_pending']  = { id:'demo_pending', name:'Carlos Eduardo Silva',email:'carlos.silva@oficina.com.br',passwordHash:demoHash,role:'membro',status:'pending',level:'tecnico',permissions:[],plan:'free',accessType:'trial',accessExpires:null,boughtModules:[],createdAt:now-3600000,approvedAt:null,approvedBy:null }; dirtyUsers = true; }
    if (!_users['demo_pending2']) { _users['demo_pending2'] = { id:'demo_pending2',name:'André Luiz Costa',    email:'andre.costa@multimarcas.com.br',passwordHash:demoHash,role:'membro',status:'pending',level:'autocenter',permissions:[],plan:'free',accessType:'trial',accessExpires:null,boughtModules:[],createdAt:now-900000,approvedAt:null,approvedBy:null }; dirtyUsers = true; }
    if (!_users['demo_pro'])      { _users['demo_pro']      = { id:'demo_pro',     name:'Fernanda Oliveira',   email:'fernanda@autocenter.com',passwordHash:demoHash,role:'membro',status:'active',level:'autocenter',permissions:['honda','toyota','nissan'],plan:'pro',accessType:'subscription',accessExpires:null,boughtModules:[],createdAt:now-86400000*5,approvedAt:now-86400000*4,approvedBy:'admin' }; dirtyUsers = true; }
    if (!_users['demo_modulo'])   { _users['demo_modulo']   = { id:'demo_modulo',  name:'Roberto Mendes',      email:'roberto@parabrisa.com',passwordHash:demoHash,role:'membro',status:'active',level:'parabrisa',permissions:['toyota'],plan:'modulo',accessType:'subscription',accessExpires:null,boughtModules:['toyota'],createdAt:now-86400000*10,approvedAt:now-86400000*9,approvedBy:'admin' }; dirtyUsers = true; }
    if (!_users['demo_premium'])  { _users['demo_premium']  = { id:'demo_premium', name:'Marcelo Teixeira',    email:'marcelo@premiumauto.com.br',passwordHash:demoHash,role:'membro',status:'active',level:'gestor',permissions:CATEGORIES.map(c=>c.id),plan:'premium',accessType:'subscription',accessExpires:null,boughtModules:[],createdAt:now-86400000*30,approvedAt:now-86400000*29,approvedBy:'admin' }; dirtyUsers = true; }

    const tkt1='demo_tkt_1';
    if (!_tickets[tkt1]) { _tickets[tkt1] = { id:tkt1,userId:'demo_pro',userName:'Fernanda Oliveira',userEmail:'fernanda@autocenter.com',title:'Calibração AVM 360° Toyota RAV4 2022 — câmera traseira descalibrada',category:'duvida-tecnica',priority:'high',status:'in-progress',messages:[{id:'msg_d1',authorId:'demo_pro',authorName:'Fernanda Oliveira',role:'member',message:'Olá! Estou com dificuldade na calibração da câmera traseira do Toyota RAV4 2022. Após troca de para-choque, o sistema AVM 360° continua apresentando linhas desalinhadas. Já tentei o procedimento pelo scanner mas sem sucesso. O erro exibido é C1A87.',createdAt:now-7200000},{id:'msg_d2',authorId:'admin',authorName:'Administrador ADAS PRO',role:'admin',message:'Olá Fernanda! Para o RAV4 2022, o target correto é o Toyota AVM de 180°. Certifique-se que o piso está perfeitamente nivelado (tolerância ±2mm) e que os 4 targets estão posicionados a exatamente 1,5m dos centros das rodas. O erro C1A87 indica desalinhamento lateral — verifique se o target traseiro não está rotacionado. Qual scanner está utilizando?',createdAt:now-5400000},{id:'msg_d3',authorId:'demo_pro',authorName:'Fernanda Oliveira',role:'member',message:'Estou usando o Autel MaxiSys Ultra. Vou verificar novamente o posicionamento dos targets com o nível e refazer o procedimento.',createdAt:now-3600000},{id:'msg_d4',authorId:'admin',authorName:'Administrador ADAS PRO',role:'admin',message:'Perfeito! Com o Autel, acesse: ADAS → Toyota → AVM → Camera Calibration → Rear. Confirme que o veículo está com pneus calibrados e sem carga no porta-malas. Aguardamos o resultado!',createdAt:now-1800000}],createdAt:now-7200000,updatedAt:now-1800000,resolvedAt:null }; dirtyTickets = true; }
    const tkt2='demo_tkt_2';
    if (!_tickets[tkt2]) { _tickets[tkt2] = { id:tkt2,userId:'demo_modulo',userName:'Roberto Mendes',userEmail:'roberto@parabrisa.com',title:'Solicitação de upgrade — Módulo Toyota para Plano Pro',category:'upgrade-plano',priority:'medium',status:'open',messages:[{id:'msg_d5',authorId:'demo_modulo',authorName:'Roberto Mendes',role:'member',message:'Olá, gostaria de fazer upgrade do meu plano atual (Módulo Toyota) para o Plano Pro, para ter acesso também a Honda e Nissan.',createdAt:now-1800000}],createdAt:now-1800000,updatedAt:now-1800000,resolvedAt:null }; dirtyTickets = true; }
    const tkt3='demo_tkt_3';
    if (!_tickets[tkt3]) { _tickets[tkt3] = { id:tkt3,userId:'demo_premium',userName:'Marcelo Teixeira',userEmail:'marcelo@premiumauto.com.br',title:'Audi Q7 2020 — LIDAR ACC com falha 00526 após troca de para-choque',category:'duvida-tecnica',priority:'urgent',status:'resolved',messages:[{id:'msg_d6',authorId:'demo_premium',authorName:'Marcelo Teixeira',role:'member',message:'Audi Q7 2020 com falha 00526 — ACC distance sensor front.',createdAt:now-10800000},{id:'msg_d7',authorId:'admin',authorName:'Administrador ADAS PRO',role:'admin',message:'Para o Q7 2020 o target é o VAS6430-12. Disponível na sua biblioteca.',createdAt:now-9000000},{id:'msg_d8',authorId:'demo_premium',authorName:'Marcelo Teixeira',role:'member',message:'Calibração concluída com sucesso! Muito obrigado!',createdAt:now-7200000}],createdAt:now-10800000,updatedAt:now-6000000,resolvedAt:now-6000000 }; dirtyTickets = true; }

    if (!_notifications.find(n => n.id === 'demo_n1')) {
      _notifications.unshift({ id:'demo_n3',type:'new_ticket',ticketId:tkt2,userId:'demo_modulo',userName:'Roberto Mendes',message:'Novo ticket: Solicitação de upgrade',createdAt:now-1800000,read:false });
      _notifications.unshift({ id:'demo_n2',type:'new_user',userId:'demo_pending2',userName:'André Luiz Costa',message:'Novo cadastro aguardando aprovação: André Luiz Costa',createdAt:now-900000,read:false });
      _notifications.unshift({ id:'demo_n1',type:'new_user',userId:'demo_pending',userName:'Carlos Eduardo Silva',message:'Novo cadastro aguardando aprovação: Carlos Eduardo Silva',createdAt:now-3600000,read:false });
      dirtyNotifs = true;
    }
    if (dirtyUsers) _saveUsersLocal();
    if (dirtyTickets) _saveTicketsLocal();
    if (dirtyNotifs) _saveNotifsLocal();
    if (dirtyUsers || dirtyTickets || dirtyNotifs) console.info('[AUTH] Dados demo carregados ✓');
  }

  /* ════════════════════════════════════════════
     API PÚBLICA — Usuários
  ════════════════════════════════════════════ */
  function getAllUsers()       { return Object.values(_users); }
  function getUserById(id)    { return _users[id] || null; }
  function getUserByEmail(em) { return Object.values(_users).find(u => u.email.toLowerCase() === em.toLowerCase()) || null; }

  async function _sbDirectUpdate(table, id, updates) {
    const session = getSession();
    // Fallback direto (coberto por RLS) só após a 2ª etapa de MFA — paridade com callEdgeFunction.
    // Sem isto, staff com MFA pendente (aal1) escreveria via tabela contornando o gate aal2.
    if (session && ['admin','gestor','superadmin'].includes(session.role)) {
      try {
        const { data } = await _sb.auth.mfa.getAuthenticatorAssuranceLevel();
        if (data?.nextLevel === 'aal2' && data?.currentLevel !== 'aal2') {
          console.error('[AUTH] _sbDirectUpdate bloqueado: MFA pendente (aal1).');
          return false;
        }
      } catch(_) {}
    }
    console.info('[AUTH] _sbDirectUpdate:', { table, id, actor: session?.userId, fields: Object.keys(updates) });
    const { error } = await _sb.from(table).update(updates).eq('id', id);
    if (error) { console.error('[AUTH] _sbDirectUpdate FAILED:', { table, id, msg: error.message }); return false; }
    return true;
  }

  async function approveUser(userId, approverId) {
    if (_mode === 'supabase' && _sb && !_demo) {
      const updates = { status:'active', approvedAt:Date.now(), approvedBy:approverId };
      const r = await callEdgeFunction('approve-user', { action:'approve', targetId:userId });
      if (!r.ok) { console.error('[AUTH] approveUser Edge Function falhou:', r.msg); return false; }
      if (_users[userId]) Object.assign(_users[userId], updates);
      await logAudit('approve_user', userId, { approvedBy: approverId });
      return true;
    }
    if (!_users[userId]) return false;
    _users[userId].status='active'; _users[userId].approvedAt=Date.now(); _users[userId].approvedBy=approverId;
    if (!(_users[userId].permissions||[]).length) { const s=getSettings(); _users[userId].permissions=s.plans[0]?.defaultCategories||['honda','toyota']; }
    _sbUpsertUser(_users[userId]); await logAudit('approve_user', userId, { approvedBy: approverId }); return true;
  }

  async function blockUser(id) {
    if (_mode === 'supabase' && _sb && !_demo) {
      const r = await callEdgeFunction('approve-user', { action:'block', targetId:id });
      if (!r.ok) { console.error('[AUTH] blockUser Edge Function falhou:', r.msg); return false; }
      if (_users[id]) _users[id].status='blocked';
      await logAudit('block_user', id);
      return true;
    }
    if (!_users[id]) return false;
    _users[id].status='blocked'; _sbUpsertUser(_users[id]); await logAudit('block_user', id); return true;
  }

  async function unblockUser(id) {
    if (_mode === 'supabase' && _sb && !_demo) {
      const r = await callEdgeFunction('approve-user', { action:'unblock', targetId:id });
      if (!r.ok) { console.error('[AUTH] unblockUser Edge Function falhou:', r.msg); return false; }
      if (_users[id]) _users[id].status='active';
      await logAudit('unblock_user', id);
      return true;
    }
    if (!_users[id]) return false;
    _users[id].status='active'; _sbUpsertUser(_users[id]); await logAudit('unblock_user', id); return true;
  }

  async function updateUserPermissions(id, perms) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'gestor')) return false;
    if (session.userId === id) return false;
    if (hasRole(_users[id]?.role || 'membro', session.role)) return false;
    if (_mode === 'supabase' && _sb && !_demo) {
      const r = await callEdgeFunction('approve-user', { action:'update', targetId:id, updates:{ permissions:perms } });
      if (!r.ok) {
        // Fallback apenas para falhas prováveis de transporte/infra da edge function.
        // Erros de negócio/validação/autorização devem ser propagados (não mascarar).
        const msg = String(r.msg || '').toLowerCase();
        const likelyTransport = /failed to (send|fetch)|network|load failed|cors|fetch failed|timeout|timed?\s*out|edge function|functionsfetcherror|502|503|504/.test(msg);
        if (!likelyTransport) {
          console.error('[AUTH] updateUserPermissions Edge Function falhou:', r.msg);
          return false;
        }
        const ok = await _sbDirectUpdate('users', id, { permissions:perms });
        if (!ok) return false;
      }
      if (_users[id]) _users[id].permissions=perms;
      await logAudit('update_permissions', id, { permissions: perms });
      return true;
    }
    if (!_users[id]) return false;
    _users[id].permissions=perms; _sbUpsertUser(_users[id]); await logAudit('update_permissions', id, { permissions: perms }); return true;
  }

  async function updateUserRole(id, role) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'admin')) return false;
    if (session.userId === id) return false;
    if (!_users[id]) return false;
    if (hasRole(role, _users[session.userId]?.role || session.role)) return false;
    if (_mode === 'supabase' && _sb && !_demo) {
      const r = await callEdgeFunction('approve-user', { action:'update', targetId:id, updates:{ role } });
      if (!r.ok) { console.error('[AUTH] updateUserRole Edge Function falhou:', r.msg); return false; }
    }
    _users[id].role=role; _sbUpsertUser(_users[id]); await logAudit('update_role', id, { role }); return true;
  }

  function _isAccessExpired(user) {
    return user.accessExpires != null && Date.now() > new Date(user.accessExpires).getTime();
  }

  async function setAccessExpiry(userId, expiresAt) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'gestor')) return false;
    if (session.userId === userId) return false;
    if (hasRole(_users[userId]?.role || 'membro', session.role)) return false;
    const val = expiresAt || null;
    if (_mode === 'supabase' && _sb && !_demo) {
      const r = await callEdgeFunction('approve-user', { action:'update', targetId:userId, updates:{ accessExpires: val } });
      if (!r.ok) {
        const msg = String(r.msg || '').toLowerCase();
        const likelyTransport = /failed to (send|fetch)|network|load failed|cors|fetch failed|timeout|timed?\s*out|edge function|functionsfetcherror|502|503|504/.test(msg);
        if (!likelyTransport) {
          console.error('[AUTH] setAccessExpiry Edge Function falhou:', r.msg);
          return false;
        }
        const ok = await _sbDirectUpdate('users', userId, { accessExpires: val });
        if (!ok) return false;
      }
      if (_users[userId]) _users[userId].accessExpires = val;
      await logAudit('set_access_expiry', userId, { accessExpires: val });
      return true;
    }
    if (!_users[userId]) return false;
    _users[userId].accessExpires = val; _sbUpsertUser(_users[userId]); await logAudit('set_access_expiry', userId, { accessExpires: val }); return true;
  }

  async function deleteUser(id) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'admin')) return false;
    if (!_users[id] || _users[id].role==='admin' || _users[id].role==='superadmin') return false;
    if (session.userId === id) return false;
    if (_mode === 'supabase' && _sb && !_demo) {
      const r = await callEdgeFunction('approve-user', { action:'delete', targetId:id });
      if (!r.ok) { console.error('[AUTH] deleteUser:', r.msg); return false; }
      await logAudit('delete_user', id, { email: _users[id]?.email });
    } else {
      _sbDeleteUser(id);
      await logAudit('delete_user', id, { email: _users[id]?.email });
    }
    delete _users[id]; return true;
  }

  /* Cria usuário diretamente com role/status/permissions (uso exclusivo do superadmin) */
  async function createUserDirect(data) {
    const { name, email, password, role = 'membro', status = 'active', permissions = [], plan = 'free', level = 'tecnico' } = data;
    if (!name || !email || !password) return { ok:false, msg:'Nome, e-mail e senha são obrigatórios.' };
    if (password.length < 8) return { ok:false, msg:'A senha deve ter no mínimo 8 caracteres.' };
    const VALID_ROLES = ['superadmin','admin','gestor','membro'];
    const safeRole = VALID_ROLES.includes(role) ? role : 'membro';

    if (data.checkBreach !== false) {
      const breach = await checkBreachedPassword(password);
      if (breach.breached) return { ok:false, msg:'Esta senha aparece em vazamentos de dados conhecidos. Escolha outra senha.' };
    }

    if (_mode === 'supabase' && _sb && !_demo) {
      try {
        // Cria no Supabase Auth via Admin API (requer service_role — usa Edge Function)
        const r = await callEdgeFunction('approve-user', {
          action: 'create',
          email: email.trim().toLowerCase(),
          password,
          name,
          role: safeRole,
          status,
          permissions,
          plan,
          level,
        });
        if (!r.ok) return { ok:false, msg: r.msg || 'Erro ao criar usuário no Supabase.' };
        await logAudit('create_user_direct', r.data?.userId || email, { name, email, role: safeRole });
        await _sbLoadAll();
        return { ok:true };
      } catch(e) { return { ok:false, msg: e.message }; }
    }

    // Modo local
    const emailLc = email.trim().toLowerCase();
    if (Object.values(_users).find(u => u.email === emailLc)) return { ok:false, msg:'E-mail já cadastrado.' };
    const id = 'usr_' + _secureToken().slice(0, 12);
    _users[id] = {
      id, name: name.trim(), email: emailLc,
      passwordHash: await hashPassword(password),
      role: safeRole, status, permissions, plan, level,
      accessType: plan === 'free' ? 'trial' : 'subscription',
      accessExpires: null, boughtModules: [],
      createdAt: Date.now(), approvedAt: Date.now(), approvedBy: getSession()?.userId || 'superadmin',
    };
    _saveUsersLocal();
    await logAudit('create_user_direct', id, { name: name.trim(), email: emailLc, role: safeRole });
    return { ok:true };
  }

  async function applyPlanToUser(userId, planId) {
    const s=getSettings(); const plan=s.plans.find(p=>p.id===planId);
    if(!plan) return false;
    return updateUserPermissions(userId, plan.defaultCategories);
  }
  function getPendingCount() { return getAllUsers().filter(u => u.status==='pending').length; }

  /* ─── Conteúdo (localStorage — estático) ─── */
  function getContent()   { const r=localStorage.getItem(CONTENT_KEY); return r?JSON.parse(r):[...DEFAULT_CONTENT]; }
  function saveContent(c) { localStorage.setItem(CONTENT_KEY, JSON.stringify(c)); }
  function _modulePolicy(catId) {
    const s = getSettings();
    const m = (s && s.moduleAccess && s.moduleAccess[catId]) || {};
    return { enabled: m.enabled !== false, minLevel: m.minLevel || 1 };
  }
  function getContentForUser(userId) {
    const u = _users[userId]; if (!u) return [];
    const c = getContent();
    if (u.role==='superadmin'||u.role==='admin'||u.role==='gestor') return c;
    const l = getUserAccessLevel(userId);
    return c
      .filter(item => _modulePolicy(item.cat).enabled)
      .map(item => ({ ...item, locked: !(u.permissions||[]).includes(item.cat) || l < _modulePolicy(item.cat).minLevel }));
  }
  function addContent(item)        { const c=getContent(); const id='cnt_'+Date.now().toString(36); c.push({icon:'📄',...item,id}); saveContent(c); return id; }
  function editContent(id, updates){ const c=getContent(); const i=c.findIndex(x=>x.id===id); if(i<0)return false; c[i]={...c[i],...updates}; saveContent(c); return true; }
  function deleteContent(id)       { saveContent(getContent().filter(c=>c.id!==id)); return true; }
  function revokeAllPermissionsForCategory(catId) {
    if (!catId) return { ok:false, count:0 };
    let count = 0;
    Object.values(_users).forEach(u => {
      if (!u.permissions) return;
      const idx = u.permissions.indexOf(catId);
      if (idx >= 0) { u.permissions.splice(idx, 1); count++; _sbUpsertUser(u); }
    });
    _saveUsersLocal();
    return { ok:true, count };
  }

  /* ─── Artigos Editoriais ─── */
  function _getItems(key)       { try { const r=localStorage.getItem(key); return r?JSON.parse(r):[]; } catch { return []; } }
  function _saveItems(key,list) { localStorage.setItem(key, JSON.stringify(list)); }

  function getArticles(filters = {}) {
    let items = _getItems(ARTICLES_KEY);
    if (filters.status)   items = items.filter(a => a.status === filters.status);
    if (filters.cat)      items = items.filter(a => a.cat    === filters.cat);
    if (filters.authorId) items = items.filter(a => a.authorId === filters.authorId);
    return items.sort((a,b) => b.updatedAt - a.updatedAt);
  }
  function getArticleById(id) { return _getItems(ARTICLES_KEY).find(a => a.id === id) || null; }
  function addArticle(item) {
    const sess = getSession();
    const id = 'art_' + Date.now().toString(36);
    const article = {
      icon:'📝', accessLevel:1, tags:[], cat:'',
      ...item,
      id, type:'article',
      author: item.author || sess?.name || 'Admin',
      authorId: item.authorId || sess?.userId || '',
      status: item.status || 'draft',
      publishedAt: null,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    const list = _getItems(ARTICLES_KEY); list.unshift(article); _saveItems(ARTICLES_KEY, list);
    return id;
  }
  function editArticle(id, updates) {
    const list = _getItems(ARTICLES_KEY); const i = list.findIndex(a => a.id === id);
    if (i < 0) return false;
    list[i] = { ...list[i], ...updates, updatedAt: Date.now() };
    _saveItems(ARTICLES_KEY, list); return true;
  }
  function publishArticle(id) { return editArticle(id, { status:'published', publishedAt: Date.now() }); }
  function archiveArticle(id) { return editArticle(id, { status:'archived' }); }
  function deleteArticle(id) {
    const item = getArticleById(id);
    if (item && item.status !== 'archived') return false; // deve arquivar antes
    _saveItems(ARTICLES_KEY, _getItems(ARTICLES_KEY).filter(a => a.id !== id)); return true;
  }

  /* ─── Boletins Técnicos ─── */

  /* Modelo de referência da plataforma. Preenche as 17 seções que o modal do
     membro (_renderBulletin, membros.html) sabe renderizar — identificação
     técnica, resumo, veículos, sistemas, sintomas/DTCs, causa raiz, critérios
     de aplicação, pré-requisitos/segurança, ferramentas, specs, procedimento
     com checklist, aprovação, solução de problemas, serviço/garantia,
     referências e anexos.

     IMPORTANTE: os valores numéricos (datum do alvo, aperto, tolerâncias) são
     REFERÊNCIA TÍPICA do setor, não do fabricante. O campo `referenceDocs`
     e o corpo do boletim mandam confirmar no manual de serviço do modelo —
     usar número de fabricante em campo operacional é risco de serviço errado. */
  const DEFAULT_BULLETINS = [
    {
      id: 'blt_seed_cam_frontal_parabrisa',
      bulletinNumber: 'BT-2026-001',
      type: 'procedimento',
      status: 'published',
      title: 'Recalibração da câmera frontal de ADAS após substituição do para-brisa',
      summary: 'A câmera frontal é montada no para-brisa. Ao trocar o vidro, o eixo óptico perde a referência de fábrica e o módulo desativa AEB, ACC e Lane Keeping. Este procedimento restabelece a mira por calibração estática com alvo, seguida da conferência dinâmica em rodovia — da inspeção do suporte da câmera até a validação final sem DTCs.',
      classification: 'ADAS-CAL-001',
      reference: 'TBB-FRT-014',
      revision: 'A',
      supersedes: '',
      severity: 'critical',
      layout: 'technical',
      icon: '📋',
      accessLevel: 1,
      author: 'Equipe Técnica ADAS PRO',
      authorId: '',
      tags: ['calibração', 'câmera frontal', 'para-brisa', 'aeb', 'acc', 'lkas', 'honda', 'toyota', 'nissan'],
      brands: ['honda', 'toyota', 'nissan', 'subaru', 'hyundai'],
      cat: '',

      appliedVehicles: [
        '2022-2025 Civic (FE1/FE3) — câmera frontal Honda Sensing',
        '2023-2025 CR-V (RE5) — câmera frontal Honda Sensing',
        '2022-2024 Corolla Cross (E20) — Toyota Safety Sense 3.0',
        '2023-2025 Kicks (P15) — Nissan ProPILOT Assist',
        '2022-2024 Tucson (NX4) — Hyundai Smart Cruise',
      ],
      appliedSystems: [
        'Câmera frontal de ADAS (Front View Camera Module)',
        'AEB / Pre-Collision Mitigation',
        'ACC — Controle de cruzeiro adaptativo',
        'LKAS / LDW — Assistência e aviso de saída de faixa',
        'TSR — Reconhecimento de sinalização',
        'HW — Highway Assist',
      ],
      component: 'ADAS CAMERA — Front View Camera Module (FCCM)',
      dtcs: ['C1B00', 'C1B03', 'C1B07', 'C1B12'],

      vehicleTable: [
        { model: 'Civic Touring',    year: '2023', engine: '2.0L turbo',   chassis: 'FE3' },
        { model: 'CR-V',             year: '2024', engine: '1.5L turbo',   chassis: 'RE5' },
        { model: 'Corolla Cross',    year: '2023', engine: '2.0L hybrid',  chassis: 'E20' },
        { model: 'Kicks',            year: '2024', engine: '1.6L',         chassis: 'P15' },
        { model: 'Tucson',           year: '2023', engine: '1.6L T-GDi',   chassis: 'NX4' },
      ],

      reportedSymptoms: [
        'Luz de aviso "Assistência à direção não disponível" ou "ADAS indisponível" acesa no painel logo após a troca do para-brisa',
        'AEB e ACC desativados; o Cruise Adaptativo deixa de ser selecionável no painel de instrumentos',
        'LDW e LKAS desligados automaticamente com aviso sonoro ao ultrapassar a faixa',
        'Folga visível entre o módulo da câmera e o suporte após a remoção do vidro',
        'Câmera desalinhada na inspeção visual, com trincheira de ar no para-brisa novo na faixa da câmera',
      ],
      rootCause: 'O módulo da câmera frontal é afixado ao para-brisa por um bracketê que transmite a referência óptica de fábrica. A remoção e a reinstalação do vidro deslocam esse eixo — tipicamente entre 0,5° e 1,5° em arfagem ou guinada, valores suficientes para que o módulo identifique horizonte e geometria de faixa fora da janela de tolerância. O ECU então declara o eixo fora de faixa e desabilita todo o conjunto, mesmo com o módulo e a câmera eletricamente perfeitos. O mesmo sintoma aparece quando o bracketê é substituído, fora de assento, ou quando a calibração estática é concluída sem a conferência dinâmica. O ponto central: trocar o para-brisa em veículo com ADAS é, por si só, um serviço incompleto — a mira não se recupera sozinha.',

      applicability: [
        'Para-brisa substituído — e não apenas reparado por injeção de resina na faixa da câmera',
        'Suporte/bracketê da câmera frontal substituído, danificado ou removido durante a troca de vidro',
        'Colisão na região do para-brisa com remoção do vidro, mesmo sem troca do módulo',
        'Calibração estática realizada sem a conferência dinâmica em rodovia',
        'Ocorrência de C1B03 ou C1B07 sem que a câmera tenha sido fisicamente removida (indica calibração anterior fora de tolerância)',
        'Veículo recebido de outra oficina com ADAS inoperante e sem registro de calibração no histórico',
      ],
      symptomAction: [
        { symptom: 'Aviso de ADAS indisponível após troca de para-brisa', cause: 'Eixo óptico da câmera fora da tolerância de fábrica', action: 'Executar calibração estática no datum prescrito e, em seguida, a dinâmica' },
        { symptom: 'AEB inativo enquanto os demais sistemas respondem', cause: 'Estática concluída, dinâmica não executada', action: 'Executar a conferência dinâmica e limpar a memória de calibração do módulo' },
        { symptom: 'C1B12 (falha interna) persiste após refazer a calibração', cause: 'Módulo com defeito interno, conector oxidado ou alimentação fora de faixa', action: 'Verificar conector, alimentação e integridade do módulo antes de substituir' },
        { symptom: 'Alinhamento visual da câmera fora do lugar após a troca', cause: 'Bracketê fora de assento ou colado fora da marca de referência', action: 'Reposicionar o módulo na marca antes de calibrar — calibração não corrige bracketê deformado' },
        { symptom: 'Rotina não conclui após 3 tentativas', cause: 'Piso irregular ou pressão de pneu fora da especificação', action: 'Nivelar o veículo e ajustar a pressão antes de repetir' },
      ],

      calibrationType: 'Estática e dinâmica',
      preconditions: [
        'Piso plano, nivelado, com iluminação uniforme e sem reflexo direto no alvo',
        'Pneus na pressão da etiqueta do veículo e sem carga desnecessária (tanque cheio, sem bagagem)',
        'Volante centralizado sem marcas de desvio, marcha em P, freio de estacionamento aplicado e motor em marcha lenta',
        'Nenhuma DTC ativa no módulo ADAS antes de iniciar a calibração',
        'Altura de marcha (ride height) conferida e dentro da tolerância do modelo',
        'Bracketê e módulo sem folga; para-brisa novo sem trincheira de ar na faixa óptica',
        'Módulo termicamente estabilizado — não calibrar logo após trabalho térmico na capô',
      ],
      requiredTools: [
        'Alvo de calibração da câmera frontal específico do modelo (tabela ou photomodel)',
        'Nivelador a laser ou nível de precisão para o alvo',
        'Scanner de diagnóstico com a rotina de calibração ADAS do modelo',
        'Trena a laser ou fita métrica de precisão para medir o datum',
        'Chave de torque calibrada para o aperto do bracketê da câmera',
        'Pano de microfibra e produto de limpeza de óptica homologado',
      ],
      specsTable: [
        { param: 'Distância do alvo ao eixo dianteiro', value: 'Referência 800 mm', note: 'Medir do centro do eixo dianteiro ao plano do alvo — confirmar o datum no manual do modelo' },
        { param: 'Altura do alvo', value: 'Conforme manual do modelo', note: 'Alvo na altura especificada para o eixo óptico da câmera' },
        { param: 'Nivelamento do alvo', value: 'Tolerância ±0,5°', note: 'Conferir com nivelador antes de iniciar a rotina' },
        { param: 'Paralelismo veículo/alvo', value: 'Tolerância ±0,5°', note: 'Veículo posicionado paralelamente ao plano do alvo' },
        { param: 'Pressão dos pneus', value: 'Etiqueta do veículo', note: 'Conferir antes de posicionar sobre o alvo' },
        { param: 'Aperto do bracketê da câmera', value: 'Referência 2,5 N·m', note: 'Chave calibrada; rosca direita — confirmar valor no manual' },
      ],
      steps: [
        'Conectar o scanner e registrar as DTCs existentes. Se houver DTC ativa no módulo ADAS, resolver antes de iniciar a calibração.',
        'Remover a trincheira de ar da faixa da câmera e conferir o selo do para-brisa novo. Trincheira na área ótica invalida a calibração.',
        'Inspecionar o bracketê da câmera: assentado até o batente, parafusos sem folga, sem sinal de colisão e sem cola fora da marca de referência.',
        'Conferir a pressão dos pneus conforme a etiqueta e verificar o nivelamento do veículo no piso.',
        'Posicionar o veículo sobre o alvo conforme o datum prescrito: distância do alvo ao centro do eixo dianteiro e altura do alvo, ambos conforme o manual do modelo.',
        'Nivelar o alvo com precisão e alinhar o veículo paralelamente ao plano do alvo.',
        'Centralizar o volante, selecionar a marcha P e aplicar o freio de estacionamento.',
        'No scanner, entrar na rotina de calibração da câmera frontal e executar a leitura do alvo.',
        'Aguardar a conclusão da gravação. Não interromper a rotina nem desligar a ignição durante a escrita.',
        'Limpar a memória de calibração do módulo ADAS e confirmar a ausência de DTCs da família C1Bxx.',
        'Se a rotina exigir, executar a calibração dinâmica em rodovia livre, na velocidade e trajetória indicadas pelo manual, até a integração ser concluída.',
        'Executar o teste de validação em via urbana e highway: confirmar que o Lane Keeping acompanha a faixa sem correção excessiva e que o AEB reconhece alvo em ensaio controlado.',
        'Registrar no histórico do veículo: datum utilizado, resultado da estática, conclusão da dinâmica e ausência de DTCs.',
      ],
      safetyNotes: [
        'A ADAS fica inoperante durante todo o processo. Não entregar o veículo ao cliente antes do teste de validação concluído.',
        'O ensaio de AEB exige área fechada, alvo remoto e condutor treinado. Nunca executar em via pública.',
        'Desativar ACC e Lane Keeping durante o trajeto até a conclusão da calibração dinâmica.',
        'Usar EPI e apoiar o veículo no elevador com trava de segurança em qualquer desmontagem do cowl ou da base da câmera.',
        'Não apontar luz de calibração intensa na óptica por período prolongado — o módulo monitora temperatura e luz ambiente.',
      ],

      passCriteria: [
        'Calibração estática concluída dentro da tolerância, sem exceder o número de tentativas',
        'Dinâmica concluída e integrada, sem DTC ativa no módulo',
        'Lane Keeping acompanha a faixa sem correção excessiva nem saída involuntária',
        'AEB e ACC selecionáveis no painel, sem mensagem de indisponibilidade',
        'Nenhum código da família C1Bxx memorizado após o teste de validação',
        'Câmera sem trincheira de ar e bracketê sem folga',
      ],
      failureActions: [
        'Se o eixo permanecer fora de tolerância: confirmar datum, nivelamento do alvo e nivelamento do veículo, e repetir uma única vez',
        'Se persistir na segunda tentativa: verificar deformação do bracketê e a posição do módulo na marca de referência',
        'Se C1B12 persistir: verificar conector, alimentação e integridade do módulo antes de decidir a substituição',
        'Se a dinâmica não concluir: repetir a estática e garantir rota de integração aprovada e pista livre',
        'Nunca entregar o veículo com ADAS inoperante e sem registro da causa na ordem de serviço',
      ],
      referenceDocs: [
        'Manual de serviço do modelo — seção ADAS: calibração da câmera frontal (fonte autoritativa do datum e das tolerâncias)',
        'Manual do operador da ferramenta de diagnóstico — rotina de calibração ADAS',
        'Comunicado do fabricante exigindo recalibração após substituição do para-brisa',
        'Biblioteca técnica ADAS PRO — material de calibração por marca e modelo',
      ],
      attachments: [
        'Biblioteca técnica ADAS PRO — PDF de calibração da câmera frontal da marca e modelo correspondente',
      ],

      labor: {
        code: '41-28-00',
        time: '1,5 h',
        note: 'Inclui inspeção do bracketê, calibração estática, dinâmica e teste de validação em via.',
      },
      warranty: 'Garantia de fabricante aplicável quando a desativação do ADAS decorrer de colisão coberta ou de peça defeituosa. Documentar a calibração no histórico do veículo: sem registro, a garantia do sistema tende a ser negada por serviço não executado.',

      content: `<h3>Por que a troca de para-brisa derruba o ADAS</h3>
<p>A câmera frontal não é um acessório solto: ela é fixada ao vidro por um bracketê que carrega a referência óptica de fábrica. Esse datum é definido na linha de montagem em microradianos — um deslocamento pequeno demais para o olho, grande demais para o software. Ao remover e reinstalar o vidro, o eixo sai da tolerância.</p>
<p>O módulo não adverte que está "errado": ele detecta que o horizonte percebido e a geometria de faixa não batem com o modelo do veículo e desabilita o conjunto inteiro. AEB, ACC, LKAS e LDW caem juntos. Por isso o serviço de vidro, sozinho, deixa o veículo <strong>com ADAS inoperante e sem qualquer sinal claro de que algo está errado</strong> — a única pista é a mensagem no painel.</p>

<h3>O que costuma ser esquecido</h3>
<ul>
<li><strong>Trincheira de ar</strong> no para-brisa novo, na faixa da câmera. É a causa mais comum de calibração que não fecha na segunda tentativa.</li>
<li><strong>Calibração estática sem a dinâmica.</strong> A estática grava a mira; a dinâmica integra o carro à via. Só a estática deixa o sistema parcial.</li>
<li><strong>Bracketê deformado.</strong> Calibração corrige posição, não geometria. Bracketê fora de assento tem de ser reparado antes.</li>
<li><strong>Registro no histórico.</strong> Sem o registro da calibração, a garantia do sistema é a primeira a cair.</li>
</ul>

<h3>Sequência recomendada</h3>
<ol>
<li><strong>Inspecionar</strong> — módulo, bracketê, trincheira e DTCs.</li>
<li><strong>Preparar o piso</strong> — nivelamento, pressão de pneu, altura de marcha.</li>
<li><strong>Posicionar</strong> — datum e nivelamento do alvo, volante ao centro, marcha P.</li>
<li><strong>Calibrar</strong> — estática com o alvo, depois dinâmica em rodovia.</li>
<li><strong>Validar</strong> — ensaio de Lane Keeping e AEB em ambiente controlado.</li>
<li><strong>Registrar</strong> — datum, resultados e ausência de DTCs no histórico do veículo.</li>
</ol>

<h3>Sobre os números deste boletim</h3>
<p>Os valores citados — datum do alvo, aperto do bracketê, tolerâncias de nivelamento — são <strong>referência típica do setor</strong>, apresentados para dar ordem de grandeza e permitir o planejamento do posto. Eles <strong>não substituem o manual de serviço do modelo</strong>: o datum é específico por marca, modelo e ano, e divergir dele compromete a segurança do sistema. Confirme sempre na fonte do fabricante antes de executar. O material específico de cada marca está na Biblioteca Técnica ADAS PRO.</p>`,

      createdAt: Date.parse('2026-08-20T12:00:00Z'),
      updatedAt: Date.parse('2026-08-20T12:00:00Z'),
      publishedAt: Date.parse('2026-08-21T09:00:00Z'),
      version: 'v1.0',
    },
  ];

  /* Hidratação do seed.

     Idempotente por id, mas versionada. Regra de ouro:
       • Cópia SEM `_userEdited` → pertence ao código; renova sempre que o
         storage estiver numa `_seedVersion` diferente da vigente. Isso vale
         inclusive quando o TEXTO e o `updatedAt` do seed mudam no código —
         antes, um `updatedAt` divergente era confundido com edição humana e a
         cópia velha ficava presa para sempre (sintoma "versão antiga do
         boletim"). Logo, editar um seed exige apenas bumpar SEED_VERSION.
       • Cópia COM `_userEdited` (gravada pelo `editBulletin`) → editada ou
         arquivada no painel; NUNCA sobrescrever, nem em bump de versão.

     Cópias legadas sem `_seedVersion` (pré-versionamento) continuam sendo
     renovadas, pois `undefined !== SEED_VERSION`. Materializa também os
     defaults do addBulletin, para o seed passar pelo mesmo formato. */
  const SEED_VERSION = 'v1.1';

  function _isStaleSeed(stored, seed) {
    // Preserva edição/arquivamento explícito do painel.
    if (stored._userEdited) return false;
    // Cópia gerenciada pelo código: obsoleta se a versão do seed mudou.
    return stored._seedVersion !== SEED_VERSION;
  }

  function _ensureBulletinsSeeded() {
    const list = _getItems(BULLETINS_KEY);
    let changed = false;
    const next = list.map(stored => {
      const seed = DEFAULT_BULLETINS.find(s => s.id === stored.id);
      if (!seed || !_isStaleSeed(stored, seed)) return stored;
      changed = true;
      return { ...seed, _seedVersion: SEED_VERSION };
    });
    const missing = DEFAULT_BULLETINS.filter(s => !list.some(x => x.id === s.id));
    if (missing.length) { next.push(...missing.map(s => ({ ...s, _seedVersion: SEED_VERSION }))); changed = true; }
    if (changed) _saveItems(BULLETINS_KEY, next);
  }

  let _bulletinSeq = null;
  function _nextBulletinNumber() {
    if (_bulletinSeq === null) {
      const existing = _getItems(BULLETINS_KEY);
      _bulletinSeq = existing.length > 0
        ? Math.max(...existing.map(b => parseInt((b.bulletinNumber||'BT-2026-000').split('-')[2]||0))) + 1
        : 1;
    } else { _bulletinSeq++; }
    return `BT-${new Date().getFullYear()}-${String(_bulletinSeq).padStart(3,'0')}`;
  }
  function getBulletins(filters = {}) {
    _ensureBulletinsSeeded();
    let items = _getItems(BULLETINS_KEY);
    if (filters.status)   items = items.filter(b => b.status   === filters.status);
    if (filters.cat)      items = items.filter(b => b.cat      === filters.cat);
    if (filters.severity) items = items.filter(b => b.severity === filters.severity);
    return items.sort((a,b) => ts(b.updatedAt) - ts(a.updatedAt));
  }
  function getBulletinById(id) {
    _ensureBulletinsSeeded();
    return _getItems(BULLETINS_KEY).find(b => b.id === id) || null;
  }
  function addBulletin(item) {
    const sess = getSession();
    const id = 'blt_' + Date.now().toString(36);
    const bulletin = {
      icon:'📋', accessLevel:1, tags:[], cat:'', severity:'info',
      vehicleModels:[], systemsAffected:[], expiresAt:null,
      type:'bulletin',
      ...item,
      id,
      bulletinNumber: item.bulletinNumber || _nextBulletinNumber(),
      author: item.author || sess?.name || 'Admin',
      authorId: item.authorId || sess?.userId || '',
      status: item.status || 'draft',
      publishedAt: null, version:'v1.0',
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    const list = _getItems(BULLETINS_KEY); list.unshift(bulletin); _saveItems(BULLETINS_KEY, list);
    _sbUpsertBulletin(bulletin);
    return id;
  }
  function editBulletin(id, updates) {
    const list = _getItems(BULLETINS_KEY); const i = list.findIndex(b => b.id === id);
    if (i < 0) return false;
    list[i] = { ...list[i], ...updates, updatedAt: Date.now(), _userEdited: true };
    _saveItems(BULLETINS_KEY, list);
    _sbUpsertBulletin(list[i]);
    return true;
  }
  function publishBulletin(id) { return editBulletin(id, { status:'published', publishedAt: Date.now() }); }
  function archiveBulletin(id) { return editBulletin(id, { status:'archived' }); }
  function deleteBulletin(id) {
    const item = getBulletinById(id);
    if (item && item.status !== 'archived') return false;
    _saveItems(BULLETINS_KEY, _getItems(BULLETINS_KEY).filter(b => b.id !== id));
    _sbDeleteBulletin(id); return true;
  }
  function replaceArticles(items)  { const s=getSession(); if(!s||!hasRole(s.role,'superadmin'))return false; _saveItems(ARTICLES_KEY,   items || []); return true; }
  function replaceBulletins(items) {
    const s=getSession(); if(!s||!hasRole(s.role,'superadmin'))return false;
    _saveItems(BULLETINS_KEY, items || []);
    (items || []).forEach(_sbUpsertBulletin);
    return true;
  }

  /* ─── Tickets ─── */
  function createTicket(userId, data) {
    const user = _users[userId];
    const id   = 'tkt_' + Date.now().toString(36);
    const ticket = {
      id, userId, userName:user?.name||'Usuário', userEmail:user?.email||'',
      title:data.title, category:data.category||'duvida-tecnica', priority:data.priority||'medium', status:'open',
      messages:[{ id:'msg_'+Date.now().toString(36), authorId:userId, authorName:user?.name||'Usuário', role:'member', message:data.message, createdAt:Date.now() }],
      createdAt:Date.now(), updatedAt:Date.now(), resolvedAt:null,
    };
    _tickets[id] = ticket; _sbUpsertTicket(ticket);
    addNotification({ type:'new_ticket', ticketId:id, userId, userName:user?.name, message:`Novo ticket: ${data.title}` });
    return { ok:true, id };
  }
  function getAllTickets() {
    return Object.values(_tickets).sort((a,b) => ts(b.updatedAt) - ts(a.updatedAt));
  }
  function getUserTickets(userId)  { return getAllTickets().filter(t => t.userId === userId); }
  function getTicketById(id)      { return _tickets[id] || null; }
  async function replyTicket(ticketId, authorId, message) {
    const user = _users[authorId]; const session = getSession();
    if (!_tickets[ticketId]) return { ok:false, msg:'Ticket não encontrado.' };
    _tickets[ticketId].messages.push({ id:'msg_'+Date.now().toString(36), authorId, authorName:user?.name||session?.name||'Usuário', role:(user?.role||session?.role)==='membro'?'member':'admin', message, createdAt:Date.now() });
    _tickets[ticketId].updatedAt = Date.now();
    if (['admin','gestor'].includes(user?.role||session?.role) && _tickets[ticketId].status==='open') _tickets[ticketId].status = 'in-progress';
    _sbUpsertTicket(_tickets[ticketId]);

    let notified = null;
    let notifyMsg = null;
    // #112: e-mail transacional `ticket_reply` ao dono do ticket — só quando o
    // autor é staff (membro não recebe e-mail da própria resposta).
    if (_mode === 'supabase' && _sb && !_demo) {
      const _authorRole = user?.role || session?.role;
      if (['gestor','admin','superadmin'].includes(_authorRole)) {
        const _tk = _tickets[ticketId];
        const _owner = _users[_tk.userId];
        const _ownerEmail = (_tk.userEmail || _owner?.email || '').toLowerCase();
        const _authorEmail = (user?.email || session?.email || '').toLowerCase();
        if (_ownerEmail && _ownerEmail !== _authorEmail) {
          try {
            const nr = await callEdgeFunction('notify', { event:'ticket_reply', data:{ userEmail:_ownerEmail, userName:_tk.userName||_owner?.name||'', ticketTitle:_tk.title||'' } });
            notified = !!(nr && nr.ok);
            if (!notified) {
              notifyMsg = nr?.msg || 'Falha ao notificar por e-mail.';
              console.warn('[AUTH] replyTicket: notificação não enviada:', notifyMsg);
            }
          } catch (e) {
            notified = false;
            notifyMsg = e?.message || 'Erro ao notificar por e-mail.';
            console.warn('[AUTH] replyTicket: erro na notificação:', notifyMsg);
          }
        }
      }
    }
    return { ok:true, notified, notifyMsg };
  }
  function updateTicketStatus(ticketId, status) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'admin')) return false;
    if (!_tickets[ticketId]) return false;
    _tickets[ticketId].status = status; _tickets[ticketId].updatedAt = Date.now();
    if (status==='resolved'||status==='closed') _tickets[ticketId].resolvedAt = Date.now();
    _sbUpsertTicket(_tickets[ticketId]); return true;
  }
  function deleteTicket(id) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'admin')) return false;
    delete _tickets[id]; _sbDeleteTicket(id); return true;
  }
  function getOpenTicketsCount() { return getAllTickets().filter(t => t.status==='open'||t.status==='in-progress').length; }

  /* ─── Configurações ─── */
  function getSettings()   { const r=localStorage.getItem(SETTINGS_KEY); return r?JSON.parse(r):{...DEFAULT_SETTINGS}; }
  function saveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    if (_mode === 'supabase' && _sb && !_demo) {
      // Retorna o resultado do upsert p/ o caller reagir (gestor bloqueado pela RLS
      // de settings recebe erro em vez de falso sucesso).
      return _sb.from('settings').upsert({ key:'app', value:s, updated_at:new Date().toISOString() })
        .then(({ error }) => {
          if (error) { console.error('[AUTH] saveSettings:', error.message); return { ok:false, error:error.message }; }
          return { ok:true };
        })
        .catch(err => ({ ok:false, error: err?.message || 'network' }));
    }
    return Promise.resolve({ ok:true });
  }

  /* ─── Notificações ─── */
  function getNotifications() { return [..._notifications]; }
  function addNotification(n) {
    const notif = { id:'n_'+Date.now(), ...n, createdAt:Date.now(), read:false };
    _notifications.unshift(notif); _notifications = _notifications.slice(0,50);
    _sbInsertNotif(notif);
  }
  function markNotifRead(id) {
    const n = _notifications.find(x => x.id === id); if (n) n.read = true;
    if (_mode==='supabase' && _sb && !_demo) {
      _sb.from('notifications').update({ read:true }).eq('id', id).then(({ error }) => {
        if (error) console.error('[AUTH] markNotifRead:', error.message);
      });
    } else { _saveNotifsLocal(); }
  }
  function getUnreadCount() { return _notifications.filter(n => !n.read).length; }
  function clearAllNotifs() {
    _notifications = [];
    if (_mode==='supabase' && _sb && !_demo) {
      _sb.from('notifications').delete().eq('userId', _currentSession?.userId).then(() => {});
    } else { _saveNotifsLocal(); }
  }

  /* ─── Estatísticas ─── */
  function getStats() {
    const u=getAllUsers(); const t=getAllTickets(); const c=getContent();
    return { totalUsers:u.length, activeUsers:u.filter(x=>x.status==='active').length, pendingUsers:u.filter(x=>x.status==='pending').length, blockedUsers:u.filter(x=>x.status==='blocked').length, totalContent:c.length, totalTickets:t.length, openTickets:t.filter(x=>x.status==='open').length, inProgressTickets:t.filter(x=>x.status==='in-progress').length, resolvedTickets:t.filter(x=>x.status==='resolved'||x.status==='closed').length, totalCategories:CATEGORIES.length };
  }

  /* ─── Planos ─── */
  function getUserPlan(userId) { const u=getUserById(userId); if(!u)return PLANS[0]; return PLANS.find(p=>p.id===(u.plan||'free'))||PLANS[0]; }
  function isAccessValid(userId) { const u=getUserById(userId); if(!u)return false; if(u.role==='admin'||u.role==='gestor')return true; if(u.accessExpires&&Date.now()>u.accessExpires)return false; return true; }
  function setUserPlan(userId, planId, expiresAt, boughtModules) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'admin')) return false;
    if (!_users[userId]) return false;
    _users[userId].plan=planId; _users[userId].accessType=planId==='free'?'trial':'subscription';
    _users[userId].accessExpires=expiresAt||null; _users[userId].boughtModules=boughtModules||[];
    const plan = PLANS.find(p=>p.id===planId);
    if (plan) {
      if (plan.modules==='all')    _users[userId].permissions = CATEGORIES.map(c=>c.id);
      else if (plan.modules==='custom') _users[userId].permissions = boughtModules||[];
      else _users[userId].permissions = plan.modules;
    }
    _sbUpsertUser(_users[userId]); return true;
  }

  /* ─── Acesso a conteúdo ─── */
  function getUserAccessLevel(userId) { const u=getUserById(userId); if(!u)return 0; if(u.role==='superadmin'||u.role==='admin'||u.role==='gestor')return 4; return {free:1,modulo:2,pro:3,premium:4}[u.plan||'free']||(u.accessLevel||1); }
  function canViewContent(userId, contentId) { const l=getUserAccessLevel(userId); if(l>=4)return true; const u=getUserById(userId); const item=getContent().find(c=>c.id===contentId); if(!item)return false; const pol=_modulePolicy(item.cat); if(!pol.enabled)return false; if(l<pol.minLevel)return false; if(u&&u.permissions&&u.permissions.includes(item.cat))return true; return l>=(item.accessLevel||1); }
  function canDownloadContent(userId, contentId) { const l=getUserAccessLevel(userId); if(l>=4)return true; const item=getContent().find(c=>c.id===contentId); if(!item)return false; const pol=_modulePolicy(item.cat); if(!pol.enabled)return false; if(l<pol.minLevel)return false; return l>=(item.downloadLevel||2); }
  function trackDownload(userId, contentId) {
    // B11: escrita cross-user — só o DONO registra (callers passam
    // session.userId; a guarda impede upsert da linha inteira de terceiro).
    const _s = getSession();
    if (!_s || _s.userId !== userId) return;
    if (!_users[userId]) return;
    if (!_users[userId].downloads) _users[userId].downloads = [];
    _users[userId].downloads.push({ contentId, at:Date.now() });
    _sbUpsertUser(_users[userId]);
    const c=getContent(); const i=c.findIndex(x=>x.id===contentId);
    if (i>=0) { c[i].downloadCount=(c[i].downloadCount||0)+1; saveContent(c); }
  }

  /* ─── Favoritos ─── */
  function _ensureFavorites(userId) {
    if (!_users[userId]) return [];
    if (!Array.isArray(_users[userId].favorites)) _users[userId].favorites = [];
    return _users[userId].favorites;
  }

  function toggleFavorite(userId, contentId) {
    // B11: idem trackDownload — sem sessão do próprio alvo, não escreve.
    const _s = getSession();
    if (!_s || _s.userId !== userId) return { ok:false, error:'unauthorized' };
    const favs = _ensureFavorites(userId);
    const idx  = favs.indexOf(contentId);
    if (idx >= 0) { favs.splice(idx, 1); } else { favs.push(contentId); }
    _sbUpsertUser(_users[userId]);
    return { ok:true, favorite: idx < 0 };
  }

  function isFavorite(userId, contentId) {
    const favs = _ensureFavorites(userId);
    return favs.indexOf(contentId) >= 0;
  }

  function getUserFavorites(userId) {
    const favs = _ensureFavorites(userId);
    const all  = getContent();
    // Filtra itens de módulos desativados (moduleAccess) — evita vazar conteúdo
    // cujo módulo foi desligado, mesmo que o usuário tenha favoritado antes.
    return all.filter(c => favs.indexOf(c.id) >= 0 && _modulePolicy(c.cat).enabled);
  }

  /* ─── Export / Import ─── */
  function exportData() {
    // B10: era API pública sem gate (qualquer página/`AUTH.exportData()` no
    // console baixava backup de TODOS) — espelha o gate do importData, no
    // nível admin (o botão fica no painel admin; gestor não exporta PII alheio).
    const s = getSession();
    if (!s || !hasRole(s.role, 'admin')) return false;
    // Em modo Supabase o hash local é peso morto (o login usa GoTrue) e só
    // serve para cracking offline no arquivo exportado → sai. Em modo local/
    // offline ele é necessário para restaurar o backup → fica.
    const keepHashes = _mode !== 'supabase';
    const users = Object.fromEntries(Object.entries(_users).map(([id, u]) => {
      if (!keepHashes && u && typeof u === 'object') {
        const c = { ...u };
        delete c.passwordHash;
        return [id, c];
      }
      return [id, u];
    }));
    const data = { users, content:getContent(), tickets:Object.fromEntries(Object.entries(_tickets)), settings:getSettings(), exported:new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data,null,2)], { type:'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), { href:url, download:'adaspro-backup.json' });
    a.click(); URL.revokeObjectURL(url);
    return true;
  }
  const _VALID_ROLES   = new Set(['membro','gestor','admin','superadmin']);
  const _VALID_STATUSES = new Set(['active','pending','blocked']);
  function _sanitizeStr(v) { return typeof v === 'string' ? v.replace(/<[^>]*>/g, '') : v; }
  function _walkSanitize(obj, keys) {
    if (!obj || typeof obj !== 'object') return;
    for (const k of keys) { if (k in obj) obj[k] = _sanitizeStr(obj[k]); }
  }
  function importData(json) {
    const session = getSession();
    if (!session || !hasRole(session.role, 'superadmin')) return false;
    try {
      const d = JSON.parse(json);
      if (d.users && typeof d.users === 'object' && !Array.isArray(d.users)) {
        Object.values(d.users).forEach(u => {
          if (!u || typeof u !== 'object') return;
          if (!_VALID_ROLES.has(u.role))     u.role   = 'membro';
          if (!_VALID_STATUSES.has(u.status)) u.status = 'pending';
          _walkSanitize(u, ['name','email']);
        });
        _users = d.users;
        Object.values(d.users).forEach(u => _sbUpsertUser(u));
      }
      if (d.content && Array.isArray(d.content)) {
        d.content.forEach(c => { if (c && typeof c === 'object') _walkSanitize(c, ['title','desc']); });
        saveContent(d.content);
      }
      if (d.tickets && typeof d.tickets === 'object' && !Array.isArray(d.tickets)) {
        Object.values(d.tickets).forEach(t => {
          if (t && typeof t === 'object') _walkSanitize(t, ['title','message']);
        });
        _tickets=d.tickets;
        Object.values(d.tickets).forEach(t=>_sbUpsertTicket(t));
      }
      if (d.settings && typeof d.settings === 'object') saveSettings(d.settings);
      return { ok:true };
    } catch(e) { return { ok:false, msg:'Arquivo inválido: '+e.message }; }
  }
  function resetToDefaults() {
    const s = getSession();
    if (!s || !hasRole(s.role, 'admin')) return { ok:false, msg:'Sem permissão.' };
    localStorage.setItem(CONTENT_KEY,  JSON.stringify(DEFAULT_CONTENT));
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
    return { ok:true };
  }

  /* ════════════════════════════════════════════
     MFA — TOTP via Supabase Auth
  ════════════════════════════════════════════ */
  async function verifyMFA(code) {
    if (_mode !== 'supabase' || !_sb) return { ok:false, msg:'Supabase não disponível.' };

    // Valida timestamp: MFA deve ser completado em até 5 minutos
    if (!_pendingMfaTimestamp || Date.now() - _pendingMfaTimestamp > 300000) {
      _pendingMfaUser = null; _pendingMfaUid = null; _pendingMfaTimestamp = null;
      try { sessionStorage.removeItem('adaspro_mfa_uid'); sessionStorage.removeItem('adaspro_mfa_fp'); } catch(_) {}
      return { ok:false, msg:'Sessão expirada. Faça login novamente.' };
    }

    // Valida browser fingerprint contra replay em outro dispositivo
    try {
      const storedFp = sessionStorage.getItem('adaspro_mfa_fp');
      if (storedFp && storedFp !== _browserFingerprint()) {
        _pendingMfaUser = null; _pendingMfaUid = null; _pendingMfaTimestamp = null;
        try { sessionStorage.removeItem('adaspro_mfa_uid'); sessionStorage.removeItem('adaspro_mfa_fp'); } catch(_) {}
        return { ok:false, msg:'Dispositivo não reconhecido. Faça login novamente.' };
      }
    } catch(_) {}

    try {
      const { data: factors } = await _sb.auth.mfa.listFactors();
      const totp = factors?.totp?.[0];
      if (!totp) return { ok:false, msg:'2FA não configurado para esta conta.' };
      const { data: challengeData } = await _sb.auth.mfa.challenge({ factorId: totp.id });
      if (!challengeData) return { ok:false, msg:'Falha ao iniciar desafio MFA.' };
      const { data, error } = await _sb.auth.mfa.verify({ factorId: totp.id, challengeId: challengeData.id, code });
      if (error) return { ok:false, msg:'Código inválido ou expirado.' };

      const sbSession = data?.session;
      const sbUid     = sbSession?.user?.id;

      // Tenta carregar usuário do DB (fonte de verdade para role)
      // Fallback: _pendingMfaUser definido pelo fluxo legítimo de login (não sessionStorage — evita XSS injection)
      let user = _pendingMfaUser || null;
      const fallbackUid = sbUid || (_pendingMfaUser?.id) || null;
      if (!user && fallbackUid) user = await _sbLoadUser(fallbackUid);
      try { sessionStorage.removeItem('adaspro_mfa_uid'); sessionStorage.removeItem('adaspro_mfa_fp'); } catch(_) {}
      if (!user) return { ok:false, msg:'Usuário não encontrado após verificação MFA.' };

      if (['admin','gestor','superadmin'].includes(user.role)) {
        await _sbLoadAll();
      } else if (sbUid) {
        await _sbLoadMemberData(sbUid);
      }

      const session = _buildSession(user, sbUid || user.id, sbSession?.access_token, sbSession?.expires_at ? sbSession.expires_at * 1000 : null);
      _currentSession = session;
      try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch(_) {}
      _pendingMfaUser = null;
      _pendingMfaUid  = null;
      _pendingMfaTimestamp = null;
      try { logActivity('mfa_verify', { result: 'success', role: user.role, page: (typeof location !== 'undefined' ? location.pathname : '') }, session); } catch(_) {}
      return { ok:true, user, session };
    } catch(e) { return { ok:false, msg:'Erro na verificação MFA.' }; }
  }

  /* ════════════════════════════════════════════
     AUDITORIA
  ════════════════════════════════════════════ */
  async function logAudit(action, targetId, details) {
    if (_mode !== 'supabase' || !_sb) return;
    const sess = getSession();
    try {
      await _sb.from('audit_logs').insert({
        action, actor_id: sess?.userId || null, target_id: String(targetId || ''),
        details: details || null, created_at: new Date().toISOString(),
      });
    } catch (e) { console.error('[AUTH] logAudit falhou:', action, e.message); }
  }

  async function getUserDownloads(userId, limit = 20) {
    if (_mode !== 'supabase' || !_sb) {
      // Modo local: lê downloads gravados por trackDownload
      const u = getUserById(userId);
      const data = (u?.downloads || []).slice(-limit).reverse().map(d => ({
        id: 'local-' + d.contentId + '-' + d.at,
        target_id: d.contentId,
        created_at: new Date(d.at).toISOString(),
      }));
      return { ok:true, data };
    }
    try {
      const { data, error } = await _sb.from('audit_logs')
        .select('id,target_id,details,created_at')
        .eq('actor_id', userId)
        .eq('action', 'download_content')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return { ok:false, data:[], msg: error.message };
      return { ok:true, data: data || [] };
    } catch(e) { return { ok:false, data:[], msg: e.message }; }
  }

  async function getAuditLogs(actionFilter, limit = 100) {
    if (_mode !== 'supabase' || !_sb) return { ok:false, data:[], msg:'Supabase não disponível.' };
    try {
      let q = _sb.from('audit_logs')
        .select('id,action,actor_id,target_id,details,created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (actionFilter) q = q.eq('action', actionFilter);
      const { data, error } = await q;
      if (error) return { ok:false, data:[], msg: error.message };
      return { ok:true, data: data || [] };
    } catch(e) { return { ok:false, data:[], msg: e.message }; }
  }

  /* ════════════════════════════════════════════
     RECUPERAÇÃO DE SENHA
  ════════════════════════════════════════════ */
  async function resetPassword(email) {
    if (_mode !== 'supabase' || !_sb) return { ok:false, msg:'Supabase não disponível.' };
    const redirectTo = (window.SUPABASE_CONFIG?.siteUrl || window.location.origin) + '/reset-password.html';
    const { error } = await _sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
    if (error) return { ok:false, msg:'Erro ao enviar email de recuperação.' };
    const target = getUserByEmail(email.trim().toLowerCase());
    await logAudit('reset_password_requested', target?.id || null, { email: email.trim().toLowerCase() });
    return { ok:true };
  }

  async function getRecentResets(hours = 24) {
    if (_mode !== 'supabase' || !_sb) return new Set();
    try {
      const since = new Date(Date.now() - hours * 3600000).toISOString();
      const { data } = await _sb.from('audit_logs')
        .select('target_id')
        .eq('action', 'reset_password_requested')
        .gte('created_at', since)
        .not('target_id', 'is', null);
      return new Set((data || []).map(r => r.target_id));
    } catch { return new Set(); }
  }

  async function updatePassword(newPassword) {
    if (_mode !== 'supabase' || !_sb) return { ok:false, msg:'Supabase não disponível.' };
    // B13: mesma política do register() — antes aceitava 8 chars sem
    // maiúscula/número, então uma conta redefinida por reset ficava com senha
    // mais fraca que a exigida no cadastro.
    if (!newPassword || newPassword.length < 8) return { ok:false, msg:'A senha deve ter no mínimo 8 caracteres.' };
    if (!/[A-Za-z]/.test(newPassword))          return { ok:false, msg:'A senha deve conter ao menos uma letra.' };
    if (!/[0-9]/.test(newPassword))             return { ok:false, msg:'A senha deve conter ao menos um número.' };

    const breach = await checkBreachedPassword(newPassword);
    if (breach.breached) return { ok:false, msg:'Esta senha aparece em vazamentos de dados conhecidos. Escolha outra senha.' };

    const { error } = await _sb.auth.updateUser({ password: newPassword });
    if (error) return { ok:false, msg:'Erro ao atualizar a senha: ' + error.message };

    // B13: o timestamp só é gravado DEPOIS da troca confirmada — antes era
    // gravado antes do updateUser, registrando no banco uma troca que podia
    // falhar.
    const userId = _currentSession?.userId;
    if (userId && _users[userId]) {
      _users[userId].passwordChangedAt = Date.now();
      _sbUpsertUser(_users[userId]);
    }

    // Invalidar sessões em outros dispositivos
    await _sb.auth.signOut({ scope: 'others' });

    await logAudit('password_changed', userId, { method: 'reset' });

    return { ok:true };
  }

  /* ════════════════════════════════════════════
     STORAGE — Upload e URL assinada
  ════════════════════════════════════════════ */
  async function uploadFile(file, storagePath) {
    if (_mode !== 'supabase' || !_sb) return { ok:false, msg:'Supabase não disponível.' };
    const s = getSession();
    if (!s || !hasRole(s.role, 'gestor')) return { ok:false, msg:'Sem permissão.' };
    if (typeof storagePath !== 'string' || !storagePath || storagePath.includes('..') || storagePath.startsWith('/')) {
      return { ok:false, msg:'Caminho de arquivo inválido.' };
    }
    const { error } = await _sb.storage.from('materiais').upload(storagePath, file, { upsert: true, contentType: file.type });
    if (error) return { ok:false, msg:error.message };
    return { ok:true, path: storagePath };
  }

  async function getSignedUrl(storagePath, expiresIn = 3600) {
    if (_mode !== 'supabase' || !_sb) return null;
    // SECURITY: Always use Edge Function for server-side permission checks
    console.warn('[AUTH] getSignedUrl() called directly — use callEdgeFunction("get-download-url") instead');
    return null;
  }

  /* ════════════════════════════════════════════
     USER ACTIVITY / PATH TRACKING
  ════════════════════════════════════════════ */
  let _lastTrackedView = { key: '', at: 0 };

  function _safeText(v, max = 240) {
    if (v == null) return '';
    const s = String(v);
    return s.length > max ? s.slice(0, max) : s;
  }

  function _sanitizeActivityDetails(details) {
    if (!details || typeof details !== 'object' || Array.isArray(details)) return details || null;
    const blocked = new Set(['password', 'pass', 'token', 'access_token', 'refresh_token', 'apikey', 'api_key', 'secret', 'authorization', 'cookie', 'session']);
    const out = {};
    for (const [k, v] of Object.entries(details)) {
      if (blocked.has(String(k).toLowerCase())) continue;
      if (v == null) { out[k] = v; continue; }
      if (typeof v === 'string') out[k] = _safeText(v, 300);
      else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
      else if (Array.isArray(v)) out[k] = v.slice(0, 20).map(x => (typeof x === 'string' ? _safeText(x, 120) : (typeof x === 'number' || typeof x === 'boolean' ? x : null))).filter(x => x !== null);
      else if (typeof v === 'object') {
        try {
          const json = JSON.stringify(v);
          out[k] = json.length > 400 ? JSON.parse(json.slice(0, 400) + '"') || _safeText(json, 400) : v;
        } catch { out[k] = '[object]'; }
      }
    }
    return out;
  }

  function _activityContext() {
    if (typeof window === 'undefined') return { page: '', path: '', referrer: '' };
    const page = _safeText((document && document.title) || '', 120);
    const path = _safeText((location && (location.pathname + (location.search || ''))) || '', 300);
    let referrer = '';
    try { referrer = _safeText(document && document.referrer ? new URL(document.referrer, location.origin).pathname : '', 200); } catch { referrer = ''; }
    return { page, path, referrer };
  }

  async function logActivity(action, payload, sessionOverride) {
    try {
      if (!action) return { ok: false, msg: 'action required' };
      const sess = sessionOverride || _currentSession || _readSessionCache(true);
      if (!sess || !sess.userId) return { ok: false, msg: 'no session' };

      const ctx = _activityContext();
      const details = _sanitizeActivityDetails(Object.assign({}, payload || {}, {
        ua: typeof navigator !== 'undefined' ? _safeText(navigator.userAgent || '', 180) : '',
        lang: typeof navigator !== 'undefined' ? _safeText(navigator.language || '', 20) : '',
        viewport: (typeof window !== 'undefined') ? `${window.innerWidth}x${window.innerHeight}` : '',
        title: _safeText((typeof document !== 'undefined' && document.title) || '', 120),
      }));

      // Fallback local/offline (não bloqueia; útil quando tabela remota indisponível)
      if (_mode !== 'supabase' || !_sb) {
        try {
          const key = 'adaspro_activity_local';
          const arr = JSON.parse(localStorage.getItem(key) || '[]');
          arr.push({
            user_id: sess.userId, user_email: sess.email || null, user_role: sess.role || null,
            action: _safeText(action, 80), page: ctx.page, path: ctx.path, referrer: ctx.referrer,
            details, created_at: new Date().toISOString(),
          });
          if (arr.length > 200) arr.splice(0, arr.length - 200);
          localStorage.setItem(key, JSON.stringify(arr));
          return { ok: true, local: true };
        } catch { return { ok: false, msg: 'local store failed' }; }
      }

      const row = {
        user_id: sess.userId,
        user_email: sess.email || null,
        user_role: sess.role || null,
        action: _safeText(action, 80),
        page: ctx.page || null,
        path: ctx.path || null,
        referrer: ctx.referrer || null,
        details: details || null,
        created_at: new Date().toISOString(),
      };

      const { error } = await _sb.from('user_activity_logs').insert(row);
      if (error) {
        // Tabela/política pode não estar aplicada ainda em produção
        if (!/relation .*user_activity_logs.* does not exist|Could not find the table|permission denied|row-level security|violates row-level security/i.test(error.message || '')) {
          console.warn('[AUTH] logActivity falhou:', action, error.message);
        }
        return { ok: false, msg: error.message };
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: e?.message || 'error' };
    }
  }

  async function trackPageView(meta, force) {
    const ctx = _activityContext();
    const page = _safeText((meta && meta.page) || ctx.page || '', 120);
    const path = _safeText((meta && meta.path) || ctx.path || '', 300);
    const key = `${page}|${path}|${_safeText(meta && meta.section || '', 80)}`;
    const now = Date.now();
    if (!force && key === _lastTrackedView.key && (now - _lastTrackedView.at) < 5000) {
      return { ok: true, skipped: true };
    }
    _lastTrackedView = { key, at: now };
    return logActivity('page_view', Object.assign({ pageName: page, pathName: path }, meta || {}));
  }

  async function trackRouteChange(from, to, meta) {
    return logActivity('route_change', Object.assign({ from: _safeText(from || '', 120), to: _safeText(to || '', 120) }, meta || {}));
  }

  function startActivityTracking() {
    try {
      if (typeof window === 'undefined' || window.__adasActivityTrackingStarted) return;
      window.__adasActivityTrackingStarted = true;
      // Initial page view (after a tick to allow app init)
      setTimeout(() => { trackPageView({ trigger: 'initial' }, true).catch(() => {}); }, 300);
      // SPA-like hash navigation if used
      window.addEventListener('hashchange', () => {
        trackRouteChange('', location.hash || '', { trigger: 'hashchange' }).catch(() => {});
      });
      // Back/forward
      window.addEventListener('popstate', () => {
        trackPageView({ trigger: 'popstate' }, true).catch(() => {});
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          trackPageView({ trigger: 'visible' }, false).catch(() => {});
        }
      });
    } catch(_) {}
  }

  async function getActivityLogs(filters = {}, limit = 200) {
    if (_mode !== 'supabase' || !_sb) return { ok: false, data: [], msg: 'Supabase não disponível.' };
    try {
      const safeLimit = Math.max(1, Math.min(Number(limit) || 200, 500));
      let q = _sb.from('user_activity_logs')
        .select('id,user_id,user_email,user_role,action,page,path,referrer,details,created_at')
        .order('created_at', { ascending: false })
        .limit(safeLimit);
      if (filters.userId) q = q.eq('user_id', filters.userId);
      if (filters.action) q = q.eq('action', filters.action);
      if (filters.page) q = q.ilike('page', `%${String(filters.page).replace(/[%_]/g, '')}%`);
      if (filters.path) q = q.ilike('path', `%${String(filters.path).replace(/[%_]/g, '')}%`);
      if (filters.from) q = q.gte('created_at', filters.from);
      if (filters.to) q = q.lte('created_at', filters.to);
      const { data, error } = await q;
      if (error) return { ok: false, data: [], msg: error.message };
      return { ok: true, data: data || [] };
    } catch (e) {
      return { ok: false, data: [], msg: e.message };
    }
  }

  /* ════════════════════════════════════════════
     EDGE FUNCTIONS helper
  ════════════════════════════════════════════ */
  async function callEdgeFunction(name, payload) {
    if (_mode !== 'supabase' || !_sb) return { ok:false, msg:'Supabase não disponível.' };
    // MFA pendente (aal1) em role privilegiada: bloqueia a chamada à edge function
    const _sess = getSession();
    if (_sess && ['admin','gestor','superadmin'].includes(_sess.role)) {
      try {
        const { data: aalData } = await _sb.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aalData?.nextLevel === 'aal2' && aalData?.currentLevel !== 'aal2') {
          return { ok:false, msg:'Complete a verificação em duas etapas para continuar.' };
        }
      } catch(_) {}
    }
    try {
      // Prefer direct fetch to avoid browser CORS preflight failures when
      // deployed edge functions do not allow the `apikey` header sent by
      // supabase-js functions.invoke(). Keep Authorization only.
      const session = (await _sb.auth.getSession())?.data?.session;
      const token = session?.access_token;
      if (!token) return { ok:false, msg:'Sessão inválida. Faça login novamente.' };
      const baseUrl = String(_sb.supabaseUrl || '').replace(/\/$/, '');
      const resp = await fetch(`${baseUrl}/functions/v1/${name}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload || {}),
      });
      let data = null;
      try { data = await resp.json(); } catch(_) { data = null; }
      if (!resp.ok) {
        const msg = (data && (data.error || data.message || data.msg))
          || `Edge Function ${name} falhou (${resp.status}).`;
        return { ok:false, msg, status: resp.status, data };
      }
      return { ok:true, data };
    } catch(e) { return { ok:false, msg: e.message || 'Falha ao chamar Edge Function.' }; }
  }

  /* ─── Export público ─── */
  return {
    init, seedDemoData, enterDemoMode, VERSION, CATEGORIES, PLANS, DEFAULT_SETTINGS,
    login, register, logout, getSession, getSessionAsync, requireAuth, requireAuthAsync, hasRole, checkBreachedPassword,
    getAllUsers, getUserById, getUserByEmail, approveUser, blockUser, unblockUser,
    updateUserPermissions, updateUserRole, deleteUser, createUserDirect, applyPlanToUser, getPendingCount,
    getContent, addContent, editContent, deleteContent, getContentForUser,
    getArticles, getArticleById, addArticle, editArticle, deleteArticle, publishArticle, archiveArticle, replaceArticles,
    getBulletins, getBulletinById, addBulletin, editBulletin, deleteBulletin, publishBulletin, archiveBulletin, replaceBulletins,
    createTicket, getAllTickets, getUserTickets, getTicketById,
    replyTicket, updateTicketStatus, deleteTicket, getOpenTicketsCount,
    getSettings, saveSettings,
    getNotifications, addNotification, markNotifRead, getUnreadCount, clearAllNotifs,
    exportData, importData, resetToDefaults, getStats,
    getUserPlan, isAccessValid, setUserPlan,
    getUserAccessLevel, canViewContent, canDownloadContent, trackDownload,
    setAccessExpiry, getUserDownloads, getRecentResets, revokeAllPermissionsForCategory,
    verifyMFA, logAudit, getAuditLogs, resetPassword, updatePassword,
    toggleFavorite, getUserFavorites, isFavorite,
    uploadFile, getSignedUrl, callEdgeFunction,
    logActivity, getActivityLogs, trackPageView, trackRouteChange, startActivityTracking,
    onAuthStateChange: (cb) => { if (_sb) return _sb.auth.onAuthStateChange(cb); return { data: { subscription: { unsubscribe(){} } } }; },
    getSupabaseClient: () => _sb,
    getMode: () => _mode,
    isSupabaseReady: () => !!(_sb && _mode === 'supabase'),
    isDemo: () => !!(_demo || (typeof localStorage !== 'undefined' && localStorage.getItem('adaspro_demo') === '1')),
    async getSupabaseSession() {
      if (!_sb) return null;
      try { const { data } = await _sb.auth.getSession(); return data?.session || null; } catch { return null; }
    },
    isOfflineMode: () => _offlineMode,
    reset: () => { _initPromise = null; },
    getVersion: () => ({ ...VERSION }),
    getMfaLevel: async () => {
      if (_mode !== 'supabase' || !_sb) return null;
      try { const { data } = await _sb.auth.mfa.getAuthenticatorAssuranceLevel(); return data || null; }
      catch(_) { return null; }
    },
  };
})();
