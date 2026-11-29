import type { UserRole } from '../types/index.js';
import { forbidden } from '../core/errors.js';

/**
 * Matriz de permissões (única fonte da verdade). Reproduz as regras do sistema original:
 *  - ADMIN: tudo, inclusive configurações, auditoria e usuários.
 *  - ORCAMENTISTA: clientes, catálogos (sem excluir), orçamentos, financeiro e instalações.
 *  - VENDEDOR: perfil comercial – cria clientes e orçamentos, agenda instalações, sem exclusões
 *    e sem alterar catálogos, pagamentos, configurações ou auditoria.
 */
export type Permission =
  | 'dashboard:read'
  | 'customers:read' | 'customers:write' | 'customers:delete'
  | 'catalog:read' | 'catalog:write' | 'catalog:delete'
  | 'quotes:read' | 'quotes:write' | 'quotes:status' | 'quotes:delete'
  | 'finance:read' | 'payments:write'
  | 'installations:read' | 'installations:write'
  | 'settings:read' | 'settings:write'
  | 'audit:read'
  | 'users:manage';

const COMMERCIAL: Permission[] = [
  'dashboard:read',
  'customers:read', 'customers:write',
  'catalog:read',
  'quotes:read', 'quotes:write', 'quotes:status',
  'finance:read',
  'installations:read', 'installations:write',
  'settings:read'
];

export const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  VENDEDOR: new Set<Permission>(COMMERCIAL),
  ORCAMENTISTA: new Set<Permission>([
    ...COMMERCIAL,
    'customers:delete',
    'catalog:write',
    'quotes:delete',
    'payments:write'
  ]),
  ADMIN: new Set<Permission>([
    ...COMMERCIAL,
    'customers:delete',
    'catalog:write', 'catalog:delete',
    'quotes:delete',
    'payments:write',
    'settings:write',
    'audit:read',
    'users:manage'
  ])
};

export function can(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function requirePermission(role: UserRole, permission: Permission): void {
  if (!can(role, permission)) throw forbidden('Seu perfil não tem permissão para realizar esta ação.');
}

export function permissionsFor(role: UserRole): Permission[] {
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}
