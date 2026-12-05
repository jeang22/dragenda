import { config } from 'dotenv';
import { join } from 'path';

const envPath = process.env.ENV_PATH || join(__dirname, '../../.env');
config({ path: envPath });

const nodeEnv = process.env.NODE_ENV || 'development';
const defaultPort = nodeEnv === 'production' ? 5050 : 5051;
const port = Number(process.env.PORT) || defaultPort;

const required = ['DATABASE_URL', 'JWT_SECRET'] as const;

required.forEach((key) => {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable ${key}`);
  }
});

export const env = {
  nodeEnv,
  port,
  host: process.env.HOST || '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL as string,
  jwtSecret: process.env.JWT_SECRET as string,
  // Auth tokens do painel. Valores aceitos: "never"/"none"/"0" para não expirar,
  // ou qualquer formato suportado pelo jsonwebtoken (ex: "24h", "30d").
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  printAgentSecret: process.env.PRINT_AGENT_SECRET || '',
  baseUrl: process.env.BASE_URL || `http://localhost:${port}`,
  ngrokUrl: process.env.NGROK_URL,
  vitePublicUrl: process.env.VITE_PUBLIC_BASE_URL || 'http://localhost:5173'
};
