package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_data_approvals")
@Getter
@Setter
@NoArgsConstructor
public class FinancialDataApproval {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "extraction_id", nullable = false)
    private DocumentExtraction extraction;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by_user_id", nullable = false)
    private User approvedBy;

    private Integer approvedCount;

    private Integer rejectedCount;

    @Column(length = 40)
    private String targetRecordMonth;

    private LocalDateTime approvedAt = LocalDateTime.now();
}
