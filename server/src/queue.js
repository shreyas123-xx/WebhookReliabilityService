export const QUEUE = 'deliveries';
export const connection = { host: process.env.REDIS_HOST || 'localhost', port: 6379 };
