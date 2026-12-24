import {
  AthleteRecord,
  CaborStat,
  CaborSubStat,
  ProvinceStat,
  SummaryStats,
  SyncDiff,
} from '../types';
import { normalizeIdentityKey } from './csvParser';

export function computeSummaryStats(records: AthleteRecord[]): SummaryStats {
  const uniqueNames = new Set<string>();
  const uniqueEmails = new Set<string>();
  const provinces = new Set<string>();
  const sports = new Set<string>();

  let verified = 0;
  let pending = 0;
  let rejected = 0;
  let unreviewed = 0;
  let completeDocsCount = 0;
  let latestMs = -1;
  let latestEntryRaw = '';

  for (const r of records) {
    const provKey = normalizeIdentityKey(r.province);
    if (r.nameKey) uniqueNames.add(`${r.nameKey}|${provKey}`);
    if (r.email) uniqueEmails.add(r.email.toLowerCase());
    if (r.province && r.province !== 'Tidak Diketahui') provinces.add(r.province);
    if (r.caborMain && r.caborMain !== 'Tidak Diketahui') sports.add(r.caborMain);
    if (r.docsCount === 5) completeDocsCount++;

    if (r.status === 'Terverifikasi') verified++;
    else if (r.status === 'Ditolak') rejected++;
    else if (r.status === 'Pending') pending++;
    else unreviewed++;

    if (r.timestampMs > latestMs) {
      latestMs = r.timestampMs;
      latestEntryRaw = r.timestampRaw;
    }
  }

  return {
    totalEntries: records.length,
    uniqueAthletes: uniqueNames.size,
    uniqueEmails: uniqueEmails.size,
    verified,
    pending,
    rejected,
    unreviewed,
    provincesCount: provinces.size,
    sportsCount: sports.size,
    completeDocsCount,
    latestEntryRaw,
  };
}

export function computeProvinceStats(records: AthleteRecord[]): ProvinceStat[] {
  const totalAll = records.length || 1;
  const map = new Map<
    string,
    {
      total: number;
      athletes: Set<string>;
      sports: Set<string>;
      verified: number;
      pending: number;
      rejected: number;
      unreviewed: number;
    }
  >();

  for (const r of records) {
    let bucket = map.get(r.province);
    if (!bucket) {
      bucket = {
        total: 0,
        athletes: new Set(),
        sports: new Set(),
        verified: 0,
        pending: 0,
        rejected: 0,
        unreviewed: 0,
      };
      map.set(r.province, bucket);
    }
    bucket.total++;
    if (r.nameKey) bucket.athletes.add(r.nameKey);
    bucket.sports.add(r.caborMain);
    if (r.status === 'Terverifikasi') bucket.verified++;
    else if (r.status === 'Ditolak') bucket.rejected++;
    else if (r.status === 'Pending') bucket.pending++;
    else bucket.unreviewed++;
  }

  return Array.from(map.entries())
    .map(([province, b]) => ({
      province,
      total: b.total,
      uniqueAthletes: b.athletes.size,
      verified: b.verified,
      pending: b.pending,
      rejected: b.rejected,
      unreviewed: b.unreviewed,
      sportsCount: b.sports.size,
      sharePercent: (b.total / totalAll) * 100,
    }))
    .sort((a, b) => b.total - a.total || a.province.localeCompare(b.province, 'id'));
}

export function computeCaborStats(records: AthleteRecord[]): CaborStat[] {
  const totalAll = records.length || 1;
  const map = new Map<
    string,
    {
      total: number;
      athletes: Set<string>;
      provinces: Set<string>;
      verified: number;
      pending: number;
      rejected: number;
      unreviewed: number;
      subs: Map<string, CaborSubStat>;
    }
  >();

  for (const r of records) {
    let bucket = map.get(r.caborMain);
    if (!bucket) {
      bucket = {
        total: 0,
        athletes: new Set(),
        provinces: new Set(),
        verified: 0,
        pending: 0,
        rejected: 0,
        unreviewed: 0,
        subs: new Map(),
      };
      map.set(r.caborMain, bucket);
    }
    bucket.total++;
    if (r.nameKey) bucket.athletes.add(`${r.nameKey}|${normalizeIdentityKey(r.province)}`);
    bucket.provinces.add(r.province);
    if (r.status === 'Terverifikasi') bucket.verified++;
    else if (r.status === 'Ditolak') bucket.rejected++;
    else if (r.status === 'Pending') bucket.pending++;
    else bucket.unreviewed++;

    let sub = bucket.subs.get(r.caborRaw);
    if (!sub) {
      sub = {
        fullLabel: r.caborRaw,
        detailLabel: r.caborDetail,
        total: 0,
        verified: 0,
        pending: 0,
        rejected: 0,
        unreviewed: 0,
      };
      bucket.subs.set(r.caborRaw, sub);
    }
    sub.total++;
    if (r.status === 'Terverifikasi') sub.verified++;
    else if (r.status === 'Ditolak') sub.rejected++;
    else if (r.status === 'Pending') sub.pending++;
    else sub.unreviewed++;
  }

  return Array.from(map.entries())
    .map(([cabor, b]) => ({
      cabor,
      total: b.total,
      uniqueAthletes: b.athletes.size,
      provincesCount: b.provinces.size,
      verified: b.verified,
      pending: b.pending,
      rejected: b.rejected,
      unreviewed: b.unreviewed,
      sharePercent: (b.total / totalAll) * 100,
      subCategories: Array.from(b.subs.values()).sort(
        (a, c) => c.total - a.total || a.detailLabel.localeCompare(c.detailLabel, 'id')
      ),
    }))
    .sort((a, b) => b.total - a.total || a.cabor.localeCompare(b.cabor, 'id'));
}

export function computeRecordDiff(
  prev: AthleteRecord[],
  next: AthleteRecord[]
): SyncDiff | null {
  if (prev.length === 0) return null;

  const prevCounts = new Map<string, string>();
  const rowId = (r: AthleteRecord) =>
    r.idAtlet ? `ID:${r.idAtlet}:${r.caborRaw}` : `ROW:${r.timestampRaw}:${r.nameKey}:${r.caborRaw}`;

  for (const r of prev) {
    prevCounts.set(rowId(r), r.fingerprint);
  }

  let added = 0;
  let updated = 0;
  const seen = new Set<string>();

  for (const r of next) {
    const id = rowId(r);
    seen.add(id);
    const oldFp = prevCounts.get(id);
    if (oldFp === undefined) {
      added++;
    } else if (oldFp !== r.fingerprint) {
      updated++;
    }
  }

  let removed = 0;
  for (const id of prevCounts.keys()) {
    if (!seen.has(id)) removed++;
  }

  if (added === 0 && updated === 0 && removed === 0) return null;
  return {
    added,
    updated,
    removed,
    detectedAt: new Date().toISOString(),
  };
}
