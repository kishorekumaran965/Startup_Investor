package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "startup_financial_records", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"startup_id", "record_month"})
})
@Getter
@Setter
@NoArgsConstructor
public class StartupFinancialRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(name = "record_month", nullable = false, length = 10)
    private String recordMonth; // YYYY-MM

    // Revenue & Expenses
    private Double monthlyRevenue = 0.0;
    private Double annualRevenue = 0.0;
    private Double monthlyOperatingExpenses = 0.0;
    private Double cogs = 0.0;
    private Double otherOperatingExpenses = 0.0;

    // Cash Flow
    private Double currentCashBalance = 0.0;
    private Double monthlyCashBurnRate = 0.0;
    private Double monthlyCashInflow = 0.0;
    private Double monthlyCashOutflow = 0.0;

    // Debt & Liabilities
    private Double totalOutstandingDebt = 0.0;
    private Double shortTermLiabilities = 0.0;
    private Double longTermLiabilities = 0.0;
    private Double accountsPayable = 0.0;

    // Assets & Receivables
    private Double accountsReceivable = 0.0;
    private Double currentAssets = 0.0;
    private Double totalAssets = 0.0;

    // Profitability
    private Double grossProfitMargin = 0.0;
    private Double netProfitMargin = 0.0;
    private Double ebitda; // optional

    @Column(columnDefinition = "TEXT")
    private String notes;

    private LocalDateTime createdAt = LocalDateTime.now();
    private LocalDateTime updatedAt = LocalDateTime.now();
}
