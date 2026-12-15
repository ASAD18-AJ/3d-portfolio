import { Buffer } from 'node:buffer';
import { open, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';
import { publicFilter } from '../shared/public.service.js';
import { parseInput, text } from '../shared/validation.js';

const DEFAULT_PDF = '/Asad_Jahangir_Resume.pdf';
const MAX_SIZE = 5 * 1024 * 1024;
const pdfPath = z.string().max(150).regex(/^\/[a-zA-Z0-9_-]+\.pdf$/);
const input = z.object({
  version: z.number().int().nonnegative().nullable(),
  data: z.object({ title: text(150), assetPath: pdfPath, visible: z.boolean(), revisionDate: z.iso.date().nullable() }).strict(),
}).strict();

const missing = () => new ApiError(404, 'RESUME_UNAVAILABLE', 'The résumé PDF is unavailable.');
const stale = () => new ApiError(409, 'VERSION_CONFLICT', 'Résumé settings changed. Reload before editing.');

export async function readLocalPdf(rootPath, assetPath, loadBytes = false) {
  if (!pdfPath.safeParse(assetPath).success) throw missing();
  let handle;
  try {
    const root = await realpath(rootPath);
    const candidate = join(root, assetPath.slice(1));
    const resolved = await realpath(candidate);
    if (resolved !== candidate || dirname(resolved) !== root) throw missing();
    handle = await open(resolved, 'r');
    const info = await handle.stat();
    if (!info.isFile() || info.size < 8 || info.size > MAX_SIZE) throw missing();
    const bytes = Buffer.alloc(loadBytes ? info.size : 8);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw missing();
      offset += bytesRead;
    }
    if (!/^%PDF-\d\.\d$/.test(bytes.toString('ascii', 0, 8))) throw missing();
    return { bytes, filename: assetPath.slice(1), size: info.size };
  } catch {
    throw missing();
  } finally {
    await handle?.close().catch(() => {});
  }
}

export function createResume(connection, { root = fileURLToPath(new URL('../../../../public/', import.meta.url)) } = {}) {
  const schema = new mongoose.Schema({
    _id: { type: String, enum: ['active'], required: true },
    title: { type: String, maxlength: 150, required: true },
    assetPath: { type: String, match: /^\/[a-zA-Z0-9_-]+\.pdf$/, required: true, maxlength: 150 },
    visible: { type: Boolean, required: true },
    revisionDate: { type: String, default: null },
  }, { timestamps: true, strict: 'throw', autoCreate: false, autoIndex: false, bufferCommands: false });
  const Resume = connection.models.PortfolioResume ?? connection.model('PortfolioResume', schema, 'resume_settings');
  const selected = async (repository) => {
    const current = await Resume.findById('active').lean();
    if (current) return { ...current, version: current.__v, source: 'managed' };
    const settings = await repository.findOne('site_settings', { ...publicFilter('site_settings'), singletonKey: 'portfolio' }, { fields: ['resumeAsset'] });
    return { title: 'Résumé', assetPath: settings?.resumeAsset ?? DEFAULT_PDF, visible: true, revisionDate: null,
      version: null, source: settings?.resumeAsset ? 'site-settings' : 'bundled' };
  };
  const available = async (item) => {
    if (!item.visible) return false;
    try { await readLocalPdf(root, item.assetPath); return true; }
    catch { return false; }
  };

  return {
    async get(repository, owner = false) {
      const item = await selected(repository);
      const usable = await available(item);
      if (!owner) return usable
        ? { available: true, title: item.title, revisionDate: item.revisionDate }
        : { available: false, reason: item.visible ? 'missing' : 'hidden' };
      const { title, assetPath, visible, revisionDate, version, source } = item;
      return { title, assetPath, visible, revisionDate, version, source, available: usable };
    },
    async save(body) {
      const { version, data } = parseInput(input, body);
      const current = await Resume.findById('active').lean();
      if ((current?.__v ?? null) !== version) throw stale();
      if (data.visible || data.assetPath !== current?.assetPath) {
        try { await readLocalPdf(root, data.assetPath); }
        catch { throw new ApiError(422, 'INVALID_RESUME_ASSET', 'Choose an existing bundled PDF of at most 5 MiB.'); }
      }
      let saved;
      if (version === null) {
        try { saved = await Resume.create({ _id: 'active', ...data }); }
        catch (error) { if (error?.code === 11000) throw stale(); throw error; }
      } else {
        saved = await Resume.findOneAndUpdate({ _id: 'active', __v: version }, { $set: data, $inc: { __v: 1 } },
          { runValidators: true, returnDocument: 'after' }).lean();
        if (!saved) throw stale();
      }
      return { ...data, version: saved.__v, source: 'managed', available: await available(data) };
    },
    async download(repository, loadBytes) {
      const item = await selected(repository);
      if (!item.visible) throw missing();
      return readLocalPdf(root, item.assetPath, loadBytes);
    },
  };
}
