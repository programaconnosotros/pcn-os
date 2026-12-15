import type { TransactionClient } from '@/lib/prisma';

/**
 * Locks the user's row until the transaction ends, like `lockEvent` does with an event, and
 * returns whether the account is still there and active. Linking an identity to a user and
 * deactivating that account wait for each other: a link can't land on an account that was
 * deactivated in between. Always the first step of the transaction.
 */
export const lockUser = async (tx: TransactionClient, userId: string) => {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
  return tx.user.findUnique({ where: { id: userId }, select: { id: true, deactivatedAt: true } });
};
