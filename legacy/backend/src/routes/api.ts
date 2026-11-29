import { Router } from 'express';
import { login, getCurrentUser } from '../controllers/authController.js';
import { 
  listCustomers, 
  getCustomerById, 
  createCustomer, 
  updateCustomer, 
  deleteCustomer 
} from '../controllers/customerController.js';
import { 
  listMaterials, 
  createMaterial, 
  updateMaterial, 
  deleteMaterial,
  listFinishes, 
  createFinish, 
  updateFinish, 
  deleteFinish,
  listServices, 
  createService, 
  updateService, 
  deleteService 
} from '../controllers/catalogController.js';
import { 
  calculatePreview, 
  listQuotes, 
  getQuoteById, 
  createQuote, 
  updateQuote, 
  duplicateQuote, 
  updateQuoteStatus, 
  deleteQuote 
} from '../controllers/quoteController.js';
import { getDashboardData } from '../controllers/dashboardController.js';
import { getFinanceOverview, updatePaymentStatus } from '../controllers/financeController.js';
import { 
  listInstallations, 
  createInstallation, 
  updateInstallation,
  getCompanySettings, 
  updateCompanySettings, 
  listAuditLogs 
} from '../controllers/settingsController.js';
import { authMiddleware, requireRole } from '../middlewares/auth.js';

const router = Router();

// Public routes
router.post('/auth/login', login);

// Protected routes (require JWT)
router.use(authMiddleware as any);

router.get('/auth/me', getCurrentUser as any);

// Dashboard
router.get('/dashboard', getDashboardData as any);

// Customers
router.get('/customers', listCustomers as any);
router.get('/customers/:id', getCustomerById as any);
router.post('/customers', createCustomer as any);
router.put('/customers/:id', updateCustomer as any);
router.delete('/customers/:id', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, deleteCustomer as any);

// Materials (Catalog)
router.get('/materials', listMaterials as any);
router.post('/materials', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, createMaterial as any);
router.put('/materials/:id', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, updateMaterial as any);
router.delete('/materials/:id', requireRole(['ADMIN']) as any, deleteMaterial as any);

// Finishes
router.get('/finishes', listFinishes as any);
router.post('/finishes', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, createFinish as any);
router.put('/finishes/:id', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, updateFinish as any);
router.delete('/finishes/:id', requireRole(['ADMIN']) as any, deleteFinish as any);

// Services
router.get('/services', listServices as any);
router.post('/services', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, createService as any);
router.put('/services/:id', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, updateService as any);
router.delete('/services/:id', requireRole(['ADMIN']) as any, deleteService as any);

// Quotes & Calculations
router.post('/quotes/calculate', calculatePreview as any);
router.get('/quotes', listQuotes as any);
router.get('/quotes/:id', getQuoteById as any);
router.post('/quotes', createQuote as any);
router.put('/quotes/:id', updateQuote as any);
router.delete('/quotes/:id', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, deleteQuote as any);
router.post('/quotes/:id/duplicate', duplicateQuote as any);
router.patch('/quotes/:id/status', updateQuoteStatus as any);

// Finance
router.get('/finance', getFinanceOverview as any);
router.patch('/finance/payments/:id/status', requireRole(['ADMIN', 'ORCAMENTISTA']) as any, updatePaymentStatus as any);

// Installations
router.get('/installations', listInstallations as any);
router.post('/installations', createInstallation as any);
router.put('/installations/:id', updateInstallation as any);

// Settings & Company
router.get('/settings', getCompanySettings as any);
router.put('/settings', requireRole(['ADMIN']) as any, updateCompanySettings as any);

// Audit Logs (Admin only)
router.get('/audit-logs', requireRole(['ADMIN']) as any, listAuditLogs as any);

export default router;
