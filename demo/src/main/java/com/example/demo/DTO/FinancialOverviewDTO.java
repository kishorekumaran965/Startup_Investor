package com.example.demo.DTO;

import lombok.Data;
import java.util.List;
import java.util.Map;

@Data
public class FinancialOverviewDTO {
    private Long startupId;
    private String startupName;
    private String period; // MONTHLY, QUARTERLY, YEARLY, ALL

    private Double totalRevenue;
    private Double totalExpenses;
    private Double netProfitLoss;
    private Double initialCashBalance;
    private Double currentCashBalance;

    // Burn rate & runway
    private Double latestMonthRevenue;
    private Double latestMonthExpenses;
    private Double monthlyBurnRate;
    private Double averageMonthlyBurnRate;
    private Double estimatedRunwayMonths; // null if cash-flow positive (0 burn)
    private boolean cashFlowPositive;

    // Chart series
    private List<MonthlyFinancialPointDTO> monthlyTrends;
    private Map<String, Double> expenseByCategory;
    private Map<String, Double> incomeByCategory;

    @Data
    public static class MonthlyFinancialPointDTO {
        private String month; // YYYY-MM
        private Double revenue;
        private Double expenses;
        private Double netProfitLoss;
        private Double openingBalance;
        private Double closingBalance;
        private Double netCashFlow;
    }
}
