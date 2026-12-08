package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialRecommendation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialRecommendationRepositary extends JpaRepository<FinancialRecommendation, Long> {
    List<FinancialRecommendation> findByStartupIdAndPredictionIdOrderByIdAsc(Long startupId, Long predictionId);
    List<FinancialRecommendation> findByStartupIdOrderByCreatedAtDesc(Long startupId);
}
