package com.example.demo.DTO;

import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
public class FinancialReportDTO {
    private Long id;
    private Long startupId;
    private String reportType;
    private String periodLabel;
    private LocalDate startDate;
    private LocalDate endDate;
    private Double totalRevenue;
    private Double totalExpenses;
    private Double netProfitLoss;
    private Double closingCashBalance;
    private String summaryJson;
    private LocalDateTime generatedAt;
}
