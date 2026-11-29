-- =====================================================================
-- SISTEMA DE GESTÃO E ORÇAMENTOS PARA MARMORARIA
-- Migração Inicial de Banco de Dados MySQL 8.0+
-- Título: 001_initial_schema.sql
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- 1. TABELA DE EMPRESAS (Multi-tenancy / Dados da marmoraria)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS companies (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    trade_name VARCHAR(255) NULL,
    document VARCHAR(30) NULL, -- CNPJ / CPF
    phone VARCHAR(30) NULL,
    whatsapp VARCHAR(30) NULL,
    email VARCHAR(255) NULL,
    address VARCHAR(255) NULL,
    number VARCHAR(30) NULL,
    complement VARCHAR(100) NULL,
    neighborhood VARCHAR(100) NULL,
    city VARCHAR(100) NULL,
    state VARCHAR(10) NULL,
    zip_code VARCHAR(20) NULL,
    logo TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. TABELA DE USUÁRIOS
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('ADMIN', 'ORCAMENTISTA', 'VENDEDOR') NOT NULL DEFAULT 'ORCAMENTISTA',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_company (company_id),
    INDEX idx_users_email (email),
    CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. TABELA DE CLIENTES
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    document VARCHAR(30) NULL, -- CPF ou CNPJ
    phone VARCHAR(30) NULL,
    whatsapp VARCHAR(30) NULL,
    email VARCHAR(255) NULL,
    address VARCHAR(255) NULL,
    number VARCHAR(30) NULL,
    complement VARCHAR(100) NULL,
    neighborhood VARCHAR(100) NULL,
    city VARCHAR(100) NULL,
    state VARCHAR(10) NULL,
    zip_code VARCHAR(20) NULL,
    notes TEXT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_customers_company (company_id),
    INDEX idx_customers_name (name),
    INDEX idx_customers_phone (phone),
    INDEX idx_customers_document (document),
    CONSTRAINT fk_customers_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. TABELA DE MATERIAIS (Mármores, Granitos, Quartzos, etc.)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS materials (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT NULL,
    price_per_m2 DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_materials_company (company_id),
    INDEX idx_materials_name (name),
    CONSTRAINT fk_materials_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. TABELA DE ACABAMENTOS (Polimento, Meia esquadria, Boleado 45°, etc.)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS finishes (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    pricing_type ENUM('FIXO', 'POR_METRO', 'POR_M2', 'POR_UNIDADE') NOT NULL DEFAULT 'POR_METRO',
    price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    unit VARCHAR(20) NOT NULL DEFAULT 'm',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_finishes_company (company_id),
    CONSTRAINT fk_finishes_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. TABELA DE SERVIÇOS (Furos, Recortes, Colagem, Instalação, etc.)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT NULL,
    pricing_type ENUM('FIXO', 'POR_UNIDADE', 'POR_METRO', 'POR_M2') NOT NULL DEFAULT 'POR_UNIDADE',
    price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    unit VARCHAR(20) NOT NULL DEFAULT 'un',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_services_company (company_id),
    CONSTRAINT fk_services_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. TABELA DE ORÇAMENTOS (Quotes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quotes (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    customer_id VARCHAR(36) NOT NULL,
    quote_number VARCHAR(50) NOT NULL,
    status ENUM('RASCUNHO', 'ENVIADO', 'EM_ANALISE', 'APROVADO', 'RECUSADO', 'EXPIRADO', 'CANCELADO', 'CONCLUIDO') NOT NULL DEFAULT 'RASCUNHO',
    issue_date DATE NOT NULL,
    expiration_date DATE NOT NULL,
    delivery_deadline VARCHAR(100) NULL,
    payment_terms VARCHAR(255) NULL,
    pricing_method ENUM('MARGIN', 'MARKUP') NOT NULL DEFAULT 'MARGIN',
    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    material_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    finishing_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    service_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    labor_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    freight_mode ENUM('FIXO', 'POR_KM', 'MANUAL') NOT NULL DEFAULT 'FIXO',
    freight_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    freight_distance_km DECIMAL(8,2) NULL DEFAULT 0.00,
    freight_rate_per_km DECIMAL(8,2) NULL DEFAULT 0.00,
    freight_distribution ENUM('GLOBAL', 'PECA') NOT NULL DEFAULT 'GLOBAL',
    other_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    total_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    profit_margin DECIMAL(5,2) NOT NULL DEFAULT 30.00, -- porcentagem
    markup_factor DECIMAL(5,2) NOT NULL DEFAULT 1.40,
    profit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    final_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    installation_included BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT NULL,
    created_by VARCHAR(36) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_quotes_company (company_id),
    INDEX idx_quotes_customer (customer_id),
    INDEX idx_quotes_status (status),
    INDEX idx_quotes_number (quote_number),
    INDEX idx_quotes_dates (issue_date, expiration_date),
    CONSTRAINT fk_quotes_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
    CONSTRAINT fk_quotes_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
    CONSTRAINT fk_quotes_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. TABELA DE ITENS DO ORÇAMENTO (Peças de mármore/granito)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quote_items (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    quote_id VARCHAR(36) NOT NULL,
    material_id VARCHAR(36) NOT NULL,
    description VARCHAR(255) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    length_cm DECIMAL(10,2) NOT NULL,
    width_cm DECIMAL(10,2) NOT NULL,
    thickness_cm DECIMAL(10,2) NOT NULL DEFAULT 2.00,
    area_m2 DECIMAL(10,4) NOT NULL,
    material_price_per_m2 DECIMAL(12,2) NOT NULL,
    material_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    finishing_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    cutting_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    installation_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    labor_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    freight_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    other_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    total_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    profit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    total_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    finishes_json JSON NULL,
    services_json JSON NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_quote_items_quote (quote_id),
    INDEX idx_quote_items_material (material_id),
    CONSTRAINT fk_quote_items_quote FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE CASCADE,
    CONSTRAINT fk_quote_items_material FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. TABELA DE SERVIÇOS POR ITEM
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quote_item_services (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    quote_item_id VARCHAR(36) NOT NULL,
    service_id VARCHAR(36) NOT NULL,
    quantity DECIMAL(10,2) NOT NULL DEFAULT 1.00,
    unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    total_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    INDEX idx_qis_item (quote_item_id),
    INDEX idx_qis_service (service_id),
    CONSTRAINT fk_qis_item FOREIGN KEY (quote_item_id) REFERENCES quote_items(id) ON DELETE CASCADE,
    CONSTRAINT fk_qis_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. TABELA DE PARCELAS / PAGAMENTOS
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    quote_id VARCHAR(36) NOT NULL,
    description VARCHAR(255) NOT NULL,
    percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    due_date DATE NOT NULL,
    paid_date DATE NULL,
    status ENUM('PENDENTE', 'PARCIAL', 'PAGO', 'ATRASADO') NOT NULL DEFAULT 'PENDENTE',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_payments_quote (quote_id),
    INDEX idx_payments_status (status),
    INDEX idx_payments_due (due_date),
    CONSTRAINT fk_payments_quote FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 11. TABELA DE INSTALAÇÕES E LOGÍSTICA
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS installations (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    quote_id VARCHAR(36) NOT NULL,
    scheduled_date DATE NOT NULL,
    scheduled_time VARCHAR(20) NULL,
    address VARCHAR(255) NULL,
    responsible_team VARCHAR(255) NULL,
    status ENUM('AGENDADA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA') NOT NULL DEFAULT 'AGENDADA',
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_installations_quote (quote_id),
    INDEX idx_installations_status (status),
    INDEX idx_installations_date (scheduled_date),
    CONSTRAINT fk_installations_quote FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 12. TABELA DE CONFIGURAÇÕES DA EMPRESA
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL UNIQUE,
    pricing_method ENUM('MARGIN', 'MARKUP') NOT NULL DEFAULT 'MARGIN',
    default_profit_margin DECIMAL(5,2) NOT NULL DEFAULT 35.00,
    default_markup DECIMAL(5,2) NOT NULL DEFAULT 1.50,
    default_freight_type ENUM('FIXO', 'POR_KM', 'MANUAL') NOT NULL DEFAULT 'FIXO',
    default_freight_value DECIMAL(12,2) NOT NULL DEFAULT 80.00,
    default_delivery_days VARCHAR(50) NOT NULL DEFAULT 'Até 10 dias úteis',
    default_validity_days INT NOT NULL DEFAULT 15,
    default_payment_terms VARCHAR(255) NOT NULL DEFAULT 'Sinal de 50% e restante na entrega',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_settings_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 13. TABELA DE AUDITORIA E LOGS
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    user_id VARCHAR(36) NULL,
    user_name VARCHAR(255) NULL,
    action VARCHAR(50) NOT NULL, -- LOGIN, CRIACAO, EDICAO, EXCLUSAO, STATUS_ALTERADO, DUPLICACAO
    entity VARCHAR(50) NOT NULL, -- quotes, customers, materials, settings, etc.
    entity_id VARCHAR(36) NULL,
    old_data JSON NULL,
    new_data JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_company (company_id),
    INDEX idx_audit_entity (entity, entity_id),
    INDEX idx_audit_action (action),
    INDEX idx_audit_date (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 14. MÓDULO DE ESTOQUE — ESTRUTURA PREPARADA
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    document VARCHAR(30) NULL,
    phone VARCHAR(30) NULL,
    email VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_suppliers_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_slabs (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    material_id VARCHAR(36) NOT NULL,
    supplier_id VARCHAR(36) NULL,
    code VARCHAR(50) NOT NULL,
    length_cm DECIMAL(10,2) NOT NULL,
    width_cm DECIMAL(10,2) NOT NULL,
    thickness_cm DECIMAL(10,2) NOT NULL DEFAULT 2.00,
    area_m2 DECIMAL(10,4) NOT NULL,
    status ENUM('DISPONIVEL', 'RESERVADA', 'CORTADA', 'AVARIADA') NOT NULL DEFAULT 'DISPONIVEL',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_stock_slabs_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
    CONSTRAINT fk_stock_slabs_material FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_offcuts (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    company_id VARCHAR(36) NOT NULL,
    material_id VARCHAR(36) NOT NULL,
    length_cm DECIMAL(10,2) NOT NULL,
    width_cm DECIMAL(10,2) NOT NULL,
    area_m2 DECIMAL(10,4) NOT NULL,
    location_slot VARCHAR(50) NULL,
    status ENUM('DISPONIVEL', 'USADO', 'DESCARTADO') NOT NULL DEFAULT 'DISPONIVEL',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_stock_offcuts_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
