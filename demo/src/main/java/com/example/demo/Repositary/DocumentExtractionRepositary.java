package com.example.demo.Repositary;

import com.example.demo.Entity.DocumentExtraction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DocumentExtractionRepositary extends JpaRepository<DocumentExtraction, Long> {
    List<DocumentExtraction> findByStartupIdOrderByCreatedAtDesc(Long startupId);
}
