package com.example.demo.Repositary;

import com.example.demo.Entity.RevenueForecast;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface RevenueForecastRepositary extends JpaRepository<RevenueForecast, Long> {
    List<RevenueForecast> findByStartupIdAndPredictionIdOrderByHorizonMonthsAsc(Long startupId, Long predictionId);
    List<RevenueForecast> findByStartupIdOrderByHorizonMonthsAsc(Long startupId);
}
