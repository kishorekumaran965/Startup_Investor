package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialReport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialReportRepositary extends JpaRepository<FinancialReport, Long> {
    List<FinancialReport> findByStartupIdOrderByGeneratedAtDesc(Long startupId);
}
