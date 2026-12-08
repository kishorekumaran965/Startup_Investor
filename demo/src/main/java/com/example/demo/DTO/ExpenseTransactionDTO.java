package com.example.demo.DTO;

import lombok.Data;
import java.time.LocalDate;

@Data
public class ExpenseTransactionDTO {
    private Long id;
    private Long startupId;
    private String category;
    private Double amount;
    private LocalDate transactionDate;
    private String description;
    private String paymentMethod;
    private String receiptFileName;
    private boolean hasReceipt;
}
