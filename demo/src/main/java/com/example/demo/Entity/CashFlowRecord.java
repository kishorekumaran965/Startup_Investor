package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "cash_flow_records", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"startup_id", "month_year"})
})
@Getter
@Setter
@NoArgsConstructor
public class CashFlowRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(name = "month_year", nullable = false, length = 20)
    private String monthYear; // e.g. "2026-12"

    private Double openingBalance = 0.0;

    private Double totalInflow = 0.0;

    private Double totalOutflow = 0.0;

    private Double netCashFlow = 0.0;

    private Double closingBalance = 0.0;

    private LocalDateTime updatedAt = LocalDateTime.now();
}
