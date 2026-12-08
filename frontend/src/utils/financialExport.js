import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const formatINR = (val) => {
    if (val === null || val === undefined || isNaN(val)) return '₹0';
    return `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export function exportReportToPDF(report) {
    let summary = {};
    try {
        summary = report.summaryJson ? JSON.parse(report.summaryJson) : {};
    } catch {
        summary = {};
    }

    const doc = new jsPDF();
    const startupName = summary.startupName || 'VentureHub Startup';
    const reportTitle = (report.reportType || 'FINANCIAL_REPORT').replace(/_/g, ' ');

    // Header
    doc.setFillColor(12, 12, 20);
    doc.rect(0, 0, 210, 34, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text('VentureHub Financial Report', 14, 15);
    doc.setFontSize(11);
    doc.setTextColor(76, 201, 240);
    doc.text(`${startupName}  |  ${reportTitle}`, 14, 24);
    doc.setFontSize(9);
    doc.setTextColor(180, 180, 195);
    doc.text(`Period: ${report.periodLabel || 'All Time'}   |   Generated: ${new Date(report.generatedAt || Date.now()).toLocaleString()}`, 14, 30);

    // Executive Summary Table
    doc.setTextColor(20, 20, 30);
    doc.setFontSize(12);
    doc.text('Executive Financial Summary', 14, 44);

    autoTable(doc, {
        startY: 48,
        head: [['Metric', 'Value']],
        body: [
            ['Total Revenue', formatINR(report.totalRevenue)],
            ['Total Expenses', formatINR(report.totalExpenses)],
            ['Net Profit / Loss', formatINR(report.netProfitLoss)],
            ['Closing Cash Balance', formatINR(report.closingCashBalance)],
            ['Avg Monthly Burn Rate', formatINR(summary.monthlyBurnRate)],
            ['Estimated Runway', summary.estimatedRunwayMonths != null ? `${summary.estimatedRunwayMonths} Months` : 'Cash Flow Positive (Sustainable)'],
        ],
        theme: 'striped',
        headStyles: { fillColor: [247, 37, 133] },
    });

    let nextY = doc.lastAutoTable.finalY + 12;

    // Revenue by Category
    if (summary.revenueByCategory && Object.keys(summary.revenueByCategory).length > 0) {
        doc.setFontSize(12);
        doc.text('Revenue Breakdown by Category', 14, nextY);
        autoTable(doc, {
            startY: nextY + 4,
            head: [['Category', 'Amount (INR)']],
            body: Object.entries(summary.revenueByCategory).map(([k, v]) => [k, formatINR(v)]),
            theme: 'grid',
            headStyles: { fillColor: [0, 168, 150] },
        });
        nextY = doc.lastAutoTable.finalY + 12;
    }

    // Expense by Category
    if (summary.expenseByCategory && Object.keys(summary.expenseByCategory).length > 0) {
        doc.setFontSize(12);
        doc.text('Expense Breakdown by Category', 14, nextY);
        autoTable(doc, {
            startY: nextY + 4,
            head: [['Category', 'Amount (INR)']],
            body: Object.entries(summary.expenseByCategory).map(([k, v]) => [k, formatINR(v)]),
            theme: 'grid',
            headStyles: { fillColor: [76, 201, 240] },
        });
        nextY = doc.lastAutoTable.finalY + 12;
    }

    // Monthly Cash Flow Statement
    if (Array.isArray(summary.cashFlowMonthly) && summary.cashFlowMonthly.length > 0) {
        if (nextY > 230) {
            doc.addPage();
            nextY = 20;
        }
        doc.setFontSize(12);
        doc.text('Monthly Cash Flow Statement', 14, nextY);
        autoTable(doc, {
            startY: nextY + 4,
            head: [['Month', 'Opening', 'Inflow', 'Outflow', 'Net Flow', 'Closing']],
            body: summary.cashFlowMonthly.map((m) => [
                m.month,
                formatINR(m.openingBalance),
                formatINR(m.revenue),
                formatINR(m.expenses),
                formatINR(m.netCashFlow),
                formatINR(m.closingBalance),
            ]),
            theme: 'striped',
            headStyles: { fillColor: [30, 35, 55] },
        });
    }

    const safeName = `${startupName.replace(/\s+/g, '_')}_${report.reportType}_${report.id || 'report'}.pdf`;
    doc.save(safeName);
}

export function exportReportToExcel(report) {
    let summary = {};
    try {
        summary = report.summaryJson ? JSON.parse(report.summaryJson) : {};
    } catch {
        summary = {};
    }

    const startupName = summary.startupName || 'VentureHub Startup';
    const wb = XLSX.utils.book_new();

    // Sheet 1: Summary
    const summaryRows = [
        ['VentureHub Financial Report'],
        ['Startup', startupName],
        ['Report Type', (report.reportType || '').replace(/_/g, ' ')],
        ['Period', report.periodLabel || 'All Time'],
        ['Generated At', new Date(report.generatedAt || Date.now()).toLocaleString()],
        [],
        ['Metric', 'Value (INR)'],
        ['Total Revenue', report.totalRevenue ?? 0],
        ['Total Expenses', report.totalExpenses ?? 0],
        ['Net Profit / Loss', report.netProfitLoss ?? 0],
        ['Closing Cash Balance', report.closingCashBalance ?? 0],
        ['Avg Monthly Burn Rate', summary.monthlyBurnRate ?? 0],
        ['Estimated Runway (Months)', summary.estimatedRunwayMonths ?? 'Cash Flow Positive'],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    // Sheet 2: Category Breakdown
    const catRows = [['Type', 'Category', 'Amount (INR)']];
    if (summary.revenueByCategory) {
        Object.entries(summary.revenueByCategory).forEach(([k, v]) => catRows.push(['Revenue', k, v]));
    }
    if (summary.expenseByCategory) {
        Object.entries(summary.expenseByCategory).forEach(([k, v]) => catRows.push(['Expense', k, v]));
    }
    const wsCat = XLSX.utils.aoa_to_sheet(catRows);
    XLSX.utils.book_append_sheet(wb, wsCat, 'Category Breakdown');

    // Sheet 3: Monthly Cash Flow
    if (Array.isArray(summary.cashFlowMonthly) && summary.cashFlowMonthly.length > 0) {
        const cfRows = [
            ['Month', 'Opening Balance', 'Total Inflow', 'Total Outflow', 'Net Cash Flow', 'Closing Balance'],
            ...summary.cashFlowMonthly.map((m) => [
                m.month, m.openingBalance, m.revenue, m.expenses, m.netCashFlow, m.closingBalance
            ]),
        ];
        const wsCf = XLSX.utils.aoa_to_sheet(cfRows);
        XLSX.utils.book_append_sheet(wb, wsCf, 'Monthly Cash Flow');
    }

    const safeName = `${startupName.replace(/\s+/g, '_')}_${report.reportType}_${report.id || 'report'}.xlsx`;
    XLSX.writeFile(wb, safeName);
}
