-- =====================================================================
-- SEED DE DADOS INICIAIS — MARMORARIA
-- Título: 001_seed_data.sql
-- =====================================================================

-- 1. Empresa Demonstrativa (Modelo Cesar Rangel Mármores e Granitos)
INSERT INTO companies (id, name, trade_name, document, phone, whatsapp, email, address, number, complement, neighborhood, city, state, zip_code, logo)
VALUES (
    'comp-001',
    'Cesar Rangel Mármores e Granitos ME',
    'Cesar Rangel Mármores e Granitos',
    '12.345.678/0001-90',
    '(21) 99457-9428',
    '(21) 99457-9428',
    'sr.cesarrangel@gmail.com',
    'Rua Pedro Aleixo',
    '266',
    'Galpão 2',
    'Mutondo',
    'São Gonçalo',
    'RJ',
    '24426-000',
    '/src/assets/images/marmoraria_brand_logo_1790200335218.jpg'
) ON DUPLICATE KEY UPDATE name=name;

-- 2. Configurações da Empresa
INSERT INTO settings (id, company_id, pricing_method, default_profit_margin, default_markup, default_freight_type, default_freight_value, default_delivery_days, default_validity_days, default_payment_terms)
VALUES (
    'sett-001',
    'comp-001',
    'MARGIN',
    35.00,
    1.50,
    'FIXO',
    50.00,
    'Até 10 dias úteis',
    15,
    'Sinal de 50% e restante na entrega'
) ON DUPLICATE KEY UPDATE default_profit_margin=default_profit_margin;

-- 3. Usuários do Sistema (Senha padrão: admin123 / hash bcrypt $2a$10$wK1yR/6f9/b5Y31yFwJ1s.9v0zF)
INSERT INTO users (id, company_id, name, email, password_hash, role, active)
VALUES 
('usr-admin-01', 'comp-001', 'Cesar Rangel (Admin)', 'admin@marmoraria.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ADMIN', 1),
('usr-orcam-02', 'comp-001', 'Marcos Vinicius (Orçamentista)', 'orcamentos@marmoraria.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ORCAMENTISTA', 1),
('usr-vende-03', 'comp-001', 'Ana Paula (Vendedora)', 'vendas@marmoraria.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'VENDEDOR', 1)
ON DUPLICATE KEY UPDATE name=name;

-- 4. Materiais
INSERT INTO materials (id, company_id, name, description, price_per_m2, active)
VALUES
('mat-001', 'comp-001', 'Granito Verde Ubatuba', 'Granito clássico escuro de alta durabilidade e resistência a manchas', 180.00, 1),
('mat-002', 'comp-001', 'Granito Preto São Gabriel', 'Granito preto fino e elegante, ideal para bancadas e pias', 290.00, 1),
('mat-003', 'comp-001', 'Granito Branco Itaúnas', 'Granito claro pontilhado com veios suaves, visual moderno', 260.00, 1),
('mat-004', 'comp-001', 'Mármore Branco Carrara', 'Mármore nobre italiano de fundo branco e veios cinzas refinados', 750.00, 1),
('mat-005', 'comp-001', 'Branco Prime (Sintético)', 'Superfície de quartzo compactada, ultra resistente e homogêneo', 580.00, 1),
('mat-006', 'comp-001', 'Granito Preto Via Láctea', 'Granito nobre preto com rajados brancos estilo cósmico', 420.00, 1)
ON DUPLICATE KEY UPDATE price_per_m2=price_per_m2;

-- 5. Acabamentos
INSERT INTO finishes (id, company_id, name, pricing_type, price, unit, active)
VALUES
('fin-001', 'comp-001', 'Polimento Simples', 'POR_METRO', 15.00, 'm', 1),
('fin-002', 'comp-001', 'Meia Esquadria (45°)', 'POR_METRO', 45.00, 'm', 1),
('fin-003', 'comp-001', 'Boleado 45° / Meio Boleado', 'POR_METRO', 35.00, 'm', 1),
('fin-004', 'comp-001', 'Boleado Total', 'POR_METRO', 50.00, 'm', 1),
('fin-005', 'comp-001', 'Engrosso Dobrado (4cm)', 'POR_METRO', 55.00, 'm', 1),
('fin-006', 'comp-001', 'Saia Frontal / Frontispício', 'POR_METRO', 40.00, 'm', 1),
('fin-007', 'comp-001', 'Bisotê Refinado', 'POR_METRO', 28.00, 'm', 1)
ON DUPLICATE KEY UPDATE price=price;

-- 6. Serviços
INSERT INTO services (id, company_id, name, description, pricing_type, price, unit, active)
VALUES
('srv-001', 'comp-001', 'Furo para Torneira', 'Perfuração diamantada padrão de bancada 35mm', 'POR_UNIDADE', 25.00, 'un', 1),
('srv-002', 'comp-001', 'Furo para Cooktop', 'Corte com rebaixo para cooktop por indução ou a gás', 'POR_UNIDADE', 90.00, 'un', 1),
('srv-003', 'comp-001', 'Recorte para Cuba (Embutir/Sobrepor)', 'Corte retangular ou oval para instalação de cuba inox ou louça', 'POR_UNIDADE', 80.00, 'un', 1),
('srv-004', 'comp-001', 'Colagem e Fixação de Cuba', 'Fixação estrutural com silicone PU e grampos de suporte', 'POR_UNIDADE', 45.00, 'un', 1),
('srv-005', 'comp-001', 'Instalação Especializada no Local', 'Mão de obra de transporte vertical e assentamento técnico', 'POR_M2', 110.00, 'm²', 1),
('srv-006', 'comp-001', 'Transporte / Frete Especializado', 'Carga em cavalete adequado contra trincas', 'FIXO', 90.00, 'un', 1),
('srv-007', 'comp-001', 'Mão de Obra de Corte e Esquadro', 'Desdobro primário e esquadrejamento de precisão', 'POR_M2', 40.00, 'm²', 1)
ON DUPLICATE KEY UPDATE price=price;

-- 7. Clientes de Demonstração
INSERT INTO customers (id, company_id, name, document, phone, whatsapp, email, address, number, complement, neighborhood, city, state, zip_code, notes, active)
VALUES
('cli-001', 'comp-001', 'Jelnit Engenharia e Reformas', '29.845.120/0001-44', '(21) 98765-4321', '(21) 98765-4321', 'compras@jelnit.com.br', 'Av. Presidente Kennedy', '1400', 'Sala 402', 'Centro', 'São Gonçalo', 'RJ', '24445-000', 'Cliente recorrente de obras comerciais', 1),
('cli-002', 'comp-001', 'Mariana Alcantara Arquitetura', '114.982.747-09', '(21) 99123-8877', '(21) 99123-8877', 'mariana@alcantaraarq.com.br', 'Rua Coronel Moreira Cesar', '380', 'Apto 601', 'Icaraí', 'Niterói', 'RJ', '24230-061', 'Arquiteta parceira com especificações de alto padrão', 1),
('cli-003', 'comp-001', 'Carlos Eduardo Silva', '089.441.287-32', '(21) 97654-1234', '(21) 97654-1234', 'carlos.edu@gmail.com', 'Rua Dr. Nilo Peçanha', '89', 'Casa 2', 'Estrela do Norte', 'São Gonçalo', 'RJ', '24445-300', 'Reforma residencial cozinha e banheiros', 1)
ON DUPLICATE KEY UPDATE name=name;

-- 8. Orçamento de Referência (Documento Real do Cliente)
INSERT INTO quotes (
    id, company_id, customer_id, quote_number, status, issue_date, expiration_date, delivery_deadline,
    payment_terms, pricing_method, subtotal, material_cost, finishing_cost, service_cost, labor_cost,
    freight_mode, freight_cost, freight_distribution, other_cost, total_cost, profit_margin, markup_factor,
    profit_amount, final_total, installation_included, notes, created_by
)
VALUES (
    'q-ref-001', 'comp-001', 'cli-001', 'ORC-2026-001', 'APROVADO', '2026-09-20', '2026-10-05',
    'Até 10 dias úteis', 'Sinal de 50% e restante na entrega', 'MARGIN', 270.00, 78.40, 42.00, 30.00, 25.00,
    'FIXO', 0.00, 'GLOBAL', 0.00, 175.40, 35.04, 1.54, 94.60, 270.00, 0,
    'Soleiras em Granito Verde Ubatuba conforme medidas do projeto executivo fornecido.', 'usr-admin-01'
) ON DUPLICATE KEY UPDATE quote_number=quote_number;

-- Itens do Orçamento de Referência
INSERT INTO quote_items (
    id, quote_id, material_id, description, quantity, length_cm, width_cm, thickness_cm, area_m2,
    material_price_per_m2, material_cost, finishing_cost, cutting_cost, installation_cost, labor_cost,
    freight_cost, other_cost, profit_amount, unit_price, total_price, notes
)
VALUES
('qi-001', 'q-ref-001', 'mat-001', 'Soleira de Porta Principal', 2, 92.00, 5.00, 2.00, 0.0460, 180.00, 16.56, 18.00, 10.00, 0.00, 8.00, 0.00, 0.00, 27.44, 40.00, 80.00, 'Polimento reto 1 face'),
('qi-002', 'q-ref-001', 'mat-001', 'Soleira de Varanda', 1, 92.00, 12.00, 2.00, 0.1104, 180.00, 19.87, 12.00, 0.00, 0.00, 5.00, 0.00, 0.00, 12.13, 49.00, 49.00, 'Bisel nos topos'),
('qi-003', 'q-ref-001', 'mat-001', 'Soleira de Corredor', 1, 85.00, 15.00, 2.00, 0.1275, 180.00, 22.95, 12.00, 0.00, 0.00, 5.00, 0.00, 0.00, 16.05, 56.00, 56.00, 'Polimento simples'),
('qi-004', 'q-ref-001', 'mat-001', 'Soleira de Divisão Sala / Cozinha', 1, 81.00, 24.00, 2.00, 0.1944, 180.00, 34.99, 15.00, 0.00, 0.00, 7.00, 0.00, 0.00, 28.01, 85.00, 85.00, 'Meia esquadria nas bordas aparentes')
ON DUPLICATE KEY UPDATE description=description;

-- Pagamentos da Referência
INSERT INTO payments (id, quote_id, description, percentage, amount, due_date, status, paid_date)
VALUES
('pay-001', 'q-ref-001', 'Sinal (50%)', 50.00, 135.00, '2026-09-20', 'PAGO', '2026-09-20'),
('pay-002', 'q-ref-001', 'Saldo na Entrega (50%)', 50.00, 135.00, '2026-10-04', 'PENDENTE', NULL)
ON DUPLICATE KEY UPDATE amount=amount;
