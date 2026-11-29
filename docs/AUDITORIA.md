# Fase 1 e 2 — Diagnóstico e decisões de arquitetura

## Problemas encontrados no projeto original
| # | Problema | Gravidade | Situação |
|---|---|---|---|
| 1 | Login automático com `admin@marmoraria.com / admin123` e credenciais pré-preenchidas na tela de login | Crítica | Removido |
| 2 | Segredo JWT com valor padrão no código | Crítica | Agora obrigatório (≥ 32 caracteres) |
| 3 | Token em `localStorage` (roubável por XSS) | Alta | Cookie HttpOnly |
| 4 | Persistência em arquivo JSON / MySQL e servidor Express persistente (incompatível com Vercel) | Crítica | DynamoDB + função serverless |
| 5 | Sem recuperação de senha, sem limite de tentativas, sem expiração controlada | Alta | Implementados |
| 6 | Frete por peça não entrava no total; custos globais (mão de obra/outros) não eram persistidos; cálculo com `float` | Alta | Aritmética em centavos; fórmulas comerciais mantidas e cobertas por testes |
| 7 | Orçamento sem plano de pagamento enviado pela tela; parcelas inconsistentes com o total | Média | Plano editável, soma exata, parcelas pagas protegidas |
| 8 | Sem isolamento rígido entre empresas nas consultas | Alta | Prefixo de empresa em todas as chaves + testes |
| 9 | Navegação por estado (sem URLs), `alert`/`confirm` nativos, caminhos de imagem quebrados, imagens de 700 KB | Média | React Router, modais/toasts, imagens otimizadas |
| 10 | Dados de outra empresa fixos no PDF/tela (nome, CNPJ, endereço) | Média | Removidos; usa os dados da empresa logada |
| 11 | Página de "Arquitetura & Estoque" descrevendo MySQL (obsoleta) | Baixa | Movida para `legacy/` |
| 12 | Sem testes | Alta | 85 testes automatizados |

## Decisões
- **Autenticação própria em vez de Cognito:** preserva usuários e IDs existentes sem reimportar senhas, custo zero e menos peças. Cognito é uma boa evolução futura se for necessário login social/MFA gerenciado.
- **Tabela única DynamoDB** com agregado de orçamento numa partição (1 consulta traz tudo). Ver `DYNAMODB.md`.
- **Uma função catch-all** na Vercel (limite de funções do plano gratuito).
- **Fórmulas comerciais preservadas**; o que mudou é a precisão (centavos) e os erros de frete/custos globais, documentados acima.
- **Logotipo no banco** (data-URL pequeno) por simplicidade; S3 é a alternativa.
- Dados antigos inconsistentes (acabamento com custo sem itens) mantêm o total histórico na migração; recalculam só se o orçamento for editado.
