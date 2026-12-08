package com.example.demo.Repositary;

import com.example.demo.Entity.IncomeTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface IncomeTransactionRepositary extends JpaRepository<IncomeTransaction, Long> {
    List<IncomeTransaction> findByStartupIdOrderByTransactionDateDesc(Long startupId);
    List<IncomeTransaction> findByStartupIdAndTransactionDateBetweenOrderByTransactionDateDesc(Long startupId, LocalDate start, LocalDate end);
}
