package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "extracted_financial_data")
@Getter
@Setter
@NoArgsConstructor
public class ExtractedFinancialData {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "extraction_id", nullable = false)
    private DocumentExtraction extraction;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "financial_document_id")
    private FinancialDocument financialDocument;

    @Column(nullable = false, length = 80)
    private String metricKey;

    @Column(length = 120)
    private String metricLabel;

    @Column(length = 80)
    private String category;

    private Double extractedValue;

    private Double editedValue;

    @Column(length = 100)
    private String originalValue;

    @Column(length = 200)
    private String sourceDocumentName;

    @Column(length = 80)
    private String statementType;

    @Column(length = 60)
    private String reportingPeriod;

    @Column(length = 30)
    private String granularity;

    private Double confidence;

    @Column(length = 30)
    private String approvalStatus = "PENDING"; // PENDING, APPROVED, REJECTED
}
