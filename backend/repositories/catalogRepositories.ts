import type { Customer, Finish, Material, Offcut, ServiceItem } from '../types/index.js';
import { SK, SK_PREFIX } from '../database/keys.js';
import { createEntityRepository } from './entityRepository.js';

export const CustomersRepository = createEntityRepository<Customer>({
  entity: 'CUSTOMER',
  idPrefix: 'cli',
  skPrefix: SK_PREFIX.customer,
  sk: SK.customer,
  searchFields: ['name', 'document', 'phone', 'whatsapp', 'email', 'city'],
  notFoundMessage: 'Cliente não encontrado.'
});

export const MaterialsRepository = createEntityRepository<Material>({
  entity: 'MATERIAL',
  idPrefix: 'mat',
  skPrefix: SK_PREFIX.material,
  sk: SK.material,
  searchFields: ['name', 'description'],
  notFoundMessage: 'Material não encontrado.'
});

export const FinishesRepository = createEntityRepository<Finish>({
  entity: 'FINISH',
  idPrefix: 'fin',
  skPrefix: SK_PREFIX.finish,
  sk: SK.finish,
  searchFields: ['name'],
  notFoundMessage: 'Acabamento não encontrado.'
});

export const ServicesRepository = createEntityRepository<ServiceItem>({
  entity: 'SERVICE',
  idPrefix: 'srv',
  skPrefix: SK_PREFIX.service,
  sk: SK.service,
  searchFields: ['name', 'description'],
  notFoundMessage: 'Serviço não encontrado.'
});

export const OffcutsRepository = createEntityRepository<Offcut>({
  entity: 'OFFCUT',
  idPrefix: 'sob',
  skPrefix: SK_PREFIX.offcut,
  sk: SK.offcut,
  searchFields: ['label', 'material_name', 'notes'],
  notFoundMessage: 'Sobra não encontrada.'
});
