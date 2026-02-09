import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    name: process.env.DB_NAME || 'wallet_service',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },
  // System account IDs (must match seed data)
  system: {
    treasuryUserId: '00000000-0000-0000-0000-000000000001',
    revenueUserId: '00000000-0000-0000-0000-000000000002',
  },
};
