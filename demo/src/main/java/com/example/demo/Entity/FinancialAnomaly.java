package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_anomalies")
@Getter
@Setter
@NoArgsConstructor
public class FinancialAnomaly {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    private Long predictionId;

    @Column(length = 20)
    private String recordMonth;

    @Column(length = 100)
    private String metricName;

    @Column(length = 20)
    private String severity; // LOW, MEDIUM, HIGH

    private Double anomalyScore;

    @Column(columnDefinition = "TEXT")
    private String explanation;

    private LocalDateTime detectedAt = LocalDateTime.now();
}
