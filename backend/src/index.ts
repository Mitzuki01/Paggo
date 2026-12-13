import { PrismaClient } from '@prisma/client';
import { env } from './config/env.js';
import { createApp } from './app.js';
import {
  InMemoryUserStore,
  PrismaUserStore,
  type UserStore,
} from './repositories/userRepository.js';
import {
  InMemoryTransactionStore,
  PrismaTransactionStore,
  type TransactionStore,
} from './repositories/transactionRepository.js';
import { startBillReminderScheduler } from './utils/billReminderScheduler.js';

let prisma: PrismaClient | null = null;
let store: UserStore;
let transactions: TransactionStore;

try {
  const client = new PrismaClient();
  await client.$connect();
  prisma = client;
  store = new PrismaUserStore(client);
  transactions = new PrismaTransactionStore(client);
  console.log('Paggo API conectada ao PostgreSQL.');
} catch {
  // Sem banco, a demo local ainda sobe — com aviso bem visível.
  console.warn(
    '[paggo-backend] PostgreSQL indisponível — usando armazenamento em memória (dados se perdem ao reiniciar). ' +
      'Suba com: docker compose up -d && npx prisma migrate dev',
  );
  store = new InMemoryUserStore();
  transactions = new InMemoryTransactionStore();
}

const app = createApp(store, transactions);
// Lembretes diários de boletos no WhatsApp (só roda com Nvoip configurado).
startBillReminderScheduler(store);

const server = app.listen(env.port, () => {
  console.log(`Paggo API rodando em http://localhost:${env.port}/api`);
});

process.on('SIGINT', async () => {
  server.close();
  await prisma?.$disconnect();
  process.exit(0);
});
