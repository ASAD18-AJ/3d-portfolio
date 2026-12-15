import { createContentModels } from '../content.js';

export function createContentRepository(connection) {
  return createRepository(createContentModels(connection));
}

export function createRepository(models) {
  return {
    async list(kind, { filter = {}, fields, skip = 0, limit = 200, sort = { sortOrder: 1, _id: 1 } } = {}) {
      return models[kind].find(filter).select(fields?.join(' ')).sort(sort).skip(skip).limit(limit).lean();
    },
    async count(kind, filter = {}) { return models[kind].countDocuments(filter); },
    async findOne(kind, filter, { fields } = {}) { return models[kind].findOne(filter).select(fields?.join(' ')).lean(); },
    async getById(kind, id) { return models[kind].findById(id).lean(); },
    async insert(kind, record) { return (await models[kind].create(record)).toObject(); },
    async replace(kind, id, version, record) {
      const replacement = new models[kind]({ ...record, _id: id, __v: version + 1 });
      await replacement.validate();
      return models[kind].findOneAndReplace({ _id: id, __v: version }, replacement.toObject(), {
        // The complete replacement was validated above; CAS guards the write.
        returnDocument: 'after',
      }).lean();
    },
    async ensureIndexes() {
      // Explicit, additive index creation only. Never syncIndexes/drop indexes.
      for (const model of Object.values(models)) await model.createIndexes();
    },
  };
}
