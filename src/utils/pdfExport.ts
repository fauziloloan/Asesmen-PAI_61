import { jsPDF } from 'jspdf';
import { SCHOOL_CONFIG } from '../config';
import type { ExamResult, Question } from '../types';
import { formatIndonesianDate, generateBlueprintSummary } from './assessment';

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawKopSurat(
  doc: jsPDF,
  pageWidth: number,
  marginX: number,
  startY = 14
): number {
  let y = startY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('PEMERINTAH KABUPATEN JEMBRANA', pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  doc.text('DINAS PENDIDIKAN KEPEMUDAAN DAN OLAHRAGA', pageWidth / 2, y, {
    align: 'center',
  });
  y += 5.5;
  doc.setFontSize(13);
  doc.text(SCHOOL_CONFIG.SEKOLAH, pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(SCHOOL_CONFIG.ALAMAT_SEKOLAH, pageWidth / 2, y, { align: 'center' });
  y += 2.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  doc.line(marginX, y + 0.8, pageWidth - marginX, y + 0.8);
  return y + 6;
}

export function exportStudentResultPDF(result: ExamResult): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - 30;
  const passed = result.status === 'Lulus' || result.nilai >= SCHOOL_CONFIG.KKTP;

  let y = drawKopSurat(doc, pageWidth, 15, 15);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN HASIL TES SUMATIF PESERTA DIDIK', pageWidth / 2, y, {
    align: 'center',
  });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Mata Pelajaran: ${result.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN} • Kelas ${
      result.kelas || SCHOOL_CONFIG.KELAS
    }`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 8;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, y, contentWidth, 34, 2, 2, 'FD');

  doc.setFontSize(9.5);
  const rows: Array<[string, string]> = [
    ['Nama Peserta Didik', result.nama || '-'],
    [
      'Nomor Absen / Kelas',
      `${result.noAbsen || '-'} / Kelas ${result.kelas || SCHOOL_CONFIG.KELAS}`,
    ],
    ['Tanggal Lahir', result.tglLahir || '-'],
    ['Waktu Pengerjaan', result.timestamp || '-'],
  ];

  rows.forEach(([label, val], idx) => {
    const rowY = y + 7 + idx * 7;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(label, 20, rowY);
    doc.text(':', 63, rowY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, 67, rowY);
  });

  y += 42;

  doc.setDrawColor(passed ? 16 : 217, passed ? 185 : 119, passed ? 129 : 6);
  doc.setFillColor(passed ? 236 : 255, passed ? 253 : 251, passed ? 245 : 235);
  doc.roundedRect(15, y, contentWidth, 38, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text('NILAI AKHIR TES SUMATIF', 23, y + 10);

  doc.setFontSize(28);
  doc.setTextColor(passed ? 4 : 180, passed ? 120 : 83, passed ? 87 : 9);
  doc.text(String(result.nilai ?? 0), 23, y + 25);

  doc.setFontSize(10);
  doc.text(
    passed ? 'LULUS (MENCAPAI KKTP)' : 'BELUM LULUS (PERLU REMEDIAL)',
    60,
    y + 18
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Jawaban Benar: ${result.benar}   |   Jawaban Salah: ${result.salah}   |   KKTP: ${SCHOOL_CONFIG.KKTP}`,
    60,
    y + 26
  );

  y += 48;

  if (result.submissionReason === 'violation_limit' || (result.violationsCount ?? 0) > 0) {
    doc.setDrawColor(252, 165, 165);
    doc.setFillColor(254, 242, 242);
    doc.roundedRect(15, y, contentWidth, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28);
    const note =
      result.submissionReason === 'violation_limit'
        ? `Catatan Sistem: Ujian dihentikan otomatis karena batas pelanggaran berpindah tab (${result.violationsCount}x).`
        : `Catatan Integritas: Tercatat ${result.violationsCount}x peringatan keluar halaman/tab selama ujian.`;
    doc.text(note, 20, y + 9.5);
    y += 22;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Catatan Guru Mata Pelajaran:', 15, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const teacherNote = passed
    ? 'Capaian kompetensi sangat memuaskan. Tingkatkan terus semangat belajar, ketelitian, dan pengamalan akhlak mulia dalam kehidupan sehari-hari.'
    : 'Perlu bimbingan dan pengulangan materi terutama pada pemahaman ayat Al-Qur’an, penerapan fikih, serta penalaran akidah, akhlak, dan sejarah Islam.';
  doc.text(teacherNote, 15, y, { maxWidth: contentWidth });
  y += 22;

  const sigY = Math.max(y, 210);
  const rightX = pageWidth - 15 - 58;
  const dateStr = formatIndonesianDate();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', 20, sigY);
  doc.text('Orang Tua / Wali Siswa,', 20, sigY + 5);
  doc.text(`${SCHOOL_CONFIG.KOTA}, ${dateStr}`, rightX, sigY);
  doc.text('Guru Mata Pelajaran,', rightX, sigY + 5);

  const lineY = sigY + 26;
  doc.line(20, lineY, 66, lineY);
  doc.setFont('helvetica', 'bold');
  doc.text(SCHOOL_CONFIG.GURU, rightX, lineY - 1);
  doc.line(rightX, lineY, rightX + 52, lineY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`${SCHOOL_CONFIG.LABEL_NIP_GURU}. ${SCHOOL_CONFIG.NIP_GURU}`, rightX, lineY + 4.5);

  const safeName = (result.nama || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Hasil_Tes_Sumatif_${safeName}_Absen_${result.noAbsen || '0'}.pdf`);
}

export async function exportNaskahSoalPDF(questions: Question[]): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 30;
  let y = drawKopSurat(doc, pageWidth, 15, 14);

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 16;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${SCHOOL_CONFIG.SEKOLAH} | Naskah Soal Tes Sumatif ${SCHOOL_CONFIG.MATA_PELAJARAN} Kelas ${SCHOOL_CONFIG.KELAS}`,
        15,
        y - 5
      );
      doc.setTextColor(15, 23, 42);
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('NASKAH SOAL TES SUMATIF AKHIR SEMESTER', pageWidth / 2, y, {
    align: 'center',
  });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Mata Pelajaran : ${SCHOOL_CONFIG.MATA_PELAJARAN}`, 15, y);
  doc.text(`Kelas / Fase    : Kelas ${SCHOOL_CONFIG.KELAS} / Fase C`, 118, y);
  y += 4.5;
  doc.text(`Materi Pokok   : ${SCHOOL_CONFIG.MATERI}`, 15, y);
  doc.text('Alokasi Waktu  : 60 Menit', 118, y);
  y += 4.5;
  doc.text(`Kriteria KKTP  : ${SCHOOL_CONFIG.KKTP}`, 15, y);
  doc.text(`Jumlah Soal    : ${questions.length} Butir`, 118, y);
  y += 6;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, y, contentWidth, 12, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Petunjuk Umum:', 18, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    '1. Tulislah identitas pada lembar jawaban. 2. Kerjakan soal dengan teliti dan jujur. 3. Periksa kembali jawaban sebelum dikumpulkan.',
    18,
    y + 9,
    { maxWidth: contentWidth - 6 }
  );
  y += 17;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    let typeLabel = 'Pilihan Ganda';
    if (q.type === 'pgk') typeLabel = 'Pilihan Ganda Kompleks (>1 jawaban benar)';
    if (q.type === 'pgk_kategori') typeLabel = 'PGK Kategori (Benar / Salah)';

    doc.setTextColor(15, 118, 110);
    doc.text(`Soal No. ${i + 1} · ${q.elemen} [${typeLabel}]`, 15, y);
    doc.setTextColor(15, 23, 42);
    y += 5;

    if (q.imageUrl) {
      const dataUrl = await fetchImageAsDataUrl(q.imageUrl);
      if (dataUrl) {
        ensureSpace(54);
        try {
          doc.addImage(dataUrl, 'JPEG', 17, y, 64, 48);
          y += 50;
        } catch {
          // Ignore image embedding failure in PDF
        }
      }
      if (q.imageCaption) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        const capLines = doc.splitTextToSize(q.imageCaption, contentWidth - 4);
        doc.text(capLines, 17, y);
        y += capLines.length * 3.5 + 2;
        doc.setTextColor(15, 23, 42);
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const stemLines = doc.splitTextToSize(q.text, contentWidth);
    ensureSpace(stemLines.length * 4.5 + 14);
    doc.text(stemLines, 15, y);
    y += stemLines.length * 4.5 + 2;

    if (q.options && q.options.length > 0) {
      q.options.forEach((opt) => {
        ensureSpace(8);
        const optLines = doc.splitTextToSize(`${opt.id}. ${opt.text}`, contentWidth - 6);
        doc.text(optLines, 19, y);
        y += optLines.length * 4.2 + 1;
      });
      y += 3;
    }

    if (q.statements && q.statements.length > 0) {
      q.statements.forEach((stmt, idx) => {
        ensureSpace(9);
        const stmtLines = doc.splitTextToSize(
          `Pernyataan ${idx + 1}: ${stmt.text}   [  ] Benar   [  ] Salah`,
          contentWidth - 6
        );
        doc.text(stmtLines, 19, y);
        y += stmtLines.length * 4.4 + 1.5;
      });
      y += 3;
    }
  }

  doc.save(
    `Naskah_Soal_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}_${SCHOOL_CONFIG.SEKOLAH.replace(
      /[^a-zA-Z0-9]/g,
      '_'
    )}.pdf`
  );
}

export function exportKisiKisiPDF(questions: Question[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 24;
  const summary = generateBlueprintSummary(questions);
  let y = drawKopSurat(doc, pageWidth, 12, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('MATRIKS KISI-KISI PENULISAN SOAL TES SUMATIF', pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Kurikulum Merdeka • Mata Pelajaran: ${SCHOOL_CONFIG.MATA_PELAJARAN} • Fase C / Kelas ${SCHOOL_CONFIG.KELAS}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(12, y, contentWidth, 9, 1.5, 1.5, 'FD');

  const l1 = summary.levelDistribution.find((l) => l.level === 'L1')?.count || 0;
  const l2 = summary.levelDistribution.find((l) => l.level === 'L2')?.count || 0;
  const l3 = summary.levelDistribution.find((l) => l.level === 'L3')?.count || 0;

  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Total Soal: ${questions.length} Butir   |   Distribusi Kognitif: L1 (${l1}) · L2 (${l2}) · L3 (${l3})   |   Elemen: ${summary.elemenDistribution
      .map((e) => `${e.elemen} (${e.count})`)
      .join(', ')}`,
    16,
    y + 5.8
  );
  y += 13;

  const cols = [
    { title: 'No', width: 9, align: 'center' as const },
    { title: 'Elemen / CP', width: 34, align: 'left' as const },
    { title: 'Tujuan Pembelajaran', width: 65, align: 'left' as const },
    { title: 'Materi Pokok', width: 38, align: 'left' as const },
    { title: 'Indikator Soal', width: 81, align: 'left' as const },
    { title: 'Level', width: 14, align: 'center' as const },
    { title: 'Kesukaran', width: 18, align: 'center' as const },
    { title: 'Bentuk', width: 14, align: 'center' as const },
  ];

  const drawHeader = (headerY: number) => {
    doc.setFillColor(15, 118, 110);
    doc.rect(12, headerY, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    let x = 12;
    cols.forEach((c) => {
      const tx = c.align === 'center' ? x + c.width / 2 : x + 1.5;
      doc.text(c.title, tx, headerY + 4.7, { align: c.align });
      x += c.width;
    });
    doc.setTextColor(15, 23, 42);
  };

  drawHeader(y);
  y += 7;

  summary.blueprints.forEach((bp, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    const tpLines = doc.splitTextToSize(bp.tujuanPembelajaran, cols[2].width - 3);
    const materiLines = doc.splitTextToSize(bp.materiPokok, cols[3].width - 3);
    const indLines = doc.splitTextToSize(bp.indikatorSoal, cols[4].width - 3);
    const elemLines = doc.splitTextToSize(bp.elemen, cols[1].width - 3);
    const maxLines = Math.max(
      tpLines.length,
      materiLines.length,
      indLines.length,
      elemLines.length,
      1
    );
    const rowH = Math.max(6.5, maxLines * 3.4 + 3);

    if (y + rowH > pageHeight - 16) {
      doc.addPage();
      y = 14;
      drawHeader(y);
      y += 7;
    }

    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(12, y, contentWidth, rowH, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(12, y, contentWidth, rowH, 'S');

    let x = 12;
    const putCell = (text: string | string[], colIdx: number, bold = false) => {
      const col = cols[colIdx];
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      const tx = col.align === 'center' ? x + col.width / 2 : x + 1.5;
      doc.text(text, tx, y + 4, { align: col.align });
      x += col.width;
    };

    putCell(String(bp.noSoal), 0, true);
    putCell(elemLines, 1);
    putCell(tpLines, 2);
    putCell(materiLines, 3);
    putCell(indLines, 4);
    putCell(bp.levelKognitif, 5, true);
    putCell(bp.difficulty, 6);
    putCell(bp.bentukSoal.includes('PGK') ? 'PGK' : 'PG', 7);
    y += rowH;
  });

  if (y + 34 > pageHeight - 10) {
    doc.addPage();
    y = 16;
  } else {
    y += 8;
  }

  const dateStr = formatIndonesianDate();
  const rightX = pageWidth - 12 - 65;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Mengetahui,', 24, y);
  doc.text('Kepala Sekolah,', 24, y + 4.5);
  doc.text(`${SCHOOL_CONFIG.KOTA}, ${dateStr}`, rightX, y);
  doc.text('Guru Mata Pelajaran,', rightX, y + 4.5);

  const lineY = y + 21;
  doc.setFont('helvetica', 'bold');
  doc.text(SCHOOL_CONFIG.KEPALA_SEKOLAH, 24, lineY);
  doc.line(24, lineY + 1, 76, lineY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ${SCHOOL_CONFIG.NIP_KEPALA_SEKOLAH}`, 24, lineY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(SCHOOL_CONFIG.GURU, rightX, lineY);
  doc.line(rightX, lineY + 1, rightX + 52, lineY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${SCHOOL_CONFIG.LABEL_NIP_GURU}. ${SCHOOL_CONFIG.NIP_GURU}`, rightX, lineY + 5);

  doc.save(`Kisi_Kisi_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}.pdf`);
}

export function exportRekapNilaiPDF(results: ExamResult[]): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 24;

  const total = results.length;
  const passed = results.filter((r) => r.status === 'Lulus' || r.nilai >= SCHOOL_CONFIG.KKTP).length;
  const remedial = total - passed;
  const passPct = total > 0 ? Math.round((passed / total) * 100) : 0;
  const avg =
    total > 0 ? (results.reduce((s, r) => s + (r.nilai || 0), 0) / total).toFixed(1) : '0';
  const maxScore = total > 0 ? Math.max(...results.map((r) => r.nilai || 0)) : 0;
  const minScore = total > 0 ? Math.min(...results.map((r) => r.nilai || 0)) : 0;

  let y = drawKopSurat(doc, pageWidth, 12, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('DAFTAR REKAPITULASI NILAI HASIL TES SUMATIF', pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Mata Pelajaran: ${SCHOOL_CONFIG.MATA_PELAJARAN} • Materi: ${SCHOOL_CONFIG.MATERI} • Kelas ${SCHOOL_CONFIG.KELAS} • KKTP: ${SCHOOL_CONFIG.KKTP}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(12, y, contentWidth, 14, 1.5, 1.5, 'FD');

  const stats = [
    { label: 'Total Peserta', val: `${total} Siswa` },
    { label: 'Jumlah Lulus', val: `${passed} Siswa (${passPct}%)` },
    { label: 'Belum Lulus', val: `${remedial} Siswa` },
    { label: 'Rata-rata Nilai', val: `${avg}` },
    { label: 'Tertinggi / Terendah', val: `${maxScore} / ${minScore}` },
  ];
  const cellW = contentWidth / stats.length;
  stats.forEach((st, idx) => {
    const cx = 12 + idx * cellW + cellW / 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(st.label, cx, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(st.val, cx, y + 10.5, { align: 'center' });
  });

  doc.setTextColor(0, 0, 0);
  y += 18;

  const cols = [
    { key: 'no', title: 'No', width: 9, align: 'center' as const },
    { key: 'noAbsen', title: 'Absen', width: 13, align: 'center' as const },
    { key: 'nama', title: 'Nama Siswa', width: 56, align: 'left' as const },
    { key: 'kelas', title: 'Kelas', width: 12, align: 'center' as const },
    { key: 'benar', title: 'Benar', width: 13, align: 'center' as const },
    { key: 'salah', title: 'Salah', width: 13, align: 'center' as const },
    { key: 'nilai', title: 'Nilai', width: 14, align: 'center' as const },
    { key: 'status', title: 'Keterangan', width: 24, align: 'center' as const },
    { key: 'timestamp', title: 'Waktu Submit', width: 32, align: 'center' as const },
  ];

  const drawHeader = (hy: number) => {
    doc.setFillColor(15, 118, 110);
    doc.rect(12, hy, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    let x = 12;
    cols.forEach((c) => {
      const tx = c.align === 'center' ? x + c.width / 2 : x + 2;
      doc.text(c.title, tx, hy + 4.8, { align: c.align });
      x += c.width;
    });
    doc.setTextColor(0, 0, 0);
  };

  drawHeader(y);
  y += 7;

  if (results.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 100, 100);
    doc.text('Belum ada data nilai siswa yang tersimpan.', pageWidth / 2, y + 8, {
      align: 'center',
    });
    y += 16;
  } else {
    results.forEach((res, idx) => {
      if (y + 6.5 > pageHeight - 38) {
        doc.addPage();
        y = 15;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text('Lanjutan Rekapitulasi Nilai Siswa:', 12, y - 2);
        drawHeader(y);
        y += 7;
      }

      const even = idx % 2 === 0;
      doc.setFillColor(even ? 255 : 248, even ? 255 : 250, even ? 255 : 252);
      doc.rect(12, y, contentWidth, 6.5, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.rect(12, y, contentWidth, 6.5, 'S');

      const isPass = res.status === 'Lulus' || res.nilai >= SCHOOL_CONFIG.KKTP;
      let x = 12;
      cols.forEach((c) => {
        let txt = '';
        if (c.key === 'no') txt = String(idx + 1);
        else if (c.key === 'noAbsen') txt = String(res.noAbsen || '-');
        else if (c.key === 'nama') txt = res.nama || '-';
        else if (c.key === 'kelas') txt = res.kelas || SCHOOL_CONFIG.KELAS;
        else if (c.key === 'benar') txt = String(res.benar ?? 0);
        else if (c.key === 'salah') txt = String(res.salah ?? 0);
        else if (c.key === 'nilai') txt = String(res.nilai ?? 0);
        else if (c.key === 'status') {
          if (res.submissionReason === 'violation_limit') txt = 'Auto-Submit';
          else if ((res.violationsCount ?? 0) > 0) {
            txt = isPass
              ? `Lulus (!${res.violationsCount}x)`
              : `Remedial (!${res.violationsCount}x)`;
          } else {
            txt = isPass ? 'Lulus' : 'Remedial';
          }
        } else if (c.key === 'timestamp') {
          txt = (res.timestamp || '-').substring(0, 16);
        }

        doc.setFont('helvetica', c.key === 'nilai' ? 'bold' : 'normal');
        doc.setFontSize(7.8);
        if (c.key === 'status') {
          if (res.submissionReason === 'violation_limit') doc.setTextColor(220, 38, 38);
          else doc.setTextColor(isPass ? 22 : 185, isPass ? 101 : 28, isPass ? 52 : 28);
        } else if (c.key === 'nilai') {
          doc.setTextColor(isPass ? 15 : 185, isPass ? 23 : 28, isPass ? 42 : 28);
        } else {
          doc.setTextColor(30, 41, 59);
        }

        const tx = c.align === 'center' ? x + c.width / 2 : x + 2;
        if (c.key === 'nama') {
          const singleLine = doc.splitTextToSize(txt, c.width - 3)[0] || txt;
          doc.text(singleLine, tx, y + 4.5);
        } else {
          doc.text(txt, tx, y + 4.5, { align: c.align });
        }
        x += c.width;
      });
      doc.setTextColor(0, 0, 0);
      y += 6.5;
    });
  }

  if (y + 38 > pageHeight - 16) {
    doc.addPage();
    y = 18;
  } else {
    y += 8;
  }

  const dateStr = formatIndonesianDate();
  const rightX = pageWidth - 12 - 55;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', 20, y);
  doc.text('Kepala Sekolah,', 20, y + 4.5);
  doc.text(`${SCHOOL_CONFIG.KOTA}, ${dateStr}`, rightX, y);
  doc.text('Guru Mata Pelajaran,', rightX, y + 4.5);

  const lineY = y + 23;
  doc.setFont('helvetica', 'bold');
  doc.text(SCHOOL_CONFIG.KEPALA_SEKOLAH, 20, lineY);
  doc.line(20, lineY + 1, 70, lineY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ${SCHOOL_CONFIG.NIP_KEPALA_SEKOLAH}`, 20, lineY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(SCHOOL_CONFIG.GURU, rightX, lineY);
  doc.line(rightX, lineY + 1, rightX + 50, lineY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${SCHOOL_CONFIG.LABEL_NIP_GURU}. ${SCHOOL_CONFIG.NIP_GURU}`, rightX, lineY + 5);

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Dokumen Rekapitulasi Nilai Resmi • ${SCHOOL_CONFIG.SEKOLAH} • Dicetak otomatis sistem`,
      12,
      pageHeight - 6
    );
    doc.text(`Halaman ${p} dari ${pageCount}`, pageWidth - 12, pageHeight - 6, {
      align: 'right',
    });
  }

  doc.save(`Rekap_Nilai_Tes_Sumatif_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}.pdf`);
}
