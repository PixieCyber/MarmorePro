import { Response } from 'express';
import { 
  MaterialsRepository, 
  FinishesRepository, 
  ServicesRepository, 
  AuditLogsRepository 
} from '../database/db.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';

// ==========================================
// MATERIAIS
// ==========================================
export function listMaterials(req: AuthenticatedRequest, res: Response): void {
  try {
    const activeOnly = req.query.active === 'true';
    const materials = MaterialsRepository.findAll(activeOnly);
    res.json(materials);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function createMaterial(req: AuthenticatedRequest, res: Response): void {
  try {
    const { name, description, price_per_m2 } = req.body;
    if (!name || Number(price_per_m2) < 0 || isNaN(Number(price_per_m2))) {
      res.status(400).json({ error: 'Nome e Preço por m² válido (>= 0) são obrigatórios.' });
      return;
    }

    const material = MaterialsRepository.create({
      company_id: req.user?.company_id || 'comp-001',
      name: name.trim(),
      description: description || '',
      price_per_m2: Number(price_per_m2),
      active: true
    });

    AuditLogsRepository.log({
      company_id: material.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'CRIACAO',
      entity: 'materials',
      entity_id: material.id,
      new_data: material
    });

    res.status(201).json(material);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateMaterial(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = MaterialsRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Material não encontrado' });
      return;
    }

    const payload = { ...req.body };
    if (payload.price_per_m2 !== undefined) {
      payload.price_per_m2 = Number(payload.price_per_m2);
    }

    const updated = MaterialsRepository.update(id, payload);

    AuditLogsRepository.log({
      company_id: updated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EDICAO',
      entity: 'materials',
      entity_id: updated.id,
      old_data: old,
      new_data: updated
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function deleteMaterial(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = MaterialsRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Material não encontrado' });
      return;
    }

    MaterialsRepository.delete(id);
    AuditLogsRepository.log({
      company_id: old.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EXCLUSAO',
      entity: 'materials',
      entity_id: id,
      old_data: old
    });

    res.json({ message: 'Material excluído com sucesso.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

// ==========================================
// ACABAMENTOS
// ==========================================
export function listFinishes(req: AuthenticatedRequest, res: Response): void {
  try {
    const activeOnly = req.query.active === 'true';
    const finishes = FinishesRepository.findAll(activeOnly);
    res.json(finishes);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function createFinish(req: AuthenticatedRequest, res: Response): void {
  try {
    const { name, pricing_type, price, unit } = req.body;
    if (!name || Number(price) < 0) {
      res.status(400).json({ error: 'Nome e Preço válido (>= 0) são obrigatórios.' });
      return;
    }

    const finish = FinishesRepository.create({
      company_id: req.user?.company_id || 'comp-001',
      name: name.trim(),
      pricing_type: pricing_type || 'POR_METRO',
      price: Number(price),
      unit: unit || 'm',
      active: true
    });

    AuditLogsRepository.log({
      company_id: finish.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'CRIACAO',
      entity: 'finishes',
      entity_id: finish.id,
      new_data: finish
    });

    res.status(201).json(finish);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateFinish(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = FinishesRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Acabamento não encontrado' });
      return;
    }

    const payload = { ...req.body };
    if (payload.price !== undefined) payload.price = Number(payload.price);

    const updated = FinishesRepository.update(id, payload);
    AuditLogsRepository.log({
      company_id: updated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EDICAO',
      entity: 'finishes',
      entity_id: updated.id,
      old_data: old,
      new_data: updated
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function deleteFinish(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = FinishesRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Acabamento não encontrado' });
      return;
    }
    FinishesRepository.delete(id);
    res.json({ message: 'Acabamento excluído com sucesso.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

// ==========================================
// SERVIÇOS
// ==========================================
export function listServices(req: AuthenticatedRequest, res: Response): void {
  try {
    const activeOnly = req.query.active === 'true';
    const services = ServicesRepository.findAll(activeOnly);
    res.json(services);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function createService(req: AuthenticatedRequest, res: Response): void {
  try {
    const { name, description, pricing_type, price, unit } = req.body;
    if (!name || Number(price) < 0) {
      res.status(400).json({ error: 'Nome e Preço válido (>= 0) são obrigatórios.' });
      return;
    }

    const service = ServicesRepository.create({
      company_id: req.user?.company_id || 'comp-001',
      name: name.trim(),
      description: description || '',
      pricing_type: pricing_type || 'POR_UNIDADE',
      price: Number(price),
      unit: unit || 'un',
      active: true
    });

    AuditLogsRepository.log({
      company_id: service.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'CRIACAO',
      entity: 'services',
      entity_id: service.id,
      new_data: service
    });

    res.status(201).json(service);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateService(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = ServicesRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Serviço não encontrado' });
      return;
    }

    const payload = { ...req.body };
    if (payload.price !== undefined) payload.price = Number(payload.price);

    const updated = ServicesRepository.update(id, payload);
    AuditLogsRepository.log({
      company_id: updated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EDICAO',
      entity: 'services',
      entity_id: updated.id,
      old_data: old,
      new_data: updated
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function deleteService(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = ServicesRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Serviço não encontrado' });
      return;
    }
    ServicesRepository.delete(id);
    res.json({ message: 'Serviço excluído com sucesso.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}
