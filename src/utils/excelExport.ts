import * as XLSX from 'xlsx';
import { SCHOOL_CONFIG } from '../config';
import type { ExamResult, Question } from '../types';
import { calculateItemAnalysis, getQuestionTypeLabel } from './assessment';

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet';
}

function buildWorksheet(
  rows: Array<Array<string | number>>,
  minColWidth = 10,
  maxColWidth = 44
): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const colCount = rows[0]?.length || 0;
  const cols: Array<{ wch: number }> = [];
  for (let c = 0; c < colCount; c++) {
    let width = minColWidth;
    for (let r = 0; r < rows.length; r++) {
      const val = rows[r]?.[c];
      const len = String(val ?? '').length + 2;
      if (len > width) width = len;
    }
    cols.push({ wch: Math.min(width, maxColWidth) });
  }
  ws['!cols'] = cols;
  if (rows.length > 1 && colCount > 0) {
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: rows.length - 1, c: colCount - 1 },
      }),
    };
  }
  return ws;
}

function getIntegritySummary(res: ExamResult) {
  const statusSubmit =
    res.submissionReason === 'violation_limit'
      ? 'Auto-Submit (Batas Pelanggaran 3x)'
      : res.submissionReason === 'time_up'
      ? 'Auto-Submit (Waktu Habis)'
      : 'Submit Normal';
  const catatan =
    res.terminationNote ||
    (res.violationsCount && res.violationsCount > 0
      ? `${res.violationsCount}x peringatan pindah tab`
      : 'Bersih');
  const logHistory =
    res.violationLogs && res.violationLogs.length > 0
      ? res.violationLogs.map((v) => `${v.timestamp} (${v.reason})`).join('; ')
      : '-';

  return { statusSubmit, catatan, logHistory };
}

export function exportRekapExcel(results: ExamResult[], questions: Question[]): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'No',
    'Timestamp',
    'Nama Siswa',
    'Mata Pelajaran',
    'Kelas',
    'Nomor Absen',
    'Tanggal Lahir',
    'Benar',
    'Salah',
    'Nilai',
    'Status',
    'Durasi Pengerjaan',
    'Jumlah Pelanggaran',
    'Status Pengerjaan',
    'Catatan Integritas',
  ];

  const rows = results.map((r, idx) => {
    const isPass = r.status === 'Lulus' || (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    const { statusSubmit, catatan } = getIntegritySummary(r);
    return [
      idx + 1,
      r.timestamp || '-',
      r.nama || '-',
      r.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      r.kelas || SCHOOL_CONFIG.KELAS,
      r.noAbsen || '-',
      r.tglLahir || '-',
      Number(r.benar ?? 0),
      Number(r.salah ?? 0),
      Number(r.nilai ?? 0),
      isPass ? 'Lulus' : 'Belum Lulus',
      r.durasiPengerjaan || '-',
      Number(r.violationsCount ?? 0),
      statusSubmit,
      catatan,
    ];
  });

  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheet([headers, ...rows]),
    sanitizeSheetName('Rekap Nilai')
  );

  const total = results.length;
  const passed = results.filter(
    (r) => r.status === 'Lulus' || (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP
  ).length;
  const remedial = total - passed;
  const avg =
    total > 0
      ? Math.round((results.reduce((s, r) => s + (r.nilai ?? 0), 0) / total) * 10) / 10
      : 0;
  const sorted = [...results].sort((a, b) => (b.nilai ?? 0) - (a.nilai ?? 0));
  const highest = sorted[0];
  const lowest = sorted[sorted.length - 1];
  const pengayaan = results.filter((r) => (r.nilai ?? 0) >= 90).length;
  const tuntasStandar = results.filter(
    (r) => (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP && (r.nilai ?? 0) < 90
  ).length;
  const perluRemedial = results.filter((r) => (r.nilai ?? 0) < SCHOOL_CONFIG.KKTP).length;
  const totalViolations = results.reduce(
    (s, r) => s + Number(r.violationsCount ?? 0),
    0
  );
  const autoSubmits = results.filter((r) => r.submissionReason === 'violation_limit').length;

  const statsRows: Array<Array<string | number>> = [
    ['Indikator Statistik', 'Nilai / Ringkasan', 'Keterangan'],
    ['Satuan Pendidikan', SCHOOL_CONFIG.SEKOLAH, SCHOOL_CONFIG.ALAMAT_SEKOLAH],
    ['Mata Pelajaran Utama', SCHOOL_CONFIG.MATA_PELAJARAN, `Materi: ${SCHOOL_CONFIG.MATERI}`],
    ['Kelas & KKTP Acuan', SCHOOL_CONFIG.KELAS, `KKTP Minimal: ${SCHOOL_CONFIG.KKTP}`],
    ['Total Peserta Ujian', total, 'Seluruh data siswa terekam'],
    [
      'Jumlah Tuntas (Lulus KKTP)',
      passed,
      total > 0 ? `${Math.round((passed / total) * 1000) / 10}%` : '0%',
    ],
    [
      'Jumlah Remedial (Belum Tuntas)',
      remedial,
      total > 0 ? `${Math.round((remedial / total) * 1000) / 10}%` : '0%',
    ],
    ['Rata-Rata Nilai Kelas', avg, `Batas KKTP: ${SCHOOL_CONFIG.KKTP}`],
    [
      'Nilai Tertinggi',
      highest ? Number(highest.nilai ?? 0) : 0,
      highest ? `${highest.nama} (Absen ${highest.noAbsen})` : '-',
    ],
    [
      'Nilai Terendah',
      lowest ? Number(lowest.nilai ?? 0) : 0,
      lowest ? `${lowest.nama} (Absen ${lowest.noAbsen})` : '-',
    ],
    ['Distribusi Nilai 90 - 100 (Sangat Baik)', pengayaan, 'Kategori Pengayaan'],
    [
      `Distribusi Nilai ${SCHOOL_CONFIG.KKTP} - 89 (Tuntas)`,
      tuntasStandar,
      'Memenuhi KKTP',
    ],
    [`Distribusi Nilai < ${SCHOOL_CONFIG.KKTP} (Remedial)`, perluRemedial, 'Perlu Tindak Lanjut'],
    ['Total Kejadian Pindah Tab (Pelanggaran)', totalViolations, 'Akumulasi log keamanan siswa'],
    ['Siswa Auto-Submit (Batas Pelanggaran 3x)', autoSubmits, 'Dihentikan otomatis sistem'],
  ];

  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheet(statsRows, 14, 48),
    sanitizeSheetName('Ringkasan Statistik')
  );

  const analysis = calculateItemAnalysis(questions, results);
  const analysisHeaders = [
    'No Soal',
    'Elemen / CP',
    'Topik / Materi Pokok',
    'Bentuk Soal',
    'Level Kognitif',
    'Kunci Jawaban',
    'Jumlah Benar',
    'Benar Sebagian',
    'Jumlah Salah',
    'Ketercapaian (%)',
    'Kesukaran Empiris',
    'Daya Pembeda (D)',
    'Interpretasi Daya Pembeda',
  ];

  const analysisRows = analysis.map((row) => [
    row.questionNumber,
    row.elemen,
    row.topic,
    getQuestionTypeLabel(row.type),
    row.levelKognitif,
    row.correctAnswerDisplay,
    row.correctCount,
    row.partialCount,
    row.incorrectCount,
    row.persentaseKetercapaian,
    row.klasifikasiKesukaran,
    row.dayaPembeda,
    row.interpretasiDayaPembeda,
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheet([analysisHeaders, ...analysisRows], 10, 40),
    sanitizeSheetName('Detail Jawaban & Butir')
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_Nilai_Tes_Sumatif_Kelas_${SCHOOL_CONFIG.KELAS}_${dateStr}.xlsx`);
}

export function exportAnalisisButirExcel(results: ExamResult[], questions: Question[]): void {
  const wb = XLSX.utils.book_new();
  const analysis = calculateItemAnalysis(questions, results);

  const matrixHeaders = [
    'No',
    'Absen',
    'Nama Siswa',
    'Kelas',
    ...questions.map((_, i) => `S${i + 1}`),
    'Total Benar',
    'Nilai',
    'Status',
    'Durasi',
    'Pelanggaran',
    'Waktu Submit',
  ];

  const matrixRows = results.map((res, idx) => {
    const scores = questions.map((q) => {
      const resp = res.itemResponses?.[q.id];
      return resp ? Number(resp.score) : '-';
    });
    const isPass = res.status === 'Lulus' || (res.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    return [
      idx + 1,
      res.noAbsen || '-',
      res.nama || '-',
      res.kelas || SCHOOL_CONFIG.KELAS,
      ...scores,
      Number(res.benar ?? 0),
      Number(res.nilai ?? 0),
      isPass ? 'Lulus' : 'Belum Lulus',
      res.durasiPengerjaan || '-',
      Number(res.violationsCount ?? 0),
      res.timestamp || '-',
    ];
  });

  const footerCorrect = [
    '',
    '',
    'Jumlah Benar per Soal',
    '',
    ...analysis.map((a) => a.correctCount),
    '',
    '',
    '',
    '',
    '',
    '',
  ];
  const footerPct = [
    '',
    '',
    'Ketercapaian (%)',
    '',
    ...analysis.map((a) => a.persentaseKetercapaian),
    '',
    '',
    '',
    '',
    '',
    '',
  ];
  const footerDiff = [
    '',
    '',
    'Kesukaran Empiris',
    '',
    ...analysis.map((a) => a.klasifikasiKesukaran),
    '',
    '',
    '',
    '',
    '',
    '',
  ];
  const footerDisc = [
    '',
    '',
    'Daya Pembeda (D)',
    '',
    ...analysis.map((a) => a.dayaPembeda),
    '',
    '',
    '',
    '',
    '',
    '',
  ];

  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheet(
      [matrixHeaders, ...matrixRows, footerCorrect, footerPct, footerDiff, footerDisc],
      6,
      32
    ),
    sanitizeSheetName('Matriks Jawaban')
  );

  const statHeaders = [
    'No Soal',
    'Elemen',
    'Topik / Materi Pokok',
    'Level Kognitif',
    'Kunci Jawaban',
    'Jumlah Benar',
    'Jumlah Salah',
    'Ketercapaian (%)',
    'Indeks Kesukaran (P)',
    'Klasifikasi Kesukaran',
    'Daya Pembeda (D)',
    'Interpretasi',
    'Rekomendasi',
  ];

  const statRows = analysis.map((a) => [
    a.questionNumber,
    a.elemen,
    a.topic,
    a.levelKognitif,
    a.correctAnswerDisplay,
    a.correctCount,
    a.incorrectCount,
    a.persentaseKetercapaian,
    a.indeksKesukaran,
    a.klasifikasiKesukaran,
    a.dayaPembeda,
    a.interpretasiDayaPembeda,
    a.rekomendasi,
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheet([statHeaders, ...statRows], 10, 42),
    sanitizeSheetName('Statistik Butir Soal')
  );

  const integrityHeaders = [
    'No',
    'Absen',
    'Nama Siswa',
    'Kelas',
    'Mata Pelajaran',
    'Benar',
    'Salah',
    'Nilai',
    'Status',
    'Pelanggaran',
    'Status Pengerjaan',
    'Catatan Integritas',
    'Riwayat Waktu Pelanggaran',
    'Timestamp',
  ];

  const integrityRows = results.map((res, idx) => {
    const isPass = res.status === 'Lulus' || (res.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    const { statusSubmit, catatan, logHistory } = getIntegritySummary(res);
    return [
      idx + 1,
      res.noAbsen || '-',
      res.nama || '-',
      res.kelas || SCHOOL_CONFIG.KELAS,
      res.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      Number(res.benar ?? 0),
      Number(res.salah ?? 0),
      Number(res.nilai ?? 0),
      isPass ? 'Lulus' : 'Belum Lulus',
      Number(res.violationsCount ?? 0),
      statusSubmit,
      catatan,
      logHistory,
      res.timestamp || '-',
    ];
  });

  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheet([integrityHeaders, ...integrityRows], 10, 48),
    sanitizeSheetName('Rekap Nilai & Integritas')
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(
    wb,
    `Matriks_Analisis_Butir_Soal_Kelas_${SCHOOL_CONFIG.KELAS}_${dateStr}.xlsx`
  );
}
