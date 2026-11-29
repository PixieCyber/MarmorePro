/**
 * Cria a empresa e o primeiro usuário ADMIN em um banco novo (sem usar dados de demonstração).
 *
 * Uso:
 *   ADMIN_EMAIL=voce@empresa.com ADMIN_NAME="Seu Nome" COMPANY_NAME="Minha Marmoraria" npm run db:create-admin
 * A senha é pedida via variável ADMIN_PASSWORD (ou gerada aleatoriamente e exibida UMA vez).
 */
import { randomBytes } from 'node:crypto';
import { newId, nowIso } from '../../backend/database/ops.js';
import { CompaniesRepository, SettingsRepository } from '../../backend/repositories/companyRepositories.js';
import { UsersRepository } from '../../backend/repositories/usersRepository.js';
import { hashPassword } from '../../backend/services/authService.js';

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.ADMIN_NAME?.trim() || 'Administrador';
  const companyName = process.env.COMPANY_NAME?.trim();
  if (!email || !companyName) {
    console.error('Informe ADMIN_EMAIL e COMPANY_NAME (opcional: ADMIN_NAME, ADMIN_PASSWORD).');
    process.exit(1);
  }
  if (await UsersRepository.findByEmail(email)) {
    console.error(`Já existe um usuário com o e-mail ${email}.`);
    process.exit(1);
  }

  const generated = !process.env.ADMIN_PASSWORD;
  const password = process.env.ADMIN_PASSWORD || `${randomBytes(9).toString('base64url')}9a`;
  const now = nowIso();
  const companyId = newId('comp');

  await CompaniesRepository.put({
    id: companyId, name: companyName, trade_name: companyName, document: '', phone: '', whatsapp: '', email,
    address: '', number: '', neighborhood: '', city: '', state: '', zip_code: '', created_at: now, updated_at: now
  });
  await SettingsRepository.put({
    id: newId('sett'), company_id: companyId, pricing_method: 'MARGIN', default_profit_margin: 35, default_markup: 1.5,
    default_freight_type: 'FIXO', default_freight_value: 0, default_delivery_days: 'Até 10 dias úteis',
    default_validity_days: 15, default_payment_terms: 'Sinal de 50% e restante na entrega', created_at: now, updated_at: now
  });
  await UsersRepository.create(companyId, { name, email, role: 'ADMIN', active: true, password_hash: await hashPassword(password), must_change_password: generated });

  console.log(`✔ Empresa "${companyName}" criada (id ${companyId}).`);
  console.log(`✔ Administrador: ${email}`);
  if (generated) console.log(`  Senha temporária (exibida uma única vez): ${password}\n  Será exigida a troca no primeiro login.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
