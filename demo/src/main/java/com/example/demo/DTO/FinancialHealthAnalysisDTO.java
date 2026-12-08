package com.example.demo.DTO;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data
public class FinancialHealthAnalysisDTO {
    private Long predictionId;
    private Long startupId;
    private String startupName;
    private String recordMonth;
    private String modelVersion;
    private LocalDateTime analyzedAt;

    // Health Score (Random Forest)
    private Double healthScore;
    private String healthClassification;

    // Distress Risk (XGBoost)
    private Double distressProbability;
    private String distressRiskLevel;

    // Cash Runway (Rule-based)
    private Double cashRunwayMonths;
    private Double currentCashBalance;
    private Double monthlyNetBurnRate;
    private String estimatedDepletionDate;

    // Revenue Growth & Forecasts (Linear Regression)
    private Double forecast3Month;
    private Double forecast6Month;
    private Double forecast12Month;
    private List<Map<String, Object>> revenueForecasts;

    // Anomalies (Isolation Forest)
    private List<Map<String, Object>> anomalies;

    // SHAP XAI
    private String shapSummaryText;
    private List<Map<String, Object>> shapFactors;

    // Recommendations
    private List<Map<String, Object>> recommendations;

    // Model evaluation & disclaimer
    private Map<String, Object> modelEvaluation;
    private String decisionSupportDisclaimer;
}
