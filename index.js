// ============================================
// ASOSIY SAHIFA (INDEX) — LOGIKA (OPTIMALLASHTIRILGAN)
// ============================================

let kvList = [];
let ijarachiList = [];
let jarimaMap = {};
let tolovMap = {}; // Tezkor yuklash uchun
let deleteTargetId = null;

// ---------- YORDAMCHI ----------

function pulFmt(n) { return Math.round(Number(n)).toLocaleString('uz-UZ') + " so'm"; }

function hisoblaKechganOylar(kelganSanaStr, bugunObj) {
  const kelgan = new Date(kelganSanaStr); kelgan.setHours(0,0,0,0);
  const bugun = new Date(bugunObj); bugun.setHours(0,0,0,0);
  if (bugun < kelgan) return 0;
  let yilFarq = bugun.getFullYear() - kelgan.getFullYear();
  let oyFarq = bugun.getMonth() - kelgan.getMonth();
  let kunFarq = bugun.getDate() - kelgan.getDate();
  let jamiOy = (yilFarq * 12) + oyFarq;
  if (kunFarq >= 0) jamiOy += 1;
  return jamiOy > 0 ? jamiOy : 0;
}

// ---------- MA'LUMOT YUKLASH (BITTA SO'ROV) ----------

async function malumotYukla() {
  // Barcha ma'lumotlarni parallel (bir vaqtda) yuklaymiz
  const [kvRes, ijRes, jarimaRes, tolovRes, xarajatRes] = await Promise.all([
    supabaseClient.from('kv').select('*').order('nomi'),
    supabaseClient.from('ijarachi').select('*'),
    supabaseClient.from('jarima').select('*'),
    supabaseClient.from('tolov_tarixi_yangi').select('ijarachi_id, summa, sana'),
    supabaseClient.from('xarajat').select('summa, sana').eq('bekor', false)
  ]);

  kvList = kvRes.data || [];
  ijarachiList = ijRes.data || [];
  
  jarimaMap = {};
  (jarimaRes.data || []).forEach(j => { jarimaMap[j.ijarachi_id] = j.qiymat || 0; });

  tolovMap = {};
  (tolovRes.data || []).forEach(t => {
    if (!tolovMap[t.ijarachi_id]) tolovMap[t.ijarachi_id] = 0;
    tolovMap[t.ijarachi_id] += Number(t.summa);
  });

  await boshJoyYangila();
  renderStatistika(tolovRes.data || [], xarajatRes.data || []);
  renderKvKartalari();
}

async function boshJoyYangila() {
  for (const kv of kvList) {
    const soni = ijarachiList.filter(i => i.id_kv === kv.id).length;
    const boshJoy = kv.sigimi - soni;
    if (Number(kv.bosh_joy) !== boshJoy) {
      await supabaseClient.from('kv').update({ bosh_joy: boshJoy }).eq('id', kv.id);
      kv.bosh_joy = boshJoy;
    }
  }
}

// ---------- STATISTIKA ----------

function renderStatistika(barchaTolovlar, barchaXarajatlar) {
  const bugun = new Date(); bugun.setHours(0,0,0,0);
  let yaqin = 0, qarzdor = 0;

  for (const ij of ijarachiList) {
    const kelganOylar = hisoblaKechganOylar(ij.kelgan_kun, bugun);
    const umumiyKerak = kelganOylar * Number(ij.oylik_tolov);
    const umumiyTolangan = tolovMap[ij.id] || 0;

    if (umumiyTolangan < umumiyKerak) {
      qarzdor++;
    } else {
      const kelganKun = new Date(ij.kelgan_kun).getDate();
      let tolovSanasi = new Date(bugun.getFullYear(), bugun.getMonth(), kelganKun);
      if (bugun <= tolovSanasi) {
        const farq = Math.ceil((tolovSanasi - bugun) / 86400000);
        if (farq <= 5) yaqin++;
      }
    }
  }

  document.getElementById('statJami').textContent = ijarachiList.length;
  document.getElementById('statYaqin').textContent = yaqin;
  document.getElementById('statQarzdor').textContent = qarzdor;

  // Oylik foyda
  const joriyOy = bugun.getMonth();
  const joriyYil = bugun.getFullYear();

  const oylikTushum = barchaTolovlar.filter(t => {
    const d = new Date(t.sana);
    return d.getMonth() === joriyOy && d.getFullYear() === joriyYil;
  }).reduce((s, t) => s + Number(t.summa), 0);

  const oylikXarajat = barchaXarajatlar.filter(x => {
    const d = new Date(x.sana);
    return d.getMonth() === joriyOy && d.getFullYear() === joriyYil;
  }).reduce((s, x) => s + Number(x.summa), 0);

  document.getElementById('statFoyda').textContent = pulFmt(oylikTushum - oylikXarajat);
}

// ---------- KV KARTALARI ----------

function renderKvKartalari() {
  const grid = document.getElementById('kvGrid');
  if (kvList.length === 0) {
    grid.innerHTML = '<p class="loading">Hozircha KV yo\'q.</p>';
    return;
  }

  const bugun = new Date(); bugun.setHours(0,0,0,0);
  let kvlarBilanRang = [];

  for (const kv of kvList) {
    const ijarachilar = ijarachiList.filter(i => i.id_kv === kv.id);
    let engYomonRang = 'yashil';

    for (const ij of ijarachilar) {
      if ((jarimaMap[ij.id] || 0) >= 10) { engYomonRang = 'qora'; break; }

      const kelganOylar = hisoblaKechganOylar(ij.kelgan_kun, bugun);
      const umumiyKerak = kelganOylar * Number(ij.oylik_tolov);
      const umumiyTolangan = tolovMap[ij.id] || 0;

      if (umumiyTolangan < umumiyKerak) {
        engYomonRang = 'qizil';
      } else {
        const kelganKun = new Date(ij.kelgan_kun).getDate();
        let tolovSanasi = new Date(bugun.getFullYear(), bugun.getMonth(), kelganKun);
        if (bugun <= tolovSanasi) {
          const farq = Math.ceil((tolovSanasi - bugun) / 86400000);
          if (farq <= 5 && engYomonRang !== 'qizil') engYomonRang = 'sariq';
        }
      }
    }
    kvlarBilanRang.push({ kv, rang: engYomonRang });
  }

  const tartib = { qora: 1, qizil: 2, sariq: 3, yashil: 4 };
  kvlarBilanRang.sort((a, b) => tartib[a.rang] - tartib[b.rang]);

  grid.innerHTML = kvlarBilanRang.map(item => {
    const kv = item.kv;
    const ijarachilarSoni = ijarachiList.filter(i => i.id_kv === kv.id).length;
    const boshJoy = kv.sigimi - ijarachilarSoni;
    return `
      <div class="kv-card ${item.rang}" data-id="${kv.id}">
        <div class="kv-card-actions">
          <button title="Tahrirlash" onclick="event.stopPropagation(); tahrirlaKv('${kv.id}')">✏️</button>
          <button title="O'chirish" onclick="event.stopPropagation(); ochirishKv('${kv.id}', '${kv.nomi}')">🗑️</button>
        </div>
        <h3>${kv.nomi}</h3>
        <p>👥 Sig'im: ${kv.sigimi} kishi</p>
        <p>🟢 Bo'sh joy: ${boshJoy}</p>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.kv-card').forEach(card => {
    card.addEventListener('click', () => {
      window.location.href = `ijarachi.html?id=${card.dataset.id}`;
    });
  });
}

// ---------- KV CRUD ----------

const kvModal = document.getElementById('kvModal');

document.getElementById('btnAddKv').addEventListener('click', () => {
  document.getElementById('kvModalTitle').textContent = "KV qo'shish";
  document.getElementById('kvId').value = '';
  document.getElementById('kvNomi').value = '';
  document.getElementById('kvSigimi').value = '';
  kvModal.classList.add('active');
});

function tahrirlaKv(id) {
  const kv = kvList.find(k => k.id === id);
  if (!kv) return;
  document.getElementById('kvModalTitle').textContent = "KV tahrirlash";
  document.getElementById('kvId').value = kv.id;
  document.getElementById('kvNomi').value = kv.nomi;
  document.getElementById('kvSigimi').value = kv.sigimi;
  kvModal.classList.add('active');
}

document.getElementById('kvModalClose').addEventListener('click', () => kvModal.classList.remove('active'));
document.getElementById('kvCancel').addEventListener('click', () => kvModal.classList.remove('active'));

document.getElementById('kvSave').addEventListener('click', async () => {
  const id = document.getElementById('kvId').value;
  const nomi = document.getElementById('kvNomi').value.trim();
  const sigimi = parseInt(document.getElementById('kvSigimi').value);

  if (!nomi || !sigimi || sigimi < 1) { alert("Nomi va sig'imni to'ldiring!"); return; }

  let ijarachilarSoni = 0;
  if (id) ijarachilarSoni = ijarachiList.filter(i => i.id_kv === id).length;
  const boshJoy = sigimi - ijarachilarSoni;

  if (boshJoy < 0) { alert(`Sig'im ${sigimi} dan kam! Bu KV da ${ijarachilarSoni} ta ijarachi bor.`); return; }

  if (id) await supabaseClient.from('kv').update({ nomi, sigimi, bosh_joy: boshJoy }).eq('id', id);
  else await supabaseClient.from('kv').insert({ nomi, sigimi, bosh_joy: sigimi });

  kvModal.classList.remove('active');
  malumotYukla();
});

const deleteModal = document.getElementById('deleteModal');

function ochirishKv(id, nomi) {
  deleteTargetId = id;
  document.getElementById('deleteKvNomi').textContent = nomi;
  deleteModal.classList.add('active');
}

document.getElementById('deleteCancel').addEventListener('click', () => deleteModal.classList.remove('active'));

document.getElementById('deleteConfirm').addEventListener('click', async () => {
  if (!deleteTargetId) return;
  await supabaseClient.from('kv').delete().eq('id', deleteTargetId);
  deleteModal.classList.remove('active');
  deleteTargetId = null;
  malumotYukla();
});

// ---------- ISHGA TUSHIRISH ----------

malumotYukla();
