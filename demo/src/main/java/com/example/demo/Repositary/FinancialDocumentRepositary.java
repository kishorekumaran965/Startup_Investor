package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FinancialDocumentRepositary extends JpaRepository<FinancialDocument, Long> {
    List<FinancialDocument> findByStartupIdOrderByUploadedAtDesc(Long startupId);
    Optional<FinancialDocument> findByStartupIdAndFileHash(Long startupId, String fileHash);
}
