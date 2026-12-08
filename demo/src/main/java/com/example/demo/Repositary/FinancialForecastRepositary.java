package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialForecast;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialForecastRepositary extends JpaRepository<FinancialForecast, Long> {
    List<FinancialForecast> findByStartupIdOrderByForecastMonthAsc(Long startupId);
    void deleteByStartupId(Long startupId);
}
