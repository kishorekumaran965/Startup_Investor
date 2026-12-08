package com.example.demo.Repositary;

import com.example.demo.Entity.ExpenseTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface ExpenseTransactionRepositary extends JpaRepository<ExpenseTransaction, Long> {
    List<ExpenseTransaction> findByStartupIdOrderByTransactionDateDesc(Long startupId);
    List<ExpenseTransaction> findByStartupIdAndTransactionDateBetweenOrderByTransactionDateDesc(Long startupId, LocalDate start, LocalDate end);
}
