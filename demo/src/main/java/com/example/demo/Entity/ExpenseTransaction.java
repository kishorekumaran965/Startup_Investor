package com.example.demo.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "expense_transactions")
@Getter
@Setter
@NoArgsConstructor
public class ExpenseTransaction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "startup_id", nullable = false)
    private Startup startup;

    @Column(nullable = false, length = 100)
    private String category; // Salaries, Marketing, Infrastructure, Development, Operations, Rent, Legal & Admin, Other

    @Column(nullable = false)
    private Double amount;

    @Column(nullable = false)
    private LocalDate transactionDate;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 100)
    private String paymentMethod; // Bank Transfer, Corporate Card, UPI, Cash, Auto-Debit, Other

    @Column(length = 500)
    private String receiptFileName;

    @Column(length = 1000)
    private String receiptFilePath;

    @Column(length = 200)
    private String receiptContentType;

    private LocalDateTime createdAt = LocalDateTime.now();
}
