import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

  await knex.schema.createTable('asset_types', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
    table.string('name', 100).notNullable().unique();
    table.string('symbol', 20).notNullable().unique();
    table.text('description');
    table.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
    table.string('username', 100).notNullable().unique();
    table.string('email', 255).notNullable().unique();
    table.boolean('is_system').defaultTo(false);
    table.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('wallets', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
    table.uuid('user_id').notNullable().references('id').inTable('users');
    table.uuid('asset_type_id').notNullable().references('id').inTable('asset_types');
    table.decimal('balance', 20, 4).notNullable().defaultTo(0);
    table.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).defaultTo(knex.fn.now());
    table.unique(['user_id', 'asset_type_id']);
    table.index(['user_id']);
    table.index(['asset_type_id']);
  });

  // Add CHECK constraint for non-negative balance
  await knex.raw('ALTER TABLE wallets ADD CONSTRAINT wallets_balance_non_negative CHECK (balance >= 0)');

  await knex.schema.createTable('transactions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
    table.string('idempotency_key', 255).notNullable().unique();
    table.string('type', 50).notNullable();
    table.string('status', 20).notNullable().defaultTo('completed');
    table.decimal('amount', 20, 4).notNullable();
    table.text('description');
    table.jsonb('metadata').defaultTo('{}');
    table.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
    table.index(['idempotency_key']);
    table.index(['type']);
  });

  // Add CHECK constraints
  await knex.raw("ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('topup', 'bonus', 'spend'))");
  await knex.raw("ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('pending', 'completed', 'failed'))");
  await knex.raw('ALTER TABLE transactions ADD CONSTRAINT transactions_amount_positive CHECK (amount > 0)');

  await knex.schema.createTable('ledger_entries', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
    table.uuid('transaction_id').notNullable().references('id').inTable('transactions');
    table.uuid('wallet_id').notNullable().references('id').inTable('wallets');
    table.string('entry_type', 10).notNullable();
    table.decimal('amount', 20, 4).notNullable();
    table.decimal('balance_after', 20, 4).notNullable();
    table.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
    table.index(['transaction_id']);
    table.index(['wallet_id']);
  });

  await knex.raw("ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entry_type_check CHECK (entry_type IN ('debit', 'credit'))");
  await knex.raw('ALTER TABLE ledger_entries ADD CONSTRAINT ledger_amount_positive CHECK (amount > 0)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('ledger_entries');
  await knex.schema.dropTableIfExists('transactions');
  await knex.schema.dropTableIfExists('wallets');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('asset_types');
}
