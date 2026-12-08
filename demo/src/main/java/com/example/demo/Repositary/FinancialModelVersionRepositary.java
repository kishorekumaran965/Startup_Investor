package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialModelVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface FinancialModelVersionRepositary extends JpaRepository<FinancialModelVersion, Long> {
    Optional<FinancialModelVersion> findByVersionTag(String versionTag);
}
