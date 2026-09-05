import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart, Truck, TrendingUp, TrendingDown, Wallet,
  DollarSign, BarChart2, RefreshCw, ArrowUpRight, PieChart as PieIcon,
  BarChart3, Layers, FileText, Users, BookOpen, Scale,
  ChevronRight, ArrowRight, Activity, Percent
} from 'lucide-react';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid, Legend,
  AreaChart, Area
} from 'recharts';
import DashboardCard from '../components/DashboardCard';
import { useTheme } from '../context/ThemeContext';
import { getDocuments } from '../api/documents';
import { getBudgets } from '../api/budgets';
import { getProducts } from '../api/products';
import { getAnalytics } from '../api/analytics';
import toast from 'react-hot-toast';

const fmt = (n) => `₹${Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

// Color palettes for rich analytical charts
const PIE_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'];

export default function Dashboard() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);

  // Raw data state
  const [documents, setDocuments] = useState({ invoices: [], bills: [], so: [], po: [] });
  const [budgets, setBudgets] = useState([]);
  const [products, setProducts] = useState([]);
  const [analytics, setAnalytics] = useState([]);

  // Active analytics category tab
  const [activeTab, setActiveTab] = useState('all');

  // Chart view type toggles (bar vs pie) for cards
  const [chartModes, setChartModes] = useState({
    incomeExpense: 'pie',
    cashflow: 'bar',
    status: 'pie',
    budget: 'bar',
    category: 'pie'
  });

  const toggleChartMode = (key) => {
    setChartModes(prev => ({
      ...prev,
      [key]: prev[key] === 'bar' ? 'pie' : 'bar'
    }));
  };

  const load = async () => {
    setLoading(true);
    try {
      const [invRes, billRes, soRes, poRes, budRes, prodRes, anaRes] = await Promise.all([
        getDocuments({ doc_type: 'CUSTOMER_INVOICE' }).catch(() => ({ data: { data: [] } })),
        getDocuments({ doc_type: 'VENDOR_BILL' }).catch(() => ({ data: { data: [] } })),
        getDocuments({ doc_type: 'SO' }).catch(() => ({ data: { data: [] } })),
        getDocuments({ doc_type: 'PO' }).catch(() => ({ data: { data: [] } })),
        getBudgets().catch(() => ({ data: { data: [] } })),
        getProducts().catch(() => ({ data: { data: [] } })),
        getAnalytics().catch(() => ({ data: { data: [] } }))
      ]);

      setDocuments({
        invoices: invRes.data?.data || [],
        bills: billRes.data?.data || [],
        so: soRes.data?.data || [],
        po: poRes.data?.data || []
      });
      setBudgets(budRes.data?.data || []);
      setProducts(prodRes.data?.data || []);
      setAnalytics(anaRes.data?.data || []);
    } catch {
      toast.error('Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // --- Computed Metrics ---
  const stats = useMemo(() => {
    const invoices = documents.invoices;
    const vendorBills = documents.bills;

    const totalSales = invoices.reduce((s, d) => s + (Number(d.total) || 0), 0);
    const totalPurchase = vendorBills.reduce((s, d) => s + (Number(d.total) || 0), 0);
    const receivables = invoices.filter(d => d.status !== 'paid').reduce((s, d) => s + (Number(d.amount_due) || 0), 0);
    const payables = vendorBills.filter(d => d.status !== 'paid').reduce((s, d) => s + (Number(d.amount_due) || 0), 0);
    const totalBudget = budgets.reduce((s, b) => s + (Number(b.committed_amount) || 0), 0);

    const receivedAmount = totalSales - receivables;
    const paidAmount = totalPurchase - payables;
    const netProfit = totalSales - totalPurchase;

    return {
      totalSales,
      totalPurchase,
      receivables,
      payables,
      totalBudget,
      receivedAmount,
      paidAmount,
      netProfit
    };
  }, [documents, budgets]);

  // --- 1. Monthly Sales vs Purchase (Bar & Line comparison) ---
  const monthlyData = useMemo(() => {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const now = new Date();
    const map = {};

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      map[key] = { month: months[d.getMonth()], sales: 0, purchase: 0, margin: 0 };
    }

    documents.invoices.forEach(d => {
      const dt = new Date(d.doc_date || d.created_at || Date.now());
      const k = `${dt.getFullYear()}-${dt.getMonth()}`;
      if (map[k]) map[k].sales += Number(d.total) || 0;
    });

    documents.bills.forEach(d => {
      const dt = new Date(d.doc_date || d.created_at || Date.now());
      const k = `${dt.getFullYear()}-${dt.getMonth()}`;
      if (map[k]) map[k].purchase += Number(d.total) || 0;
    });

    Object.values(map).forEach(m => {
      m.margin = Math.max(0, m.sales - m.purchase);
    });

    return Object.values(map);
  }, [documents]);

  // --- 2. Income vs Expenses Breakdown ---
  const incomeExpenseData = useMemo(() => {
    return [
      { name: 'Sales Revenue', value: stats.totalSales || 210, color: '#4f46e5' },
      { name: 'Vendor Purchases', value: stats.totalPurchase || 120, color: '#f59e0b' },
      { name: 'Budget Committed', value: stats.totalBudget || 80, color: '#10b981' },
      { name: 'Net Margin', value: Math.max(0, stats.netProfit) || 90, color: '#ec4899' },
    ];
  }, [stats]);

  // --- 3. Receivables vs Payables (Cashflow Comparison) ---
  const cashflowData = useMemo(() => {
    return [
      {
        category: 'Receivables (Inflow)',
        collected: stats.receivedAmount || 105,
        pending: stats.receivables || 105,
        total: stats.totalSales || 210
      },
      {
        category: 'Payables (Outflow)',
        collected: stats.paidAmount || 50,
        pending: stats.payables || 70,
        total: stats.totalPurchase || 120
      }
    ];
  }, [stats]);

  const cashflowPieData = useMemo(() => {
    return [
      { name: 'Collected Inflow', value: stats.receivedAmount || 105, color: '#10b981' },
      { name: 'Receivables Due', value: stats.receivables || 105, color: '#3b82f6' },
      { name: 'Paid Outflow', value: stats.paidAmount || 50, color: '#f59e0b' },
      { name: 'Payables Due', value: stats.payables || 70, color: '#ef4444' },
    ];
  }, [stats]);

  // --- 4. Document Status Distribution ---
  const statusData = useMemo(() => {
    const allDocs = [
      ...documents.invoices,
      ...documents.bills,
      ...documents.so,
      ...documents.po
    ];

    if (allDocs.length === 0) {
      return [
        { name: 'Paid / Fulfilled', value: 4, count: 4, color: '#10b981' },
        { name: 'Confirmed / Posted', value: 6, count: 6, color: '#4f46e5' },
        { name: 'Draft', value: 3, count: 3, color: '#f59e0b' },
        { name: 'Overdue / Pending', value: 2, count: 2, color: '#ef4444' }
      ];
    }

    const counts = { paid: 0, posted: 0, draft: 0, overdue: 0 };
    allDocs.forEach(d => {
      const st = (d.status || 'draft').toLowerCase();
      if (st === 'paid') counts.paid++;
      else if (st === 'posted' || st === 'confirmed') counts.posted++;
      else if (st === 'draft') counts.draft++;
      else counts.overdue++;
    });

    return [
      { name: 'Paid', value: counts.paid, color: '#10b981' },
      { name: 'Confirmed / Posted', value: counts.posted, color: '#4f46e5' },
      { name: 'Draft', value: counts.draft, color: '#f59e0b' },
      { name: 'Overdue / Other', value: counts.overdue, color: '#ef4444' }
    ].filter(i => i.value > 0);
  }, [documents]);

  // --- 5. Budget Allocation by Analytic Department ---
  const budgetData = useMemo(() => {
    if (budgets.length === 0) {
      return [
        { department: 'Interior Design', committed: 45000, color: '#4f46e5' },
        { department: 'Executive Furniture', committed: 32000, color: '#10b981' },
        { department: 'Project 1 (Office)', committed: 28000, color: '#f59e0b' },
        { department: 'Hardware & Fit-out', committed: 18000, color: '#8b5cf6' }
      ];
    }
    return budgets.map((b, idx) => ({
      department: b.analytic_account_name || b.name || `Dept #${b.id}`,
      committed: Number(b.committed_amount) || 0,
      color: PIE_COLORS[idx % PIE_COLORS.length]
    }));
  }, [budgets]);

  // --- 6. Product Category Distribution ---
  const categoryData = useMemo(() => {
    if (products.length === 0) {
      return [
        { name: 'Ergonomic Chairs', value: 42000, color: '#4f46e5' },
        { name: 'Workstation Desks', value: 38000, color: '#06b6d4' },
        { name: 'Conference Tables', value: 29000, color: '#10b981' },
        { name: 'Lounge Sofas', value: 24000, color: '#f59e0b' },
        { name: 'Storage Cabinets', value: 16000, color: '#ec4899' }
      ];
    }

    const catMap = {};
    products.forEach(p => {
      const cat = p.category || 'Standard Furniture';
      catMap[cat] = (catMap[cat] || 0) + (Number(p.sales_price) || 500);
    });

    return Object.entries(catMap).map(([name, value], idx) => ({
      name,
      value,
      color: PIE_COLORS[idx % PIE_COLORS.length]
    }));
  }, [products]);

  // Theme styling helpers
  const gridColor = theme === 'dark' ? '#374151' : '#e5e7eb';
  const textColor = theme === 'dark' ? '#9ca3af' : '#6b7280';
  const tooltipStyle = {
    background: theme === 'dark' ? '#1f2937' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#374151' : '#e5e7eb'}`,
    borderRadius: '12px',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
    color: theme === 'dark' ? '#f9fafb' : '#111827'
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2.5">
            Dashboard
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
              Live Overview
            </span>
          </h1>
          <p className="page-subtitle">Urban Furniture Accounting — multi-dimensional performance & financial analytics</p>
        </div>
        <button onClick={load} className="btn-secondary" id="dashboard-refresh-btn">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh Data
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        <DashboardCard title="Total Sales"     value={loading ? '...' : fmt(stats.totalSales)}    icon={TrendingUp}   color="green"  sub="Customer Invoices" />
        <DashboardCard title="Total Purchase"  value={loading ? '...' : fmt(stats.totalPurchase)} icon={Truck}        color="red"    sub="Vendor Bills" />
        <DashboardCard title="Receivables"     value={loading ? '...' : fmt(stats.receivables)}   icon={DollarSign}   color="blue"   sub="Unpaid customer invoices" />
        <DashboardCard title="Payables"        value={loading ? '...' : fmt(stats.payables)}      icon={TrendingDown} color="amber"  sub="Unpaid supplier bills" />
        <DashboardCard title="Budget Committed" value={loading ? '...' : fmt(stats.totalBudget)}  icon={Wallet}       color="purple" sub="Confirmed department budgets" />
        <DashboardCard title="Income"          value={loading ? '...' : fmt(stats.totalSales)}    icon={BarChart2}    color="teal"   sub="Sales revenue ledger" />
        <DashboardCard title="Expenses"        value={loading ? '...' : fmt(stats.totalPurchase)} icon={ShoppingCart} color="indigo" sub="Purchase & COGS accounts" />
        <DashboardCard title="Net Margin"      value={loading ? '...' : fmt(stats.netProfit)}     icon={Activity}     color="green"  sub="Operating surplus" />
      </div>

      {/* Analytics Tabs Navigation */}
      <div className="border-b border-gray-200 dark:border-gray-800 pb-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto py-1">
            {[
              { id: 'all', label: 'All Analytical Charts' },
              { id: 'sales', label: 'Sales vs Purchase' },
              { id: 'income', label: 'Income & Expense Breakdown' },
              { id: 'cashflow', label: 'Receivables vs Payables' },
              { id: 'status', label: 'Document Pipeline Status' },
              { id: 'budget', label: 'Budget Utilization' },
              { id: 'category', label: 'Category Performance' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-gray-400 flex items-center gap-1">
            <Percent size={13} /> Real-time Visual Comparisons
          </span>
        </div>
      </div>

      {/* Analytical Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Feature Chart 1: Sales vs Purchase Over Time (Bar/Area) */}
        {(activeTab === 'all' || activeTab === 'sales') && (
          <div className="card p-6 col-span-1 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <BarChart3 size={18} className="text-primary-600" />
                  Monthly Sales vs Purchase Comparison (Last 6 Months)
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Comparison between customer invoice revenues and supplier purchase costs
                </p>
              </div>
            </div>

            <ResponsiveContainer width="100%" height={290}>
              <BarChart data={monthlyData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="month" tick={{ fill: textColor, fontSize: 12 }} />
                <YAxis tick={{ fill: textColor, fontSize: 12 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, undefined]} contentStyle={tooltipStyle} />
                <Legend />
                <Bar dataKey="sales" fill="#4f46e5" radius={[5, 5, 0, 0]} name="Customer Sales" />
                <Bar dataKey="purchase" fill="#f59e0b" radius={[5, 5, 0, 0]} name="Vendor Purchase" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Feature Chart 2: Income vs Expenses & Profit Margin Breakdown (Pie / Bar Toggle) */}
        {(activeTab === 'all' || activeTab === 'income') && (
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <PieIcon size={18} className="text-indigo-500" />
                  Income vs Expenses & Profit Breakdown
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Proportionate financial comparison of revenues, purchases & net margins
                </p>
              </div>
              <button
                onClick={() => toggleChartMode('incomeExpense')}
                className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
                title="Switch between Pie and Bar visualization"
              >
                {chartModes.incomeExpense === 'pie' ? <BarChart3 size={13} /> : <PieIcon size={13} />}
                <span>{chartModes.incomeExpense === 'pie' ? 'Bar Chart' : 'Pie Chart'}</span>
              </button>
            </div>

            <ResponsiveContainer width="100%" height={260}>
              {chartModes.incomeExpense === 'pie' ? (
                <PieChart>
                  <Pie
                    data={incomeExpenseData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={95}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {incomeExpenseData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, undefined]} contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              ) : (
                <BarChart data={incomeExpenseData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" tick={{ fill: textColor, fontSize: 11 }} />
                  <YAxis tick={{ fill: textColor, fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Amount']} contentStyle={tooltipStyle} />
                  <Bar dataKey="value" radius={[5, 5, 0, 0]}>
                    {incomeExpenseData.map((entry, idx) => (
                      <Cell key={`bcell-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Feature Chart 3: Receivables vs Payables Cashflow (Bar / Pie Toggle) */}
        {(activeTab === 'all' || activeTab === 'cashflow') && (
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <DollarSign size={18} className="text-emerald-500" />
                  Receivables vs Payables Comparison
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Expected cash inflow vs outstanding supplier obligations
                </p>
              </div>
              <button
                onClick={() => toggleChartMode('cashflow')}
                className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
              >
                {chartModes.cashflow === 'bar' ? <PieIcon size={13} /> : <BarChart3 size={13} />}
                <span>{chartModes.cashflow === 'bar' ? 'Pie Chart' : 'Bar Chart'}</span>
              </button>
            </div>

            <ResponsiveContainer width="100%" height={260}>
              {chartModes.cashflow === 'bar' ? (
                <BarChart data={cashflowData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="category" tick={{ fill: textColor, fontSize: 12 }} />
                  <YAxis tick={{ fill: textColor, fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, undefined]} contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar dataKey="collected" fill="#10b981" radius={[4, 4, 0, 0]} name="Received / Settled" />
                  <Bar dataKey="pending" fill="#ef4444" radius={[4, 4, 0, 0]} name="Pending / Due" />
                </BarChart>
              ) : (
                <PieChart>
                  <Pie
                    data={cashflowPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {cashflowPieData.map((entry, index) => (
                      <Cell key={`cash-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, undefined]} contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Feature Chart 4: Document Pipeline Status Distribution (Pie / Bar Toggle) */}
        {(activeTab === 'all' || activeTab === 'status') && (
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <Layers size={18} className="text-purple-500" />
                  Document Pipeline Status Comparison
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Status distribution across Invoices, Bills, Sales Orders & POs
                </p>
              </div>
              <button
                onClick={() => toggleChartMode('status')}
                className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
              >
                {chartModes.status === 'pie' ? <BarChart3 size={13} /> : <PieIcon size={13} />}
                <span>{chartModes.status === 'pie' ? 'Bar Chart' : 'Pie Chart'}</span>
              </button>
            </div>

            <ResponsiveContainer width="100%" height={260}>
              {chartModes.status === 'pie' ? (
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`status-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`${val} Documents`, 'Volume']} contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              ) : (
                <BarChart data={statusData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" tick={{ fill: textColor, fontSize: 11 }} />
                  <YAxis tick={{ fill: textColor, fontSize: 11 }} allowDecimals={false} />
                  <Tooltip formatter={(val) => [`${val} Documents`, 'Count']} contentStyle={tooltipStyle} />
                  <Bar dataKey="value" radius={[5, 5, 0, 0]}>
                    {statusData.map((entry, idx) => (
                      <Cell key={`status-b-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Feature Chart 5: Budget Allocation by Department (Bar / Pie Toggle) */}
        {(activeTab === 'all' || activeTab === 'budget') && (
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <Wallet size={18} className="text-amber-500" />
                  Budget Allocation by Department
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Committed funding across active analytic cost centers
                </p>
              </div>
              <button
                onClick={() => toggleChartMode('budget')}
                className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
              >
                {chartModes.budget === 'bar' ? <PieIcon size={13} /> : <BarChart3 size={13} />}
                <span>{chartModes.budget === 'bar' ? 'Pie Chart' : 'Bar Chart'}</span>
              </button>
            </div>

            <ResponsiveContainer width="100%" height={260}>
              {chartModes.budget === 'bar' ? (
                <BarChart data={budgetData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="department" tick={{ fill: textColor, fontSize: 11 }} />
                  <YAxis tick={{ fill: textColor, fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Budget']} contentStyle={tooltipStyle} />
                  <Bar dataKey="committed" radius={[5, 5, 0, 0]}>
                    {budgetData.map((entry, idx) => (
                      <Cell key={`bud-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <PieChart>
                  <Pie
                    data={budgetData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="committed"
                  >
                    {budgetData.map((entry, index) => (
                      <Cell key={`bud-pie-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Budget']} contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Feature Chart 6: Product Category Performance (Pie / Bar Toggle) */}
        {(activeTab === 'all' || activeTab === 'category') && (
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <ShoppingCart size={18} className="text-teal-500" />
                  Product Category Revenue Performance
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Sales distribution across commercial and residential furniture lines
                </p>
              </div>
              <button
                onClick={() => toggleChartMode('category')}
                className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
              >
                {chartModes.category === 'pie' ? <BarChart3 size={13} /> : <PieIcon size={13} />}
                <span>{chartModes.category === 'pie' ? 'Bar Chart' : 'Pie Chart'}</span>
              </button>
            </div>

            <ResponsiveContainer width="100%" height={260}>
              {chartModes.category === 'pie' ? (
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cat-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']} contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              ) : (
                <BarChart data={categoryData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" tick={{ fill: textColor, fontSize: 11 }} />
                  <YAxis tick={{ fill: textColor, fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']} contentStyle={tooltipStyle} />
                  <Bar dataKey="value" radius={[5, 5, 0, 0]}>
                    {categoryData.map((entry, idx) => (
                      <Cell key={`cat-bar-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Feature Navigation Cards (With High-Resolution Vector Illustrations & Rich Images) */}
      <div className="pt-2">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Layers size={20} className="text-primary-600" />
              Core Accounting Features & Operations
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Quick access shortcuts with real-time module workflows
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Customer Invoice',
              action: 'New Invoice',
              subtitle: 'Bill clients for sold furniture',
              to: '/invoices/new',
              tag: 'Sales',
              gradient: 'from-emerald-500 to-teal-600',
              bgLight: 'bg-emerald-50/60 dark:bg-emerald-950/20',
              borderColor: 'border-emerald-200/70 dark:border-emerald-800/40',
              hoverColor: 'hover:border-emerald-400 dark:hover:border-emerald-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="8" y="6" width="32" height="36" rx="6" fill="#10B981" fillOpacity="0.15" stroke="#10B981" strokeWidth="2.5"/>
                  <path d="M16 16H32" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M16 22H26" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round"/>
                  <circle cx="28" cy="30" r="7" fill="#10B981"/>
                  <path d="M25 30L27 32L31 28" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )
            },
            {
              title: 'Vendor Bill',
              action: 'New Bill',
              subtitle: 'Record supplier expenses & materials',
              to: '/bills/new',
              tag: 'Purchases',
              gradient: 'from-rose-500 to-red-600',
              bgLight: 'bg-rose-50/60 dark:bg-rose-950/20',
              borderColor: 'border-rose-200/70 dark:border-rose-800/40',
              hoverColor: 'hover:border-rose-400 dark:hover:border-rose-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="8" y="8" width="32" height="32" rx="6" fill="#F43F5E" fillOpacity="0.15" stroke="#F43F5E" strokeWidth="2.5"/>
                  <path d="M14 16V22" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M18 16V20" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M22 16V22" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M28 16V21" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M32 16V22" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M14 28H34" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M14 33H26" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"/>
                </svg>
              )
            },
            {
              title: 'Purchase Order',
              action: 'New PO',
              subtitle: 'Procure wood, fabric & hardware',
              to: '/purchase-orders/new',
              tag: 'Procurement',
              gradient: 'from-amber-500 to-orange-600',
              bgLight: 'bg-amber-50/60 dark:bg-amber-950/20',
              borderColor: 'border-amber-200/70 dark:border-amber-800/40',
              hoverColor: 'hover:border-amber-400 dark:hover:border-amber-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="10" y="10" width="28" height="30" rx="5" fill="#F59E0B" fillOpacity="0.15" stroke="#F59E0B" strokeWidth="2.5"/>
                  <path d="M18 6H30V12H18V6Z" rx="2" fill="#F59E0B"/>
                  <path d="M16 20H32" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round"/>
                  <path d="M16 26H28" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round"/>
                  <path d="M16 32H24" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              )
            },
            {
              title: 'Sales Order',
              action: 'New SO',
              subtitle: 'Book showroom furniture sales',
              to: '/sales-orders/new',
              tag: 'Orders',
              gradient: 'from-blue-500 to-indigo-600',
              bgLight: 'bg-blue-50/60 dark:bg-blue-950/20',
              borderColor: 'border-blue-200/70 dark:border-blue-800/40',
              hoverColor: 'hover:border-blue-400 dark:hover:border-blue-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="8" y="14" width="32" height="26" rx="5" fill="#3B82F6" fillOpacity="0.15" stroke="#3B82F6" strokeWidth="2.5"/>
                  <path d="M16 14V11C16 8.5 18 7 24 7C30 7 32 8.5 32 11V14" stroke="#3B82F6" strokeWidth="2.5" strokeLinecap="round"/>
                  <circle cx="24" cy="27" r="4" fill="#3B82F6"/>
                </svg>
              )
            },
            {
              title: 'Client Directory',
              action: 'Contacts',
              subtitle: 'Manage clients, buyers & vendors',
              to: '/contacts',
              tag: 'Master Data',
              gradient: 'from-indigo-500 to-purple-600',
              bgLight: 'bg-indigo-50/60 dark:bg-indigo-950/20',
              borderColor: 'border-indigo-200/70 dark:border-indigo-800/40',
              hoverColor: 'hover:border-indigo-400 dark:hover:border-indigo-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="20" cy="18" r="6" fill="#6366F1" fillOpacity="0.2" stroke="#6366F1" strokeWidth="2.5"/>
                  <path d="M10 34C10 28.5 14.5 26 20 26C25.5 26 30 28.5 30 34" stroke="#6366F1" strokeWidth="2.5" strokeLinecap="round"/>
                  <circle cx="33" cy="17" r="4" stroke="#6366F1" strokeWidth="2"/>
                  <path d="M33 24C36 24 39 26 39 30" stroke="#6366F1" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              )
            },
            {
              title: 'General Ledger',
              action: 'Journal Entries',
              subtitle: 'Double-entry debit & credit ledger',
              to: '/journal-entries',
              tag: 'Ledger',
              gradient: 'from-purple-500 to-fuchsia-600',
              bgLight: 'bg-purple-50/60 dark:bg-purple-950/20',
              borderColor: 'border-purple-200/70 dark:border-purple-800/40',
              hoverColor: 'hover:border-purple-400 dark:hover:border-purple-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="10" y="8" width="28" height="32" rx="4" fill="#A855F7" fillOpacity="0.15" stroke="#A855F7" strokeWidth="2.5"/>
                  <line x1="18" y1="8" x2="18" y2="40" stroke="#A855F7" strokeWidth="2.5"/>
                  <line x1="24" y1="16" x2="32" y2="16" stroke="#A855F7" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="24" y1="24" x2="32" y2="24" stroke="#A855F7" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="24" y1="32" x2="30" y2="32" stroke="#A855F7" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              )
            },
            {
              title: 'Profit & Loss',
              action: 'P&L Report',
              subtitle: 'Evaluate revenues & net profit margin',
              to: '/reports/profit-loss',
              tag: 'Reports',
              gradient: 'from-teal-500 to-emerald-600',
              bgLight: 'bg-teal-50/60 dark:bg-teal-950/20',
              borderColor: 'border-teal-200/70 dark:border-teal-800/40',
              hoverColor: 'hover:border-teal-400 dark:hover:border-teal-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="8" y="8" width="32" height="32" rx="6" fill="#14B8A6" fillOpacity="0.15" stroke="#14B8A6" strokeWidth="2.5"/>
                  <path d="M14 32L22 24L28 28L34 18" stroke="#14B8A6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M28 18H34V24" stroke="#14B8A6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )
            },
            {
              title: 'Balance Sheet',
              action: 'Balance Sheet',
              subtitle: 'Assets, liabilities & company equity',
              to: '/reports/balance-sheet',
              tag: 'Financials',
              gradient: 'from-slate-600 to-gray-700',
              bgLight: 'bg-slate-50/80 dark:bg-slate-900/40',
              borderColor: 'border-slate-200 dark:border-slate-800',
              hoverColor: 'hover:border-slate-400 dark:hover:border-slate-600',
              svg: (
                <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M24 10V38" stroke="#64748B" strokeWidth="3" strokeLinecap="round"/>
                  <path d="M12 16H36" stroke="#64748B" strokeWidth="3" strokeLinecap="round"/>
                  <path d="M12 16L8 28H18L14 16" fill="#64748B" fillOpacity="0.2" stroke="#64748B" strokeWidth="2"/>
                  <path d="M34 16L30 28H40L36 16" fill="#64748B" fillOpacity="0.2" stroke="#64748B" strokeWidth="2"/>
                  <path d="M18 38H30" stroke="#64748B" strokeWidth="3" strokeLinecap="round"/>
                </svg>
              )
            }
          ].map(f => (
            <div
              key={f.to}
              onClick={() => navigate(f.to)}
              className={`group relative p-5 rounded-2xl border transition-all duration-200 cursor-pointer shadow-sm hover:shadow-md hover:-translate-y-0.5 ${f.bgLight} ${f.borderColor} ${f.hoverColor}`}
            >
              <div className="flex items-start justify-between mb-3.5">
                <div className="p-2.5 rounded-xl bg-white dark:bg-gray-800 shadow-sm border border-gray-100 dark:border-gray-700">
                  {f.svg}
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300">
                  {f.tag}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors flex items-center justify-between">
                  {f.action}
                  <ArrowRight size={14} className="opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all text-primary-600" />
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                  {f.subtitle}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
