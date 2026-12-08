package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_documents")
@Getter
@Setter
@NoArgsConstructor
public class FinancialDocument {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(nullable = false, length = 500)
    private String fileName;

    @Column(length = 120)
    private String fileType;

    private Long fileSize;

    @Column(length = 1000)
    private String filePath;

    @Column(length = 128)
    private String fileHash; // SHA-256 to prevent duplicate processing

    @Column(length = 80)
    private String statementType; // BALANCE_SHEET, INCOME_STATEMENT, CASH_FLOW_STATEMENT, etc.

    @Column(length = 60)
    private String reportingPeriod;

    @Column(length = 20)
    private String currency;

    @Column(nullable = false, length = 40)
    private String status = "UPLOADED"; // UPLOADED, PROCESSING, EXTRACTING, VERIFICATION_REQUIRED, APPROVED, FAILED, CANCELLED

    @Column(columnDefinition = "TEXT")
    private String errorMessage;

    private LocalDateTime uploadedAt = LocalDateTime.now();
}
