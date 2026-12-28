export type NormalizedStatus = 'Terverifikasi' | 'Pending' | 'Ditolak' | 'Belum Ditinjau';

export type NavView = 'ringkasan' | 'atlet' | 'provinsi' | 'cabor' | 'official';

export type SyncSourceType = 'local' | 'gsheet' | 'upload';

export type SortField = 'timestamp' | 'name' | 'province' | 'cabor' | 'status' | 'idAtlet';
export type OfficialSortField = 'timestamp' | 'name' | 'province' | 'status' | 'idOfficial' | 'docs';
export type SortDirection = 'asc' | 'desc';

export interface AthleteRecord {
  key: string;
  rowNumber: number;
  timestampRaw: string;
  timestampMs: number;
  email: string;
  name: string;
  nameKey: string;
  birthDateRaw: string;
  birthDateDisplay: string;
  ageIn2027: number | null;
  province: string;
  caborRaw: string;
  caborMain: string;
  caborDetail: string;
  docs: {
    kartuPers: string;
    kartuPwi: string;
    ukw: string;
    ktp: string;
    foto: string;
  };
  docsCount: number;
  folderUrl: string;
  statusRaw: string;
  status: NormalizedStatus;
  notes: string;
  idAtlet: string;
  reviewUrl: string;
  fingerprint: string;
}

export interface SyncConfig {
  sourceType: SyncSourceType;
  sheetUrl: string;
  intervalSeconds: number; // 0 = manual
  uploadedFileName: string;
}

export interface SyncDiff {
  added: number;
  updated: number;
  removed: number;
  detectedAt: string;
}

export interface DashboardFilter {
  search: string;
  status: 'Semua' | NormalizedStatus;
  province: string;
  cabor: string;
  caborDetail: string;
  onlyIncompleteDocs: boolean;
}

export interface SummaryStats {
  totalEntries: number;
  uniqueAthletes: number;
  uniqueEmails: number;
  verified: number;
  pending: number;
  rejected: number;
  unreviewed: number;
  provincesCount: number;
  sportsCount: number;
  completeDocsCount: number;
  latestEntryRaw: string;
}

export interface ProvinceStat {
  province: string;
  total: number;
  uniqueAthletes: number;
  verified: number;
  pending: number;
  rejected: number;
  unreviewed: number;
  sportsCount: number;
  sharePercent: number;
}

export interface CaborSubStat {
  fullLabel: string;
  detailLabel: string;
  total: number;
  verified: number;
  pending: number;
  rejected: number;
  unreviewed: number;
}

export interface CaborStat {
  cabor: string;
  total: number;
  uniqueAthletes: number;
  provincesCount: number;
  verified: number;
  pending: number;
  rejected: number;
  unreviewed: number;
  sharePercent: number;
  subCategories: CaborSubStat[];
}

export interface OfficialRecord {
  key: string;
  rowNumber: number;
  timestampRaw: string;
  timestampMs: number;
  email: string;
  name: string;
  nameKey: string;
  whatsapp: string;
  province: string;
  docs: {
    ktp: string;
    suratKeterangan: string;
    foto: string;
  };
  docsCount: number;
  folderUrl: string;
  statusRaw: string;
  status: NormalizedStatus;
  notes: string;
  idOfficial: string;
  reviewUrl: string;
  fingerprint: string;
}

export interface OfficialFilter {
  search: string;
  status: 'Semua' | NormalizedStatus;
  province: string;
  onlyIncompleteDocs: boolean;
}

export interface OfficialSummaryStats {
  totalOfficials: number;
  uniqueEmails: number;
  verified: number;
  pending: number;
  rejected: number;
  unreviewed: number;
  provincesCount: number;
  completeDocsCount: number;
  latestEntryRaw: string;
}
