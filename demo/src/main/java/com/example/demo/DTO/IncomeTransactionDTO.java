package com.example.demo.DTO;

import lombok.Data;
import java.time.LocalDate;

@Data
public class IncomeTransactionDTO {
    private Long id;
    private Long startupId;
    private String source;
    private String category;
    private Double amount;
    private LocalDate transactionDate;
    private String description;
}
