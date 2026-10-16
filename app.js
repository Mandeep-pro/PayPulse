/* ==================== Configuration ==================== */

const API_BASE_URL =
  window.location.protocol === "file:"
    ? "http://localhost:5000/api"
    : `${window.location.origin}/api`;
const CURRENCY_SYMBOL = "₹";
const CURRENCY_NAME = "INR";
const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: CURRENCY_NAME,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

let allTransactions = [];
let allCategories = [];
let currentEditId = null;
let modalReturnFocus = null;
let plotlyLoadPromise = null;
const pendingChartRenders = new Map();

/* ==================== Enhanced Visual Effects ==================== */

// Smooth number counter animation
function animateValue(element, start, end, duration = 1000) {
  let startTimestamp = null;
  const originalText = element.textContent;
  
  const step = (timestamp) => {
    if (!startTimestamp) startTimestamp = timestamp;
    const progress = Math.min((timestamp - startTimestamp) / duration, 1);
    const value = Math.floor(progress * (end - start) + start);
    
    element.textContent = originalText.replace(/[\d.,-]+/g, value.toLocaleString());
    
    if (progress < 1) {
      requestAnimationFrame(step);
    }
  };
  
  requestAnimationFrame(step);
}

// Observe elements and trigger animations when visible
function observeElements() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  
  document.querySelectorAll('.stat-card, .chart-wrapper, .category-item').forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
    observer.observe(el);
  });
}

// Add ripple effect to buttons
function addRippleEffect() {
  document.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', function(e) {
      const ripple = document.createElement('span');
      const rect = this.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top - size / 2;
      
      ripple.style.width = ripple.style.height = size + 'px';
      ripple.style.left = x + 'px';
      ripple.style.top = y + 'px';
      ripple.classList.add('ripple');
      
      // Add ripple styles
      if (!document.getElementById('ripple-styles')) {
        const style = document.createElement('style');
        style.id = 'ripple-styles';
        style.textContent = `
          .ripple {
            position: absolute;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.6);
            transform: scale(0);
            animation: ripple-animation 0.6s ease-out;
            pointer-events: none;
          }
          @keyframes ripple-animation {
            to {
              transform: scale(4);
              opacity: 0;
            }
          }
        `;
        document.head.appendChild(style);
      }
      
      this.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });
  });
}

// Keyboard shortcuts
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + K to focus search
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      const searchInput = document.getElementById('searchInput');
      if (searchInput) searchInput.focus();
    }
    
    // Ctrl/Cmd + D for dashboard
    if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
      e.preventDefault();
      const dashboardBtn = document.querySelector('[data-section="dashboard"]');
      if (dashboardBtn) dashboardBtn.click();
    }
  });
}

// Scroll reveal animation
function setupScrollReveal() {
  window.addEventListener('scroll', () => {
    document.querySelectorAll('.stat-card, .chart-wrapper').forEach(el => {
      const rect = el.getBoundingClientRect();
      const isVisible = rect.top < window.innerHeight - 50;
      if (isVisible && !el.classList.contains('revealed')) {
        el.classList.add('revealed');
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      }
    });
  });
}

/* ==================== Loading Spinner ==================== */

function showLoadingSpinner(container) {
  const spinner = document.createElement("div");
  spinner.className = "spinner";
  spinner.id = "loading-spinner";
  container.innerHTML = "";
  container.appendChild(spinner);
}

function hideLoadingSpinner() {
  const spinner = document.getElementById("loading-spinner");
  if (spinner) spinner.remove();
}

/* ==================== Utility Functions ==================== */

function formatCurrency(amount) {
  return currencyFormatter.format(amount);
}

function loadPlotly() {
  if (window.Plotly) return Promise.resolve();
  if (!plotlyLoadPromise) {
    plotlyLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/plotly.min.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load the chart library."));
      document.head.appendChild(script);
    });
  }
  return plotlyLoadPromise;
}

function renderAfterPlotly(containerId, render) {
  if (window.Plotly) return false;

  const container = document.getElementById(containerId);
  container.innerHTML =
    '<p style="text-align: center; color: var(--text-secondary); padding: 2rem;">Loading chart...</p>';
  pendingChartRenders.set(containerId, render);

  loadPlotly()
    .then(() => {
      const renders = [...pendingChartRenders.entries()];
      pendingChartRenders.clear();
      renders.forEach(([id, renderChart]) => {
        document.getElementById(id).replaceChildren();
        renderChart();
      });
    })
    .catch((error) => {
      console.error("Error loading chart library:", error);
      pendingChartRenders.forEach((_, id) => {
        document.getElementById(id).innerHTML =
          '<p style="text-align: center; color: var(--text-secondary); padding: 2rem;">Charts could not be loaded. Check your internet connection and refresh.</p>';
      });
      pendingChartRenders.clear();
    });

  return true;
}


document.addEventListener("DOMContentLoaded", () => {
  initializeApp();
  
  // Initialize visual effects
  setTimeout(() => {
    addRippleEffect();
    observeElements();
    setupScrollReveal();
    setupKeyboardShortcuts();
  }, 100);
});

async function initializeApp() {
  document.getElementById("transactionDate").valueAsDate = new Date();
  document.getElementById("editDate").valueAsDate = new Date();

  setupEventListeners();
  await Promise.all([loadCategories(), loadTransactions(), loadStatistics()]);
  console.log("PayPulse initialized successfully");
}

/* ==================== Event Listeners ==================== */

function setupEventListeners() {
  // Navigation
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.addEventListener("click", handleNavigation);
  });

  // Form submission
  document
    .getElementById("transactionForm")
    .addEventListener("submit", handleAddTransaction);
  document
    .getElementById("editForm")
    .addEventListener("submit", handleUpdateTransaction);

  // Delete button
  document
    .getElementById("deleteBtn")
    .addEventListener("click", handleDeleteTransaction);

  // Filters
  document
    .getElementById("searchInput")
    .addEventListener("input", filterTransactions);
  document
    .getElementById("categoryFilter")
    .addEventListener("change", filterTransactions);

  // Export
  document
    .getElementById("exportBtn")
    .addEventListener("click", handleExportData);
  document
    .getElementById("forecastBtn")
    .addEventListener("click", handleForecast);

  // Modal
  document.querySelector(".close").addEventListener("click", closeModal);
  document.addEventListener("keydown", handleModalKeydown);
  window.addEventListener("click", (e) => {
    const modal = document.getElementById("modal");
    if (e.target === modal) closeModal();
  });
}

/* ==================== Navigation ==================== */

function handleNavigation(e) {
  const section = e.target.dataset.section;
  
  // Add page transition effect
  const content = document.querySelector('.content');
  content.style.opacity = '0.7';
  content.style.transform = 'translateY(5px)';
  
  setTimeout(() => {
    // Update active button with smooth animation
    document.querySelectorAll(".nav-button").forEach((btn) => {
      btn.classList.remove("active");
    });
    e.target.classList.add("active");

    // Update active section
    document.querySelectorAll(".section").forEach((sec) => {
      sec.classList.remove("active");
    });
    document.getElementById(section).classList.add("active");
    
    // Restore content with animation
    content.style.opacity = '1';
    content.style.transform = 'translateY(0)';
    content.style.transition = 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)';

    // Re-initialize visual effects for new content
    observeElements();

    // Refresh charts if switching to analytics or dashboard
    if (section === "dashboard" || section === "analytics") {
      setTimeout(() => {
        renderPieChart();
        renderExpenseChart();
      }, 100);
    }
  }, 150);
}

/*  API Calls  */

async function loadCategories() {
  try {
    const response = await fetch(`${API_BASE_URL}/categories`);
    const result = await response.json();

    if (result.success) {
      allCategories = result.data;
      populateCategorySelects();
    }
  } catch (error) {
    console.error("Error loading categories:", error);
  }
}

async function loadTransactions() {
  try {
    const response = await fetch(`${API_BASE_URL}/transactions`);
    if (!response.ok) {
      throw new Error(`Transactions request failed (${response.status})`);
    }
    const result = await response.json();

    if (!result.success || !Array.isArray(result.data)) {
      throw new Error(result.error || "The server returned invalid transaction data.");
    }

    allTransactions = result.data;
    renderTransactionsTable(allTransactions);
    renderRecentTransactions(allTransactions);
    renderPieChart();
  } catch (error) {
    console.error("Error loading transactions:", error);
    showNotification(`Error loading transactions: ${error.message}`, "error");
  }
}

async function loadStatistics() {
  try {
    const response = await fetch(`${API_BASE_URL}/statistics`);
    const result = await response.json();

    if (result.success) {
      const stats = result.data;
      updateStatistics(stats);
      updateCategorySummary(stats.by_category);
    }
  } catch (error) {
    console.error("Error loading statistics:", error);
  }
}

async function addTransaction(data) {
  try {
    const response = await fetch(`${API_BASE_URL}/transactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (result.success) {
      showNotification("Transaction added successfully!", "success");
      await loadTransactions();
      await loadStatistics();
      document.getElementById("transactionForm").reset();
      document.getElementById("transactionDate").valueAsDate = new Date();
      return true;
    } else {
      showNotification(result.error, "error");
      return false;
    }
  } catch (error) {
    console.error("Error adding transaction:", error);
    showNotification("Error adding transaction", "error");
    return false;
  }
}

async function updateTransaction(id, data) {
  try {
    const response = await fetch(`${API_BASE_URL}/transactions/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (result.success) {
      showNotification("Transaction updated successfully!", "success");
      await loadTransactions();
      await loadStatistics();
      closeModal();
      return true;
    } else {
      showNotification(result.error, "error");
      return false;
    }
  } catch (error) {
    console.error("Error updating transaction:", error);
    showNotification("Error updating transaction", "error");
    return false;
  }
}

async function deleteTransaction(id) {
  try {
    const response = await fetch(`${API_BASE_URL}/transactions/${id}`, {
      method: "DELETE",
    });

    const result = await response.json();

    if (result.success) {
      showNotification("Transaction deleted successfully!", "success");
      await loadTransactions();
      await loadStatistics();
      closeModal();
      return true;
    } else {
      showNotification(result.error, "error");
      return false;
    }
  } catch (error) {
    console.error("Error deleting transaction:", error);
    showNotification("Error deleting transaction", "error");
    return false;
  }
}

async function handleForecast() {
  const button = document.getElementById("forecastBtn");
  const status = document.getElementById("forecastStatus");
  const chart = document.getElementById("forecastChart");
  const summary = document.getElementById("forecastSummary");
  const days = document.getElementById("forecastDays").value;

  button.disabled = true;
  status.textContent = "Loading TimesFM and generating your forecast. The first run may take a few minutes.";
  chart.innerHTML = '<p class="forecast-message">Generating forecast…</p>';
  summary.replaceChildren();

  try {
    const response = await fetch(`${API_BASE_URL}/forecast?days=${encodeURIComponent(days)}`);
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || `Forecast request failed (${response.status}).`);
    }

    status.textContent = `${result.model} · based on the last ${result.history_days} days`;
    renderForecastSummary(result);
    await renderForecastChart(result);
  } catch (error) {
    console.error("Error generating forecast:", error);
    status.textContent = error.message || "The forecast could not be generated. Please retry.";
    chart.innerHTML = '<p class="forecast-message">No forecast is available. Your existing transactions are safe.</p>';
  } finally {
    button.disabled = false;
  }
}

function renderForecastSummary(result) {
  const container = document.getElementById("forecastSummary");
  const cards = [
    [`Projected spending · ${result.horizon_days} days`, result.totals.amount],
    ["Sum of daily low estimates", result.totals.lower],
    ["Sum of daily high estimates", result.totals.upper],
  ];

  container.replaceChildren(...cards.map(([label, amount]) => {
    const card = document.createElement("div");
    card.className = "forecast-stat";
    const heading = document.createElement("h3");
    heading.textContent = label;
    const value = document.createElement("p");
    value.textContent = formatCurrency(amount);
    card.append(heading, value);
    return card;
  }));
}

async function renderForecastChart(result) {
  const container = document.getElementById("forecastChart");
  try {
    await loadPlotly();
  } catch (error) {
    console.error("Error loading chart library:", error);
    container.innerHTML = '<p class="forecast-message">Forecast calculated, but the chart library could not be loaded. Check your internet connection.</p>';
    return;
  }

  const history = result.history;
  const forecast = result.forecast;
  const lastHistory = history[history.length - 1];
  const forecastDates = [lastHistory.date, ...forecast.map((item) => item.date)];
  const forecastAmounts = [lastHistory.amount, ...forecast.map((item) => item.amount)];
  const lowerBounds = [lastHistory.amount, ...forecast.map((item) => item.lower)];
  const upperBounds = [lastHistory.amount, ...forecast.map((item) => item.upper)];

  container.replaceChildren();
  window.Plotly.newPlot(container, [
    {
      x: history.map((item) => item.date),
      y: history.map((item) => item.amount),
      type: "scatter",
      mode: "lines",
      name: "Historical expenses",
      line: { color: "#38bdf8", width: 2 },
    },
    {
      x: forecastDates,
      y: lowerBounds,
      type: "scatter",
      mode: "lines",
      name: "Lower estimate",
      line: { color: "rgba(52, 211, 153, 0.2)", width: 1 },
      hoverinfo: "skip",
      showlegend: false,
    },
    {
      x: forecastDates,
      y: upperBounds,
      type: "scatter",
      mode: "lines",
      name: "Daily 20th–80th percentiles",
      line: { color: "rgba(52, 211, 153, 0.2)", width: 1 },
      fill: "tonexty",
      fillcolor: "rgba(52, 211, 153, 0.14)",
    },
    {
      x: forecastDates,
      y: forecastAmounts,
      type: "scatter",
      mode: "lines",
      name: "TimesFM forecast",
      line: { color: "#34d399", width: 3, dash: "dash" },
    },
  ], {
    paper_bgcolor: "transparent",
    plot_bgcolor: "transparent",
    font: { color: "#e5e7eb" },
    margin: { t: 20, r: 20, b: 50, l: 70 },
    xaxis: { title: "Date", gridcolor: "rgba(148, 163, 184, 0.15)" },
    yaxis: { title: "Daily expenses (₹)", rangemode: "tozero", gridcolor: "rgba(148, 163, 184, 0.15)" },
    legend: { orientation: "h", y: -0.25 },
  }, { responsive: true, displaylogo: false });
}

/*  Form Handlers */

function handleAddTransaction(e) {
  e.preventDefault();

  const amount = parseFloat(document.getElementById("amount").value);
  const category = document.getElementById("category").value;
  const description = document.getElementById("description").value;
  const date = document.getElementById("transactionDate").value;
  const type = document.getElementById("transactionType").value;

  if (!amount || !category || !description || !date) {
    showNotification("Please fill in all required fields", "error");
    return;
  }

  const transaction = {
    amount: amount,
    category: category,
    description: description,
    date: new Date(date).toISOString(),
    type: type,
  };

  addTransaction(transaction);
}

function handleUpdateTransaction(e) {
  e.preventDefault();

  const id = parseInt(document.getElementById("editId").value);
  const amount = parseFloat(document.getElementById("editAmount").value);
  const category = document.getElementById("editCategory").value;
  const description = document.getElementById("editDescription").value;
  const date = document.getElementById("editDate").value;
  const type = document.getElementById("editType").value;

  const transaction = {
    amount: amount,
    category: category,
    description: description,
    date: new Date(date).toISOString(),
    type: type,
  };

  updateTransaction(id, transaction);
}

function handleDeleteTransaction() {
  if (confirm("Are you sure you want to delete this transaction?")) {
    deleteTransaction(currentEditId);
  }
}

/* Rendering Functions */

function populateCategorySelects() {
  const categorySelect = document.getElementById("category");
  const editCategorySelect = document.getElementById("editCategory");
  const categoryFilter = document.getElementById("categoryFilter");

  const options = allCategories
    .map((cat) => `<option value="${cat}">${cat}</option>`)
    .join("");

  categorySelect.innerHTML =
    '<option value="">Select a category</option>' + options;
  editCategorySelect.innerHTML =
    '<option value="">Select a category</option>' + options;

  const filterOptions = allCategories
    .map((cat) => `<option value="${cat}">${cat}</option>`)
    .join("");
  categoryFilter.innerHTML =
    '<option value="">All Categories</option>' + filterOptions;
}

function renderTransactionsTable(transactions) {
  const tbody = document.getElementById("transactionsBody");
  tbody.innerHTML = "";

  if (transactions.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" style="text-align: center; padding: 2rem;">No transactions found</td></tr>';
    return;
  }

  transactions.forEach((trans) => {
    const date = new Date(trans.date).toLocaleDateString();
    const amountClass =
      trans.type === "income" ? "amount-income" : "amount-expense";
    const typeBadge = `<span class="type-badge ${trans.type}">${trans.type.toUpperCase()}</span>`;
    const amount =
      trans.type === "income"
        ? `+${formatCurrency(trans.amount)}`
        : `-${formatCurrency(trans.amount)}`;

    const row = `
            <tr>
                <td>${date}</td>
                <td>${trans.description}</td>
                <td>${trans.category}</td>
                <td>${typeBadge}</td>
                <td class="${amountClass}">${amount}</td>
                <td>
                    <div class="action-buttons">
                        <button class="btn-action btn-edit" onclick="openEditModal(${trans.id})">Edit</button>
                        <button class="btn-action btn-delete-action" onclick="openDeleteModal(${trans.id})">Delete</button>
                    </div>
                </td>
            </tr>
        `;
    tbody.innerHTML += row;
  });
}

function renderRecentTransactions(transactions, limit = 5) {
  const container = document.getElementById("recentTransactions");
  container.innerHTML = "";

  const recent = transactions.slice(0, limit);

  if (recent.length === 0) {
    container.innerHTML =
      '<p style="text-align: center; color: var(--text-secondary); padding: 2rem;">No transactions yet</p>';
    return;
  }

  recent.forEach((trans) => {
    const date = new Date(trans.date).toLocaleDateString();
    const amountClass = trans.type === "income" ? "income" : "expense";
    const amount =
      trans.type === "income"
        ? `+${formatCurrency(trans.amount)}`
        : `-${formatCurrency(trans.amount)}`;

    const item = `
            <div class="recent-item">
                <div class="recent-item-info">
                    <div class="recent-item-desc">${trans.description}</div>
                    <div class="recent-item-cat">${trans.category} • ${date}</div>
                </div>
                <div class="recent-item-amount ${amountClass}">${amount}</div>
            </div>
        `;
    container.innerHTML += item;
  });
}

function updateStatistics(stats) {
  // Add animated counter effects
  const incomeElement = document.getElementById("stat-income");
  const expenseElement = document.getElementById("stat-expense");
  const balanceElement = document.getElementById("stat-balance");
  const countElement = document.getElementById("stat-count");
  
  // Animate each stat with delay for staggered effect
  setTimeout(() => {
    incomeElement.textContent = formatCurrency(stats.total_income);
    incomeElement.style.animation = 'scaleIn 0.6s ease-out';
  }, 50);
  
  setTimeout(() => {
    expenseElement.textContent = formatCurrency(stats.total_expense);
    expenseElement.style.animation = 'scaleIn 0.6s ease-out';
  }, 100);
  
  setTimeout(() => {
    balanceElement.textContent = formatCurrency(stats.balance);
    balanceElement.style.animation = 'scaleIn 0.6s ease-out';
  }, 150);
  
  setTimeout(() => {
    countElement.textContent = stats.transaction_count;
    countElement.style.animation = 'scaleIn 0.6s ease-out';
  }, 200);
}

function updateCategorySummary(byCategory) {
  const container = document.getElementById("categorySummary");
  container.innerHTML = "";

  if (Object.keys(byCategory).length === 0) {
    container.innerHTML =
      '<p style="text-align: center; color: var(--text-secondary); grid-column: 1/-1; padding: 2rem;">No expense data available</p>';
    return;
  }

  const total = Object.values(byCategory).reduce((sum, val) => sum + val, 0);

  Object.entries(byCategory).forEach(([category, amount]) => {
    const percentage = ((amount / total) * 100).toFixed(1);
    const item = `
            <div class="category-item">
                <div class="category-name">${category}</div>
                <div class="category-amount">${formatCurrency(amount)}</div>
                <div class="category-percentage">${percentage}% of expenses</div>
            </div>
        `;
    container.innerHTML += item;
  });
}

function renderPieChart() {
  const expensesByCategory = {};
  allTransactions.forEach((trans) => {
    if (trans.type === "expense") {
      if (!expensesByCategory[trans.category]) {
        expensesByCategory[trans.category] = 0;
      }
      expensesByCategory[trans.category] += trans.amount;
    }
  });

  const categories = Object.keys(expensesByCategory);
  const amounts = Object.values(expensesByCategory);
  const container = document.getElementById("pieChart");

  if (categories.length === 0) {
    container.innerHTML =
      '<p style="text-align: center; color: var(--text-secondary); padding: 2rem;">No expense data to display</p>';
    return;
  }

  const colors = [
    "#8b5cf6",
    "#34d399",
    "#f87171",
    "#fbbf24",
    "#38bdf8",
    "#f472b6",
    "#a3e635",
    "#fb923c",
    "#2dd4bf",
    "#818cf8",
    "#e879f9",
    "#94a3b8",
  ];
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", "0 0 320 320");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Spending by category. Total ${formatCurrency(total)}.`,
  );

  if (categories.length === 1) {
    const circle = document.createElementNS(svgNamespace, "circle");
    circle.setAttribute("cx", "160");
    circle.setAttribute("cy", "160");
    circle.setAttribute("r", "145");
    circle.setAttribute("fill", colors[0]);
    const title = document.createElementNS(svgNamespace, "title");
    title.textContent = `${categories[0]}: ${formatCurrency(amounts[0])}`;
    circle.appendChild(title);
    svg.appendChild(circle);
  } else {
    let startAngle = -90;
    amounts.forEach((amount, index) => {
      const sliceAngle = (amount / total) * 360;
      const endAngle = startAngle + sliceAngle;
      const startRadians = (startAngle * Math.PI) / 180;
      const endRadians = (endAngle * Math.PI) / 180;
      const startX = 160 + 145 * Math.cos(startRadians);
      const startY = 160 + 145 * Math.sin(startRadians);
      const endX = 160 + 145 * Math.cos(endRadians);
      const endY = 160 + 145 * Math.sin(endRadians);
      const largeArc = sliceAngle > 180 ? 1 : 0;
      const path = document.createElementNS(svgNamespace, "path");
      path.setAttribute(
        "d",
        `M 160 160 L ${startX} ${startY} A 145 145 0 ${largeArc} 1 ${endX} ${endY} Z`,
      );
      path.setAttribute("fill", colors[index % colors.length]);
      path.setAttribute("stroke", "#111827");
      path.setAttribute("stroke-width", "2");
      const title = document.createElementNS(svgNamespace, "title");
      title.textContent = `${categories[index]}: ${formatCurrency(amount)} (${((amount / total) * 100).toFixed(1)}%)`;
      path.appendChild(title);
      svg.appendChild(path);
      startAngle = endAngle;
    });
  }

  const legend = document.createElement("ul");
  legend.className = "pie-chart-legend";
  categories.forEach((category, index) => {
    const item = document.createElement("li");
    const marker = document.createElement("span");
    marker.className = "pie-chart-legend-marker";
    marker.style.backgroundColor = colors[index % colors.length];
    marker.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = `${category} — ${formatCurrency(amounts[index])} (${((amounts[index] / total) * 100).toFixed(1)}%)`;
    item.append(marker, label);
    legend.appendChild(item);
  });

  const chart = document.createElement("div");
  chart.className = "pie-chart-layout";
  chart.append(svg, legend);
  container.replaceChildren(chart);
}

function renderExpenseChart() {
  const expensesByCategory = {};
  allTransactions.forEach((trans) => {
    if (trans.type === "expense") {
      if (!expensesByCategory[trans.category]) {
        expensesByCategory[trans.category] = 0;
      }
      expensesByCategory[trans.category] += trans.amount;
    }
  });

  const categories = Object.keys(expensesByCategory);
  const amounts = Object.values(expensesByCategory).map((amt) =>
    amt,
  );

  if (categories.length === 0) {
    document.getElementById("expenseChart").innerHTML =
      '<p style="text-align: center; color: var(--text-secondary); padding: 2rem;">No expense data to display</p>';
    return;
  }

  if (renderAfterPlotly("expenseChart", renderExpenseChart)) return;

  const data = [
    {
      x: categories,
      y: amounts,
      type: "bar",
      marker: {
        color: "#6366f1",
      },
      hovertemplate:
        "<b>%{x}</b><br>" + CURRENCY_SYMBOL + "%{y:,.2f}<extra></extra>",
    },
  ];

  const layout = {
    title: "",
    xaxis: { title: "Category" },
    yaxis: { title: `Amount (${CURRENCY_SYMBOL})` },
    height: 400,
    margin: { l: 50, r: 20, t: 20, b: 50 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: {
      family: "Segoe UI, Tahoma, Geneva, Verdana, sans-serif",
      color: "#64748b",
    },
  };

  const config = {
    responsive: true,
    displayModeBar: false,
  };

  Plotly.newPlot("expenseChart", data, layout, config);
}

/* ==================== Filter Functions ==================== */

function filterTransactions() {
  const searchTerm = document.getElementById("searchInput").value.toLowerCase();
  const categoryFilter = document.getElementById("categoryFilter").value;

  let filtered = allTransactions;

  if (searchTerm) {
    filtered = filtered.filter(
      (trans) =>
        trans.description.toLowerCase().includes(searchTerm) ||
        trans.category.toLowerCase().includes(searchTerm),
    );
  }

  if (categoryFilter) {
    filtered = filtered.filter((trans) => trans.category === categoryFilter);
  }

  renderTransactionsTable(filtered);
}

/* ==================== Modal Functions ==================== */

function openEditModal(id) {
  const transaction = allTransactions.find((t) => t.id === id);
  if (!transaction) return;

  currentEditId = id;

  document.getElementById("editId").value = transaction.id;
  document.getElementById("editAmount").value = transaction.amount;
  document.getElementById("editCategory").value = transaction.category;
  document.getElementById("editDescription").value = transaction.description;
  document.getElementById("editDate").value = transaction.date.split("T")[0];
  document.getElementById("editType").value = transaction.type;

  showModal();
}

function openDeleteModal(id) {
  currentEditId = id;
  showModal();
}

function showModal() {
  const modal = document.getElementById("modal");
  modalReturnFocus = document.activeElement;
  modal.style.display = "block";
  modal.setAttribute("aria-hidden", "false");
  document.getElementById("editAmount").focus();
}

function handleModalKeydown(event) {
  const modal = document.getElementById("modal");
  if (modal.getAttribute("aria-hidden") === "true") return;

  if (event.key === "Escape") {
    event.preventDefault();
    closeModal();
    return;
  }

  if (event.key !== "Tab") return;

  const focusableElements = modal.querySelectorAll(
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
  );
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
}

function closeModal() {
  const modal = document.getElementById("modal");
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
  currentEditId = null;
  if (modalReturnFocus instanceof HTMLElement) modalReturnFocus.focus();
  modalReturnFocus = null;
}

/* ==================== Export Function ==================== */

async function handleExportData() {
  try {
    const response = await fetch(`${API_BASE_URL}/export`);
    const result = await response.json();

    if (result.success) {
      const dataStr = JSON.stringify(result.data, null, 2);
      const dataBlob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `paypulse_export_${new Date().toISOString().split("T")[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);

      showNotification("Data exported successfully!", "success");
    }
  } catch (error) {
    console.error("Error exporting data:", error);
    showNotification("Error exporting data", "error");
  }
}

/*  Utility Functions */

function showNotification(message, type = "info") {
  // Create notification element with enhanced styling
  const notification = document.createElement("div");
  
  const bgColor = type === "success" ? "#10b981" : type === "error" ? "#ef4444" : "#6366f1";
  const icon = type === "success" ? "✓" : type === "error" ? "✕" : "ℹ";
  
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 1.25rem 1.75rem;
    background: linear-gradient(135deg, ${bgColor} 0%, ${bgColor}dd 100%);
    color: white;
    border-radius: 12px;
    box-shadow: 0 15px 35px rgba(0, 0, 0, 0.2);
    z-index: 10000;
    animation: slideInRight 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255, 255, 255, 0.2);
    min-width: 300px;
    font-size: 0.95rem;
    letter-spacing: 0.3px;
  `;
  
  const iconSpan = document.createElement("span");
  iconSpan.textContent = icon;
  iconSpan.style.cssText = `
    font-size: 1.2rem;
    font-weight: bold;
    flex-shrink: 0;
    animation: bounce 0.6s ease-out;
  `;
  
  const messageSpan = document.createElement("span");
  messageSpan.textContent = message;
  
  notification.appendChild(iconSpan);
  notification.appendChild(messageSpan);
  
  // Add progress bar
  const progressBar = document.createElement("div");
  progressBar.style.cssText = `
    position: absolute;
    bottom: 0;
    left: 0;
    height: 3px;
    background: rgba(255, 255, 255, 0.5);
    border-radius: 0 0 12px 0;
    animation: slideRight 3s linear forwards;
  `;
  notification.appendChild(progressBar);
  
  // Add styles for animations if not already present
  if (!document.getElementById('notification-styles')) {
    const style = document.createElement('style');
    style.id = 'notification-styles';
    style.textContent = `
      @keyframes slideInRight {
        from {
          opacity: 0;
          transform: translateX(400px);
        }
        to {
          opacity: 1;
          transform: translateX(0);
        }
      }
      @keyframes slideRight {
        from {
          width: 100%;
        }
        to {
          width: 0%;
        }
      }
      @keyframes bounce {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-5px); }
      }
    `;
    document.head.appendChild(style);
  }

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = "slideInRight 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) reverse";
    setTimeout(() => notification.remove(), 400);
  }, 3000);
}

console.log("PayPulse frontend loaded successfully");
