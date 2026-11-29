import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { 
  Company, 
  User, 
  Customer, 
  Material, 
  Finish, 
  ServiceItem, 
  Quote, 
  QuoteItem, 
  QuotePayment, 
  Installation, 
  CompanySettings, 
  AuditLog,
  QuoteStatus
} from '../types/index.js';

interface DatabaseSchema {
  companies: Company[];
  users: User[];
  customers: Customer[];
  materials: Material[];
  finishes: Finish[];
  services: ServiceItem[];
  quotes: Quote[];
  payments: QuotePayment[];
  installations: Installation[];
  settings: CompanySettings[];
  audit_logs: AuditLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'marmoraria_db.json');

// Memory store backed by persistent file
let db: DatabaseSchema = {
  companies: [],
  users: [],
  customers: [],
  materials: [],
  finishes: [],
  services: [],
  quotes: [],
  payments: [],
  installations: [],
  settings: [],
  audit_logs: []
};

function ensureDirectoryExistence(filePath: string) {
  const dirname = path.dirname(filePath);
  if (!fs.existsSync(dirname)) {
    fs.mkdirSync(dirname, { recursive: true });
  }
}

export function saveDatabase(): void {
  try {
    ensureDirectoryExistence(DB_FILE);
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (error) {
    console.error('Erro ao salvar banco de dados em disco:', error);
  }
}

export function initializeDatabase(): void {
  ensureDirectoryExistence(DB_FILE);
  if (fs.existsSync(DB_FILE)) {
    try {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      db = JSON.parse(data);
      console.log('📦 Banco de dados local carregado com sucesso.');
      return;
    } catch (e) {
      console.warn('Arquivo do banco corrompido ou vazio. Inicializando com dados padrão...');
    }
  }

  // Seed Initial Data (Matching seeders/001_seed_data.sql & user brief)
  const defaultPasswordHash = bcrypt.hashSync('admin123', 10);
  const now = new Date().toISOString();

  const company: Company = {
    id: 'comp-001',
    name: 'Cesar Rangel Mármores e Granitos ME',
    trade_name: 'Cesar Rangel Mármores e Granitos',
    document: '12.345.678/0001-90',
    phone: '(21) 99457-9428',
    whatsapp: '(21) 99457-9428',
    email: 'sr.cesarrangel@gmail.com',
    address: 'Rua Pedro Aleixo',
    number: '266',
    complement: 'Galpão 2',
    neighborhood: 'Mutondo',
    city: 'São Gonçalo',
    state: 'RJ',
    zip_code: '24426-000',
    logo: '/src/assets/images/marmoraria_brand_logo_1790200335218.jpg',
    created_at: now,
    updated_at: now
  };

  const users: User[] = [
    {
      id: 'usr-admin-01',
      company_id: 'comp-001',
      name: 'Cesar Rangel',
      email: 'admin@marmoraria.com',
      password_hash: defaultPasswordHash,
      role: 'ADMIN',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'usr-orcam-02',
      company_id: 'comp-001',
      name: 'Marcos Vinicius',
      email: 'orcamentos@marmoraria.com',
      password_hash: defaultPasswordHash,
      role: 'ORCAMENTISTA',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'usr-vende-03',
      company_id: 'comp-001',
      name: 'Ana Paula',
      email: 'vendas@marmoraria.com',
      password_hash: defaultPasswordHash,
      role: 'VENDEDOR',
      active: true,
      created_at: now,
      updated_at: now
    }
  ];

  const settings: CompanySettings[] = [
    {
      id: 'sett-001',
      company_id: 'comp-001',
      pricing_method: 'MARGIN',
      default_profit_margin: 35.0,
      default_markup: 1.5,
      default_freight_type: 'FIXO',
      default_freight_value: 50.0,
      default_delivery_days: 'Até 10 dias úteis',
      default_validity_days: 15,
      default_payment_terms: 'Sinal de 50% e restante na entrega',
      created_at: now,
      updated_at: now
    }
  ];

  const customers: Customer[] = [
    {
      id: 'cli-001',
      company_id: 'comp-001',
      name: 'Jelnit Engenharia e Reformas',
      document: '29.845.120/0001-44',
      phone: '(21) 98765-4321',
      whatsapp: '(21) 98765-4321',
      email: 'compras@jelnit.com.br',
      address: 'Av. Presidente Kennedy',
      number: '1400',
      complement: 'Sala 402',
      neighborhood: 'Centro',
      city: 'São Gonçalo',
      state: 'RJ',
      zip_code: '24445-000',
      notes: 'Cliente de obras corporativas e residenciais',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'cli-002',
      company_id: 'comp-001',
      name: 'Mariana Alcantara Arquitetura',
      document: '114.982.747-09',
      phone: '(21) 99123-8877',
      whatsapp: '(21) 99123-8877',
      email: 'mariana@alcantaraarq.com.br',
      address: 'Rua Coronel Moreira Cesar',
      number: '380',
      complement: 'Apto 601',
      neighborhood: 'Icaraí',
      city: 'Niterói',
      state: 'RJ',
      zip_code: '24230-061',
      notes: 'Arquiteta parceira - alto padrão',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'cli-003',
      company_id: 'comp-001',
      name: 'Carlos Eduardo Silva',
      document: '089.441.287-32',
      phone: '(21) 97654-1234',
      whatsapp: '(21) 97654-1234',
      email: 'carlos.edu@gmail.com',
      address: 'Rua Dr. Nilo Peçanha',
      number: '89',
      neighborhood: 'Estrela do Norte',
      city: 'São Gonçalo',
      state: 'RJ',
      zip_code: '24445-300',
      notes: 'Reforma bancadas cozinha',
      active: true,
      created_at: now,
      updated_at: now
    }
  ];

  const materials: Material[] = [
    {
      id: 'mat-001',
      company_id: 'comp-001',
      name: 'Granito Verde Ubatuba',
      description: 'Granito clássico escuro de alta durabilidade e resistência a manchas',
      price_per_m2: 180.0,
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'mat-002',
      company_id: 'comp-001',
      name: 'Granito Preto São Gabriel',
      description: 'Granito preto fino e elegante, ideal para bancadas e pias modernas',
      price_per_m2: 290.0,
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'mat-003',
      company_id: 'comp-001',
      name: 'Granito Branco Itaúnas',
      description: 'Granito claro pontilhado com veios suaves e refinados',
      price_per_m2: 260.0,
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'mat-004',
      company_id: 'comp-001',
      name: 'Mármore Branco Carrara',
      description: 'Mármore nobre italiano de fundo branco e veios cinzas nobres',
      price_per_m2: 750.0,
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'mat-005',
      company_id: 'comp-001',
      name: 'Branco Prime (Sintético)',
      description: 'Superfície compactada de quartzo, homogênea e livre de porosidade',
      price_per_m2: 580.0,
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'mat-006',
      company_id: 'comp-001',
      name: 'Granito Preto Via Láctea',
      description: 'Granito nobre preto com veios brancos estilo cósmico',
      price_per_m2: 420.0,
      active: true,
      created_at: now,
      updated_at: now
    }
  ];

  const finishes: Finish[] = [
    {
      id: 'fin-001',
      company_id: 'comp-001',
      name: 'Polimento Simples',
      pricing_type: 'POR_METRO',
      price: 15.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'fin-002',
      company_id: 'comp-001',
      name: 'Meia Esquadria (45°)',
      pricing_type: 'POR_METRO',
      price: 45.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'fin-003',
      company_id: 'comp-001',
      name: 'Boleado 45° / Meio Boleado',
      pricing_type: 'POR_METRO',
      price: 35.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'fin-004',
      company_id: 'comp-001',
      name: 'Boleado Total',
      pricing_type: 'POR_METRO',
      price: 50.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'fin-005',
      company_id: 'comp-001',
      name: 'Engrosso Dobrado (4cm)',
      pricing_type: 'POR_METRO',
      price: 55.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'fin-006',
      company_id: 'comp-001',
      name: 'Saia Frontal / Frontispício',
      pricing_type: 'POR_METRO',
      price: 40.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'fin-007',
      company_id: 'comp-001',
      name: 'Bisotê Refinado',
      pricing_type: 'POR_METRO',
      price: 28.0,
      unit: 'm',
      active: true,
      created_at: now,
      updated_at: now
    }
  ];

  const services: ServiceItem[] = [
    {
      id: 'srv-001',
      company_id: 'comp-001',
      name: 'Furo para Torneira',
      description: 'Perfuração diamantada 35mm para misturador ou torneira',
      pricing_type: 'POR_UNIDADE',
      price: 25.0,
      unit: 'un',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'srv-002',
      company_id: 'comp-001',
      name: 'Furo para Cooktop',
      description: 'Recorte especial para cooktop a gás ou indução',
      pricing_type: 'POR_UNIDADE',
      price: 90.0,
      unit: 'un',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'srv-003',
      company_id: 'comp-001',
      name: 'Recorte para Cuba (Embutir/Sobrepor)',
      description: 'Corte retangular ou oval para cuba inox ou de louça',
      pricing_type: 'POR_UNIDADE',
      price: 80.0,
      unit: 'un',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'srv-004',
      company_id: 'comp-001',
      name: 'Colagem e Fixação de Cuba',
      description: 'Fixação técnica com adesivo PU e tiras de suporte',
      pricing_type: 'POR_UNIDADE',
      price: 45.0,
      unit: 'un',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'srv-005',
      company_id: 'comp-001',
      name: 'Instalação Especializada no Local',
      description: 'Transporte vertical, nivelamento e assentamento por equipe técnica',
      pricing_type: 'POR_M2',
      price: 110.0,
      unit: 'm²',
      active: true,
      created_at: now,
      updated_at: now
    },
    {
      id: 'srv-006',
      company_id: 'comp-001',
      name: 'Transporte / Frete Especializado',
      description: 'Carga segura com cavaletes emborrachados',
      pricing_type: 'FIXO',
      price: 90.0,
      unit: 'un',
      active: true,
      created_at: now,
      updated_at: now
    }
  ];

  // Documento de Referência Exato do Prompt (Cesar Rangel Mármores e Granitos - Jelnit)
  const initialQuote: Quote = {
    id: 'q-ref-001',
    company_id: 'comp-001',
    customer_id: 'cli-001',
    customer: customers[0],
    quote_number: 'ORC-2026-001',
    status: 'APROVADO',
    issue_date: '2026-09-20',
    expiration_date: '2026-10-05',
    delivery_deadline: 'Até 10 dias úteis',
    payment_terms: 'Sinal de 50% e restante na entrega',
    pricing_method: 'MARGIN',
    profit_margin: 35.0,
    markup_factor: 1.54,
    subtotal: 270.0,
    material_cost: 94.37,
    finishing_cost: 57.0,
    service_cost: 0.0,
    labor_cost: 24.0,
    freight_mode: 'FIXO',
    freight_cost: 0.0,
    freight_distribution: 'GLOBAL',
    other_cost: 0.0,
    total_cost: 175.37,
    profit_amount: 94.63,
    final_total: 270.0,
    installation_included: false,
    notes: 'Soleiras em Granito Verde Ubatuba conforme medidas do projeto executivo fornecido.',
    created_by: 'usr-admin-01',
    created_by_name: 'Cesar Rangel',
    created_at: now,
    updated_at: now,
    items: [
      {
        id: 'qi-001',
        quote_id: 'q-ref-001',
        material_id: 'mat-001',
        material_name: 'Granito Verde Ubatuba',
        description: 'Soleira 92 X 5',
        quantity: 2,
        length_cm: 92.0,
        width_cm: 5.0,
        thickness_cm: 2.0,
        area_m2: 0.046,
        total_area_m2: 0.092,
        material_price_per_m2: 180.0,
        material_cost: 16.56,
        finishing_cost: 18.0,
        service_cost: 0.0,
        cutting_cost: 5.0,
        installation_cost: 0.0,
        labor_cost: 8.0,
        freight_cost: 0.0,
        other_cost: 0.0,
        total_cost: 47.56,
        profit_amount: 32.44,
        unit_price: 40.0,
        total_price: 80.0,
        finishes: [
          {
            finish_id: 'fin-001',
            name: 'Polimento Simples',
            pricing_type: 'POR_METRO',
            price: 15.0,
            quantity: 1.2,
            unit: 'm',
            total: 18.0
          }
        ],
        services: [],
        notes: 'Acabamento polido reto 1 face'
      },
      {
        id: 'qi-002',
        quote_id: 'q-ref-001',
        material_id: 'mat-001',
        material_name: 'Granito Verde Ubatuba',
        description: 'Soleira 92 X 12',
        quantity: 1,
        length_cm: 92.0,
        width_cm: 12.0,
        thickness_cm: 2.0,
        area_m2: 0.1104,
        total_area_m2: 0.1104,
        material_price_per_m2: 180.0,
        material_cost: 19.87,
        finishing_cost: 12.0,
        service_cost: 0.0,
        cutting_cost: 0.0,
        installation_cost: 0.0,
        labor_cost: 5.0,
        freight_cost: 0.0,
        other_cost: 0.0,
        total_cost: 36.87,
        profit_amount: 12.13,
        unit_price: 49.0,
        total_price: 49.0,
        finishes: [],
        services: [],
        notes: 'Bisel nos topos'
      },
      {
        id: 'qi-003',
        quote_id: 'q-ref-001',
        material_id: 'mat-001',
        material_name: 'Granito Verde Ubatuba',
        description: 'Soleira 85 X 15',
        quantity: 1,
        length_cm: 85.0,
        width_cm: 15.0,
        thickness_cm: 2.0,
        area_m2: 0.1275,
        total_area_m2: 0.1275,
        material_price_per_m2: 180.0,
        material_cost: 22.95,
        finishing_cost: 12.0,
        service_cost: 0.0,
        cutting_cost: 0.0,
        installation_cost: 0.0,
        labor_cost: 5.0,
        freight_cost: 0.0,
        other_cost: 0.0,
        total_cost: 39.95,
        profit_amount: 16.05,
        unit_price: 56.0,
        total_price: 56.0,
        finishes: [],
        services: [],
        notes: 'Polimento simples'
      },
      {
        id: 'qi-004',
        quote_id: 'q-ref-001',
        material_id: 'mat-001',
        material_name: 'Granito Verde Ubatuba',
        description: 'Soleira 81 X 24',
        quantity: 1,
        length_cm: 81.0,
        width_cm: 24.0,
        thickness_cm: 2.0,
        area_m2: 0.1944,
        total_area_m2: 0.1944,
        material_price_per_m2: 180.0,
        material_cost: 34.99,
        finishing_cost: 15.0,
        service_cost: 0.0,
        cutting_cost: 0.0,
        installation_cost: 0.0,
        labor_cost: 6.0,
        freight_cost: 0.0,
        other_cost: 0.0,
        total_cost: 55.99,
        profit_amount: 29.01,
        unit_price: 85.0,
        total_price: 85.0,
        finishes: [],
        services: [],
        notes: 'Meia esquadria nas bordas aparentes'
      }
    ],
    payments: [
      {
        id: 'pay-001',
        quote_id: 'q-ref-001',
        description: 'Sinal (50%)',
        percentage: 50.0,
        amount: 135.0,
        due_date: '2026-09-20',
        paid_date: '2026-09-20',
        status: 'PAGO'
      },
      {
        id: 'pay-002',
        quote_id: 'q-ref-001',
        description: 'Saldo na Entrega (50%)',
        percentage: 50.0,
        amount: 135.0,
        due_date: '2026-10-04',
        paid_date: null,
        status: 'PENDENTE'
      }
    ],
    installation: {
      id: 'inst-001',
      quote_id: 'q-ref-001',
      quote_number: 'ORC-2026-001',
      customer_name: 'Jelnit Engenharia e Reformas',
      scheduled_date: '2026-10-02',
      scheduled_time: '09:00',
      address: 'Av. Presidente Kennedy, 1400 - São Gonçalo/RJ',
      responsible_team: 'Equipe de Montagem Alfa (Mestre Roberto)',
      status: 'AGENDADA',
      notes: 'Descarregar no elevador de serviço da obra.',
      created_at: now
    }
  };

  // Add another quote in draft/analysis for dashboard variety
  const secondQuote: Quote = {
    id: 'q-sample-002',
    company_id: 'comp-001',
    customer_id: 'cli-002',
    customer: customers[1],
    quote_number: 'ORC-2026-002',
    status: 'EM_ANALISE',
    issue_date: '2026-09-22',
    expiration_date: '2026-10-07',
    delivery_deadline: 'Até 12 dias úteis',
    payment_terms: 'Entrada de 40% + 2x no cartão',
    pricing_method: 'MARGIN',
    profit_margin: 35.0,
    markup_factor: 1.54,
    subtotal: 3450.0,
    material_cost: 1450.0,
    finishing_cost: 380.0,
    service_cost: 215.0,
    labor_cost: 190.0,
    freight_mode: 'FIXO',
    freight_cost: 80.0,
    freight_distribution: 'GLOBAL',
    other_cost: 0.0,
    total_cost: 2315.0,
    profit_amount: 1135.0,
    final_total: 3450.0,
    installation_included: true,
    notes: 'Bancada de Cozinha em Ilha com Cuba Esculpida em Preto São Gabriel.',
    created_by: 'usr-orcam-02',
    created_by_name: 'Marcos Vinicius',
    created_at: now,
    updated_at: now,
    items: [
      {
        id: 'qi-005',
        quote_id: 'q-sample-002',
        material_id: 'mat-002',
        material_name: 'Granito Preto São Gabriel',
        description: 'Bancada Ilha Central',
        quantity: 1,
        length_cm: 240.0,
        width_cm: 90.0,
        thickness_cm: 2.0,
        area_m2: 2.16,
        total_area_m2: 2.16,
        material_price_per_m2: 290.0,
        material_cost: 626.4,
        finishing_cost: 297.0,
        service_cost: 170.0,
        cutting_cost: 40.0,
        installation_cost: 110.0,
        labor_cost: 80.0,
        freight_cost: 0.0,
        other_cost: 0.0,
        total_cost: 1323.4,
        profit_amount: 712.6,
        unit_price: 2036.0,
        total_price: 2036.0,
        finishes: [
          {
            finish_id: 'fin-002',
            name: 'Meia Esquadria (45°)',
            pricing_type: 'POR_METRO',
            price: 45.0,
            quantity: 6.6,
            unit: 'm',
            total: 297.0
          }
        ],
        services: [
          {
            service_id: 'srv-002',
            name: 'Furo para Cooktop',
            pricing_type: 'POR_UNIDADE',
            price: 90.0,
            quantity: 1,
            unit: 'un',
            total: 90.0
          },
          {
            service_id: 'srv-003',
            name: 'Recorte para Cuba',
            pricing_type: 'POR_UNIDADE',
            price: 80.0,
            quantity: 1,
            unit: 'un',
            total: 80.0
          }
        ]
      },
      {
        id: 'qi-006',
        quote_id: 'q-sample-002',
        material_id: 'mat-002',
        material_name: 'Granito Preto São Gabriel',
        description: 'Bancada de Apoio com Rodabanca',
        quantity: 1,
        length_cm: 180.0,
        width_cm: 60.0,
        thickness_cm: 2.0,
        area_m2: 1.08,
        total_area_m2: 1.08,
        material_price_per_m2: 290.0,
        material_cost: 313.2,
        finishing_cost: 83.0,
        service_cost: 45.0,
        cutting_cost: 20.0,
        installation_cost: 70.0,
        labor_cost: 50.0,
        freight_cost: 0.0,
        other_cost: 0.0,
        total_cost: 581.2,
        profit_amount: 832.8,
        unit_price: 1414.0,
        total_price: 1414.0,
        finishes: [],
        services: []
      }
    ],
    payments: [
      {
        id: 'pay-003',
        quote_id: 'q-sample-002',
        description: 'Entrada (40%)',
        percentage: 40.0,
        amount: 1380.0,
        due_date: '2026-09-25',
        paid_date: null,
        status: 'PENDENTE'
      },
      {
        id: 'pay-004',
        quote_id: 'q-sample-002',
        description: 'Parcela 1/2',
        percentage: 30.0,
        amount: 1035.0,
        due_date: '2026-10-25',
        paid_date: null,
        status: 'PENDENTE'
      },
      {
        id: 'pay-005',
        quote_id: 'q-sample-002',
        description: 'Parcela 2/2',
        percentage: 30.0,
        amount: 1035.0,
        due_date: '2026-11-25',
        paid_date: null,
        status: 'PENDENTE'
      }
    ],
    installation: {
      id: 'inst-002',
      quote_id: 'q-sample-002',
      quote_number: 'ORC-2026-002',
      customer_name: 'Mariana Alcantara Arquitetura',
      scheduled_date: '2026-10-10',
      scheduled_time: '14:00',
      address: 'Rua Coronel Moreira Cesar, 380 - Niterói/RJ',
      responsible_team: 'Equipe Especializada B',
      status: 'AGENDADA',
      notes: 'Subir pela escada social ou içamento se necessário.',
      created_at: now
    }
  };

  db = {
    companies: [company],
    users,
    customers,
    materials,
    finishes,
    services,
    quotes: [initialQuote, secondQuote],
    payments: [...initialQuote.payments, ...secondQuote.payments],
    installations: [initialQuote.installation!, secondQuote.installation!],
    settings,
    audit_logs: [
      {
        id: 'aud-001',
        company_id: 'comp-001',
        user_id: 'usr-admin-01',
        user_name: 'Cesar Rangel',
        action: 'SISTEMA_INICIALIZADO',
        entity: 'system',
        entity_id: 'comp-001',
        new_data: { note: 'Banco inicial provisionado com modelo de referência' },
        created_at: now
      }
    ]
  };

  saveDatabase();
  console.log('✅ Banco de dados inicializado com sucesso e salvo em disco.');
}

// Ensure database is ready immediately
initializeDatabase();

// ============================================================================
// REPOSITORIES
// ============================================================================

export const CompaniesRepository = {
  get: (id: string = 'comp-001'): Company | undefined => {
    return db.companies.find(c => c.id === id) || db.companies[0];
  },
  update: (id: string, data: Partial<Company>): Company => {
    const index = db.companies.findIndex(c => c.id === id);
    if (index === -1) throw new Error('Empresa não encontrada');
    db.companies[index] = { ...db.companies[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.companies[index];
  }
};

export const UsersRepository = {
  findAll: (): User[] => db.users,
  findById: (id: string): User | undefined => db.users.find(u => u.id === id),
  findByEmail: (email: string): User | undefined => db.users.find(u => u.email.toLowerCase() === email.toLowerCase()),
  create: (data: Omit<User, 'id' | 'created_at' | 'updated_at'>): User => {
    const user: User = {
      ...data,
      id: `usr-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.users.push(user);
    saveDatabase();
    return user;
  },
  update: (id: string, data: Partial<User>): User => {
    const index = db.users.findIndex(u => u.id === id);
    if (index === -1) throw new Error('Usuário não encontrado');
    db.users[index] = { ...db.users[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.users[index];
  }
};

export const CustomersRepository = {
  findAll: (filter?: { query?: string; city?: string; active?: boolean }): Customer[] => {
    let list = [...db.customers];
    if (filter?.active !== undefined) {
      list = list.filter(c => c.active === filter.active);
    }
    if (filter?.city) {
      list = list.filter(c => c.city?.toLowerCase().includes(filter.city!.toLowerCase()));
    }
    if (filter?.query) {
      const q = filter.query.toLowerCase();
      list = list.filter(c => 
        c.name.toLowerCase().includes(q) ||
        (c.document && c.document.includes(q)) ||
        (c.phone && c.phone.includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  findById: (id: string): Customer | undefined => db.customers.find(c => c.id === id),
  create: (data: Omit<Customer, 'id' | 'created_at' | 'updated_at'>): Customer => {
    const customer: Customer = {
      ...data,
      id: `cli-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.customers.push(customer);
    saveDatabase();
    return customer;
  },
  update: (id: string, data: Partial<Customer>): Customer => {
    const index = db.customers.findIndex(c => c.id === id);
    if (index === -1) throw new Error('Cliente não encontrado');
    db.customers[index] = { ...db.customers[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.customers[index];
  },
  delete: (id: string): boolean => {
    const initialLen = db.customers.length;
    db.customers = db.customers.filter(c => c.id !== id);
    saveDatabase();
    return db.customers.length < initialLen;
  }
};

export const MaterialsRepository = {
  findAll: (activeOnly = false): Material[] => {
    return activeOnly ? db.materials.filter(m => m.active) : db.materials;
  },
  findById: (id: string): Material | undefined => db.materials.find(m => m.id === id),
  create: (data: Omit<Material, 'id' | 'created_at' | 'updated_at'>): Material => {
    const material: Material = {
      ...data,
      id: `mat-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.materials.push(material);
    saveDatabase();
    return material;
  },
  update: (id: string, data: Partial<Material>): Material => {
    const index = db.materials.findIndex(m => m.id === id);
    if (index === -1) throw new Error('Material não encontrado');
    db.materials[index] = { ...db.materials[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.materials[index];
  },
  delete: (id: string): boolean => {
    const initialLen = db.materials.length;
    db.materials = db.materials.filter(m => m.id !== id);
    saveDatabase();
    return db.materials.length < initialLen;
  }
};

export const FinishesRepository = {
  findAll: (activeOnly = false): Finish[] => {
    return activeOnly ? db.finishes.filter(f => f.active) : db.finishes;
  },
  findById: (id: string): Finish | undefined => db.finishes.find(f => f.id === id),
  create: (data: Omit<Finish, 'id' | 'created_at' | 'updated_at'>): Finish => {
    const finish: Finish = {
      ...data,
      id: `fin-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.finishes.push(finish);
    saveDatabase();
    return finish;
  },
  update: (id: string, data: Partial<Finish>): Finish => {
    const index = db.finishes.findIndex(f => f.id === id);
    if (index === -1) throw new Error('Acabamento não encontrado');
    db.finishes[index] = { ...db.finishes[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.finishes[index];
  },
  delete: (id: string): boolean => {
    const initialLen = db.finishes.length;
    db.finishes = db.finishes.filter(f => f.id !== id);
    saveDatabase();
    return db.finishes.length < initialLen;
  }
};

export const ServicesRepository = {
  findAll: (activeOnly = false): ServiceItem[] => {
    return activeOnly ? db.services.filter(s => s.active) : db.services;
  },
  findById: (id: string): ServiceItem | undefined => db.services.find(s => s.id === id),
  create: (data: Omit<ServiceItem, 'id' | 'created_at' | 'updated_at'>): ServiceItem => {
    const item: ServiceItem = {
      ...data,
      id: `srv-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.services.push(item);
    saveDatabase();
    return item;
  },
  update: (id: string, data: Partial<ServiceItem>): ServiceItem => {
    const index = db.services.findIndex(s => s.id === id);
    if (index === -1) throw new Error('Serviço não encontrado');
    db.services[index] = { ...db.services[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.services[index];
  },
  delete: (id: string): boolean => {
    const initialLen = db.services.length;
    db.services = db.services.filter(s => s.id !== id);
    saveDatabase();
    return db.services.length < initialLen;
  }
};

export const QuotesRepository = {
  findAll: (filters?: {
    query?: string;
    customer_id?: string;
    status?: QuoteStatus;
    startDate?: string;
    endDate?: string;
    minValue?: number;
    maxValue?: number;
  }): Quote[] => {
    let list = [...db.quotes];

    if (filters?.customer_id) {
      list = list.filter(q => q.customer_id === filters.customer_id);
    }
    if (filters?.status) {
      list = list.filter(q => q.status === filters.status);
    }
    if (filters?.startDate) {
      list = list.filter(q => q.issue_date >= filters.startDate!);
    }
    if (filters?.endDate) {
      list = list.filter(q => q.issue_date <= filters.endDate!);
    }
    if (filters?.minValue !== undefined) {
      list = list.filter(q => q.final_total >= filters.minValue!);
    }
    if (filters?.maxValue !== undefined) {
      list = list.filter(q => q.final_total <= filters.maxValue!);
    }
    if (filters?.query) {
      const q = filters.query.toLowerCase();
      list = list.filter(quote => {
        const matchesNumber = quote.quote_number.toLowerCase().includes(q);
        const matchesCustomer = quote.customer?.name.toLowerCase().includes(q);
        return matchesNumber || matchesCustomer;
      });
    }

    // Attach enriched customer reference if missing
    list = list.map(quote => {
      const customer = CustomersRepository.findById(quote.customer_id);
      return { ...quote, customer: customer || quote.customer };
    });

    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  findById: (id: string): Quote | undefined => {
    const quote = db.quotes.find(q => q.id === id);
    if (!quote) return undefined;
    const customer = CustomersRepository.findById(quote.customer_id);
    return {
      ...quote,
      customer: customer || quote.customer
    };
  },

  getNextQuoteNumber: (): string => {
    const currentYear = new Date().getFullYear();
    const countThisYear = db.quotes.filter(q => q.quote_number.startsWith(`ORC-${currentYear}`)).length + 1;
    return `ORC-${currentYear}-${String(countThisYear).padStart(3, '0')}`;
  },

  create: (data: Omit<Quote, 'id' | 'created_at' | 'updated_at'>): Quote => {
    const now = new Date().toISOString();
    const newQuote: Quote = {
      ...data,
      id: `q-${Date.now().toString(36)}`,
      created_at: now,
      updated_at: now
    };
    db.quotes.push(newQuote);

    // Also persist associated payments if any
    if (newQuote.payments && newQuote.payments.length > 0) {
      db.payments.push(...newQuote.payments);
    }
    if (newQuote.installation) {
      db.installations.push(newQuote.installation);
    }

    saveDatabase();
    return newQuote;
  },

  update: (id: string, data: Partial<Quote>): Quote => {
    const index = db.quotes.findIndex(q => q.id === id);
    if (index === -1) throw new Error('Orçamento não encontrado');
    const existing = db.quotes[index];
    const updated: Quote = {
      ...existing,
      ...data,
      updated_at: new Date().toISOString()
    };
    db.quotes[index] = updated;

    // Update payments if updated
    if (data.payments) {
      db.payments = db.payments.filter(p => p.quote_id !== id);
      db.payments.push(...data.payments);
    }
    if (data.installation) {
      db.installations = db.installations.filter(i => i.quote_id !== id);
      db.installations.push(data.installation);
    }

    saveDatabase();
    return updated;
  },

  updateStatus: (id: string, status: QuoteStatus): Quote => {
    const quote = QuotesRepository.findById(id);
    if (!quote) throw new Error('Orçamento não encontrado');
    return QuotesRepository.update(id, { status });
  },

  duplicate: (id: string, created_by: string, created_by_name: string): Quote => {
    const original = QuotesRepository.findById(id);
    if (!original) throw new Error('Orçamento original não encontrado');

    const nextNumber = QuotesRepository.getNextQuoteNumber();
    const today = new Date().toISOString().split('T')[0];
    const expiration = new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0];

    const duplicatedItems: QuoteItem[] = (original.items || []).map(item => ({
      ...item,
      id: `qi-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      quote_id: '' // will be updated
    }));

    const duplicatedPayments: QuotePayment[] = (original.payments || []).map(p => ({
      ...p,
      id: `pay-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      quote_id: '',
      status: 'PENDENTE',
      paid_date: null
    }));

    const newQuote = QuotesRepository.create({
      ...original,
      quote_number: nextNumber,
      status: 'RASCUNHO',
      issue_date: today,
      expiration_date: expiration,
      created_by,
      created_by_name,
      notes: `${original.notes || ''} [Duplicado de ${original.quote_number}]`.trim(),
      items: duplicatedItems,
      payments: duplicatedPayments,
      installation: null
    });

    // Fix IDs in duplicated child items
    newQuote.items.forEach(i => i.quote_id = newQuote.id);
    newQuote.payments.forEach(p => p.quote_id = newQuote.id);
    saveDatabase();

    return newQuote;
  },

  delete: (id: string): boolean => {
    const initialLen = db.quotes.length;
    db.quotes = db.quotes.filter(q => q.id !== id);
    db.payments = db.payments.filter(p => p.quote_id !== id);
    db.installations = db.installations.filter(i => i.quote_id !== id);
    saveDatabase();
    return db.quotes.length < initialLen;
  }
};

export const PaymentsRepository = {
  findAll: (): QuotePayment[] => {
    return db.payments;
  },
  updateStatus: (id: string, status: QuotePayment['status'], paidDate?: string): QuotePayment => {
    const index = db.payments.findIndex(p => p.id === id);
    if (index === -1) throw new Error('Pagamento não encontrado');
    db.payments[index].status = status;
    db.payments[index].paid_date = status === 'PAGO' ? (paidDate || new Date().toISOString().split('T')[0]) : null;
    
    // Also update in quote parent
    const quote = db.quotes.find(q => q.id === db.payments[index].quote_id);
    if (quote && quote.payments) {
      const qpIdx = quote.payments.findIndex(p => p.id === id);
      if (qpIdx !== -1) {
        quote.payments[qpIdx] = { ...db.payments[index] };
      }
    }

    saveDatabase();
    return db.payments[index];
  }
};

export const InstallationsRepository = {
  findAll: (status?: Installation['status']): Installation[] => {
    if (status) {
      return db.installations.filter(i => i.status === status);
    }
    return db.installations.sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  },
  create: (data: Omit<Installation, 'id' | 'created_at'>): Installation => {
    const installation: Installation = {
      ...data,
      id: `inst-${Date.now().toString(36)}`,
      created_at: new Date().toISOString()
    };
    db.installations.push(installation);
    
    // Also attach to quote if exists
    const quote = db.quotes.find(q => q.id === data.quote_id);
    if (quote) {
      quote.installation = installation;
      quote.installation_included = true;
    }

    saveDatabase();
    return installation;
  },
  update: (id: string, data: Partial<Installation>): Installation => {
    const index = db.installations.findIndex(i => i.id === id);
    if (index === -1) throw new Error('Instalação não encontrada');
    db.installations[index] = { ...db.installations[index], ...data };
    saveDatabase();
    return db.installations[index];
  }
};

export const SettingsRepository = {
  get: (companyId: string = 'comp-001'): CompanySettings => {
    const found = db.settings.find(s => s.company_id === companyId);
    if (found) return found;
    return db.settings[0];
  },
  update: (companyId: string = 'comp-001', data: Partial<CompanySettings>): CompanySettings => {
    const index = db.settings.findIndex(s => s.company_id === companyId);
    if (index === -1) throw new Error('Configurações não encontradas');
    db.settings[index] = { ...db.settings[index], ...data, updated_at: new Date().toISOString() };
    saveDatabase();
    return db.settings[index];
  }
};

export const AuditLogsRepository = {
  log: (log: Omit<AuditLog, 'id' | 'created_at'>): void => {
    db.audit_logs.push({
      ...log,
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      created_at: new Date().toISOString()
    });
    // Keep max 500 audit logs
    if (db.audit_logs.length > 500) {
      db.audit_logs.shift();
    }
    saveDatabase();
  },
  findAll: (limit = 100): AuditLog[] => {
    return [...db.audit_logs].reverse().slice(0, limit);
  }
};
