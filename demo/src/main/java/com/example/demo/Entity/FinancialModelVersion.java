package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_model_versions")
@Getter
@Setter
@NoArgsConstructor
public class FinancialModelVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 50)
    private String versionTag;

    @Column(length = 120)
    private String datasetSource;

    @Column(columnDefinition = "TEXT")
    private String xgboostMetricsJson;

    @Column(columnDefinition = "TEXT")
    private String randomForestMetricsJson;

    private boolean active = true;

    private LocalDateTime trainedAt = LocalDateTime.now();
}
