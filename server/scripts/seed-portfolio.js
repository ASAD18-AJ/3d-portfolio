import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { createDatabase } from '../src/config/db.js';
import { parseEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import {
  ATLAS_DEVELOPMENT_DATABASE, ATLAS_SEED_VARIABLE, localSeedTarget,
  readAtlasSeedUri, validateAtlasSeedUri, validateLocalSeedUri,
} from '../src/config/seed.js';
import { buildMigrationPlan, loadPortfolioSource } from '../src/migration/source.js';
import { migratePortfolio } from '../src/migration/migrate.js';
import { createContentRepository } from '../src/modules/shared/repository.js';
import { ApiError } from '../src/utils/ApiError.js';

export { validateLocalSeedUri } from '../src/config/seed.js';

function printPreview(label, value) {
  return new Promise((resolve, reject) => {
    process.stderr.write(`${label} ${JSON.stringify(value)}\n`, (error) => error ? reject(error) : resolve());
  });
}

export function parseSeedArguments(args) {
  let apply = false;
  let uri;
  let atlasDev = false;
  let seedEnv;
  let confirmDb;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--apply' && !apply) apply = true;
    else if (args[index] === '--local-uri' && !uri && args[index + 1]) uri = validateLocalSeedUri(args[++index]);
    else if (args[index] === '--atlas-dev' && !atlasDev) atlasDev = true;
    else if (args[index] === '--seed-env' && seedEnv === undefined && args[index + 1]) seedEnv = args[++index];
    else if (args[index] === '--confirm-db' && confirmDb === undefined && args[index + 1]) confirmDb = args[++index];
    else throw new ApiError(422, 'INVALID_ARGUMENT', 'Use documented local or Atlas development options. URI credentials in arguments and force/update/production modes are not supported.');
  }
  if (atlasDev) {
    if (uri || seedEnv !== ATLAS_SEED_VARIABLE) {
      throw new ApiError(422, 'INVALID_ARGUMENT', 'Select Atlas development explicitly with --atlas-dev --seed-env ATLAS_SEED_URI. Local and Atlas options cannot be mixed.');
    }
    if (apply && confirmDb !== ATLAS_DEVELOPMENT_DATABASE) {
      throw new ApiError(422, 'DATABASE_CONFIRMATION_REQUIRED', 'Atlas apply requires --confirm-db portfolio_cms_dev exactly.');
    }
    if (!apply && confirmDb !== undefined) throw new ApiError(422, 'INVALID_ARGUMENT', 'Database confirmation is valid only with --apply. Omit both for a read-only preview.');
    return { apply, atlasDev, seedEnv, confirmDb };
  }
  if (seedEnv !== undefined || confirmDb !== undefined) throw new ApiError(422, 'INVALID_ARGUMENT', 'Atlas options require explicit --atlas-dev mode.');
  if (apply && !uri) throw new ApiError(422, 'LOCAL_DATABASE_REQUIRED', '--apply requires --local-uri, or explicit Atlas development mode and database confirmation.');
  return { apply, uri };
}

export function summarizeSeedPreview(report) {
  return {
    validation: { status: 'passed', sourceRecords: Object.values(report.sourceCounts).reduce((sum, count) => sum + count, 0) },
    collectionChanges: Object.fromEntries(Object.entries(report.sourceCounts).map(([kind, sourceCount]) => {
      const proposedInserts = report.entries.filter((entry) => entry.kind === kind && entry.action === 'insert').length;
      const skipExisting = report.entries.filter((entry) => entry.kind === kind && entry.action === 'skip_existing').length;
      return [kind, {
        sourceCount, currentCount: report.databaseCounts?.[kind] ?? null,
        proposedInserts: report.databaseCounts ? proposedInserts : null, skipExisting,
        intendedCount: report.intendedCollectionCounts?.[kind] ?? null,
        updates: 0, deletes: 0, truncations: 0,
      }];
    })),
    proposedIndexAction: 'Add declared indexes only during apply; never drop or synchronize indexes.',
    warnings: report.warnings, missingAssets: report.missingAssets, conflicts: report.conflicts,
  };
}

export async function seedPortfolio(args, {
  environment = process.env, readEnvironmentFile,
  databaseFactory = createDatabase, repositoryFactory = createContentRepository,
  onTarget = (target) => printPreview('SEED_TARGET', target),
  onPreview = (preview) => printPreview('SEED_PREVIEW', preview),
} = {}) {
  const options = parseSeedArguments(args);
  let uri = options.uri;
  let target;
  if (options.atlasDev) {
    uri = await readAtlasSeedUri({ environment, readEnvironmentFile });
    target = validateAtlasSeedUri(uri);
  } else if (uri) target = localSeedTarget(uri);
  const plan = await buildMigrationPlan(await loadPortfolioSource());
  if (!uri) return migratePortfolio({ plan });

  // CLI callbacks print only a masked target and safe preview before any writes.
  await onTarget(target);
  const config = parseEnv({ NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: 'http://localhost:5173', LOG_LEVEL: 'silent' });
  let database;
  try { database = databaseFactory({ config, logger: createLogger(config) }); } catch {
    throw new ApiError(503, 'SEED_CONNECTION_FAILED', 'Unable to initialize the selected seed connection. No seed writes were performed.');
  }
  let failure;
  let result;
  try {
    try { await database.connect(); } catch {
      throw new ApiError(503, 'SEED_CONNECTION_FAILED', 'Unable to connect to the selected seed database. Check DNS, network access and database permissions. No seed writes were performed.');
    }
    if (database.connection.name !== target.database) {
      throw new ApiError(422, 'SEED_DATABASE_MISMATCH', 'Connected database does not match the validated seed target. No seed operations were performed.');
    }
    const repository = repositoryFactory(database.connection);
    // Read-only preflight has no write methods, even for a confirmed apply run.
    const readOnlyRepository = Object.freeze({
      count: (...values) => repository.count(...values),
      findOne: (...values) => repository.findOne(...values),
    });
    const preview = await migratePortfolio({ plan, repository: readOnlyRepository });
    const summary = summarizeSeedPreview(preview);
    await onPreview({ target, ...summary });
    if (options.apply) {
      if (preview.conflicts.length) throw new ApiError(409, 'MIGRATION_CONFLICT', 'Resolve the reported conflicts before applying. No seed writes were performed.');
      // Recheck identities on the same validated connection, then insert only.
      const applied = await migratePortfolio({ plan, repository, apply: true });
      result = { ...applied, target, ...summary };
    } else result = { ...preview, target, ...summary };
  } catch (error) {
    failure = error instanceof ApiError ? error : new ApiError(503, 'SEED_DATABASE_FAILED', 'The selected seed operation failed. Existing records were not overwritten; inspect a fresh preview before retrying.');
  } finally {
    try { await database.disconnect(); } catch {
      failure ??= new ApiError(503, 'SEED_DISCONNECT_FAILED', 'Seed database cleanup failed. Inspect a fresh preview before retrying.');
    }
  }
  if (failure) throw failure;
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPortfolio(process.argv.slice(2)).then((report) => {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (report.conflicts.length) process.exitCode = 1;
  }).catch((error) => {
    process.stderr.write(`${error instanceof ApiError ? `${error.code}: ${error.message}` : 'SEED_FAILED: Check source validation and seed prerequisites. No existing record was overwritten.'}\n`);
    process.exitCode = 1;
  });
}
