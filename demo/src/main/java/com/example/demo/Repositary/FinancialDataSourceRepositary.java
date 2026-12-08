package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialDataSource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialDataSourceRepositary extends JpaRepository<FinancialDataSource, Long> {
    List<FinancialDataSource> findByStartupIdOrderByLinkedAtDesc(Long startupId);
}
