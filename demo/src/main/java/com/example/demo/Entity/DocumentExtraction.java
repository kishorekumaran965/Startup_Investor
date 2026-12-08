package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "document_extractions")
@Getter
@Setter
@NoArgsConstructor
public class DocumentExtraction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(nullable = false, length = 40)
    private String status = "VERIFICATION_REQUIRED"; // VERIFICATION_REQUIRED, APPROVED, CANCELLED, FAILED

    @Column(length = 40)
    private String targetRecordMonth; // YYYY-MM

    @Column(columnDefinition = "TEXT")
    private String conflictsJson;

    @Column(columnDefinition = "TEXT")
    private String missingFieldsJson;

    @Column(columnDefinition = "TEXT")
    private String warningsJson;

    private LocalDateTime createdAt = LocalDateTime.now();
}
