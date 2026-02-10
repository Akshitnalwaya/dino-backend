import { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';

  // SAFETY: In production, only insert missing data - never delete existing data
  if (!isProduction) {
    // Clear existing data (in correct order for FK constraints) - DEVELOPMENT ONLY
    await knex('ledger_entries').del();
    await knex('transactions').del();
    await knex('wallets').del();
    await knex('users').del();
    await knex('asset_types').del();
  }

  // 1. Asset Types (use onConflict to safely handle existing data)
  await knex('asset_types').insert([
    { id: 'a0000000-0000-0000-0000-000000000001', name: 'Gold Coins', symbol: 'GC', description: 'Primary in-game currency for purchases' },
    { id: 'a0000000-0000-0000-0000-000000000002', name: 'Diamonds', symbol: 'DM', description: 'Premium currency for special items' },
    { id: 'a0000000-0000-0000-0000-000000000003', name: 'Loyalty Points', symbol: 'LP', description: 'Reward points earned through activities' },
  ]).onConflict('id').ignore();

  // 2. System Accounts
  await knex('users').insert([
    { id: '00000000-0000-0000-0000-000000000001', username: 'treasury', email: 'treasury@system.internal', is_system: true },
    { id: '00000000-0000-0000-0000-000000000002', username: 'revenue', email: 'revenue@system.internal', is_system: true },
  ]).onConflict('id').ignore();

  // 3. User Accounts
  await knex('users').insert([
    { id: 'u0000000-0000-0000-0000-000000000001', username: 'alice', email: 'alice@example.com', is_system: false },
    { id: 'u0000000-0000-0000-0000-000000000002', username: 'bob', email: 'bob@example.com', is_system: false },
  ]).onConflict('id').ignore();

  // 4. System Wallets - Treasury
  await knex('wallets').insert([
    { id: 'w0000000-0000-0000-0000-000000000001', user_id: '00000000-0000-0000-0000-000000000001', asset_type_id: 'a0000000-0000-0000-0000-000000000001', balance: 1000000 },
    { id: 'w0000000-0000-0000-0000-000000000002', user_id: '00000000-0000-0000-0000-000000000001', asset_type_id: 'a0000000-0000-0000-0000-000000000002', balance: 1000000 },
    { id: 'w0000000-0000-0000-0000-000000000003', user_id: '00000000-0000-0000-0000-000000000001', asset_type_id: 'a0000000-0000-0000-0000-000000000003', balance: 1000000 },
  ]).onConflict('id').ignore();

  // 5. System Wallets - Revenue
  await knex('wallets').insert([
    { id: 'w0000000-0000-0000-0000-000000000004', user_id: '00000000-0000-0000-0000-000000000002', asset_type_id: 'a0000000-0000-0000-0000-000000000001', balance: 0 },
    { id: 'w0000000-0000-0000-0000-000000000005', user_id: '00000000-0000-0000-0000-000000000002', asset_type_id: 'a0000000-0000-0000-0000-000000000002', balance: 0 },
    { id: 'w0000000-0000-0000-0000-000000000006', user_id: '00000000-0000-0000-0000-000000000002', asset_type_id: 'a0000000-0000-0000-0000-000000000003', balance: 0 },
  ]).onConflict('id').ignore();

  // 6. Alice's Wallets
  await knex('wallets').insert([
    { id: 'w0000000-0000-0000-0000-000000000007', user_id: 'u0000000-0000-0000-0000-000000000001', asset_type_id: 'a0000000-0000-0000-0000-000000000001', balance: 1000 },
    { id: 'w0000000-0000-0000-0000-000000000008', user_id: 'u0000000-0000-0000-0000-000000000001', asset_type_id: 'a0000000-0000-0000-0000-000000000002', balance: 50 },
    { id: 'w0000000-0000-0000-0000-000000000009', user_id: 'u0000000-0000-0000-0000-000000000001', asset_type_id: 'a0000000-0000-0000-0000-000000000003', balance: 200 },
  ]).onConflict('id').ignore();

  // 7. Bob's Wallets
  await knex('wallets').insert([
    { id: 'w0000000-0000-0000-0000-000000000010', user_id: 'u0000000-0000-0000-0000-000000000002', asset_type_id: 'a0000000-0000-0000-0000-000000000001', balance: 500 },
    { id: 'w0000000-0000-0000-0000-000000000011', user_id: 'u0000000-0000-0000-0000-000000000002', asset_type_id: 'a0000000-0000-0000-0000-000000000002', balance: 25 },
    { id: 'w0000000-0000-0000-0000-000000000012', user_id: 'u0000000-0000-0000-0000-000000000002', asset_type_id: 'a0000000-0000-0000-0000-000000000003', balance: 100 },
  ]).onConflict('id').ignore();
}
