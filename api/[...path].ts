import { apiHandler } from '../backend/handler.js';

/**
 * Função serverless única da Vercel: todas as rotas /api/* são resolvidas pelo roteador interno.
 * (Uma função só = menos cold starts e dentro do limite de funções do plano gratuito.)
 */
export const config = { maxDuration: 15 };

export default apiHandler;
