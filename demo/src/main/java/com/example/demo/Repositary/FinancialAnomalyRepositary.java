package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialAnomaly;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialAnomalyRepositary extends JpaRepository<FinancialAnomaly, Long> {
    List<FinancialAnomaly> findByStartupIdAndPredictionIdOrderByDetectedAtDesc(Long startupId, Long predictionId);
    List<FinancialAnomaly> findByStartupIdOrderByDetectedAtDesc(Long startupId);
}
