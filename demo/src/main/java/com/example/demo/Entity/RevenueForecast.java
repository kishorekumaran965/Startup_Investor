package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "revenue_forecasts")
@Getter
@Setter
@NoArgsConstructor
public class RevenueForecast {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    private Long predictionId;

    private Integer horizonMonths; // 1..12

    @Column(length = 20)
    private String forecastMonth; // YYYY-MM

    private Double predictedRevenue;

    private Double growthRatePct;

    @Column(length = 50)
    private String modelUsed = "Linear_Regression";

    private LocalDateTime generatedAt = LocalDateTime.now();
}
