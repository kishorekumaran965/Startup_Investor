package com.example.demo.Repositary;

import com.example.demo.Entity.FinancialDataApproval;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialDataApprovalRepositary extends JpaRepository<FinancialDataApproval, Long> {
    List<FinancialDataApproval> findByStartupIdOrderByApprovedAtDesc(Long startupId);
}
