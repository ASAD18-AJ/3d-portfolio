import { ApiError } from '../utils/ApiError.js';

export function migrationIdentity({ kind, identity }) {
  return kind === 'site_settings' ? { singletonKey: identity } : { legacyKey: identity };
}

export async function migratePortfolio({ plan, repository, apply = false }) {
  if (apply && !repository) throw new ApiError(422, 'SEED_DATABASE_REQUIRED', 'Apply requires an explicitly selected seed database.');
  const conflicts = [...plan.conflicts];
  const entries = [];
  const databaseCounts = repository ? {} : null;
  if (repository) {
    for (const kind of Object.keys(plan.sourceCounts)) databaseCounts[kind] = await repository.count(kind);
  }
  for (const item of plan.records) {
    const existing = repository ? await repository.findOne(item.kind, migrationIdentity(item)) : null;
    if (existing && await repository.count(item.kind, migrationIdentity(item)) > 1) {
      conflicts.push({ kind: item.kind, identity: item.identity, code: 'EXISTING_IDENTITY_CONFLICT' });
    }
    if (!existing && item.kind === 'projects' && repository) {
      if (await repository.findOne('projects', { slug: item.record.slug })) {
        conflicts.push({ kind: item.kind, identity: item.identity, code: 'EXISTING_SLUG_CONFLICT', slug: item.record.slug });
      }
    }
    entries.push({
      kind: item.kind, identity: item.identity,
      action: existing ? 'skip_existing' : repository ? 'insert' : 'insert_if_absent',
      status: item.record.status, hidden: item.record.hidden, reviewFlags: item.record.reviewFlags,
    });
  }
  if (apply && conflicts.length) throw new ApiError(409, 'MIGRATION_CONFLICT', 'Migration conflicts must be resolved before applying.');

  let inserted = 0;
  let skipped = entries.filter((entry) => entry.action === 'skip_existing').length;
  if (apply) {
    await repository.ensureIndexes();
    for (let index = 0; index < plan.records.length; index += 1) {
      if (entries[index].action === 'skip_existing') continue;
      const item = plan.records[index];
      try {
        await repository.insert(item.kind, item.record);
        inserted += 1;
        entries[index].action = 'inserted';
      } catch (error) {
        // A concurrent importer may win the identity's unique-index race.
        if (error?.code === 11000 && await repository.findOne(item.kind, migrationIdentity(item))) {
          skipped += 1;
          entries[index].action = 'skip_concurrent_insert';
        } else {
          throw new ApiError(409, 'MIGRATION_WRITE_FAILED', 'Import stopped. Existing data was not overwritten; inspect conflicts before rerunning.');
        }
      }
    }
  }
  const countsAfter = apply ? {} : null;
  if (apply) {
    for (const kind of Object.keys(plan.sourceCounts)) countsAfter[kind] = await repository.count(kind);
  }
  return {
    mode: apply ? 'apply' : 'dry-run', duplicateCheck: repository ? 'database-and-source' : 'source-only; existing database records not inspected',
    sourceCounts: plan.sourceCounts, databaseCounts,
    intendedCollectionCounts: apply ? countsAfter : repository ? Object.fromEntries(Object.entries(databaseCounts).map(([kind, count]) => [kind, count + entries.filter((entry) => entry.kind === kind && !entry.action.startsWith('skip')).length])) : null,
    insertsIfEmpty: plan.sourceCounts, writes: inserted, skipped,
    conflicts, warnings: plan.warnings, missingAssets: plan.missingAssets, entries,
  };
}
