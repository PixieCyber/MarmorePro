import { createHash } from 'node:crypto';
import { getConfig } from '../config/env.js';
import type { Company } from '../types/index.js';

/**
 * Armazenamento do logotipo. Com `S3_BUCKET` definido, a imagem vai para o S3 (bucket PRIVADO: só esta API lê e grava);
 * sem ele, o logotipo continua inline no item da empresa (data-URL ≤ ~180 KB).
 * O upload passa pela API (não por URL pré-assinada) para o bucket não precisar de CORS nem de acesso público.
 */
export interface LogoStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | undefined>;
  remove(key: string): Promise<void>;
}

class S3LogoStorage implements LogoStorage {
  private async client() {
    const { S3Client } = await import('@aws-sdk/client-s3');
    const cfg = getConfig();
    return new S3Client({ region: cfg.s3Region, credentials: cfg.credentials, endpoint: cfg.s3Endpoint, forcePathStyle: !!cfg.s3Endpoint });
  }
  async put(key: string, data: Buffer, contentType: string) {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    await (await this.client()).send(new PutObjectCommand({ Bucket: getConfig().s3Bucket!, Key: key, Body: data, ContentType: contentType, CacheControl: 'private, max-age=300' }));
  }
  async get(key: string) {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    try {
      const res = await (await this.client()).send(new GetObjectCommand({ Bucket: getConfig().s3Bucket!, Key: key }));
      const bytes = await res.Body!.transformToByteArray();
      return { data: Buffer.from(bytes), contentType: res.ContentType || 'image/jpeg' };
    } catch (err) {
      if ((err as { name?: string }).name === 'NoSuchKey') return undefined;
      throw err;
    }
  }
  async remove(key: string) {
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    await (await this.client()).send(new DeleteObjectCommand({ Bucket: getConfig().s3Bucket!, Key: key }));
  }
}

let override: LogoStorage | null | undefined;
export const setLogoStorageForTests = (s: LogoStorage | null | undefined) => { override = s; };

/** `undefined` = S3 não configurado (usa o armazenamento inline). */
export function getLogoStorage(): LogoStorage | undefined {
  if (override !== undefined) return override ?? undefined;
  return getConfig().s3Bucket ? new S3LogoStorage() : undefined;
}

export const logoVersion = (key: string): string => createHash('sha256').update(key).digest('hex').slice(0, 10);

const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** Decodifica e valida um data-URL de imagem (tipo permitido e ≤ 300 KB). */
export function parseImageDataUrl(dataUrl: string): { contentType: string; data: Buffer } | undefined {
  const m = DATA_URL.exec(dataUrl);
  if (!m) return undefined;
  const data = Buffer.from(m[2], 'base64');
  if (data.length === 0 || data.length > 300_000) return undefined;
  return { contentType: m[1], data };
}

/** Versão da empresa enviada ao navegador: o logotipo do S3 vira uma URL da própria API e a chave interna não sai. */
export function presentCompany<T extends Company | undefined>(company: T): T {
  if (!company) return company;
  const { logo_key, ...rest } = company as Company;
  return { ...rest, logo: logo_key ? `/api/settings/logo?v=${logoVersion(logo_key)}` : rest.logo } as T;
}

