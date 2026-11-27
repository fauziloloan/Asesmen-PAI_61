import { SCHOOL_CONFIG, STORAGE_KEYS } from '../config';
import type { ExamResult } from '../types';

export function broadcastSyncEvent(type: string, payload?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(STORAGE_KEYS.SYNC_CHANNEL);
      channel.postMessage({ type, ...payload });
      channel.close();
    }
  } catch {
    // Ignore broadcast channel unavailability
  }
}

export function getGasUrl(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (saved && saved.trim().startsWith('http')) {
      return saved.trim();
    }
  } catch {
    // Ignore storage read errors
  }
  return SCHOOL_CONFIG.GOOGLE_APPS_SCRIPT_URL;
}

export function saveGasUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEYS.GAS_URL, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEYS.GAS_URL);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getLocalResults(): ExamResult[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RESULTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalResults(results: ExamResult[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));
  } catch {
    // Ignore storage write errors
  }
}

function normalizeRemoteRecord(row: Record<string, unknown>, idx: number): ExamResult {
  const nilai = Number(row.Nilai ?? row.nilai ?? row.score ?? 0);
  const status =
    String(row.Status ?? row.status ?? '') ||
    (nilai >= SCHOOL_CONFIG.KKTP ? 'Lulus' : 'Belum Lulus');

  return {
    id: String(row.id ?? `gs-${idx}-${row.Timestamp ?? Date.now()}`),
    timestamp: String(row.Timestamp ?? row.timestamp ?? '-'),
    nama: String(row.Nama ?? row.nama ?? row.studentName ?? 'Tanpa Nama'),
    kelas: String(row.Kelas ?? row.kelas ?? SCHOOL_CONFIG.KELAS),
    noAbsen: String(row['Nomor Absen'] ?? row.noAbsen ?? row.absenNumber ?? '-'),
    tglLahir: String(row['Tanggal Lahir'] ?? row.tglLahir ?? row.birthDate ?? '-'),
    benar: Number(row.Benar ?? row.benar ?? row.correctCount ?? 0),
    salah: Number(row.Salah ?? row.salah ?? row.incorrectCount ?? 0),
    nilai,
    status,
    mataPelajaran: String(
      row['Mata Pelajaran'] ?? row.mataPelajaran ?? row._sheetSource ?? SCHOOL_CONFIG.MATA_PELAJARAN
    ),
    sekolah: String(row.Sekolah ?? row.sekolah ?? SCHOOL_CONFIG.SEKOLAH),
  };
}

export async function submitExamResult(
  result: ExamResult
): Promise<{ remoteSynced: boolean; message?: string }> {
  const existing = getLocalResults();
  saveLocalResults([result, ...existing.filter((item) => item.id !== result.id)]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sd2_exam_submitted', { detail: result }));
  }
  broadcastSyncEvent('NEW_SUBMISSION', { studentName: result.nama });

  const gasUrl = getGasUrl();
  if (!gasUrl) {
    return { remoteSynced: false, message: 'URL Google Apps Script belum dikonfigurasi.' };
  }

  try {
    const payload = {
      timestamp: result.timestamp,
      studentName: result.nama,
      nama: result.nama,
      className: result.kelas,
      kelas: result.kelas,
      absenNumber: result.noAbsen,
      noAbsen: result.noAbsen,
      birthDate: result.tglLahir,
      tglLahir: result.tglLahir,
      correctCount: result.benar,
      benar: result.benar,
      incorrectCount: result.salah,
      salah: result.salah,
      score: result.nilai,
      nilai: result.nilai,
      status: result.status,
      mataPelajaran: result.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      sekolah: result.sekolah || SCHOOL_CONFIG.SEKOLAH,
    };

    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    return { remoteSynced: true };
  } catch (err) {
    console.warn('Gagal sinkronisasi hasil ke Google Spreadsheet:', err);
    return {
      remoteSynced: false,
      message: 'Tersimpan lokal, gagal menghubungi Google Spreadsheet.',
    };
  }
}

export async function fetchAllResults(): Promise<{
  results: ExamResult[];
  source: 'remote' | 'local';
}> {
  const localResults = getLocalResults();
  const gasUrl = getGasUrl();

  if (!gasUrl) {
    return { results: localResults, source: 'local' };
  }

  try {
    const url = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}mataPelajaran=ALL&t=${Date.now()}`;
    const response = await fetch(url, { method: 'GET' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const json = await response.json();
    if (json && json.success && Array.isArray(json.data)) {
      const normalized = (json.data as Record<string, unknown>[])
        .map((row, idx) => normalizeRemoteRecord(row, idx))
        .map((remote) => {
          const matchedLocal = localResults.find(
            (loc) =>
              loc.nama.trim().toLowerCase() === remote.nama.trim().toLowerCase() &&
              (loc.timestamp === remote.timestamp || loc.noAbsen === remote.noAbsen)
          );
          return matchedLocal
            ? { ...remote, ...matchedLocal, nilai: remote.nilai, status: remote.status }
            : remote;
        });

      const localOnly = localResults.filter(
        (loc) =>
          !normalized.some(
            (rem) =>
              rem.nama.trim().toLowerCase() === loc.nama.trim().toLowerCase() &&
              (rem.timestamp === loc.timestamp || rem.noAbsen === loc.noAbsen)
          )
      );

      return { results: [...localOnly, ...normalized], source: 'remote' };
    }
    throw new Error('Format respon tidak valid');
  } catch {
    return { results: localResults, source: 'local' };
  }
}

export async function deleteSingleResult(
  timestamp: string,
  nama: string,
  mataPelajaran?: string
): Promise<void> {
  const updated = getLocalResults().filter(
    (item) => item.timestamp !== timestamp || item.nama !== nama
  );
  saveLocalResults(updated);
  broadcastSyncEvent('DATA_DELETED', { nama });

  const gasUrl = getGasUrl();
  if (!gasUrl) return;

  try {
    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete',
        timestamp,
        nama,
        studentName: nama,
        mataPelajaran: mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      }),
    });
  } catch {
    // Ignore remote error on delete
  }
}

export async function clearAllResults(
  mataPelajaran?: string,
  allSheets = false
): Promise<{ message: string }> {
  const existing = getLocalResults();
  const nextLocal =
    allSheets || !mataPelajaran
      ? []
      : existing.filter(
          (item) =>
            (item.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN).toUpperCase() !==
            mataPelajaran.toUpperCase()
        );
  saveLocalResults(nextLocal);
  broadcastSyncEvent('DATA_CLEARED');

  const gasUrl = getGasUrl();
  if (!gasUrl) {
    return { message: 'Data lokal berhasil dikosongkan.' };
  }

  try {
    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'clearAll',
        mataPelajaran: mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
        allSheets,
      }),
    });
    return {
      message: 'Perintah hapus seluruh data telah dikirim ke Google Spreadsheet.',
    };
  } catch {
    return {
      message: 'Data lokal dikosongkan, namun sinkronisasi ke Spreadsheet gagal.',
    };
  }
}
