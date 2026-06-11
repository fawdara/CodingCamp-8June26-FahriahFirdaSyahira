/* ============================================================
   Expense & Budget Visualizer — script.js
   ============================================================ */

'use strict';

// ── Constants ────────────────────────────────────────────────
const STORAGE_KEY   = 'budgetviz_transactions';
const THEME_KEY     = 'budgetviz_theme';
const HIGH_THRESHOLD = 100000;

const CATEGORY_META = {
  Food:      { emoji: '🍔', color: '#f97316' },
  Transport: { emoji: '🚗', color: '#3b82f6' },
  Fun:       { emoji: '🎮', color: '#a855f7' },
};

// ── State ─────────────────────────────────────────────────────
let transactions = loadTransactions();
let chartInstance = null;

// ── DOM references ────────────────────────────────────────────
const form            = document.getElementById('transactionForm');
const itemNameInput   = document.getElementById('itemName');
const amountInput     = document.getElementById('amount');
const categorySelect  = document.getElementById('category');
const nameError       = document.getElementById('nameError');
const amountError     = document.getElementById('amountError');
const categoryError   = document.getElementById('categoryError');
const sortSelect      = document.getElementById('sortSelect');
const transactionsList = document.getElementById('transactionsList');
const emptyState      = document.getElementById('emptyState');
const totalBalanceEl  = document.getElementById('totalBalance');
const totalEntriesEl  = document.getElementById('totalEntries');
const largestExpenseEl = document.getElementById('largestExpense');
const chartCanvas     = document.getElementById('spendingChart');
const chartEmptyEl    = document.getElementById('chartEmpty');
const chartLegendEl   = document.getElementById('chartLegend');
const themeToggleBtn  = document.getElementById('themeToggle');
const themeIcon       = themeToggleBtn.querySelector('.theme-icon');
const themeLabel      = themeToggleBtn.querySelector('.theme-label');
const toastEl         = document.getElementById('toast');

// ── Init ──────────────────────────────────────────────────────
(function init() {
  applyStoredTheme();
  renderAll();
})();

// ── Event Listeners ───────────────────────────────────────────
form.addEventListener('submit', handleFormSubmit);
sortSelect.addEventListener('change', renderTransactions);
themeToggleBtn.addEventListener('click', toggleTheme);

// Live validation — clear error on input
itemNameInput.addEventListener('input',  () => clearError(itemNameInput,  nameError));
amountInput.addEventListener('input',    () => clearError(amountInput,    amountError));
categorySelect.addEventListener('change',() => clearError(categorySelect, categoryError));

// ── Form Submission ───────────────────────────────────────────
function handleFormSubmit(e) {
  e.preventDefault();
  if (!validateForm()) return;

  const transaction = {
    id:       crypto.randomUUID(),
    name:     itemNameInput.value.trim(),
    amount:   parseFloat(amountInput.value),
    category: categorySelect.value,
    date:     new Date().toISOString(),
  };

  transactions.unshift(transaction);
  saveTransactions();
  renderAll();
  form.reset();
  showToast(`"${transaction.name}" added — ${formatRupiah(transaction.amount)}`);
}

// ── Validation ────────────────────────────────────────────────
function validateForm() {
  let valid = true;

  const name = itemNameInput.value.trim();
  if (!name) {
    setError(itemNameInput, nameError, 'Item name is required.');
    valid = false;
  } else if (name.length < 2) {
    setError(itemNameInput, nameError, 'Name must be at least 2 characters.');
    valid = false;
  }

  const amount = parseFloat(amountInput.value);
  if (!amountInput.value || isNaN(amount) || amount <= 0) {
    setError(amountInput, amountError, 'Enter a valid amount greater than 0.');
    valid = false;
  }

  if (!categorySelect.value) {
    setError(categorySelect, categoryError, 'Please select a category.');
    valid = false;
  }

  return valid;
}

function setError(input, msgEl, message) {
  input.classList.add('error');
  msgEl.textContent = message;
}

function clearError(input, msgEl) {
  input.classList.remove('error');
  msgEl.textContent = '';
}

// ── Delete Transaction ────────────────────────────────────────
function deleteTransaction(id) {
  const tx = transactions.find(t => t.id === id);
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions();
  renderAll();
  if (tx) showToast(`"${tx.name}" removed.`);
}

// ── Render All ────────────────────────────────────────────────
function renderAll() {
  renderTransactions();
  updateBalance();
  renderChart();
}

// ── Render Transactions ───────────────────────────────────────
function renderTransactions() {
  const sorted = getSortedTransactions();

  // Clear list (keep empty state element in DOM)
  transactionsList.innerHTML = '';

  if (sorted.length === 0) {
    transactionsList.appendChild(emptyState);
    emptyState.style.display = 'flex';
    return;
  }

  emptyState.style.display = 'none';

  sorted.forEach(tx => {
    const isHigh = tx.amount > HIGH_THRESHOLD;
    const meta   = CATEGORY_META[tx.category] || { emoji: '💸', color: '#64748b' };
    const dateStr = formatDate(tx.date);

    const item = document.createElement('div');
    item.className = `transaction-item${isHigh ? ' highlight' : ''}`;
    item.setAttribute('role', 'listitem');
    item.dataset.id = tx.id;

    item.innerHTML = `
      <div class="category-badge badge-${tx.category}" aria-hidden="true">
        ${meta.emoji}
      </div>
      <div class="item-info">
        <p class="item-name" title="${escapeHtml(tx.name)}">${escapeHtml(tx.name)}</p>
        <div class="item-meta">
          <span class="item-category cat-${tx.category}">${tx.category}</span>
          <span class="item-date">${dateStr}</span>
        </div>
      </div>
      <div class="item-right">
        <span class="item-amount">${formatRupiah(tx.amount)}</span>
        ${isHigh ? '<span class="high-badge">High</span>' : ''}
        <button
          class="btn-delete"
          aria-label="Delete ${escapeHtml(tx.name)}"
          data-id="${tx.id}"
          title="Delete transaction"
        >✕</button>
      </div>
    `;

    transactionsList.appendChild(item);
  });

  // Event delegation for delete buttons
  transactionsList.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteTransaction(btn.dataset.id));
  });
}

// ── Update Balance ────────────────────────────────────────────
function updateBalance() {
  const total   = transactions.reduce((sum, t) => sum + t.amount, 0);
  const largest = transactions.length
    ? Math.max(...transactions.map(t => t.amount))
    : 0;

  totalBalanceEl.textContent  = formatRupiah(total);
  totalEntriesEl.textContent  = `${transactions.length} item${transactions.length !== 1 ? 's' : ''}`;
  largestExpenseEl.textContent = formatRupiah(largest);
}

// ── Chart ─────────────────────────────────────────────────────
function renderChart() {
  const totals = { Food: 0, Transport: 0, Fun: 0 };

  transactions.forEach(t => {
    if (totals[t.category] !== undefined) {
      totals[t.category] += t.amount;
    }
  });

  const hasData = Object.values(totals).some(v => v > 0);

  // Toggle empty message
  chartEmptyEl.classList.toggle('visible', !hasData);

  // Build legend regardless
  buildLegend(totals, hasData);

  if (!hasData) {
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    return;
  }

  const labels = Object.keys(totals).filter(k => totals[k] > 0);
  const data   = labels.map(k => totals[k]);
  const colors = labels.map(k => CATEGORY_META[k].color);

  const chartData = {
    labels,
    datasets: [{
      data,
      backgroundColor: colors,
      borderColor: getComputedStyle(document.documentElement)
        .getPropertyValue('--bg-card').trim() || '#fff',
      borderWidth: 3,
      hoverOffset: 8,
    }],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: true,
    cutout: '55%',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label(ctx) {
            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
            const pct   = ((ctx.parsed / total) * 100).toFixed(1);
            return ` ${formatRupiah(ctx.parsed)} (${pct}%)`;
          },
        },
      },
    },
  };

  if (chartInstance) {
    chartInstance.data    = chartData;
    chartInstance.options = options;
    chartInstance.update();
  } else {
    chartInstance = new Chart(chartCanvas, {
      type: 'doughnut',
      data: chartData,
      options,
    });
  }
}

function buildLegend(totals, hasData) {
  chartLegendEl.innerHTML = '';
  if (!hasData) return;

  Object.entries(totals).forEach(([cat, val]) => {
    if (val <= 0) return;
    const item = document.createElement('div');
    item.className = 'legend-item';
    item.innerHTML = `
      <span class="legend-dot" style="background:${CATEGORY_META[cat].color}"></span>
      <span>${cat}: ${formatRupiah(val)}</span>
    `;
    chartLegendEl.appendChild(item);
  });
}

// ── Sort ──────────────────────────────────────────────────────
function getSortedTransactions() {
  const copy = [...transactions];
  switch (sortSelect.value) {
    case 'oldest':  return copy.sort((a, b) => new Date(a.date) - new Date(b.date));
    case 'highest': return copy.sort((a, b) => b.amount - a.amount);
    case 'lowest':  return copy.sort((a, b) => a.amount - b.amount);
    default:        return copy.sort((a, b) => new Date(b.date) - new Date(a.date));
  }
}

// ── Theme ─────────────────────────────────────────────────────
function toggleTheme() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  setTheme(isDark ? 'light' : 'dark');
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  themeIcon.textContent  = theme === 'dark' ? '☀️' : '🌙';
  themeLabel.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';

  // Refresh chart border color on theme switch
  if (chartInstance) {
    const bgColor = getComputedStyle(document.documentElement)
      .getPropertyValue('--bg-card').trim();
    chartInstance.data.datasets[0].borderColor = bgColor;
    chartInstance.update();
  }
}

function applyStoredTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'light';
  setTheme(saved);
}

// ── Persistence ───────────────────────────────────────────────
function loadTransactions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

// ── Toast ─────────────────────────────────────────────────────
let toastTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

// ── Helpers ───────────────────────────────────────────────────
function formatRupiah(amount) {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
