# AWS — DynamoDB, IAM e custos

## Tabela
- Nome: `marmorepro` (variável `DDB_TABLE_NAME`). Região sugerida: `sa-east-1` (São Paulo) ou `us-east-1` (mais barata).
- Chaves: `PK` (string) + `SK` (string). Índices: `GSI1`, `GSI2`, `GSI3` (`GSInPK`/`GSInSK`), projeção ALL.
- Capacidade: **On-Demand (PAY_PER_REQUEST)**. TTL no atributo `ttl` (tokens de recuperação e contadores de rate limit).
- Criação: `npm run db:create-table` (idempotente). Ative **Point-in-Time Recovery** no console (backup contínuo, 35 dias).
- O script **não** é executado automaticamente; você o roda quando autorizar.

## Política IAM de menor privilégio (usuário da aplicação)
Substitua `REGIAO` e `CONTA`. Sem permissão de criar/excluir tabelas — a criação usa outro usuário/admin, uma única vez.
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "MarmoreProDados",
    "Effect": "Allow",
    "Action": ["dynamodb:GetItem","dynamodb:PutItem","dynamodb:UpdateItem","dynamodb:DeleteItem",
               "dynamodb:Query","dynamodb:BatchWriteItem","dynamodb:ConditionCheckItem"],
    "Resource": ["arn:aws:dynamodb:REGIAO:CONTA:table/marmorepro",
                 "arn:aws:dynamodb:REGIAO:CONTA:table/marmorepro/index/*"]
  }]
}
```
Para e-mail (opcional) adicione: `{"Effect":"Allow","Action":"ses:SendEmail","Resource":"*"}` restrito à identidade verificada, se possível.
Crie **chaves de acesso apenas para esse usuário** e guarde-as nas variáveis da Vercel. Faça rotação periódica.

## S3 para o logotipo (opcional)
Sem S3, o logotipo (≤ ~180 KB) fica no item da empresa no DynamoDB — funciona e não custa nada a mais.
Para usar S3: crie um bucket **privado** (marque *Block all public access*; sem CORS), defina `S3_BUCKET` (e `S3_REGION`) e acrescente à política IAM da aplicação:
```json
{
  "Sid": "MarmoreProLogotipos",
  "Effect": "Allow",
  "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
  "Resource": "arn:aws:s3:::SEU-BUCKET/logos/*"
}
```
O upload e a leitura passam pela API (`PUT/GET/DELETE /api/settings/logo`), então o navegador nunca acessa o bucket. Custo: centavos por mês. Ao trocar o logotipo, o objeto antigo é removido. Esta integração foi testada apenas com armazenamento simulado (não há bucket real); valide em homologação.

## Custos estimados (On-Demand, referência — confira a calculadora AWS)
Uso típico de uma marmoraria (poucos usuários, ~300 orçamentos/mês, centenas de leituras/gravações por dia):
- Leituras/gravações: poucos centavos a ~US$ 1/mês.
- Armazenamento: os primeiros 25 GB são gratuitos no nível gratuito permanente do DynamoDB (verifique a oferta vigente).
- PITR: ~US$ 0,20 por GB-mês (banco pequeno → centavos).
- Vercel: plano gratuito (Hobby) comporta o uso; uma função serverless.
Total esperado: **dezenas de centavos a poucos dólares por mês**. Defina um alerta de orçamento no AWS Budgets.

## Antes de produção
Teste em uma conta/tabela de homologação (o desenvolvimento foi contra emulador, sem transações reais), habilite PITR,
crie o alerta de custo e confira que nenhuma chave está no repositório.
