package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialPrediction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FinancialPredictionRepositary extends JpaRepository<FinancialPrediction, Long> {
    Optional<FinancialPrediction> findTopByStartupIdOrderByAnalyzedAtDesc(Long startupId);
    List<FinancialPrediction> findByStartupIdOrderByAnalyzedAtDesc(Long startupId);
}
