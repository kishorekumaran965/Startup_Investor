package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_forecasts")
@Getter
@Setter
@NoArgsConstructor
public class FinancialForecast {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(nullable = false, length = 20)
    private String forecastMonth; // e.g. "2027-01"

    private Double predictedRevenue = 0.0;

    private Double predictedExpenses = 0.0;

    private Double predictedCashBalance = 0.0;

    private Double predictedBurnRate = 0.0;

    private Double predictedRunwayMonths;

    @Column(length = 40)
    private String stabilityStatus; // HEALTHY, STABLE, WATCH, CRITICAL

    private Double stabilityScore = 0.0;

    private Double confidenceScore = 0.0;

    @Column(columnDefinition = "TEXT")
    private String insightsJson;

    private LocalDateTime generatedAt = LocalDateTime.now();
}
