package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_predictions")
@Getter
@Setter
@NoArgsConstructor
public class FinancialPrediction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "financial_record_id")
    private StartupFinancialRecord financialRecord;

    @Column(length = 40)
    private String modelVersion;

    private Double healthScore; // 0-100 (Random Forest)
    @Column(length = 40)
    private String healthClassification; // Healthy, Stable, Financially Vulnerable, Critical

    private Double distressProbability; // 0-100 % (XGBoost)
    @Column(length = 20)
    private String distressRiskLevel; // Low, Medium, High

    private Double cashRunwayMonths; // Rule-based calculation (null if zero burn)
    @Column(length = 60)
    private String estimatedDepletionDate;

    @Column(columnDefinition = "TEXT")
    private String shapSummaryText;

    @Column(columnDefinition = "TEXT")
    private String shapFactorsJson;

    @Column(columnDefinition = "TEXT")
    private String decisionSupportDisclaimer;

    private LocalDateTime analyzedAt = LocalDateTime.now();
}
