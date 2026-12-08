package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialSharingPermission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface FinancialSharingPermissionRepositary extends JpaRepository<FinancialSharingPermission, Long> {
    Optional<FinancialSharingPermission> findByStartupId(Long startupId);
}
