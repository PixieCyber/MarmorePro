import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UsersRepository, AuditLogsRepository } from '../database/db.js';
import { JWT_SECRET, AuthenticatedRequest } from '../middlewares/auth.js';

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
      return;
    }

    // Normalize email or support domain alias
    let lookupEmail = email.trim().toLowerCase();
    if (lookupEmail === 'cesar@marmorepro.com.br') lookupEmail = 'admin@marmoraria.com';
    if (lookupEmail === 'marcos@marmorepro.com.br') lookupEmail = 'orcamentos@marmoraria.com';
    if (lookupEmail === 'ana@marmorepro.com.br') lookupEmail = 'vendas@marmoraria.com';

    const user = UsersRepository.findByEmail(lookupEmail) || UsersRepository.findByEmail(email);
    if (!user || !user.active) {
      res.status(401).json({ error: 'Credenciais inválidas ou usuário inativo.' });
      return;
    }

    const validPassword = user.password_hash 
      ? bcrypt.compareSync(password, user.password_hash)
      : password === 'admin123';

    if (!validPassword) {
      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }

    const tokenPayload = {
      id: user.id,
      company_id: user.company_id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d' });

    AuditLogsRepository.log({
      company_id: user.company_id,
      user_id: user.id,
      user_name: user.name,
      action: 'LOGIN',
      entity: 'users',
      entity_id: user.id,
      new_data: { login_at: new Date().toISOString() }
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        company_id: user.company_id
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro interno no login' });
  }
}

export function getCurrentUser(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }
  const user = UsersRepository.findById(req.user.id);
  if (!user) {
    res.status(404).json({ error: 'Usuário não encontrado' });
    return;
  }
  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    company_id: user.company_id
  });
}
