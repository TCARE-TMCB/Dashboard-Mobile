// Scorecard IDSR Lombok -> JSON for the monitoring site. Works in node (require) and browser (window.extractScorecard).
(function (root) {
  const KABS = ['Kota Mataram', 'Lombok Barat', 'Lombok Tengah', 'Lombok Timur', 'Lombok Utara'];
  const col = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : (typeof v === 'string' && v.trim() !== '' && !isNaN(+v) ? +v : null);
  const str = v => v == null ? '' : String(v).trim();
  const kabOf = v => { const s = str(v).toLowerCase(); return KABS.find(k => k.toLowerCase() === s) || null; };
  const r2 = v => v == null ? null : Math.round(v * 1e4) / 1e4;

  function extract(XLSX, wb) {
    const sh = name => {
      const norm = x => x.replace(/\s+/g, ' ').trim().toUpperCase();
      const key = wb.SheetNames.find(n => norm(n) === name);
      if (!key) throw new Error('Sheet "' + name + '" tidak ditemukan di file.');
      const ws = wb.Sheets[key];
      if (!ws['!ref']) return [];
      const rg = XLSX.utils.decode_range(ws['!ref']); rg.s.r = 0; rg.s.c = 0;
      return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true, range: rg });
    };
    const at = (rows, r, c) => (rows[r] || [])[typeof c === 'string' ? col(c) : c];
    const out = { versi: 1, kabupaten: KABS };

    // ---- tanggal data
    try {
      const f = sh('5S 5R');
      const t = str(at(f, 3, 'D'));
      const m = t.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
      out.tanggal = m ? `${m[1]} ${m[2][0].toUpperCase()}${m[2].slice(1).toLowerCase()} ${m[3]}` : t;
      out.hari_mtd = num(at(f, 0, 'E'));
    } catch (e) { out.tanggal = ''; }
    {
      const BL = ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];
      const m = String(out.tanggal || '').toLowerCase().match(/([a-z]+)\s+(\d{4})/);
      const i = m ? BL.indexOf(m[1]) : -1;
      if (i >= 0) out.bulan = m[2] + '-' + String(i + 1).padStart(2, '0');
    }

    // ---- fundamental (SUMMARY IDSR)
    const s = sh('SUMMARY IDSR');
    let pRow = s.findIndex((r, i) => i < 40 && str(r && r[col('E')]) === 'Parameter');
    const rowOf = lbl => s.findIndex((r, i) => i > pRow && i < pRow + 30 && str(r && r[col('E')]).toLowerCase() === lbl.toLowerCase());
    const R = { target: rowOf('Target'), actual: rowOf('Actual'), m1: rowOf('Actual (M-1)'), pct: rowOf('% Target'), rr: rowOf('Run Rate'), pjp: rowOf('Outlet PJP/DS'), oa: rowOf('OA/DSA'), op: rowOf('OP/DSP') };
    out.fundamental = [];
    ['G', 'N', 'U', 'AB', 'AI', 'AP'].forEach(c0 => {
      const c = col(c0), nama = str(at(s, pRow, c));
      const cells = [];
      for (let k = 0; k < 6; k++) {
        const g = x => num(at(s, R[x], c + k));
        cells.push({ wilayah: k === 0 ? 'Lombok' : KABS[k - 1], target: g('target'), actual: g('actual'), m1: g('m1'), pct: r2(g('pct')), rr: r2(g('rr')), pjp: g('pjp'), oa: g('oa'), op: g('op') });
      }
      out.fundamental.push({ parameter: nama, data: cells });
    });
    // DS channel
    out.fundamental_ds = [];
    [['BI', 'ST DS'], ['BO', 'SO DS']].forEach(([c0, lbl]) => {
      const c = col(c0); const data = [];
      for (let k = 0; k < 3; k++) data.push({ segmen: str(at(s, pRow + 1, c + k)).replace(/\s+/g, ' '), target: num(at(s, R.target, c + k)), actual: num(at(s, R.actual, c + k)), m1: num(at(s, R.m1, c + k)), pct: r2(num(at(s, R.pct, c + k))), dsa: num(at(s, R.oa, c + k)) });
      out.fundamental_ds.push({ parameter: lbl, data });
    });

    // ---- Summary Digipos (opsional)
    try {
      const z = sh('SUMMARY DIGIPOS');
      const pz = z.findIndex((r, i) => i < 40 && str(r && r[col('E')]) === 'Parameter');
      if (pz >= 0) {
        const rz = lbl => z.findIndex((r, i) => i > pz && i < pz + 30 && str(r && r[col('E')]).toLowerCase() === lbl.toLowerCase());
        const Z = { target: rz('Target'), actual: rz('Actual'), m1: rz('Actual (M-1)'), pct: rz('% Target'), rr: rz('Run Rate'), pjp: rz('Outlet PJP/DS'), oa: rz('OA/DSA'), op: rz('OP/DSP'), oa1: rz('OA/DSA (M-1)'), op1: rz('OP/DSP (M-1)') };
        const cell = c => { const g = x => Z[x] < 0 ? null : num(at(z, Z[x], c)); return { target: g('target'), actual: g('actual'), m1: g('m1'), pct: r2(g('pct')), rr: r2(g('rr')), pjp: g('pjp'), oa: g('oa'), op: g('op'), oa1: g('oa1'), op1: g('op1') }; };
        const sum = { wilayah: [], segmen: [] };
        ['G', 'N', 'U', 'AB', 'AI', 'AP'].forEach(c0 => {
          const c = col(c0), nama = str(at(z, pz, c));
          if (!nama) return;
          const data = [];
          for (let k = 0; k < 6; k++) data.push({ wilayah: k === 0 ? 'Lombok' : KABS[k - 1], ...cell(c + k) });
          sum.wilayah.push({ parameter: nama, data });
        });
        const width = Math.max(...z.slice(pz, pz + 2).map(r => (r || []).length));
        let grp = null;
        for (let c = col('AW'); c < width; c++) {
          const h = str(at(z, pz, c)), nm = str(at(z, pz + 1, c)).replace(/\s+/g, ' ');
          if (!nm) { grp = null; continue; }
          if (h || !grp) { grp = { grup: h || (sum.segmen.length ? sum.segmen[sum.segmen.length - 1].grup : ''), items: [] }; sum.segmen.push(grp); }
          grp.items.push({ nama: nm, ...cell(c) });
        }
        if (sum.wilayah.length) out.summary = sum;
      }
    } catch (e) { /* sheet tidak ada: Summary dilewati */ }

    // ---- harian Finpay/Digipos (opsional): ST SA & ST VF per kabupaten
    try {
      const fp = sh('DAILY ST FINPAY');
      const ser = (r, c0) => { const a = []; for (let d = 0; d < 31; d++) a.push(num(at(fp, r, c0 + d)) || 0); return a; };
      out.harian_fp = [];
      for (let r = 0; r < Math.min(fp.length, 14); r++) {
        const nm = str(at(fp, r, 'D'));
        const w = /^total lombok$/i.test(nm) ? 'Lombok' : kabOf(nm);
        if (!w || out.harian_fp.some(x => x.wilayah === w)) continue;
        out.harian_fp.push({ wilayah: w, sa: ser(r, col('K')), sa_target: num(at(fp, r, 'AQ')), vf: ser(r, col('BF')), vf_target: num(at(fp, r, 'CL')) });
      }
      if (!out.harian_fp.length) delete out.harian_fp;
    } catch (e) { /* lewati */ }

    // ---- KPI SF
    const k = sh('KPI SF');
    out.sf = [];
    for (let r = 0; r < k.length; r++) {
      const kab = kabOf(at(k, r, 'X')), nama = str(at(k, r, 'Y'));
      if (!kab || !nama) continue;
      const g = c => num(at(k, r, c));
      out.sf.push({
        kabupaten: kab, nama,
        st_sa: { t: g('Z'), a: g('AA'), p: r2(g('AB')) },
        st_vf: { t: g('AD'), a: g('AE'), p: r2(g('AF')) },
        oa_sa: { t: g('AH'), a: g('AI'), p: r2(g('AJ')) },
        oa_vf: { t: g('AL'), a: g('AM'), p: r2(g('AN')) },
        omzet: { t: g('AP'), m1: g('AQ'), a: g('AR'), p: r2(g('AS')) },
        oa_growth: { t: g('AU'), a: g('AV'), p: r2(g('AW')) },
        result: r2(g('AY')), proses: r2(g('AZ')), kpi: r2(g('BA')), insentif: g('BB') || 0
      });
    }
    if (!out.sf.length) throw new Error('Data KPI SF kosong / format kolom berubah.');

    // ---- KPI DS
    const d = sh('KPI DS');
    const W = ['Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF'].map(c => num(at(d, 1, c)));
    const P = ['visit', 'so_sa', 'so_vf', 'renewal', 'indihome', 'orbit', 'halo', 'soundbox'];
    out.ds_bobot = Object.fromEntries(P.map((p, i) => [p, W[i]]));
    out.ds = [];
    for (let r = 0; r < d.length; r++) {
      const kab = kabOf(at(d, r, 'C')), nama = str(at(d, r, 'E')), tim = str(at(d, r, 'D'));
      if (!kab || !nama || !tim || num(at(d, r, 'G')) == null) continue;
      const T = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'], A = ['O', 'P', 'S', 'T', 'U', 'V', 'W', 'X'], Pc = ['Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF'];
      const o = { kabupaten: kab, tim, nama, id: str(at(d, r, 'F')), simpati: num(at(d, r, 'Q')), byu: num(at(d, r, 'R')), total: r2(num(at(d, r, 'AG'))), insentif: num(at(d, r, 'AH')) || 0 };
      P.forEach((p, i) => o[p] = { t: num(at(d, r, T[i])), a: num(at(d, r, A[i])), p: r2(num(at(d, r, Pc[i]))) });
      out.ds.push(o);
    }

    // ---- Daily SF (DAILY ST IDSR)
    const ds = sh('DAILY ST IDSR');
    const dayCols = c0 => Array.from({ length: 31 }, (_, i) => col(c0) + i);
    const series = (rows, r, c0) => dayCols(c0).map(c => num(at(rows, r, c)) || 0);
    const wk = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    out.hari = dayCols('K').map(c => str(at(ds, 0, c)));
    out.harian_kab = [];
    for (let r = 3; r < 12; r++) {
      const kab = kabOf(at(ds, r, 'D')) || (/total/i.test(str(at(ds, r, 'D'))) ? 'Lombok' : null);
      if (!kab) continue;
      out.harian_kab.push({ wilayah: kab, sa: series(ds, r, 'K'), sa_target: num(at(ds, r, 'AQ')), vf: series(ds, r, 'BH'), vf_target: num(at(ds, r, 'CN')) });
    }
    out.harian_sf = [];
    for (let r = 12; r < ds.length; r++) {
      const kab = kabOf(at(ds, r, 'C')), nama = str(at(ds, r, 'D'));
      if (!kab || !nama) continue;
      const target_harian = Object.fromEntries(wk.map((w, i) => [w, num(at(ds, r, col('E') + i)) || 0]));
      const vfNama = str(at(ds, r, 'BA'));
      out.harian_sf.push({ kabupaten: kab, nama, target_harian, sa: series(ds, r, 'K'), sa_total: num(at(ds, r, 'AP')), sa_target: num(at(ds, r, 'AQ')),
        vf: vfNama && vfNama.toLowerCase() === nama.toLowerCase() ? series(ds, r, 'BH') : null,
        vf_target_harian: Object.fromEntries(wk.map((w, i) => [w, num(at(ds, r, col('BB') + i)) || 0])), vf_total: num(at(ds, r, 'CM')), vf_target: num(at(ds, r, 'CN')) });
    }

    // ---- Daily DS (DAILY ALL DS, section iDSR)
    const da = sh('DAILY ALL DS');
    out.harian_ds_kab = [];
    for (let r = 3; r < 12; r++) {
      const kab = kabOf(at(da, r, 'CU')) || (/total/i.test(str(at(da, r, 'CU'))) ? 'Lombok' : null);
      if (!kab) continue;
      out.harian_ds_kab.push({ wilayah: kab, target: num(at(da, r, 'CV')), sa: series(da, r, 'CX') });
    }
    out.harian_ds = [];
    for (let r = 12; r < da.length; r++) {
      const kab = kabOf(at(da, r, 'C')), nama = str(at(da, r, 'CU')) || str(at(da, r, 'F'));
      if (!kab || !nama || num(at(da, r, 'CV')) == null) continue;
      out.harian_ds.push({ kabupaten: kab, tim: str(at(da, r, 'D')), status: str(at(da, r, 'E')), nama, target: num(at(da, r, 'CV')), target_harian: num(at(da, r, 'CW')), sa: series(da, r, 'CX'), total: num(at(da, r, 'ED')) });
    }

    // ---- PJP outlet (TARGET REGION)
    const tr = sh('TARGET REGION');
    const hRow = tr.findIndex((r, i) => i < 15 && str(r && r[col('F')]) === 'Nama SF');
    const pjp = {};
    let outlet = 0;
    for (let r = hRow + 1; r < tr.length; r++) {
      const nama = str(at(tr, r, 'F')), hari = str(at(tr, r, 'G')), kab = kabOf(at(tr, r, 'D'));
      if (!nama || !kab) continue;
      outlet++;
      const key = nama.toLowerCase();
      pjp[key] = pjp[key] || { nama, kabupaten: kab, hari: {}, kecamatan: {} };
      pjp[key].hari[hari] = (pjp[key].hari[hari] || 0) + 1;
      const kc = str(at(tr, r, 'E')); pjp[key].kecamatan[kc] = (pjp[key].kecamatan[kc] || 0) + 1;
    }
    out.pjp = Object.values(pjp);
    out.total_outlet = outlet;
    return out;
  }
  if (typeof module !== 'undefined') module.exports = extract; else root.extractScorecard = extract;
})(this);
