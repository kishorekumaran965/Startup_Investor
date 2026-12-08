package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_data_sources")
@Getter
@Setter
@NoArgsConstructor
public class FinancialDataSource {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    private Long financialRecordId;

    @Column(length = 300)
    private String sourceDocumentName;

    @Column(length = 80)
    private String statementType;

    @Column(length = 60)
    private String reportingPeriod;

    private LocalDateTime linkedAt = LocalDateTime.now();
}
