package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "financial_reports")
@Getter
@Setter
@NoArgsConstructor
public class FinancialReport {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(nullable = false, length = 60)
    private String reportType; // INCOME_STATEMENT, EXPENSE_REPORT, CASH_FLOW_STATEMENT, MONTHLY_SUMMARY, PROFIT_LOSS

    @Column(nullable = false, length = 100)
    private String periodLabel;

    private LocalDate startDate;

    private LocalDate endDate;

    private Double totalRevenue = 0.0;

    private Double totalExpenses = 0.0;

    private Double netProfitLoss = 0.0;

    private Double closingCashBalance = 0.0;

    @Column(columnDefinition = "TEXT")
    private String summaryJson;

    private LocalDateTime generatedAt = LocalDateTime.now();
}
