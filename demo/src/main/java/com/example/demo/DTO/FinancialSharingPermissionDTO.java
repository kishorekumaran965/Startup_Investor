package com.example.demo.DTO;

import lombok.Data;

@Data
public class FinancialSharingPermissionDTO {
    private Long startupId;
    private boolean shareRevenueSummary;
    private boolean shareExpenseBreakdown;
    private boolean shareCashFlowAndRunway;
    private boolean shareProfitLoss;
    private boolean shareAiHealthInsights;
    private boolean allowReportDownload;
}
