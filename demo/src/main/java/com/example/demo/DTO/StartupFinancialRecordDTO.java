package com.example.demo.DTO;

import lombok.Data;

@Data
public class StartupFinancialRecordDTO {
    private Long id;
    private Long startupId;
    private String recordMonth; // YYYY-MM

    // Revenue & Expenses
    private Double monthlyRevenue;
    private Double annualRevenue;
    private Double monthlyOperatingExpenses;
    private Double cogs;
    private Double otherOperatingExpenses;

    // Cash Flow
    private Double currentCashBalance;
    private Double monthlyCashBurnRate;
    private Double monthlyCashInflow;
    private Double monthlyCashOutflow;

    // Debt & Liabilities
    private Double totalOutstandingDebt;
    private Double shortTermLiabilities;
    private Double longTermLiabilities;
    private Double accountsPayable;

    // Assets & Receivables
    private Double accountsReceivable;
    private Double currentAssets;
    private Double totalAssets;

    // Profitability
    private Double grossProfitMargin;
    private Double netProfitMargin;
    private Double ebitda;

    private String notes;
}
