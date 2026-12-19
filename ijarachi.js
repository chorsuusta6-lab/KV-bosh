// ============================================
// IJARACHI SAHIFASI — LOGIKA (TO'LIQ TUZATILGAN)
// ============================================

const params = new URLSearchParams(window.location.search);
const kvId = params.get('id');

let ijarachiList = [];
let jarimaMap = {};
let currentKv = null;
let currentDetailId = null;
let listMonthsStart = 0;

const OYLAR = ["Yanvar","Fevral","Mart","Aprel","May","Iyun","Iyul","Avgust","Sentabr","Oktyabr","Noyabr","Dekabr"];

// ---------- YORDAMCHI ----------

function pulFmt(n) {
  const raqam = Math.round(Number(n) || 0);
  const manfiy = raqam < 0;
  const abs = Math.abs(raqam);
  const str = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (manfiy ? '-' : '') + str + " so'm";
}

function formatSana(s) {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return '—';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

function kunFarqi(sana1, sana2) {
  const a = new Date(sana1); a.setHours(0,0,0,0);
  const b = new Date(sana2); b.setHours(0,0,0,0);
  return Math.floor((b - a) / 86400000);
}

// Kelgan kundan bugungacha necha oy to'lov kerak (kelgan kuni 1 oy emas)
function hisoblaKechganOylar(kelganSanaStr, bugunObj) {
  const kelgan = new Date(kelganSanaStr); kelgan.setHours(0,0,0,0);
  const bugun = new Date(bugunObj); bugun.setHours(0,0,0,0);
  if (bugun < kelgan) return 0;
  let yilFarq = bugun.getFullYear() - kelgan.getFullYear();
  let oyFarq = bugun.getMonth() - kelgan.getMonth();
  let kunFarq = bugun.getDate() - kelgan.getDate();
  let jamiOy = (yilFarq * 12) + oyFarq;
  // Faqat kelgan kundan keyin to'liq oy o'tgan bo'lsa +1
  if (kunFarq > 0) jamiOy += 1;
  return jamiOy > 0 ? jamiOy : 0;
}

// O'sha oyning kunlar soni
function oyKunlari(yil, oyIndeks) {
  return new Date(yil, oyIndeks + 1, 0).getDate();
}

// Balansni yangilash: yangilangan_vaqt dan bugungacha kunlik ayirish
function balansniYangila(ij, bugunObj) {
  const bugun = new Date(bugunObj); bugun.setHours(0,0,0,0);
  const oxirgi = ij.yangilangan_vaqt ? new Date(ij.yangilangan_vaqt) : new Date(ij.kelgan_kun);
  oxirgi.setHours(0,0,0,0);

  let balans = Number(ij.balans) || 0;

  // Agar yangilangan_vaqt yo'q bo'lsa, kelgan kundan hisoblaymiz
  if (!ij.yangilangan_vaqt) {
    const kelgan = new Date(ij.kelgan_kun); kelgan.setHours(0,0,0,0);
    let cur = new Date(kelgan);
    while (cur < bugun) {
      const kunlik = Number(ij.oylik_tolov) / oyKunlari(cur.getFullYear(), cur.getMonth());
      balans -= kunlik;
      cur.setDate(cur.getDate() + 1);
    }
    return balans;
  }

  // Yangilangan_vaqtdan bugungacha
  let cur = new Date(oxirgi);
  while (cur < bugun) {
    const kunlik = Number(ij.oylik_tolov) / oyKunlari(cur.getFullYear(), cur.getMonth());
    balans -= kunlik;
    cur.setDate(cur.getDate() + 1);
  }
  return balans;
}

// Nechi kunga yetishi
function nechiKungaYetadi(balans, oylikTolov, bugunObj) {
  const bugun = new Date(bugunObj);
  const kunlik = Number(oylikTolov) / oyKunlari(bugun.getFullYear(), bugun.getMonth());
  if (kunlik <= 0) return 0;
  return Math.floor(balans / kunlik);
}

async function rasmYukla(file, ijarachiId, turi) {
  if (!file) return null;
  const ext = file.name.split('.').pop();
  const nom = `${ijarachiId}_${turi}_${Date.now()}.${ext}`;
  const { data, error } = await supabaseClient.storage
    .from('rasmlar')
    .upload(nom, file, { cacheControl: '3600', upsert: true });
  if (error) {
    alert("Rasm yuklanmadi: " + error.message + "\n(Bucket: rasmlar, public bo'lishi kerak)");
    return null;
  }
  const { data: urlData } = supabaseClient.storage.from('rasmlar').getPublicUrl(nom);
  return urlData.publicUrl;
}

// ---------- MA'LUMOT YUKLASH ----------

async function malumotYukla() {
  if (!kvId) {
    document.getElementById('listContainer').innerHTML = '<p class="loading">KV ID topilmadi.</p>';
    return;
  }

  const { data: kvData, error: kvErr } = await supabaseClient
    .from('kv').select('*').eq('id', kvId).single();
  if (kvErr) { console.error("KV yuklash xatoligi:", kvErr); }
  if (kvData) {
    currentKv = kvData;
    document.getElementById('kvTitle').textContent = kvData.nomi + " — Ijarachilar";
  }

  const { data: ijData, error: ijErr } = await supabaseClient
    .from('ijarachi').select('*').eq('id_kv', kvId);
  if (ijErr) { console.error("Ijarachi yuklash xatoligi:", ijErr); }
  ijarachiList = ijData || [];

  const { data: jarimaData, error: jErr } = await supabaseClient.from('jarima').select('*');
  if (jErr) { console.error("Jarima yuklash xatoligi:", jErr); }
  jarimaMap = {};
  (jarimaData || []).forEach(j => {
    jarimaMap[j.ijarachi_id] = { qiymat: j.qiymat || 0, navbat_soni: j.navbat_soni || 0 };
  });

  await renderKartalar();
}

// ---------- KARTALARNI RENDER QILISH ----------

async function renderKartalar() {
  const container = document.getElementById('listContainer');
  if (ijarachiList.length === 0) {
    container.innerHTML = '<p class="loading">Ijarachi yo\'q.</p>';
    return;
  }

  const bugun = new Date(); bugun.setHours(0,0,0,0);
  const joriyOy = bugun.getMonth();
  const joriyYil = bugun.getFullYear();

  let oylar = [];
  for (let i = -1; i <= 1; i++) {
    let m = joriyOy + i; let y = joriyYil;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    oylar.push({ yil: y, oyIndeks: m, nomi: OYLAR[m] });
  }

  if (listMonthsStart !== 0) {
    let siljish = listMonthsStart * 2;
    oylar = [];
    for (let i = -1 + siljish; i <= 1 + siljish; i++) {
      let m = joriyOy + i; let y = joriyYil;
      while (m < 0) { m += 12; y--; }
      while (m > 11) { m -= 12; y++; }
      oylar.push({ yil: y, oyIndeks: m, nomi: OYLAR[m] });
    }
  }

  let ijarachilarBilanRang = [];

  for (const ij of ijarachiList) {
    const balans = balansniYangila(ij, bugun);
    const yetadi = nechiKungaYetadi(balans, ij.oylik_tolov, bugun);
    const jBall = jarimaMap[ij.id]?.qiymat || 0;

    let rang = 'yashil';
    if (jBall >= 10) {
      rang = 'qora';
    } else if (balans < 0) {
      rang = 'qizil';
    } else if (yetadi <= 3) {
      rang = 'sariq';
    }

    ijarachilarBilanRang.push({ ij, rang, balans, yetadi, jBall });
  }

  const tartib = { qora: 1, qizil: 2, sariq: 3, yashil: 4 };
  ijarachilarBilanRang.sort((a, b) => tartib[a.rang] - tartib[b.rang]);

  // To'lovlarni bir marta yuklash (oylar kesimida ko'rsatish uchun)
  const { data: barchaTolovlar, error: tErr } = await supabaseClient
    .from('tolov_tarixi_yangi').select('ijarachi_id, summa');
  if (tErr) { console.error("To'lovlar yuklash xatoligi:", tErr); }

  const tolovMap = {};
  (barchaTolovlar || []).forEach(t => {
    if (!tolovMap[t.ijarachi_id]) tolovMap[t.ijarachi_id] = 0;
    tolovMap[t.ijarachi_id] += Number(t.summa) || 0;
  });

  let html = '';
  let joriyGuruh = '';

  for (const item of ijarachilarBilanRang) {
    const ij = item.ij;
    const rang = item.rang;
    const jBall = item.jBall;

    if (joriyGuruh !== rang) {
      joriyGuruh = rang;
      const nomlar = {
        qora: '⚫ Qora — qoidabuzar',
        qizil: '🔴 Qizil — qarzdor',
        sariq: '🟡 Sariq — to\'lov vaqti yaqin',
        yashil: '🟢 Yashil — hammasi joyida'
      };
      html += `<div class="group-title ${rang}">${nomlar[rang]}</div>`;
    }

    const kelganSana = new Date(ij.kelgan_kun);
    const kelganYil = kelganSana.getFullYear();
    const kelganOy = kelganSana.getMonth();

    let oylarHtml = '';
    let qoldiqTolov = tolovMap[ij.id] || 0;

    for (const o of oylar) {
      let holatClass = 'gray';
      let holatText = '⚪ -';

      if (o.yil < kelganYil || (o.yil === kelganYil && o.oyIndeks < kelganOy)) {
        holatClass = 'green';
        holatText = '✅ -';
      } else {
        if (qoldiqTolov >= Number(ij.oylik_tolov)) {
          holatClass = 'green';
          holatText = '✅ To\'liq';
          qoldiqTolov -= Number(ij.oylik_tolov);
        } else if (qoldiqTolov > 0) {
          const kelajak = (o.yil > joriyYil || (o.yil === joriyYil && o.oyIndeks > joriyOy));
          holatClass = kelajak ? 'gray' : 'red';
          holatText = `${kelajak ? '⚪' : '❌'} ${pulFmt(Number(ij.oylik_tolov) - qoldiqTolov)}`;
          qoldiqTolov = 0;
        } else {
          const kelajak = (o.yil > joriyYil || (o.yil === joriyYil && o.oyIndeks > joriyOy));
          holatClass = kelajak ? 'gray' : 'red';
          holatText = `${kelajak ? '⚪' : '❌'} ${pulFmt(ij.oylik_tolov)}`;
        }
      }

      oylarHtml += `<div class="month-btn ${holatClass}">
        <div style="font-size:10px;opacity:0.8">${o.nomi}</div>
        <div>${holatText}</div>
      </div>`;
    }

    let jarimaHtml = '';
    if (jBall > 0) {
      jarimaHtml = `
        <div style="display:flex; align-items:center; margin-top:4px;">
          <span class="jarima-badge ${jBall >= 10 ? 'danger' : ''}">⚠️ Jarima: ${jBall} ball</span>
          <button class="btn-add-jarima" onclick="event.stopPropagation(); qoshimchaJarima('${ij.id}')">+1</button>
        </div>
      `;
    } else {
      jarimaHtml = `
        <div style="display:flex; align-items:center; margin-top:4px;">
          <span style="font-size:12px;color:#6b7280;">Jarimasiz</span>
          <button class="btn-add-jarima" onclick="event.stopPropagation(); qoshimchaJarima('${ij.id}')">+1</button>
        </div>
      `;
    }

    // Balans ko'rinishi (manfiy bo'lsa qizil)
    const balansRang = item.balans < 0 ? '#dc2626' : '#16a34a';
    const yetadiText = item.yetadi <= 0
      ? `${item.yetadi} kun`
      : `${item.yetadi} kun`;

    html += `
      <div class="ij-card-compact ${rang}" onclick="showDetail('${ij.id}')">
        <div class="ij-header-row">
          ${ij.profil_rasm ? `<img src="${ij.profil_rasm}" class="ij-avatar-small">` : `<div class="ij-avatar-small">👤</div>`}
          <div class="ij-name-box">
            <h3>${ij.ismi}</h3>
            <div class="ij-sub-text">🚪 ${ij.hona || '—'} | 🛏️ ${ij.karavat || '—'}</div>
            <div class="ij-sub-text" style="color:${balansRang};font-weight:600">
              💰 Balans: ${pulFmt(item.balans)} | ⏳ ${yetadiText}
            </div>
            ${jarimaHtml}
          </div>
        </div>

        <div class="months-slider">
          <button class="month-arrow" onclick="event.stopPropagation(); slideOylar(-1)">◀</button>
          ${oylarHtml}
          <button class="month-arrow" onclick="event.stopPropagation(); slideOylar(1)">▶</button>
        </div>

        <div class="quick-actions" onclick="event.stopPropagation()">
          ${ij.nomer ? `<button class="btn-quick btn-call" onclick="window.location.href='tel:${ij.nomer.replace(/\s/g, '')}'">📞 Qo'ng'iroq</button>` : ''}
          ${ij.telegram ? `<button class="btn-quick btn-tg" onclick="window.open('https://t.me/${ij.telegram.replace('@', '')}', '_blank')">📩 Telegram</button>` : ''}
          <button class="btn-quick btn-pay" onclick="tolovOch('${ij.id}')">💰 To'lov</button>
        </div>
      </div>
    `;
  }
  container.innerHTML = html;
}

window.slideOylar = function(yonalish) {
  listMonthsStart += yonalish;
  if (listMonthsStart > 5) listMonthsStart = 5;
  if (listMonthsStart < -5) listMonthsStart = -5;
  renderKartalar();
};

window.qoshimchaJarima = async function(id) {
  if (!confirm("Ushbu ijarachiga 1 ball jarima yozmoqchimisiz?")) return;
  const mavjud = jarimaMap[id] || { qiymat: 0, navbat_soni: 0 };
  const yangiQiymat = (mavjud.qiymat || 0) + 1;

  // Avval mavjudligini tekshiramiz (UNIQUE constraint yo'q bo'lsa ham ishlaydi)
  const { data: bor, error: selErr } = await supabaseClient
    .from('jarima').select('id').eq('ijarachi_id', id).maybeSingle();

  if (selErr) {
    alert("Jarima tekshirishda xatolik: " + selErr.message);
    return;
  }

  let err;
  if (bor) {
    const res = await supabaseClient
      .from('jarima')
      .update({ qiymat: yangiQiymat, yangilangan_vaqt: new Date().toISOString() })
      .eq('ijarachi_id', id);
    err = res.error;
  } else {
    const res = await supabaseClient
      .from('jarima')
      .insert({ ijarachi_id: id, qiymat: yangiQiymat, navbat_soni: 0, yangilangan_vaqt: new Date().toISOString() });
    err = res.error;
  }

  if (err) {
    alert("Jarima yozishda xatolik: " + err.message);
    return;
  }
  malumotYukla();
};

// ---------- ICHKI KARTA (MODAL) ----------

async function showDetail(id) {
  const ij = ijarachiList.find(i => i.id === id);
  if (!ij) return;
  currentDetailId = id;

  const bugun = new Date(); bugun.setHours(0,0,0,0);
  const joriyOy = bugun.getMonth();
  const joriyYil = bugun.getFullYear();
  const kelganSana = new Date(ij.kelgan_kun);
  const kelganYil = kelganSana.getFullYear();
  const kelganOy = kelganSana.getMonth();

  const balans = balansniYangila(ij, bugun);
  const yetadi = nechiKungaYetadi(balans, ij.oylik_tolov, bugun);

  const { data: tolovlar, error: tErr } = await supabaseClient
    .from('tolov_tarixi_yangi').select('summa').eq('ijarachi_id', ij.id);
  if (tErr) { console.error("To'lovlar xatoligi:", tErr); }
  const umumiyTolangan = (tolovlar || []).reduce((sum, t) => sum + (Number(t.summa) || 0), 0);

  // Slider bilan bir xil oylar oralig'i
  let oylar = [];
  const siljish = listMonthsStart * 2;
  for (let i = -1 + siljish; i <= 1 + siljish; i++) {
    let m = joriyOy + i; let y = joriyYil;
    while (m < 0) { m += 12; y--; }
    while (m > 11) { m -= 12; y++; }
    oylar.push({ yil: y, oyIndeks: m, nomi: OYLAR[m] });
  }

  let tolovlarHtml = '';
  let qoldiqTolov = umumiyTolangan;

  for (const o of oylar) {
    let status = '⚪ Kutilmoqda'; let color = '#6b7280';
    if (o.yil < kelganYil || (o.yil === kelganYil && o.oyIndeks < kelganOy)) {
      status = '✅ Talab qilinmaydi'; color = '#9ca3af';
    } else {
      if (qoldiqTolov >= Number(ij.oylik_tolov)) {
        status = '✅ To\'liq'; color = '#16a34a';
        qoldiqTolov -= Number(ij.oylik_tolov);
      } else if (qoldiqTolov > 0) {
        status = `❌ Qoldiq: ${pulFmt(Number(ij.oylik_tolov) - qoldiqTolov)}`;
        color = '#dc2626'; qoldiqTolov = 0;
      } else {
        status = `❌ Qoldiq: ${pulFmt(ij.oylik_tolov)}`;
        color = '#dc2626';
      }
    }
    tolovlarHtml += `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #eee;">
      <span>${o.nomi} ${o.yil}</span>
      <span style="color:${color};font-weight:600">${status}</span>
    </div>`;
  }

  const jBall = jarimaMap[ij.id]?.qiymat || 0;
  const balansRang = balans < 0 ? '#dc2626' : '#16a34a';

  document.getElementById('dTitle').textContent = ij.ismi;
  document.getElementById('dBody').innerHTML = `
    <div style="display:flex; gap:16px; margin-bottom:16px;">
      ${ij.profil_rasm
        ? `<img src="${ij.profil_rasm}" style="width:80px;height:80px;border-radius:50%;object-fit:cover;">`
        : `<div style="width:80px;height:80px;border-radius:50%;background:#e5e7eb;display:flex;justify-content:center;align-items:center;font-size:30px;">👤</div>`}
      <div>
        <p><b>Kelgan:</b> ${formatSana(ij.kelgan_kun)}</p>
        <p><b>Oylik:</b> ${pulFmt(ij.oylik_tolov)}</p>
        <p><b>Balans:</b> <span style="color:${balansRang};font-weight:700;">${pulFmt(balans)}</span></p>
        <p><b>Yetadi:</b> <span style="color:${yetadi <= 3 ? '#dc2626' : '#16a34a'};font-weight:700;">${yetadi} kun</span></p>
        <p><b>Jarima bali:</b> <span style="color:${jBall >= 10 ? '#dc2626' : '#f59e0b'};font-weight:700;">${jBall} ball</span></p>
        <p><b>Umumiy to'langan:</b> <span style="color:#16a34a">${pulFmt(umumiyTolangan)}</span></p>
      </div>
    </div>
    <p>📞 ${ij.nomer || 'Yo\'q'} | ✈️ ${ij.telegram || 'Yo\'q'}</p>
    <h4 style="margin-top:16px; margin-bottom:8px; border-bottom:2px solid #2563eb; padding-bottom:4px;">Oylar kesimida to'lov</h4>
    ${tolovlarHtml}
  `;
  document.getElementById('detailModal').classList.add('active');
}

document.getElementById('dBtnDoc').onclick = () => { if (currentDetailId) xujjatlar(currentDetailId); };
document.getElementById('dBtnEdit').onclick = () => { if (currentDetailId) tahrirla(currentDetailId); };
document.getElementById('dBtnDelete').onclick = () => { if (currentDetailId) ochirishIjarachi(currentDetailId); };

// ---------- TO'LOV QILISH ----------

function tolovOch(id) {
  const ij = ijarachiList.find(i => i.id === id);
  if (!ij) return;
  document.getElementById('detailModal').classList.remove('active');
  document.getElementById('payId').value = id;
  document.getElementById('payName').textContent = ij.ismi;
  document.getElementById('paySumma').value = ij.oylik_tolov;
  document.getElementById('payIzoh').value = '';

  const select = document.getElementById('payOy');
  select.innerHTML = '';
  const kelgan = new Date(ij.kelgan_kun);
  const bugun = new Date();
  let curYil = kelgan.getFullYear(); let curOy = kelgan.getMonth();
  const oxirgiOy = bugun.getMonth() + 2;
  const oxirgiYil = bugun.getFullYear();

  let xavfsizlik = 0;
  while ((curYil < oxirgiYil || (curYil === oxirgiYil && curOy <= oxirgiOy)) && xavfsizlik < 120) {
    const opt = document.createElement('option');
    opt.value = `${curYil}-${curOy}`;
    opt.textContent = `${OYLAR[curOy]} ${curYil}`;
    select.appendChild(opt);
    curOy++;
    if (curOy > 11) { curOy = 0; curYil++; }
    xavfsizlik++;
  }
  document.getElementById('payModal').classList.add('active');
}

document.getElementById('paySave').onclick = async () => {
  const id = document.getElementById('payId').value;
  const summa = parseFloat(document.getElementById('paySumma').value);
  const izoh = document.getElementById('payIzoh').value.trim();
  const oyVal = document.getElementById('payOy').value;

  if (!summa || summa <= 0) { alert("Summani kiriting!"); return; }
  if (!oyVal) { alert("To'lov oyini tanlang!"); return; }

  const [yil, oyIndeks] = oyVal.split('-').map(Number);
  const oyNomi = OYLAR[oyIndeks];
  const yakuniyIzoh = izoh ? `${oyNomi} oyi uchun. ${izoh}` : `${oyNomi} oyi uchun`;

  const btn = document.getElementById('paySave');
  btn.disabled = true;

  // 1) To'lov tarixiga yozish
  const { error: tErr } = await supabaseClient
    .from('tolov_tarixi_yangi')
    .insert({ ijarachi_id: id, summa, izoh: yakuniyIzoh });

  if (tErr) {
    alert("To'lov yozishda xatolik: " + tErr.message);
    btn.disabled = false;
    return;
  }

  // 2) Ijarachi balansini yangilash: eski balans + to'lov summasi
  const ij = ijarachiList.find(i => i.id === id);
  if (ij) {
    const bugun = new Date(); bugun.setHours(0,0,0,0);
    const joriyBalans = balansniYangila(ij, bugun);
    const yangiBalans = joriyBalans + summa;
    const { error: uErr } = await supabaseClient
      .from('ijarachi')
      .update({ balans: yangiBalans, yangilangan_vaqt: new Date().toISOString() })
      .eq('id', id);
    if (uErr) {
      alert("Balans yangilashda xatolik: " + uErr.message);
      btn.disabled = false;
      return;
    }
  }

  btn.disabled = false;
  document.getElementById('payModal').classList.remove('active');
  malumotYukla();
};

// ---------- QOLGAN FUNKSIYALAR ----------

document.getElementById('btnAdd').addEventListener('click', () => {
  if (currentKv && ijarachiList.length >= currentKv.sigimi) {
    alert("Sig'im to'lgan!");
    return;
  }
  document.getElementById('formTitle').textContent = "Ijarachi qo'shish";
  ['fId', 'fIsmi', 'fNomer', 'fTelegram', 'fOylik', 'fKelgan', 'fHona', 'fKaravat', 'fJarima']
    .forEach(id => document.getElementById(id).value = '');
  ['fProfil', 'fPasOld', 'fPasOrqa'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('formModal').classList.add('active');
});

function tahrirla(id) {
  document.getElementById('detailModal').classList.remove('active');
  const ij = ijarachiList.find(i => i.id === id);
  if (!ij) return;
  document.getElementById('formTitle').textContent = "Ijarachi tahrirlash";
  document.getElementById('fId').value = ij.id;
  document.getElementById('fIsmi').value = ij.ismi;
  document.getElementById('fNomer').value = ij.nomer || '';
  document.getElementById('fTelegram').value = ij.telegram || '';
  document.getElementById('fOylik').value = ij.oylik_tolov;
  document.getElementById('fKelgan').value = ij.kelgan_kun;
  document.getElementById('fHona').value = ij.hona;
  document.getElementById('fKaravat').value = ij.karavat;
  document.getElementById('fJarima').value = jarimaMap[ij.id]?.qiymat || 0;
  ['fProfil', 'fPasOld', 'fPasOrqa'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('formModal').classList.add('active');
}

document.getElementById('formSave').addEventListener('click', async () => {
  const id = document.getElementById('fId').value;
  const jarimaBall = parseInt(document.getElementById('fJarima').value) || 0;
  const ismi = document.getElementById('fIsmi').value.trim();
  if (!ismi) { alert("Ismni kiriting!"); return; }

  const btn = document.getElementById('formSave');
  btn.textContent = "Saqlanmoqda..."; btn.disabled = true;

  const bugun = new Date(); bugun.setHours(0,0,0,0);
  const data = {
    id_kv: kvId,
    ismi: ismi,
    nomer: document.getElementById('fNomer').value.trim() || null,
    telegram: document.getElementById('fTelegram').value.trim() || null,
    oylik_tolov: parseFloat(document.getElementById('fOylik').value) || 0,
    kelgan_kun: document.getElementById('fKelgan').value,
    hona: document.getElementById('fHona').value.trim(),
    karavat: document.getElementById('fKaravat').value.trim()
  };

  let yangiId = id;

  if (id) {
    // UPDATE
    const { error } = await supabaseClient.from('ijarachi').update(data).eq('id', id);
    if (error) {
      alert("Yangilashda xatolik: " + error.message);
      btn.textContent = "Saqlash"; btn.disabled = false;
      return;
    }
  } else {
    // INSERT — balansni kelgan kundan bugungacha hisoblab qo'yamiz
    const kelgan = new Date(data.kelgan_kun); kelgan.setHours(0,0,0,0);
    let boshlangichBalans = 0;
    if (!isNaN(kelgan.getTime())) {
      let cur = new Date(kelgan);
      while (cur < bugun) {
        const kunlik = Number(data.oylik_tolov) / oyKunlari(cur.getFullYear(), cur.getMonth());
        boshlangichBalans -= kunlik;
        cur.setDate(cur.getDate() + 1);
      }
    }
    const { data: yangi, error } = await supabaseClient
      .from('ijarachi')
      .insert({ ...data, balans: boshlangichBalans, yangilangan_vaqt: new Date().toISOString() })
      .select().single();
    if (error) {
      alert("Qo'shishda xatolik: " + error.message);
      btn.textContent = "Saqlash"; btn.disabled = false;
      return;
    }
    yangiId = yangi.id;
  }

  // Jarima yozish (mavjudligini tekshirib)
  const { data: borJarima, error: selErr } = await supabaseClient
    .from('jarima').select('id').eq('ijarachi_id', yangiId).maybeSingle();
  if (selErr) {
    console.error("Jarima tekshirish xatoligi:", selErr);
  } else {
    let jErr;
    if (borJarima) {
      const res = await supabaseClient
        .from('jarima')
        .update({ qiymat: jarimaBall, yangilangan_vaqt: new Date().toISOString() })
        .eq('ijarachi_id', yangiId);
      jErr = res.error;
    } else {
      const res = await supabaseClient
        .from('jarima')
        .insert({ ijarachi_id: yangiId, qiymat: jarimaBall, navbat_soni: 0, yangilangan_vaqt: new Date().toISOString() });
      jErr = res.error;
    }
    if (jErr) {
      alert("Jarima yozishda xatolik: " + jErr.message);
    }
  }

  // Rasmlar
  const profilFile = document.getElementById('fProfil').files[0];
  const pasOldFile = document.getElementById('fPasOld').files[0];
  const pasOrqaFile = document.getElementById('fPasOrqa').files[0];

  let yangilanish = {};
  if (profilFile) {
    const url = await rasmYukla(profilFile, yangiId, 'profil');
    if (url) yangilanish.profil_rasm = url;
  }
  if (pasOldFile) {
    const url = await rasmYukla(pasOldFile, yangiId, 'pasport_old');
    if (url) yangilanish.pasport_old = url;
  }
  if (pasOrqaFile) {
    const url = await rasmYukla(pasOrqaFile, yangiId, 'pasport_orqa');
    if (url) yangilanish.pasport_orqa = url;
  }

  if (Object.keys(yangilanish).length > 0) {
    const { error: rErr } = await supabaseClient
      .from('ijarachi').update(yangilanish).eq('id', yangiId);
    if (rErr) {
      alert("Rasm manzilini saqlashda xatolik: " + rErr.message);
    }
  }

  btn.textContent = "Saqlash"; btn.disabled = false;
  document.getElementById('formModal').classList.remove('active');
  malumotYukla();
});

function ochirishIjarachi(id) {
  document.getElementById('detailModal').classList.remove('active');
  const ij = ijarachiList.find(i => i.id === id);
  document.getElementById('deleteIjarachiNomi').textContent = ij?.ismi || '';
  document.getElementById('deleteModal').classList.add('active');
  document.getElementById('deleteConfirm').onclick = async () => {
    const { error } = await supabaseClient.from('ijarachi').delete().eq('id', id);
    if (error) {
      alert("O'chirishda xatolik: " + error.message);
      return;
    }
    document.getElementById('deleteModal').classList.remove('active');
    malumotYukla();
  };
}

async function xujjatlar(id) {
  document.getElementById('detailModal').classList.remove('active');
  const ij = ijarachiList.find(i => i.id === id);
  if (!ij) { alert("Ijarachi topilmadi"); return; }
  document.getElementById('docBody').innerHTML = `
    <div class="doc-item">
      <h4>Pasport oldi</h4>
      ${ij.pasport_old
        ? `<img src="${ij.pasport_old}"><a href="${ij.pasport_old}" target="_blank">📥 Yuklab olish</a>`
        : '<p>Yuklanmagan</p>'}
    </div>
    <div class="doc-item">
      <h4>Pasport orqasi</h4>
      ${ij.pasport_orqa
        ? `<img src="${ij.pasport_orqa}"><a href="${ij.pasport_orqa}" target="_blank">📥 Yuklab olish</a>`
        : '<p>Yuklanmagan</p>'}
    </div>
  `;
  document.getElementById('docModal').classList.add('active');
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => window.location.href = `${btn.dataset.page}.html?id=${kvId}`);
});

malumotYukla();
