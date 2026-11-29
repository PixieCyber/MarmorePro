/**
 * Configuração lida exclusivamente de variáveis de ambiente (nunca do frontend).
 * Nenhum segredo possui valor padrão: se faltar, a função falha com mensagem clara.
 */

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  tableName: string;
  region: string;
  dynamoEndpoint?: string;
  /** Emuladores sem suporte a TransactWriteItems (ex.: dynalite) – usado só em testes. */
  noTransactions: boolean;
  credentials?: { accessKeyId: string; secretAccessKey: string };
  jwtSecret: string;
  sessionHours: number;
  cookieName: string;
  allowedOrigins: string[];
  mailFrom?: string;
  appUrl: string;
  /** Bucket S3 privado para o logotipo (opcional). */
  s3Bucket?: string;
  s3Region: string;
  s3Endpoint?: string;
}

let cached: AppConfig | null = null;

function required(name: string, value: string | undefined): string {
  if (!value || !value.trim()) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }
  return value.trim();
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production' || env.VERCEL_ENV === 'production';

  const jwtSecret = required('JWT_SECRET', env.JWT_SECRET);
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres (use: openssl rand -base64 48).');
  }

  // Vercel reserva nomes AWS_*; por isso aceitamos prefixo próprio, com fallback à cadeia padrão do SDK.
  const accessKeyId = env.DDB_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = env.DDB_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY;

  return {
    nodeEnv,
    isProduction,
    tableName: env.DDB_TABLE_NAME || 'marmorepro',
    region: env.DDB_REGION || env.AWS_REGION || 'sa-east-1',
    dynamoEndpoint: env.DDB_ENDPOINT || undefined,
    noTransactions: env.DDB_NO_TRANSACTIONS === 'true',
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
    jwtSecret,
    sessionHours: Math.max(1, Number(env.SESSION_HOURS) || 8),
    cookieName: isProduction ? '__Host-marmorepro_session' : 'marmorepro_session',
    allowedOrigins: (env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    mailFrom: env.MAIL_FROM || undefined,
    appUrl: (env.APP_URL || '').replace(/\/$/, ''),
    s3Bucket: env.S3_BUCKET || undefined,
    s3Region: env.S3_REGION || env.DDB_REGION || env.AWS_REGION || 'sa-east-1',
    s3Endpoint: env.S3_ENDPOINT || undefined
  };
}

export function getConfig(): AppConfig {
  if (!cached) cached = loadConfig();
  return cached;
}

/** Usado em testes para trocar a configuração. */
export function resetConfigForTests(): void {
  cached = null;
}
