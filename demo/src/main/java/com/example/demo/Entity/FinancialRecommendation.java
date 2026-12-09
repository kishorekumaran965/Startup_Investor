package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_recommendations")
@Getter
@Setter
@NoArgsConstructor
public class FinancialRecommendation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    private Long predictionId;

    @Column(length = 80)
    private String category;

    @Column(length = 20)
    private String priority; // HIGH, MEDIUM, LOW

    @Column(length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(columnDefinition = "TEXT")
    private String problem;

    @Column(columnDefinition = "TEXT")
    private String whyItMatters;

    @Column(columnDefinition = "TEXT")
    private String suggestedAction;

    @Column(columnDefinition = "TEXT")
    private String expectedBenefit;

    @Column(length = 80)
    private String targetMetric;

    private LocalDateTime createdAt = LocalDateTime.now();
}
