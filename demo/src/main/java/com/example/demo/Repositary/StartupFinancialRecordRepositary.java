package com.example.demo.Repositary;

import com.example.demo.Entity.StartupFinancialRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StartupFinancialRecordRepositary extends JpaRepository<StartupFinancialRecord, Long> {
    List<StartupFinancialRecord> findByStartupIdOrderByRecordMonthDesc(Long startupId);
    List<StartupFinancialRecord> findByStartupIdOrderByRecordMonthAsc(Long startupId);
    Optional<StartupFinancialRecord> findByStartupIdAndRecordMonth(Long startupId, String recordMonth);
}
