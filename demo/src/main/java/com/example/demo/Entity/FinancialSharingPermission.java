package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "financial_sharing_permissions", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"startup_id"})
})
@Getter
@Setter
@NoArgsConstructor
public class FinancialSharingPermission {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false, unique = true)
    private Startup startup;

    private boolean shareRevenueSummary = false;

    private boolean shareExpenseBreakdown = false;

    private boolean shareCashFlowAndRunway = false;

    private boolean shareProfitLoss = false;

    private boolean shareAiHealthInsights = false;

    private boolean allowReportDownload = false;

    private LocalDateTime updatedAt = LocalDateTime.now();
}
