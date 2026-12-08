package com.example.demo.Repositary;

import com.example.demo.Entity.ExtractedFinancialData;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ExtractedFinancialDataRepositary extends JpaRepository<ExtractedFinancialData, Long> {
    List<ExtractedFinancialData> findByExtractionIdOrderByIdAsc(Long extractionId);
}
