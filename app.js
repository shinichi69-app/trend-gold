/* ============================================================
   Gold Trading Analyzer & Sharing App
   - บันทึกเทรด + วิเคราะห์สถิติ
   - Risk Calculator สำหรับ Gold (XAUUSD)
   - แชร์ระบบเทรด (LocalStorage)
   ============================================================ */

// -------- Utilities --------
const $ = (id) => document.getElementById(id);
const STORAGE_TRADES = 'gold_trades_v1';
const STORAGE_SYSTEMS = 'gold_systems_v1';

// -------- Tab Navigation --------
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    $(btn.dataset.tab).classList.add('active');
  });
});

// ============================================================
// 1) TRADES
// ============================================================
let trades = JSON.parse(localStorage.getItem(STORAGE_TRADES) || '[]');

function saveTrades() {
  localStorage.setItem(STORAGE_TRADES, JSON.stringify(trades));
}

// Gold contract size: 1 lot = 100 oz → 1 pip (0.01) = $1 per 0.01 lot ต่อ 0.01 ราคา
// จริงๆ แล้ว 1 pip ของ gold = $0.01 → มูลค่า = lot * 100 * 0.01 = lot * 1 USD ต่อ 0.01 ราคา
// เพื่อความเรียบง่าย: ใช้ $1 ต่อ pip ต่อ 1 lot

function calcPL(trade) {
  const { direction, entry, exit, lot } = trade;
  const diff = direction === 'BUY' ? (exit - entry) : (entry - exit);
  // 1 lot = 100 oz, P/L = diff * 100 * lot
  return +(diff * 100 * lot).toFixed(2);
}

function addTrade(e) {
  e.preventDefault();
  const t = {
    id: Date.now(),
    date: $('date').value,
    direction: $('direction').value,
    entry: +$('entry').value,
    exit: +$('exit').value,
    lot: +$('lot').value,
    sl: +$('sl').value,
    tp: +$('tp').value,
  };
  t.pl = calcPL(t);
  t.rr = +(t.tp / t.sl).toFixed(2);
  trades.push(t);
  saveTrades();
  render();
  e.target.reset();
  $('lot').value = '0.01';
}

function deleteTrade(id) {
  trades = trades.filter(t => t.id !== id);
  saveTrades();
  render();
}

function render() {
  const tbody = document.querySelector('#tradeTable tbody');
  tbody.innerHTML = '';
  [...trades].reverse().forEach(t => {
    const tr = document.createElement('tr');
    tr.className = t.pl >= 0 ? 'win' : 'loss';
    tr.innerHTML = `
      <td>${t.date}</td>
      <td>${t.direction}</td>
      <td>${t.entry}</td>
      <td>${t.exit}</td>
      <td>${t.lot}</td>
      <td>${t.pl >= 0 ? '+' : ''}$${t.pl.toFixed(2)}</td>
      <td>1:${t.rr}</td>
      <td><button class="del-btn" data-id="${t.id}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('.del-btn').forEach(b => {
    b.addEventListener('click', () => deleteTrade(+b.dataset.id));
  });
  updateStats();
}

function updateStats() {
  const total = trades.length;
  $('totalTrades').textContent = total;

  if (total === 0) {
    ['winRate','profitFactor','netProfit','avgWin','avgLoss','maxDD','expectancy']
      .forEach(id => $(id).textContent = id === 'winRate' ? '0%' : id === 'profitFactor' ? '0' : '$0');
    return;
  }

  const wins = trades.filter(t => t.pl > 0);
  const losses = trades.filter(t => t.pl < 0);
  const grossProfit = wins.reduce((s, t) => s + t.pl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pl, 0));
  const net = grossProfit - grossLoss;

  $('winRate').textContent = ((wins.length / total) * 100).toFixed(1) + '%';
  $('profitFactor').textContent = grossLoss === 0 ? '∞' : (grossProfit / grossLoss).toFixed(2);
  $('netProfit').textContent = (net >= 0 ? '+$' : '-$') + Math.abs(net).toFixed(2);
  $('avgWin').textContent = wins.length ? '$' + (grossProfit / wins.length).toFixed(2) : '$0';
  $('avgLoss').textContent = losses.length ? '-$' + (grossLoss / losses.length).toFixed(2) : '$0';

  // Expectancy
  const exp = net / total;
  $('expectancy').textContent = (exp >= 0 ? '+$' : '-$') + Math.abs(exp).toFixed(2);

  // Max Drawdown
  let equity = 0, peak = 0, maxDD = 0;
  trades.forEach(t => {
    equity += t.pl;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDD) maxDD = dd;
  });
  $('maxDD').textContent = '-$' + maxDD.toFixed(2);
}

document.getElementById('tradeForm').addEventListener('submit', addTrade);
document.getElementById('date').valueAsDate = new Date();

document.getElementById('clearAll').addEventListener('click', () => {
  if (confirm('ลบข้อมูลเทรดทั้งหมด?')) {
    trades = [];
    saveTrades();
    render();
  }
});

// ============================================================
// 2) RISK CALCULATOR (Gold)
// ============================================================
document.getElementById('calcBtn').addEventListener('click', () => {
  const balance = +$('cBalance').value;
  const riskPct = +$('cRisk').value;
  const slPips = +$('cSL').value;
  const lot = +$('cLot').value;
  const entry = +$('cEntry').value;
  const tpPips = +$('cTP').value;

  const riskUSD = balance * (riskPct / 100);

  // 1 pip gold = $0.01 ของราคา → ต่อ 1 lot (100 oz) = $1 per 0.01? 
  // มาตรฐาน: XAUUSD 1 pip (0.01) = $1 per 0.01 lot (คือ $0.01 per 0.01 lot)
  // ใช้สูตร: pip value = lot * 100 * 0.01 = lot * 1 (USD per 0.01 move)
  // หาก slPips หมายถึง จำนวน pip (0.01) → loss = slPips * lot * 1
  const pipValue = lot * 100 * 0.01; // USD ต่อ 1 pip (0.01 ราคา)
  const potentialLoss = slPips * pipValue;
  const potentialProfit = tpPips * pipValue;

  // แนะนำ lot size ที่ควรใช้เพื่อ risk ที่กำหนด
  const idealLot = riskUSD / (slPips * 100 * 0.01);

  const rr = (tpPips / slPips).toFixed(2);
  const riskStatus = potentialLoss <= riskUSD
    ? '<span class="big">✅ อยู่ในเกณฑ์</span>'
    : '<span class="danger-txt">⚠️ เกินความเสี่ยงที่รับได้</span>';

  const slPrice = entry - slPips * 0.01;
  const tpPrice = entry + tpPips * 0.01;

  document.getElementById('calcResult').innerHTML = `
    <h3>ผลลัพธ์</h3>
    <p>💰 เงินที่รับความเสี่ยงได้: <strong>$${riskUSD.toFixed(2)}</strong></p>
    <p>📉 ขาดทุนสูงสุดถ้าโดน SL: <strong class="danger-txt">-$${potentialLoss.toFixed(2)}</strong></p>
    <p>📈 กำไรสูงสุดถ้าถึง TP: <strong class="big">+$${potentialProfit.toFixed(2)}</strong></p>
    <p>⚖️ Risk:Reward = <strong>1:${rr}</strong></p>
    <p>🎯 Lot size ที่แนะนำ: <strong>${idealLot.toFixed(2)} lots</strong></p>
    <p>📍 SL Price (สำหรับ BUY): <strong>${slPrice.toFixed(2)}</strong></p>
    <p>📍 TP Price (สำหรับ BUY): <strong>${tpPrice.toFixed(2)}</strong></p>
    <p>สถานะ: ${riskStatus}</p>
  `;
});

// ============================================================
// 3) SYSTEMS SHARING
// ============================================================
let systems = JSON.parse(localStorage.getItem(STORAGE_SYSTEMS) || '[]');

function saveSystems() {
  localStorage.setItem(STORAGE_SYSTEMS, JSON.stringify(systems));
}

function renderSystems() {
  const container = document.getElementById('systemList');
  container.innerHTML = '';

  if (systems.length === 0) {
    container.innerHTML = '<p style="color:#94a3b8">ยังไม่มีระบบที่แชร์ — เป็นคนแรกเลย!</p>';
    return;
  }

  [...systems].reverse().forEach(s => {
    const card = document.createElement('div');
    card.className = 'system-card';
    card.innerHTML = `
      <h3>${escapeHtml(s.name)}</h3>
      <div class="meta">โดย ${escapeHtml(s.author)} • ${s.tf} • ${new Date(s.id).toLocaleDateString('th-TH')}</div>
      <p>${escapeHtml(s.desc).replace(/\n/g, '<br>')}</p>
      <button class="del-btn" data-id="${s.id}">ลบ</button>
    `;
    card.querySelector('.del-btn').addEventListener('click', () => {
      if (confirm('ลบระบบนี้?')) {
        systems = systems.filter(x => x.id !== s.id);
        saveSystems();
        renderSystems();
      }
    });
    container.appendChild(card);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

document.getElementById('systemForm').addEventListener('submit', (e) => {
  e.preventDefault();
  systems.push({
    id: Date.now(),
    name: $('sysName').value.trim(),
    author: $('sysAuthor').value.trim(),
    tf: $('sysTF').value,
    desc: $('sysDesc').value.trim()
  });
  saveSystems();
  renderSystems();
  e.target.reset();
});

// ============================================================
// INIT
// ============================================================
render();
renderSystems();